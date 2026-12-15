import express from 'express';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Admin } from '../models/Admin.js';
import { Order } from '../models/Order.js';
import { sendShippedNotifications } from '../services/orderNotifications.js';
import { getCachedOpenAiProductFeed } from '../services/openaiProductFeed.js';
import { backfillProductSlugs } from '../utils/backfillSlugs.js';
import { generateToken, comparePassword, hashPassword, authenticate, requireRole } from '../utils/auth.js';
import { authLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

// Migration endpoint to backfill missing product and brand slugs (Admin only)
router.all('/backfill-slugs', authenticate, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    const result = await backfillProductSlugs();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: 'Migration service error' });
  }
});

// Helper to ensure the admin user is created in MongoDB Atlas
export const ensureAdminExists = async () => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB();
    }
    const defaultPassword = process.env.ADMIN_DEFAULT_PASSWORD;
    if (!defaultPassword) {
      return;
    }
    const defaultEmail = (process.env.ADMIN_DEFAULT_EMAIL || 'viththakan2001@gmail.com').trim().toLowerCase();
    const adminEmails = [defaultEmail, 'admin@haveitall.lk'];
    const hashedPassword = await hashPassword(defaultPassword);

    for (const email of adminEmails) {
      const existing = await Admin.findOne({ email });
      if (!existing) {
        await Admin.create({
          email,
          password: hashedPassword,
          name: 'Store Administrator',
          role: 'superadmin'
        });
        console.log(`✅ Default Admin account initialized in MongoDB Atlas: ${email}`);
      }
    }
  } catch (err) {
    console.warn('Admin account initialization check:', err.message);
  }
};

// POST /api/admin/login (Rate limited)
router.post('/login', authLimiter, async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB();
    }
    await ensureAdminExists();
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const trimmedEmail = String(email).trim().toLowerCase();
    const admin = await Admin.findOne({ email: trimmedEmail });

    if (!admin) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    const isMatch = await comparePassword(password, admin.password);
    if (!isMatch) {
      return res.status(401).json({ error: 'Invalid admin credentials' });
    }

    // Transparently upgrade legacy plaintext password to bcrypt hash
    if (!/^\$2[aby]\$\d{2}\$/.test(admin.password)) {
      admin.password = await hashPassword(password);
      await admin.save();
      console.log(`🔒 Upgraded admin "${admin.email}" password to secure bcrypt hash`);
    }

    const adminData = admin.toObject();
    delete adminData.password;

    // Issue signed JWT token
    const token = generateToken({
      id: String(admin._id),
      email: admin.email,
      role: admin.role || 'superadmin',
      name: admin.name
    }, '1d');

    res.json({
      success: true,
      token,
      admin: adminData
    });
  } catch (err) {
    console.error('Admin login error:', err);
    res.status(500).json({
      error: err.message ? `Authentication service error: ${err.message}` : 'Authentication service error'
    });
  }
});

// GET /api/admin/check (Protected admin check)
router.get('/check', authenticate, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    const adminCount = await Admin.countDocuments();
    res.json({ setup: adminCount > 0, count: adminCount });
  } catch (err) {
    res.status(500).json({ error: 'Service error' });
  }
});

// PATCH /api/admin/orders/:id/status - Update status + courier/tracking & trigger automated Shipped alerts
router.patch('/orders/:id/status', authenticate, requireRole('superadmin', 'admin'), async (req, res) => {
  try {
    if (mongoose.connection.readyState !== 1) {
      await connectDB();
    }
    const { status, courierName, trackingNumber, trackingUrl } = req.body;
    if (!status) {
      return res.status(400).json({ error: 'Status is required' });
    }

    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const existingOrder = await Order.findOne(query).lean();
    if (!existingOrder) {
      return res.status(404).json({ error: 'Order not found' });
    }

    const previousStatus = existingOrder.status;
    const nowIso = new Date().toISOString();
    const setFields = { status };

    if (courierName !== undefined) {
      setFields.courierName = String(courierName).trim();
      setFields.courierPartner = String(courierName).trim();
    }
    if (trackingNumber !== undefined) {
      const cleanTrack = String(trackingNumber).trim();
      setFields.trackingNumber = cleanTrack;
      if (cleanTrack && !existingOrder.waybillNumber) {
        setFields.waybillNumber = cleanTrack;
      }
    }
    if (trackingUrl !== undefined) {
      setFields.trackingUrl = String(trackingUrl).trim();
    }
    if (status === 'Delivered') {
      setFields.deliveredAt = new Date().toISOString();
    }

    const updatedOrder = await Order.findOneAndUpdate(
      query,
      {
        $set: setFields,
        $push: {
          statusHistory: {
            status,
            timestamp: nowIso,
            note: `Status updated to ${status}`
          }
        }
      },
      { new: true }
    );

    if (previousStatus !== 'Shipped' && status === 'Shipped') {
      sendShippedNotifications(updatedOrder).catch(() => {});
    }

    res.json({ success: true, order: updatedOrder });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to update order status' });
  }
});

// GET /api/admin/feed-status — OpenAI Product Feed validation & cache status (Admin only)
router.get('/feed-status', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { summary, cached } = await getCachedOpenAiProductFeed();
    return res.json({
      status: 'ready',
      endpoint: '/products-feed.csv',
      cached,
      ...summary
    });
  } catch (err) {
    return res.status(500).json({ error: 'Failed to inspect product feed status' });
  }
});

export default router;
