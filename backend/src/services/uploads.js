import { mkdir, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import multer from 'multer';
import sharp from 'sharp';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export const uploadRoot = resolve(env.UPLOAD_DIR);

/** In-memory multipart parser for up to 6 images of 8 MB each (re-encoded below, so the original is never stored). */
export const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024, files: 6 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|heic|heif|avif)$/.test(file.mimetype)) return cb(null, true);
    cb(new ApiError(400, 'Only JPG, PNG, WEBP or HEIC images are allowed', 'UNSUPPORTED_FILE'));
  },
});

/**
 * Re-encodes an uploaded image to WebP (max 1600px, EXIF stripped, auto-rotated) and stores it under
 * UPLOAD_DIR/<yyyy>/<mm>/. Returns the public URL path served at /uploads/...
 */
export async function storeImage(buffer, { maxSize = 1600 } = {}) {
  let output;
  try {
    output = await sharp(buffer, { failOn: 'error' }).rotate().resize(maxSize, maxSize, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 82 }).toBuffer();
  } catch {
    throw new ApiError(400, 'This file is not a valid image', 'INVALID_IMAGE');
  }
  const now = new Date();
  const dir = join(String(now.getUTCFullYear()), String(now.getUTCMonth() + 1).padStart(2, '0'));
  const name = `${randomBytes(12).toString('hex')}.webp`;
  await mkdir(join(uploadRoot, dir), { recursive: true });
  await writeFile(join(uploadRoot, dir, name), output);
  return `/uploads/${dir.replaceAll('\\', '/')}/${name}`;
}

/** Stores an already-processed buffer under UPLOAD_DIR/<folder>/ and returns its public URL. */
export async function storeBuffer(buffer, folder, ext) {
  const name = `${randomBytes(10).toString('hex')}.${ext}`;
  await mkdir(join(uploadRoot, folder), { recursive: true });
  await writeFile(join(uploadRoot, folder, name), buffer);
  return `/uploads/${folder}/${name}`;
}
