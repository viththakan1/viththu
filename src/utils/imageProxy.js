/**
 * Server-Side Image Proxy Helper
 * Rewrites any external image URL (Amazon, Unsplash, Google, etc.) to the first-party
 * haveitall.lk image proxy endpoint (/api/image-proxy?url=...) so that Safari Privacy Report
 * and browser network tabs show zero third-party requests.
 */

const SITE_ORIGIN = 'https://haveitall.lk';

const isAmazonUrl = (url = '') => (
  url.includes('media-amazon.com') ||
  url.includes('images-amazon.com') ||
  url.includes('ssl-images-amazon.com') ||
  url.includes('amazon.com/images')
);

const unwrapProxyUrl = (url = '') => {
  let current = String(url || '').trim();
  for (let i = 0; i < 2; i += 1) {
    if (!current.includes('/api/image-proxy') && !current.includes('/image-proxy?')) break;
    try {
      const parsed = current.startsWith('http') ? new URL(current) : new URL(current, SITE_ORIGIN);
      const inner = parsed.searchParams.get('url');
      if (!inner) break;
      current = inner.trim();
    } catch {
      break;
    }
  }
  return current;
};

const normalizeExternalImageUrl = (url = '') => {
  const unwrapped = unwrapProxyUrl(url);
  if (!isAmazonUrl(unwrapped)) return unwrapped;
  try {
    const [pathPart, queryPart] = unwrapped.split('?');
    // Preserve explicit high-res Amazon modifiers (_SL1500_, _SL1000_, _SX1000_, _SX1500_), upgrade small ones (_SX522_, _SY300_, etc.) to _SL1500_
    if (/\._(?:SL|SX|SY)(?:1\d{3}|2\d{3}|[6-9]\d{2})_\./.test(pathPart)) {
      return queryPart ? `${pathPart}?${queryPart}` : pathPart;
    }
    let upgradedPath = pathPart;
    if (/\._[^/]+\./.test(pathPart)) {
      upgradedPath = pathPart.replace(/\._[^/]+\./, '._SL1500_.');
    } else {
      upgradedPath = pathPart.replace(/\.([a-zA-Z0-9]+)$/, '._SL1500_.$1');
    }
    return queryPart ? `${upgradedPath}?${queryPart}` : upgradedPath;
  } catch {
    return unwrapped;
  }
};

/**
 * Check if a URL points to an external third-party host
 */
export const isExternalUrl = (url) => {
  if (!url || typeof url !== 'string') return false;
  const trimmed = url.trim();
  const wq = [
    options.width ? `&w=${Math.min(Math.round(options.width), 1200)}` : '',
    options.quality ? `&q=${Math.round(options.quality)}` : ''
  ].join('');
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:') || trimmed.startsWith('/')) {
    return false;
  }
  try {
    const parsed = new URL(trimmed);
    const host = parsed.hostname.toLowerCase();
    if (host === 'haveitall.lk' || host === 'www.haveitall.lk' || host === 'localhost' || host === '127.0.0.1') {
      return false;
    }
    return true;
  } catch {
    return false;
  }
};

/**
 * Proxy an image URL through haveitall.lk's server-side image proxy
 *
 * @param {string} url - Original image URL
 * @param {Object} [options]
 * @param {boolean} [options.absolute=false] - If true, returns an absolute URL (https://haveitall.lk/api/image-proxy?...)
 * @param {string} [options.fallback='/images/placeholder-product.webp'] - Fallback path if url is empty
 * @returns {string} Proxied first-party image URL
 */
export const proxyImageUrl = (url, options = {}) => {
  const { absolute = false, fallback = '/images/placeholder-product.webp' } = options;
  const base = absolute ? SITE_ORIGIN : '';

  if (!url || typeof url !== 'string' || !url.trim()) {
    return fallback ? `${base}${fallback.startsWith('/') ? fallback : `/${fallback}`}` : '';
  }

  const trimmed = url.trim();
  const wq = [
    options.width ? `&w=${Math.min(Math.round(options.width), 1200)}` : '',
    options.quality ? `&q=${Math.round(options.quality)}` : ''
  ].join('');

  // Keep inline base64 and client-created blob URLs untouched
  if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return trimmed;
  }

  // Handle local relative paths (/images/..., /favicon..., etc.)
  if (trimmed.startsWith('/')) {
    if (trimmed.startsWith('/api/image-proxy') || trimmed.startsWith('/image-proxy')) {
      const unwrapped = normalizeExternalImageUrl(trimmed);
      if (unwrapped.startsWith('http://') || unwrapped.startsWith('https://')) {
        return `${base}/api/image-proxy?url=${encodeURIComponent(unwrapped)}${wq}`;
      }
      return `${base}${trimmed}`;
    }
    return `${base}${trimmed}`;
  }

  // Handle haveitall.lk or localhost URLs
  if (trimmed.startsWith(SITE_ORIGIN) || trimmed.startsWith('http://localhost') || trimmed.startsWith('http://127.0.0.1')) {
    if (trimmed.includes('/api/image-proxy') || trimmed.includes('/image-proxy')) {
      const unwrapped = normalizeExternalImageUrl(trimmed);
      if (unwrapped.startsWith('http://') || unwrapped.startsWith('https://')) {
        return `${base}/api/image-proxy?url=${encodeURIComponent(unwrapped)}${wq}`;
      }
      return absolute ? (trimmed.startsWith('http://localhost') ? trimmed.replace(/^http:\/\/localhost:\d+/, SITE_ORIGIN) : trimmed) : trimmed.replace(/^(https?:\/\/[^/]+)/, '');
    }
    return absolute ? trimmed : trimmed.replace(/^(https?:\/\/[^/]+)/, '');
  }

  // External third-party URL (Amazon, Unsplash, Google, etc.) -> Upgrade & Route through proxy
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const normalized = normalizeExternalImageUrl(trimmed);
    const encoded = encodeURIComponent(normalized);
    return `${base}/api/image-proxy?url=${encoded}${wq}`;
  }

  return trimmed;
};

export default proxyImageUrl;
