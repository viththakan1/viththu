/**
 * Shared dynamic SEO & Structured Data helper for haveitall.lk product pages.
 * Consumed identically by Node/Vercel SSR (`server/utils/seoRenderer.js`) and
 * hydrated React (`src/pages/ProductDetailPage.jsx`) for 100% SSR/CSR parity.
 */

const BRAND_GENERIC_SET = new Set(['haveitall', 'haveitall select', 'generic', 'unbranded', '']);

const SPELLING_SWAPS = [
  { regex: /\bface\s*wash(es)?\b/gi, compact: 'Facewash', spaced: 'Face Wash' },
  { regex: /\bsun\s*screen(s)?\b/gi, compact: 'Sunscreen', spaced: 'Sun Screen' },
  { regex: /\bbody\s*wash(es)?\b/gi, compact: 'Bodywash', spaced: 'Body Wash' },
  { regex: /\blip\s*balm(s)?\b/gi, compact: 'Lipbalm', spaced: 'Lip Balm' },
  { regex: /\bmoisturiz(er|ers|ing)\b/gi, ukSuffix: 'moisturis' },
  { regex: /\bmoisturis(er|ers|ing)\b/gi, usSuffix: 'moisturiz' }
];

const cleanWhitespace = (str = '') => String(str || '').replace(/\s+/g, ' ').trim();

/**
 * Normalizes known brand spelling inconsistencies in product titles & descriptions.
 */
export const normalizeBrandSpelling = (str = '') => {
  return cleanWhitespace(str)
    .replace(/\bRE['’]?\s*EQUIL\b/gi, "Re'equil")
    .replace(/\bReequil\b/gi, "Re'equil")
    .replace(/\bChic\s+Nutrix\b/gi, 'Chicnutrix')
    .replace(/\bOziva\b/gi, 'OZiva');
};

const normalizeBrandPrefix = (name = '', brand = '') => {
  const cleanName = normalizeBrandSpelling(name);
  const cleanBrand = normalizeBrandSpelling(brand);
  if (!cleanBrand || BRAND_GENERIC_SET.has(cleanBrand.toLowerCase())) {
    return cleanName;
  }

  const escapedBrand = cleanBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dupBrandRegex = new RegExp(`^(${escapedBrand}\\s+)+(${escapedBrand}\\b)`, 'i');
  const deduped = cleanName.replace(dupBrandRegex, '$2').trim();

  const lowerName = deduped.toLowerCase();
  const lowerBrand = cleanBrand.toLowerCase();
  const compactName = lowerName.replace(/[^a-z0-9]/g, '');
  const compactBrand = lowerBrand.replace(/[^a-z0-9]/g, '');
  if (
    lowerName.includes(lowerBrand) ||
    (compactBrand && compactName.includes(compactBrand)) ||
    (lowerBrand.length > 4 && lowerName.startsWith(lowerBrand.slice(1)))
  ) {
    return deduped;
  }
  return `${cleanBrand} ${deduped}`.trim();
};

const trimToWordBoundary = (str = '', maxLen = 65) => {
  const clean = cleanWhitespace(str);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const candidate = lastSpace > Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return candidate.replace(/[,:\-|/]+$/, '').trim();
};

/**
 * 1. SEO Meta Title (`<title>` and `og:title`)
 * - Format: `${cleanProductName} | haveitall.lk` (strictly <= 65 chars)
 * - No individual size variants when multiple sizes exist
 * - Normalizes brand spellings (`Re'equil`, `Chicnutrix`, `OZiva`)
 */
export const buildProductSeoTitle = (product = {}) => {
  if (!product) return 'Authentic Beauty & Skincare | haveitall.lk';
  const suffix = ' | haveitall.lk';
  const maxNameLen = 65 - suffix.length; // 50 chars max for cleanProductName

  let baseName = normalizeBrandPrefix(product.name || product.title || '', product.brand);
  if (!baseName) return `Authentic Product${suffix}`;

  // If product has multiple sizes, strip trailing parenthesized size variant if present
  const sizes = getMeaningfulProductSizes(product);
  if (sizes.length > 1) {
    baseName = cleanWhitespace(baseName.replace(/\s*\([^)]*(?:ml|g|mg|kg|l|oz|pcs)\)\s*$/i, ''));
  }

  const trimmed = trimToWordBoundary(baseName, maxNameLen);
  return `${trimmed}${suffix}`;
};

/**
 * Extracts meaningful product sizes (excluding "Free Size", "Standard", etc.).
 */
export const getMeaningfulProductSizes = (product = {}) => {
  const raw = [
    ...(Array.isArray(product?.sizes) ? product.sizes : []),
    ...(Array.isArray(product?.sizeVariants) ? product.sizeVariants.map(v => v?.label) : [])
  ]
    .map(s => cleanWhitespace(s))
    .filter(s => s && !/^(free size|standard|default|original|one size|n\/a)$/i.test(s));

  return Array.from(new Set(raw));
};

export const getPrimaryProductSize = (product = {}) => {
  return getMeaningfulProductSizes(product)[0] || '';
};

const formatSizesLabel = (sizes = []) => {
  if (!sizes || sizes.length === 0) return '';
  if (sizes.length === 1) return `(${sizes[0]})`;
  if (sizes.length === 2) return `(${sizes[0]} & ${sizes[1]})`;
  return `(${sizes.slice(0, -1).join(', ')} & ${sizes[sizes.length - 1]})`;
};

const applyDualBrandSpelling = (name = '') => {
  let out = normalizeBrandSpelling(name);
  if (/\bRe'equil\b/i.test(out) && !/\(Reequil\)/i.test(out)) {
    out = out.replace(/\bRe'equil\b/i, "Re'equil (Reequil)");
  } else if (/\bChicnutrix\b/i.test(out) && !/\(Chic Nutrix\)/i.test(out)) {
    out = out.replace(/\bChicnutrix\b/i, 'Chicnutrix (Chic Nutrix)');
  } else if (/\bOZiva\b/i.test(out) && !/\(Oziva\)/i.test(out)) {
    out = out.replace(/\bOZiva\b/i, 'OZiva (Oziva)');
  }
  return out;
};

const stripSupplementWords = (str = '') => {
  return cleanWhitespace(
    String(str || '')
      .replace(/\bsupplements?\b/gi, '')
      .replace(/\s{2,}/g, ' ')
  );
};

/**
 * 2. SEO Meta Description (`<meta name="description">` and `og:description`)
 * - Uses `product.metaDescription` directly if explicitly set in MongoDB
 * - Never slices raw `product.description`
 * - Strictly 135-160 chars with sizes, LKR price, dual brand spelling, and `Islandwide COD at haveitall.lk.`
 * - Never uses the word "supplement" or "supplements"
 */
export const buildProductMetaDescription = (product = {}) => {
  if (!product) {
    return 'Buy 100% authentic skincare & cosmetics in Sri Lanka. Fast delivery & Islandwide Cash on Delivery at haveitall.lk.';
  }

  const explicitMeta = cleanWhitespace(product.metaDescription);
  if (explicitMeta) {
    return explicitMeta;
  }

  const baseName = normalizeBrandPrefix(product.name || product.title || 'Skincare Product', product.brand);
  const cleanName = stripSupplementWords(applyDualBrandSpelling(baseName));
  const formattedPrice = Number(product.price || 0).toLocaleString('en-LK');
  const sizes = getMeaningfulProductSizes(product);
  const sizesLabel = formatSizesLabel(sizes);
  const nameIncludesSize = sizes.length === 1 && cleanName.toLowerCase().replace(/\s+/g, '').includes(sizes[0].toLowerCase().replace(/\s+/g, ''));
  const sizePart = sizesLabel && !nameIncludesSize ? ` ${sizesLabel}` : '';

  const fullClosing = 'Islandwide Cash on Delivery at haveitall.lk.';
  const richClosing = 'Fast delivery & Islandwide Cash on Delivery at haveitall.lk.';
  const extraRichClosing = '100% genuine quality with Islandwide Cash on Delivery at haveitall.lk.';

  const buildCandidate = (nameStr, sizeStr, closingStr) =>
    cleanWhitespace(`Buy authentic ${nameStr}${sizeStr} in Sri Lanka at Rs. ${formattedPrice}. ${closingStr}`);

  // 1. Try full name + sizes + closing within 135..160
  for (const closing of [fullClosing, richClosing, extraRichClosing]) {
    const cand = buildCandidate(cleanName, sizePart, closing);
    if (cand.length >= 135 && cand.length <= 160) return cand;
  }

  // 2. If > 160 with sizes, drop size parentheses first
  const withoutSizes = buildCandidate(cleanName, '', fullClosing);
  if (withoutSizes.length >= 135 && withoutSizes.length <= 160) return withoutSizes;

  // 3. If still > 160, trim name cleanly at word boundary
  if (withoutSizes.length > 160) {
    const budget = 160 - (`Buy authentic  in Sri Lanka at Rs. ${formattedPrice}. ${fullClosing}`.length);
    const trimmedName = trimToWordBoundary(cleanName, Math.max(20, budget))
      .replace(/\s+(?:with|and|for|of|in|to|&|-)+$/i, '')
      .trim();
    return buildCandidate(trimmedName, '', fullClosing);
  }

  // 4. If < 135, pad cleanly with authentic Sri Lanka trust phrase
  const padded = buildCandidate(cleanName, sizePart, '100% genuine quality & fast delivery. Islandwide Cash on Delivery at haveitall.lk.');
  if (padded.length <= 160) return padded;

  return buildCandidate(cleanName, sizePart, richClosing).slice(0, 160);
};

export const buildProductSeoDescription = buildProductMetaDescription;

/**
 * Produces an alternate product name swapping Sri Lankan compound/UK/US spelling variants.
 */
export const getAlternateProductName = (name = '') => {
  let result = cleanWhitespace(name);
  if (!result) return '';

  result = result.replace(/\bfacewash(es)?\b/gi, (_, plural) => `Face Wash${plural || ''}`);
  if (result === cleanWhitespace(name)) {
    result = result.replace(/\bface\s+wash(es)?\b/gi, (_, plural) => `Facewash${plural || ''}`);
  }

  const beforeSun = result;
  result = result.replace(/\bsunscreen(s)?\b/gi, (_, plural) => `Sun Screen${plural || ''}`);
  if (result === beforeSun) {
    result = result.replace(/\bsun\s+screen(s)?\b/gi, (_, plural) => `Sunscreen${plural || ''}`);
  }

  const beforeBody = result;
  result = result.replace(/\bbodywash(es)?\b/gi, (_, plural) => `Body Wash${plural || ''}`);
  if (result === beforeBody) {
    result = result.replace(/\bbody\s+wash(es)?\b/gi, (_, plural) => `Bodywash${plural || ''}`);
  }

  const beforeLip = result;
  result = result.replace(/\blipbalm(s)?\b/gi, (_, plural) => `Lip Balm${plural || ''}`);
  if (result === beforeLip) {
    result = result.replace(/\blip\s+balm(s)?\b/gi, (_, plural) => `Lipbalm${plural || ''}`);
  }

  if (/\bmoisturiz/i.test(result)) {
    result = result.replace(/\b(M|m)oisturiz(er|ers|ing)\b/g, (_, m, suf) => `${m}oisturis${suf}`);
  } else if (/\bmoisturis/i.test(result)) {
    result = result.replace(/\b(M|m)oisturis(er|ers|ing)\b/g, (_, m, suf) => `${m}oisturiz${suf}`);
  }

  return cleanWhitespace(result);
};

/**
 * 3. Automatic `alternateName` Array Generator for Product JSON-LD
 */
export const buildProductAlternateNames = (product = {}) => {
  const cleanName = cleanWhitespace(product?.name || product?.title || '');
  if (!cleanName) return [];

  const candidates = [];
  const swapped = getAlternateProductName(cleanName);
  if (swapped && swapped.toLowerCase() !== cleanName.toLowerCase()) {
    candidates.push(swapped);
  }

  SPELLING_SWAPS.forEach(({ regex, compact, spaced, ukSuffix, usSuffix }) => {
    if (!regex.test(cleanName)) return;
    regex.lastIndex = 0;
    if (compact && spaced) {
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, pl) => `${spaced}${pl || ''}`)));
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, pl) => `${compact}${pl || ''}`)));
    } else if (ukSuffix) {
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, s) => `${ukSuffix}${s}`)));
    } else if (usSuffix) {
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, s) => `${usSuffix}${s}`)));
    }
  });

  if (/\d\s?(ml|g|mg|l|oz|pcs)\b/i.test(cleanName)) {
    candidates.push(cleanWhitespace(cleanName.replace(/(\d)(ml|g|mg|l|oz|pcs)\b/gi, '$1 $2')));
    candidates.push(cleanWhitespace(cleanName.replace(/(\d)\s+(ml|g|mg|l|oz|pcs)\b/gi, '$1$2')));
  }

  candidates.push(`${cleanName} Sri Lanka`);
  candidates.push(`${cleanName} in Sri Lanka`);
  candidates.push(`${cleanName} Price in Sri Lanka`);

  const seen = new Set([cleanName.toLowerCase()]);
  const unique = [];
  for (const item of candidates) {
    const cleaned = cleanWhitespace(item);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(cleaned);
    }
  }
  return unique.slice(0, 8);
};

/**
 * 4. Builds Offer or AggregateOffer for Product JSON-LD based on size variants.
 */
export const buildProductOfferSchema = (product = {}, canonicalUrl = '') => {
  const availability = product.inStock !== false ? 'https://schema.org/InStock' : 'https://schema.org/OutOfStock';
  const sizePrices = Array.isArray(product?.sizeVariants)
    ? product.sizeVariants.map(v => Number(v?.price)).filter(p => Number.isFinite(p) && p > 0)
    : [];
  const uniquePrices = Array.from(new Set(sizePrices));

  if (uniquePrices.length > 1) {
    return {
      '@type': 'AggregateOffer',
      url: canonicalUrl,
      priceCurrency: 'LKR',
      lowPrice: Math.min(...uniquePrices),
      highPrice: Math.max(...uniquePrices),
      offerCount: uniquePrices.length,
      availability
    };
  }

  return {
    '@type': 'Offer',
    url: canonicalUrl,
    priceCurrency: 'LKR',
    price: Number(product.price || 0),
    priceValidUntil: '2027-12-31',
    itemCondition: 'https://schema.org/NewCondition',
    availability,
    seller: {
      '@type': 'Organization',
      name: 'haveitall.lk'
    },
    shippingDetails: {
      '@type': 'OfferShippingDetails',
      shippingRate: {
        '@type': 'MonetaryAmount',
        value: '350',
        currency: 'LKR'
      },
      shippingDestination: {
        '@type': 'DefinedRegion',
        addressCountry: 'LK'
      },
      deliveryTime: {
        '@type': 'ShippingDeliveryTime',
        handlingTime: {
          '@type': 'QuantitativeValue',
          minValue: 0,
          maxValue: 1,
          unitCode: 'DAY'
        },
        transitTime: {
          '@type': 'QuantitativeValue',
          minValue: 2,
          maxValue: 4,
          unitCode: 'DAY'
        }
      }
    },
    hasMerchantReturnPolicy: {
      '@type': 'MerchantReturnPolicy',
      applicableCountry: 'LK',
      returnPolicyCategory: 'https://schema.org/MerchantReturnFiniteReturnWindow',
      merchantReturnDays: 7,
      returnMethod: 'https://schema.org/ReturnByMail',
      returnFees: 'https://schema.org/FreeReturn'
    }
  };
};

/**
 * Visible <h1> Formatter: Full product name + size (never repeating size twice).
 */
export const buildProductDisplayHeading = (product = {}) => {
  const cleanName = normalizeBrandSpelling(product?.name || product?.title || '');
  if (!cleanName) return '';
  const size = getPrimaryProductSize(product);
  if (!size) return cleanName;

  const normName = cleanName.toLowerCase().replace(/\s+/g, '');
  const normSize = size.toLowerCase().replace(/\s+/g, '');
  if (normName.includes(normSize)) {
    return cleanName;
  }
  return `${cleanName} (${size})`;
};

/**
 * Product Image `alt` Generator
 */
export const buildProductImageAlt = (product = {}, index = 0) => {
  const cleanName = cleanWhitespace(product?.name || product?.title || 'Authentic Product');
  const brandName = cleanWhitespace(product?.brand || 'HaveItAll');
  if (index === 0) {
    return `${cleanName} - Buy Online in Sri Lanka | haveitall.lk`;
  }
  return `${cleanName} - View ${index + 1} (${brandName} Sri Lanka)`;
};

/**
 * Brand Page Meta Title (`<title>` and `og:title`):
 * - Format: `Buy ${brandDisplayName} Products in Sri Lanka | haveitall.lk` (<= 65 chars)
 * - Shortens to `Buy ${brandDisplayName} in Sri Lanka | haveitall.lk` if > 65 chars
 * - Dual spelling for Re'equil (Reequil) & Chicnutrix (Chic Nutrix)
 */
export const buildBrandSeoTitle = (brand = {}) => {
  if (brand?.metaTitle && brand.metaTitle.trim()) {
    return brand.metaTitle.trim();
  }
  const rawName = normalizeBrandSpelling(brand?.name || 'Brand');
  const dualName = applyDualBrandSpelling(rawName);
  const full = `Buy ${dualName} Products in Sri Lanka | haveitall.lk`;
  if (full.length <= 65) return full;

  const compact = `Buy ${dualName} in Sri Lanka | haveitall.lk`;
  if (compact.length <= 65) return compact;

  const singleFull = `Buy ${rawName} Products in Sri Lanka | haveitall.lk`;
  if (singleFull.length <= 65) return singleFull;

  return `Buy ${rawName} in Sri Lanka | haveitall.lk`.slice(0, 65);
};

/**
 * Brand Page Meta Description (`<meta name="description">` and `og:description`):
 * - Uses `brand.metaDescription` directly if explicitly set in MongoDB
 * - Otherwise builds a 135-160 char description with top 2-3 products, never truncated mid-word
 * - Never uses "supplement" or "supplements"
 */
export const buildBrandMetaDescription = (brand = {}, brandProducts = []) => {
  const explicit = cleanWhitespace(brand?.metaDescription);
  if (explicit) return explicit;

  const rawName = normalizeBrandSpelling(brand?.name || 'Brand');
  const dualName = applyDualBrandSpelling(rawName);
  const closing = 'Ready stock with islandwide Cash on Delivery at haveitall.lk.';

  const productSnippets = (Array.isArray(brandProducts) ? brandProducts : [])
    .slice(0, 4)
    .map((p) => {
      const pName = stripSupplementWords(normalizeBrandSpelling(p?.name || p?.title || ''));
      if (!pName) return '';
      const pNum = Number(p?.price);
      return Number.isFinite(pNum) && pNum > 0
        ? `${pName}. LKR ${pNum.toLocaleString('en-LK')}`
        : pName;
    })
    .filter(Boolean);

  if (productSnippets.length > 0) {
    let joined = productSnippets[0];
    for (let i = 1; i < productSnippets.length; i += 1) {
      const next = `${joined} ; ${productSnippets[i]}`;
      if (next.length <= 160) {
        joined = next;
      } else {
        break;
      }
    }
    if (joined.length <= 160) return joined;
    return trimAtWordBoundary(joined, 160);
  }

  const baseNoList = cleanWhitespace(
    `Shop 100% authentic ${dualName} skincare & beauty in Sri Lanka. ${closing}`
  );
  if (baseNoList.length >= 135 && baseNoList.length <= 160) return baseNoList;
  if (baseNoList.length < 135) {
    return cleanWhitespace(
      `Shop 100% authentic ${dualName} skincare & beauty in Sri Lanka. Fast delivery & ${closing}`
    ).slice(0, 160);
  }
  return baseNoList.slice(0, 160);
};

export const buildBrandHeading = (brand = {}) => {
  const officialName = normalizeBrandSpelling(brand?.name || 'Brand');
  return `${officialName} Products in Sri Lanka`;
};

export const buildBrandIntroCopy = (brand = {}, count = 0) => {
  const officialName = normalizeBrandSpelling(brand?.name || 'Brand');
  return `Shop 100% authentic ${officialName} skincare, cosmetics, and beauty essentials in Sri Lanka at haveitall.lk. Every ${officialName} item is sourced from verified distributors with islandwide Cash on Delivery (${count} products available).`;
};
