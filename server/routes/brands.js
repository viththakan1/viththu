import express from 'express';
import mongoose from 'mongoose';
import { Brand } from '../models/Brand.js';
import { Product } from '../models/Product.js';
import { toSlug, createSlug } from '../utils/slug.js';
import { authenticate, requireRole } from '../utils/auth.js';

const router = express.Router();

const normalizeString = (str = '') => String(str || '').toLowerCase().trim().replace(/[^a-z0-9]/g, '');

router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const brands = await Brand.find().sort({ createdAt: 1 }).lean();
    res.json(brands);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET brand by slug or id, returning brand details & matched products
router.get('/:brandSlug', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const rawParam = decodeURIComponent(req.params.brandSlug).trim();
    const cleanBrandSlug = toSlug(rawParam);
    const normParam = normalizeString(rawParam);

    let brand = await Brand.findOne({ slug: cleanBrandSlug }).lean();
    if (!brand && rawParam !== cleanBrandSlug) {
      brand = await Brand.findOne({ slug: rawParam }).lean();
    }
    if (!brand) {
      brand = await Brand.findOne({ id: rawParam }).lean();
    }
    const allBrands = await Brand.find().lean();
    if (!brand) {
      brand = allBrands.find(b =>
        b.slug === cleanBrandSlug ||
        normalizeString(b.slug) === normParam ||
        normalizeString(b.name) === normParam ||
        toSlug(b.name) === cleanBrandSlug ||
        b.name?.toLowerCase() === rawParam.toLowerCase() ||
        String(b.id) === rawParam
      );
    }

    // Match all products where brand matches (space-normalized and slug)
    const normBrandName = brand ? normalizeString(brand.name) : normParam;
    const normBrandSlug = brand ? normalizeString(brand.slug) : normParam;
    const allProducts = await Product.find().lean();
    const matchingProducts = allProducts.filter(p => {
      if (!p || !p.brand || p.isDeleted === true || p.status === 'inactive') return false;
      const normPBrand = normalizeString(p.brand);
      return (
        normPBrand === normParam ||
        normPBrand === normBrandName ||
        normPBrand === normBrandSlug ||
        toSlug(p.brand) === cleanBrandSlug ||
        (brand && p.brand.toLowerCase() === brand.name?.toLowerCase())
      );
    });

    if (!brand && matchingProducts.length === 0) {
      return res.status(404).json({ error: 'Brand not found' });
    }

    const brandName = brand?.name || (matchingProducts[0]?.brand || rawParam);
    const finalBrandData = brand || {
      id: `brand-${cleanBrandSlug}`,
      slug: cleanBrandSlug,
      name: brandName,
      description: `Shop 100% authentic ${brandName} skincare, beauty & supplements at HaveItAll.lk with islandwide delivery in Sri Lanka.`,
      featured: true
    };

    res.json({
      ...finalBrandData,
      slug: cleanBrandSlug,
      products: matchingProducts,
      productCount: matchingProducts.length
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

const isBase64Image = (val) => typeof val === 'string' && val.trim().toLowerCase().startsWith('data:image/');
const hasBase64BrandImage = (data = {}) => isBase64Image(data.logo) || isBase64Image(data.banner);

// CREATE / UPSERT brand (Admin only)
router.post('/', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const data = { ...req.body };
    if (hasBase64BrandImage(data)) {
      return res.status(400).json({ error: 'Base64 data:image/ URIs are not allowed for brand logo or banner. Please upload via /api/uploads.' });
    }
    if (!data.id) data.id = `brand-${Date.now()}`;
    if (data.name) {
      if (data.name.toLowerCase() === 'chicnutrix') data.name = 'Chicnutrix';
      data.slug = createSlug(data.name);
    }
    if (data.category === 'Cosmatics') data.category = 'Cosmetics';
    if (data.category === 'Applieances') data.category = 'Appliances';
    delete data._id;

    const brand = await Brand.findOneAndUpdate(
      { id: data.id },
      { $set: data },
      { upsert: true, new: true, runValidators: true }
    );
    console.log(`✅ Brand "${brand.name}" saved to MongoDB Atlas!`);
    res.status(201).json(brand);
  } catch (err) {
    console.error('❌ Error saving brand:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// BULK CREATE / UPSERT brands (Admin only)
router.post('/bulk', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { brands, replaceExisting } = req.body;
    if (!Array.isArray(brands) || brands.length === 0) {
      return res.status(400).json({ error: 'No brands provided' });
    }

    if (replaceExisting) {
      await Brand.deleteMany({});
    }

    const operations = brands.map((b, idx) => {
      const bId = b.id ? String(b.id) : `brand-${Date.now()}-${idx}`;
      const doc = { ...b, id: bId };
      delete doc._id;
      return {
        updateOne: {
          filter: { id: bId },
          update: { $set: doc },
          upsert: true
        }
      };
    });

    await Brand.bulkWrite(operations);
    console.log(`✅ Bulk synced ${brands.length} brands to MongoDB Atlas!`);
    res.json({ message: `Successfully synced ${brands.length} brands with MongoDB`, count: brands.length });
  } catch (err) {
    console.error('❌ Bulk brand sync error:', err.message);
    res.status(500).json({ error: 'Failed to bulk sync brands' });
  }
});

// UPDATE brand (Admin only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const data = { ...req.body };
    if (hasBase64BrandImage(data)) {
      return res.status(400).json({ error: 'Base64 data:image/ URIs are not allowed for brand logo or banner. Please upload via /api/uploads.' });
    }
    delete data._id;

    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const brand = await Brand.findOneAndUpdate(
      idQuery,
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!brand) return res.status(404).json({ error: 'Brand not found' });
    console.log(`✅ Brand "${brand.name}" updated in MongoDB Atlas!`);
    res.json(brand);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE brand (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };
    const brand = await Brand.findOneAndDelete(idQuery);
    if (!brand) return res.status(404).json({ error: 'Brand not found' });
    console.log(`✅ Brand ID ${req.params.id} deleted from MongoDB Atlas!`);
    res.json({ message: 'Brand deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete brand' });
  }
});

export default router;
