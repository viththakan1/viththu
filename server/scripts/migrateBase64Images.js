/**
 * One-Time Migration Script: Convert Base64 `data:image/` strings in MongoDB Product & Brand
 * collections into clean `.webp` files in `client/public/images/{products,brands}/`.
 *
 * Usage:
 *   node --env-file=server/.env server/scripts/migrateBase64Images.js --dry-run
 *   node --env-file=server/.env server/scripts/migrateBase64Images.js
 */
import dns from 'dns';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import mongoose from 'mongoose';
import sharp from 'sharp';
import { Product } from '../models/Product.js';
import { Brand } from '../models/Brand.js';

dns.setServers(['8.8.8.8', '1.1.1.1']);

const DRY_RUN = process.argv.includes('--dry-run');
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const isBase64DataUri = (val) =>
  typeof val === 'string' && /^data:image\/[a-z0-9+.-]+;base64,/i.test(val.trim());

const toSafeSlug = (raw = '') =>
  String(raw)
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'item';

async function decodeAndSaveWebp(dataUri, folder, filename) {
  const match = dataUri.trim().match(/^data:image\/[a-z0-9+.-]+;base64,(.+)$/i);
  if (!match) throw new Error('Invalid Base64 image data URI');
  const rawBuffer = Buffer.from(match[1], 'base64');

  const webpBuffer = await sharp(rawBuffer, { failOn: 'none' })
    .rotate()
    .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 86 })
    .toBuffer();

  if (!DRY_RUN) {
    const publicDir = path.resolve(__dirname, '../../client/public/images', folder);
    fs.mkdirSync(publicDir, { recursive: true });
    fs.writeFileSync(path.join(publicDir, filename), webpBuffer);

    const distRoot = path.resolve(__dirname, '../../client/dist');
    if (fs.existsSync(distRoot)) {
      const distDir = path.join(distRoot, 'images', folder);
      fs.mkdirSync(distDir, { recursive: true });
      fs.writeFileSync(path.join(distDir, filename), webpBuffer);
    }
  }

  return `/images/${folder}/${filename}`;
}

async function run() {
  const mongoUri = process.env.MONGODB_URI;
  if (!mongoUri) {
    throw new Error('MONGODB_URI is required (pass --env-file=server/.env)');
  }

  console.log(`[Base64 Migration] Connecting to MongoDB... DryRun=${DRY_RUN}`);
  await mongoose.connect(mongoUri);

  const stats = {
    productsScanned: 0,
    productsUpdated: 0,
    productImagesConverted: 0,
    brandsScanned: 0,
    brandsUpdated: 0,
    brandImagesConverted: 0
  };

  // 1. Migrate Product Base64 images
  const products = await Product.find({}).lean();
  stats.productsScanned = products.length;

  for (const p of products) {
    const slug = toSafeSlug(p.slug || p.name || p.id);
    const updates = {};
    let changed = false;

    if (isBase64DataUri(p.image)) {
      const newUrl = await decodeAndSaveWebp(p.image, 'products', `${slug}.webp`);
      updates.image = newUrl;
      stats.productImagesConverted += 1;
      changed = true;
    }

    if (Array.isArray(p.images) && p.images.some(isBase64DataUri)) {
      const nextImages = [];
      for (let i = 0; i < p.images.length; i++) {
        const img = p.images[i];
        if (isBase64DataUri(img)) {
          const newUrl = await decodeAndSaveWebp(img, 'products', `${slug}-${i + 1}.webp`);
          nextImages.push(newUrl);
          stats.productImagesConverted += 1;
          changed = true;
        } else {
          nextImages.push(img);
        }
      }
      updates.images = nextImages;
    }

    if (Array.isArray(p.colorVariants) && p.colorVariants.some((v) => isBase64DataUri(v?.image))) {
      const nextVariants = [];
      for (let i = 0; i < p.colorVariants.length; i++) {
        const v = p.colorVariants[i];
        if (v && isBase64DataUri(v.image)) {
          const vSlug = toSafeSlug(v.color || v.name || `variant-${i + 1}`);
          const newUrl = await decodeAndSaveWebp(v.image, 'products', `${slug}-${vSlug}.webp`);
          nextVariants.push({ ...v, image: newUrl });
          stats.productImagesConverted += 1;
          changed = true;
        } else {
          nextVariants.push(v);
        }
      }
      updates.colorVariants = nextVariants;
    }

    if (changed) {
      stats.productsUpdated += 1;
      console.log(`  [Product] ${p.name || slug} -> converted Base64 images`);
      if (!DRY_RUN) {
        await Product.updateOne({ _id: p._id }, { $set: updates });
      }
    }
  }

  // 2. Migrate Brand Base64 images
  const brands = await Brand.find({}).lean();
  stats.brandsScanned = brands.length;

  for (const b of brands) {
    const slug = toSafeSlug(b.slug || b.name || b.id);
    const updates = {};
    let changed = false;

    if (isBase64DataUri(b.logo)) {
      updates.logo = await decodeAndSaveWebp(b.logo, 'brands', `${slug}-logo.webp`);
      stats.brandImagesConverted += 1;
      changed = true;
    }

    if (isBase64DataUri(b.banner)) {
      updates.banner = await decodeAndSaveWebp(b.banner, 'brands', `${slug}-banner.webp`);
      stats.brandImagesConverted += 1;
      changed = true;
    }

    if (changed) {
      stats.brandsUpdated += 1;
      console.log(`  [Brand] ${b.name || slug} -> converted Base64 images`);
      if (!DRY_RUN) {
        await Brand.updateOne({ _id: b._id }, { $set: updates });
      }
    }
  }

  console.log('\n=== BASE64 MIGRATION SUMMARY ===');
  console.table(stats);
  await mongoose.disconnect();
}

run().catch((err) => {
  console.error('[Base64 Migration Error]', err);
  process.exit(1);
});
