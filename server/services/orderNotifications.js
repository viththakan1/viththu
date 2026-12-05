import { Resend } from 'resend';

const DEFAULT_FRONTEND_URL = 'https://haveitall.lk';

/**
 * Normalizes Sri Lankan telephone numbers to 947XXXXXXXX format for Notify.lk SMS delivery.
 */
export const normalizeSriLankaSmsPhone = (phone = '') => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('94') && digits.length >= 11) {
    return digits.slice(0, 11);
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return `94${digits.slice(1)}`;
  }
  if (digits.length === 9 && digits.startsWith('7')) {
    return `94${digits}`;
  }
  return digits;
};

/**
 * Sends a branded "Order Shipped" email via Resend when RESEND_API_KEY is configured.
 */
const sendShippedEmail = async (order, trackingLink) => {
  const apiKey = process.env.RESEND_API_KEY;
  const toEmail = String(order.email || order.customerEmail || '').trim();
  if (!apiKey || !toEmail || toEmail === 'customer@store.lk') {
    return { skipped: true, reason: !apiKey ? 'Missing RESEND_API_KEY' : 'No valid customer email' };
  }

  const resend = new Resend(apiKey);
  const fromEmail = process.env.RESEND_FROM_EMAIL || 'HaveItAll.lk <orders@haveitall.lk>';
  const orderNumber = order.id || order.orderNumber;
  const courierName = order.courierName || order.courierPartner || 'Fardar Express Domestic (FED)';
  const trackingNumber = order.trackingNumber || order.waybillNumber || 'Assigned at dispatch';
  const totalFormatted = Number(order.total || 0).toLocaleString('en-LK');

  const itemsHtml = Array.isArray(order.products) && order.products.length > 0
    ? order.products
        .map(
          (item) => `
            <tr>
              <td style="padding:8px 0;border-bottom:1px solid #E8E0D4;color:#1E1C1A;font-size:13px;">
                ${item.name || 'Product'} &times; ${item.qty || 1}
              </td>
              <td style="padding:8px 0;border-bottom:1px solid #E8E0D4;color:#1E1C1A;font-size:13px;text-align:right;font-weight:600;">
                LKR ${(Number(item.price || 0) * (Number(item.qty) || 1)).toLocaleString('en-LK')}
              </td>
            </tr>
          `
        )
        .join('')
    : '';

  const html = `
    <div style="background:#FAF7F2;padding:32px 16px;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:#1E1C1A;">
      <div style="max-width:560px;margin:0 auto;background:#FFFFFF;border:1px solid #E8E0D4;border-radius:16px;overflow:hidden;">
        <div style="background:#1E1C1A;padding:24px;text-align:center;">
          <h1 style="margin:0;color:#FAF7F2;font-size:20px;letter-spacing:0.5px;">HaveItAll.lk</h1>
          <p style="margin:6px 0 0;color:#B8925A;font-size:12px;font-weight:600;text-transform:uppercase;letter-spacing:1.2px;">Your Order Has Shipped</p>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 12px;font-size:15px;">Hi <strong>${order.customer || 'Valued Customer'}</strong>,</p>
          <p style="margin:0 0 18px;font-size:14px;line-height:1.6;color:#475569;">
            Great news! Your order <strong style="color:#1E1C1A;">#${orderNumber}</strong> has been handed over to our courier partner and will arrive within 1–4 business days.
          </p>
          <div style="background:#FAF7F2;border:1px solid #E8E0D4;border-radius:12px;padding:16px;margin-bottom:20px;font-size:13px;">
            <div style="margin-bottom:6px;"><strong>Courier:</strong> ${courierName}</div>
            <div style="margin-bottom:6px;"><strong>Tracking / Waybill No:</strong> <span style="font-family:monospace;font-weight:700;">${trackingNumber}</span></div>
            <div><strong>Total Amount:</strong> LKR ${totalFormatted} (${order.paymentMethod || 'COD'})</div>
          </div>
          ${itemsHtml ? `<table style="width:100%;border-collapse:collapse;margin-bottom:20px;">${itemsHtml}</table>` : ''}
          <div style="text-align:center;margin:24px 0 8px;">
            <a href="${trackingLink}" style="display:inline-block;background:#B8925A;color:#FFFFFF;text-decoration:none;font-weight:700;font-size:14px;padding:12px 28px;border-radius:10px;">
              Track Your Order
            </a>
          </div>
        </div>
      </div>
    </div>
  `;

  const response = await resend.emails.send({
    from: fromEmail,
    to: toEmail,
    subject: `Order #${orderNumber} Shipped via ${courierName} | HaveItAll.lk`,
    html,
    text: `Hi ${order.customer || 'Customer'}, your order #${orderNumber} has shipped via ${courierName}. Tracking No: ${trackingNumber}. Track here: ${trackingLink}`
  });

  return { sent: true, id: response?.data?.id || null };
};

/**
 * Sends a Sri Lankan SMS notification via Notify.lk when credentials are configured.
 */
const sendShippedSms = async (order, trackingLink) => {
  const userId = process.env.NOTIFYLK_USER_ID;
  const apiKey = process.env.NOTIFYLK_API_KEY;
  const senderId = process.env.NOTIFYLK_SENDER_ID || 'NotifyDEMO';
  const rawPhone = order.telephone1 || order.phone || '';
  const to = normalizeSriLankaSmsPhone(rawPhone);

  if (!userId || !apiKey || !to || to.length < 11) {
    return { skipped: true, reason: !userId || !apiKey ? 'Missing Notify.lk credentials' : 'Invalid phone' };
  }

  const orderNumber = order.id || order.orderNumber;
  const courierName = order.courierName || order.courierPartner || 'Fardar Express';
  const trackingNumber = order.trackingNumber || order.waybillNumber || 'Assigned';

  const message = `HaveItAll.lk: Order #${orderNumber} shipped via ${courierName}. Waybill: ${trackingNumber}. Track: ${trackingLink}`;

  const params = new URLSearchParams({
    user_id: userId,
    api_key: apiKey,
    sender_id: senderId,
    to,
    message
  });

  const res = await fetch('https://app.notify.lk/api/v1/send', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: params.toString()
  });

  const result = await res.json().catch(() => ({}));
  return { sent: res.ok, status: res.status, result };
};

/**
 * Fire-and-forget notification dispatcher for Shipped orders.
 * Uses Promise.allSettled so email/SMS errors never block admin status updates.
 */
export const sendShippedNotifications = async (order) => {
  if (!order) return;
  const frontendUrl = (process.env.FRONTEND_URL || DEFAULT_FRONTEND_URL).replace(/\/+$/, '');
  const orderNumber = order.id || order.orderNumber || '';
  const contact = order.telephone1 || order.phone || order.email || '';
  const trackingLink = `${frontendUrl}/track-order?order=${encodeURIComponent(orderNumber)}&contact=${encodeURIComponent(contact)}`;

  const results = await Promise.allSettled([
    sendShippedEmail(order, trackingLink),
    sendShippedSms(order, trackingLink)
  ]);

  results.forEach((r, idx) => {
    const channel = idx === 0 ? 'Email' : 'SMS';
    if (r.status === 'rejected') {
      console.warn(`[OrderNotifications] ${channel} failed for ${orderNumber}:`, r.reason?.message || r.reason);
    } else if (r.value?.sent) {
      console.log(`✅ [OrderNotifications] ${channel} sent for #${orderNumber}`);
    }
  });

  return results;
};
