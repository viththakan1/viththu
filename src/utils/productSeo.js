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
 * Detects legacy auto-truncated, overly long (>160 chars), or malformed seoDescription strings
 * so they are bypassed in favor of clean, complete dynamic meta descriptions.
 */
const isInvalidOrLegacySeoDescription = (seoDesc = '') => {
  const d = cleanWhitespace(seoDesc);
  if (!d) return true;
  if (d.length > 160 || d.length < 135) return true;
  if (/\.{3}$/.test(d) || !/[.!?]$/.test(d)) return true;
  if (
    /with Islandwide Cash on Delivery in Sri Lanka at HaveItAll\.lk\.?$/i.test(d) ||
    /- Rs\.\s*[\d,.]+/i.test(d)
  ) {
    return true;
  }
  return false;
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
const DANGLING_END_WORDS = /\b(the|a|an|your|our|its|this|that|these|those|and|or|but|for|of|with|to|in|on|at|by|from|as|is|are|was|were|into|like|such|using|featuring|including|clear|hello)\s*[.!?]?$/i;

const sanitizeSentenceText = (str = '') => {
  return cleanWhitespace(
    String(str || '')
      .replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, ' ')
      .replace(/^[•\-*\u2022]+\s*/g, '')
  );
};

const ensureCompleteSentence = (text = '') => {
  let s = sanitizeSentenceText(text);
  if (!s) return '';
  s = s.replace(/[,;:\-|/]+$/, '').trim();
  if (!s) return '';
  if (!/[.!?]$/.test(s)) s = `${s}.`;
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const isValidCompleteSentence = (sentence = '', cleanName = '') => {
  const s = cleanWhitespace(sentence);
  if (s.length < 18 || s.length > 90) return false;
  const words = s.replace(/[.!?]+$/, '').split(/\s+/).filter(Boolean);
  if (words.length < 3) return false;
  if (DANGLING_END_WORDS.test(s)) return false;
  const openParens = (s.match(/\(/g) || []).length;
  const closeParens = (s.match(/\)/g) || []).length;
  if (openParens !== closeParens) return false;
  if ((s.match(/"/g) || []).length % 2 !== 0) return false;
  if (cleanName && s.toLowerCase().replace(/[.!?]+$/, '') === cleanName.toLowerCase()) return false;
  // Reject partial fragments with no verb/action/descriptor context (e.g. just "Woodoo's Hello, Clear.")
  if (/[’']s\s+[A-Z][\w, ]{0,18}\.?$/i.test(s)) return false;
  return true;
};

/**
 * Extracts ranked, grammatically complete benefit/ingredient sentences from product.description
 * (never cutting off mid-word or returning incomplete fragments).
 */
const extractCandidateSentences = (product = {}) => {
  const rawLines = String(product.description || '')
    .split(/\r?\n+/)
    .map(l => sanitizeSentenceText(l))
    .filter(Boolean);

  const formulation = sanitizeSentenceText(product.formulation || product.fabric || '');
  if (formulation && formulation.split(/\s+/).length >= 3) {
    rawLines.push(formulation);
  }

  const cleanName = cleanWhitespace(product.name || '');
  const cleanBrand = cleanWhitespace(product.brand || '');
  const candidates = [];

  const pushCandidate = (rawText) => {
    let s = sanitizeSentenceText(rawText);
    if (!s) return;

    // Strip boilerplate section headers
    s = s
      .replace(/^(?:about this item|product specifications?|specifications?|key benefits?|benefits?|overview|description|features?|key ingredients?|ingredients?|skin compatibility|target audience|fragrance profile|how to use|usage)\s*:?\s*/i, '')
      .replace(/^[A-Z0-9 &+\-%/]{3,42}\s*:\s*/g, '')
      .trim();

    if (!s) return;

    // Strip redundant leading possessive brand or full product name if followed by full predicate
    if (cleanName && s.toLowerCase().startsWith(cleanName.toLowerCase())) {
      const rest = cleanWhitespace(s.slice(cleanName.length).replace(/^[:\-–|,]+\s*/, ''));
      if (/^(is|provides|offers|delivers|helps|features|combines|contains)\b/i.test(rest)) {
        s = rest.replace(/^is\s+(a|an)?\s*/i, '');
      }
    }
    if (cleanBrand) {
      const escBrand = cleanBrand.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const leadBrandRe = new RegExp(`^${escBrand}[’']s\\s+`, 'i');
      if (leadBrandRe.test(s)) {
        const afterBrand = s.replace(leadBrandRe, '').trim();
        // Keep only if rest reads as a complete description rather than truncated name
        if (/^(is|helps|provides|protects|hydrates|cleanses|contains)/i.test(afterBrand)) {
          s = afterBrand;
        } else {
          return;
        }
      }
    }

    // 1. Direct complete sentence
    const complete = ensureCompleteSentence(s);
    if (isValidCompleteSentence(complete, cleanName)) {
      candidates.push(complete);
    }

    // 2. Concise standalone lead clause when sentence begins with Formulated with / Enriched with / Infused with / Powered by
    const leadFormulaMatch = s.match(/^((?:Formulated|Enriched|Infused|Powered)\s+(?:with|by|for)\s+[^,;:.!?]{3,42})(?:,|;|\s+—|\s+-|\s+to\s+|\s+that\s+|\s+which\s+|\s+making\s+)/i);
    if (leadFormulaMatch) {
      const formulaSentence = ensureCompleteSentence(leadFormulaMatch[1]);
      if (isValidCompleteSentence(formulaSentence, cleanName)) {
        candidates.push(formulaSentence);
      }
    }

    // 3. Complete short predicate after main name ("... is a gentle cleanser that...") -> e.g. "Gentle everyday cleanser for clear skin."
    const isClauseMatch = s.match(/\bis\s+(?:a|an)\s+([^.!?]{14,55}?)(?:,|\s+while\s+|\s+which\s+|[.!?]|$)/i);
    if (isClauseMatch) {
      const shortBenefit = ensureCompleteSentence(isClauseMatch[1]);
      if (isValidCompleteSentence(shortBenefit, cleanName)) {
        candidates.push(shortBenefit);
      }
    }
  };

  for (const line of rawLines) {
    const sentences = line.split(/(?<=[.!?])\s+/);
    for (const sent of sentences) {
      pushCandidate(sent);
    }
  }

  // Deduplicate and score
  const seen = new Set();
  const scored = [];
  for (const sent of candidates) {
    const key = sent.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);

    let score = 0;
    if (/^(Formulated|Enriched|Infused|Powered)\s+(with|by|for)\b/i.test(sent)) score += 60;
    if (/^(Contains|Provides|Protects|Reduces|Hydrates|Brightens|Clears|Removes|Gently|Deeply|Suitable|Ideal|Supports|Prevents|Dual-sided|Powerful|Foldable|SPF\s*\d+|100%)\b/i.test(sent)) score += 45;
    if (/\b(Niacinamide|Salicylic|Hyaluronic|Ceramide|Vitamin\s*C|Glutathione|Papaya|Retinol|Centella|Snail|Collagen|UV|UVA|UVB|SPF\s*\d+|Ionic|Waterproof|Hydrat|Brighten|Anti-Acne|Sensitive)\b/i.test(sent)) score += 25;
    if (sent.length >= 24 && sent.length <= 58) score += 10;

    scored.push({ sentence: sent, score });
  }

  scored.sort((a, b) => b.score - a.score || b.sentence.length - a.sentence.length);
  return scored.map(x => x.sentence);
};

const shortenNameCleanly = (name = '', maxLen = 64) => {
  const clean = cleanWhitespace(name);
  if (clean.length <= maxLen) return clean;
  // Prefer segment before first pipe/dash/comma if within budget
  const firstPart = cleanWhitespace(clean.split(/\s*[|–]\s*/)[0] || '');
  if (firstPart && firstPart.length <= maxLen && firstPart.length >= 16) {
    return firstPart;
  }
  return trimToWordBoundary(clean, maxLen);
};

/**
 * 2. Unified Product Meta Description Builder (`buildProductMetaDescription`, 135-160 Characters)
 * Renders complete, grammatical descriptions across all product categories with zero mid-phrase truncation:
 * `Buy authentic ${alternateName} in Sri Lanka for Rs. ${formattedPrice}. [Complete benefit/ingredient sentence.] Islandwide Cash on Delivery at HaveItAll.lk.`
 */
export const buildProductMetaDescription = (product = {}) => {
  if (!product) {
    return 'Buy 100% authentic skincare, cosmetics & supplements in Sri Lanka. Islandwide Cash on Delivery at HaveItAll.lk.';
  }

  const customSeoDesc = cleanWhitespace(product.seoDescription);
  if (customSeoDesc && !isInvalidOrLegacySeoDescription(customSeoDesc)) {
    return customSeoDesc;
  }

  const cleanName = cleanWhitespace(product.name || product.title || 'Skincare Product');
  const fullAltName = getDescriptionKeywordName(cleanName) || cleanName;
  const formattedPrice = Number(product.price || 0).toLocaleString('en-LK');
  const closing = 'Islandwide Cash on Delivery at HaveItAll.lk.';

  // Ensure opening + closing never exceed 160 chars even on very long Amazon product names
  const maxNameLen = Math.max(24, 160 - (`Buy authentic  in Sri Lanka for Rs. ${formattedPrice}. ${closing}`.length));
  const altName = fullAltName.length <= maxNameLen
    ? fullAltName
    : (getDescriptionKeywordName(shortenNameCleanly(cleanName, maxNameLen)) || shortenNameCleanly(fullAltName, maxNameLen));

  const opening = `Buy authentic ${altName} in Sri Lanka for Rs. ${formattedPrice}.`;
  const sentences = extractCandidateSentences(product);

  // 1. Pick highest-ranked COMPLETE sentence that fits cleanly inside 135..160 chars
  for (const sent of sentences) {
    const candidate = `${opening} ${sent} ${closing}`;
    if (candidate.length >= 135 && candidate.length <= 160) {
      return candidate;
    }
  }

  // 2. If candidate + opening + closing was under 135 chars, keep only if still grammatically complete or fall through cleanly
  const omitMiddle = `${opening} ${closing}`;
  if (omitMiddle.length >= 135 && omitMiddle.length <= 160) {
    return omitMiddle;
  }

  // 3. Omit long truncated description snippet and pad cleanly to 135..160 chars with complete factual sentence
  if (omitMiddle.length < 135) {
    const cleanBridges = [
      'Genuine product with fast 2–4 day delivery.',
      'Fast 2–4 day islandwide delivery.',
      '100% original quality guaranteed.',
      'Fast 2–4 day delivery.',
      '100% original quality.',
      'Fast delivery.'
    ];
    for (const bridge of cleanBridges) {
      const candidate = `${opening} ${bridge} ${closing}`;
      if (candidate.length >= 135 && candidate.length <= 160) {
        return candidate;
      }
    }
  }

  return omitMiddle.slice(0, 160);
};

// Backwards-compatible export alias
export const buildProductSeoDescription = buildProductMetaDescription;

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
