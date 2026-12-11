import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { fileLimiter, formLimiter } from '../../middleware/rateLimit.js';
import { optionalAuth } from '../../middleware/auth.js';
import { asyncHandler, created } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { VENDOR_CATEGORIES, VENDOR_PLANS, VendorApplication } from '../../models/VendorApplication.js';
import { claimFiles, docUpload, storePrivateFile } from '../../services/privateFiles.js';
import { email as mailer, emailLayout } from '../../integrations/messaging.js';
import { alertAdmins } from '../../services/notify.js';
import { displaySchema, normalizeDisplay } from '../../services/storefront.js';

export const vendorRouter = Router();

const s = (max) => z.string().trim().max(max).optional().or(z.literal(''));
const num = z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().min(0).max(1e10).optional());
const mobile = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit mobile number');
const optMobile = mobile.optional().or(z.literal(''));
const mail = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const optMail = mail.optional().or(z.literal(''));
const person = z.object({ name: s(120), mobile: optMobile, email: optMail }).optional();
const place = z.object({ state: s(60), city: s(80), address: s(400), mapLink: z.string().trim().url().max(500).optional().or(z.literal('')) }).optional();
const scalar = z.union([z.string().trim().max(500), z.number(), z.boolean()]);

export const vendorApplicationSchema = z.object({
  // Several categories may be chosen; `category` (older clients) is accepted as a single choice.
  category: z.enum(Object.keys(VENDOR_CATEGORIES)).optional(),
  categories: z.array(z.enum(Object.keys(VENDOR_CATEGORIES))).max(Object.keys(VENDOR_CATEGORIES).length).default([]),
  businessType: z.enum(['oem', 'manufacturer', 'dealer', 'distributor', 'importer', 'trader', 'service']).optional(),
  profileDisplay: displaySchema.optional(),
  subCategories: z.array(z.string().trim().min(1).max(80)).max(60).default([]),
  otherCategory: s(120),
  origin: z.enum(['indian', 'imported', 'both']).optional(),
  registrationType: s(80),
  company: z.object({
    name: z.string().trim().min(2, 'Enter the registered company name').max(160),
    brandName: s(120),
    establishedYear: z.preprocess((v) => (v === '' || v == null ? undefined : v), z.coerce.number().int().min(1900).max(new Date().getFullYear()).optional()),
    profile: s(3000),
    website: z.string().trim().url('Enter a full link, e.g. https://example.com').max(300).optional().or(z.literal('')),
    gstNumber: z.string().trim().toUpperCase().regex(/^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/, 'Enter a valid 15-character GSTIN').optional().or(z.literal('')),
  }),
  contactPerson: z.object({ name: z.string().trim().min(2, 'Enter your name').max(120), mobile, email: mail, designation: s(80), whatsapp: optMobile }),
  team: z.object({ md: person, sales: person, service: person }).default({}),
  pickupFacility: s(60),
  financerAvailable: z.boolean().optional(),
  headOffice: place,
  factory: z.object({ state: s(60), city: s(80), address: s(400), capacity: s(80) }).optional(),
  serviceArea: s(300),
  serviceStates: z.array(z.string().trim().max(60)).max(40).default([]),
  documents: z.array(z.object({ type: z.string().trim().min(1).max(60), label: s(120), fileId: z.string().trim().length(24), name: s(160), size: num, contentType: s(80) })).max(40).default([]),
  products: z.array(z.record(z.string().max(60), z.union([scalar, z.array(z.record(z.string().max(60), scalar)).max(40), z.record(z.string().max(60), scalar)]))).max(20).default([]),
  items: z.array(z.object({ group: s(80), name: z.string().trim().min(1).max(120), moq: num, price: num, unit: s(30), note: s(200) })).max(200).default([]),
  details: z.record(z.string().max(60), z.union([scalar, z.array(z.string().max(120)).max(60)])).optional(),
  notes: s(2000),
  plan: z.enum(Object.keys(VENDOR_PLANS)).default('vendor-monthly'),
  acceptTerms: z.literal(true, { message: 'Please accept the terms to submit' }),
  website: z.string().max(0, 'Spam detected').optional(),
});

/** Uploads one KYC/marketing document for an application (stored privately). */
vendorRouter.post(
  '/vendor-applications/files',
  fileLimiter,
  docUpload.single('file'),
  asyncHandler(async (req, res) => created(res, await storePrivateFile(req.file, { ip: req.ip }))),
);

vendorRouter.post(
  '/vendor-applications',
  formLimiter,
  optionalAuth,
  validate(vendorApplicationSchema),
  asyncHandler(async (req, res) => {
    // Old clients may still send catalogue fields; registration never stores them.
    const { acceptTerms: _a, website: _w, products: _p, items: _i, details: _d, notes: _n, ...b } = req.body;
    b.categories = [...new Set([...b.categories, ...(b.category ? [b.category] : [])])];
    if (!b.categories.length) throw ApiError.badRequest('Choose at least one business category');
    b.category = b.categories[0];
    b.profileDisplay = normalizeDisplay(b.profileDisplay);
    const reference = `GEK-V-${new Date().getFullYear().toString().slice(-2)}${randomBytes(3).toString('hex').toUpperCase()}`;
    const doc = new VendorApplication({ ...b, reference, userId: req.user?._id, meta: { ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) } });
    // Only files uploaded through our endpoint (and not yet used) are accepted.
    const valid = new Set(await claimFiles(b.documents.map((d) => d.fileId), doc._id));
    doc.documents = b.documents.filter((d) => valid.has(d.fileId));
    if (b.documents.length && !doc.documents.length) throw ApiError.badRequest('Your uploaded documents expired. Please upload them again.');
    await doc.save();
    created(res, { id: doc._id, reference });

    const category = doc.categories.map((k) => VENDOR_CATEGORIES[k]).join(', ');
    const planLabel = VENDOR_PLANS[doc.plan];
    alertAdmins({
      subject: `New vendor application: ${doc.company.name} (${category})`,
      heading: 'New "Become a Vendor" application',
      intro: 'Review the documents and verify the business from the admin panel.',
      rows: [['Reference', reference], ['Company', doc.company.name], ['Category', category], ['Contact', `${doc.contactPerson.name} · +91 ${doc.contactPerson.mobile}`], ['Email', doc.contactPerson.email], ['City', [doc.headOffice?.city, doc.headOffice?.state].filter(Boolean).join(', ') || '—'], ['Plan', planLabel], ['Documents', String(doc.documents.length)]],
      path: `/admin/vendor-applications?open=${doc._id}`,
    });
    mailer.send({
      to: doc.contactPerson.email,
      subject: `We received your ZorinMart vendor application (${reference})`,
      html: emailLayout({
        heading: `Thank you, ${doc.contactPerson.name}!`,
        intro: 'Your vendor application has been received. The ZorinMart team will verify your documents and call you within 1–2 working days. Your 15-day free trial starts once your account is activated.',
        rows: [['Reference', reference], ['Company', doc.company.name], ['Category', category], ['Plan', planLabel]],
        cta: { label: 'Visit ZorinMart', href: 'https://zorinmart.in' },
      }),
    }).catch(() => {});
  }),
);
