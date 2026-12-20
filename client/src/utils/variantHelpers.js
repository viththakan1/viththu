const GENERIC_SIZES = new Set(['', 'standard', 'free size', 'one size', 'default', 'regular', 'n/a', 'none']);
const GENERIC_COLORS = new Set(['', 'standard', 'default', 'assorted', 'none', 'n/a']);

export const isGenericSize = (val = '') => GENERIC_SIZES.has(String(val || '').trim().toLowerCase());
export const isGenericColor = (val = '') => GENERIC_COLORS.has(String(val || '').trim().toLowerCase());

/**
 * Returns meaningful (non-placeholder) size variants for a product
 */
export const getSizeOptions = (product) => {
  if (!product) return [];
  const basePrice = Number(product.price || 0);
  const baseOldPrice = product.oldPrice ? Number(product.oldPrice) : undefined;

  const variantMap = new Map();
  if (Array.isArray(product.sizeVariants)) {
    product.sizeVariants.forEach((v) => {
      const label = String(v?.label || v?.name || v?.size || '').trim();
      if (!label || isGenericSize(label)) return;
      variantMap.set(label.toLowerCase(), {
        label,
        price: v.price !== undefined && v.price !== '' && Number(v.price) > 0 ? Number(v.price) : basePrice,
        oldPrice: v.oldPrice !== undefined && v.oldPrice !== '' && Number(v.oldPrice) > 0 ? Number(v.oldPrice) : baseOldPrice,
        badge: v.badge ? String(v.badge).trim() : '',
        packLabel: v.packLabel ? String(v.packLabel).trim() : ''
      });
    });
  }

  const rawSizes = Array.isArray(product.sizes)
    ? product.sizes
    : (typeof product.sizes === 'string' ? product.sizes.split(/[|,]/).map(s => s.trim()) : []);

  const options = [];
  const seen = new Set();

  rawSizes.forEach((raw) => {
    const label = String(raw || '').trim();
    if (!label || isGenericSize(label)) return;
    const key = label.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    if (variantMap.has(key)) {
      options.push(variantMap.get(key));
    } else {
      options.push({
        label,
        price: basePrice,
        oldPrice: baseOldPrice,
        badge: '',
        packLabel: ''
      });
    }
  });

  // Also include any sizeVariants not listed in product.sizes
  variantMap.forEach((val, key) => {
    if (!seen.has(key)) {
      seen.add(key);
      options.push(val);
    }
  });

  return options;
};

/**
 * Deterministic color swatch hex resolver for makeup shades & standard color names
 */
const SHADE_PALETTE = [
  ['aerial awe', '#9b5d62'],
  ['rose dust', '#b56555'],
  ['berry mauve', '#824956'],
  ['petal pink', '#d08389'],
  ['spiced red', '#8b363e'],
  ['ruby woo', '#b81d24'],
  ['velvet teddy', '#9e6b5c'],
  ['pillow talk', '#c4837d'],
  ['terracotta', '#b85d43'],
  ['burgundy', '#6b1d2f'],
  ['crimson', '#a61c28'],
  ['magenta', '#c2276a'],
  ['fuchsia', '#d4337a'],
  ['mauve', '#96616c'],
  ['berry', '#7d2f45'],
  ['plum', '#673147'],
  ['wine', '#6e2234'],
  ['maroon', '#7a1c24'],
  ['coral', '#e06d53'],
  ['peach', '#e69d7c'],
  ['caramel', '#b37444'],
  ['cocoa', '#69402e'],
  ['mocha', '#7a523e'],
  ['chocolate', '#5c3624'],
  ['espresso', '#462b1f'],
  ['bronze', '#9c6234'],
  ['amber', '#c87d28'],
  ['honey', '#c99342'],
  ['nude', '#c7977d'],
  ['beige', '#d4b89c'],
  ['sand', '#cbb193'],
  ['ivory', '#e8dec8'],
  ['rose', '#c46b72'],
  ['pink', '#d87a8c'],
  ['red', '#b82832'],
  ['orange', '#e06828'],
  ['yellow', '#eab308'],
  ['gold', '#d4af37'],
  ['silver', '#b8c0c8'],
  ['purple', '#7e3f8f'],
  ['lavender', '#a78bfa'],
  ['blue', '#2563eb'],
  ['navy', '#1e3a8a'],
  ['teal', '#0d9488'],
  ['green', '#16a34a'],
  ['olive', '#65783a'],
  ['brown', '#784830'],
  ['tan', '#b88b63'],
  ['taupe', '#8d7466'],
  ['black', '#1e293b'],
  ['charcoal', '#334155'],
  ['grey', '#64748b'],
  ['gray', '#64748b'],
  ['white', '#f1f5f9'],
  ['clear', '#e2e8f0'],
  ['transparent', '#e2e8f0']
];

export const resolveShadeHex = (colorName = '', explicitHex = '') => {
  if (explicitHex && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(explicitHex.trim())) {
    return explicitHex.trim();
  }
  const inlineHex = String(colorName).match(/#([0-9a-f]{3}|[0-9a-f]{6})/i);
  if (inlineHex) {
    return `#${inlineHex[1]}`;
  }

  const lower = String(colorName || '').toLowerCase();
  for (const [keyword, hex] of SHADE_PALETTE) {
    if (lower.includes(keyword)) {
      return hex;
    }
  }

  // Deterministic pleasant cosmetic shade fallback from name hash
  let hash = 0;
  for (let i = 0; i < lower.length; i++) {
    hash = lower.charCodeAt(i) + ((hash << 5) - hash);
  }
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 42%, 52%)`;
};

/**
 * Returns meaningful (non-placeholder) colour shade variants for a product
 */
export const getColorOptions = (product) => {
  if (!product) return [];
  const basePrice = Number(product.price || 0);
  const baseOldPrice = product.oldPrice ? Number(product.oldPrice) : undefined;
  const defaultFinish = product.formulation || product.fabric || '';

  const variantMap = new Map();
  if (Array.isArray(product.colorVariants)) {
    product.colorVariants.forEach((v) => {
      const name = String(v?.name || v?.label || v?.color || '').trim();
      if (!name || isGenericColor(name)) return;
      variantMap.set(name.toLowerCase(), {
        name,
        hex: resolveShadeHex(name, v.hex),
        finish: v.finish ? String(v.finish).trim() : defaultFinish,
        price: v.price !== undefined && v.price !== '' && Number(v.price) > 0 ? Number(v.price) : basePrice,
        oldPrice: v.oldPrice !== undefined && v.oldPrice !== '' && Number(v.oldPrice) > 0 ? Number(v.oldPrice) : baseOldPrice,
        badge: v.badge ? String(v.badge).trim() : '',
        image: v.image ? String(v.image).trim() : ''
      });
    });
  }

  const rawColors = Array.isArray(product.colors)
    ? product.colors
    : (typeof product.colors === 'string' ? product.colors.split(/[|,]/).map(s => s.trim()) : []);

  const options = [];
  const seen = new Set();

  rawColors.forEach((raw) => {
    const cleanName = String(raw || '').trim();
    if (!cleanName || isGenericColor(cleanName)) return;
    // Allow optional inline metadata syntax e.g. "11-Aerial Awe|#9b5d62|Matte"
    const [namePart, hexPart, finishPart] = cleanName.split('::').map(s => s.trim());
    const key = namePart.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);

    if (variantMap.has(key)) {
      options.push(variantMap.get(key));
    } else {
      options.push({
        name: namePart,
        hex: resolveShadeHex(namePart, hexPart),
        finish: finishPart || defaultFinish,
        price: basePrice,
        oldPrice: baseOldPrice,
        badge: '',
        image: ''
      });
    }
  });

  variantMap.forEach((val, key) => {
    if (!seen.has(key)) {
      seen.add(key);
      options.push(val);
    }
  });

  return options;
};

/**
 * Determines which selector sections to show:
 * - Colour-shade products don't need Size
 * - Size products don't need Colour
 * - Respects explicit product.variantMode ('none' | 'size' | 'color' | 'both') when set
 */
export const getVisibleVariantSections = (product) => {
  const sizeOptions = getSizeOptions(product);
  const colorOptions = getColorOptions(product);
  const mode = product?.variantMode;

  if (mode === 'none') {
    return { showSizes: false, showColors: false, sizeOptions: [], colorOptions: [] };
  }
  if (mode === 'color') {
    return { showSizes: false, showColors: colorOptions.length > 0, sizeOptions: [], colorOptions };
  }
  if (mode === 'size') {
    return { showSizes: sizeOptions.length > 0, showColors: false, sizeOptions, colorOptions: [] };
  }
  if (mode === 'both') {
    return {
      showSizes: sizeOptions.length > 0,
      showColors: colorOptions.length > 0,
      sizeOptions,
      colorOptions
    };
  }

  // Automatic rule: show only real (non-generic) variant groups
  return {
    showSizes: sizeOptions.length > 0,
    showColors: colorOptions.length > 0,
    sizeOptions,
    colorOptions
  };
};

/**
 * Computes unit price line e.g. "LKR 20.15 / ml" from a size label like "20 ml" or "50g"
 */
export const computeUnitPriceLabel = (sizeLabel = '', price = 0) => {
  const numPrice = Number(price);
  if (!numPrice || numPrice <= 0) return null;

  const match = String(sizeLabel).trim().match(/^(\d+(?:\.\d+)?)\s*(ml|l|g|kg|pcs?|pc|tabs?|tablets?|caps?|capsules?|sachets?|sheets?|strips?)\b/i);
  if (!match) return null;

  const qty = parseFloat(match[1]);
  if (!qty || qty <= 0) return null;

  let unit = match[2].toLowerCase();
  if (unit === 'pcs' || unit === 'pieces' || unit === 'piece') unit = 'pc';
  if (unit === 'tabs' || unit === 'tablets' || unit === 'tablet') unit = 'tab';
  if (unit === 'caps' || unit === 'capsules' || unit === 'capsule') unit = 'cap';
  if (unit === 'sachets') unit = 'sachet';
  if (unit === 'sheets') unit = 'sheet';
  if (unit === 'strips') unit = 'strip';

  const perUnit = numPrice / qty;
  return `LKR ${perUnit.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} / ${unit}`;
};

/**
 * Resolves effective price & oldPrice for selected Size / Colour variants
 */
export const getEffectiveVariantPricing = (product, selectedSize, selectedColor) => {
  if (!product) return { price: 0, oldPrice: undefined, discountPercent: null };

  const { sizeOptions, colorOptions, showSizes, showColors } = getVisibleVariantSections(product);
  let price = Number(product.price || 0);
  let oldPrice = product.oldPrice ? Number(product.oldPrice) : undefined;

  if (showSizes && selectedSize) {
    const matchedSize = sizeOptions.find(s => s.label === selectedSize);
    if (matchedSize && matchedSize.price > 0) {
      price = matchedSize.price;
      oldPrice = matchedSize.oldPrice;
    }
  }

  if (showColors && selectedColor) {
    const matchedColor = colorOptions.find(c => c.name === selectedColor);
    if (matchedColor && matchedColor.price > 0 && (!showSizes || matchedColor.price !== Number(product.price || 0))) {
      price = matchedColor.price;
      oldPrice = matchedColor.oldPrice;
    }
  }

  const discountPercent = oldPrice && oldPrice > price
    ? Math.round(((oldPrice - price) / oldPrice) * 100)
    : null;

  return { price, oldPrice, discountPercent };
};
