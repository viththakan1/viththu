import {
  computeOrderTotal,
  formatShortDate,
  getOrderCreatedDate,
  getOrderDeliveredDate,
  parseOrderItemDisplay
} from './customerOrderHelpers';

const escapeHtml = (str = '') =>
  String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/**
 * Generate and download a clean standalone HTML invoice for a customer order.
 */
export const downloadOrderInvoice = (order, settings = {}, formatPrice) => {
  if (!order) return;

  const fmt = (val) =>
    typeof formatPrice === 'function'
      ? formatPrice(Number(val) || 0)
      : `LKR ${Number(val || 0).toLocaleString('en-LK')}`;

  const items = Array.isArray(order.products) ? order.products : [];
  const itemsSubtotal = items.reduce(
    (s, it) => s + (Number(it?.price) || 0) * Math.max(1, Number(it?.qty || it?.quantity) || 1),
    0
  );
  const shipping = Number(order.shipping) || 0;
  const discount = Number(order.discount) || 0;
  const grandTotal = computeOrderTotal(order);

  const orderedStr = formatShortDate(getOrderCreatedDate(order), order.date || '');
  const deliveredStr = formatShortDate(getOrderDeliveredDate(order), '');

  const rowsHtml = items
    .map((item) => {
      const { baseTitle, variantText, qty, unitPrice } = parseOrderItemDisplay(item);
      return `
        <tr>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;">
            <strong style="color:#0f172a;">${escapeHtml(baseTitle)}</strong>
            ${variantText ? `<div style="font-size:11px;color:#64748b;margin-top:2px;">${escapeHtml(variantText)}</div>` : ''}
          </td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:center;">${qty}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(fmt(unitPrice))}</td>
          <td style="padding:10px 12px;border-bottom:1px solid #e2e8f0;text-align:right;font-weight:700;">${escapeHtml(fmt(unitPrice * qty))}</td>
        </tr>
      `;
    })
    .join('');

  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Invoice - ${escapeHtml(order.id)}</title>
</head>
<body style="font-family:Inter,system-ui,-apple-system,sans-serif;background:#f8fafc;color:#0f172a;padding:32px;margin:0;">
  <div style="max-width:720px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:32px;">
    <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:2px solid #f1f5f9;padding-bottom:20px;margin-bottom:20px;gap:16px;flex-wrap:wrap;">
      <div>
        <h1 style="margin:0;font-size:22px;letter-spacing:0.5px;color:#0f766e;">${escapeHtml(settings?.storeName || 'HAVEITALL.lk')}</h1>
        <p style="margin:4px 0 0;font-size:12px;color:#64748b;">${escapeHtml(settings?.address || 'Sri Lanka')}</p>
        <p style="margin:2px 0 0;font-size:12px;color:#64748b;">${escapeHtml(settings?.phone || '')} ${settings?.email ? `• ${escapeHtml(settings.email)}` : ''}</p>
      </div>
      <div style="text-align:right;">
        <div style="font-size:18px;font-weight:800;color:#0f172a;">CUSTOMER INVOICE</div>
        <div style="font-size:13px;font-family:monospace;color:#0f766e;margin-top:4px;">#${escapeHtml(order.id)}</div>
        <div style="font-size:12px;color:#64748b;margin-top:2px;">Ordered: ${escapeHtml(orderedStr)}</div>
        ${deliveredStr ? `<div style="font-size:12px;color:#059669;font-weight:600;">Delivered: ${escapeHtml(deliveredStr)}</div>` : ''}
      </div>
    </div>

    <div style="background:#f8fafc;border:1px solid #e2e8f0;border-radius:12px;padding:16px;margin-bottom:20px;font-size:12px;line-height:1.6;">
      <div><strong>Delivered To:</strong> ${escapeHtml(order.customer || 'Customer')}</div>
      <div><strong>Address:</strong> ${escapeHtml(order.address || 'Sri Lanka')}</div>
      <div><strong>Phone:</strong> ${escapeHtml(order.phone || 'N/A')}</div>
      <div><strong>Payment Method:</strong> ${escapeHtml(order.paymentMethod || 'Cash on Delivery')}</div>
      ${order.waybillNumber ? `<div><strong>Courier &amp; Waybill:</strong> ${escapeHtml(order.courierPartner || 'Fardar Express Domestic (FED)')} (#${escapeHtml(order.waybillNumber)})</div>` : ''}
    </div>

    <table style="width:100%;border-collapse:collapse;font-size:13px;margin-bottom:20px;">
      <thead>
        <tr style="background:#f1f5f9;color:#475569;text-align:left;font-size:11px;text-transform:uppercase;">
          <th style="padding:10px 12px;">Product</th>
          <th style="padding:10px 12px;text-align:center;">Qty</th>
          <th style="padding:10px 12px;text-align:right;">Unit Price</th>
          <th style="padding:10px 12px;text-align:right;">Line Total</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>

    <div style="max-width:280px;margin-left:auto;font-size:13px;line-height:1.9;">
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Subtotal</span>
        <strong>${escapeHtml(fmt(itemsSubtotal))}</strong>
      </div>
      ${discount > 0 ? `<div style="display:flex;justify-content:space-between;color:#059669;"><span>Discount${order.couponCode ? ` (${escapeHtml(order.couponCode)})` : ''}</span><strong>-${escapeHtml(fmt(discount))}</strong></div>` : ''}
      <div style="display:flex;justify-content:space-between;">
        <span style="color:#64748b;">Delivery</span>
        <strong>${shipping === 0 ? 'Free' : escapeHtml(fmt(shipping))}</strong>
      </div>
      <div style="display:flex;justify-content:space-between;border-top:2px solid #e2e8f0;margin-top:6px;padding-top:8px;font-size:16px;">
        <strong>Total Paid</strong>
        <strong style="color:#0f766e;">${escapeHtml(fmt(grandTotal))}</strong>
      </div>
    </div>

    <div style="margin-top:28px;padding-top:16px;border-top:1px solid #f1f5f9;font-size:11px;color:#94a3b8;text-align:center;">
      Thank you for shopping with HaveItAll.lk! Print or save as PDF anytime via Ctrl+P.
    </div>
  </div>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `HaveItAll-Invoice-${order.id}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
};
