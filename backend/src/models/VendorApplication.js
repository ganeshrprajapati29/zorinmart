import mongoose from 'mongoose';

/** "Become a Vendor" categories (client sheet, Oct 2026). The frontend form config uses the same keys. */
export const VENDOR_CATEGORIES = {
  'ev-2w': 'EV 2-Wheeler (Imported / Indian Made Brand)',
  'ev-batteries': 'EV Batteries',
  'spare-parts': 'EV 2-Wheeler Spare Parts',
  'e-rickshaw': 'E-Rickshaw, L5 Cargo & Passenger',
  'ckd-container': 'OEM Manufacturing & CKD Container EV Scooter',
  'chargers-solar': 'EV Charger & Solar',
  banking: 'Banking & Finance',
  logistics: 'Logistics & Transport',
  'digital-marketing': 'Digital Marketing',
  legal: 'Legal Services',
  'dealer-network': 'Dealer Network',
  accessories: 'Accessories & Gift Articles',
};
export const VENDOR_STATUSES = ['new', 'in_review', 'approved', 'rejected'];
export const VENDOR_PLANS = { 'vendor-monthly': 'Vendor membership — ₹999/month', 'dealer-monthly': 'Dealer membership — ₹499/month' };

const person = { _id: false, name: String, mobile: String, email: String };
const place = { _id: false, state: String, city: String, address: String, mapLink: String };
const Mixed = mongoose.Schema.Types.Mixed;

const vendorApplicationSchema = new mongoose.Schema(
  {
    reference: { type: String, unique: true },
    category: { type: String, enum: Object.keys(VENDOR_CATEGORIES), required: true }, // primary = categories[0]
    categories: [{ type: String, enum: Object.keys(VENDOR_CATEGORIES) }], // everything the vendor sells / offers
    subCategories: [String],
    otherCategory: String,
    origin: { type: String, enum: ['indian', 'imported', 'both', null] },
    registrationType: String,
    company: {
      name: { type: String, required: true },
      brandName: String,
      establishedYear: Number,
      profile: String,
      website: String,
      gstNumber: String,
    },
    contactPerson: { ...person, designation: String, whatsapp: String },
    team: { md: person, sales: person, service: person },
    pickupFacility: String,
    financerAvailable: Boolean,
    headOffice: place,
    factory: { ...place, capacity: String },
    serviceArea: String,
    serviceStates: [String],
    documents: [{ _id: false, type: { type: String }, label: String, fileId: String, name: String, size: Number, contentType: String }],
    products: [Mixed],
    items: [{ _id: false, group: String, name: String, moq: Number, price: Number, unit: String, note: String }],
    details: Mixed,
    notes: String,
    plan: { type: String, enum: Object.keys(VENDOR_PLANS) },
    businessType: { type: String, enum: ['oem', 'manufacturer', 'dealer', 'distributor', 'importer', 'trader', 'service'] }, // chosen by the vendor at sign-up
    profileDisplay: Mixed, // what the vendor wants dealers to see on its public page (services/storefront.js)
    status: { type: String, enum: VENDOR_STATUSES, default: 'new' },
    adminNote: String,
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerProfile' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    reviewedAt: Date,
    meta: { ip: String, userAgent: String },
  },
  { timestamps: true },
);
vendorApplicationSchema.index({ status: 1, createdAt: -1 });
vendorApplicationSchema.index({ category: 1, createdAt: -1 });
vendorApplicationSchema.index({ categories: 1, createdAt: -1 });
vendorApplicationSchema.index({ 'company.name': 'text', 'company.brandName': 'text', 'contactPerson.name': 'text', 'contactPerson.email': 'text' });

export const VendorApplication = mongoose.model('VendorApplication', vendorApplicationSchema);
