import mongoose from 'mongoose';

const { ObjectId } = mongoose.Schema.Types;
const contact = { name: { type: String, trim: true, maxlength: 120 }, phone: String, email: { type: String, lowercase: true, trim: true } };

/** In-app notification feed (also mirrored as a push notification when the user has devices). */
const notificationSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, required: true, maxlength: 140 },
    body: { type: String, maxlength: 500 },
    type: { type: String, default: 'general', maxlength: 40 },
    link: { type: String, maxlength: 300 },
    readAt: Date,
  },
  { timestamps: true },
);
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 180 * 24 * 3600 });
export const Notification = mongoose.model('Notification', notificationSchema);

/** FCM registration tokens per device. */
const deviceTokenSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User' },
    token: { type: String, required: true, maxlength: 4096 },
    platform: { type: String, enum: ['android', 'ios', 'web'], default: 'android' },
    lastSeenAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);
deviceTokenSchema.index({ token: 1 }, { unique: true });
deviceTokenSchema.index({ userId: 1 });
export const DeviceToken = mongoose.model('DeviceToken', deviceTokenSchema);

/** EV loan / finance assistance enquiries (referral to partner lenders; no loan decisioning). */
const loanEnquirySchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User' },
    contact,
    purpose: { type: String, required: true, maxlength: 60 }, // key from admin-editable form options
    amountMinor: { type: Number, min: 0 },
    businessName: { type: String, trim: true, maxlength: 160 },
    businessType: { type: String, trim: true, maxlength: 60 },
    city: { type: String, trim: true, maxlength: 80 },
    state: { type: String, trim: true, maxlength: 60 },
    pincode: { type: String, trim: true, maxlength: 6 },
    message: { type: String, maxlength: 2000 },
    status: { type: String, enum: ['submitted', 'contacted', 'referred', 'closed'], default: 'submitted' },
    adminNote: { type: String, maxlength: 1000 },
    meta: { ip: String, userAgent: String },
  },
  { timestamps: true },
);
loanEnquirySchema.index({ status: 1, createdAt: -1 });
loanEnquirySchema.index({ userId: 1, createdAt: -1 });
export const LoanEnquiry = mongoose.model('LoanEnquiry', loanEnquirySchema);

/** Truck booking requests for EVs, batteries and CKD containers. */
const transportRequestSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User' },
    contact,
    pickup: { city: String, state: String, pincode: String },
    drop: { city: String, state: String, pincode: String },
    loadType: { type: String, required: true, maxlength: 60 }, // key from admin-editable form options
    quantity: { type: String, maxlength: 120 },
    vehicleType: { type: String, maxlength: 60 },
    preferredDate: Date,
    message: { type: String, maxlength: 2000 },
    status: { type: String, enum: ['requested', 'quoted', 'confirmed', 'in_transit', 'delivered', 'cancelled'], default: 'requested' },
    quoteMinor: { type: Number, min: 0 },
    adminNote: { type: String, maxlength: 1000 },
    meta: { ip: String, userAgent: String },
  },
  { timestamps: true },
);
transportRequestSchema.index({ status: 1, createdAt: -1 });
transportRequestSchema.index({ userId: 1, createdAt: -1 });
export const TransportRequest = mongoose.model('TransportRequest', transportRequestSchema);
