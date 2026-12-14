// Cloudflare Pages Function: proxies API & SSR SEO routes to Node.js backend (BACKEND_ORIGIN)
// while serving static assets (/assets/*, /images/*, /haveitall-logo.webp) directly from Cloudflare Pages.

const SSR_PREFIXES = ['/product/', '/brand/', '/category/'];
const SSR_EXACT = new Set([
  '/',
  '/shop',
  '/cosmetics',
  '/appliances',
  '/fashion',
  '/brands',
  '/order-tracking',
  '/track-order',
  '/faq',
  '/contact',
  '/sitemap.xml',
  '/sitemap',
  '/sitemap_index.xml',
  '/sitemap-index.xml',
  '/robots.txt',
  '/llms.txt',
  '/llms-full.txt'
]);

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const path = url.pathname;

  // Always serve static files directly from Cloudflare Pages CDN
  if (
    path.startsWith('/assets/') ||
    path.startsWith('/images/') ||
    path === '/haveitall-logo.webp' ||
    path === '/favicon.ico' ||
    path === '/manifest.json'
  ) {
    return env.ASSETS.fetch(request);
  }

  const isApi = path.startsWith('/api/');
  const isSsr = SSR_EXACT.has(path) || SSR_PREFIXES.some((p) => path.startsWith(p));

  if ((isApi || isSsr) && env.BACKEND_ORIGIN) {
    const targetUrl = `${env.BACKEND_ORIGIN.replace(/\/+$/, '')}${path}${url.search}`;
    const proxyReq = new Request(targetUrl, {
      method: request.method,
      headers: request.headers,
      body: request.method !== 'GET' && request.method !== 'HEAD' ? request.body : undefined,
      redirect: 'manual'
    });
    return fetch(proxyReq);
  }

  // Fallback to Cloudflare Pages static assets / SPA index.html
  const assetRes = await env.ASSETS.fetch(request);
  if (assetRes.status === 404 && !path.includes('.')) {
    return env.ASSETS.fetch(new Request(new URL('/index.html', url.origin), request));
  }
  return assetRes;
}
