import mongoose from 'mongoose';

const enquirySchema = new mongoose.Schema(
  {
    buyerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    contact: { name: String, phone: String, email: String },
    sellerId: { type: mongoose.Schema.Types.ObjectId, ref: 'SellerProfile', required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product' },
    quantity: Number,
    message: { type: String, required: true, maxlength: 2000 },
    status: { type: String, enum: ['new', 'read', 'replied', 'quoted', 'closed', 'spam'], default: 'new' },
    // 'order' = Place order request from the product page (Nov 2026); the buyer gets the seller's company details.
    kind: { type: String, enum: ['enquiry', 'order'], default: 'enquiry' },
    order: { optionKey: String, optionLabel: String, unitPriceMinor: Number, currency: String, address: { type: String, maxlength: 400 } },
    meta: { ip: String, userAgent: String },
  },
  { timestamps: true },
);

enquirySchema.index({ sellerId: 1, createdAt: -1 });
enquirySchema.index({ buyerId: 1, createdAt: -1 });

export const Enquiry = mongoose.model('Enquiry', enquirySchema);
