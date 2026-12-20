/**
 * Helpers for aggregating product customer views and product-wise / date-wise customer order history.
 */

/**
 * Resolve a consistent YYYY-MM-DD date key for any order record (createdAt timestamp or date string).
 */
export const getOrderDateKey = (order) => {
  if (!order) return '';
  if (typeof order.date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(order.date.trim())) {
    return order.date.trim().slice(0, 10);
  }
  const raw = order.createdAt || order.date;
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return '';
  const year = parsed.getFullYear();
  const month = String(parsed.getMonth() + 1).padStart(2, '0');
  const day = String(parsed.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

/**
 * Determine whether an order line item matches a specific catalog product.
 * Supports ID matches (`id` / `_id`) and safe fallback matching on legacy product name prefixes.
 */
export const doesOrderItemMatchProduct = (item, product) => {
  if (!item || !product) return false;
  const prodIds = [product.id, product._id]
    .filter(Boolean)
    .map((v) => String(v).trim().toLowerCase());

  if (item.id && prodIds.includes(String(item.id).trim().toLowerCase())) {
    return true;
  }

  const itemName = String(item.name || '').trim().toLowerCase();
  const prodName = String(product.name || '').trim().toLowerCase();
  if (!itemName || !prodName) return false;

  return itemName === prodName || itemName.startsWith(`${prodName} (`);
};

/**
 * Extract variant detail if embedded inside order line name (e.g. "Serum (30 ml, Standard)").
 */
export const extractItemVariantLabel = (item, productName = '') => {
  if (item?.size || item?.color) {
    return [item.size, item.color].filter(Boolean).join(' • ');
  }
  const fullName = String(item?.name || '').trim();
  const cleanProdName = String(productName || '').trim();
  if (cleanProdName && fullName.toLowerCase().startsWith(`${cleanProdName.toLowerCase()} (`) && fullName.endsWith(')')) {
    return fullName.slice(cleanProdName.length + 2, -1).trim();
  }
  return '';
};

const getCustomerIdentityKey = (order) => {
  const phone = String(order?.phone || '').replace(/\D/g, '');
  const email = String(order?.email || order?.customerEmail || '').trim().toLowerCase();
  const name = String(order?.customer || '').trim().toLowerCase();
  return phone || email || name || String(order?.id || '');
};

/**
 * Build analytics summary rows for every product:
 * customer views, total units ordered, total orders, unique customers, revenue, and last order date.
 */
export const buildProductAnalyticsRows = (products = [], orders = []) => {
  const safeProducts = Array.isArray(products) ? products.filter(Boolean) : [];
  const safeOrders = Array.isArray(orders) ? orders.filter(Boolean) : [];

  return safeProducts.map((product) => {
    let orderCount = 0;
    let unitsOrdered = 0;
    let revenue = 0;
    let lastOrderedDate = '';
    const uniqueCustomers = new Set();

    for (const order of safeOrders) {
      const items = Array.isArray(order.products) ? order.products : [];
      const matchingItems = items.filter((item) => doesOrderItemMatchProduct(item, product));
      if (matchingItems.length === 0) continue;

      orderCount += 1;
      uniqueCustomers.add(getCustomerIdentityKey(order));

      const orderDate = getOrderDateKey(order);
      if (orderDate && (!lastOrderedDate || orderDate > lastOrderedDate)) {
        lastOrderedDate = orderDate;
      }

      const isCancelled = String(order.status || '').toLowerCase().includes('cancel');
      for (const item of matchingItems) {
        const qty = Math.max(1, Number(item.qty || item.quantity) || 1);
        const unitPrice = Number(item.price) || Number(product.price) || 0;
        if (!isCancelled) {
          unitsOrdered += qty;
          revenue += qty * unitPrice;
        }
      }
    }

    return {
      product,
      id: product.id || product._id,
      views: Number(product.views) || 0,
      lastViewedAt: product.lastViewedAt || null,
      orderCount,
      uniqueCustomerCount: uniqueCustomers.size,
      unitsOrdered,
      revenue,
      lastOrderedDate
    };
  });
};

/**
 * Return chronological (newest-first) customer order line entries for a selected product (or all products),
 * filtered by date range, status, and customer search query.
 */
export const buildProductOrderHistory = (
  orders = [],
  selectedProduct = null,
  { fromDate = '', toDate = '', statusFilter = 'All', customerQuery = '' } = {}
) => {
  const safeOrders = Array.isArray(orders) ? orders.filter(Boolean) : [];
  const query = String(customerQuery || '').trim().toLowerCase();
  const normalizedStatus = String(statusFilter || 'All').trim().toLowerCase();
  const entries = [];

  for (const order of safeOrders) {
    const orderDate = getOrderDateKey(order);
    if (fromDate && (!orderDate || orderDate < fromDate)) continue;
    if (toDate && (!orderDate || orderDate > toDate)) continue;

    if (normalizedStatus !== 'all' && String(order.status || '').trim().toLowerCase() !== normalizedStatus) {
      continue;
    }

    if (query) {
      const haystack = [
        order.customer,
        order.phone,
        order.email,
        order.customerEmail,
        order.city,
        order.id,
        order.waybillNumber
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) continue;
    }

    const items = Array.isArray(order.products) ? order.products : [];
    const matchedItems = selectedProduct
      ? items.filter((item) => doesOrderItemMatchProduct(item, selectedProduct))
      : items;

    for (const item of matchedItems) {
      const qty = Math.max(1, Number(item.qty || item.quantity) || 1);
      const unitPrice = Number(item.price) || Number(selectedProduct?.price) || 0;
      entries.push({
        entryKey: `${order.id || order._id}-${item.id || item.name}-${entries.length}`,
        orderId: order.id || order._id || 'N/A',
        orderDate: orderDate || 'Unknown Date',
        createdAt: order.createdAt || order.date || '',
        customerName: order.customer || 'Guest Customer',
        phone: order.phone || '-',
        email: order.email || order.customerEmail || '',
        city: order.city || '',
        address: order.address || '',
        status: order.status || 'Pending',
        paymentMethod: order.paymentMethod || 'Cash on Delivery',
        itemName: item.name || selectedProduct?.name || 'Product',
        variantLabel: extractItemVariantLabel(item, selectedProduct?.name || ''),
        qty,
        unitPrice,
        lineTotal: qty * unitPrice
      });
    }
  }

  entries.sort((a, b) => {
    const timeA = new Date(a.createdAt || a.orderDate || 0).getTime() || 0;
    const timeB = new Date(b.createdAt || b.orderDate || 0).getTime() || 0;
    if (timeB !== timeA) return timeB - timeA;
    return String(b.orderDate).localeCompare(String(a.orderDate));
  });

  return entries;
};

/**
 * Group customer order history records date-wise (newest date first).
 */
export const groupOrderHistoryByDate = (entries = []) => {
  const byDate = new Map();

  for (const entry of entries) {
    const dateKey = entry.orderDate || 'Unknown Date';
    if (!byDate.has(dateKey)) {
      byDate.set(dateKey, {
        date: dateKey,
        records: [],
        totalQty: 0,
        totalRevenue: 0,
        orderIds: new Set(),
        customers: new Set()
      });
    }
    const group = byDate.get(dateKey);
    group.records.push(entry);
    group.totalQty += entry.qty;
    group.totalRevenue += entry.lineTotal;
    group.orderIds.add(entry.orderId);
    group.customers.add(
      String(entry.phone || entry.email || entry.customerName || entry.orderId).toLowerCase()
    );
  }

  return Array.from(byDate.values())
    .map((g) => ({
      date: g.date,
      records: g.records,
      totalQty: g.totalQty,
      totalRevenue: g.totalRevenue,
      orderCount: g.orderIds.size,
      customerCount: g.customers.size
    }))
    .sort((a, b) => String(b.date).localeCompare(String(a.date)));
};
