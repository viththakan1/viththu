import express from 'express';
import mongoose from 'mongoose';
import { Banner } from '../models/Banner.js';
import { authenticate, requireRole } from '../utils/auth.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const banners = await Banner.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
    res.json(banners);
  } catch (err) {
    res.status(500).json({ error: 'Failed to retrieve banners' });
  }
});

// Serve Base64 banner images as cacheable binary responses so /api/bootstrap stays lightweight
router.get('/:id/image', async (req, res) => {
  try {
    const rawId = decodeURIComponent(req.params.id || '').trim();
    const query = mongoose.Types.ObjectId.isValid(rawId)
      ? { $or: [{ id: rawId }, { _id: rawId }] }
      : { id: rawId };
    const banner = await Banner.findOne(query).select('image').lean();
    if (!banner || !banner.image) {
      return res.status(404).end();
    }
    const match = String(banner.image).match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/s);
    if (!match) {
      return res.redirect(302, banner.image);
    }
    const mimeType = match[1];
    const buffer = Buffer.from(match[2], 'base64');
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Cache-Control', 'public, max-age=86400, s-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).send(buffer);
  } catch (err) {
    return res.status(500).end();
  }
});

// CREATE / UPSERT banner (Admin only)
router.post('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const data = { ...req.body };
    if (!data.id) data.id = `ban-${Date.now()}`;
    if (!data.title || !String(data.title).trim()) {
      data.title = 'Scroll Image';
    }
    delete data._id;

    const banner = await Banner.findOneAndUpdate(
      { id: data.id },
      { $set: data },
      { upsert: true, new: true, runValidators: true }
    );
    console.log(`✅ Scroll Image/Banner "${banner.title}" saved to MongoDB Atlas!`);
    res.status(201).json(banner);
  } catch (err) {
    console.error('❌ Error saving banner:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// BULK CREATE / UPSERT banners (Admin only)
router.post('/bulk', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { banners, replaceExisting } = req.body;
    if (!Array.isArray(banners) || banners.length === 0) {
      return res.status(400).json({ error: 'No banners provided' });
    }

    if (replaceExisting) {
      await Banner.deleteMany({});
    }

    const operations = banners.map((b, idx) => {
      const bId = b.id ? String(b.id) : `banner-${Date.now()}-${idx}`;
      const doc = {
        ...b,
        id: bId,
        sortOrder: typeof b.sortOrder === 'number' ? b.sortOrder : idx,
        title: (b.title && String(b.title).trim()) ? String(b.title).trim() : `Scroll Image #${idx + 1}`
      };
      delete doc._id;
      return {
        updateOne: {
          filter: { id: bId },
          update: { $set: doc },
          upsert: true
        }
      };
    });

    await Banner.bulkWrite(operations);
    console.log(`✅ Bulk synced ${banners.length} scroll images to MongoDB Atlas!`);
    res.json({ message: `Successfully synced ${banners.length} scroll images with MongoDB`, count: banners.length });
  } catch (err) {
    console.error('❌ Bulk banner sync error:', err.message);
    res.status(500).json({ error: 'Failed to bulk sync banners' });
  }
});

// REORDER banners (Admin only)
router.put('/reorder', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { orderedIds } = req.body;
    if (!Array.isArray(orderedIds) || orderedIds.length === 0) {
      return res.status(400).json({ error: 'orderedIds array is required' });
    }
    const operations = orderedIds.map((bId, index) => {
      const filter = mongoose.Types.ObjectId.isValid(bId)
        ? { $or: [{ id: String(bId) }, { _id: bId }] }
        : { id: String(bId) };
      return {
        updateOne: {
          filter,
          update: { $set: { sortOrder: index } }
        }
      };
    });
    await Banner.bulkWrite(operations);
    const updated = await Banner.find().sort({ sortOrder: 1, createdAt: 1 }).lean();
    res.json(updated);
  } catch (err) {
    console.error('❌ Banner reorder error:', err.message);
    res.status(500).json({ error: 'Failed to reorder banners' });
  }
});

// UPDATE banner (Admin only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const data = { ...req.body };
    delete data._id;

    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const banner = await Banner.findOneAndUpdate(
      idQuery,
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!banner) return res.status(404).json({ error: 'Banner not found' });
    console.log(`✅ Scroll image "${banner.title}" updated in MongoDB Atlas!`);
    res.json(banner);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE banner (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };
    const banner = await Banner.findOneAndDelete(idQuery);
    if (!banner) return res.status(404).json({ error: 'Banner not found' });
    console.log(`✅ Scroll image ID ${req.params.id} deleted from MongoDB Atlas!`);
    res.json({ message: 'Banner deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete banner' });
  }
});

export default router;
