import { Router } from 'express';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { authenticate, authorize, optionalAuth } from '../../middleware/auth.js';
import { formLimiter } from '../../middleware/rateLimit.js';
import { asyncHandler, assertObjectId, created, ok, pageMeta, parsePagination } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { DeviceToken, LoanEnquiry, Notification, TransportRequest } from '../../models/Engagement.js';
import { alertAdmins, notifyUsers } from '../../services/notify.js';
import { imageUpload, storeImage } from '../../services/uploads.js';
import { getFormOptions, optionLabel } from '../../services/formOptions.js';
import { anonymiseUser } from '../../services/accounts.js';
import { checkPincode } from '../../services/geo.js';

export const engagementRouter = Router();

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const name = z.string().trim().min(2, 'Enter your name').max(120);
const place = z.string().trim().min(2).max(80);
const pin = z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code').optional().or(z.literal(''));
const honeypot = z.string().max(0).optional();
const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });
const pageQuery = z.object({ page: z.coerce.number().int().positive().optional(), limit: z.coerce.number().int().positive().max(50).optional() });

// Loan purposes and load types are admin-editable (services/formOptions.js); keys are checked against the live list.
const optionKey = z.string().trim().min(1).max(60);
async function assertOption(list, key, message) {
  const options = await getFormOptions();
  if (!options[list].some((o) => o.key === key)) throw new ApiError(400, message, 'VALIDATION_ERROR', [{ path: list === 'loanPurposes' ? 'purpose' : 'loadType', message }]);
  return options;
}

// ---------------- Push devices ----------------

engagementRouter.post(
  '/devices/push-token',
  optionalAuth,
  validate(z.object({ token: z.string().min(20).max(4096), platform: z.enum(['android', 'ios', 'web']).default('android') })),
  asyncHandler(async (req, res) => {
    // A token belongs to one device; re-registering moves it to the signed-in user (or back to guest).
    await DeviceToken.updateOne({ token: req.body.token }, { $set: { userId: req.user?._id ?? null, platform: req.body.platform, lastSeenAt: new Date() } }, { upsert: true });
    ok(res, { registered: true });
  }),
);

engagementRouter.delete(
  '/devices/push-token',
  validate(z.object({ token: z.string().min(20).max(4096) })),
  asyncHandler(async (req, res) => {
    await DeviceToken.deleteOne({ token: req.body.token });
    ok(res, { removed: true });
  }),
);

// ---------------- Notifications feed ----------------

engagementRouter.get(
  '/notifications',
  authenticate,
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 20 });
    const filter = { userId: req.user._id };
    const [items, total, unread] = await Promise.all([
      Notification.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).lean(),
      Notification.countDocuments(filter),
      Notification.countDocuments({ ...filter, readAt: null }),
    ]);
    ok(res, items, { ...pageMeta(p, total), unread });
  }),
);

engagementRouter.get('/notifications/unread-count', authenticate, asyncHandler(async (req, res) => ok(res, { unread: await Notification.countDocuments({ userId: req.user._id, readAt: null }) })));

engagementRouter.patch(
  '/notifications/:id/read',
  authenticate,
  asyncHandler(async (req, res) => {
    assertObjectId(req.params.id);
    await Notification.updateOne({ _id: req.params.id, userId: req.user._id, readAt: null }, { readAt: new Date() });
    ok(res, { read: true });
  }),
);

engagementRouter.post('/notifications/read-all', authenticate, asyncHandler(async (req, res) => {
  await Notification.updateMany({ userId: req.user._id, readAt: null }, { readAt: new Date() });
  ok(res, { read: true });
}));

// ---------------- EV loan enquiries ----------------

const loanSchema = z.object({
  name,
  phone,
  email: email.optional().or(z.literal('')),
  purpose: optionKey,
  amount: z.coerce.number().int().min(10_000, 'Minimum ₹10,000').max(1_000_000_000).optional(),
  businessName: z.string().trim().max(160).optional().or(z.literal('')),
  businessType: z.string().trim().max(60).optional().or(z.literal('')),
  city: place,
  state: place,
  pincode: pin,
  message: z.string().trim().max(2000).optional().or(z.literal('')),
  website: honeypot,
});

engagementRouter.post(
  '/loans/enquiries',
  formLimiter,
  optionalAuth,
  validate(loanSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    const options = await assertOption('loanPurposes', b.purpose, 'Choose a loan purpose');
    const doc = await LoanEnquiry.create({
      userId: req.user?._id,
      contact: { name: b.name, phone: b.phone, email: b.email || undefined },
      purpose: b.purpose,
      amountMinor: b.amount ? b.amount * 100 : undefined,
      businessName: b.businessName || undefined,
      businessType: b.businessType || undefined,
      city: b.city,
      state: b.state,
      pincode: checkPincode(b.pincode, b.state),
      message: b.message || undefined,
      meta: meta(req),
    });
    created(res, { id: doc._id, status: doc.status });
    alertAdmins({
      subject: `New EV loan enquiry — ${b.name}`,
      heading: 'New EV loan enquiry',
      intro: 'Contact the applicant and refer them to a partner lender.',
      rows: [['Name', b.name], ['Mobile', `+91 ${b.phone}`], ['Purpose', optionLabel(options, 'loanPurposes', b.purpose)], ...(b.amount ? [['Amount', `₹${b.amount.toLocaleString('en-IN')}`]] : []), ['Location', `${b.city}, ${b.state}${b.pincode ? ` - ${b.pincode}` : ''}`], ...(b.businessName ? [['Business', b.businessName]] : []), ...(b.message ? [['Message', b.message]] : [])],
      path: '/admin/loans',
    });
    if (req.user) notifyUsers({ userIds: [req.user._id], type: 'loan', link: '/account/loans', title: 'Loan enquiry received', body: 'Our finance desk will call you within one working day.' });
  }),
);

engagementRouter.get(
  '/loans/my-enquiries',
  authenticate,
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 10 });
    const filter = { $or: [{ userId: req.user._id }, ...(req.user.phoneVerifiedAt ? [{ userId: null, 'contact.phone': req.user.phone }] : [])] };
    const [items, total] = await Promise.all([LoanEnquiry.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).select('-meta').lean(), LoanEnquiry.countDocuments(filter)]);
    ok(res, items, pageMeta(p, total));
  }),
);

// ---------------- Logistics (truck booking requests) ----------------

const transportSchema = z.object({
  name,
  phone,
  email: email.optional().or(z.literal('')),
  pickupCity: place,
  pickupState: place,
  dropCity: place,
  dropState: place,
  pickupPincode: pin,
  dropPincode: pin,
  loadType: optionKey,
  quantity: z.string().trim().min(1, 'Enter quantity or weight').max(120),
  vehicleType: z.string().trim().max(60).optional().or(z.literal('')),
  preferredDate: z.coerce.date().optional(),
  message: z.string().trim().max(2000).optional().or(z.literal('')),
  website: honeypot,
});

engagementRouter.post(
  '/logistics/requests',
  formLimiter,
  optionalAuth,
  validate(transportSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    if (b.preferredDate && b.preferredDate < new Date(Date.now() - 24 * 3600_000)) throw ApiError.badRequest('Pickup date cannot be in the past');
    const options = await assertOption('loadTypes', b.loadType, 'Choose what you are shipping');
    const doc = await TransportRequest.create({
      userId: req.user?._id,
      contact: { name: b.name, phone: b.phone, email: b.email || undefined },
      pickup: { city: b.pickupCity, state: b.pickupState, pincode: checkPincode(b.pickupPincode, b.pickupState, 'Pickup') },
      drop: { city: b.dropCity, state: b.dropState, pincode: checkPincode(b.dropPincode, b.dropState, 'Drop') },
      loadType: b.loadType,
      quantity: b.quantity,
      vehicleType: b.vehicleType || undefined,
      preferredDate: b.preferredDate,
      message: b.message || undefined,
      meta: meta(req),
    });
    created(res, { id: doc._id, status: doc.status });
    alertAdmins({
      subject: `New truck booking request — ${b.pickupCity} → ${b.dropCity}`,
      heading: 'New truck booking request',
      intro: 'Check truck availability and send the customer a quote.',
      rows: [['Name', b.name], ['Mobile', `+91 ${b.phone}`], ['Route', `${b.pickupCity}, ${b.pickupState}${b.pickupPincode ? ` ${b.pickupPincode}` : ''} → ${b.dropCity}, ${b.dropState}${b.dropPincode ? ` ${b.dropPincode}` : ''}`], ['Load', optionLabel(options, 'loadTypes', b.loadType)], ['Quantity', b.quantity], ...(b.preferredDate ? [['Pickup date', b.preferredDate.toDateString()]] : []), ...(b.message ? [['Notes', b.message]] : [])],
      path: '/admin/logistics',
    });
    if (req.user) notifyUsers({ userIds: [req.user._id], type: 'logistics', link: '/account/logistics', title: 'Truck booking request received', body: `${b.pickupCity} → ${b.dropCity}. We will share a quote shortly.` });
  }),
);

engagementRouter.get(
  '/logistics/my-requests',
  authenticate,
  validate(pageQuery, 'query'),
  asyncHandler(async (req, res) => {
    const p = parsePagination(req.validatedQuery, { defaultLimit: 10 });
    const filter = { $or: [{ userId: req.user._id }, ...(req.user.phoneVerifiedAt ? [{ userId: null, 'contact.phone': req.user.phone }] : [])] };
    const [items, total] = await Promise.all([TransportRequest.find(filter).sort({ createdAt: -1 }).skip(p.skip).limit(p.limit).select('-meta').lean(), TransportRequest.countDocuments(filter)]);
    ok(res, items, pageMeta(p, total));
  }),
);

// ---------------- Uploads (sellers and admins) ----------------

engagementRouter.post(
  '/uploads/images',
  authenticate,
  authorize('seller', 'admin'),
  imageUpload.array('images', 6),
  asyncHandler(async (req, res) => {
    if (!req.files?.length) throw ApiError.badRequest('Attach at least one image');
    const urls = [];
    for (const f of req.files) urls.push(await storeImage(f.buffer));
    created(res, { urls });
  }),
);

// ---------------- Account deletion (Play Store / App Store requirement) ----------------

engagementRouter.delete(
  '/account',
  authenticate,
  validate(z.object({ confirm: z.literal('DELETE', { message: 'Type DELETE to confirm' }) })),
  asyncHandler(async (req, res) => {
    const user = req.user;
    if (user.roles.includes('superadmin') || user.staff?.roleKey) throw ApiError.forbidden('Admin team accounts are removed by a super admin, not from here');
    await anonymiseUser(user);
    ok(res, { deleted: true });
  }),
);
