import express from 'express';
import { PreOrder } from '../models/PreOrder.js';
import { authenticate, requireRole } from '../middleware/auth.js';

const router = express.Router();

// GET all pre-orders (Admin only)
router.get('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const list = await PreOrder.find({}).sort({ createdAt: -1 }).lean();
    res.json(list);
  } catch (err) {
    res.status(500).json({ error: 'Failed to load pre-orders' });
  }
});

// POST create pre-order (Admin only)
router.post('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { customerName, customerPhone, productId, productName, productImage, quantity, products, notes, status } = req.body || {};
    if (!customerName || !String(customerName).trim()) {
      return res.status(400).json({ error: 'Customer name is required.' });
    }
    if (!customerPhone || !String(customerPhone).trim()) {
      return res.status(400).json({ error: 'Customer phone number is required.' });
    }

    const normalizedProducts = Array.isArray(products) && products.length > 0
      ? products
          .filter((p) => p && String(p.productName || '').trim())
          .map((p) => ({
            productId: String(p.productId || '').trim(),
            productName: String(p.productName || '').trim(),
            productImage: String(p.productImage || '').trim(),
            quantity: Math.max(1, Number(p.quantity) || 1)
          }))
      : (productName && String(productName).trim()
          ? [{
              productId: String(productId || '').trim(),
              productName: String(productName).trim(),
              productImage: String(productImage || '').trim(),
              quantity: Math.max(1, Number(quantity) || 1)
            }]
          : []);

    if (normalizedProducts.length === 0) {
      return res.status(400).json({ error: 'At least one product must be selected.' });
    }

    const firstProd = normalizedProducts[0];
    const totalQty = normalizedProducts.reduce((sum, p) => sum + (p.quantity || 1), 0);

    const doc = await PreOrder.create({
      id: `pre-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      customerName: String(customerName).trim(),
      customerPhone: String(customerPhone).trim(),
      productId: firstProd.productId,
      productName: normalizedProducts.map((p) => p.productName).join(', '),
      productImage: firstProd.productImage,
      quantity: totalQty,
      products: normalizedProducts,
      notes: String(notes || '').trim(),
      status: ['Pending', 'Notified', 'Fulfilled', 'Cancelled'].includes(status) ? status : 'Pending'
    });

    res.status(201).json(doc);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to save pre-order' });
  }
});

// PUT update pre-order status/details (Admin only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const updates = { ...req.body };
    delete updates._id;
    delete updates.id;
    const updated = await PreOrder.findOneAndUpdate(
      { $or: [{ id: req.params.id }, { _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }] },
      { $set: updates },
      { new: true }
    ).lean();

    if (!updated) {
      return res.status(404).json({ error: 'Pre-order not found' });
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: err.message || 'Failed to update pre-order' });
  }
});

// DELETE pre-order (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const deleted = await PreOrder.findOneAndDelete({
      $or: [{ id: req.params.id }, { _id: req.params.id.match(/^[0-9a-fA-F]{24}$/) ? req.params.id : null }]
    }).lean();
    if (!deleted) {
      return res.status(404).json({ error: 'Pre-order not found' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete pre-order' });
  }
});

export default router;
