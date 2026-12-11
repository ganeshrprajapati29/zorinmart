import mongoose from 'mongoose';

const productSchema = new mongoose.Schema(
  {
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerProfile', required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', required: true },
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' },
    childCategoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'Category' }, // third level: main → sub → child
    productType: { type: String, trim: true, maxlength: 80 }, // e.g. Low speed / High speed, Passenger / Loader
    // Sellable variants (colour, battery, model …); each has its own price shown as a cart option.
    variants: [{ _id: false, name: { type: String, trim: true, maxlength: 120 }, sku: { type: String, trim: true, maxlength: 60 }, priceMinor: { type: Number, min: 0 }, moq: { type: Number, min: 1 }, warranty: { type: String, trim: true, maxlength: 120 }, images: [String] }],
    brandId: { type: mongoose.Schema.Types.ObjectId, ref: 'Brand' },
    title: { type: String, required: true, trim: true, maxlength: 160 },
    slug: { type: String, required: true, unique: true, lowercase: true },
    shortDescription: { type: String, maxlength: 300 },
    description: { type: String, maxlength: 8000 },
    specifications: [{ _id: false, label: String, value: String }],
    listingDetails: { type: mongoose.Schema.Types.Mixed },
    // credit/creditUrl: attribution for openly licensed photos (e.g. Wikimedia Commons, CC BY-SA).
    images: [{ _id: false, url: String, alt: String, credit: String, creditUrl: String }],
    representativeImages: { type: Boolean, default: false }, // photos illustrate the product type, not this exact unit
    priceMinor: { type: Number, min: 0 }, // integer paise; absent => "price on request"
    mrpMinor: { type: Number, min: 0 }, // optional list price (MRP) in paise; shown struck through with the % off
    stockQty: { type: Number, min: 0 }, // optional sellable stock; absent => not tracked
    currency: { type: String, default: 'INR' },
    priceUnit: { type: String, default: 'Piece' },
    moq: { type: Number, min: 1, default: 1 },
    moqUnit: { type: String, default: 'Piece' },
    location: { city: String, state: String, stateSlug: String },
    tags: [String],
    status: { type: String, enum: ['draft', 'submitted', 'published', 'rejected', 'archived'], default: 'draft' },
    moderationNote: { type: String, maxlength: 500 },
    isFeatured: { type: Boolean, default: false },
    views: { type: Number, default: 0 },
    isDemo: { type: Boolean, default: false },
    seo: { title: String, description: String },
  },
  { timestamps: true },
);

productSchema.index({ status: 1, categoryId: 1, createdAt: -1 });
productSchema.index({ status: 1, subcategoryId: 1 });
productSchema.index({ status: 1, childCategoryId: 1 });
productSchema.index({ status: 1, productType: 1 });
productSchema.index({ sellerId: 1, status: 1 });
productSchema.index({ 'location.stateSlug': 1, status: 1 });
productSchema.index({ status: 1, isFeatured: -1, createdAt: -1 });
productSchema.index(
  { title: 'text', shortDescription: 'text', tags: 'text' },
  { weights: { title: 10, tags: 5, shortDescription: 2 }, name: 'product_text' },
);

export const Product = mongoose.model('Product', productSchema);
