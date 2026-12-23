import { toSlug, createSlug, isCleanSlug } from './slug.js';
import { toCanonicalProxiedImageUrl } from './imageUrl.js';
import {
  buildProductSeoTitle,
  buildProductMetaDescription,
  buildProductAlternateNames,
  buildProductOfferSchema,
  getPrimaryProductSize,
  buildProductDisplayHeading,
  buildProductImageAlt,
  buildBrandSeoTitle,
  buildBrandMetaDescription,
  buildBrandHeading,
  buildBrandIntroCopy
} from '../../client/src/utils/productSeo.js';
import { INITIAL_PRODUCTS, INITIAL_BRANDS, INITIAL_CATEGORIES } from '../../client/src/data/initialData.js';

const SITE_URL = 'https://haveitall.lk';

const escapeHtml = (str = '') => {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

/**
 * Injects or replaces the server-rendered semantic HTML inside <div id="root">
 * Replaces any existing fallback content (such as <main class="ssr-homepage-container">)
 */
export const replaceRootContent = (html, content) => {
  if (!html) return html;
  if (html.includes('<div id="root"></div>')) {
    return html.replace('<div id="root"></div>', `<div id="root">${content}</div>`);
  }
  // Matches <div id="root">...</div> up to the closing </div> right before <script or </body>
  const rootRegex = /<div id=["']root["']>([\s\S]*?)<\/div>(?=\s*<script|\s*<\/body>)/i;
  if (rootRegex.test(html)) {
    return html.replace(rootRegex, `<div id="root">${content}</div>`);
  }
  // Secondary fallback if <main class="ssr-homepage-container"> exists inside root
  const mainRegex = /<main class=["']ssr-homepage-container["']>[\s\S]*?<\/main>/i;
  if (mainRegex.test(html)) {
    return html.replace(mainRegex, content);
  }
  return html;
};

/**
 * Rewrites any external image URL to use HaveItAll's first-party image proxy endpoint
 * with automatic Amazon _SL1500_ high-resolution normalization.
 */
export const toProxiedImageUrl = (url) => {
  return toCanonicalProxiedImageUrl(url, {
    siteUrl: SITE_URL,
    fallback: `${SITE_URL}/haveitall-logo.webp`
  });
};

/**
 * Generates SEO-compliant robots.txt content with Googlebot-Image & AI search engine declarations
 */
export const generateRobotsTxt = () => {
  return `# HaveItAll.lk - 100% Authentic Skincare, Supplements & Cosmetics in Sri Lanka
User-agent: *
Allow: /
Allow: /api/image-proxy
Allow: /image-proxy
Allow: /product/
Allow: /brand/
Allow: /category/
Allow: /shop
Allow: /sitemap.xml
Disallow: /admin
Disallow: /admin/
Disallow: /vendor
Disallow: /vendor/
Disallow: /dropshipper
Disallow: /dropshipper/
Disallow: /api/

# Google Search & Googlebot-Image explicit image crawling permission
User-agent: Googlebot
Allow: /
Allow: /api/image-proxy
Allow: /image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: Googlebot-Image
Allow: /
Allow: /api/image-proxy
Allow: /image-proxy
Allow: /product/
Allow: /brand/
Allow: /category/
Allow: /shop
Allow: /images/
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

# Explicitly Allow AI Search Engines and Conversational Discovery Agents
User-agent: GPTBot
Allow: /
Allow: /api/image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: OAI-SearchBot
Allow: /
Allow: /api/image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: ChatGPT-User
Allow: /

User-agent: ClaudeBot
Allow: /
Allow: /api/image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: PerplexityBot
Allow: /
Allow: /api/image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: Applebot-Extended
Allow: /
Allow: /api/image-proxy
Disallow: /admin
Disallow: /vendor
Disallow: /dropshipper
Disallow: /api/

User-agent: Google-Extended
Allow: /

User-agent: anthropic-ai
Allow: /

User-agent: FacebookBot
Allow: /

User-agent: Amazonbot
Allow: /

# Restrict Aggressive Model-Training Scrapers
User-agent: CCBot
Disallow: /

User-agent: Bytespider
Disallow: /

# Sitemap location
Sitemap: ${SITE_URL}/sitemap.xml
`;
};

const escapeXml = (str = '') => {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
};

export const normalizeString = (str = '') => {
  return String(str || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');
};

/**
 * Combines DB products/brands/categories with initialData fallback and generates XML sitemap
 */
export const generateSitemapXml = (dbProducts = [], dbBrands = [], dbCategories = []) => {
  const today = new Date().toISOString().split('T')[0];
  const formatDate = (date) => {
    if (!date) return today;
    try {
      const d = new Date(date);
      if (!isNaN(d.getTime())) {
        return d.toISOString().split('T')[0];
      }
    } catch (e) {}
    return today;
  };

  const isEligibleProduct = (p) => {
    if (!p) return false;
    if (p.isDeleted === true || p.status === 'inactive') return false;
    const name = p.name || p.title || '';
    if (!name || name.toLowerCase().includes('test item') || name.toLowerCase().includes('test product')) return false;
    return true;
  };

  const productMap = new Map();
  // If active database products are available, exclusively use them so deleted or orphaned records are never included in sitemap.
  const sourceProducts = (Array.isArray(dbProducts) && dbProducts.length > 0)
    ? dbProducts
    : INITIAL_PRODUCTS;

  const isUsableImage = (img) => {
    if (!img || typeof img !== 'string') return false;
    const trimmed = img.trim();
    if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return false;
    if (trimmed.includes('placeholder-product') || trimmed.includes('placeholder-brand') || trimmed.includes('placeholder-banner')) return false;
    return trimmed.startsWith('http://') || trimmed.startsWith('https://') || trimmed.startsWith('/');
  };

  sourceProducts.filter(isEligibleProduct).forEach(p => {
    const slug = p.slug || toSlug(p.name || p.title);
    if (slug) {
      const gallery = [
        p.image,
        ...(Array.isArray(p.images) ? p.images : [])
      ].filter(isUsableImage);
      productMap.set(slug, {
        slug,
        name: p.name || p.title,
        brand: p.brand || 'HaveItAll',
        category: p.category || '',
        subCategories: Array.isArray(p.subCategories) ? p.subCategories : [],
        image: gallery[0] || '',
        images: Array.from(new Set(gallery)),
        updatedAt: p.updatedAt || p.createdAt || today
      });
    }
  });

  const brandMap = new Map();
  const sourceBrands = (Array.isArray(dbBrands) && dbBrands.length > 0)
    ? dbBrands
    : INITIAL_BRANDS;

  sourceBrands.filter(b => b && b.isDeleted !== true).forEach(b => {
    const slug = b.slug || toSlug(b.name);
    if (slug) {
      brandMap.set(slug, {
        slug,
        name: b.name,
        logo: b.logo || '',
        banner: b.banner || '',
        updatedAt: b.updatedAt || b.createdAt || today
      });
    }
  });

  // Auto-discover any active brands defined on active products
  sourceProducts.filter(isEligibleProduct).forEach(p => {
    if (p.brand && typeof p.brand === 'string') {
      const slug = toSlug(p.brand);
      if (slug && !brandMap.has(slug)) {
        brandMap.set(slug, {
          slug,
          name: p.brand,
          logo: '',
          banner: '',
          updatedAt: p.updatedAt || p.createdAt || today
        });
      }
    }
  });

  const categoryMap = new Map();
  const sourceCategories = (Array.isArray(dbCategories) && dbCategories.length > 0)
    ? dbCategories
    : INITIAL_CATEGORIES;

  sourceCategories.filter(c => c && c.isDeleted !== true).forEach(c => {
    const slug = c.slug || toSlug(c.name);
    if (slug) {
      categoryMap.set(slug, {
        slug,
        name: c.name,
        image: c.image || '',
        updatedAt: c.updatedAt || c.createdAt || today
      });
    }
  });

  // Auto-discover any active categories defined on active products
  sourceProducts.filter(isEligibleProduct).forEach(p => {
    if (p.category && typeof p.category === 'string') {
      const slug = toSlug(p.category);
      if (slug && !categoryMap.has(slug)) {
        categoryMap.set(slug, {
          slug,
          name: p.category,
          image: '',
          updatedAt: p.updatedAt || p.createdAt || today
        });
      }
    }
  });

  const allMappedProducts = Array.from(productMap.values());

  const staticUrls = [
    { loc: `${SITE_URL}/`, lastmod: today, priority: '1.0', changefreq: 'daily' },
    { loc: `${SITE_URL}/shop`, lastmod: today, priority: '0.9', changefreq: 'daily' },
    { loc: `${SITE_URL}/cosmetics`, lastmod: today, priority: '0.8', changefreq: 'daily' },
    { loc: `${SITE_URL}/appliances`, lastmod: today, priority: '0.8', changefreq: 'daily' },
    { loc: `${SITE_URL}/fashion`, lastmod: today, priority: '0.8', changefreq: 'daily' },
    { loc: `${SITE_URL}/brands`, lastmod: today, priority: '0.8', changefreq: 'weekly' },
    { loc: `${SITE_URL}/order-tracking`, lastmod: today, priority: '0.5', changefreq: 'monthly' },
    { loc: `${SITE_URL}/faq`, lastmod: today, priority: '0.5', changefreq: 'monthly' },
    { loc: `${SITE_URL}/contact`, lastmod: today, priority: '0.5', changefreq: 'monthly' },
  ];

  const categoryUrls = Array.from(categoryMap.values()).map(cat => {
    const catSlug = cat.slug || toSlug(cat.name);
    const normCat = normalizeString(cat.name);
    const topCatProd = allMappedProducts.find(p =>
      normalizeString(p.category) === normCat ||
      toSlug(p.category) === catSlug ||
      p.subCategories.some(sub => normalizeString(sub) === normCat || toSlug(sub) === catSlug)
    );
    const rawImg = isUsableImage(cat.image) ? cat.image : (topCatProd?.image || '');
    const images = rawImg
      ? [{ loc: toProxiedImageUrl(rawImg), title: `${cat.name} Products in Sri Lanka - HaveItAll.lk` }]
      : [];
    return {
      loc: `${SITE_URL}/category/${catSlug}`,
      lastmod: formatDate(cat.updatedAt),
      priority: '0.8',
      changefreq: 'weekly',
      images
    };
  });

  const brandUrls = Array.from(brandMap.values()).map(brand => {
    const brandSlug = brand.slug || toSlug(brand.name);
    const normBrand = normalizeString(brand.name);
    const topBrandProd = allMappedProducts.find(p =>
      normalizeString(p.brand) === normBrand || toSlug(p.brand) === brandSlug
    );
    const rawImg = isUsableImage(brand.logo)
      ? brand.logo
      : (isUsableImage(brand.banner) ? brand.banner : (topBrandProd?.image || ''));
    const images = rawImg
      ? [{ loc: toProxiedImageUrl(rawImg), title: `${brand.name} Official Products Sri Lanka - HaveItAll.lk` }]
      : [];
    return {
      loc: `${SITE_URL}/brand/${brandSlug}`,
      lastmod: formatDate(brand.updatedAt),
      priority: '0.8',
      changefreq: 'weekly',
      images
    };
  });

  const productUrls = allMappedProducts.map(product => {
    const canonicalSlug = product.slug || toSlug(product.name);
    const proxiedSet = new Set();
    const images = [];
    (product.images || []).forEach((img, idx) => {
      if (!isUsableImage(img)) return;
      const proxied = toProxiedImageUrl(img);
      if (proxied && !proxiedSet.has(proxied)) {
        proxiedSet.add(proxied);
        images.push({
          loc: proxied,
          title: idx === 0
            ? `${product.name} - ${product.brand || 'HaveItAll'} Sri Lanka`
            : `${product.name} - ${product.brand || 'HaveItAll'} View ${idx + 1}`
        });
      }
    });

    return {
      loc: `${SITE_URL}/product/${canonicalSlug}`,
      lastmod: formatDate(product.updatedAt),
      priority: '0.9',
      changefreq: 'daily',
      images
    };
  });

  const allUrls = [...staticUrls, ...categoryUrls, ...brandUrls, ...productUrls];

  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n';
  allUrls.forEach(u => {
    xml += '  <url>\n';
    xml += `    <loc>${escapeXml(u.loc)}</loc>\n`;
    xml += `    <lastmod>${u.lastmod || today}</lastmod>\n`;
    xml += `    <changefreq>${u.changefreq}</changefreq>\n`;
    xml += `    <priority>${u.priority}</priority>\n`;
    if (Array.isArray(u.images)) {
      u.images.forEach(img => {
        if (img && img.loc) {
          xml += '    <image:image>\n';
          xml += `      <image:loc>${escapeXml(img.loc)}</image:loc>\n`;
          xml += `      <image:title>${escapeXml(img.title || '')}</image:title>\n`;
          xml += '    </image:image>\n';
        }
      });
    }
    xml += '  </url>\n';
  });
  xml += '</urlset>\n';

  return xml;
};

export const findProduct = (idOrSlug, dbProducts = []) => {
  if (!idOrSlug) return null;
  const target = String(idOrSlug).trim().toLowerCase();
  const clean = toSlug(target);

  const isMatch = (p) => {
    if (!p) return false;
    // 1. Direct ID or MongoDB _id
    if (String(p.id || '').toLowerCase() === target || String(p.id || '') === String(idOrSlug) || String(p._id || '') === String(idOrSlug)) {
      return true;
    }
    // 2. Explicit slug match (exact or toSlug)
    if (p.slug) {
      const pSlugLower = String(p.slug).toLowerCase().trim();
      if (pSlugLower === target || pSlugLower === clean || toSlug(p.slug) === clean) {
        return true;
      }
    }
    // 3. Generated slug from product.name or product.title
    const pName = String(p.name || p.title || '').trim().toLowerCase();
    if (pName) {
      if (toSlug(pName) === clean || toSlug(pName) === toSlug(target)) return true;
      if (pName === target || pName === clean) return true;
    }
    // 4. Barcode match
    if (p.barcode && String(p.barcode).trim().toLowerCase() === clean) {
      return true;
    }
    return false;
  };

  // Search in DB products first if provided
  let found = dbProducts.find(isMatch);
  if (found) return found;

  // Search in INITIAL_PRODUCTS
  return INITIAL_PRODUCTS.find(isMatch);
};

/**
 * Finds a brand by slug, ID, or name with space-normalized matching and product auto-discovery
 */
export const findBrand = (nameOrSlug, dbBrands = [], dbProducts = []) => {
  if (!nameOrSlug) return null;
  const target = String(nameOrSlug).trim().toLowerCase();
  const clean = toSlug(target);
  const normTarget = normalizeString(target);

  let found = dbBrands.find(b =>
    (b.slug && b.slug.toLowerCase() === target) ||
    (b.slug && b.slug.toLowerCase() === clean) ||
    (b.slug && normalizeString(b.slug) === normTarget) ||
    (b.name && normalizeString(b.name) === normTarget) ||
    String(b.id).toLowerCase() === target ||
    String(b._id) === target ||
    toSlug(b.name) === clean ||
    b.name?.toLowerCase() === target
  );

  if (found) return found;

  found = INITIAL_BRANDS.find(b =>
    (b.slug && b.slug.toLowerCase() === target) ||
    (b.slug && b.slug.toLowerCase() === clean) ||
    (b.slug && normalizeString(b.slug) === normTarget) ||
    (b.name && normalizeString(b.name) === normTarget) ||
    String(b.id).toLowerCase() === target ||
    toSlug(b.name) === clean ||
    b.name?.toLowerCase() === target
  );

  if (found) return found;

  // Auto-discover brand from products in DB or initial data
  const allProds = [...dbProducts, ...INITIAL_PRODUCTS];
  const prodWithBrand = allProds.find(p =>
    p.brand && (
      normalizeString(p.brand) === normTarget ||
      toSlug(p.brand) === clean ||
      p.brand.toLowerCase() === target
    )
  );

  if (prodWithBrand) {
    const brandName = prodWithBrand.brand;
    return {
      id: `brand-${toSlug(brandName)}`,
      name: brandName,
      slug: toSlug(brandName),
      description: `Shop 100% authentic ${brandName} beauty, skincare, and cosmetics online in Sri Lanka at HaveItAll.lk with islandwide cash on delivery.`,
      logo: '',
      banner: ''
    };
  }

  return null;
};

/**
 * Finds a category by slug, ID, or name with space-normalized matching and product auto-discovery
 */
export const findCategory = (nameOrSlug, dbCategories = [], dbProducts = []) => {
  if (!nameOrSlug) return null;
  const target = String(nameOrSlug).trim().toLowerCase();
  const clean = toSlug(target);
  const normTarget = normalizeString(target);

  let found = dbCategories.find(c =>
    (c.slug && c.slug.toLowerCase() === target) ||
    (c.slug && c.slug.toLowerCase() === clean) ||
    (c.slug && normalizeString(c.slug) === normTarget) ||
    (c.name && normalizeString(c.name) === normTarget) ||
    String(c.id).toLowerCase() === target ||
    String(c._id) === target ||
    toSlug(c.name) === clean ||
    c.name?.toLowerCase() === target
  );

  if (found) return found;

  found = INITIAL_CATEGORIES.find(c =>
    (c.slug && c.slug.toLowerCase() === target) ||
    (c.slug && c.slug.toLowerCase() === clean) ||
    (c.slug && normalizeString(c.slug) === normTarget) ||
    (c.name && normalizeString(c.name) === normTarget) ||
    String(c.id).toLowerCase() === target ||
    toSlug(c.name) === clean ||
    c.name?.toLowerCase() === target
  );

  if (found) return found;

  // Auto-discover category from products in DB or initial data
  const allProds = [...dbProducts, ...INITIAL_PRODUCTS];
  const prodWithCat = allProds.find(p =>
    (p.category && (normalizeString(p.category) === normTarget || toSlug(p.category) === clean)) ||
    (Array.isArray(p.subCategories) && p.subCategories.some(sub => normalizeString(sub) === normTarget || toSlug(sub) === clean))
  );

  if (prodWithCat) {
    const catName = prodWithCat.category || clean.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    return {
      id: `cat-${toSlug(catName)}`,
      name: catName,
      slug: toSlug(catName),
      description: `Buy authentic ${catName} products online in Sri Lanka at HaveItAll.lk with islandwide delivery.`
    };
  }

  return null;
};

/**
 * Injects or replaces SEO metadata, OpenGraph, Canonical, Schema.org JSON-LD and pre-rendered semantic HTML
 */
const normalizeFaqs = (faqs) => {
  if (!Array.isArray(faqs)) return [];
  return faqs
    .map((f) => ({
      q: String(f?.q || f?.question || '').trim(),
      a: String(f?.a || f?.answer || '').trim()
    }))
    .filter((f) => f.q && f.a);
};

const renderFaqSectionHtml = (faqs = []) => {
  if (!faqs.length) return '';
  return `
    <section aria-label="Frequently Asked Questions" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:24px;margin-top:24px;">
      <h2 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 16px 0;">Frequently Asked Questions</h2>
      ${faqs.map((f) => `
        <div style="padding:12px 0;border-top:1px solid #f1f5f9;">
          <h3 style="font-size:15px;font-weight:700;color:#0f172a;margin:0 0 6px 0;">${escapeHtml(f.q)}</h3>
          <p style="font-size:14px;color:#475569;margin:0;line-height:1.6;">${escapeHtml(f.a)}</p>
        </div>
      `).join('')}
    </section>
  `;
};

const buildFaqJsonLd = (faqs = []) => {
  if (!faqs.length) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: f.a
      }
    }))
  };
};

export const renderSSRHtml = (pathname, baseHtml, { products = [], brands = [], categories = [], reviews = [], banners = [], settings = null } = {}) => {
  const effectiveCatalogProducts = (Array.isArray(products) && products.length > 0)
    ? products
    : INITIAL_PRODUCTS;
  const isUsableImg = (img) => {
    if (!img || typeof img !== 'string') return false;
    const t = img.trim();
    if (!t || t.startsWith('data:') || t.startsWith('blob:')) return false;
    if (t.includes('placeholder-product') || t.includes('placeholder-brand') || t.includes('placeholder-banner')) return false;
    return true;
  };
  const cleanPath = pathname.split('?')[0].replace(/\/+$/, '') || '/';

  // 1. Check legacy typo department redirects (HTTP 301)
  if (cleanPath === '/cosmatics' || cleanPath.startsWith('/cosmatics/')) {
    return { redirect: cleanPath.replace('/cosmatics', '/cosmetics'), status: 301 };
  }
  if (cleanPath === '/applieances' || cleanPath.startsWith('/applieances/')) {
    return { redirect: cleanPath.replace('/applieances', '/appliances'), status: 301 };
  }
  if (cleanPath === '/suppliments' || cleanPath.startsWith('/suppliments/')) {
    return { redirect: cleanPath.replace('/suppliments', '/supplements'), status: 301 };
  }
  if (cleanPath === '/category/suppliments' || cleanPath.startsWith('/category/suppliments/')) {
    return { redirect: cleanPath.replace('/category/suppliments', '/category/supplements'), status: 301 };
  }
  if (cleanPath === '/category/applieances' || cleanPath.startsWith('/category/applieances/')) {
    return { redirect: cleanPath.replace('/category/applieances', '/category/appliances'), status: 301 };
  }

  // 2. Check Product Detail Page
  const productMatch = cleanPath.match(/^\/product\/(.+)$/);
  if (productMatch) {
    const rawParam = decodeURIComponent(productMatch[1]);
    const normalizedParam = rawParam.toLowerCase().trim();

    // Explicit 301 redirects for consolidated/legacy Chicnutrix URLs
    const LEGACY_PRODUCT_REDIRECTS = {
      'chicnutrix-glow-glutathione-tablets': '/product/chicnutrix-glow-glutathione-effervescent-tablets-with-vitamin-c',
      '1793250167558': '/product/chicnutrix-glow-glutathione-marine-collagen'
    };
    if (LEGACY_PRODUCT_REDIRECTS[normalizedParam]) {
      return { redirect: LEGACY_PRODUCT_REDIRECTS[normalizedParam], status: 301 };
    }

    // Legacy dummy/seed product slugs: 301 if a real MongoDB product exists, otherwise 410 Gone
    const GONE_DUMMY_SLUGS = new Set([
      'ceramide-barrier-hydrating-daily-cleanser',
      'madagascar-centella-soothing-barrier-cream',
      'oziva-phyto-ceramides-skin-hydration-capsules',
      'velvet-matte-weightless-liquid-lipstick',
      'luminous-silk-radiance-liquid-foundation-spf-25',
      'rosemary-scalp-and-hair-strengthening-growth-oil',
      'ultralight-invisible-gel-sunscreen-spf-50-pa',
      'midnight-amber-and-sandalwood-eau-de-parfum',
      'pure-rosewater-facial-mist-and-botanical-toner'
    ]);
    if (GONE_DUMMY_SLUGS.has(normalizedParam)) {
      const realMatch = Array.isArray(products)
        ? products.find((p) => p && p.isDeleted !== true && p.status !== 'inactive' && (p.slug === normalizedParam || toSlug(p.name || p.title || '') === normalizedParam))
        : null;
      if (realMatch) {
        const realSlug = realMatch.slug || toSlug(realMatch.name || realMatch.title || realMatch.id);
        if (realSlug && realSlug !== normalizedParam) {
          return { redirect: `/product/${realSlug}`, status: 301 };
        }
      } else {
        const goneTitle = 'Product Permanently Removed (410) | HaveItAll.lk';
        const goneDesc = 'This product is no longer available on HaveItAll.lk. Explore 100% authentic skincare, cosmetics, and supplements in Sri Lanka.';
        let html = replaceHeadSeo(baseHtml, {
          title: goneTitle,
          description: goneDesc,
          canonicalUrl: null,
          robots: 'noindex, nofollow',
          initialData: { type: 'product', product: null, notFound: true, gone: true }
        });
        const goneContent = `
          <main class="ssr-410-container" style="max-width:800px;margin:80px auto;padding:32px 16px;text-align:center;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
            <h1 style="font-size:32px;font-weight:800;margin-bottom:12px;color:#0f172a;">Product No Longer Available (410)</h1>
            <p style="font-size:16px;color:#475569;margin-bottom:24px;">This item has been permanently removed from our catalog.</p>
            <a href="/shop" style="display:inline-block;padding:12px 24px;background:#00838f;color:#ffffff;border-radius:8px;text-decoration:none;font-weight:700;">Browse Authentic Products</a>
          </main>
        `;
        html = replaceRootContent(html, goneContent);
        return { html, status: 410 };
      }
    }

    const product = findProduct(rawParam, products);

    if (!product) {
      const notFoundTitle = 'Product Not Found (404) | HaveItAll.lk';
      const notFoundDesc = 'The requested product could not be found or is no longer available on HaveItAll.lk. Explore 100% authentic skincare, cosmetics, and supplements in Sri Lanka.';
      let html = replaceHeadSeo(baseHtml, {
        title: notFoundTitle,
        description: notFoundDesc,
        canonicalUrl: null,
        robots: 'noindex, nofollow',
        initialData: {
          type: 'product',
          product: null,
          notFound: true
        }
      });
      const notFoundContent = `
        <main class="ssr-404-container" style="max-width:800px;margin:80px auto;padding:32px 16px;text-align:center;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
          <h1 style="font-size:32px;font-weight:800;margin-bottom:12px;color:#0f172a;">Product Not Found (404)</h1>
          <p style="font-size:16px;color:#64748b;margin-bottom:24px;line-height:1.5;">The product you are looking for does not exist or has been removed from our catalog.</p>
          <a href="/shop" style="display:inline-block;padding:12px 28px;background:#00838f;color:#ffffff;text-decoration:none;font-weight:700;border-radius:12px;box-shadow:0 4px 12px rgba(0,131,143,0.25);">Browse All Products</a>
        </main>
      `;
      html = replaceRootContent(html, notFoundContent);
      return { html, status: 404 };
    }

    const canonicalSlug = (product.slug && toSlug(product.slug)) || toSlug(product.name || product.title || product.id);
    // If param is numeric, encoded, uppercase, or differs from canonical slug -> 301 Redirect
    if (rawParam !== canonicalSlug) {
      return { redirect: `/product/${canonicalSlug}`, status: 301 };
    }

    const formattedPrice = Number(product.price || 0).toLocaleString('en-LK');
    const brandName = product.brand || 'HaveItAll';
    const title = buildProductSeoTitle(product);
    const description = buildProductMetaDescription(product);
    const alternateNames = buildProductAlternateNames(product);
    const primarySize = getPrimaryProductSize(product);
    const displayHeading = buildProductDisplayHeading(product);
    const canonicalUrl = `${SITE_URL}/product/${canonicalSlug}`;
    const rawGallery = [
      product.image,
      ...(Array.isArray(product.images) ? product.images : [])
    ].filter(isUsableImg);
    const dedupedProxied = Array.from(new Set(rawGallery.map(img => toProxiedImageUrl(img))));
    const safeImages = dedupedProxied.length > 0 ? dedupedProxied : [`${SITE_URL}/haveitall-logo.webp`];
    const imageUrl = safeImages[0];
    const formulation = product.formulation || product.fabric || 'Standard Formulation';

    // Collect real product reviews if present (avoid sitewide 'general' reviews leaking onto unreviewed SKUs unless matched)
    const productIdStr = String(product.id || '');
    const productMongoIdStr = String(product._id || '');
    const matchedReviews = (Array.isArray(reviews) ? reviews : []).filter(r =>
      r && (
        (productIdStr && String(r.productId || '') === productIdStr) ||
        (productMongoIdStr && String(r.productId || '') === productMongoIdStr)
      )
    );
    const fallbackReviewCount = Number(product.reviews || 0);
    const fallbackRatingValue = Number(product.rating || 0);

    const productSchemaNode = {
      "@type": "Product",
      "name": displayHeading || product.name,
      "url": canonicalUrl,
      ...(alternateNames.length > 0 ? { "alternateName": alternateNames } : {}),
      "category": product.category || 'Skincare',
      ...(primarySize ? { "size": primarySize } : {}),
      "image": safeImages,
      "description": product.description || description,
      "sku": String(product.barcode || product.id || canonicalSlug),
      "mpn": String(product.barcode || product.id || canonicalSlug),
      "brand": {
        "@type": "Brand",
        "name": brandName
      },
      "offers": buildProductOfferSchema(product, canonicalUrl)
    };

    if (matchedReviews.length > 0) {
      const avgRating = (
        matchedReviews.reduce((acc, r) => acc + Number(r.rating || 5), 0) / matchedReviews.length
      ).toFixed(1);
      productSchemaNode.aggregateRating = {
        "@type": "AggregateRating",
        "ratingValue": avgRating,
        "reviewCount": String(matchedReviews.length),
        "bestRating": "5",
        "worstRating": "1"
      };
      productSchemaNode.review = matchedReviews.slice(0, 10).map(r => ({
        "@type": "Review",
        "author": {
          "@type": "Person",
          "name": r.author || 'Verified Customer'
        },
        "reviewRating": {
          "@type": "Rating",
          "ratingValue": String(r.rating || 5),
          "bestRating": "5",
          "worstRating": "1"
        },
        "reviewBody": r.comment || '',
        ...(r.date ? { "datePublished": String(r.date).split('T')[0] } : {})
      }));
    } else if (fallbackReviewCount > 0 && fallbackRatingValue > 0) {
      productSchemaNode.aggregateRating = {
        "@type": "AggregateRating",
        "ratingValue": String(fallbackRatingValue),
        "reviewCount": String(fallbackReviewCount),
        "bestRating": "5",
        "worstRating": "1"
      };
    }

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);
    const modifiedIso = product.updatedAt ? new Date(product.updatedAt).toISOString() : nowIso;
    const modifiedDate = modifiedIso.slice(0, 10);

    const existingFaqs = normalizeFaqs(product.faqs);
    const defaultProductFaqs = [
      {
        q: `Is ${displayHeading} on HaveItAll.lk genuine and batch-verified?`,
        a: `Yes. HaveItAll.lk sources ${displayHeading} by ${brandName} from authorized distributors with verifiable manufacturer batch codes and factory-sealed packaging.`
      },
      {
        q: `What is the price of ${displayHeading} in Sri Lanka?`,
        a: `${displayHeading} is priced at LKR ${formattedPrice} on HaveItAll.lk with transparent islandwide delivery and no hidden fees.`
      },
      {
        q: `How does islandwide Cash on Delivery work for ${brandName} products?`,
        a: `Place your order online and choose Cash on Delivery or bank transfer. Your sealed parcel is delivered across all 25 districts in Sri Lanka within 2 to 4 business days, and you pay the courier at your doorstep.`
      }
    ];
    const productFaqs = existingFaqs.length > 0 ? existingFaqs : defaultProductFaqs;
    const productFaqJsonLd = buildFaqJsonLd(productFaqs);

    const spellingNote = /moisturiser/i.test(displayHeading)
      ? ` (also commonly searched as ${displayHeading.replace(/moisturiser/gi, 'Moisturizer')})`
      : (/moisturizer/i.test(displayHeading)
        ? ` (also commonly searched as ${displayHeading.replace(/moisturizer/gi, 'Moisturiser')})`
        : '');

    const productHowToSteps = [
      {
        name: `Order ${displayHeading} Online`,
        text: `Add ${displayHeading} (LKR ${formattedPrice}) to your cart on HaveItAll.lk and enter your Sri Lankan delivery address.`
      },
      {
        name: 'Choose Cash on Delivery or Bank Transfer',
        text: 'Select Cash on Delivery to pay in cash at your doorstep, or complete a direct bank transfer.'
      },
      {
        name: 'Verify Packaging & Apply Daily',
        text: 'Inspect the sealed batch code upon delivery within 2 to 4 business days and use consistently as part of your daily routine.'
      }
    ];

    const schemaOrg = {
      "@context": "https://schema.org",
      "@graph": [
        productSchemaNode,
        {
          "@type": "WebPage",
          "@id": `${canonicalUrl}#webpage`,
          "url": canonicalUrl,
          "name": title,
          "inLanguage": "en-LK",
          "datePublished": product.createdAt ? new Date(product.createdAt).toISOString() : "2024-01-01T00:00:00+05:30",
          "dateModified": modifiedIso,
          "author": {
            "@type": "Organization",
            "name": "HaveItAll.lk Quality & Editorial Team",
            "url": `${SITE_URL}/about`
          },
          "mainEntity": { "@id": `${canonicalUrl}#product` }
        },
        {
          "@type": "HowTo",
          "name": `How to Order and Use ${displayHeading} in Sri Lanka`,
          "description": `Quick guide to ordering ${displayHeading} in Sri Lanka with islandwide Cash on Delivery.`,
          "totalTime": "PT2M",
          "step": productHowToSteps.map((s, idx) => ({
            "@type": "HowToStep",
            "position": idx + 1,
            "name": s.name,
            "text": s.text
          }))
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "name": "Home",
              "item": SITE_URL
            },
            {
              "@type": "ListItem",
              "position": 2,
              "name": "Shop",
              "item": `${SITE_URL}/shop`
            },
            {
              "@type": "ListItem",
              "position": 3,
              "name": brandName,
              "item": `${SITE_URL}/brand/${toSlug(brandName)}`
            },
            {
              "@type": "ListItem",
              "position": 4,
              "name": product.name,
              "item": canonicalUrl
            }
          ]
        }
      ]
    };

    const secondaryGalleryHtml = safeImages.length > 1
      ? `<div style="display:flex;gap:8px;margin-top:12px;flex-wrap:wrap;">${safeImages.slice(1, 6).map((img, idx) => `<img src="${escapeHtml(img)}" alt="${escapeHtml(buildProductImageAlt(product, idx + 1))}" width="80" height="80" loading="lazy" decoding="async" style="width:72px;height:72px;object-fit:cover;border-radius:10px;border:1px solid #e2e8f0;" />`).join('')}</div>`
      : '';

    const semanticContent = `
      <main class="ssr-product-container" style="max-width:1200px;margin:0 auto;padding:24px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt;
          <a href="/shop" style="color:#00838f;text-decoration:none;">Shop</a> &gt;
          <a href="/brand/${toSlug(brandName)}" style="color:#00838f;text-decoration:none;">${escapeHtml(brandName)}</a> &gt;
          <span>${escapeHtml(product.name)}</span>
        </nav>
        <article style="display:flex;flex-wrap:wrap;gap:32px;">
          <div style="flex:1;min-width:300px;max-width:480px;">
            <img src="${escapeHtml(imageUrl)}" alt="${escapeHtml(buildProductImageAlt(product, 0))}" width="1000" height="1000" loading="eager" fetchpriority="high" decoding="async" style="width:100%;height:auto;border-radius:16px;box-shadow:0 4px 12px rgba(0,0,0,0.06);" />
            ${secondaryGalleryHtml}
          </div>
          <div style="flex:1;min-width:320px;">
            <div style="font-size:14px;color:#00838f;font-weight:700;text-transform:uppercase;margin-bottom:6px;">
              <a href="/brand/${toSlug(brandName)}" style="color:#00838f;text-decoration:none;">${escapeHtml(brandName)}</a>
            </div>
            <h1 style="font-size:28px;font-weight:800;line-height:1.25;margin:0 0 12px 0;color:#0f172a;">${escapeHtml(displayHeading)}</h1>
            <p style="font-size:12px;color:#64748b;margin:0 0 12px 0;">Updated <time datetime="${modifiedDate}">${modifiedDate}</time> &bull; Verified by <a href="/about" style="color:#00838f;text-decoration:none;font-weight:600;">HaveItAll.lk Quality &amp; Editorial Team</a></p>
            <div style="font-size:26px;font-weight:800;color:#0f172a;margin-bottom:12px;">
              LKR ${formattedPrice}
              <span style="font-size:14px;font-weight:600;color:#16a34a;margin-left:8px;">(In Stock)</span>
            </div>
            <div style="display:flex;flex-wrap:wrap;gap:16px;margin-bottom:16px;font-size:14px;color:#475569;">
              <div><strong>Brand:</strong> <a href="/brand/${toSlug(brandName)}" style="color:#00838f;text-decoration:none;font-weight:600;">${escapeHtml(brandName)}</a></div>
              <div><strong>Category:</strong> <a href="/category/${toSlug(product.category || 'Skincare')}" style="color:#00838f;text-decoration:none;font-weight:600;">${escapeHtml(product.category || 'Skincare')}</a></div>
              <div><strong>Stock Status:</strong> <span style="font-weight:700;color:#16a34a;">In Stock</span></div>
            </div>
            <div style="background:#f0fdfa;border:1px solid #ccfbf1;border-radius:12px;padding:12px 16px;margin-bottom:20px;font-size:13px;color:#0f766e;">
              <strong>Product Form / Formulation:</strong> ${escapeHtml(formulation)}
            </div>
            <div style="font-size:15px;line-height:1.65;color:#334155;margin-bottom:24px;">
              <h2 style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px;">About ${escapeHtml(displayHeading)}</h2>
              <p>${escapeHtml(product.description || '')}${escapeHtml(spellingNote)}</p>
              <p>Available across all 25 districts in Sri Lanka at LKR ${formattedPrice}, ${escapeHtml(displayHeading)} by ${escapeHtml(brandName)} is dispatched from our temperature-controlled hub in 2 to 4 business days with full batch-code verification.</p>
            </div>
            <table style="width:100%;border-collapse:collapse;font-size:13px;color:#334155;margin-bottom:20px;">
              <tbody>
                <tr><th style="text-align:left;padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;">Brand</th><td style="padding:8px 10px;border:1px solid #e2e8f0;">${escapeHtml(brandName)}</td></tr>
                <tr><th style="text-align:left;padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;">Category</th><td style="padding:8px 10px;border:1px solid #e2e8f0;">${escapeHtml(product.category || 'Skincare')}</td></tr>
                <tr><th style="text-align:left;padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;">Price (Sri Lanka)</th><td style="padding:8px 10px;border:1px solid #e2e8f0;">LKR ${formattedPrice}</td></tr>
                <tr><th style="text-align:left;padding:8px 10px;border:1px solid #e2e8f0;background:#f8fafc;">Delivery &amp; Payment</th><td style="padding:8px 10px;border:1px solid #e2e8f0;">2&ndash;4 Business Days Islandwide &bull; Cash on Delivery / Bank Transfer</td></tr>
              </tbody>
            </table>
            <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-top:20px;">
              <h2 style="font-size:16px;font-weight:700;color:#0f172a;margin:0 0 10px 0;">How to Order &amp; Verify ${escapeHtml(displayHeading)}</h2>
              <ol style="margin:0;padding-left:18px;font-size:13px;color:#475569;line-height:1.6;">
                ${productHowToSteps.map((s) => `<li style="margin-bottom:6px;"><strong>${escapeHtml(s.name)}:</strong> ${escapeHtml(s.text)}</li>`).join('')}
              </ol>
            </div>
          </div>
        </article>
        ${renderFaqSectionHtml(productFaqs)}
      </main>
    `;

    const productSchemaOut = productFaqJsonLd
      ? (Array.isArray(schemaOrg) ? [...schemaOrg, productFaqJsonLd] : [schemaOrg, productFaqJsonLd])
      : schemaOrg;

    const initialProductPayload = {
      ...product,
      id: product.id || String(product._id || ''),
      slug: canonicalSlug
    };

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      imageUrl,
      imageWidth: '1000',
      imageHeight: '1000',
      type: 'product',
      price: product.price,
      schemaOrg: productSchemaOut,
      initialData: {
        type: 'product',
        product: initialProductPayload
      }
    });

    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 3. Check Brand Page (/brand/:brandSlug)
  const brandMatch = cleanPath.match(/^\/brand\/(.+)$/);
  if (brandMatch) {
    const rawParam = decodeURIComponent(brandMatch[1]);
    const brand = findBrand(rawParam, brands, products);

    if (!brand) {
      const notFoundTitle = 'Brand Not Found (404) | HaveItAll.lk';
      const notFoundDesc = 'The requested brand could not be found or has no active products on HaveItAll.lk. Browse our full range of 100% authentic brands in Sri Lanka.';
      let html = replaceHeadSeo(baseHtml, {
        title: notFoundTitle,
        description: notFoundDesc,
        canonicalUrl: null,
        robots: 'noindex, nofollow'
      });
      const notFoundContent = `
        <main class="ssr-404-container" style="max-width:800px;margin:80px auto;padding:32px 16px;text-align:center;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
          <h1 style="font-size:32px;font-weight:800;margin-bottom:12px;color:#0f172a;">Brand Not Found (404)</h1>
          <p style="font-size:16px;color:#64748b;margin-bottom:24px;line-height:1.5;">The brand you are looking for does not exist or has been removed from our catalog.</p>
          <a href="/brands" style="display:inline-block;padding:12px 28px;background:#00838f;color:#ffffff;text-decoration:none;font-weight:700;border-radius:12px;box-shadow:0 4px 12px rgba(0,131,143,0.25);">Browse All Brands</a>
        </main>
      `;
      html = replaceRootContent(html, notFoundContent);
      return { html, status: 404 };
    }

    const canonicalSlug = brand.slug || toSlug(brand.name);
    // If param is uppercase, encoded, or differs from canonical slug -> 301 Redirect
    if (rawParam !== canonicalSlug && normalizeString(rawParam) === normalizeString(canonicalSlug)) {
      return { redirect: `/brand/${canonicalSlug}`, status: 301 };
    }

    // Filter all active published products belonging to this brand (space-normalized match)
    const normBrandName = normalizeString(brand.name);
    const normBrandSlug = normalizeString(canonicalSlug);
    const brandProducts = effectiveCatalogProducts.filter(p => {
      if (!p || p.isDeleted === true || p.status === 'inactive') return false;
      const pBrand = p.brand || '';
      const normPBrand = normalizeString(pBrand);
      return (
        normPBrand === normBrandName ||
        normPBrand === normBrandSlug ||
        toSlug(pBrand) === canonicalSlug ||
        pBrand.toLowerCase() === brand.name.toLowerCase()
      );
    });

    const formattedCount = brandProducts.length;
    const title = buildBrandSeoTitle(brand);
    const description = buildBrandMetaDescription(brand, brandProducts);
    const brandHeading = buildBrandHeading(brand);
    const brandIntro = buildBrandIntroCopy(brand, formattedCount);
    const canonicalUrl = `${SITE_URL}/brand/${canonicalSlug}`;
    const validBrandLogo = isUsableImg(brand.logo) ? brand.logo : '';
    const firstBrandProductImage = brandProducts.map(p => p.image || (Array.isArray(p.images) && p.images[0]) || '').find(isUsableImg) || '';
    const rawBrandImage = validBrandLogo || firstBrandProductImage;
    const imageUrl = toProxiedImageUrl(rawBrandImage);
    const brandLogoUrl = validBrandLogo ? toProxiedImageUrl(validBrandLogo) : '';

    // ItemList schema elements for every brand product
    const itemListElements = brandProducts.map((p, idx) => {
      const pSlug = p.slug || toSlug(p.name || p.title || p.id);
      const pUrl = `${SITE_URL}/product/${pSlug}`;
      const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
      const pImage = toProxiedImageUrl(pRawImage);
      return {
        "@type": "ListItem",
        "position": idx + 1,
        "item": {
          "@type": "Product",
          "name": p.name || p.title,
          "url": pUrl,
          "image": pImage,
          "description": p.description ? p.description.slice(0, 160) : `${p.name} by ${brand.name}`,
          "sku": String(p.barcode || p.id || pSlug),
          "brand": {
            "@type": "Brand",
            "name": brand.name
          },
          "offers": {
            "@type": "Offer",
            "url": pUrl,
            "priceCurrency": "LKR",
            "price": Number(p.price || 0),
            "availability": p.inStock !== false ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            "itemCondition": "https://schema.org/NewCondition"
          }
        }
      };
    });

    const schemaOrg = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": canonicalUrl,
          "name": title,
          "description": description,
          "url": canonicalUrl,
          "numberOfItems": formattedCount,
          "about": {
            "@type": "Brand",
            "name": brand.name,
            "description": brand.description || description,
            "logo": brandLogoUrl || imageUrl
          },
          "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": formattedCount,
            "itemListElement": itemListElements
          }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "name": "Home",
              "item": SITE_URL
            },
            {
              "@type": "ListItem",
              "position": 2,
              "name": "Brands",
              "item": `${SITE_URL}/brands`
            },
            {
              "@type": "ListItem",
              "position": 3,
              "name": brand.name,
              "item": canonicalUrl
            }
          ]
        }
      ]
    };

    // Pre-rendered HTML product cards
    const productCardsHtml = brandProducts.length > 0
      ? brandProducts.map((p, idx) => {
          const pSlug = p.slug || toSlug(p.name || p.title || p.id);
          const pUrl = `/product/${pSlug}`;
          const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
          const pImage = toProxiedImageUrl(pRawImage);
          const formattedPrice = Number(p.price || 0).toLocaleString('en-LK');
          const inStock = p.inStock !== false;
          const loadAttr = idx < 4 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
          return `
            <article class="ssr-product-card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);display:flex;flex-direction:column;">
              <a href="${pUrl}" style="text-decoration:none;color:inherit;display:block;">
                <div style="width:100%;aspect-ratio:3/4;background:#f8fafc;overflow:hidden;position:relative;">
                  <img src="${escapeHtml(pImage)}" alt="${escapeHtml(p.name)} - ${escapeHtml(brand.name)} Sri Lanka" style="width:100%;height:100%;object-fit:cover;" ${loadAttr} decoding="async" />
                </div>
                <div style="padding:14px;">
                  <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#00838f;margin-bottom:4px;">${escapeHtml(p.category || brand.name)}</div>
                  <h2 style="font-size:14px;font-weight:700;line-height:1.35;margin:0 0 8px 0;color:#0f172a;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(p.name)}</h2>
                  <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:4px;">LKR ${formattedPrice}</div>
                  <div style="font-size:12px;font-weight:600;color:${inStock ? '#16a34a' : '#dc2626'};">${inStock ? 'In Stock (100% Authentic)' : 'Out of Stock'}</div>
                </div>
              </a>
            </article>
          `;
        }).join('')
      : `
        <div style="grid-column:1/-1;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:48px 24px;text-align:center;">
          <h3 style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px;">No products currently listed under ${escapeHtml(brand.name)}</h3>
          <p style="font-size:14px;color:#64748b;margin-bottom:16px;">Browse our full catalog of authentic skincare and cosmetics.</p>
          <a href="/shop" style="display:inline-block;padding:10px 24px;background:#00838f;color:#ffffff;text-decoration:none;font-weight:700;border-radius:12px;">Explore Shop</a>
        </div>
      `;

    const semanticContent = `
      <main class="ssr-brand-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt;
          <a href="/brands" style="color:#00838f;text-decoration:none;">Brands</a> &gt;
          <span>${escapeHtml(brand.name)}</span>
        </nav>
        <header style="background:white;border-radius:16px;padding:32px;border:1px solid #e2e8f0;margin-bottom:24px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <div style="display:flex;align-items:center;gap:16px;margin-bottom:12px;">
            ${brandLogoUrl ? `<img src="${escapeHtml(brandLogoUrl)}" alt="${escapeHtml(brand.name)} Logo" style="width:64px;height:64px;object-fit:cover;border-radius:12px;border:1px solid #e2e8f0;" />` : ''}
            <div>
              <h1 style="font-size:28px;font-weight:800;color:#0f172a;margin:0 0 6px 0;">${escapeHtml(brandHeading)}</h1>
              <p style="font-size:13px;color:#00838f;font-weight:700;margin:0;">100% Authentic • Islandwide Cash on Delivery • Verified Stockist</p>
            </div>
          </div>
          <p style="font-size:15px;color:#475569;line-height:1.6;margin-bottom:16px;">${escapeHtml(brandIntro)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:13px;color:#00838f;font-weight:600;">
            <span>✓ 100% Authentic Guarantee</span>
            <span>✓ Islandwide Cash on Delivery (COD)</span>
            <span>✓ Verified Stockist (${formattedCount} Products)</span>
          </div>
        </header>

        <section aria-label="${escapeHtml(brand.name)} Products Catalog">
          <div style="margin-bottom:16px;display:flex;align-items:center;justify-content:between;">
            <h2 style="font-size:18px;font-weight:800;color:#0f172a;margin:0;">Available ${escapeHtml(brand.name)} Products (${formattedCount})</h2>
          </div>
          <div class="ssr-products-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:16px;">
            ${productCardsHtml}
          </div>
        </section>
        ${renderFaqSectionHtml(normalizeFaqs(brand?.faqs))}
      </main>
    `;

    const brandFaqs = normalizeFaqs(brand?.faqs);
    const brandFaqJsonLd = buildFaqJsonLd(brandFaqs);
    const brandSchemaOut = brandFaqJsonLd
      ? (Array.isArray(schemaOrg) ? [...schemaOrg, brandFaqJsonLd] : [schemaOrg, brandFaqJsonLd])
      : schemaOrg;

    const initialDataPayload = {
      type: 'brand',
      brand: {
        id: brand.id,
        name: brand.name,
        slug: canonicalSlug,
        description: brand.description,
        logo: brandLogoUrl || brand.logo,
        banner: brand.banner ? toProxiedImageUrl(brand.banner) : '',
        origin: brand.origin
      },
      products: brandProducts,
      brandProducts: brandProducts
    };

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      imageUrl,
      imageWidth: '1000',
      imageHeight: '1000',
      type: 'website',
      schemaOrg,
      initialData: initialDataPayload
    });

    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 4. Check Category Page (/category/:categorySlug)
  const categoryMatch = cleanPath.match(/^\/category\/(.+)$/);
  if (categoryMatch) {
    const rawParam = decodeURIComponent(categoryMatch[1]);
    const category = findCategory(rawParam, categories, products);
    const cleanCategorySlug = toSlug(rawParam);

    if (rawParam !== cleanCategorySlug && normalizeString(rawParam) === normalizeString(cleanCategorySlug)) {
      return { redirect: `/category/${cleanCategorySlug}`, status: 301 };
    }

    const categoryName = category?.name || cleanCategorySlug.split('-').map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    const normCatName = normalizeString(categoryName);
    const normCatSlug = normalizeString(cleanCategorySlug);

    // Filter all active published products belonging to this category
    const categoryProducts = effectiveCatalogProducts.filter(p => {
      if (!p || p.isDeleted === true || p.status === 'inactive') return false;
      const pCat = p.category || '';
      const normPCat = normalizeString(pCat);
      const inSub = Array.isArray(p.subCategories) && p.subCategories.some(s => normalizeString(s) === normCatName || normalizeString(s) === normCatSlug);
      return (
        normPCat === normCatName ||
        normPCat === normCatSlug ||
        toSlug(pCat) === cleanCategorySlug ||
        inSub
      );
    });

    const formattedCount = categoryProducts.length;
    const title = `Buy ${categoryName} Products Online in Sri Lanka | HaveItAll.lk`;
    const description = `Shop 100% authentic ${categoryName} in Sri Lanka at HaveItAll.lk. Showing ${formattedCount} products with islandwide Cash on Delivery across Sri Lanka.`;
    const canonicalUrl = `${SITE_URL}/category/${cleanCategorySlug}`;
    const validCatImage = isUsableImg(category?.image) ? category.image : '';
    const topCatProdImg = categoryProducts.map(p => p.image || (Array.isArray(p.images) && p.images[0]) || '').find(isUsableImg) || '';
    const imageUrl = toProxiedImageUrl(validCatImage || topCatProdImg);

    // ItemList schema elements for every category product
    const itemListElements = categoryProducts.map((p, idx) => {
      const pSlug = p.slug || toSlug(p.name || p.title || p.id);
      const pUrl = `${SITE_URL}/product/${pSlug}`;
      const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
      const pImage = toProxiedImageUrl(pRawImage);
      return {
        "@type": "ListItem",
        "position": idx + 1,
        "item": {
          "@type": "Product",
          "name": p.name || p.title,
          "url": pUrl,
          "image": pImage,
          "description": p.description ? p.description.slice(0, 160) : `${p.name} in ${categoryName}`,
          "sku": String(p.barcode || p.id || pSlug),
          "brand": {
            "@type": "Brand",
            "name": p.brand || 'HaveItAll'
          },
          "offers": {
            "@type": "Offer",
            "url": pUrl,
            "priceCurrency": "LKR",
            "price": Number(p.price || 0),
            "availability": p.inStock !== false ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            "itemCondition": "https://schema.org/NewCondition"
          }
        }
      };
    });

    const schemaOrg = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": canonicalUrl,
          "name": title,
          "description": description,
          "url": canonicalUrl,
          "numberOfItems": formattedCount,
          "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": formattedCount,
            "itemListElement": itemListElements
          }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            {
              "@type": "ListItem",
              "position": 1,
              "name": "Home",
              "item": SITE_URL
            },
            {
              "@type": "ListItem",
              "position": 2,
              "name": "Shop",
              "item": `${SITE_URL}/shop`
            },
            {
              "@type": "ListItem",
              "position": 3,
              "name": categoryName,
              "item": canonicalUrl
            }
          ]
        }
      ]
    };

    // Pre-rendered HTML product cards
    const productCardsHtml = categoryProducts.length > 0
      ? categoryProducts.map((p, idx) => {
          const pSlug = p.slug || toSlug(p.name || p.title || p.id);
          const pUrl = `/product/${pSlug}`;
          const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
          const pImage = toProxiedImageUrl(pRawImage);
          const formattedPrice = Number(p.price || 0).toLocaleString('en-LK');
          const inStock = p.inStock !== false;
          const loadAttr = idx < 4 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
          return `
            <article class="ssr-product-card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);display:flex;flex-direction:column;">
              <a href="${pUrl}" style="text-decoration:none;color:inherit;display:block;">
                <div style="width:100%;aspect-ratio:3/4;background:#f8fafc;overflow:hidden;position:relative;">
                  <img src="${escapeHtml(pImage)}" alt="${escapeHtml(p.name)} - ${escapeHtml(p.brand || 'HaveItAll')} Sri Lanka" style="width:100%;height:100%;object-fit:cover;" ${loadAttr} decoding="async" />
                </div>
                <div style="padding:14px;">
                  <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#00838f;margin-bottom:4px;">${escapeHtml(p.brand || categoryName)}</div>
                  <h2 style="font-size:14px;font-weight:700;line-height:1.35;margin:0 0 8px 0;color:#0f172a;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(p.name)}</h2>
                  <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:4px;">LKR ${formattedPrice}</div>
                  <div style="font-size:12px;font-weight:600;color:${inStock ? '#16a34a' : '#dc2626'};">${inStock ? 'In Stock (100% Authentic)' : 'Out of Stock'}</div>
                </div>
              </a>
            </article>
          `;
        }).join('')
      : `
        <div style="grid-column:1/-1;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:48px 24px;text-align:center;">
          <h3 style="font-size:18px;font-weight:700;color:#0f172a;margin-bottom:8px;">No products currently listed under ${escapeHtml(categoryName)}</h3>
          <p style="font-size:14px;color:#64748b;margin-bottom:16px;">Browse our full catalog of authentic skincare and cosmetics.</p>
          <a href="/shop" style="display:inline-block;padding:10px 24px;background:#00838f;color:#ffffff;text-decoration:none;font-weight:700;border-radius:12px;">Explore Shop</a>
        </div>
      `;

    const semanticContent = `
      <main class="ssr-category-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt;
          <a href="/shop" style="color:#00838f;text-decoration:none;">Shop</a> &gt;
          <span>${escapeHtml(categoryName)}</span>
        </nav>
        <header style="background:white;border-radius:16px;padding:32px;border:1px solid #e2e8f0;margin-bottom:24px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:0 0 12px 0;">Buy ${escapeHtml(categoryName)} in Sri Lanka</h1>
          <p style="font-size:16px;color:#475569;line-height:1.6;margin-bottom:16px;">${escapeHtml(category?.description || description)}</p>
          <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:13px;color:#00838f;font-weight:600;">
            <span>✓ 100% Authentic Guarantee</span>
            <span>✓ Islandwide Cash on Delivery (COD)</span>
            <span>✓ ${formattedCount} Products Available</span>
          </div>
        </header>

        <section aria-label="${escapeHtml(categoryName)} Products Catalog">
          <div style="margin-bottom:16px;display:flex;align-items:center;justify-content:between;">
            <h2 style="font-size:18px;font-weight:800;color:#0f172a;margin:0;">Available ${escapeHtml(categoryName)} Products (${formattedCount})</h2>
          </div>
          <div class="ssr-products-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:16px;">
            ${productCardsHtml}
          </div>
        </section>
        ${renderFaqSectionHtml(normalizeFaqs(category?.faqs))}
      </main>
    `;

    const categoryFaqs = normalizeFaqs(category?.faqs);
    const categoryFaqJsonLd = buildFaqJsonLd(categoryFaqs);
    const brandSchemaOut = categoryFaqJsonLd
      ? (Array.isArray(schemaOrg) ? [...schemaOrg, categoryFaqJsonLd] : [schemaOrg, categoryFaqJsonLd])
      : schemaOrg;

    const initialDataPayload = {
      type: 'category',
      category: {
        name: categoryName,
        slug: cleanCategorySlug
      },
      products: categoryProducts,
      categoryProducts: categoryProducts
    };

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      imageUrl,
      imageWidth: '1000',
      imageHeight: '1000',
      type: 'website',
      schemaOrg,
      initialData: initialDataPayload
    });

    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // Helper to build product card markup
  const buildProductCard = (p, idx = 99) => {
    const pSlug = p.slug || toSlug(p.name || p.title || p.id);
    const pUrl = `/product/${pSlug}`;
    const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
    const pImage = toProxiedImageUrl(pRawImage);
    const formattedPrice = Number(p.price || 0).toLocaleString('en-LK');
    const inStock = p.inStock !== false;
    const loadAttr = idx < 4 ? 'loading="eager" fetchpriority="high"' : 'loading="lazy"';
    return `
      <article class="ssr-product-card" style="background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;box-shadow:0 2px 8px rgba(0,0,0,0.04);display:flex;flex-direction:column;">
        <a href="${pUrl}" style="text-decoration:none;color:inherit;display:block;">
          <div style="width:100%;aspect-ratio:3/4;background:#f8fafc;overflow:hidden;position:relative;">
            <img src="${escapeHtml(pImage)}" alt="${escapeHtml(p.name)} - ${escapeHtml(p.brand || 'HaveItAll')} Sri Lanka" style="width:100%;height:100%;object-fit:cover;" ${loadAttr} decoding="async" />
          </div>
          <div style="padding:14px;">
            <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#00838f;margin-bottom:4px;">${escapeHtml(p.brand || p.category || 'HaveItAll')}</div>
            <h2 style="font-size:14px;font-weight:700;line-height:1.35;margin:0 0 8px 0;color:#0f172a;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">${escapeHtml(p.name || p.title)}</h2>
            <div style="font-size:16px;font-weight:800;color:#0f172a;margin-bottom:4px;">LKR ${formattedPrice}</div>
            <div style="font-size:12px;font-weight:600;color:${inStock ? '#16a34a' : '#dc2626'};">${inStock ? 'In Stock (100% Authentic)' : 'Out of Stock'}</div>
          </div>
        </a>
      </article>
    `;
  };

  const activeProducts = Array.isArray(products)
    ? products.filter(p => p && p.isDeleted !== true && p.status !== 'inactive')
    : [];

  const activeBrands = Array.isArray(brands)
    ? brands.filter(b => b && b.isDeleted !== true && !/^uncategorised$/i.test(String(b.name || '').trim()))
    : [];

  const activeCategories = Array.isArray(categories)
    ? categories.filter(c => c && c.isDeleted !== true)
    : [];

  // 5. Shop Page (/shop or /products)
  if (cleanPath === '/shop' || cleanPath === '/products') {
    const title = 'Online Beauty, Skincare, Cosmetics & Health Supplements Store Sri Lanka | HaveItAll.lk';
    const description = 'Browse 100% authentic skincare, health supplements, cosmetics, and beauty appliances at HaveItAll.lk. Islandwide Cash on Delivery across Sri Lanka.';
    const canonicalUrl = `${SITE_URL}/shop`;
    const firstShopImage = activeProducts.map(p => p.image || (Array.isArray(p.images) && p.images[0]) || '').find(isUsableImg) || '';
    const imageUrl = toProxiedImageUrl(firstShopImage);
    const cards = activeProducts.map((p, idx) => buildProductCard(p, idx)).join('');

    const shopItemListElements = activeProducts.slice(0, 60).map((p, idx) => {
      const pSlug = p.slug || toSlug(p.name || p.title || p.id);
      const pUrl = `${SITE_URL}/product/${pSlug}`;
      const pRawImage = p.image || (Array.isArray(p.images) && p.images[0]) || '';
      const pImage = toProxiedImageUrl(pRawImage);
      return {
        "@type": "ListItem",
        "position": idx + 1,
        "item": {
          "@type": "Product",
          "name": p.name || p.title,
          "url": pUrl,
          "image": pImage,
          "description": p.description ? p.description.slice(0, 160) : `${p.name} on HaveItAll.lk`,
          "sku": String(p.barcode || p.id || pSlug),
          "brand": {
            "@type": "Brand",
            "name": p.brand || 'HaveItAll'
          },
          "offers": {
            "@type": "Offer",
            "url": pUrl,
            "priceCurrency": "LKR",
            "price": Number(p.price || 0),
            "availability": p.inStock !== false ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
            "itemCondition": "https://schema.org/NewCondition"
          }
        }
      };
    });

    const schemaOrg = {
      "@context": "https://schema.org",
      "@graph": [
        {
          "@type": "CollectionPage",
          "@id": canonicalUrl,
          "name": title,
          "description": description,
          "url": canonicalUrl,
          "numberOfItems": activeProducts.length,
          "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": activeProducts.length,
            "itemListElement": shopItemListElements
          }
        },
        {
          "@type": "BreadcrumbList",
          "itemListElement": [
            { "@type": "ListItem", "position": 1, "name": "Home", "item": SITE_URL },
            { "@type": "ListItem", "position": 2, "name": "Shop", "item": canonicalUrl }
          ]
        }
      ]
    };

    const semanticContent = `
      <main class="ssr-shop-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt; <span>Shop All Products</span>
        </nav>
        <header style="background:white;border-radius:16px;padding:32px;border:1px solid #e2e8f0;margin-bottom:24px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:0 0 12px 0;">Shop 100% Authentic Products Online in Sri Lanka</h1>
          <p style="font-size:16px;color:#475569;line-height:1.6;margin-bottom:16px;">Explore Sri Lanka's largest verified collection of authentic skincare serums, moisturizers, sunscreens, hair growth supplements, and grooming appliances.</p>
          <div style="display:flex;flex-wrap:wrap;gap:16px;font-size:13px;color:#00838f;font-weight:600;">
            <span>✓ 100% Genuine Guaranteed</span>
            <span>✓ Islandwide Cash on Delivery (COD)</span>
            <span>✓ ${activeProducts.length} Verified Products</span>
          </div>
        </header>
        <section aria-label="All Catalog Products">
          <div style="margin-bottom:16px;display:flex;align-items:center;justify-content:space-between;">
            <h2 style="font-size:18px;font-weight:800;color:#0f172a;margin:0;">Available Products (${activeProducts.length})</h2>
          </div>
          <div class="ssr-products-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:16px;">
            ${cards}
          </div>
        </section>
      </main>
    `;

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      imageUrl,
      imageWidth: '1000',
      imageHeight: '1000',
      type: 'website',
      schemaOrg,
      initialData: {
        type: 'shop',
        products: activeProducts.slice(0, 60)
      }
    });
    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 6. Cosmetics Department (/cosmetics)
  if (cleanPath === '/cosmetics') {
    const cosmeticProducts = activeProducts.filter(p => {
      const c = (p.category || '').toLowerCase();
      const d = (p.department || '').toLowerCase();
      return c.includes('serum') || c.includes('skin') || c.includes('face') || c.includes('moistur') || c.includes('lip') || c.includes('body') || c.includes('sun') || d.includes('cosmetic');
    });
    const title = 'Buy 100% Authentic Skincare & Cosmetics in Sri Lanka | HaveItAll.lk';
    const description = 'Shop genuine global skincare, face serums, sunscreens, moisturizers & cosmetics in Sri Lanka. Islandwide Cash on Delivery (COD) & fast delivery guaranteed.';
    const canonicalUrl = `${SITE_URL}/cosmetics`;
    const cards = (cosmeticProducts.length > 0 ? cosmeticProducts : activeProducts).map((p, idx) => buildProductCard(p, idx)).join('');

    const semanticContent = `
      <main class="ssr-department-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt; <span>Skincare & Cosmetics</span>
        </nav>
        <header style="background:white;border-radius:16px;padding:32px;border:1px solid #e2e8f0;margin-bottom:24px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:0 0 12px 0;">100% Authentic Skincare & Cosmetics in Sri Lanka</h1>
          <p style="font-size:16px;color:#475569;line-height:1.6;margin-bottom:16px;">Discover dermatologist-tested serums, hydrating moisturizers, broad-spectrum sunscreens, and nourishing lip care. 100% authentic brands with islandwide Cash on Delivery.</p>
        </header>
        <div class="ssr-products-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:16px;">
          ${cards}
        </div>
      </main>
    `;

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      type: 'website'
    });
    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 7. Brands Directory (/brands)
  if (cleanPath === '/brands') {
    const title = 'Verified Authentic Beauty & Wellness Brand Stockists in Sri Lanka | HaveItAll.lk';
    const description = 'Explore verified authentic brands at HaveItAll.lk including Foxtale, Pilgrim, UV Doux, Chicnutrix, Woodoo, and Reginald. Islandwide Cash on Delivery in Sri Lanka.';
    const canonicalUrl = `${SITE_URL}/brands`;

    const brandCards = activeBrands.map(b => {
      const bSlug = b.slug || toSlug(b.name);
      const bLogo = b.logo ? toProxiedImageUrl(b.logo) : `${SITE_URL}/haveitall-logo.webp`;
      return `
        <article style="background:white;border:1px solid #e2e8f0;border-radius:16px;padding:20px;text-align:center;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <a href="/brand/${bSlug}" style="text-decoration:none;color:inherit;display:block;">
            <img src="${escapeHtml(bLogo)}" alt="${escapeHtml(b.name)} Logo" style="width:64px;height:64px;object-fit:cover;border-radius:12px;margin:0 auto 12px auto;display:block;" loading="lazy" />
            <h2 style="font-size:16px;font-weight:800;color:#0f172a;margin:0 0 4px 0;">${escapeHtml(b.name)}</h2>
            <div style="font-size:12px;color:#00838f;font-weight:700;">View Products &rarr;</div>
          </a>
        </article>
      `;
    }).join('');

    const semanticContent = `
      <main class="ssr-brands-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <nav aria-label="Breadcrumb" style="font-size:13px;margin-bottom:16px;color:#64748b;">
          <a href="/" style="color:#00838f;text-decoration:none;">Home</a> &gt; <span>Brands Directory</span>
        </nav>
        <header style="background:white;border-radius:16px;padding:32px;border:1px solid #e2e8f0;margin-bottom:24px;box-shadow:0 2px 8px rgba(0,0,0,0.04);">
          <h1 style="font-size:32px;font-weight:800;color:#0f172a;margin:0 0 12px 0;">Authorized Brand Stockists in Sri Lanka</h1>
          <p style="font-size:16px;color:#475569;line-height:1.6;">HaveItAll.lk is an official stockist of premium global skincare, hair care, and wellness brands. Every product is 100% verified and guaranteed authentic.</p>
        </header>
        <div style="display:grid;grid-template-columns:repeat(auto-fill, minmax(180px, 1fr));gap:16px;">
          ${brandCards}
        </div>
      </main>
    `;

    let html = replaceHeadSeo(baseHtml, {
      title,
      description,
      canonicalUrl,
      type: 'website'
    });
    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 8. Homepage Pre-Rendering (cleanPath === '/')
  if (cleanPath === '/') {
    const featuredList = activeProducts.filter(p => p.featured);
    const featuredProds = (featuredList.length > 0 ? featuredList : activeProducts).slice(0, 16);
    const featuredCards = featuredProds.map((p, idx) => buildProductCard(p, idx)).join('');

    // Non-empty active categories with real product counts
    const nonEmptyCategories = activeCategories
      .map((c) => {
        const cName = String(c.name || '').trim();
        const cSlug = c.slug || toSlug(cName);
        const count = activeProducts.filter((p) => {
          const pCat = String(p.category || '').trim();
          return pCat.toLowerCase() === cName.toLowerCase() || toSlug(pCat) === cSlug;
        }).length;
        return { ...c, name: cName, slug: cSlug, count };
      })
      .filter((c) => c.name && c.count > 0);

    const categoryPills = nonEmptyCategories.map((c) =>
      `<a href="/category/${escapeHtml(c.slug)}" style="display:inline-block;padding:8px 14px;background:#f8fafc;border:1px solid #e2e8f0;color:#0f172a;border-radius:12px;text-decoration:none;font-weight:700;font-size:13px;">${escapeHtml(c.name)} <span style="color:#00838f;">(${c.count})</span></a>`
    ).join(' ');

    const brandPills = activeBrands.map((b) => {
      const bSlug = b.slug || toSlug(b.name);
      return `<a href="/brand/${escapeHtml(bSlug)}" style="display:inline-block;padding:8px 16px;background:#f0fdfa;border:1px solid #ccfbf1;color:#0f766e;border-radius:20px;text-decoration:none;font-weight:700;font-size:13px;">${escapeHtml(b.name)}</a>`;
    }).join(' ');

    const nowIso = new Date().toISOString();
    const todayDate = nowIso.slice(0, 10);

    const customHomeFaqs = normalizeFaqs(settings?.homepageFaqs);
    const homeFaqSectionTitle = String(settings?.homepageFaqTitle || '').trim() || 'Frequently Asked Questions';
    const homeFaqs = customHomeFaqs.length > 0 ? customHomeFaqs : [
      {
        q: 'Is haveitall.lk a verified skincare and supplement retailer in Sri Lanka?',
        a: 'Yes, haveitall.lk is a verified Sri Lankan online retailer that stocks 100% genuine skincare, cosmetics, and health supplements sourced from official brand manufacturers and authorized distributors with a strict zero-counterfeit policy.'
      },
      {
        q: 'How do free delivery and islandwide Cash on Delivery work?',
        a: 'haveitall.lk offers free delivery on all orders above LKR 10,000 and Cash on Delivery across all 25 districts in Sri Lanka. Customers place their orders online without advance payment and pay the courier in cash upon receiving their sealed parcel.'
      },
      {
        q: 'What is the delivery time for orders in Sri Lanka?',
        a: 'Orders placed on haveitall.lk are dispatched from our hub and delivered islandwide within 3 to 5 business days. Tracking updates are sent directly to your phone via SMS or WhatsApp.'
      },
      {
        q: 'What payment methods are supported on haveitall.lk?',
        a: 'We accept Cash on Delivery and direct bank transfer for all orders across Sri Lanka. All prices are listed in Sri Lankan Rupees (LKR) with transparent shipping rates and no hidden fees.'
      }
    ];

    const homeHowToSteps = [
      {
        name: 'Select Your Skincare or Supplement',
        text: 'Browse verified products across skincare, cosmetics, supplements, and beauty appliances, then add your chosen items to the cart.'
      },
      {
        name: 'Confirm Delivery & Payment Method',
        text: 'Enter your Sri Lankan delivery address and choose either Cash on Delivery or direct bank transfer at checkout.'
      },
      {
        name: 'Inspect Batch Code & Receive Islandwide',
        text: 'Receive your sealed parcel within 3 to 5 business days anywhere across all 25 districts and verify the manufacturer batch code on the packaging.'
      }
    ];

    const homeSchema = [
      {
        '@context': 'https://schema.org',
        '@type': 'Organization',
        '@id': `${SITE_URL}/#organization-ssr`,
        name: 'haveitall.lk',
        url: SITE_URL,
        logo: `${SITE_URL}/haveitall-logo.webp`,
        telephone: '+94770650063',
        email: 'buyclicks2020@gmail.com',
        address: {
          '@type': 'PostalAddress',
          streetAddress: 'Sellathurai Veethy',
          addressLocality: 'Mallakam',
          addressRegion: 'Jaffna',
          addressCountry: 'LK'
        }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Featured Authentic Products on haveitall.lk',
        itemListElement: featuredProds.map((p, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          url: `${SITE_URL}/product/${p.slug || toSlug(p.name || p.title || p.id)}`,
          name: p.name || p.title
        }))
      },
      {
        '@context': 'https://schema.org',
        '@type': 'WebPage',
        '@id': `${SITE_URL}/#webpage`,
        url: `${SITE_URL}/`,
        name: 'haveitall.lk | Authentic Skincare & Beauty in Sri Lanka',
        inLanguage: 'en-LK',
        datePublished: '2024-01-01T00:00:00+05:30',
        dateModified: nowIso,
        isPartOf: { '@id': `${SITE_URL}/#website` },
        about: { '@id': `${SITE_URL}/#store` }
      },
      {
        '@context': 'https://schema.org',
        '@type': 'FAQPage',
        mainEntity: homeFaqs.map((item) => ({
          '@type': 'Question',
          name: item.q,
          acceptedAnswer: {
            '@type': 'Answer',
            text: item.a
          }
        }))
      },
      {
        '@context': 'https://schema.org',
        '@type': 'HowTo',
        name: 'How to Order and Verify Genuine Skincare on haveitall.lk',
        description: 'Step-by-step guide to ordering genuine global skincare, cosmetics, and supplements with islandwide Cash on Delivery in Sri Lanka.',
        totalTime: 'PT3M',
        step: homeHowToSteps.map((step, i) => ({
          '@type': 'HowToStep',
          position: i + 1,
          name: step.name,
          text: step.text
        }))
      },
      {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: 'Sri Lanka Skincare & Supplement Buying Guide (2026)',
        description: 'How to choose original dermatologist-tested skincare, sunscreens, and health supplements in Sri Lanka with batch-code verification and islandwide Cash on Delivery.',
        inLanguage: 'en-LK',
        datePublished: '2024-01-01T00:00:00+05:30',
        dateModified: nowIso,
        author: {
          '@type': 'Organization',
          name: 'haveitall.lk Quality & Editorial Team',
          url: `${SITE_URL}/about`
        },
        publisher: { '@id': `${SITE_URL}/#organization` },
        mainEntityOfPage: { '@id': `${SITE_URL}/#webpage` }
      }
    ];

    const semanticContent = `
      <main class="ssr-homepage-container" style="max-width:1280px;margin:0 auto;padding:24px 16px;font-family:system-ui,-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
        <header style="background:linear-gradient(135deg, #ffffff 0%, #f0fdfa 100%);border-radius:20px;padding:40px 24px;border:1px solid #ccfbf1;margin-bottom:32px;box-shadow:0 4px 16px rgba(0,131,143,0.06);text-align:center;">
          <h1 style="font-size:32px;font-weight:900;color:#0f172a;line-height:1.25;margin:0 0 16px 0;">haveitall.lk | 100% Authentic Skincare, Supplements & Cosmetics in Sri Lanka</h1>
          <p style="font-size:16px;color:#475569;max-width:800px;margin:0 auto 24px auto;line-height:1.6;">Sri Lanka's trusted online beauty and wellness store. Shop genuine global skincare, cosmetics, health supplements, and personal care appliances with fast islandwide Cash on Delivery across all 25 districts.</p>
          <div style="display:flex;flex-wrap:wrap;justify-content:center;gap:20px;font-size:14px;color:#00838f;font-weight:700;">
            <span>✓ 100% Original Guarantee</span>
            <span>✓ Free delivery on all orders above LKR 10,000</span>
            <span>✓ Islandwide Cash on Delivery</span>
            <span>✓ 3–5 Business Days Delivery</span>
            <span>✓ Batch-Verified Global Brands</span>
          </div>
          <p style="font-size:12px;color:#64748b;margin:16px 0 0 0;">Updated <time datetime="${todayDate}">${todayDate}</time> &bull; Curated by the <a href="/about" style="color:#00838f;text-decoration:none;font-weight:600;">haveitall.lk Editorial &amp; Quality Team</a></p>
        </header>

        <nav aria-label="Main Departments" style="margin-bottom:32px;">
          <h2 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 16px 0;">Shop by Department</h2>
          <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(180px, 1fr));gap:16px;">
            <a href="/cosmetics" style="display:block;background:white;padding:20px;border-radius:16px;border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-weight:800;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="font-size:16px;margin-bottom:4px;color:#00838f;">Skincare & Cosmetics</div>
              <div style="font-size:12px;color:#64748b;">Serums, Sunscreens, Cleansers</div>
            </a>
            <a href="/products" style="display:block;background:white;padding:20px;border-radius:16px;border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-weight:800;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="font-size:16px;margin-bottom:4px;color:#00838f;">All Products &amp; Supplements</div>
              <div style="font-size:12px;color:#64748b;">Vitamins & Nutrition</div>
            </a>
            <a href="/appliances" style="display:block;background:white;padding:20px;border-radius:16px;border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-weight:800;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="font-size:16px;margin-bottom:4px;color:#00838f;">Beauty Appliances</div>
              <div style="font-size:12px;color:#64748b;">Trimmers & Shavers</div>
            </a>
            <a href="/fashion" style="display:block;background:white;padding:20px;border-radius:16px;border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-weight:800;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="font-size:16px;margin-bottom:4px;color:#00838f;">Fashion Accessories</div>
              <div style="font-size:12px;color:#64748b;">Jewelry & Watches</div>
            </a>
            <a href="/brands" style="display:block;background:white;padding:20px;border-radius:16px;border:1px solid #e2e8f0;text-decoration:none;color:#0f172a;font-weight:800;text-align:center;box-shadow:0 2px 6px rgba(0,0,0,0.04);">
              <div style="font-size:16px;margin-bottom:4px;color:#00838f;">Brands Directory</div>
              <div style="font-size:12px;color:#64748b;">View All Stockists</div>
            </a>
          </div>
        </nav>

        ${nonEmptyCategories.length > 0 ? `
        <section aria-label="Shop by Category" style="margin-bottom:32px;background:white;border-radius:16px;padding:24px;border:1px solid #e2e8f0;">
          <h2 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 16px 0;">Browse Active Categories</h2>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${categoryPills}
          </div>
        </section>` : ''}

        <section aria-label="Featured Products" style="margin-bottom:40px;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:16px;">
            <h2 style="font-size:22px;font-weight:800;color:#0f172a;margin:0;">Featured Products in Sri Lanka</h2>
            <a href="/products" style="color:#00838f;text-decoration:none;font-weight:700;font-size:14px;">View All (${activeProducts.length}) &rarr;</a>
          </div>
          <div class="ssr-products-grid" style="display:grid;grid-template-columns:repeat(auto-fill, minmax(220px, 1fr));gap:16px;">
            ${featuredCards}
          </div>
        </section>

        <section aria-label="Featured Brands" style="margin-bottom:40px;background:white;border-radius:16px;padding:24px;border:1px solid #e2e8f0;">
          <h2 style="font-size:20px;font-weight:800;color:#0f172a;margin:0 0 16px 0;">Verified Brands Stocked (${activeBrands.length})</h2>
          <p style="font-size:14px;color:#475569;line-height:1.6;margin:0 0 14px 0;">We stock sealed imports from dermatologist-recommended global brands including <a href="https://www.cetaphil.com" rel="noopener noreferrer" target="_blank" style="color:#00838f;font-weight:600;">Cetaphil</a>, <a href="https://www.bioderma.com" rel="noopener noreferrer" target="_blank" style="color:#00838f;font-weight:600;">Bioderma</a>, <a href="https://www.cerave.com" rel="noopener noreferrer" target="_blank" style="color:#00838f;font-weight:600;">CeraVe</a>, and <a href="https://theordinary.com" rel="noopener noreferrer" target="_blank" style="color:#00838f;font-weight:600;">The Ordinary</a>, with batch-code verification on every shipment.</p>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${brandPills}
          </div>
        </section>

        <section aria-label="How to Order and Verify Products" style="background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;padding:28px 24px;margin-bottom:32px;">
          <h2 style="font-size:22px;font-weight:800;color:#0f172a;margin:0 0 16px 0;">How to Order &amp; Verify Genuine Skincare on haveitall.lk</h2>
          <ol style="margin:0;padding-left:20px;color:#475569;line-height:1.7;font-size:15px;">
            ${homeHowToSteps.map((s) => `<li style="margin-bottom:10px;"><strong>${escapeHtml(s.name)}:</strong> ${escapeHtml(s.text)}</li>`).join('')}
          </ol>
        </section>

        <article aria-label="Sri Lanka Skincare and Supplement Buying Guide" style="background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;padding:28px 24px;margin-bottom:32px;">
          <h2 style="font-size:22px;font-weight:800;color:#0f172a;margin:0 0 12px 0;">Sri Lanka Skincare &amp; Supplement Buying Guide (${todayDate.slice(0, 4)})</h2>
          <p style="font-size:15px;color:#475569;line-height:1.65;margin:0 0 14px 0;">Choosing daily skincare in a tropical climate requires lightweight sunscreens, barrier-supporting cleansers, and stable active serums. Every batch stocked at haveitall.lk is stored in temperature-controlled conditions and inspected before dispatch.</p>
          <p style="font-size:15px;color:#475569;line-height:1.65;margin:0 0 16px 0;">When comparing serums or glutathione supplements, always check the manufacturer lot code and sealed cap. Japanese Opitac glutathione tablets and dermatologist-tested sunscreens include factory batch numbers that buyers can verify upon doorstep delivery.</p>
          <blockquote style="margin:0 0 18px 0;padding:12px 16px;background:#f8fafc;border-left:4px solid #00838f;color:#334155;font-size:14px;line-height:1.6;">
            &ldquo;Consistent daily SPF 50+ protection paired with ceramide-rich moisturizers helps protect skin barriers in humid coastal weather.&rdquo; &mdash; haveitall.lk Quality &amp; Editorial Team
          </blockquote>
          <table style="width:100%;border-collapse:collapse;font-size:14px;color:#334155;">
            <thead>
              <tr style="background:#f0fdfa;text-align:left;">
                <th style="padding:10px 12px;border:1px solid #e2e8f0;">Category</th>
                <th style="padding:10px 12px;border:1px solid #e2e8f0;">Popular Brands</th>
                <th style="padding:10px 12px;border:1px solid #e2e8f0;">Delivery Window</th>
                <th style="padding:10px 12px;border:1px solid #e2e8f0;">Payment Options</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Skincare &amp; Sunscreens</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Cetaphil, Bioderma, Simple, Minimalist</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">3&ndash;5 business days</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Cash on Delivery / Bank Transfer</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Health Supplements</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Chicnutrix, OZiva, Plix</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">3&ndash;5 business days</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Cash on Delivery / Bank Transfer</td>
              </tr>
              <tr>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Beauty Appliances</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Philips &amp; Grooming Tools</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">3&ndash;5 business days</td>
                <td style="padding:10px 12px;border:1px solid #e2e8f0;">Cash on Delivery / Bank Transfer</td>
              </tr>
            </tbody>
          </table>
        </article>

        <!-- GEO & AEO Citability Section (High-Value Content Blocks for Search Engines & AI Overviews) -->
        <section aria-label="Store Guarantees and Frequently Asked Questions" style="background:#ffffff;border-radius:16px;border:1px solid #e2e8f0;padding:32px 24px;margin-bottom:32px;">
          <h2 style="font-size:22px;font-weight:800;color:#0f172a;margin:0 0 20px 0;">${escapeHtml(homeFaqSectionTitle)}</h2>
          ${homeFaqs.map((item, idx) => `
          <div style="${idx < homeFaqs.length - 1 ? 'margin-bottom:20px;' : ''}">
            <h3 style="font-size:17px;font-weight:700;color:#0f172a;margin:0 0 6px 0;">${escapeHtml(item.q)}</h3>
            <p style="font-size:15px;color:#475569;line-height:1.6;margin:0;">${escapeHtml(item.a)}</p>
          </div>`).join('')}
        </section>

        <footer style="border-top:1px solid #e2e8f0;padding-top:24px;font-size:13px;color:#64748b;line-height:1.6;text-align:center;">
          <nav aria-label="Store Policies" style="display:flex;flex-wrap:wrap;justify-content:center;gap:16px;margin-bottom:12px;">
            <a href="/products" style="color:#00838f;text-decoration:none;font-weight:600;">All Products</a>
            <a href="/about" style="color:#00838f;text-decoration:none;font-weight:600;">About Us</a>
            <a href="/contact" style="color:#00838f;text-decoration:none;font-weight:600;">Contact</a>
            <a href="/shipping-returns" style="color:#00838f;text-decoration:none;font-weight:600;">Shipping &amp; Returns</a>
            <a href="/privacy-policy" style="color:#00838f;text-decoration:none;font-weight:600;">Privacy Policy</a>
            <a href="/terms" style="color:#00838f;text-decoration:none;font-weight:600;">Terms of Service</a>
          </nav>
          <p><strong>haveitall.lk Head Office:</strong> Sellathurai Veethy, Mallakam, Jaffna, Sri Lanka | <strong>Customer Care:</strong> +94 77 065 0063 | <strong>Email:</strong> buyclicks2020@gmail.com</p>
        </footer>
      </main>
    `;

    const initialDataPayload = {
      type: 'home',
      products: activeProducts.slice(0, 24),
      brands: activeBrands,
      categories: activeCategories,
      banners: Array.isArray(banners) ? banners : []
    };

    const firstBannerUrl = Array.isArray(banners) && banners[0] && typeof banners[0].image === 'string'
      ? banners[0].image
      : '';

    let html = replaceHeadSeo(baseHtml, {
      canonicalUrl: `${SITE_URL}/`,
      schemaOrg: homeSchema,
      preloadImageUrl: firstBannerUrl,
      initialData: initialDataPayload
    });
    html = replaceRootContent(html, semanticContent);
    return { html, status: 200 };
  }

  // 9. Default Fallback
  const canonicalUrl = `${SITE_URL}${cleanPath}`;
  const html = replaceHeadSeo(baseHtml, {
    canonicalUrl
  });

  return { html, status: 200 };
};

/**
 * Replaces or injects head tags (<title>, <meta description>, canonical link, OpenGraph, JSON-LD, Robots)
 */
function replaceHeadSeo(html, { title, description, canonicalUrl, imageUrl, imageWidth, imageHeight, type = 'website', price, schemaOrg, robots, preloadImageUrl, initialData }) {
  let out = html;

  if (title) {
    let titleReplaced = false;
    out = out.replace(/<title>.*?<\/title>/gis, () => {
      if (!titleReplaced) {
        titleReplaced = true;
        return `<title>${escapeHtml(title)}</title>`;
      }
      return '';
    });
    if (!titleReplaced) {
      out = out.replace('</head>', `    <title>${escapeHtml(title)}</title>\n  </head>`);
    }
    out = out.replace(/<meta\s+property=["']og:title["'].*?>/i, `<meta property="og:title" content="${escapeHtml(title)}" />`);
    out = out.replace(/<meta\s+name=["']twitter:title["'].*?>/i, `<meta name="twitter:title" content="${escapeHtml(title)}" />`);
  }

  if (description) {
    out = out.replace(/<meta\s+name=["']description["'].*?>/is, `<meta name="description" content="${escapeHtml(description)}" />`);
    out = out.replace(/<meta\s+property=["']og:description["'].*?>/is, `<meta property="og:description" content="${escapeHtml(description)}" />`);
    out = out.replace(/<meta\s+name=["']twitter:description["'].*?>/is, `<meta name="twitter:description" content="${escapeHtml(description)}" />`);
  }

  if (canonicalUrl === null) {
    out = out.replace(/<link\s+rel=["']canonical["'].*?>/i, '');
    out = out.replace(/<meta\s+property=["']og:url["'].*?>/i, '');
    out = out.replace(/<link\s+[^>]*hreflang=["'][^"']+["'][^>]*>\n?/gi, '');
  } else if (canonicalUrl) {
    out = out.replace(/<link\s+rel=["']canonical["'].*?>/i, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" />`);
    out = out.replace(/<meta\s+property=["']og:url["'].*?>/i, `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" />`);

    const hreflangLk = `<link rel="alternate" hreflang="en-LK" href="${escapeHtml(canonicalUrl)}" />`;
    const hreflangEn = `<link rel="alternate" hreflang="en" href="${escapeHtml(canonicalUrl)}" />`;
    const hreflangDefault = `<link rel="alternate" hreflang="x-default" href="${escapeHtml(canonicalUrl)}" />`;

    if (/<link\s+[^>]*hreflang=["']en-LK["'][^>]*>/i.test(out)) {
      out = out.replace(/<link\s+[^>]*hreflang=["']en-LK["'][^>]*>/i, hreflangLk);
    } else {
      out = out.replace('</head>', `    ${hreflangLk}\n  </head>`);
    }

    if (/<link\s+[^>]*hreflang=["']en["'][^>]*>/i.test(out)) {
      out = out.replace(/<link\s+[^>]*hreflang=["']en["'][^>]*>/i, hreflangEn);
    } else {
      out = out.replace('</head>', `    ${hreflangEn}\n  </head>`);
    }

    if (/<link\s+[^>]*hreflang=["']x-default["'][^>]*>/i.test(out)) {
      out = out.replace(/<link\s+[^>]*hreflang=["']x-default["'][^>]*>/i, hreflangDefault);
    } else {
      out = out.replace('</head>', `    ${hreflangDefault}\n  </head>`);
    }
  }

  if (imageUrl) {
    out = out.replace(/<meta\s+property=["']og:image["'].*?>/i, `<meta property="og:image" content="${escapeHtml(imageUrl)}" />`);
    out = out.replace(/<meta\s+name=["']twitter:image["'].*?>/i, `<meta name="twitter:image" content="${escapeHtml(imageUrl)}" />`);
    if (imageWidth) {
      if (/<meta\s+property=["']og:image:width["'].*?>/i.test(out)) {
        out = out.replace(/<meta\s+property=["']og:image:width["'].*?>/i, `<meta property="og:image:width" content="${escapeHtml(imageWidth)}" />`);
      } else {
        out = out.replace('</head>', `    <meta property="og:image:width" content="${escapeHtml(imageWidth)}" />\n  </head>`);
      }
    }
    if (imageHeight) {
      if (/<meta\s+property=["']og:image:height["'].*?>/i.test(out)) {
        out = out.replace(/<meta\s+property=["']og:image:height["'].*?>/i, `<meta property="og:image:height" content="${escapeHtml(imageHeight)}" />`);
      } else {
        out = out.replace('</head>', `    <meta property="og:image:height" content="${escapeHtml(imageHeight)}" />\n  </head>`);
      }
    }
  }

  if (robots) {
    if (out.includes('<meta name="robots"')) {
      out = out.replace(/<meta\s+name=["']robots["'].*?>/i, `<meta name="robots" content="${escapeHtml(robots)}" />`);
    } else {
      out = out.replace('</head>', `    <meta name="robots" content="${escapeHtml(robots)}" />\n  </head>`);
    }
  }

  if (type === 'product' && price) {
    out = out.replace(/<meta\s+property=["']og:type["'].*?>/i, `<meta property="og:type" content="product" />\n    <meta property="product:price:amount" content="${price}" />\n    <meta property="product:price:currency" content="LKR" />`);
  }

  if (schemaOrg) {
    const safeSchema = JSON.stringify(schemaOrg, null, 2).replace(/</g, '\\u003c');
    const jsonLd = `\n    <!-- Dynamic Page JSON-LD -->\n    <script type="application/ld+json">\n${safeSchema}\n    </script>\n`;
    out = out.replace('</head>', `${jsonLd}</head>`);
  }

  if (!/application\/rss\+xml/i.test(out)) {
    out = out.replace('</head>', `    <link rel="alternate" type="application/rss+xml" title="HaveItAll.lk Latest Products" href="${SITE_URL}/feed.xml" />\n  </head>`);
  }

  if (preloadImageUrl && !preloadImageUrl.startsWith('data:')) {
    out = out.replace('</head>', `    <link rel="preload" as="image" href="${escapeHtml(preloadImageUrl)}" fetchpriority="high" />\n  </head>`);
  }

  if (initialData) {
    const safeData = JSON.stringify(initialData).replace(/</g, '\\u003c');
    const dataScript = `\n    <!-- Hydrated SSR Initial State -->\n    <script>window.__INITIAL_DATA__ = ${safeData};</script>\n`;
    if (out.includes('window.__INITIAL_DATA__')) {
      out = out.replace(/<script[^>]*>window\.__INITIAL_DATA__\s*=.*?<\/script>/is, `<script>window.__INITIAL_DATA__ = ${safeData};</script>`);
    } else {
      out = out.replace('</head>', `${dataScript}</head>`);
    }
  }

  return out;
}
