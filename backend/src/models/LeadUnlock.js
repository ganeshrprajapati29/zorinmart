import mongoose from 'mongoose';

/** A member bought (unlocked) one lead's contact details. Counts against the plan allowance of its period. */
const leadUnlockSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'BuyRequirement', required: true },
  unlockedAt: { type: Date, default: Date.now },
});
leadUnlockSchema.index({ userId: 1, leadId: 1 }, { unique: true });
leadUnlockSchema.index({ userId: 1, unlockedAt: -1 });
export const LeadUnlock = mongoose.model('LeadUnlock', leadUnlockSchema);
