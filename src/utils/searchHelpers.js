/**
 * Shared case-insensitive, typo-tolerant search helpers for HaveItAll.lk
 * Used by both React frontend (LiveSearchBar) and Node.js backend (/api/products).
 */

export const normalizeText = (str = '') => {
  return String(str || '')
    .toLowerCase()
    .trim()
    .replace(/['’]/g, '') // Re'equil -> reequil
    .replace(/[-_/+.,:;!?()[\]{}"\\|@#$%^&*~`=<>]+/g, ' ') // 2-in-1 -> 2 in 1, SPF 50+ -> spf 50
    .replace(/\bsun\s+screen\b/g, 'sunscreen')
    .replace(/\bface\s+wash\b/g, 'facewash')
    .replace(/\s+/g, ' ')
    .trim();
};

const levenshtein = (a, b) => {
  if (a === b) return 0;
  const alen = a.length;
  const blen = b.length;
  if (alen === 0) return blen;
  if (blen === 0) return alen;
  if (Math.abs(alen - blen) > 1) return 2; // Early exit since we only care about <= 1

  const dp = Array.from({ length: alen + 1 }, () => new Array(blen + 1).fill(0));
  for (let i = 0; i <= alen; i++) dp[i][0] = i;
  for (let j = 0; j <= blen; j++) dp[0][j] = j;

  for (let i = 1; i <= alen; i++) {
    for (let j = 1; j <= blen; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[alen][blen];
};

export const isTokenMatch = (queryToken, targetWord) => {
  if (!queryToken || !targetWord) return false;
  if (targetWord.includes(queryToken)) return true;
  if (queryToken.length >= 5 && levenshtein(queryToken, targetWord) <= 1) {
    return true;
  }
  return false;
};

export const searchCatalog = (query, products = [], brands = []) => {
  const normalizedQuery = normalizeText(query);
  if (!normalizedQuery) {
    return { matchedBrands: [], matchedProducts: [] };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  if (tokens.length === 0) {
    return { matchedBrands: [], matchedProducts: [] };
  }

  // 1. Match brands using isTokenMatch on normalizeText(brand.name)
  const matchedBrands = brands.filter((b) => {
    const brandWords = normalizeText(b?.name || '').split(' ').filter(Boolean);
    return tokens.some((qt) => brandWords.some((bw) => isTokenMatch(qt, bw)));
  });

  const matchedBrandNames = new Set(matchedBrands.map((b) => normalizeText(b.name)));

  // 2. Restrict candidate products to matched brands if any brand matched
  const candidates =
    matchedBrandNames.size > 0
      ? products.filter((p) => matchedBrandNames.has(normalizeText(p?.brand || '')))
      : products;

  // 3. Score eligible products using ONLY normalizeText(product.name)
  const scored = [];
  for (const product of candidates) {
    const titleWords = normalizeText(product?.name || '').split(' ').filter(Boolean);
    if (titleWords.length === 0) continue;

    let matchedTokenCount = 0;
    for (const qt of tokens) {
      if (titleWords.some((tw) => isTokenMatch(qt, tw))) {
        matchedTokenCount++;
      }
    }

    if (matchedTokenCount === 0) continue;

    const score =
      matchedTokenCount * 10 + (matchedTokenCount === tokens.length ? 25 : 0);
    scored.push({ product, score });
  }

  scored.sort((a, b) => b.score - a.score);

  return {
    matchedBrands,
    matchedProducts: scored.map((item) => item.product)
  };
};
