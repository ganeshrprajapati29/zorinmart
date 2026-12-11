import mongoose from 'mongoose';

export const ROLES = ['buyer', 'seller', 'logistics', 'provider', 'admin', 'superadmin'];

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: { type: String, trim: true, lowercase: true, maxlength: 254 },
    phone: { type: String, trim: true, match: /^[6-9]\d{9}$/ },
    passwordHash: { type: String, select: false },
    roles: { type: [{ type: String, enum: ROLES }], default: ['buyer'] },
    status: { type: String, enum: ['active', 'pending', 'suspended', 'deleted'], default: 'active' },
    deletedAt: Date,
    emailVerifiedAt: Date,
    phoneVerifiedAt: Date,
    lastLoginAt: Date,
    isDemo: { type: Boolean, default: false },
    /** Admin console access — explicit grant, separate from marketplace roles. */
    staff: {
      roleKey: String,
      status: { type: String, enum: ['active', 'disabled'] },
      mustChangePassword: Boolean,
      failedLogins: { type: Number, default: 0 },
      lockedUntil: Date,
      lastLoginAt: Date,
      lastLoginIp: String,
      invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
      mfa: {
        secretEnc: { type: String, select: false },
        pendingSecretEnc: { type: String, select: false },
        enabledAt: Date,
        lastStep: { type: Number, default: -1 },
        recoveryCodeHashes: { type: [String], select: false },
      },
    },
  },
  { timestamps: true },
);

userSchema.index({ email: 1 }, { unique: true, partialFilterExpression: { email: { $type: 'string' } } });
userSchema.index({ 'staff.roleKey': 1 }, { sparse: true });
userSchema.index({ phone: 1 }, { unique: true, partialFilterExpression: { phone: { $type: 'string' } } });

userSchema.set('toJSON', {
  transform: (_doc, ret) => {
    delete ret.passwordHash;
    delete ret.__v;
    return ret;
  },
});

export const User = mongoose.model('User', userSchema);
