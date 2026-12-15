import { Product } from '../models/Product.js';
import { toSlug } from '../utils/slug.js';

const SITE_URL = 'https://haveitall.lk';
const SELLER_NAME = 'HaveItAll.lk';
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

/**
 * Market configuration kept separate from feed generation logic.
 * Remains disabled until Sri Lankan merchant eligibility & LKR acceptance
 * are confirmed by OpenAI Commerce.
 */
export const OPENAI_FEED_MARKET_CONFIG = {
  enabled: false,
  storeCountry: '',
  targetCountries: [],
  currency: 'LKR',
  eligibleSearch: false,
  eligibleCheckout: false
};

let feedCache = {
  csv: null,
  summary: null,
  generatedAt: null,
  expiresAt: 0
};

export const invalidateProductFeedCache = () => {
  feedCache = { csv: null, summary: null, generatedAt: null, expiresAt: 0 };
};

const escapeCsvCell = (value) => {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
};

const toAbsoluteImageUrl = (rawUrl) => {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) return '';
  if (trimmed.includes('placeholder-product') || trimmed.includes('placeholder-brand')) return '';

  if (trimmed.startsWith('/api/image-proxy') || trimmed.startsWith('/image-proxy')) {
    return `${SITE_URL}${trimmed.startsWith('/api') ? trimmed : `/api${trimmed}`}`;
  }
  if (trimmed.startsWith('/')) {
    return `${SITE_URL}${trimmed}`;
  }
  if (/^https:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return '';
};

const resolveAvailability = (inStock, stockQty) => {
  if (inStock === false) return 'out_of_stock';
  if (typeof stockQty === 'number' && !Number.isNaN(stockQty)) {
    if (stockQty <= 0) return 'out_of_stock';
    if (inStock === true && stockQty > 0) return 'in_stock';
  }
  if (inStock === true && (stockQty === undefined || stockQty === null)) {
    return 'unknown';
  }
  return 'unknown';
};

const formatLkrPrice = (amount) => {
  const num = Number(amount);
  if (!Number.isFinite(num) || num <= 0) return '';
  return `${Number.isInteger(num) ? num : num.toFixed(2)} ${OPENAI_FEED_MARKET_CONFIG.currency}`;
};

const resolvePricing = (priceVal, oldPriceVal) => {
  const current = Number(priceVal);
  const old = Number(oldPriceVal);
  if (!Number.isFinite(current) || current <= 0) {
    return { valid: false, regularPrice: '', salePrice: '' };
  }
  if (Number.isFinite(old) && old > current) {
    return {
      valid: true,
      regularPrice: formatLkrPrice(old),
      salePrice: formatLkrPrice(current)
    };
  }
  return {
    valid: true,
    regularPrice: formatLkrPrice(current),
    salePrice: ''
  };
};

const CSV_HEADERS = [
  'item_id',
  'title',
  'description',
  'url',
  'brand',
  'seller_name',
  'image_url',
  'additional_image_urls',
  'availability',
  'price',
  'sale_price',
  'gtin',
  'group_id',
  'listing_has_variations',
  'variant_dict',
  'target_countries',
  'store_country',
  'is_eligible_search',
  'is_eligible_checkout'
];

export const buildOpenAiProductFeed = (products = []) => {
  const seenItemIds = new Set();
  const rows = [];
  const invalidRecords = [];
  let eligibleProducts = 0;
  let excludedProducts = 0;
  let variantRows = 0;

  const targetCountriesStr = OPENAI_FEED_MARKET_CONFIG.enabled
    ? OPENAI_FEED_MARKET_CONFIG.targetCountries.join(',')
    : '';
  const storeCountryStr = OPENAI_FEED_MARKET_CONFIG.enabled
    ? OPENAI_FEED_MARKET_CONFIG.storeCountry
    : '';

  for (const p of products) {
    const baseId = String(p?.id || p?._id || '').trim();
    const title = String(p?.name || '').replace(/\s+/g, ' ').trim();
    const slug = String(p?.slug || toSlug(title) || '').trim();
    const productUrl = slug ? `${SITE_URL}/product/${slug}` : '';
    const primaryImage = toAbsoluteImageUrl(p?.image || (Array.isArray(p?.images) && p.images[0]) || '');
    const brand = String(p?.brand || '').trim() || 'HaveItAll';
    const description = String(p?.description || title).trim();
    const availability = resolveAvailability(p?.inStock, p?.stockQty);
    const gtin = String(p?.barcode || '').trim();

    if (!baseId || !title || !productUrl || !primaryImage) {
      excludedProducts++;
      invalidRecords.push({
        id: baseId || 'unknown',
        name: title || 'unnamed',
        reason: !baseId
          ? 'missing_id'
          : !title
            ? 'missing_title'
            : !productUrl
              ? 'invalid_url'
              : 'missing_or_invalid_image'
      });
      continue;
    }

    const gallery = Array.isArray(p?.images)
      ? p.images.map(toAbsoluteImageUrl).filter((u) => u && u !== primaryImage)
      : [];
    const additionalImagesStr = [...new Set(gallery)].slice(0, 10).join(',');

    const colorVars = Array.isArray(p?.colorVariants) ? p.colorVariants.filter((v) => v && v.name) : [];
    const sizeVars = Array.isArray(p?.sizeVariants) ? p.sizeVariants.filter((v) => v && v.label) : [];
    const hasVariations = colorVars.length > 0 || sizeVars.length > 0;

    if (hasVariations) {
      const variantDefs = [];
      if (sizeVars.length > 0) {
        sizeVars.forEach((sv, idx) => {
          const vSlug = toSlug(sv.label) || `s${idx + 1}`;
          variantDefs.push({
            itemId: `${baseId}-${vSlug}`,
            variantDict: JSON.stringify({ size: String(sv.label).trim() }),
            price: sv.price ?? p.price,
            oldPrice: sv.oldPrice ?? p.oldPrice,
            image: primaryImage
          });
        });
      } else {
        colorVars.forEach((cv, idx) => {
          const vSlug = toSlug(cv.name) || `c${idx + 1}`;
          variantDefs.push({
            itemId: `${baseId}-${vSlug}`,
            variantDict: JSON.stringify({ color: String(cv.name).trim() }),
            price: cv.price ?? p.price,
            oldPrice: cv.oldPrice ?? p.oldPrice,
            image: toAbsoluteImageUrl(cv.image) || primaryImage
          });
        });
      }

      let addedForProduct = 0;
      for (const v of variantDefs) {
        if (seenItemIds.has(v.itemId)) continue;
        const pricing = resolvePricing(v.price, v.oldPrice);
        if (!pricing.valid) continue;
        seenItemIds.add(v.itemId);
        addedForProduct++;
        variantRows++;
        rows.push([
          v.itemId,
          title,
          description,
          productUrl,
          brand,
          SELLER_NAME,
          v.image,
          additionalImagesStr,
          availability,
          pricing.regularPrice,
          pricing.salePrice,
          gtin,
          baseId,
          'true',
          v.variantDict,
          targetCountriesStr,
          storeCountryStr,
          String(OPENAI_FEED_MARKET_CONFIG.eligibleSearch),
          String(OPENAI_FEED_MARKET_CONFIG.eligibleCheckout)
        ]);
      }

      if (addedForProduct > 0) {
        eligibleProducts++;
      } else {
        excludedProducts++;
        invalidRecords.push({ id: baseId, name: title, reason: 'invalid_variant_pricing_or_duplicate' });
      }
      continue;
    }

    if (seenItemIds.has(baseId)) {
      excludedProducts++;
      invalidRecords.push({ id: baseId, name: title, reason: 'duplicate_item_id' });
      continue;
    }

    const pricing = resolvePricing(p?.price, p?.oldPrice);
    if (!pricing.valid) {
      excludedProducts++;
      invalidRecords.push({ id: baseId, name: title, reason: 'invalid_price' });
      continue;
    }

    seenItemIds.add(baseId);
    eligibleProducts++;
    rows.push([
      baseId,
      title,
      description,
      productUrl,
      brand,
      SELLER_NAME,
      primaryImage,
      additionalImagesStr,
      availability,
      pricing.regularPrice,
      pricing.salePrice,
      gtin,
      '',
      'false',
      '',
      targetCountriesStr,
      storeCountryStr,
      String(OPENAI_FEED_MARKET_CONFIG.eligibleSearch),
      String(OPENAI_FEED_MARKET_CONFIG.eligibleCheckout)
    ]);
  }

  const csvLines = [
    CSV_HEADERS.join(','),
    ...rows.map((r) => r.map(escapeCsvCell).join(','))
  ];

  const summary = {
    marketEnabled: OPENAI_FEED_MARKET_CONFIG.enabled,
    currency: OPENAI_FEED_MARKET_CONFIG.currency,
    totalProducts: products.length,
    eligibleProducts,
    excludedProducts,
    invalidRecordsCount: invalidRecords.length,
    invalidRecords: invalidRecords.slice(0, 25),
    generatedRows: rows.length,
    variantRows,
    lastGeneratedAt: new Date().toISOString()
  };

  return { csv: csvLines.join('\n'), summary };
};

export const getCachedOpenAiProductFeed = async () => {
  const now = Date.now();
  if (feedCache.csv && feedCache.expiresAt > now) {
    return { csv: feedCache.csv, summary: feedCache.summary, cached: true };
  }

  const products = await Product.find({}).lean();
  const { csv, summary } = buildOpenAiProductFeed(products);
  feedCache = {
    csv,
    summary,
    generatedAt: summary.lastGeneratedAt,
    expiresAt: now + CACHE_TTL_MS
  };
  return { csv, summary, cached: false };
};
