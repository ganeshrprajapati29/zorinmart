import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/** One cart per signed-in account. Prices are never stored here — they are re-read from the listing. */
const cartSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, unique: true },
    items: [{
      productId: { type: ObjectId, ref: 'Product', required: true },
      optionKey: { type: String, required: true, maxlength: 300 },
      quantity: { type: Number, required: true, min: 1, max: 100000 },
      addedAt: { type: Date, default: Date.now },
    }],
  },
  { timestamps: true },
);
export const Cart = mongoose.model('Cart', cartSchema);

const addressSchema = new mongoose.Schema({
  name: String, phone: String, businessName: String, gstin: String,
  line1: String, line2: String, landmark: String, city: String, state: String, pincode: String,
}, { _id: false });

/**
 * One checkout = one payment. It creates one order per seller (like a marketplace basket).
 * Paid by UPI / bank transfer into the company account; an admin verifies the credit.
 */
const checkoutSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    buyerId: { type: ObjectId, ref: 'User', required: true },
    orderIds: [{ type: ObjectId, ref: 'Order' }],
    amountMinor: { type: Number, required: true, min: 1 },
    address: addressSchema,
    status: { type: String, enum: ['awaiting_payment', 'payment_submitted', 'paid', 'rejected', 'cancelled'], default: 'awaiting_payment' },
    payment: { method: { type: String, enum: ['upi', 'bank'] }, utr: String, payerName: String, paidAt: Date, submittedAt: Date },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewNote: String,
    paidAt: Date,
  },
  { timestamps: true },
);
checkoutSchema.index({ buyerId: 1, createdAt: -1 });
checkoutSchema.index({ status: 1, createdAt: -1 });
checkoutSchema.index({ 'payment.utr': 1 }, { unique: true, partialFilterExpression: { 'payment.utr': { $type: 'string' } } });
export const Checkout = mongoose.model('Checkout', checkoutSchema);

export const ORDER_STATUSES = ['pending_payment', 'payment_review', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled'];

const orderSchema = new mongoose.Schema(
  {
    orderNumber: { type: String, required: true, unique: true },
    checkoutId: { type: ObjectId, ref: 'Checkout', required: true },
    buyerId: { type: ObjectId, ref: 'User', required: true },
    sellerId: { type: ObjectId, ref: 'SellerProfile', required: true },
    sellerName: String,
    items: [{
      _id: false,
      productId: { type: ObjectId, ref: 'Product' },
      title: String, slug: String, image: String,
      optionKey: String, optionLabel: String,
      unitPriceMinor: Number, quantity: Number, unit: String, lineTotalMinor: Number,
      specs: [{ _id: false, label: String, value: String }],
    }],
    totalMinor: { type: Number, required: true, min: 0 },
    address: addressSchema,
    note: { type: String, maxlength: 1000 },
    status: { type: String, enum: ORDER_STATUSES, default: 'pending_payment' },
    shipment: { carrier: String, trackingNumber: String, trackingUrl: String, vehicleNumber: String, expectedDelivery: Date, shippedAt: Date, deliveredAt: Date, docketImages: [String], ewayBill: String, invoiceNumber: String },
    cancel: { by: { type: String, enum: ['buyer', 'seller', 'admin'] }, reason: String, at: Date },
    refund: { status: { type: String, enum: ['none', 'pending', 'refunded'], default: 'none' }, amountMinor: Number, reference: String, at: Date },
    timeline: [{ _id: false, status: String, at: { type: Date, default: Date.now }, by: String, note: String }],
  },
  { timestamps: true },
);
orderSchema.index({ buyerId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
orderSchema.index({ status: 1, createdAt: -1 });
orderSchema.index({ checkoutId: 1 });
export const Order = mongoose.model('Order', orderSchema);
