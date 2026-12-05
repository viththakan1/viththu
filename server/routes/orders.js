import express from 'express';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Order } from '../models/Order.js';
import { Customer } from '../models/Customer.js';
import { Setting } from '../models/Setting.js';
import { Dropshipper } from '../models/Dropshipper.js';
import { Coupon } from '../models/Coupon.js';
import { authenticate, requireRole, optionalAuth } from '../utils/auth.js';
import { checkoutLimiter, trackLimiter } from '../utils/rateLimiter.js';
import { sendFardarExistingWaybillPickup } from './courier.js';
import { sendShippedNotifications } from '../services/orderNotifications.js';

const router = express.Router();

const ensureDbConnected = async () => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }
};

// GET all orders (Admin only)
router.get('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const orders = await Order.find().sort({ createdAt: -1, _id: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve orders' });
  }
});

// GET my customer orders (Logged-in customer — auto-links prior guest orders by email or phone)
router.get('/my-orders', authenticate, async (req, res) => {
  try {
    await ensureDbConnected();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const userEmail = String(req.user.email || '').trim().toLowerCase();
    const userId = req.user.id;

    const customer = await Customer.findOne({
      $or: [{ id: userId }, { email: userEmail }]
    }).lean();

    const orConditions = [
      { customerEmail: userEmail },
      { email: userEmail },
      { customerId: userId },
      { userId: userId }
    ];
    if (customer?._id) {
      orConditions.push({ userId: String(customer._id) });
    }

    const phoneDigits = String(customer?.telephone1 || customer?.phone1 || '').replace(/\D/g, '').slice(-9);
    if (phoneDigits.length >= 9) {
      const phoneRegex = new RegExp(`${phoneDigits}$`);
      orConditions.push({ phone: phoneRegex }, { telephone1: phoneRegex });
    }

    const orders = await Order.find({ $or: orConditions }).sort({ createdAt: -1, _id: -1 });
    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve your orders' });
  }
});

// POST public guest order tracking lookup (rate-limited, verifies orderNumber + email or last 9 phone digits)
router.post('/track', trackLimiter, async (req, res) => {
  try {
    await ensureDbConnected();
    const rawOrderNumber = String(req.body.orderNumber || '').replace(/^#/, '').trim();
    const rawContact = String(req.body.contact || '').trim();

    if (!rawOrderNumber || !rawContact) {
      return res.status(400).json({ error: 'Order number and email or phone number are required.' });
    }

    const escapedOrd = rawOrderNumber.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const order = await Order.findOne({
      id: new RegExp(`^${escapedOrd}$`, 'i')
    }).lean();

    if (!order) {
      return res.status(404).json({ error: 'Order not found. Please check your order number and try again.' });
    }

    const lowerContact = rawContact.toLowerCase();
    const orderEmails = [order.email, order.customerEmail]
      .map((e) => String(e || '').trim().toLowerCase())
      .filter(Boolean);
    const emailMatches = lowerContact.includes('@') && orderEmails.includes(lowerContact);

    const contactDigits = rawContact.replace(/\D/g, '').slice(-9);
    const orderPhones = [order.phone, order.telephone1, order.telephone2]
      .map((p) => String(p || '').replace(/\D/g, '').slice(-9))
      .filter((p) => p.length >= 9);
    const phoneMatches = contactDigits.length >= 9 && orderPhones.includes(contactDigits);

    if (!emailMatches && !phoneMatches) {
      return res.status(404).json({ error: 'No matching order found for the provided order number and contact.' });
    }

    res.json({
      success: true,
      order: {
        id: order.id,
        orderNumber: order.id,
        customer: order.customer,
        status: order.status || 'Pending',
        courierName: order.courierName || order.courierPartner || 'Fardar Express Domestic (FED)',
        trackingNumber: order.trackingNumber || order.waybillNumber || '',
        trackingUrl: order.trackingUrl || '',
        address: order.address,
        city: order.city || order.district || '',
        paymentMethod: order.paymentMethod,
        products: order.products || [],
        subtotal: order.subtotal,
        shipping: order.shipping,
        discount: order.discount,
        total: order.total,
        createdAt: order.createdAt || order.date,
        deliveredAt: order.deliveredAt || '',
        statusHistory: order.statusHistory || []
      }
    });
  } catch (err) {
    res.status(500).json({ error: 'Unable to track order right now.' });
  }
});

// GET my dropship orders (Logged-in dropshipper)
router.get('/my-dropship-orders', authenticate, requireRole('dropshipper'), async (req, res) => {
  try {
    await ensureDbConnected();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const dropshipperId = req.user.id;
    const dropshipperEmail = req.user.email;

    const orders = await Order.find({
      $or: [
        { dropshipperId },
        { dropshipperEmail },
        { resellerId: dropshipperId }
      ]
    }).sort({ createdAt: -1, _id: -1 });

    res.json(orders);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve dropship orders' });
  }
});

// GET single order (Authenticated Self, Dropshipper, or Admin only — closes unauthenticated IDOR)
router.get('/:id', authenticate, async (req, res) => {
  try {
    await ensureDbConnected();
    const order = await Order.findOne({ id: req.params.id });
    if (!order) return res.status(404).json({ error: 'Order not found' });

    const isAdmin = ['admin', 'superadmin'].includes(String(req.user.role).toLowerCase());
    const isOwner =
      order.customerEmail === req.user.email ||
      order.email === req.user.email ||
      order.customerId === req.user.id ||
      order.userId === req.user.id;
    const isDropshipper = order.dropshipperId === req.user.id || order.dropshipperEmail === req.user.email;

    if (!isAdmin && !isOwner && !isDropshipper) {
      return res.status(403).json({ error: 'Forbidden: You do not have permission to view this order.' });
    }

    res.json(order);
  } catch (err) {
    res.status(500).json({ error: 'Service error' });
  }
});

// CREATE / UPSERT order (Public customer checkout or authenticated dropshipper with rate limiting)
router.post('/', checkoutLimiter, optionalAuth, async (req, res) => {
  try {
    await ensureDbConnected();
    const data = { ...req.body };
    if (!data.id) data.id = `${data.isDropship ? 'DROP' : 'ORD'}-${Date.now().toString().slice(-6)}`;
    if (!data.date) data.date = new Date().toISOString().split('T')[0];
    delete data._id;

    // Normalize customer & phone fields cleanly across checkout and courier payloads
    const customerName = String(data.customer || data.customerName || data.recipient_name || data.name || '').trim();
    const customerPhone = String(data.telephone1 || data.phone || data.customerPhone || data.recipient_contact_1 || data.contact || '').trim();
    const customerPhone2 = String(data.telephone2 || data.phone2 || '').trim();

    if (!customerName) {
      return res.status(400).json({ error: 'Customer name is required' });
    }
    if (!customerPhone) {
      return res.status(400).json({ error: 'Customer contact number is required' });
    }

    data.customer = customerName;
    data.phone = customerPhone;
    data.telephone1 = customerPhone;
    if (customerPhone2) {
      data.telephone2 = customerPhone2;
      data.phone2 = customerPhone2;
    }
    if (data.district && !data.city) {
      data.city = data.district;
    }
    data.total = Number(data.total ?? data.sellingTotal ?? 0);
    if (!Number.isFinite(data.total) || data.total < 0) {
      return res.status(400).json({ error: 'Valid order total is required' });
    }
    if (data.subtotal !== undefined) data.subtotal = Number(data.subtotal) || 0;
    if (data.shipping !== undefined) data.shipping = Number(data.shipping) || 0;
    if (data.discount !== undefined) data.discount = Number(data.discount) || 0;
    if (data.couponCode) data.couponCode = String(data.couponCode).trim().toUpperCase();

    // Attach verified customer/dropshipper identity & prevent client status/role spoofing
    const userRole = String(req.user?.role || '').toLowerCase();
    const isAdminUser = userRole === 'admin' || userRole === 'superadmin';
    if (!isAdminUser) {
      data.status = data.paymentMethod === 'Bank Transfer' ? 'Payment Review' : 'Processing';
      delete data.deliveredAt;
      delete data.fardarStatus;
      delete data.fardarResponse;
      delete data.shipments;
    }
    if (req.user && userRole === 'customer') {
      data.userId = req.user.id;
      data.customerId = req.user.id;
      data.customerEmail = data.email || req.user.email;
    }
    if (req.user && userRole === 'dropshipper' && data.isDropship) {
      data.dropshipperId = req.user.id;
      data.dropshipperEmail = req.user.email;
    }

    // Atomically assign sequential waybill number on server (unless admin explicitly supplied one)
    const explicitWaybill = data.waybillNumber ? String(data.waybillNumber).trim() : '';
    if (!isAdminUser || !explicitWaybill) {
      let settingDoc = await Setting.findOne({ key: 'main_settings' }).lean();
      if (!settingDoc) {
        settingDoc = await Setting.create({ key: 'main_settings' });
      }
      const wbConfig = settingDoc.waybillSettings || {};
      let assignedWaybill = String(wbConfig.currentNumber || 18666233);

      if (wbConfig.autoIncrement !== false) {
        const hasNum = typeof wbConfig.currentNumber === 'number' && !Number.isNaN(wbConfig.currentNumber);
        if (!hasNum) {
          await Setting.updateOne(
            { key: 'main_settings' },
            { $set: { 'waybillSettings.currentNumber': 18666234 } },
            { upsert: true }
          );
          assignedWaybill = '18666233';
        } else {
          const prevDoc = await Setting.findOneAndUpdate(
            { key: 'main_settings' },
            { $inc: { 'waybillSettings.currentNumber': 1 } },
            { new: false }
          ).lean();
          assignedWaybill = String(prevDoc?.waybillSettings?.currentNumber || 18666233);
        }
      }
      data.waybillNumber = assignedWaybill;
      data.trackingNumber = assignedWaybill;
    } else {
      data.waybillNumber = explicitWaybill;
      data.trackingNumber = String(data.trackingNumber || explicitWaybill).trim();
    }

    const order = await Order.findOneAndUpdate(
      { id: data.id },
      { $set: data },
      { upsert: true, new: true, runValidators: true }
    );

    // Auto-sync delivery address & phone numbers onto logged-in Customer profile
    if (req.user && userRole === 'customer') {
      const profileSync = {};
      if (data.address) profileSync.address = String(data.rawAddress || data.address).trim();
      if (data.district || data.city) {
        const cleanDist = String(data.district || data.city).trim();
        profileSync.district = cleanDist;
        profileSync.city = cleanDist;
      }
      if (customerPhone) {
        profileSync.phone1 = customerPhone;
        profileSync.telephone1 = customerPhone;
      }
      if (customerPhone2) {
        profileSync.phone2 = customerPhone2;
        profileSync.telephone2 = customerPhone2;
      }
      if (Object.keys(profileSync).length > 0) {
        await Customer.findOneAndUpdate(
          { $or: [{ id: req.user.id }, { email: req.user.email }] },
          { $set: profileSync }
        ).catch(() => {});
      }
    }

    // Track coupon usage count in MongoDB if a coupon code was used
    if (data.couponCode) {
      await Coupon.findOneAndUpdate(
        { code: String(data.couponCode).trim().toUpperCase() },
        { $inc: { usedCount: 1 } }
      ).catch(() => {});
    }

    // If authenticated dropshipper placed a dropship order, update their wallet & order count safely on server
    if (req.user && userRole === 'dropshipper' && data.isDropship) {
      const profit = Math.max(0, Number(data.dropshipperProfit) || 0);
      await Dropshipper.findOneAndUpdate(
        { id: req.user.id },
        { $inc: { walletBalance: profit, totalOrders: 1 } }
      ).catch(() => {});
    }

    console.log(`✅ Order "${order.id}" (Waybill #${order.waybillNumber}) for "${order.customer}" saved to MongoDB Atlas!`);
    res.status(201).json(order);
  } catch (err) {
    console.error('❌ Error saving order:', err.message);
    res.status(400).json({ error: err.message || 'Failed to place order' });
  }
});

// ARRANGE DELIVERY FOR SELECTED ITEMS & HOLD OUT-OF-STOCK ITEMS AS PENDING RESTOCK (Admin only)
router.post('/:id/arrange-delivery', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const {
      selectedIndices = [],
      dispatchMethod = 'local', // 'local' | 'fardar_api'
      manualWaybill = '',
      parcelTotal
    } = req.body || {};

    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const order = await Order.findOne(query);
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const products = Array.isArray(order.products) ? order.products : [];
    if (products.length === 0) {
      return res.status(400).json({ error: 'This order has no items.' });
    }

    const selectedSet = new Set(
      (Array.isArray(selectedIndices) ? selectedIndices : [])
        .map((idx) => Number(idx))
        .filter((idx) => Number.isInteger(idx) && idx >= 0 && idx < products.length)
    );

    if (selectedSet.size === 0) {
      return res.status(400).json({ error: 'Please select at least one in-stock product to arrange delivery.' });
    }

    const selectedItems = [];
    selectedSet.forEach((idx) => {
      const p = products[idx];
      if (p) selectedItems.push(p);
    });

    const isCod = String(order.paymentMethod || '').toLowerCase().includes('cash');
    const selectedSubtotal = selectedItems.reduce(
      (sum, item) => sum + (Number(item.price) || 0) * Math.max(1, Number(item.qty) || 1),
      0
    );

    const existingShipments = Array.isArray(order.shipments) ? [...order.shipments] : [];
    const batchNumber = existingShipments.length + 1;
    const shipmentId = `SHIP-${batchNumber}-${Date.now().toString().slice(-4)}`;
    const nowIso = new Date().toISOString();

    let batchWaybill = String(manualWaybill || '').trim();
    if (!batchWaybill || /^API/i.test(batchWaybill)) {
      const existingClean = order.waybillNumber && !/^API/i.test(String(order.waybillNumber).trim())
        ? String(order.waybillNumber).trim()
        : '';
      if (batchNumber === 1 && existingClean) {
        batchWaybill = existingClean;
      } else {
        const settingDoc = await Setting.findOneAndUpdate(
          { key: 'main_settings' },
          { $inc: { 'waybillSettings.currentNumber': 1 } },
          { new: false, upsert: true }
        ).lean();
        const nextNum = settingDoc?.waybillSettings?.currentNumber;
        batchWaybill = nextNum ? String(nextNum) : '18666233';
      }
    }

    if (dispatchMethod === 'fardar_api') {
      const parcelDesc = selectedItems
        .map((p) => `${p.name}${Number(p.qty) > 1 ? ` x${p.qty}` : ''}`)
        .join(', ');
      const fardarOrderId = batchNumber === 1 ? order.id : `${order.id}-P${batchNumber}`;
      const codAmount = isCod ? Math.max(0, Number(parcelTotal ?? selectedSubtotal)) : 0;

      const fardarRes = await sendFardarExistingWaybillPickup({
        order_id: fardarOrderId,
        waybill_id: batchWaybill,
        parcel_weight: '1',
        parcel_description: parcelDesc,
        recipient_name: order.customer,
        recipient_contact_1: order.phone,
        recipient_contact_2: '',
        recipient_address: order.address,
        recipient_city: order.city || 'Colombo',
        amount: codAmount,
        exchange: '0'
      });

      if (!fardarRes?.success || !fardarRes?.waybillNumber) {
        return res.status(400).json({ error: fardarRes?.error || 'Fardar Express pickup booking failed.' });
      }
      batchWaybill = String(fardarRes.waybillNumber).trim();
    }

    // Update each product item's fulfillmentStatus
    let hasRemainingPending = false;
    const updatedProducts = products.map((item, idx) => {
      const plain = typeof item.toObject === 'function' ? item.toObject() : { ...item };
      if (selectedSet.has(idx)) {
        return {
          ...plain,
          fulfillmentStatus: 'Dispatched',
          waybillNumber: batchWaybill,
          shipmentId,
          dispatchedAt: nowIso
        };
      }
      const alreadyDispatched = ['Dispatched', 'Shipped', 'Delivered'].includes(plain.fulfillmentStatus);
      if (alreadyDispatched) {
        return plain;
      }
      hasRemainingPending = true;
      return {
        ...plain,
        fulfillmentStatus: 'Pending Restock'
      };
    });

    const newShipment = {
      shipmentId,
      createdAt: nowIso,
      waybillNumber: batchWaybill,
      trackingNumber: batchWaybill,
      courierPartner: 'Fardar Express Domestic (FED)',
      status: 'Dispatched',
      parcelTotal: Number(parcelTotal ?? selectedSubtotal),
      notes: hasRemainingPending
        ? `Partial dispatch (${selectedItems.length} item${selectedItems.length > 1 ? 's' : ''}); remaining items pending restock`
        : `Dispatched (${selectedItems.length} item${selectedItems.length > 1 ? 's' : ''})`,
      items: selectedItems.map((p) => ({
        id: p.id || '',
        name: p.name || 'Product',
        qty: Math.max(1, Number(p.qty) || 1),
        price: Number(p.price) || 0
      }))
    };

    const nextStatus = hasRemainingPending ? 'Partially Shipped' : 'Shipped';

    order.products = updatedProducts;
    order.shipments = [...existingShipments, newShipment];
    order.status = nextStatus;
    if (batchWaybill && (batchNumber === 1 || !order.waybillNumber || dispatchMethod === 'fardar_api')) {
      order.waybillNumber = batchWaybill;
      order.trackingNumber = batchWaybill;
    }

    await order.save();
    res.json({ success: true, order, shipment: newShipment });
  } catch (err) {
    console.error('❌ Partial delivery error:', err.message);
    res.status(400).json({ error: err.message || 'Failed to arrange delivery for selected items' });
  }
});

// UPDATE order status (Admin only)
router.put('/:id/status', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const { status } = req.body;
    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const existingOrder = await Order.findOne(query).lean();
    if (!existingOrder) return res.status(404).json({ error: 'Order not found' });
    const previousStatus = existingOrder.status;

    const nowIso = new Date().toISOString();
    const updatePayload = {
      $set: { status },
      $push: {
        statusHistory: {
          status,
          timestamp: nowIso,
          note: `Status updated to ${status}`
        }
      }
    };
    if (String(status || '').trim().toLowerCase() === 'delivered') {
      updatePayload.$set.deliveredAt = nowIso;
    }

    const order = await Order.findOneAndUpdate(
      query,
      updatePayload,
      { new: true }
    );
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (previousStatus !== 'Shipped' && status === 'Shipped') {
      sendShippedNotifications(order).catch(() => {});
    }
    console.log(`✅ Order ${order.id} status updated to "${status}" in MongoDB Atlas!`);
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// UPDATE order (Admin only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const data = { ...req.body };
    delete data._id;
    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const order = await Order.findOneAndUpdate(
      query,
      { $set: data },
      { new: true }
    );
    if (!order) return res.status(404).json({ error: 'Order not found' });
    console.log(`✅ Order ${order.id} updated in MongoDB Atlas!`);
    res.json(order);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE order (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const order = await Order.findOneAndDelete(query);
    if (!order) return res.status(404).json({ error: 'Order not found' });
    console.log(`✅ Order ${req.params.id} deleted from MongoDB Atlas!`);
    res.json({ message: 'Order deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete order' });
  }
});

export default router;
