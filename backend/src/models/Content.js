import mongoose from 'mongoose';

const regionSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true },
    image: String,
    imageCredit: String,
    imageCreditUrl: String,
    tagline: String,
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Region = mongoose.model('Region', regionSchema);

const contactRequestSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, maxlength: 120 },
    email: { type: String, required: true, lowercase: true },
    phone: String,
    subject: { type: String, maxlength: 160 },
    topic: { type: String, enum: ['general', 'advertise', 'logistics', 'loans', 'services', 'support'], default: 'general' },
    message: { type: String, required: true, maxlength: 3000 },
    status: { type: String, enum: ['new', 'in_progress', 'resolved'], default: 'new' },
    meta: { ip: String, userAgent: String },
  },
  { timestamps: true },
);
export const ContactRequest = mongoose.model('ContactRequest', contactRequestSchema);

const newsletterSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    status: { type: String, enum: ['subscribed', 'unsubscribed'], default: 'subscribed' },
  },
  { timestamps: true },
);
export const NewsletterSubscriber = mongoose.model('NewsletterSubscriber', newsletterSchema);

const faqSchema = new mongoose.Schema(
  {
    question: { type: String, required: true },
    answer: { type: String, required: true },
    group: { type: String, default: 'General' },
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const Faq = mongoose.model('Faq', faqSchema);

const cmsPageSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true },
    title: { type: String, required: true },
    summary: String,
    sections: [{ _id: false, heading: String, body: String }],
    seo: { title: String, description: String },
    isPublished: { type: Boolean, default: true },
  },
  { timestamps: true },
);
export const CmsPage = mongoose.model('CmsPage', cmsPageSchema);

/** Key/value configuration documents (homepage copy, footer, site contact). */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true },
    value: { type: mongoose.Schema.Types.Mixed, required: true },
  },
  { timestamps: true },
);
export const Setting = mongoose.model('Setting', settingSchema);

const planSchema = new mongoose.Schema(
  {
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    audience: { type: String, enum: ['all', 'buyer', 'seller', 'logistics', 'provider'], default: 'seller' },
    isDefault: { type: Boolean, default: false },
    tagline: String,
    priceMinor: { type: Number, required: true, min: 0 },
    currency: { type: String, default: 'INR' },
    taxPercent: { type: Number, default: 18 },
    durationDays: { type: Number, required: true },
    trialDays: { type: Number, default: 0, min: 0, max: 90 },
    leadQuota: { quantity: Number, period: { type: String, enum: ['week', 'month', 'term'] } },
    freeLeads: { type: Number, default: 0, min: 0, max: 100000 },
    listingLimit: Number,
    features: [String],
    highlighted: { type: Boolean, default: false },
    isProvisional: { type: Boolean, default: true }, // prices pending client approval
    sortOrder: { type: Number, default: 0 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true },
);
planSchema.index({ audience: 1 }, { unique: true, partialFilterExpression: { isDefault: true, isActive: true } });
export const Plan = mongoose.model('Plan', planSchema);
