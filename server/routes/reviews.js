import express from 'express';
import mongoose from 'mongoose';
import { Review } from '../models/Review.js';
import { authenticate, requireRole } from '../utils/auth.js';
import { contactLimiter } from '../utils/rateLimiter.js';

const router = express.Router();

// GET all reviews (or filtered by productId)
router.get('/', async (req, res) => {
  try {
    const { productId } = req.query;
    const query = productId ? { productId: String(productId) } : {};
    const reviews = await Review.find(query).sort({ createdAt: -1 });
    res.json(reviews);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve reviews' });
  }
});

// CREATE review (Rate limited + allowlisted fields)
router.post('/', contactLimiter, async (req, res) => {
  try {
    const author = String(req.body?.author || '').trim().slice(0, 80);
    const comment = String(req.body?.comment || '').trim().slice(0, 1200);
    if (!author || !comment) {
      return res.status(400).json({ error: 'Author and comment are required.' });
    }

    const numericRating = Math.min(5, Math.max(1, Math.round(Number(req.body?.rating) || 5)));
    const reviewDoc = {
      id: `rev-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      productId: String(req.body?.productId || 'general').trim(),
      author,
      city: String(req.body?.city || 'Colombo').trim().slice(0, 80),
      rating: numericRating,
      comment,
      date: new Date().toISOString().split('T')[0]
    };

    const review = await Review.create(reviewDoc);
    res.status(201).json(review);
  } catch (err) {
    res.status(400).json({ error: 'Failed to save review' });
  }
});

// DELETE review (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };
    const review = await Review.findOneAndDelete(idQuery);
    if (!review) return res.status(404).json({ error: 'Review not found' });
    res.json({ message: 'Review deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete review' });
  }
});

export default router;

