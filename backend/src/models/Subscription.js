import mongoose from 'mongoose';

const schema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
  planId: { type: mongoose.Schema.Types.ObjectId, ref: 'Plan', required: true },
  origin: { type: String, enum: ['admin', 'default', 'payment'], required: true },
  paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'ManualPayment' },
  appliedPaymentIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'ManualPayment' }],
  status: { type: String, enum: ['active', 'cancelled'], default: 'active' },
  startedAt: { type: Date, required: true },
  expiresAt: Date,
  assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  note: { type: String, maxlength: 1000 },
  periodKey: String,
  leadIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'BuyRequirement' }],
  revision: { type: Number, default: 0 },
}, { timestamps: true });
schema.index({ planId: 1, status: 1 });
export const Subscription = mongoose.model('Subscription', schema);
