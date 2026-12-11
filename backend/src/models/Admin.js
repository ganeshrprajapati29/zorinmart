import mongoose from 'mongoose';

const { ObjectId, Mixed } = mongoose.Schema.Types;

/** RBAC role. System roles are seeded; custom roles can be created by a super admin. */
const roleSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z][a-z0-9_]{2,40}$/ },
    name: { type: String, required: true, maxlength: 60 },
    description: { type: String, maxlength: 200 },
    permissions: [{ type: String }],
    system: { type: Boolean, default: false },
  },
  { timestamps: true },
);
export const Role = mongoose.model('Role', roleSchema);

/** Admin console sessions — separate from public sessions. Only a hash of the refresh token is stored. */
const adminSessionSchema = new mongoose.Schema(
  {
    userId: { type: ObjectId, ref: 'User', required: true, index: true },
    tokenHash: { type: String, required: true, unique: true },
    family: { type: String, required: true, index: true },
    expiresAt: { type: Date, required: true },
    lastSeenAt: { type: Date, default: Date.now },
    revokedAt: Date,
    revokedReason: String,
    ip: String,
    userAgent: String,
  },
  { timestamps: true },
);
adminSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 7 * 24 * 3600 });
export const AdminSession = mongoose.model('AdminSession', adminSessionSchema);

/** Append-only audit trail for every privileged action and admin sign-in event. */
const auditLogSchema = new mongoose.Schema(
  {
    actorId: { type: ObjectId, ref: 'User' },
    actorEmail: String,
    actorRole: String,
    action: { type: String, required: true, maxlength: 80 },
    entity: { type: String, maxlength: 40 },
    entityId: { type: String, maxlength: 60 },
    summary: { type: String, maxlength: 500 },
    changes: Mixed,
    outcome: { type: String, enum: ['success', 'failure'], default: 'success' },
    ip: String,
    userAgent: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ entity: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
export const AuditLog = mongoose.model('AuditLog', auditLogSchema);

/** Media library entries for files uploaded through the admin console. */
const mediaAssetSchema = new mongoose.Schema(
  {
    url: { type: String, required: true },
    alt: { type: String, maxlength: 200 },
    tags: [String],
    width: Number,
    height: Number,
    bytes: Number,
    uploadedBy: { type: ObjectId, ref: 'User' },
  },
  { timestamps: true },
);
mediaAssetSchema.index({ createdAt: -1 });
export const MediaAsset = mongoose.model('MediaAsset', mediaAssetSchema);

/** Version history for CMS documents (homepage, mobile config, site settings, pages) — enables rollback. */
const cmsRevisionSchema = new mongoose.Schema(
  {
    docType: { type: String, required: true },
    docKey: { type: String, required: true },
    version: { type: Number, required: true },
    data: { type: Mixed, required: true },
    note: { type: String, maxlength: 200 },
    authorId: { type: ObjectId, ref: 'User' },
    authorEmail: String,
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);
cmsRevisionSchema.index({ docType: 1, docKey: 1, version: -1 }, { unique: true });
export const CmsRevision = mongoose.model('CmsRevision', cmsRevisionSchema);
