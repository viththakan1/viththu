/**
 * Helpers for opening WhatsApp chats with customers directly from Admin Orders,
 * including automatic full-order vs partial-order (restock 6-8 days) messages.
 */

export const formatWhatsAppPhone = (rawPhone = '') => {
  let digits = String(rawPhone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0094')) {
    digits = digits.slice(2);
  } else if (digits.startsWith('0') && digits.length === 10) {
    digits = `94${digits.slice(1)}`;
  } else if (!digits.startsWith('94') && digits.length === 9) {
    digits = `94${digits}`;
  }
  return digits;
};

const formatLineItem = (item, formatPrice) => {
  const qty = Math.max(1, Number(item?.qty || item?.quantity) || 1);
  const price = Number(item?.price) || 0;
  const lineTotal = price * qty;
  const priceText = typeof formatPrice === 'function'
    ? formatPrice(lineTotal)
    : `LKR ${lineTotal.toLocaleString('en-LK')}`;
  return `• ${item?.name || 'Product'} (Qty: ${qty}) - ${priceText}`;
};

export const buildCustomerOrderWhatsAppMessage = (
  order,
  selectedItemIndices = [],
  formatPrice
) => {
  if (!order) return '';

  const customerName = order.customer || 'Valued Customer';
  const items = Array.isArray(order.products) ? order.products : [];
  const selectedSet = new Set(Array.isArray(selectedItemIndices) ? selectedItemIndices : []);
  const waybill = order.waybillNumber || order.trackingNumber || '';
  const totalText = typeof formatPrice === 'function'
    ? formatPrice(order.total || 0)
    : `LKR ${Number(order.total || 0).toLocaleString('en-LK')}`;

  const sendingItems = [];
  const pendingItems = [];

  const hasSavedPendingRestock = items.some((p) => p?.fulfillmentStatus === 'Pending Restock');
  const hasSavedDispatched = items.some((p) => ['Dispatched', 'Shipped', 'Delivered'].includes(p?.fulfillmentStatus));

  items.forEach((item, idx) => {
    const isAlreadyDispatched = ['Dispatched', 'Shipped', 'Delivered'].includes(item?.fulfillmentStatus);
    const isPendingRestock = item?.fulfillmentStatus === 'Pending Restock';

    if (hasSavedPendingRestock || hasSavedDispatched) {
      if (isAlreadyDispatched) {
        sendingItems.push(item);
      } else if (isPendingRestock) {
        pendingItems.push(item);
      } else if (selectedSet.has(idx)) {
        sendingItems.push(item);
      } else {
        pendingItems.push(item);
      }
    } else if (selectedSet.size > 0) {
      if (selectedSet.has(idx)) {
        sendingItems.push(item);
      } else {
        pendingItems.push(item);
      }
    } else {
      sendingItems.push(item);
    }
  });

  const headerLines = [
    `Hello ${customerName}, thank you for shopping with HAVEITALL.lk!`,
    '',
    `Order ID: ${order.id}`,
    ...(waybill ? [`Waybill No: ${waybill}`] : [])
  ];

  // Case A: Partial Order (some items are out of stock / pending restock)
  if (pendingItems.length > 0 && sendingItems.length > 0) {
    const sendingSubtotal = sendingItems.reduce(
      (sum, it) => sum + (Number(it?.price) || 0) * Math.max(1, Number(it?.qty || it?.quantity) || 1),
      0
    );
    const sendingSubtotalText = typeof formatPrice === 'function'
      ? formatPrice(sendingSubtotal)
      : `LKR ${sendingSubtotal.toLocaleString('en-LK')}`;

    return [
      ...headerLines,
      '',
      'Confirmed Items (Dispatching Now):',
      ...sendingItems.map((it) => formatLineItem(it, formatPrice)),
      `Dispatch Items Value: ${sendingSubtotalText}`,
      '',
      'Your available items listed above have been arranged for delivery and will reach your doorstep within 1-4 days.',
      '',
      'Pending / Out-of-Stock Items (Sending After Restock):',
      ...pendingItems.map((it) => {
        const qty = Math.max(1, Number(it?.qty || it?.quantity) || 1);
        return `• ${it?.name || 'Product'} (Qty: ${qty}) - Pending Restock`;
      }),
      '',
      'Restock Notice: Some ordered item(s) are currently out of stock. The pending item(s) will be sent to you once restocked (restock takes around 6-8 days). We will update you as soon as they ship!',
      '',
      `Delivery Address: ${order.address || 'Sri Lanka'}`,
      `Full Order Total: ${totalText} (${order.paymentMethod || 'Cash on Delivery'})`,
      '',
      'Thank you for your patience and trust in HAVEITALL.lk!'
    ].join('\n');
  }

  // Case B: Full Order Dispatch / Confirmation
  const displayItems = sendingItems.length > 0 ? sendingItems : items;
  return [
    ...headerLines,
    '',
    'Ordered Items:',
    ...displayItems.map((it) => formatLineItem(it, formatPrice)),
    '',
    `Total Amount: ${totalText} (${order.paymentMethod || 'Cash on Delivery'})`,
    `Delivery Address: ${order.address || 'Sri Lanka'}`,
    '',
    'Delivery Update: Your order has been confirmed and will arrive at your doorstep within 1-4 days.',
    '',
    'Thank you for shopping with HAVEITALL.lk!'
  ].join('\n');
};

export const buildCustomerOrderWhatsAppUrl = (
  order,
  selectedItemIndices = [],
  formatPrice
) => {
  const phone = formatWhatsAppPhone(order?.phone || '');
  const message = buildCustomerOrderWhatsAppMessage(order, selectedItemIndices, formatPrice);
  const encoded = encodeURIComponent(message);
  return phone ? `https://wa.me/${phone}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
};
