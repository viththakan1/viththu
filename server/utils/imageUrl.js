const SITE_URL = 'https://haveitall.lk';

/**
 * Checks whether a URL belongs to Amazon's image CDNs.
 */
export const isAmazonImageUrl = (url = '') => {
  if (!url || typeof url !== 'string') return false;
  return (
    url.includes('media-amazon.com') ||
    url.includes('images-amazon.com') ||
    url.includes('ssl-images-amazon.com') ||
    url.includes('amazon.com/images')
  );
};

/**
 * Unwraps any previously-proxied HaveItAll image proxy URL back to its underlying external source.
 */
export const unwrapProxiedImageUrl = (url = '') => {
  if (!url || typeof url !== 'string') return '';
  let current = url.trim();
  for (let i = 0; i < 2; i += 1) {
    if (!current.includes('/api/image-proxy') && !current.includes('/image-proxy?')) break;
    try {
      const parsed = current.startsWith('http') ? new URL(current) : new URL(current, SITE_URL);
      const inner = parsed.searchParams.get('url');
      if (!inner) break;
      current = inner.trim();
    } catch {
      break;
    }
  }
  return current;
};

/**
 * Upgrades Amazon CDN image URL suffixes (e.g. _SX522_, _SY300_, _AC_UL320_) to high-res _SL1500_
 * so every indexed product photo exceeds Google Search's 500x500px minimum.
 */
export const upgradeAmazonImageUrl = (url = '', size = 1500) => {
  const unwrapped = unwrapProxiedImageUrl(url);
  if (!isAmazonImageUrl(unwrapped)) return unwrapped;
  try {
    const [pathPart, queryPart] = unwrapped.split('?');
    let optimizedPath = pathPart;
    if (/\._[^/]+\./.test(pathPart)) {
      optimizedPath = pathPart.replace(/\._[^/]+\./, `._SL${size}_.`);
    } else {
      optimizedPath = pathPart.replace(/\.([a-zA-Z0-9]+)$/, `._SL${size}_.$1`);
    }
    return queryPart ? `${optimizedPath}?${queryPart}` : optimizedPath;
  } catch {
    return unwrapped;
  }
};

/**
 * Produces the canonical first-party HTTPS image URL shared identically across SSR HTML,
 * Open Graph meta tags, Twitter cards, Schema.org JSON-LD, XML Sitemaps, and React components.
 */
export const toCanonicalProxiedImageUrl = (url, { siteUrl = SITE_URL, fallback = `${SITE_URL}/haveitall-logo.webp` } = {}) => {
  if (!url || typeof url !== 'string') return fallback;
  const trimmed = unwrapProxiedImageUrl(url);
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return fallback;
  }
  if (trimmed.startsWith(`${siteUrl}/`) || trimmed === siteUrl) {
    return trimmed;
  }
  if (trimmed.startsWith('/')) {
    return `${siteUrl}${trimmed}`;
  }
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
    const upgraded = upgradeAmazonImageUrl(trimmed, 1500);
    return `${siteUrl}/api/image-proxy?url=${encodeURIComponent(upgraded)}`;
  }
  return fallback;
};
