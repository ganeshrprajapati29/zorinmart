import mongoose from 'mongoose';
import multer from 'multer';
import sharp from 'sharp';
import { ApiError } from '../utils/ApiError.js';

/**
 * Private document store (GridFS) for KYC files — GST/PAN certificates, licences, brochures.
 * Never written under UPLOAD_DIR, so Nginx can't serve them; only admins can download them.
 */
const BUCKET = 'vendorDocs';
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: BUCKET });
const filesColl = () => mongoose.connection.db.collection(`${BUCKET}.files`);

const MAX_BYTES = 10 * 1024 * 1024;
export const docUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_BYTES, files: 1 },
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|heic|heif)$/.test(file.mimetype) || file.mimetype === 'application/pdf') return cb(null, true);
    cb(new ApiError(400, 'Upload a PDF or an image (JPG, PNG, WEBP)', 'UNSUPPORTED_FILE'));
  },
});

const safeName = (n) => String(n || 'document').replace(/[^\w.\- ]+/g, '_').slice(0, 120);

/** Validates and stores one uploaded file. Images are re-encoded (strips EXIF/scripts); PDFs are magic-byte checked. */
export async function storePrivateFile(file, { ip } = {}) {
  if (!file) throw ApiError.badRequest('Choose a file to upload');
  let buffer = file.buffer;
  let contentType = file.mimetype;
  let filename = safeName(file.originalname);
  if (contentType === 'application/pdf') {
    if (buffer.subarray(0, 5).toString('latin1') !== '%PDF-') throw new ApiError(400, 'This file is not a valid PDF', 'INVALID_FILE');
  } else {
    try {
      buffer = await sharp(buffer, { failOn: 'error' }).rotate().resize(2400, 2400, { fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 85 }).toBuffer();
    } catch {
      throw new ApiError(400, 'This file is not a valid image', 'INVALID_IMAGE');
    }
    contentType = 'image/jpeg';
    filename = filename.replace(/\.[^.]+$/, '') + '.jpg';
  }
  // Opportunistic cleanup of files from forms that were never submitted.
  purgeUnclaimed().catch(() => {});
  const id = new mongoose.Types.ObjectId();
  await new Promise((resolve, reject) => {
    const up = bucket().openUploadStreamWithId(id, filename, { metadata: { contentType, claimed: false, ip } });
    up.on('finish', resolve).on('error', reject);
    up.end(buffer);
  });
  return { fileId: String(id), name: filename, size: buffer.length, contentType };
}

/** Marks files as belonging to an application; returns the ids that actually exist and were unclaimed. */
export async function claimFiles(ids, applicationId) {
  const objectIds = ids.filter((i) => mongoose.isValidObjectId(i)).map((i) => new mongoose.Types.ObjectId(i));
  if (!objectIds.length) return [];
  const found = await filesColl().find({ _id: { $in: objectIds }, 'metadata.claimed': false }).project({ _id: 1 }).toArray();
  const ok = found.map((f) => f._id);
  if (ok.length) await filesColl().updateMany({ _id: { $in: ok } }, { $set: { 'metadata.claimed': true, 'metadata.applicationId': applicationId } });
  return ok.map(String);
}

export async function deleteFiles(ids) {
  for (const id of ids) {
    if (!mongoose.isValidObjectId(id)) continue;
    try {
      await bucket().delete(new mongoose.Types.ObjectId(id));
    } catch {
      // already gone
    }
  }
}

/** Streams a stored file to the response (admin download). */
export async function streamFile(id, res) {
  if (!mongoose.isValidObjectId(id)) throw ApiError.notFound('File not found');
  const _id = new mongoose.Types.ObjectId(id);
  const file = await filesColl().findOne({ _id });
  if (!file) throw ApiError.notFound('File not found');
  res.set({
    'Content-Type': file.metadata?.contentType || 'application/octet-stream',
    'Content-Length': String(file.length),
    'Content-Disposition': `inline; filename="${safeName(file.filename)}"`,
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  await new Promise((resolve, reject) => {
    bucket().openDownloadStream(_id).on('error', reject).on('end', resolve).pipe(res);
  });
}

async function purgeUnclaimed() {
  const old = await filesColl().find({ 'metadata.claimed': false, uploadDate: { $lt: new Date(Date.now() - 24 * 3600_000) } }).project({ _id: 1 }).limit(200).toArray();
  await deleteFiles(old.map((f) => String(f._id)));
}
