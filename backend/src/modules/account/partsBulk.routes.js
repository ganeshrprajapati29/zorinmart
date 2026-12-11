import { Router } from 'express';
import multer from 'multer';
import { can } from '../../middleware/adminAuth.js';
import { asyncHandler, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { alertAdmins } from '../../services/notify.js';
import { createParts, partsTemplate, planParts, readPartsSheet } from '../../services/sparePartsBulk.js';
import { readPackingList } from '../../services/packingList.js';
import { validate } from '../../middleware/validate.js';
import { getListingForms, listingFormsSchema, saveListingForms } from '../../services/listingForms.js';

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1, fields: 10 } });
const fileUpload = (req, res, next) => upload.single('file')(req, res, (err) => next(err instanceof multer.MulterError ? ApiError.badRequest('Upload one Excel (.xlsx) file, up to 25 MB') : err));
const isId = (v) => /^[a-f\d]{24}$/i.test(String(v || ''));

const sendTemplate = asyncHandler(async (_req, res) => {
  res.attachment('zorinmart-spare-parts-template.xlsx').type('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet').send(Buffer.from(await partsTemplate()));
});

/** Shared preview / commit flow for sellers and admins. */
async function runBulk(req, res, seller, status) {
  if (!req.file || !/\.xlsx$/i.test(req.file.originalname)) throw ApiError.badRequest('Upload an Excel (.xlsx) file. A PDF price list must first be saved as Excel.');
  if (!['preview', 'commit'].includes(req.body.mode)) throw ApiError.badRequest('Choose preview or commit');
  if (!isId(req.body.categoryId)) throw ApiError.badRequest('Choose a category');
  if (req.body.subcategoryId && !isId(req.body.subcategoryId)) throw ApiError.badRequest('Choose a valid sub-category');
  const rows = await readPartsSheet(req.file.buffer);
  const opts = { seller, categoryId: req.body.categoryId, subcategoryId: req.body.subcategoryId || '', titlePrefix: String(req.body.titlePrefix || '').slice(0, 60), placeholder: req.body.placeholder === 'true' };
  const { plan, errors, duplicates, total } = await planParts(rows, opts);
  const summary = { total, valid: plan.length, duplicates, invalid: errors.length, errors, withPhoto: plan.filter((r) => r.image).length, preview: plan.slice(0, 50).map((r) => ({ row: r.row, title: r.title, price: r.price, basePrice: r.basePrice, gst: r.gst, moq: r.moq, hasImage: !!r.image })) };
  if (req.body.mode === 'preview') return ok(res, summary);
  if (errors.length && req.body.skipInvalid !== 'true') throw ApiError.badRequest('Fix the rows with problems or choose to skip them', errors);
  const result = await createParts(plan, { seller, categoryId: req.body.categoryId, status });
  return ok(res, { ...summary, created: result.created.length, items: result.created, errors: [...errors, ...result.errors] });
}

/** Seller Centre → Products → Bulk upload spare parts. Listings are submitted for admin review. */
export const sellerPartsRouter = Router();
sellerPartsRouter.get('/products/bulk-template', sendTemplate);
sellerPartsRouter.post('/products/bulk', fileUpload, asyncHandler(async (req, res) => {
  const seller = await SellerProfile.findOne({ userId: req.user._id }).lean();
  if (!seller) throw new ApiError(409, 'Complete your business profile first', 'ONBOARDING_REQUIRED');
  if (seller.status !== 'active') throw ApiError.forbidden('Your seller account is not active');
  await runBulk(req, res, seller, 'submitted');
  if (req.body.mode === 'commit' && res.statusCode === 200) {
    alertAdmins({ subject: `Bulk spare parts submitted by ${seller.publicName}`, heading: 'Products awaiting approval', rows: [['Seller', seller.publicName]], path: '/admin/products?status=submitted' });
  }
}));

/** Admin → Products → bulk spare parts for a chosen seller. Listings are published directly. */
export const adminPartsRouter = Router();
adminPartsRouter.get('/products/bulk-parts-template', can('catalog.manage'), sendTemplate);
adminPartsRouter.post('/products/bulk-parts', can('catalog.manage'), fileUpload, asyncHandler(async (req, res) => {
  if (!isId(req.body.sellerId)) throw ApiError.badRequest('Choose the seller');
  const seller = await SellerProfile.findOne({ _id: req.body.sellerId, status: 'active' }).lean();
  if (!seller) throw ApiError.badRequest('Choose an active seller');
  await runBulk(req, res, seller, 'published');
}));

/** CKD packing list Excel → rows for the listing editor (nothing is stored until the product is saved). */
const packingUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 10 * 1024 * 1024, files: 1, fields: 2 } });
const parsePacking = [
  (req, res, next) => packingUpload.single('file')(req, res, (err) => next(err instanceof multer.MulterError ? ApiError.badRequest('Upload one Excel (.xlsx) file, up to 10 MB') : err)),
  asyncHandler(async (req, res) => {
    if (!req.file || !/\.xlsx$/i.test(req.file.originalname)) throw ApiError.badRequest('Upload the packing list as an Excel (.xlsx) file');
    ok(res, await readPackingList(req.file.buffer));
  }),
];
sellerPartsRouter.post('/products/packing-list', ...parsePacking);
adminPartsRouter.post('/products/packing-list', can('catalog.manage'), ...parsePacking);

/** Admin → Product form fields: hide / require built-in fields and add extra ones per listing form. */
adminPartsRouter.get('/listing-form-config', can('catalog.manage'), asyncHandler(async (_req, res) => ok(res, await getListingForms())));
adminPartsRouter.put('/listing-form-config', can('catalog.manage'), validate(listingFormsSchema), asyncHandler(async (req, res) => {
  try { ok(res, await saveListingForms(req.body)); } catch (err) { if (err.status === 400) throw ApiError.badRequest(err.message); throw err; }
}));
