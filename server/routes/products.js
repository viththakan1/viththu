import express from 'express';
import mongoose from 'mongoose';
import { Product, generateUniqueProductSlug } from '../models/Product.js';
import { Brand } from '../models/Brand.js';
import { searchCatalog } from '../../client/src/utils/searchHelpers.js';
import { invalidateProductFeedCache } from '../services/openaiProductFeed.js';
import { toSlug, createSlug } from '../utils/slug.js';
import { authenticate, requireRole } from '../utils/auth.js';
import { escapeRegex } from '../utils/sanitize.js';
import { INITIAL_PRODUCTS } from '../../client/src/data/initialData.js';

const router = express.Router();

// GET all products
router.get('/', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const { category, brand, search, featured, inStock } = req.query;
    const query = {};

    if (featured === 'true') {
      query.featured = true;
    }
    if (inStock === 'true') {
      query.inStock = true;
    }
    let products = await Product.find(query).sort({ createdAt: -1 }).lean();

    if (search && String(search).trim()) {
      const allBrands = await Brand.find({}).select('name').lean();
      products = searchCatalog(String(search), products, allBrands).matchedProducts;
    }

    // Category filter with toSlug support
    if (category && category !== 'All') {
      const cleanCatSlug = toSlug(category);
      products = products.filter(p => {
        if (!p.category) return false;
        return (
          p.category.toLowerCase() === category.toLowerCase() ||
          toSlug(p.category) === cleanCatSlug
        );
      });
    }

    // Brand filter with toSlug support
    if (brand && brand !== 'All') {
      const cleanBrandSlug = toSlug(brand);
      products = products.filter(p => {
        if (!p.brand) return false;
        return (
          p.brand.toLowerCase() === brand.toLowerCase() ||
          toSlug(p.brand) === cleanBrandSlug
        );
      });
    }

    res.json(products);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET single product by slug or id (with backward-compatible fallback)
router.get('/:identifier', async (req, res) => {
  try {
    res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const rawParam = decodeURIComponent(req.params.identifier).trim();
    const cleanSlug = toSlug(rawParam);

    // 1. Query { slug: identifier } first
    let product = await Product.findOne({ slug: cleanSlug }).lean();

    // 2. Query exact slug or rawParam as slug
    if (!product && rawParam !== cleanSlug) {
      product = await Product.findOne({ slug: rawParam }).lean();
    }

    // 3. Fallback to legacy { id: identifier }
    if (!product) {
      product = await Product.findOne({ id: rawParam }).lean();
    }

    // 4. Fallback to MongoDB _id if valid ObjectId
    if (!product && mongoose.Types.ObjectId.isValid(rawParam)) {
      product = await Product.findById(rawParam).lean();
    }

    // 5. Fallback to in-memory slug check across all products
    if (!product) {
      const all = await Product.find().lean().catch(() => []);
      product = all.find(p => {
        if (!p) return false;
        if (p.slug && (p.slug.toLowerCase() === cleanSlug || toSlug(p.slug) === cleanSlug || p.slug === rawParam)) return true;
        if (toSlug(p.name || p.title) === cleanSlug || toSlug(p.name || p.title) === toSlug(rawParam)) return true;
        if (p.name && (p.name.toLowerCase() === rawParam.toLowerCase() || p.name.toLowerCase() === cleanSlug)) return true;
        if (String(p.id) === rawParam || String(p._id) === rawParam) return true;
        if (p.barcode && String(p.barcode).toLowerCase() === cleanSlug) return true;
        return false;
      });
    }

    // 6. Fallback to INITIAL_PRODUCTS
    if (!product && Array.isArray(INITIAL_PRODUCTS)) {
      product = INITIAL_PRODUCTS.find(p => {
        if (!p) return false;
        if (p.slug && (p.slug.toLowerCase() === cleanSlug || toSlug(p.slug) === cleanSlug || p.slug === rawParam)) return true;
        if (toSlug(p.name || p.title) === cleanSlug || toSlug(p.name || p.title) === toSlug(rawParam)) return true;
        if (p.name && (p.name.toLowerCase() === rawParam.toLowerCase() || p.name.toLowerCase() === cleanSlug)) return true;
        if (String(p.id) === rawParam) return true;
        return false;
      });
    }

    if (!product) return res.status(404).json({ error: 'Product not found' });
    invalidateProductFeedCache();
    res.json(product);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Increment product view counter atomically when customer views product page
router.post('/:identifier/view', async (req, res) => {
  try {
    const rawParam = decodeURIComponent(req.params.identifier || '').trim();
    if (!rawParam) {
      return res.status(400).json({ error: 'Product identifier is required' });
    }
    const cleanSlug = toSlug(rawParam);
    const filters = [
      { id: rawParam },
      { slug: cleanSlug }
    ];
    if (rawParam !== cleanSlug) {
      filters.push({ slug: rawParam });
    }
    if (mongoose.Types.ObjectId.isValid(rawParam)) {
      filters.push({ _id: rawParam });
    }

    const updated = await Product.findOneAndUpdate(
      { $or: filters },
      { $inc: { views: 1 }, $set: { lastViewedAt: new Date() } },
      { new: true }
    ).select('id slug views lastViewedAt').lean();

    if (!updated) {
      return res.status(200).json({ success: false, views: 0 });
    }

    res.json({
      success: true,
      id: updated.id,
      views: Number(updated.views) || 0,
      lastViewedAt: updated.lastViewedAt
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper to ensure fresh image URLs with timestamp versioning for Google Image indexing
const versionImageUrl = (url, timestamp = Date.now()) => {
  if (!url || typeof url !== 'string' || url.startsWith('data:')) return url;
  try {
    if (url.includes('?')) {
      if (/[?&]v=\d+/.test(url)) {
        return url.replace(/([?&]v=)\d+/, `$1${timestamp}`);
      }
      return `${url}&v=${timestamp}`;
    }
    return `${url}?v=${timestamp}`;
  } catch {
    return url;
  }
};

const isBase64Image = (val) => typeof val === 'string' && val.trim().toLowerCase().startsWith('data:image/');
const hasBase64ProductImage = (data = {}) => {
  if (isBase64Image(data.image)) return true;
  if (Array.isArray(data.images) && data.images.some(isBase64Image)) return true;
  if (Array.isArray(data.colorVariants) && data.colorVariants.some((v) => isBase64Image(v?.image))) return true;
  return false;
};

// CREATE / UPSERT single product (Admin & Vendor only)
router.post('/', authenticate, requireRole('admin', 'superadmin', 'vendor'), async (req, res) => {
  try {
    const data = { ...req.body };
    if (hasBase64ProductImage(data)) {
      return res.status(400).json({ error: 'Base64 data:image/ URIs are not allowed. Please upload WebP images via /api/uploads.' });
    }
    const isVendor = String(req.user?.role || '').toLowerCase() === 'vendor';
    if (isVendor) {
      data.vendorId = req.user.id;
    }
    if (!data.id) data.id = `prod-${Date.now()}`;
    if (!data.barcode) data.barcode = `HAVEITALL-${Date.now().toString().slice(-6)}`;
    const titleOrName = data.name || data.title;
    if (titleOrName) {
      data.slug = await generateUniqueProductSlug(Product, titleOrName, data.id);
    }

    // Version images to guarantee instant Google Image cache invalidation
    const timestamp = Date.now();
    if (data.image) {
      data.image = versionImageUrl(data.image, timestamp);
    }
    if (Array.isArray(data.images) && data.images.length > 0) {
      data.images = data.images.map(img => versionImageUrl(img, timestamp));
    }

    // Auto-generate fallback SEO metadata if not provided
    if (titleOrName && !data.seoTitle) {
      data.seoTitle = `${titleOrName} | Buy Online in Sri Lanka | HaveItAll.lk`;
    }
    if (titleOrName && !data.seoDescription) {
      const shortDesc = (data.description || '').replace(/\s+/g, ' ').slice(0, 160).trim() || `${titleOrName} available at HaveItAll.lk`;
      const priceStr = Number(data.price || 0).toLocaleString('en-LK');
      const brandStr = data.brand || 'HaveItAll';
      data.seoDescription = `${shortDesc} - Rs. ${priceStr}. 100% Authentic ${brandStr} with Islandwide Cash on Delivery in Sri Lanka at HaveItAll.lk.`;
    }

    if (data.formulation && !data.fabric) data.fabric = data.formulation;
    if (data.fabric && !data.formulation) data.formulation = data.fabric;
    delete data._id;

    const product = await Product.findOneAndUpdate(
      { id: data.id },
      { $set: data },
      { upsert: true, new: true, runValidators: true }
    );
    console.log(`✅ Product "${product.name}" (Slug: ${product.slug}) saved to MongoDB Atlas!`);
    invalidateProductFeedCache();
    res.status(201).json(product);
  } catch (err) {
    console.error('❌ Error saving product:', err.message);
    res.status(400).json({ error: err.message });
  }
});

// BULK CREATE / UPSERT products (Admin only)
router.post('/bulk', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const { products, replaceExisting } = req.body;
    if (!Array.isArray(products) || products.length === 0) {
      return res.status(400).json({ error: 'No products provided' });
    }

    if (replaceExisting) {
      await Product.deleteMany({});
    }

    const timestamp = Date.now();
    const operations = products.map((p, idx) => {
      const pId = p.id ? String(p.id) : `prod-${Date.now()}-${idx}`;
      const barcode = p.barcode || `HAVEITALL-${Date.now().toString().slice(-6)}`;
      const titleOrName = p.name || p.title || pId;
      const slug = p.slug || toSlug(titleOrName);
      const image = versionImageUrl(p.image, timestamp);
      const images = Array.isArray(p.images) ? p.images.map(img => versionImageUrl(img, timestamp)) : [image];

      const seoTitle = p.seoTitle || `${titleOrName} - Buy Online in Sri Lanka | HaveItAll.lk`;
      const shortDesc = (p.description || '').replace(/\s+/g, ' ').slice(0, 160).trim() || `${titleOrName} available at HaveItAll.lk`;
      const priceStr = Number(p.price || 0).toLocaleString('en-LK');
      const brandStr = p.brand || 'HaveItAll';
      const seoDescription = p.seoDescription || `${shortDesc} - Rs. ${priceStr}. 100% Authentic ${brandStr} with Islandwide Cash on Delivery in Sri Lanka at HaveItAll.lk.`;

      const doc = {
        ...p,
        id: pId,
        barcode,
        slug,
        image,
        images,
        seoTitle,
        seoDescription
      };
      delete doc._id;
      return {
        updateOne: {
          filter: { id: pId },
          update: { $set: doc },
          upsert: true
        }
      };
    });

    await Product.bulkWrite(operations);
    console.log(`✅ Bulk synced ${products.length} products to MongoDB Atlas!`);
    invalidateProductFeedCache();
    res.json({ message: `Successfully synced ${products.length} products with MongoDB`, count: products.length });
  } catch (err) {
    console.error('❌ Bulk sync error:', err.message);
    res.status(500).json({ error: 'Failed to bulk sync products' });
  }
});

// UPDATE product (Admin & Vendor only)
router.put('/:id', authenticate, requireRole('admin', 'superadmin', 'vendor'), async (req, res) => {
  try {
    const data = { ...req.body };
    if (hasBase64ProductImage(data)) {
      return res.status(400).json({ error: 'Base64 data:image/ URIs are not allowed. Please upload WebP images via /api/uploads.' });
    }
    delete data._id;

    const titleOrName = data.name || data.title;
    if (titleOrName) {
      data.slug = await generateUniqueProductSlug(Product, titleOrName, req.params.id);
    }

    // Version images to guarantee instant Google Image cache invalidation
    const timestamp = Date.now();
    if (data.image) {
      data.image = versionImageUrl(data.image, timestamp);
    }
    if (Array.isArray(data.images) && data.images.length > 0) {
      data.images = data.images.map(img => versionImageUrl(img, timestamp));
    }

    // Auto-generate fallback SEO metadata if not provided
    if (titleOrName && !data.seoTitle) {
      data.seoTitle = `${titleOrName} | Buy Online in Sri Lanka | HaveItAll.lk`;
    }
    if (titleOrName && !data.seoDescription) {
      const shortDesc = (data.description || '').replace(/\s+/g, ' ').slice(0, 160).trim() || `${titleOrName} available at HaveItAll.lk`;
      const priceStr = Number(data.price || 0).toLocaleString('en-LK');
      const brandStr = data.brand || 'HaveItAll';
      data.seoDescription = `${shortDesc} - Rs. ${priceStr}. 100% Authentic ${brandStr} with Islandwide Cash on Delivery in Sri Lanka at HaveItAll.lk.`;
    }

    if (data.formulation && !data.fabric) data.fabric = data.formulation;
    if (data.fabric && !data.formulation) data.formulation = data.fabric;

    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };

    const existing = await Product.findOne(idQuery).lean();
    if (!existing) return res.status(404).json({ error: 'Product not found' });

    const isVendor = String(req.user?.role || '').toLowerCase() === 'vendor';
    if (isVendor && String(existing.vendorId || '') !== String(req.user.id)) {
      return res.status(403).json({ error: 'Forbidden: Vendors can only modify their own products.' });
    }
    if (isVendor) {
      delete data.vendorId;
    }

    const product = await Product.findOneAndUpdate(
      idQuery,
      { $set: data },
      { new: true, runValidators: true }
    );
    if (!product) return res.status(404).json({ error: 'Product not found' });
    console.log(`✅ Product "${product.name}" (Slug: ${product.slug}) updated in MongoDB Atlas!`);
    invalidateProductFeedCache();
    res.json(product);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE product (Admin only)
router.delete('/:id', authenticate, requireRole('admin', 'superadmin'), async (req, res) => {
  try {
    const idQuery = mongoose.Types.ObjectId.isValid(req.params.id)
      ? { $or: [{ id: req.params.id }, { _id: req.params.id }] }
      : { id: req.params.id };
    const product = await Product.findOneAndDelete(idQuery);
    if (!product) return res.status(404).json({ error: 'Product not found' });
    console.log(`✅ Product ID ${req.params.id} deleted from MongoDB Atlas!`);
    invalidateProductFeedCache();
    res.json({ message: 'Product deleted successfully', id: req.params.id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete product' });
  }
});

export default router;
