import mongoose from 'mongoose';

const sellerProfileSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    legalName: { type: String, required: true, trim: true, maxlength: 160 },
    publicName: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    businessType: {
      type: String,
      enum: ['manufacturer', 'oem', 'distributor', 'dealer', 'importer', 'trader', 'service'],
      default: 'manufacturer',
    },
    about: { type: String, maxlength: 4000 },
    logo: String,
    coverImage: String,
    gstin: { type: String, select: false }, // protected field; encryption at rest lands with KYC (Milestone 4)
    verificationStatus: { type: String, enum: ['unsubmitted', 'pending', 'verified', 'rejected'], default: 'unsubmitted' },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    stateSlug: { type: String, trim: true, lowercase: true },
    yearEstablished: Number,
    employeeRange: String,
    categoryIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    brandIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Brand' }],
    responseRate: { type: Number, min: 0, max: 100 },
    // ---- Storefront (supplier page) — see services/storefront.js ----
    vendorCategories: [String], // "Become a Vendor" category keys (several allowed)
    offerings: [String], // sub-categories / items the vendor deals in
    origin: String, // indian | imported | both
    contact: { phone: String, whatsapp: String, email: String, website: String },
    address: { line: String, mapLink: String },
    factory: { city: String, state: String, address: String, capacity: String },
    serviceArea: String,
    serviceStates: [String],
    team: { md: { name: String, mobile: String, email: String }, sales: { name: String, mobile: String, email: String }, service: { name: String, mobile: String, email: String } },
    gallery: [String],
    videos: [String],
    display: { type: mongoose.Schema.Types.Mixed, default: undefined }, // { products: true, phone: true, … }
    isDemo: { type: Boolean, default: false },
    status: { type: String, enum: ['active', 'suspended'], default: 'active' },
  },
  { timestamps: true },
);

sellerProfileSchema.index({ stateSlug: 1, status: 1 });
sellerProfileSchema.index({ publicName: 'text', about: 'text', city: 'text' });

export const SellerProfile = mongoose.model('SellerProfile', sellerProfileSchema);
