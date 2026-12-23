// Cloudflare Worker entry: proxies API & SSR SEO routes to BACKEND_ORIGIN (Render)
// and serves static assets from ./dist via env.ASSETS.

const SSR_PREFIXES = ['/product/', '/brand/', '/brands/', '/category/'];
const SSR_EXACT = new Set([
  '/',
  '/shop',
  '/products',
  '/cosmetics',
  '/appliances',
  '/fashion',
  '/brands',
  '/about',
  '/contact',
  '/return-policy',
  '/shipping-returns',
  '/privacy-policy',
  '/terms-of-service',
  '/terms',
  '/order-tracking',
  '/track-order',
  '/sitemap.xml',
  '/sitemap',
  '/sitemap_index.xml',
  '/sitemap-index.xml',
  '/robots.txt',
  '/llms.txt',
  '/llms-full.txt',
  '/.well-known/ard.json',
  '/.well-known/ai.txt',
  '/feed.xml',
  '/ai/summary.json',
  '/ai/faq.json',
  '/ai/service.json',
  '/products-feed.csv'
]);

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Serve /images/ from Cloudflare Worker Assets if present, otherwise fall back to BACKEND_ORIGIN (newly uploaded WebPs on Render)
    if (path.startsWith('/images/')) {
      const assetRes = await env.ASSETS.fetch(request);
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (assetRes.ok && !ct.includes('text/html')) {
        return assetRes;
      }
      if (env.BACKEND_ORIGIN) {
        const targetUrl = `${env.BACKEND_ORIGIN.replace(/\/+$/, '')}${path}${url.search}`;
        return fetch(new Request(targetUrl, {
          method: request.method,
          headers: request.headers,
          redirect: 'manual'
        }));
      }
      return assetRes;
    }

    // Serve static files from Cloudflare Worker Assets, falling back to BACKEND_ORIGIN when Render has a newer build
    if (
      path.startsWith('/assets/') ||
      path === '/haveitall-logo.webp' ||
      path === '/favicon.ico' ||
      path === '/manifest.json' ||
      path === '/site.webmanifest'
    ) {
      const assetRes = await env.ASSETS.fetch(request);
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (assetRes.ok && !ct.includes('text/html')) {
        return assetRes;
      }
      if (env.BACKEND_ORIGIN) {
        const targetUrl = `${env.BACKEND_ORIGIN.replace(/\/+$/, '')}${path}${url.search}`;
        return fetch(new Request(targetUrl, {
          method: request.method,
          headers: request.headers,
          redirect: 'manual'
        }));
      }
      return assetRes;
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

    return env.ASSETS.fetch(request);
  }
};
