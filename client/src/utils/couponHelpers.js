/**
 * Shared Coupon evaluation helpers used by Storefront (Cart & Checkout) and Backend Coupon/Order APIs.
 * Supports store-wide, product-wise, brand-wise, and category-wise coupons.
 */

export const normalizeCouponCode = (code = '') =>
  String(code || '').trim().toUpperCase().replace(/\s+/g, '');

export const getTodayDateIso = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const extractCartItemInfo = (rawItem) => {
  if (!rawItem) return null;
  const prod = rawItem.product && typeof rawItem.product === 'object' ? rawItem.product : rawItem;
  const ids = [rawItem.productId, rawItem.id, prod.id, prod._id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  const brand = String(prod.brand || rawItem.brand || '').trim().toLowerCase();
  const primaryCat = String(prod.category || rawItem.category || '').trim().toLowerCase();
  const subCats = Array.isArray(prod.subCategories || rawItem.subCategories)
    ? (prod.subCategories || rawItem.subCategories).map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
    : [];
  const categories = [...new Set([primaryCat, ...subCats].filter(Boolean))];

  const qty = Math.max(1, Number(rawItem.quantity ?? rawItem.qty) || 1);
  const price = Math.max(0, Number(prod.price ?? rawItem.price) || 0);
  const name = String(prod.name || rawItem.name || 'Product').trim();

  return { ids, brand, categories, qty, price, name };
};

export const doesCartItemMatchCoupon = (rawItem, coupon) => {
  if (!coupon) return false;
  const info = extractCartItemInfo(rawItem);
  if (!info) return false;

  const scope = String(coupon.scope || 'all').toLowerCase();
  if (scope === 'all') return true;

  if (scope === 'product') {
    const targets = Array.isArray(coupon.targetProductIds)
      ? coupon.targetProductIds.map((id) => String(id || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (targets.length === 0) return false;
    return info.ids.some((id) => targets.includes(id));
  }

  if (scope === 'brand') {
    const targets = Array.isArray(coupon.targetBrands)
      ? coupon.targetBrands.map((b) => String(b || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (targets.length === 0 || !info.brand) return false;
    return targets.includes(info.brand);
  }

  if (scope === 'category') {
    const targets = Array.isArray(coupon.targetCategories)
      ? coupon.targetCategories.map((c) => String(c || '').trim().toLowerCase()).filter(Boolean)
      : [];
    if (targets.length === 0 || info.categories.length === 0) return false;
    return info.categories.some((cat) => targets.includes(cat));
  }

  return false;
};

/**
 * Evaluate a coupon object against cart items and return applicability and exact LKR discount.
 */
export const evaluateCouponForCart = (coupon, cartItems = [], { nowDate = getTodayDateIso() } = {}) => {
  if (!coupon) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, reason: 'Coupon not found.' };
  }
  if (coupon.isActive === false) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, reason: 'This coupon code is currently inactive.' };
  }
  if (coupon.expiresAt && String(coupon.expiresAt).slice(0, 10) < nowDate) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, reason: `This coupon expired on ${coupon.expiresAt}.` };
  }
  const usageLimit = Number(coupon.usageLimit) || 0;
  const usedCount = Number(coupon.usedCount) || 0;
  if (usageLimit > 0 && usedCount >= usageLimit) {
    return { valid: false, discountAmount: 0, eligibleSubtotal: 0, reason: 'This coupon has reached its maximum usage limit.' };
  }

  const safeItems = Array.isArray(cartItems) ? cartItems : [];
  let eligibleSubtotal = 0;
  let matchedCount = 0;
  const matchedProductNames = [];

  for (const rawItem of safeItems) {
    const info = extractCartItemInfo(rawItem);
    if (!info) continue;
    if (doesCartItemMatchCoupon(rawItem, coupon)) {
      eligibleSubtotal += info.price * info.qty;
      matchedCount += 1;
      matchedProductNames.push(info.name);
    }
  }

  const scope = String(coupon.scope || 'all').toLowerCase();
  if (matchedCount === 0) {
    const scopeLabel =
      scope === 'product'
        ? 'the selected product(s)'
        : scope === 'brand'
          ? `brand (${(coupon.targetBrands || []).join(', ')})`
          : scope === 'category'
            ? `category (${(coupon.targetCategories || []).join(', ')})`
            : 'items in your bag';
    return {
      valid: false,
      discountAmount: 0,
      eligibleSubtotal: 0,
      reason: `Code ${coupon.code} is only valid for ${scopeLabel}, which is not in your bag.`
    };
  }

  const minAmount = Number(coupon.minOrderAmount) || 0;
  if (minAmount > 0 && eligibleSubtotal < minAmount) {
    return {
      valid: false,
      discountAmount: 0,
      eligibleSubtotal,
      reason: `Minimum eligible spend of LKR ${minAmount.toLocaleString()} is required for this coupon.`
    };
  }

  const discountType = coupon.discountType === 'fixed' ? 'fixed' : 'percentage';
  const discountValue = Math.max(0, Number(coupon.discountValue) || 0);
  let discountAmount = 0;

  if (discountType === 'fixed') {
    discountAmount = Math.min(eligibleSubtotal, Math.round(discountValue));
  } else {
    discountAmount = Math.round((eligibleSubtotal * discountValue) / 100);
    const maxCap = Number(coupon.maxDiscountAmount) || 0;
    if (maxCap > 0) {
      discountAmount = Math.min(discountAmount, maxCap);
    }
    discountAmount = Math.min(discountAmount, eligibleSubtotal);
  }

  return {
    valid: true,
    coupon,
    discountAmount,
    eligibleSubtotal,
    matchedCount,
    matchedProductNames
  };
};
