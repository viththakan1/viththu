import express from 'express';
import multer from 'multer';
import sharp from 'sharp';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { authenticate, requireRole } from '../utils/auth.js';

const router = express.Router();
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ALLOWED_FOLDERS = new Set(['products', 'brands', 'banners', 'categories']);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    if (file.mimetype && file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'));
    }
  }
});

const toSafeSlug = (raw = '') =>
  String(raw)
    .toLowerCase()
    .trim()
    .replace(/\.[^.]+$/, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80) || 'image';

router.post(
  '/',
  authenticate,
  requireRole('admin', 'superadmin', 'vendor'),
  upload.single('image'),
  async (req, res) => {
    try {
      if (!req.file || !req.file.buffer) {
        return res.status(400).json({ error: 'No image file provided' });
      }

      const rawFolder = String(req.body?.folder || 'products').toLowerCase().trim();
      const folder = ALLOWED_FOLDERS.has(rawFolder) ? rawFolder : 'products';
      const baseSlug = toSafeSlug(req.body?.slug || req.file.originalname || 'asset');
      const suffix = crypto.randomBytes(3).toString('hex');
      const filename = `${baseSlug}-${suffix}.webp`;

      const webpBuffer = await sharp(req.file.buffer, { failOn: 'none' })
        .rotate()
        .resize(1600, 1600, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 86 })
        .toBuffer();

      const publicDir = path.resolve(__dirname, '../../client/public/images', folder);
      fs.mkdirSync(publicDir, { recursive: true });
      fs.writeFileSync(path.join(publicDir, filename), webpBuffer);

      const distRoot = path.resolve(__dirname, '../../client/dist');
      if (fs.existsSync(distRoot)) {
        const distImagesDir = path.join(distRoot, 'images', folder);
        fs.mkdirSync(distImagesDir, { recursive: true });
        fs.writeFileSync(path.join(distImagesDir, filename), webpBuffer);
      }

      const url = `/images/${folder}/${filename}`;
      return res.status(201).json({
        url,
        absoluteUrl: `https://haveitall.lk${url}`,
        filename,
        size: webpBuffer.length
      });
    } catch (err) {
      console.error('[Upload Error]:', err.message);
      return res.status(500).json({ error: err.message || 'Image upload failed' });
    }
  }
);

export default router;
