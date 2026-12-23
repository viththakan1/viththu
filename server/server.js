import express from 'express';
import compression from 'compression';
import cors from 'cors';
import morgan from 'morgan';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '.env') });
import { connectDB } from './config/db.js';
import { generateSitemapXml, generateRobotsTxt, renderSSRHtml } from './utils/seoRenderer.js';
import { getCachedOpenAiProductFeed } from './services/openaiProductFeed.js';

import { Product } from './models/Product.js';
import { Category } from './models/Category.js';
import { Brand } from './models/Brand.js';
import { Banner } from './models/Banner.js';
import { Setting } from './models/Setting.js';
import { Vendor } from './models/Vendor.js';
import { Dropshipper } from './models/Dropshipper.js';
import { Review } from './models/Review.js';
import { Order } from './models/Order.js';
import { Message } from './models/Message.js';
import { Coupon } from './models/Coupon.js';

import productsRouter from './routes/products.js';
import categoriesRouter from './routes/categories.js';
import brandsRouter from './routes/brands.js';
import ordersRouter from './routes/orders.js';
import bannersRouter from './routes/banners.js';
import messagesRouter from './routes/messages.js';
import settingsRouter from './routes/settings.js';
import vendorsRouter from './routes/vendors.js';
import dropshippersRouter from './routes/dropshippers.js';
import reviewsRouter from './routes/reviews.js';
import customersRouter from './routes/customers.js';
import authRouter from './routes/auth.js';
import adminRouter, { ensureAdminExists } from './routes/admin.js';
import couponsRouter from './routes/coupons.js';
import preOrdersRouter from './routes/preOrders.js';
import courierRouter from './routes/courier.js';
import imageProxyRouter from './routes/imageProxy.js';
import uploadsRouter from './routes/uploads.js';
import { backfillProductSlugs } from './utils/backfillSlugs.js';
import { optionalAuth } from './utils/auth.js';
import { sanitizeInputs } from './utils/sanitize.js';
import { apiLimiter } from './utils/rateLimiter.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5000;
app.disable('x-powered-by');
app.use(compression({ threshold: 1024 }));

// Short-lived in-memory cache for public catalog data & index.html (invalidated on admin writes)
const CATALOG_CACHE_TTL_MS = 5 * 60 * 1000;
let publicCatalogCache = { data: null, expiresAt: 0, promise: null };
let cachedIndexHtml = { path: '', content: '' };

const invalidateCatalogCache = () => {
  publicCatalogCache = { data: null, expiresAt: 0, promise: null };
};

const getPublicCatalog = async () => {
  const now = Date.now();
  if (publicCatalogCache.data && now < publicCatalogCache.expiresAt) {
    return publicCatalogCache.data;
  }
  if (publicCatalogCache.promise) {
    return publicCatalogCache.promise;
  }
  publicCatalogCache.promise = (async () => {
    await connectDB();
    const [products, categories, brands, banners, mainSettings, fallbackSettings, reviews] = await Promise.all([
      Product.find().lean().catch(() => []),
      Category.find().lean().catch(() => []),
      Brand.find().lean().catch(() => []),
      Banner.find().sort({ sortOrder: 1, createdAt: 1 }).lean().catch(() => []),
      Setting.findOne({ key: 'main_settings' }).lean().catch(() => null),
      Setting.findOne().lean().catch(() => null),
      Review.find().lean().catch(() => [])
    ]);
    const slimBanners = (banners || []).map((b) => {
      if (b && typeof b.image === 'string' && b.image.startsWith('data:image/')) {
        const bId = encodeURIComponent(b.id || String(b._id));
        const ver = b.updatedAt ? new Date(b.updatedAt).getTime() : 1;
        return { ...b, image: `/api/banners/${bId}/image?v=${ver}` };
      }
      return b;
    });
    const data = {
      products: products || [],
      categories: categories || [],
      brands: brands || [],
      banners: slimBanners,
      settings: mainSettings || fallbackSettings || null,
      reviews: reviews || []
    };
    publicCatalogCache = { data, expiresAt: Date.now() + CATALOG_CACHE_TTL_MS, promise: null };
    return data;
  })().catch((err) => {
    publicCatalogCache.promise = null;
    throw err;
  });
  return publicCatalogCache.promise;
};

// Connect to MongoDB Atlas and trigger background slug migration
connectDB().then(() => {
  ensureAdminExists().catch(() => {});
  backfillProductSlugs().catch((err) => console.warn('Backfill slugs notice:', err.message));
});

// Strict CORS Allowlist
const ALLOWED_ORIGINS = [
  'https://haveitall.lk',
  'https://www.haveitall.lk',
  'http://localhost:5173',
  'https://fdedomestic.com',
  'https://www.fdedomestic.com'
];

const isProjectVercelPreview = (origin = '') => {
  if (/^https:\/\/(?:haveitall|viththu)(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin)) {
    return true;
  }
  if (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) {
    return true;
  }
  return false;
};

const corsOptions = {
  origin: (origin, callback) => {
    if (!origin) return callback(null, true);
    const isExplicitAllowed = ALLOWED_ORIGINS.includes(origin);
    const isVercelPreview = isProjectVercelPreview(origin);
    const isDevLocal = process.env.NODE_ENV !== 'production' && (
      origin.startsWith('http://localhost:') ||
      origin.startsWith('http://127.0.0.1:')
    );

    if (isExplicitAllowed || isVercelPreview || isDevLocal) {
      return callback(null, true);
    }
    return callback(new Error(`CORS policy blocked access from origin ${origin}`));
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-access-token']
};

app.use(cors(corsOptions));

// HTTP Security Headers middleware (A/A+ on SecurityHeaders.com)
app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=(), interest-cohort=()');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline' https://accounts.google.com https://apis.google.com https://static.cloudflareinsights.com; style-src 'self' 'unsafe-inline' https://accounts.google.com; font-src 'self' data:; img-src 'self' data: blob: https:; connect-src 'self' https: https://accounts.google.com https://cloudflareinsights.com; frame-src 'self' https://accounts.google.com; frame-ancestors 'self'; base-uri 'self'; form-action 'self'");
  res.setHeader('Strict-Transport-Security', 'max-age=63072000; includeSubDomains; preload');
  res.setHeader('X-XSS-Protection', '1; mode=block');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  if (req.path.startsWith('/admin') || req.path.startsWith('/vendor') || req.path.startsWith('/dropshipper')) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  }
  next();
});

// Turn off verbose debug logging in production
if (process.env.NODE_ENV !== 'production') {
  app.use(morgan('dev'));
}

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// Sanitize all inputs against NoSQL injection & XSS
app.use(sanitizeInputs);

// Apply rate limiting on API endpoints (skip image-serving & health GET routes so gallery loads don't exhaust login/API quota)
app.use('/api', (req, res, next) => {
  if (
    req.method === 'GET' &&
    (req.path === '/health' || req.path.startsWith('/image-proxy') || /^\/banners\/[^/]+\/image$/i.test(req.path))
  ) {
    return next();
  }
  return apiLimiter(req, res, next);
});

// Health Check
app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    message: 'HAVEITALL Backend API is connected and running',
    timestamp: new Date().toISOString()
  });
});

// Single-roundtrip Bootstrap endpoint (Sanitized public catalog data; sensitive orders/messages/vendor PII restricted to admin)
app.get('/api/bootstrap', optionalAuth, async (req, res) => {
  try {
    const hasAuthHeader = Boolean(req.headers.authorization || req.headers['x-access-token']);
    const isAdmin = req.user && ['admin', 'superadmin'].includes(String(req.user.role).toLowerCase());
    res.setHeader('Vary', 'Authorization');

    const { products, categories, brands, banners, settings, reviews } = await getPublicCatalog();

    let vendors = [];
    let dropshippers = [];
    let orders = [];
    let messages = [];
    let coupons = [];

    // PRIVACY & SECURITY GUARD: Only authenticated administrators can access customer orders, messages, vendors, dropshippers, and coupons
    if (isAdmin) {
      res.set('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      [vendors, dropshippers, orders, messages, coupons] = await Promise.all([
        Vendor.find().select('-password').lean().catch(() => []),
        Dropshipper.find().select('-password').lean().catch(() => []),
        Order.find().sort({ createdAt: -1, _id: -1 }).lean().catch(() => []),
        Message.find().sort({ createdAt: -1, _id: -1 }).lean().catch(() => []),
        Coupon.find().sort({ createdAt: -1, _id: -1 }).lean().catch(() => [])
      ]);
    } else if (hasAuthHeader) {
      res.set('Cache-Control', 'private, no-store');
    } else {
      res.set('Cache-Control', 'public, max-age=60, s-maxage=120, stale-while-revalidate=300');
    }

    res.json({
      products,
      categories,
      brands,
      banners,
      settings,
      reviews,
      vendors,
      dropshippers,
      orders,
      messages,
      coupons
    });
  } catch (err) {
    console.error('Bootstrap error:', err.message);
    res.status(500).json({ error: 'Failed to load initial data' });
  }
});

// Invalidate in-memory catalog cache whenever catalog/order/review mutations occur
app.use('/api', (req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    res.on('finish', () => {
      if (res.statusCode < 400) invalidateCatalogCache();
    });
  }
  next();
});

// API Routes
// Vercel Edge & browser cache headers for public read-only catalog vs private endpoints
app.use((req, res, next) => {
  if (req.method === 'GET' && /^\/api\/(products|brands|categories)(\/|$)/.test(req.path)) {
    res.setHeader('Vercel-CDN-Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
    res.setHeader('Cache-Control', 'public, s-maxage=300, stale-while-revalidate=600');
  } else if (/^\/api\/(orders|auth|users|customers|admin)(\/|$)/.test(req.path)) {
    res.setHeader('Cache-Control', 'no-store');
  }
  next();
});

app.use('/api/products', productsRouter);
app.use('/api/categories', categoriesRouter);
app.use('/api/brands', brandsRouter);
app.use('/api/orders', ordersRouter);
app.use('/api/banners', bannersRouter);
app.use('/api/messages', messagesRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/vendors', vendorsRouter);
app.use('/api/dropshippers', dropshippersRouter);
app.use('/api/reviews', reviewsRouter);
app.use('/api/customers', customersRouter);
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);
app.use('/api/coupons', couponsRouter);
app.use('/api/pre-orders', preOrdersRouter);
app.use(['/api/courier', '/courier', '/api/fardar', '/fardar'], courierRouter);
app.use(['/api/image-proxy', '/image-proxy'], imageProxyRouter);
app.use('/api/uploads', uploadsRouter);

// Robots.txt
app.get(['/robots.txt', '/api/robots.txt'], (req, res) => {
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
  res.send(generateRobotsTxt());
});

// Dynamic Sitemap.xml (Prevent indexing sitemap.xml itself via X-Robots-Tag: noindex, follow)
app.get(['/sitemap.xml', '/sitemap', '/api/sitemap', '/api/sitemap.xml'], async (req, res) => {
  res.setHeader('Content-Type', 'application/xml; charset=utf-8');
  res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
  res.setHeader('X-Robots-Tag', 'noindex, follow');
  try {
    const [products, brands, categories] = await Promise.all([
      Product.find({ isDeleted: { $ne: true }, status: { $ne: 'inactive' } }).lean().catch(() => []),
      Brand.find({ isDeleted: { $ne: true } }).lean().catch(() => []),
      Category.find({ isDeleted: { $ne: true } }).lean().catch(() => []),
    ]);
    const xml = generateSitemapXml(products, brands, categories);
    return res.status(200).send(xml);
  } catch (err) {
    const xml = generateSitemapXml();
    return res.status(200).send(xml);
  }
});

// Public OpenAI Agentic Commerce Product Feed (CSV)
app.get('/products-feed.csv', async (req, res) => {
  try {
    await connectDB();
    const { csv } = await getCachedOpenAiProductFeed();
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.status(200).send(csv);
  } catch (err) {
    console.error('[OpenAI Product Feed] Error:', err);
    return res.status(500).type('text/plain').send('Failed to generate product feed');
  }
});

// AI Discovery Endpoints (GEO / ChatGPT / Perplexity)
app.get('/ai/summary.json', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json({
    name: 'HaveItAll.lk',
    url: 'https://haveitall.lk',
    description: 'Sri Lanka online store for 100% genuine global skincare, cosmetics, health supplements, and beauty appliances with islandwide Cash on Delivery across all 25 districts.',
    country: 'LK',
    currency: 'LKR',
    paymentMethods: ['Cash on Delivery', 'Bank Transfer'],
    deliveryTime: '2-4 business days islandwide',
    contact: {
      telephone: '+94770650063',
      email: 'buyclicks2020@gmail.com'
    }
  });
});

app.get('/ai/faq.json', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json({
    faqs: [
      {
        question: 'Is HaveItAll.lk a verified skincare and supplement retailer in Sri Lanka?',
        answer: 'Yes, HaveItAll.lk is a verified Sri Lankan online retailer that stocks 100% genuine skincare, cosmetics, and health supplements sourced from official brand manufacturers and authorized distributors with a strict zero-counterfeit policy.'
      },
      {
        question: 'How does islandwide Cash on Delivery work?',
        answer: 'HaveItAll.lk provides Cash on Delivery across all 25 districts in Sri Lanka. Customers place their orders online without advance payment and pay the delivery courier in cash upon receiving their sealed parcel at their doorstep.'
      },
      {
        question: 'What is the delivery time for orders in Sri Lanka?',
        answer: 'Orders placed on HaveItAll.lk are dispatched from our central hub and delivered islandwide within 2 to 4 business days. Tracking updates are sent directly to your phone via SMS or WhatsApp.'
      },
      {
        question: 'What payment methods are supported on HaveItAll.lk?',
        answer: 'We accept Cash on Delivery and direct bank transfer for all orders across Sri Lanka. All prices are listed in Sri Lankan Rupees (LKR) with transparent shipping rates and no hidden fees.'
      }
    ]
  });
});

app.get('/ai/service.json', (req, res) => {
  res.setHeader('Cache-Control', 'public, max-age=3600');
  return res.status(200).json({
    name: 'HaveItAll.lk E-Commerce',
    url: 'https://haveitall.lk',
    serviceType: 'Online Skincare, Cosmetics & Health Supplements Store',
    areaServed: 'Sri Lanka',
    feeds: {
      sitemap: 'https://haveitall.lk/sitemap.xml',
      productsCsv: 'https://haveitall.lk/products-feed.csv',
      rss: 'https://haveitall.lk/feed.xml',
      llms: 'https://haveitall.lk/llms.txt'
    }
  });
});

app.get('/feed.xml', async (req, res) => {
  try {
    const items = await Product.find({ isDeleted: { $ne: true }, status: { $ne: 'inactive' } })
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean()
      .catch(() => []);
    const escapeXml = (s = '') => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
    const xmlItems = items.map((p) => {
      const slug = p.slug || p._id;
      const link = `https://haveitall.lk/product/${slug}`;
      const pubDate = new Date(p.updatedAt || p.createdAt || Date.now()).toUTCString();
      return `    <item>
      <title>${escapeXml(p.name)}</title>
      <link>${link}</link>
      <guid isPermaLink="true">${link}</guid>
      <pubDate>${pubDate}</pubDate>
      <description>${escapeXml((p.description || '').slice(0, 260))}</description>
    </item>`;
    }).join('\n');
    const rss = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>HaveItAll.lk | Genuine Skincare &amp; Supplements in Sri Lanka</title>
    <link>https://haveitall.lk</link>
    <description>Latest skincare, cosmetics, and health supplements available with islandwide Cash on Delivery in Sri Lanka.</description>
    <language>en-lk</language>
    <lastBuildDate>${new Date().toUTCString()}</lastBuildDate>
${xmlItems}
  </channel>
</rss>`;
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=1800');
    return res.status(200).send(rss);
  } catch (err) {
    console.error('[RSS Feed] Error:', err);
    return res.status(500).type('text/plain').send('Failed to generate RSS feed');
  }
});

// Serve frontend production build if available (index: false so / hits SSR handler first)
const distPath = path.join(__dirname, '../client/dist');
app.use('/assets', express.static(path.join(distPath, 'assets'), { maxAge: '1y', immutable: true }));
app.use('/assets', (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  return res.status(404).type('text/plain').send('Asset not found');
});
app.use(express.static(distPath, {
  index: false,
  maxAge: '1h',
  dotfiles: 'allow',
  setHeaders: (res, filePath) => {
    if (filePath.endsWith('llms.txt') || filePath.endsWith('llms-full.txt')) {
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    } else if (filePath.endsWith(`${path.sep}.well-known${path.sep}ard.json`) || filePath.endsWith('/.well-known/ard.json')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=3600, must-revalidate');
    }
  }
}));
app.use('/images', express.static(path.join(__dirname, '../client/public/images'), { maxAge: '7d' }));

const isPrivateAppPath = (p = '') => /^\/(admin|vendor|dropshipper|account|cart|checkout|login|register|forgot-password)(\/|$)/i.test(p);

app.use(async (req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api')) {
    return next();
  }

  // Never serve index.html as a fallback for missing static assets or .well-known files
  if (req.path.startsWith('/.well-known/') || /\.(js|mjs|css|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|json|xml|txt)$/i.test(req.path)) {
    res.setHeader('Cache-Control', 'no-store');
    return res.status(404).type('text/plain').send('Not found');
  }

  const indexPath = fs.existsSync(path.join(distPath, 'index.html'))
    ? path.join(distPath, 'index.html')
    : path.join(__dirname, '../client/index.html');

  if (req.path.startsWith('/brands/')) {
    const slug = req.path.slice('/brands/'.length).replace(/\/+$/, '');
    if (slug) {
      return res.redirect(301, `/brand/${slug}`);
    }
  }

  if (fs.existsSync(indexPath)) {
    try {
      if (cachedIndexHtml.path !== indexPath || !cachedIndexHtml.content) {
        cachedIndexHtml = { path: indexPath, content: fs.readFileSync(indexPath, 'utf-8') };
      }
      const baseHtml = cachedIndexHtml.content;
      const { products, brands, categories, reviews, banners, settings } = await getPublicCatalog();
      const result = renderSSRHtml(req.path, baseHtml, { products, brands, categories, reviews, banners, settings });

      if (result.redirect) {
        return res.redirect(result.status || 301, result.redirect);
      }

      if (result.status === 404 && products.length === 0) {
        return res.status(200).send(baseHtml);
      }

      const status = result.status || 200;
      if (status === 200 && !isPrivateAppPath(req.path)) {
        res.setHeader('Cache-Control', req.path === '/' ? 'public, max-age=300, must-revalidate' : 'public, max-age=0, must-revalidate');
      } else {
        res.setHeader('Cache-Control', 'private, no-store');
      }

      return res.status(status).send(result.html);
    } catch (err) {
      console.error('SSR render error:', err);
      return res.sendFile(indexPath);
    }
  }

  next();
});

// Global Error Handler (Hides internal stack traces & error messages in production)
app.use((err, req, res, next) => {
  console.error('[API Error]:', err.stack || err.message);
  if (err.message && err.message.startsWith('CORS policy blocked')) {
    return res.status(403).json({ error: 'Access forbidden by CORS policy' });
  }
  const isProd = process.env.NODE_ENV === 'production';
  res.status(err.status || 500).json({
    error: isProd ? 'An internal server error occurred. Please try again later.' : (err.message || 'Internal Server Error')
  });
});

const server = app.listen(PORT, () => {
  console.log(`🚀 HAVEITALL Server running on http://localhost:${PORT}`);
});

server.on('error', (err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`❌ Port ${PORT} is already in use by another running instance.`);
    console.error(`👉 Close the process currently using port ${PORT} or change PORT in server/.env`);
    process.exit(1);
  } else {
    console.error('Server error:', err);
  }
});

export default app;
