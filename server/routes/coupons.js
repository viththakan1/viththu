import express from 'express';
import mongoose from 'mongoose';
import { connectDB } from '../config/db.js';
import { Coupon } from '../models/Coupon.js';
import { authenticate, requireRole } from '../utils/auth.js';
import { trackLimiter } from '../utils/rateLimiter.js';
import { normalizeCouponCode, evaluateCouponForCart } from '../../client/src/utils/couponHelpers.js';

const router = express.Router();

const ensureDbConnected = async () => {
  if (mongoose.connection.readyState !== 1) {
    await connectDB();
  }
};

// Built-in fallback storewide promo codes (only used if admin has not defined the same code in MongoDB)
const DEFAULT_FALLBACK_COUPONS = {
  HAVEITALL10: {
    id: 'default-haveitall10',
    code: 'HAVEITALL10',
    description: '10% off storewide',
    discountType: 'percentage',
    discountValue: 10,
    scope: 'all',
    isActive: true
  },
  WELCOME10: {
    id: 'default-welcome10',
    code: 'WELCOME10',
    description: '10% welcome discount',
    discountType: 'percentage',
    discountValue: 10,
    scope: 'all',
    isActive: true
  },
  BEAUTY10: {
    id: 'default-beauty10',
    code: 'BEAUTY10',
    description: '10% off storewide',
    discountType: 'percentage',
    discountValue: 10,
    scope: 'all',
    isActive: true
  },
  FESTIVE20: {
    id: 'default-festive20',
    code: 'FESTIVE20',
    description: '20% festive discount',
    discountType: 'percentage',
    discountValue: 20,
    scope: 'all',
    isActive: true
  },
  BEAUTY20: {
    id: 'default-beauty20',
    code: 'BEAUTY20',
    description: '20% beauty discount',
    discountType: 'percentage',
    discountValue: 20,
    scope: 'all',
    isActive: true
  }
};

// GET active public coupons (for product page offer badges)
router.get('/public', async (req, res) => {
  try {
    await ensureDbConnected();
    const now = new Date();
    const coupons = await Coupon.find({})
      .select('id code description discountType discountValue scope targetProductIds targetBrands targetCategories minOrderAmount maxDiscountAmount expiresAt usageLimit usedCount isActive')
      .lean();

    const active = coupons.filter((c) => {
      if (c.isActive === false) return false;
      if (c.expiresAt) {
        const expStr = String(c.expiresAt).trim();
        const expDate = /^\d{4}-\d{2}-\d{2}$/.test(expStr)
          ? new Date(`${expStr}T23:59:59.999Z`)
          : new Date(expStr);
        if (!Number.isNaN(expDate.getTime()) && expDate < now) return false;
      }
      if (c.usageLimit > 0 && (c.usedCount || 0) >= c.usageLimit) return false;
      return true;
    });

    res.json(active);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load public coupons' });
  }
});

// GET all coupons (Admin only)
router.get('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const coupons = await Coupon.find().sort({ createdAt: -1, _id: -1 }).lean();
    res.json(coupons);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve coupons' });
  }
});

// POST validate a coupon against cart items (Public / Rate-limited)
router.post('/validate', trackLimiter, async (req, res) => {
  try {
    await ensureDbConnected();
    const code = normalizeCouponCode(req.body?.code);
    const items = Array.isArray(req.body?.items) ? req.body.items : [];

    if (!code) {
      return res.status(400).json({ error: 'Please enter a coupon code.' });
    }

    let coupon = await Coupon.findOne({ code }).lean();
    if (!coupon && DEFAULT_FALLBACK_COUPONS[code]) {
      coupon = DEFAULT_FALLBACK_COUPONS[code];
    }

    if (!coupon) {
      return res.status(404).json({ error: `Invalid coupon code "${code}".` });
    }

    const evaluation = evaluateCouponForCart(coupon, items);
    if (!evaluation.valid) {
      return res.status(400).json({ error: evaluation.reason });
    }

    res.json({
      success: true,
      coupon: {
        id: coupon.id,
        code: coupon.code,
        description: coupon.description || '',
        discountType: coupon.discountType,
        discountValue: coupon.discountValue,
        scope: coupon.scope,
        targetProductIds: coupon.targetProductIds || [],
        targetBrands: coupon.targetBrands || [],
        targetCategories: coupon.targetCategories || [],
        minOrderAmount: coupon.minOrderAmount || 0,
        maxDiscountAmount: coupon.maxDiscountAmount || 0,
        expiresAt: coupon.expiresAt || '',
        isActive: coupon.isActive !== false
      },
      discountAmount: evaluation.discountAmount,
      eligibleSubtotal: evaluation.eligibleSubtotal,
      matchedCount: evaluation.matchedCount
    });
  } catch (err) {
    res.status(500).json({ error: 'Failed to validate coupon code.' });
  }
});

// POST create coupon (Admin only)
router.post('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const payload = { ...req.body };
    const code = normalizeCouponCode(payload.code);
    if (!code) {
      return res.status(400).json({ error: 'Coupon code is required.' });
    }

    const discountValue = Number(payload.discountValue);
    if (!Number.isFinite(discountValue) || discountValue <= 0) {
      return res.status(400).json({ error: 'Discount value must be greater than 0.' });
    }

    const existing = await Coupon.findOne({ code }).lean();
    if (existing) {
      return res.status(409).json({ error: `Coupon code "${code}" already exists.` });
    }

    const scope = ['all', 'product', 'brand', 'category'].includes(payload.scope) ? payload.scope : 'all';
    const doc = await Coupon.create({
      id: payload.id || `cpn-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      code,
      description: String(payload.description || '').trim(),
      discountType: payload.discountType === 'fixed' ? 'fixed' : 'percentage',
      discountValue,
      scope,
      targetProductIds: scope === 'product' && Array.isArray(payload.targetProductIds) ? payload.targetProductIds : [],
      targetBrands: scope === 'brand' && Array.isArray(payload.targetBrands) ? payload.targetBrands : [],
      targetCategories: scope === 'category' && Array.isArray(payload.targetCategories) ? payload.targetCategories : [],
      minOrderAmount: Math.max(0, Number(payload.minOrderAmount) || 0),
      maxDiscountAmount: Math.max(0, Number(payload.maxDiscountAmount) || 0),
      expiresAt: String(payload.expiresAt || '').trim(),
      usageLimit: Math.max(0, Number(payload.usageLimit) || 0),
      usedCount: 0,
      isActive: payload.isActive !== false
    });

    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to create coupon.' });
  }
});

// PUT update coupon (Admin only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const payload = { ...req.body };
    delete payload._id;

    if (payload.code !== undefined) {
      payload.code = normalizeCouponCode(payload.code);
      if (!payload.code) {
        return res.status(400).json({ error: 'Coupon code cannot be empty.' });
      }
      const duplicate = await Coupon.findOne({ code: payload.code }).select('_id id').lean();
      if (duplicate && String(duplicate._id) !== String(req.params.id) && duplicate.id !== String(req.params.id)) {
        return res.status(409).json({ error: `Another coupon already uses code "${payload.code}".` });
      }
    }

    if (payload.scope && payload.scope !== 'product') payload.targetProductIds = [];
    if (payload.scope && payload.scope !== 'brand') payload.targetBrands = [];
    if (payload.scope && payload.scope !== 'category') payload.targetCategories = [];

    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const updated = await Coupon.findOneAndUpdate(query, { $set: payload }, { new: true });
    if (!updated) return res.status(404).json({ error: 'Coupon not found.' });

    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to update coupon.' });
  }
});

// DELETE coupon (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    await ensureDbConnected();
    const query = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const deleted = await Coupon.findOneAndDelete(query);
    if (!deleted) return res.status(404).json({ error: 'Coupon not found.' });

    res.json({ success: true, id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete coupon.' });
  }
});

export default router;
