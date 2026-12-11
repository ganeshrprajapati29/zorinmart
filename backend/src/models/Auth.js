import mongoose from 'mongoose';

/** One row per device login; only a SHA-256 hash of the refresh token is stored. */
const refreshSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true }, // rotation chain id for reuse detection
    expiresAt: { type: Date, required: true },
    revokedAt: Date,
    replacedBy: String,
    ip: String,
    userAgent: String,
  },
  { timestamps: true },
);
refreshSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
export const RefreshSession = mongoose.model('RefreshSession', refreshSessionSchema);

/** OTP and password-reset challenges. Codes/tokens are stored hashed. */
const otpChallengeSchema = new mongoose.Schema(
  {
    target: { type: String, required: true }, // phone or email
    channel: { type: String, enum: ['sms', 'email'], required: true },
    purpose: { type: String, enum: ['verify_phone', 'login', 'reset_password'], required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
  },
  { timestamps: true },
);
otpChallengeSchema.index({ target: 1, purpose: 1, createdAt: -1 });
otpChallengeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 3600 });
export const OtpChallenge = mongoose.model('OtpChallenge', otpChallengeSchema);
