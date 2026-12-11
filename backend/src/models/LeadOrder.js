import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;

/**
 * A vendor's purchase of a Facebook lead pack. Paid by UPI / bank transfer (same merchant account
 * as memberships), verified by an admin, then filled automatically with Facebook Lead Ads leads
 * that match the chosen categories / states.
 */
const leadOrderSchema = new mongoose.Schema(
  {
    reference: { type: String, required: true, unique: true },
    userId: { type: ObjectId, ref: 'User', required: true },
    packKey: { type: String, required: true },
    packName: String,
    quantity: { type: Number, required: true, min: 1 },
    priceMinor: { type: Number, required: true, min: 0 },
    taxPercent: { type: Number, default: 0 },
    amountMinor: { type: Number, required: true, min: 1 },
    categoryIds: [{ type: ObjectId, ref: 'Category' }],
    states: [String],
    note: { type: String, maxlength: 1000 },
    status: { type: String, enum: ['awaiting_payment', 'payment_submitted', 'active', 'completed', 'rejected', 'cancelled'], default: 'awaiting_payment' },
    payment: { method: { type: String, enum: ['upi', 'bank'] }, utr: String, paidAt: Date, payerName: String, submittedAt: Date },
    reviewedBy: { type: ObjectId, ref: 'User' },
    reviewNote: String,
    activatedAt: Date,
    completedAt: Date,
    leadIds: [{ type: ObjectId, ref: 'BuyRequirement' }],
  },
  { timestamps: true },
);
leadOrderSchema.index({ userId: 1, createdAt: -1 });
leadOrderSchema.index({ status: 1, createdAt: -1 });
leadOrderSchema.index({ 'payment.utr': 1 }, { unique: true, partialFilterExpression: { 'payment.utr': { $type: 'string' } } });

export const LeadOrder = mongoose.model('LeadOrder', leadOrderSchema);
