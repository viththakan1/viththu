/**
 * Shared dynamic SEO & Structured Data helper for HaveItAll.lk product pages.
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

const normalizeBrandPrefix = (name = '', brand = '') => {
  const cleanName = cleanWhitespace(name);
  const cleanBrand = cleanWhitespace(brand);
  if (!cleanBrand || BRAND_GENERIC_SET.has(cleanBrand.toLowerCase())) {
    return cleanName;
  }

  // Collapse accidental duplicate leading brand name (e.g. "Woodoo Woodoo ...")
  const escapedBrand = cleanBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const dupBrandRegex = new RegExp(`^(${escapedBrand}\\s+)+(${escapedBrand}\\b)`, 'i');
  const deduped = cleanName.replace(dupBrandRegex, '$2').trim();

  // Do not repeat brand if name already starts with or includes brand (space/punctuation insensitive)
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

const trimToWordBoundary = (str = '', maxLen = 60) => {
  const clean = cleanWhitespace(str);
  if (clean.length <= maxLen) return clean;
  const sliced = clean.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  const candidate = lastSpace > Math.floor(maxLen * 0.55) ? sliced.slice(0, lastSpace) : sliced;
  return candidate.replace(/[,:\-|/]+$/, '').trim();
};

/**
 * Produces an alternate product name swapping Sri Lankan compound/UK/US spelling variants
 * (e.g. Facewash <-> Face Wash, Sunscreen <-> Sun Screen, Moisturizer <-> Moisturiser).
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
 * Produces a spaced meta-description variant that guarantees high-volume spaced spellings
 * (Face Wash, Sun Screen, Body Wash, Lip Balm) appear cleanly in the meta description,
 * plus alternate Moisturizer <-> Moisturiser spellings.
 */
export const getDescriptionKeywordName = (name = '') => {
  let result = cleanWhitespace(name);
  if (!result) return '';

  result = result.replace(/\bface\s*wash(es)?\b/gi, (_, plural) => `Face Wash${plural || ''}`);
  result = result.replace(/\bsun\s*screen(s)?\b/gi, (_, plural) => `Sun Screen${plural || ''}`);
  result = result.replace(/\bbody\s*wash(es)?\b/gi, (_, plural) => `Body Wash${plural || ''}`);
  result = result.replace(/\blip\s*balm(s)?\b/gi, (_, plural) => `Lip Balm${plural || ''}`);

  if (/\bmoisturiz/i.test(result)) {
    result = result.replace(/\b(M|m)oisturiz(er|ers|ing)\b/g, (_, m, suf) => `${m}oisturis${suf}`);
  } else if (/\bmoisturis/i.test(result)) {
    result = result.replace(/\b(M|m)oisturis(er|ers|ing)\b/g, (_, m, suf) => `${m}oisturiz${suf}`);
  }

  return cleanWhitespace(result);
};

/**
 * Strips legacy boilerplate suffixes from product.seoTitle (even when saved in MongoDB)
 * so every product title stays concise (~50-60 chars) without truncation.
 */
const stripSeoTitleBoilerplate = (rawTitle = '') => {
  let cleaned = cleanWhitespace(rawTitle);
  cleaned = cleaned.replace(/\s*[|\-–]\s*Buy Online(?:\s+in Sri Lanka)?(?:\s*\|\s*HaveItAll\.lk)?\s*$/i, '');
  cleaned = cleaned.replace(/\s*\|\s*Sri Lanka\s*\|\s*HaveItAll\.lk\s*$/i, '');
  cleaned = cleaned.replace(/\s*\|\s*(?:Sri Lanka|HaveItAll\.lk)\s*$/i, '');
  return cleanWhitespace(cleaned);
};

/**
 * Detects legacy auto-generated boilerplate seoDescription strings (>165 chars with COD template)
 * so real manually curated seoDescription values are preserved.
 */
const isLegacyAutoSeoDescription = (seoDesc = '') => {
  const d = cleanWhitespace(seoDesc);
  if (!d) return true;
  return (
    /with Islandwide Cash on Delivery in Sri Lanka at HaveItAll\.lk\.?$/i.test(d) ||
    (d.length > 165 && /- Rs\.\s*[\d,.]+\.\s*100% Authentic/i.test(d))
  );
};

/**
 * 1. Smart, Concise SEO <title> Generator (50-60 Characters Target)
 * - Even when product.seoTitle exists in MongoDB, strips `| Buy Online in Sri Lanka | HaveItAll.lk`
 *   boilerplate and enforces a concise 50-60 char target (`${name} | Sri Lanka` / `| HaveItAll.lk`)
 * - Never repeats the brand name twice if product.name already starts with product.brand
 */
export const buildProductSeoTitle = (product = {}) => {
  if (!product) return 'Product | HaveItAll.lk';
  const rawCustomTitle = cleanWhitespace(product.seoTitle);
  const strippedCustomTitle = rawCustomTitle ? stripSeoTitleBoilerplate(rawCustomTitle) : '';
  const hadBoilerplate = rawCustomTitle && strippedCustomTitle.toLowerCase() !== rawCustomTitle.toLowerCase();

  // Preserve short intentional custom titles written without legacy boilerplate
  if (rawCustomTitle && !hadBoilerplate && rawCustomTitle.length <= 60 && rawCustomTitle.length >= 45) {
    return rawCustomTitle;
  }

  // Prefer stripped custom title if meaningful (>= 24 chars), otherwise canonical product name
  const seedTitle = (strippedCustomTitle && strippedCustomTitle.length >= 24)
    ? strippedCustomTitle
    : (product.name || product.title || '');
  const baseName = normalizeBrandPrefix(seedTitle, product.brand);
  if (!baseName) return 'Authentic Product | HaveItAll.lk';

  // Target 50-60 chars cleanly
  const withSriLanka = `${baseName} | Sri Lanka`;
  if (withSriLanka.length >= 48 && withSriLanka.length <= 60) {
    return withSriLanka;
  }

  if (withSriLanka.length < 48) {
    const withFullBrand = `${baseName} | Sri Lanka | HaveItAll.lk`;
    if (withFullBrand.length <= 60) {
      return withFullBrand;
    }
    const withBuyOnline = `${baseName} | Buy Online | Sri Lanka`;
    if (withBuyOnline.length <= 60) {
      return withBuyOnline;
    }
    const withBuy = `${baseName} | Buy in Sri Lanka`;
    if (withBuy.length <= 60) {
      return withBuy;
    }
    const withStore = `${baseName} | HaveItAll.lk`;
    if (withStore.length >= 45 && withStore.length <= 60) {
      return withStore;
    }
    return withSriLanka;
  }

  // Exceeds 60 chars with " | Sri Lanka" (> 48 char base name)
  const maxBaseForSriLanka = 60 - ' | Sri Lanka'.length;
  const maxBaseForSite = 60 - ' | HaveItAll.lk'.length;

  const trimmedSriLanka = trimToWordBoundary(baseName, maxBaseForSriLanka);
  if (`${trimmedSriLanka} | Sri Lanka`.length >= 48) {
    return `${trimmedSriLanka} | Sri Lanka`;
  }

  const trimmedSite = trimToWordBoundary(baseName, maxBaseForSite);
  if (`${trimmedSite} | HaveItAll.lk`.length >= 48) {
    return `${trimmedSite} | HaveItAll.lk`;
  }

  return `${trimmedSriLanka} | Sri Lanka`;
};

/**
 * Extracts a concise, high-signal product benefit / ingredient phrase for meta description.
 */
const extractBenefitSnippet = (product = {}, altName = '') => {
  const rawDesc = cleanWhitespace(product.description || '')
    .replace(/^(about this item|product specifications?|key benefits?|overview|description|features?)\s*:?\s*/i, '')
    .replace(/^[•\-*\u2022]+\s*/g, '');

  const formulation = cleanWhitespace(product.formulation || product.fabric || '');
  let source = rawDesc || formulation || '';

  // Remove redundant leading product name if description starts with it
  const cleanName = cleanWhitespace(product.name || '');
  if (cleanName && source.toLowerCase().startsWith(cleanName.toLowerCase())) {
    source = cleanWhitespace(source.slice(cleanName.length).replace(/^[:\-–|,]+\s*/, ''));
  }

  // Strip generic headings like "BOOSTS RADIANCE:" or size-only prefix tokens while keeping benefit phrasing
  source = source
    .replace(/^(?:product specifications?|specifications?|size|net weight|volume)\s*:?\s*\d*\s*(?:ml|g|mg|l|oz|pcs)?\s*/i, '')
    .replace(/^[A-Z0-9 &+\-%/]{4,40}:\s*/g, '')
    .trim();

  if (!source) {
    const brand = cleanWhitespace(product.brand || 'HaveItAll');
    const cat = cleanWhitespace(product.category || 'Skincare');
    return `100% genuine ${brand} ${cat.toLowerCase()} for daily care`;
  }

  // Prefer first clean sentence/clause (skip tiny size/label tokens)
  const clauses = source.split(/(?<=[.!?])\s+/).map(c => cleanWhitespace(c).replace(/[.!?]+$/, '')).filter(Boolean);
  const firstClause = clauses.find(c => c.length >= 16 && !/^\d+\s*(ml|g|mg|l|oz|pcs)$/i.test(c)) || clauses[0] || source;
  if (altName && firstClause.toLowerCase() === altName.toLowerCase()) {
    return `100% genuine ${cleanWhitespace(product.category || 'product').toLowerCase()} formulated for effective care`;
  }
  return firstClause;
};

/**
 * 2. High-Converting Dynamic <meta name="description"> Generator (140-158 Characters)
 * Includes alternate spelling, exact LKR price, 100% authentic trust signal, Sri Lanka, and COD.
 */
export const buildProductSeoDescription = (product = {}) => {
  if (!product) {
    return 'Buy 100% authentic skincare, cosmetics & supplements in Sri Lanka with islandwide Cash on Delivery at HaveItAll.lk.';
  }

  const customSeoDesc = cleanWhitespace(product.seoDescription);
  if (customSeoDesc && !isLegacyAutoSeoDescription(customSeoDesc)) {
    return customSeoDesc;
  }

  const cleanName = cleanWhitespace(product.name || product.title || 'Skincare Product');
  const descKeywordName = getDescriptionKeywordName(cleanName) || cleanName;
  const formattedPrice = Number(product.price || 0).toLocaleString('en-LK');
  const benefitRaw = extractBenefitSnippet(product, descKeywordName);

  const suffixFull = ' with islandwide Cash on Delivery at HaveItAll.lk.';
  const suffixMid = ' + islandwide Cash on Delivery at HaveItAll.lk.';
  const suffixShort = ' with Cash on Delivery at HaveItAll.lk.';

  const cleanBenefitClip = (str = '') => {
    let s = cleanWhitespace(str);
    const trailingStop = /\b(the|a|an|your|our|its|this|that|and|or|for|of|with|to|in|on|by|from|as|is|are)\s*$/i;
    for (let i = 0; i < 3; i += 1) {
      if (!trailingStop.test(s) && !/[&+,:\-|/]$/.test(s)) break;
      s = s.replace(trailingStop, '').replace(/[&+,:\-|/]+$/, '').trim();
    }
    return s;
  };

  const composeWithinRange = (prefix, suffix, rawBenefit) => {
    const budget = 158 - prefix.length - suffix.length;
    if (budget < 14) return null;
    let body = cleanBenefitClip(trimToWordBoundary(rawBenefit, budget));
    if (!body || body.length < 8) body = '100% original care';
    body = body.charAt(0).toUpperCase() + body.slice(1);
    let candidate = `${prefix}${body}${suffix}`;

    // Pad slightly if under 140 chars without clipping the COD suffix
    if (candidate.length < 140) {
      const fillers = [
        'Fast 2–4 day delivery',
        '100% genuine quality',
        '100% original guaranteed'
      ];
      for (const filler of fillers) {
        const extra = `${body}. ${filler}`;
        const next = `${prefix}${extra}${suffix}`;
        if (next.length <= 158) {
          candidate = next;
          if (candidate.length >= 140) break;
        }
      }
    }
    return candidate.length <= 158 ? candidate : `${prefix}${trimToWordBoundary(body, budget)}${suffix}`.slice(0, 158);
  };

  const prefixFull = `Buy authentic ${descKeywordName} in Sri Lanka for Rs. ${formattedPrice}. `;
  let desc =
    composeWithinRange(prefixFull, suffixFull, benefitRaw) ||
    composeWithinRange(prefixFull, suffixMid, benefitRaw) ||
    composeWithinRange(prefixFull, suffixShort, benefitRaw);

  // Handle long product names by trimming descKeywordName cleanly so the full COD suffix is preserved intact
  if (!desc) {
    const compactBudget = Math.max(24, 158 - (`Buy authentic  in Sri Lanka for Rs. ${formattedPrice}.${suffixFull}`.length + 14));
    let compactDescName = getDescriptionKeywordName(trimToWordBoundary(cleanName, compactBudget)) || trimToWordBoundary(descKeywordName, compactBudget);
    const compactPrefix = `Buy authentic ${compactDescName} in Sri Lanka for Rs. ${formattedPrice}. `;
    desc =
      composeWithinRange(compactPrefix, suffixFull, benefitRaw) ||
      composeWithinRange(compactPrefix, suffixShort, benefitRaw) ||
      `Buy authentic ${compactDescName} in Sri Lanka for Rs. ${formattedPrice}${suffixFull}`;
    if (desc.length > 158) {
      const tighterName = trimToWordBoundary(compactDescName, Math.max(18, 158 - `Buy authentic  in Sri Lanka for Rs. ${formattedPrice}${suffixShort}`.length));
      desc = `Buy authentic ${tighterName} in Sri Lanka for Rs. ${formattedPrice}${suffixShort}`;
    }
  }

  return desc;
};

/**
 * 3. Automatic `alternateName` Array Generator for Product JSON-LD
 * Generates unique Sri Lankan spelling & query variations without duplicating Product.name.
 */
export const buildProductAlternateNames = (product = {}) => {
  const cleanName = cleanWhitespace(product?.name || product?.title || '');
  if (!cleanName) return [];

  const candidates = [];
  const swapped = getAlternateProductName(cleanName);
  if (swapped && swapped.toLowerCase() !== cleanName.toLowerCase()) {
    candidates.push(swapped);
  }

  // Individual single-keyword swaps for names containing multiple terms
  SPELLING_SWAPS.forEach(({ regex, compact, spaced, ukSuffix, usSuffix }) => {
    if (!regex.test(cleanName)) return;
    regex.lastIndex = 0;
    if (compact && spaced) {
      const vSpaced = cleanWhitespace(cleanName.replace(regex, (_, pl) => `${spaced}${pl || ''}`));
      const vCompact = cleanWhitespace(cleanName.replace(regex, (_, pl) => `${compact}${pl || ''}`));
      candidates.push(vSpaced, vCompact);
    } else if (ukSuffix) {
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, s) => `${ukSuffix}${s}`)));
    } else if (usSuffix) {
      candidates.push(cleanWhitespace(cleanName.replace(regex, (_, s) => `${usSuffix}${s}`)));
    }
  });

  // Unit spacing variant (e.g. "100ml" <-> "100 ml")
  if (/\d\s?(ml|g|mg|l|oz|pcs)\b/i.test(cleanName)) {
    candidates.push(cleanWhitespace(cleanName.replace(/(\d)(ml|g|mg|l|oz|pcs)\b/gi, '$1 $2')));
    candidates.push(cleanWhitespace(cleanName.replace(/(\d)\s+(ml|g|mg|l|oz|pcs)\b/gi, '$1$2')));
  }

  // High-intent Sri Lankan search modifiers
  candidates.push(`${cleanName} Sri Lanka`);
  candidates.push(`${cleanName} in Sri Lanka`);
  candidates.push(`${cleanName} Price in Sri Lanka`);
  if (swapped && swapped.toLowerCase() !== cleanName.toLowerCase()) {
    candidates.push(`${swapped} Sri Lanka`);
  }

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
 * Extracts primary product size when meaningful (ignoring "Free Size", "Standard", etc.).
 */
export const getPrimaryProductSize = (product = {}) => {
  const candidates = [
    ...(Array.isArray(product?.sizes) ? product.sizes : []),
    ...(Array.isArray(product?.sizeVariants) ? product.sizeVariants.map(v => v?.label) : [])
  ]
    .map(s => cleanWhitespace(s))
    .filter(s => s && !/^(free size|standard|default|original|one size|n\/a)$/i.test(s));

  return candidates[0] || '';
};

/**
 * 4a. Visible <h1> Formatter: Full product name + size (never repeating size twice).
 */
export const buildProductDisplayHeading = (product = {}) => {
  const cleanName = cleanWhitespace(product?.name || product?.title || '');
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
 * 4b. Product Image `alt` Generator:
 * - Main image (index 0): `${product.name} - Buy Online in Sri Lanka | HaveItAll.lk`
 * - Secondary images (index > 0): `${product.name} - View ${index + 1} (${brand} Sri Lanka)`
 */
export const buildProductImageAlt = (product = {}, index = 0) => {
  const cleanName = cleanWhitespace(product?.name || product?.title || 'Authentic Product');
  const brandName = cleanWhitespace(product?.brand || 'HaveItAll');
  if (index === 0) {
    return `${cleanName} - Buy Online in Sri Lanka | HaveItAll.lk`;
  }
  return `${cleanName} - View ${index + 1} (${brandName} Sri Lanka)`;
};
