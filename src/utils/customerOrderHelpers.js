/**
 * Customer Profile Order History helpers:
 * splits active vs delivered orders, computes reliable totals & transit metrics,
 * builds delivery timeline logs, and resolves catalog items for Reorder / Buy Again.
 */

export const isOrderDelivered = (order) =>
  String(order?.status || '').trim().toLowerCase() === 'delivered';

export const parseValidDate = (input) => {
  if (!input) return null;
  if (typeof input === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(input.trim())) {
    const d = new Date(`${input.trim()}T10:00:00`);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const d = new Date(input);
  return Number.isNaN(d.getTime()) ? null : d;
};

export const getOrderCreatedDate = (order) =>
  parseValidDate(order?.createdAt) || parseValidDate(order?.date);

export const getOrderDeliveredDate = (order) =>
  parseValidDate(order?.deliveredAt) ||
  parseValidDate(order?.fardarLastUpdate) ||
  parseValidDate(order?.updatedAt) ||
  parseValidDate(order?.createdAt) ||
  parseValidDate(order?.date);

export const formatShortDate = (dateInput, fallback = 'Recent') => {
  const d = dateInput instanceof Date ? dateInput : parseValidDate(dateInput);
  if (!d) return fallback;
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric'
  });
};

export const formatDateTime = (dateInput, fallback = 'Recorded') => {
  const d = dateInput instanceof Date ? dateInput : parseValidDate(dateInput);
  if (!d) return fallback;
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  });
};

export const getEstimatedDeliveryRange = (order) => {
  const created = getOrderCreatedDate(order) || new Date();
  const minDate = new Date(created);
  minDate.setDate(minDate.getDate() + 1);
  const maxDate = new Date(created);
  maxDate.setDate(maxDate.getDate() + 4);
  const fmt = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  return `${fmt(minDate)} – ${fmt(maxDate)}`;
};

export const getTransitDurationLabel = (order) => {
  const start = getOrderCreatedDate(order);
  const end = getOrderDeliveredDate(order);
  if (!start || !end) return 'Delivered';
  const startDay = new Date(start.getFullYear(), start.getMonth(), start.getDate());
  const endDay = new Date(end.getFullYear(), end.getMonth(), end.getDate());
  const diffDays = Math.max(0, Math.round((endDay - startDay) / (1000 * 60 * 60 * 24)));
  if (diffDays === 0) return 'Same day';
  if (diffDays === 1) return '1 day';
  return `${diffDays} days`;
};

/**
 * Compute accurate LKR order total; falls back to item subtotals + shipping - discount
 * if `order.total` is missing or 0 while items exist.
 */
export const computeOrderTotal = (order) => {
  if (!order) return 0;
  const items = Array.isArray(order.products) ? order.products : [];
  const itemsSum = items.reduce(
    (sum, item) => sum + (Number(item?.price) || 0) * Math.max(1, Number(item?.qty || item?.quantity) || 1),
    0
  );
  const shipping = Number(order.shipping) || 0;
  const discount = Number(order.discount) || 0;
  const computed = Math.max(0, itemsSum + shipping - discount);
  const storedTotal = Number(order.total);
  if (Number.isFinite(storedTotal) && storedTotal > 0) {
    return storedTotal;
  }
  return computed;
};

/**
 * Extract clean base product title & optional variant tags from order item.
 */
export const parseOrderItemDisplay = (item) => {
  const rawName = String(item?.name || 'Product').trim();
  const match = rawName.match(/^(.*?)\s*\(([^()]+)\)\s*$/);
  const baseTitle = match ? match[1].trim() : rawName;
  const rawVariant = match ? match[2].trim() : '';

  const explicitParts = [
    item?.size && item.size !== 'Standard' ? item.size : '',
    item?.color && item.color !== 'Default' && item.color !== 'Standard' ? item.color : ''
  ].filter(Boolean);

  const variantParts = explicitParts.length > 0
    ? explicitParts
    : rawVariant
        .split(',')
        .map((s) => s.trim())
        .filter((v) => v && v !== 'Standard' && v !== 'Default');

  return {
    baseTitle,
    variantText: variantParts.join(' • '),
    qty: Math.max(1, Number(item?.qty || item?.quantity) || 1),
    unitPrice: Number(item?.price) || 0
  };
};

/**
 * Resolve product object + variant metadata for adding to cart on Reorder / Buy Again.
 */
export const resolveOrderItemForCart = (item, catalogProducts = []) => {
  const { baseTitle, qty } = parseOrderItemDisplay(item);
  const safeCatalog = Array.isArray(catalogProducts) ? catalogProducts : [];

  const matchedProduct = safeCatalog.find((p) => {
    if (!p) return false;
    if (item?.id && (String(p.id) === String(item.id) || String(p._id) === String(item.id))) {
      return true;
    }
    return String(p.name || '').trim().toLowerCase() === baseTitle.toLowerCase();
  });

  const productSnapshot = matchedProduct || {
    id: item?.id || `reorder-${baseTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
    name: baseTitle,
    price: Number(item?.price) || 0,
    image: item?.image || '',
    category: 'Skincare',
    inStock: true
  };

  let chosenSize = item?.size || '';
  let chosenColor = item?.color || '';
  const parenMatch = String(item?.name || '').match(/\(([^,()]+),\s*([^()]+)\)\s*$/);
  if (parenMatch) {
    if (!chosenSize) chosenSize = parenMatch[1].trim();
    if (!chosenColor) chosenColor = parenMatch[2].trim();
  }

  return {
    product: productSnapshot,
    size: chosenSize || 'Standard',
    color: chosenColor || 'Default',
    quantity: qty
  };
};

/**
 * Build chronological courier & order event timeline for the Delivery Log modal.
 */
export const buildOrderDeliveryLog = (order) => {
  if (!order) return [];
  const entries = [];
  const created = getOrderCreatedDate(order);
  const delivered = getOrderDeliveredDate(order);
  const courier = order.courierPartner || 'Fardar Express Domestic (FED)';
  const waybill = order.waybillNumber || order.trackingNumber || '';

  entries.push({
    title: 'Order Placed',
    timestamp: created ? formatDateTime(created) : order.date || 'Recorded',
    detail: `Order #${order.id} placed via ${order.paymentMethod || 'Cash on Delivery'}.`
  });

  if (Array.isArray(order.statusHistory) && order.statusHistory.length > 0) {
    order.statusHistory.forEach((h) => {
      if (!h?.status) return;
      entries.push({
        title: h.status,
        timestamp: h.timestamp ? formatDateTime(h.timestamp) : 'Recorded',
        detail: h.note || `Order status updated to ${h.status}.`
      });
    });
  } else {
    if (waybill) {
      entries.push({
        title: 'Waybill Assigned & Courier Handover',
        timestamp: created ? formatDateTime(created) : 'Recorded',
        detail: `Assigned tracking waybill #${waybill} with ${courier}.`
      });
    }
    if (order.fardarDeliveryStatus) {
      entries.push({
        title: `Courier Update: ${order.fardarDeliveryStatus}`,
        timestamp: order.fardarLastUpdate ? formatDateTime(order.fardarLastUpdate) : 'Updated by Courier',
        detail: `${courier} reported status "${order.fardarDeliveryStatus}".`
      });
    }
    if (isOrderDelivered(order)) {
      entries.push({
        title: 'Delivered',
        timestamp: delivered ? formatDateTime(delivered) : 'Completed',
        detail: `Delivered to ${order.customer || 'Customer'} at ${order.address || 'destination'}.`
      });
    }
  }

  return entries;
};
