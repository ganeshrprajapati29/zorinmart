import mongoose from 'mongoose';

export const LEAD_FOR = ['', 'manufacturer', 'dealer'];
export const LEAD_SOURCES = ['', 'facebook', 'instagram', 'google', 'website', 'whatsapp', 'indiamart', 'tradeindia', 'other'];
export const LEAD_CRM_STATUSES = ['new', 'follow_up', 'in_progress', 'converted', 'not_interested', 'rejected'];

const buyRequirementSchema = new mongoose.Schema(
  {
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    contact: {
      name: { type: String, trim: true, maxlength: 120 },
      phone: { type: String, trim: true },
      email: { type: String, trim: true, lowercase: true },
    },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
    quantity: { type: Number, min: 1, required: true },
    unit: { type: String, default: 'Piece' },
    budgetMinor: Number,
    leadAudience: { type: String, enum: ['all', 'buyer', 'seller', 'logistics', 'provider'], default: 'seller' },
    importKey: String,
    state: String,
    city: String,
    pincode: String,
    message: { type: String, maxlength: 2000 },
    source: { type: String, enum: ['home-form', 'wizard', 'product-page', 'dashboard', 'facebook'], default: 'home-form' },
    soldCount: { type: Number, default: 0, min: 0 }, // Facebook leads: how many paid lead orders received it
    contactVerified: { type: Boolean, default: false },
    moderationStatus: { type: String, enum: ['pending', 'approved', 'rejected', 'spam'], default: 'pending' },
    status: { type: String, enum: ['open', 'quoted', 'closed', 'expired'], default: 'open' },
    expiresAt: Date,
    meta: { ip: String, userAgent: String },
    // Admin lead management (client "Lead System", Nov 2026).
    salutation: { type: String, trim: true, maxlength: 20 }, // Mr. / Ms. / Other — the "Title" column of the Excel format
    leadFor: { type: String, enum: LEAD_FOR, default: '' }, // manufacturer or dealer lead
    categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }], // all categories; categoryId stays the first one
    categoryOther: { type: String, trim: true, maxlength: 120 }, // category text that matched no catalogue category
    leadSource: { type: String, enum: LEAD_SOURCES, default: '' }, // where the contact came from
    pageLink: { type: String, trim: true, maxlength: 500 },
    leadDate: Date, // date in the uploaded sheet (the enquiry date), shown instead of the upload date
    crmStatus: { type: String, enum: LEAD_CRM_STATUSES, default: 'new' },
  },
  { timestamps: true },
);

buyRequirementSchema.index({ categoryId: 1, state: 1, createdAt: -1 });
buyRequirementSchema.index({ moderationStatus: 1, createdAt: -1 });
buyRequirementSchema.index({ buyerId: 1, createdAt: -1 });
buyRequirementSchema.index({ importKey: 1 }, { unique: true, sparse: true });
buyRequirementSchema.index({ source: 1, moderationStatus: 1, soldCount: 1, createdAt: -1 });
buyRequirementSchema.index({ moderationStatus: 1, status: 1, leadAudience: 1, createdAt: -1 });
buyRequirementSchema.index({ crmStatus: 1, createdAt: -1 });
buyRequirementSchema.index({ categoryIds: 1, createdAt: -1 });
buyRequirementSchema.index({ leadSource: 1, createdAt: -1 });

export const BuyRequirement = mongoose.model('BuyRequirement', buyRequirementSchema);
