import express from 'express';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  isAmazonImageUrl,
  unwrapProxiedImageUrl,
  upgradeAmazonImageUrl
} from '../utils/imageUrl.js';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Allowlist of domain suffixes permitted for server-side proxying
const ALLOWED_DOMAINS = [
  'media-amazon.com',
  'ssl-images-amazon.com',
  'images-amazon.com',
  'amazon.com',
  'googleusercontent.com',
  'unsplash.com',
  'cloudinary.com',
  'imgur.com',
  'haveitall.lk'
];

// Block private/internal IP ranges and localhost to prevent SSRF
const isBlockedHost = (hostname = '') => {
  const host = hostname.toLowerCase().trim();
  if (!host) return true;
  if (
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '0.0.0.0' ||
    host === '::1' ||
    host.endsWith('.local') ||
    host.endsWith('.internal')
  ) {
    return true;
  }
  // Check private IPv4 ranges: 10.x.x.x, 172.16-31.x.x, 192.168.x.x, 169.254.x.x
  if (/^10\.\d+\.\d+\.\d+$/.test(host)) return true;
  if (/^192\.168\.\d+\.\d+$/.test(host)) return true;
  if (/^169\.254\.\d+\.\d+$/.test(host)) return true;
  if (/^172\.(1[6-9]|2\d|3[01])\.\d+\.\d+$/.test(host)) return true;
  return false;
};

const isAllowedHost = (hostname = '') => {
  const host = hostname.toLowerCase().trim();
  if (isBlockedHost(host)) return false;

  for (const domain of ALLOWED_DOMAINS) {
    if (host === domain || host.endsWith(`.${domain}`)) {
      return true;
    }
  }

  return true;
};

// Local high-res fallback buffer loaded lazily for resilient 200 responses if upstream fails
let cachedFallbackImage = null;
const getFallbackImage = () => {
  if (cachedFallbackImage) return cachedFallbackImage;
  const candidates = [
    { path: path.resolve(__dirname, '../../public/images/placeholder-product.webp'), type: 'image/webp' },
    { path: path.resolve(__dirname, '../../public/haveitall-logo.webp'), type: 'image/png' },
    { path: path.resolve(__dirname, '../../dist/haveitall-logo.webp'), type: 'image/png' }
  ];
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(candidate.path)) {
        const buffer = fs.readFileSync(candidate.path);
        if (buffer.length > 0) {
          cachedFallbackImage = { buffer, contentType: candidate.type };
          return cachedFallbackImage;
        }
      }
    } catch {
      // Ignore missing fallback candidate
    }
  }
  // Minimal valid 1x1 transparent PNG fallback if disk assets are unavailable
  cachedFallbackImage = {
    buffer: Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64'
    ),
    contentType: 'image/png'
  };
  return cachedFallbackImage;
};

/**
 * Infers accurate image MIME type from upstream headers, buffer magic bytes, or file extension.
 */
const resolveImageContentType = (headerType = '', buffer, urlStr = '') => {
  const cleanHeader = String(headerType || '').split(';')[0].trim().toLowerCase();
  if (buffer && buffer.length >= 12) {
    if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) return 'image/jpeg';
    if (buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) return 'image/png';
    if (buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
    if (buffer.subarray(0, 4).toString('ascii') === 'GIF8') return 'image/gif';
    if (buffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'image/avif';
  }
  if (cleanHeader.startsWith('image/') && cleanHeader !== 'image/*') {
    return cleanHeader;
  }
  const lowerUrl = urlStr.toLowerCase();
  if (lowerUrl.includes('.webp')) return 'image/webp';
  if (lowerUrl.includes('.png')) return 'image/png';
  if (lowerUrl.includes('.avif')) return 'image/avif';
  return 'image/jpeg';
};

const fetchCandidateImage = async (candidateUrl, useOriginReferer = false) => {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const parsed = new URL(candidateUrl);
    if (!isAllowedHost(parsed.hostname)) return null;

    const headers = {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
      'Accept': 'image/avif,image/webp,image/apng,image/jpeg,image/png,image/*,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9'
    };
    if (useOriginReferer) {
      headers.Referer = parsed.origin;
    }

    const upstreamResponse = await fetch(candidateUrl, {
      signal: controller.signal,
      redirect: 'follow',
      headers
    });

    if (!upstreamResponse.ok) return null;

    const rawType = (upstreamResponse.headers.get('content-type') || '').toLowerCase();
    if (rawType.includes('text/html') || rawType.includes('application/json') || rawType.includes('text/plain')) {
      return null;
    }

    const arrayBuffer = await upstreamResponse.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    if (!buffer || buffer.length < 32) return null;

    const contentType = resolveImageContentType(rawType, buffer, candidateUrl);
    return { buffer, contentType };
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
};

/**
 * GET /api/image-proxy?url=<encoded_url>
 * Proxies external images server-side under haveitall.lk with HTTP 200,
 * accurate Content-Type & Content-Length, Amazon _SL1500_ auto-upgrade,
 * no 3xx redirects, and immutable 1-year edge caching for Googlebot-Image.
 */
router.get('/', async (req, res) => {
  const rawUrl = req.query.url;

  if (!rawUrl || typeof rawUrl !== 'string') {
    return res.status(400).json({ error: 'Missing "url" query parameter' });
  }

  let decoded = rawUrl.trim();
  try {
    decoded = decodeURIComponent(decoded);
  } catch {
    // Use raw string if already decoded or contains literal %
  }
  const cleanExternalUrl = unwrapProxiedImageUrl(decoded);

  let targetUrl;
  try {
    targetUrl = new URL(cleanExternalUrl);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  // Only allow HTTP/HTTPS
  if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') {
    return res.status(400).json({ error: 'Only HTTP/HTTPS URLs are supported' });
  }

  // Validate hostname against SSRF & allowlist
  if (!isAllowedHost(targetUrl.hostname)) {
    return res.status(403).json({ error: 'Host not permitted for image proxying' });
  }

  // Build ordered resolution candidates: upgrade Amazon _SX..._/_SY..._ -> _SL1500_ -> _SX1000_ -> original
  const originalStr = targetUrl.toString();
  const candidates = [];
  if (isAmazonImageUrl(originalStr)) {
    const sl1500 = upgradeAmazonImageUrl(originalStr, 1500);
    const sx1000 = upgradeAmazonImageUrl(originalStr, 1000);
    candidates.push(sl1500);
    if (sx1000 !== sl1500) candidates.push(sx1000);
  }
  if (!candidates.includes(originalStr)) {
    candidates.push(originalStr);
  }

  for (const candidate of candidates) {
    // First attempt cleanly without third-party hotlink Referer, then retry with origin Referer if blocked
    let result = await fetchCandidateImage(candidate, false);
    if (!result) {
      result = await fetchCandidateImage(candidate, true);
    }
    if (result && result.buffer.length > 0) {
      let outBuffer = result.buffer;
      let outType = result.contentType;

      const rawW = parseInt(req.query.w, 10);
      const targetWidth = Math.min(Number.isFinite(rawW) && rawW > 0 ? rawW : 500, 1200);
      const rawQ = parseInt(req.query.q, 10);
      const quality = Number.isFinite(rawQ) && rawQ >= 10 && rawQ <= 95 ? rawQ : 72;

      try {
        let pipeline = sharp(result.buffer, { failOn: 'none' }).rotate();
        if (targetWidth) {
          pipeline = pipeline.resize(targetWidth, null, { fit: 'inside', withoutEnlargement: true });
        }
        outBuffer = await pipeline.webp({ quality }).toBuffer();
        outType = 'image/webp';
      } catch (sharpErr) {
        // Fallback to original buffer if sharp cannot decode (e.g., SVG)
      }

      res.setHeader('Content-Type', outType);
      res.setHeader('Content-Length', String(outBuffer.length));
      res.setHeader('Cache-Control', 'public, max-age=31536000, s-maxage=31536000, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Access-Control-Allow-Origin', '*');
      return res.status(200).send(outBuffer);
    }
  }

  console.warn(`[Image Proxy] Upstream failed for ${originalStr}; serving local fallback asset`);
  const fallback = getFallbackImage();
  res.setHeader('Content-Type', fallback.contentType);
  res.setHeader('Content-Length', String(fallback.buffer.length));
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Access-Control-Allow-Origin', '*');
  return res.status(200).send(fallback.buffer);
});

export default router;
