import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { validate } from '../../middleware/validate.js';
import { formLimiter } from '../../middleware/rateLimit.js';
import { optionalAuth } from '../../middleware/auth.js';
import { asyncHandler, created, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { BuyRequirement } from '../../models/BuyRequirement.js';
import { Enquiry } from '../../models/Enquiry.js';
import { Product } from '../../models/Product.js';
import { SellerProfile } from '../../models/SellerProfile.js';
import { Category } from '../../models/Category.js';
import { ContactRequest, NewsletterSubscriber } from '../../models/Content.js';
import { alertAdmins, notifyUsers, siteLink } from '../../services/notify.js';
import { checkPincode } from '../../services/geo.js';

export const formsRouter = Router();

const phone = z.string().trim().regex(/^[6-9]\d{9}$/, 'Enter a valid 10-digit Indian mobile number');
const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);
const name = z.string().trim().min(2, 'Name is too short').max(120);
/** Honeypot: real users never see or fill this field. */
const honeypot = z.string().max(0, 'Spam detected').optional();
const objectId = z.string().refine((v) => mongoose.isValidObjectId(v), 'Invalid id');

const meta = (req) => ({ ip: req.ip, userAgent: req.get('user-agent')?.slice(0, 300) });

const requirementSchema = z.object({
  title: z.string().trim().min(3, 'Tell us what product or service you need').max(160),
  categoryId: objectId.optional(),
  name,
  phone,
  email: email.optional().or(z.literal('')),
  quantity: z.coerce.number().int().min(1).max(1_000_000),
  unit: z.string().trim().max(30).default('Piece'),
  state: z.string().trim().min(2, 'Select a state').max(60),
  city: z.string().trim().min(2, 'Select a city').max(80),
  pincode: z.string().trim().regex(/^[1-9]\d{5}$/, 'Enter a valid 6-digit PIN code').optional().or(z.literal('')),
  message: z.string().trim().max(2000).optional().or(z.literal('')),
  source: z.enum(['home-form', 'wizard', 'product-page']).default('home-form'),
  website: honeypot,
});

/**
 * Public RFQ intake. Guest submissions are stored as unverified + pending moderation;
 * OTP verification and seller matching are attached in Milestones 4–5.
 */
formsRouter.post(
  '/requirements',
  formLimiter,
  optionalAuth,
  validate(requirementSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    if (b.categoryId && !(await Category.exists({ _id: b.categoryId }))) throw ApiError.badRequest('Unknown category');

    // Idempotency: identical requirement from the same phone within 10 minutes returns the original.
    const recent = await BuyRequirement.findOne({
      'contact.phone': b.phone,
      title: b.title,
      createdAt: { $gte: new Date(Date.now() - 10 * 60_000) },
    }).lean();
    if (recent) return ok(res, { id: recent._id, duplicate: true });

    const doc = await BuyRequirement.create({
      buyerId: req.user?._id,
      contactVerified: !!(req.user?.phoneVerifiedAt && req.user.phone === b.phone),
      title: b.title,
      categoryId: b.categoryId,
      contact: { name: b.name, phone: b.phone, email: b.email || undefined },
      quantity: b.quantity,
      unit: b.unit,
      state: b.state,
      city: b.city,
      pincode: checkPincode(b.pincode, b.state),
      message: b.message || undefined,
      source: b.source,
      expiresAt: new Date(Date.now() + 30 * 24 * 3600_000),
      meta: meta(req),
    });
    created(res, { id: doc._id, moderationStatus: doc.moderationStatus });
    alertAdmins({
      subject: `New buy requirement: ${b.title}`,
      heading: 'New buy requirement (needs review)',
      intro: 'Approve it in the admin panel to share it with matching suppliers.',
      rows: [['Requirement', b.title], ['Quantity', `${b.quantity} ${b.unit}`], ['Location', `${b.city}, ${b.state}`], ['Buyer', `${b.name} · +91 ${b.phone}`]],
      path: '/admin/requirements',
    });
  }),
);

const enquirySchema = z.object({
  productId: objectId.optional(),
  sellerSlug: z.string().regex(/^[a-z0-9-]{1,100}$/).optional(),
  name,
  phone,
  email: email.optional().or(z.literal('')),
  quantity: z.coerce.number().int().min(1).max(1_000_000).optional(),
  message: z.string().trim().min(10, 'Please describe your requirement (min 10 characters)').max(2000),
  website: honeypot,
}).refine((v) => v.productId || v.sellerSlug, { message: 'productId or sellerSlug is required' });

formsRouter.post(
  '/enquiries',
  formLimiter,
  optionalAuth,
  validate(enquirySchema),
  asyncHandler(async (req, res) => {
    const b = req.body;
    let sellerId;
    let productId;
    let productTitle;
    if (b.productId) {
      const product = await Product.findOne({ _id: b.productId, status: 'published' }).select('sellerId title').lean();
      if (!product) throw ApiError.notFound('Product not found');
      sellerId = product.sellerId;
      productId = product._id;
      productTitle = product.title;
    } else {
      const seller = await SellerProfile.findOne({ slug: b.sellerSlug, status: 'active' }).select('_id').lean();
      if (!seller) throw ApiError.notFound('Supplier not found');
      sellerId = seller._id;
    }
    const doc = await Enquiry.create({
      buyerId: req.user?._id,
      sellerId,
      productId,
      contact: { name: b.name, phone: b.phone, email: b.email || undefined },
      quantity: b.quantity,
      message: b.message,
      meta: meta(req),
    });
    created(res, { id: doc._id });
    const seller = await SellerProfile.findById(sellerId).select('userId publicName isDemo').lean();
    if (seller?.isDemo) {
      // Starter-catalogue listings have no real seller inbox: the ZorinMart team handles the lead.
      alertAdmins({
        subject: `Buyer enquiry${productTitle ? `: ${productTitle}` : ''} (catalogue listing)`,
        heading: 'Buyer enquiry on a catalogue listing — please follow up',
        intro: `Listed under "${seller.publicName}". Source this for the buyer from a registered supplier.`,
        rows: [['Buyer', b.name], ['Mobile', `+91 ${b.phone}`], ...(b.email ? [['Email', b.email]] : []), ...(productTitle ? [['Product', productTitle]] : []), ...(b.quantity ? [['Quantity', String(b.quantity)]] : []), ['Message', b.message]],
        path: '/admin/enquiries',
      });
    }
    notifyUsers({
      userIds: [seller?.userId],
      type: 'enquiry',
      link: '/seller/enquiries',
      title: 'New enquiry received',
      body: `${b.name} enquired${productTitle ? ` about ${productTitle}` : ''}${b.quantity ? ` (qty ${b.quantity})` : ''}.`,
      mail: {
        subject: `New enquiry${productTitle ? `: ${productTitle}` : ''}`,
        intro: 'A buyer contacted you on ZorinMart. Reply quickly — fast responses win more deals.',
        rows: [['Buyer', b.name], ['Mobile', `+91 ${b.phone}`], ...(b.email ? [['Email', b.email]] : []), ...(productTitle ? [['Product', productTitle]] : []), ...(b.quantity ? [['Quantity', String(b.quantity)]] : []), ['Message', b.message]],
        cta: { label: 'Open enquiry inbox', href: siteLink('/seller/enquiries') },
      },
    });
  }),
);

const contactSchema = z.object({
  name,
  email,
  phone: phone.optional().or(z.literal('')),
  subject: z.string().trim().max(160).optional(),
  topic: z.enum(['general', 'advertise', 'logistics', 'loans', 'services', 'support']).default('general'),
  message: z.string().trim().min(10, 'Message is too short').max(3000),
  website: honeypot,
});

formsRouter.post(
  '/contact',
  formLimiter,
  validate(contactSchema),
  asyncHandler(async (req, res) => {
    const { website: _hp, ...data } = req.body;
    const doc = await ContactRequest.create({ ...data, phone: data.phone || undefined, meta: meta(req) });
    created(res, { id: doc._id });
    alertAdmins({
      subject: `New ${data.topic} request: ${data.subject || data.name}`,
      heading: `New ${data.topic} request`,
      intro: 'Submitted from the website or app.',
      rows: [['Name', data.name], ['Email', data.email], ...(data.phone ? [['Mobile', `+91 ${data.phone}`]] : []), ...(data.subject ? [['Subject', data.subject]] : []), ['Message', data.message]],
      path: '/admin/contacts',
    });
  }),
);

formsRouter.post(
  '/newsletter',
  formLimiter,
  validate(z.object({ email, website: honeypot })),
  asyncHandler(async (req, res) => {
    await NewsletterSubscriber.updateOne(
      { email: req.body.email },
      { $set: { status: 'subscribed' } },
      { upsert: true },
    );
    ok(res, { subscribed: true });
  }),
);
