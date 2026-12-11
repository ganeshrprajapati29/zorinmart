import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  reference: { type: String, required: true, unique: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
  plan: { name: String, audience: String, priceMinor: Number, taxPercent: Number, durationDays: Number, leadQuota: { quantity: Number, period: String }, freeLeads: Number },
  merchant: { bankName: String, accountNumber: String, accountHolder: String, ifsc: String, vpa: String, mmid: String },
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, default: 'INR' },
  status: { type: String, enum: ['awaiting_payment', 'pending', 'approving', 'approved', 'rejected', 'expired'], default: 'awaiting_payment' },
  isOpen: { type: Boolean, default: true },
  quoteExpiresAt: { type: Date, required: true },
  method: { type: String, enum: ['upi', 'bank'] },
  utr: String,
  transactionNumber: String,
  referenceKeys: [String],
  paidAt: Date,
  payerName: String,
  note: String,
  submittedAt: Date,
  submissionVersion: { type: Number, default: 0 },
  submissions: [{ _id: false, utr: String, transactionNumber: String, method: String, paidAt: Date, payerName: String, note: String, submittedAt: Date }],
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  reviewNote: String,
  reviews: [{ _id: false, action: String, actorId: mongoose.Schema.Types.ObjectId, note: String, at: Date }],
  activationAt: Date,
  activationExpiresAt: Date,
  approvedAt: Date,
}, { timestamps: true });
schema.index({ userId: 1, planId: 1 }, { unique: true, partialFilterExpression: { isOpen: true } });
// One bank transfer cannot fund another order, even under another field name or account.
schema.index({ referenceKeys: 1 }, { unique: true, partialFilterExpression: { 'referenceKeys.0': { $exists: true } } });
schema.index({ status: 1, createdAt: -1 });
schema.index({ userId: 1, createdAt: -1 });
export const ManualPayment = mongoose.model('ManualPayment', schema);
