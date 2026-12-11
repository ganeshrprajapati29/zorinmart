import mongoose from 'mongoose';

/** Admin-entered business records. Financial entries are bookkeeping, not gateway actions. */
const schema = new mongoose.Schema({
  module: { type: String, required: true },
  title: { type: String, required: true, maxlength: 160 },
  reference: { type: String, maxlength: 120 },
  party: { type: String, maxlength: 160 },
  status: { type: String, required: true, maxlength: 40 },
  amountMinor: { type: Number, min: 0 },
  notes: { type: String, maxlength: 4000 },
  details: { type: Map, of: String },
  createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
}, { timestamps: true });
schema.index({ module: 1, createdAt: -1 });
export const OperationsRecord = mongoose.model('OperationsRecord', schema);
