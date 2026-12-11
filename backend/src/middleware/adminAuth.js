import { createHash } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { AdminSession, AuditLog, Role } from '../models/Admin.js';
import { ALL_PERMISSIONS, SYSTEM_ROLES } from '../modules/admin/permissions.js';
import { ApiError } from '../utils/ApiError.js';
import { logger } from '../utils/logger.js';

/** Admin tokens use their own signing keys, so a marketplace token can never act as an admin token (and vice versa). */
export const adminAccessKey = () => createHash('sha256').update(`admin-access:${env.JWT_ACCESS_SECRET}`).digest('hex');
export const adminChallengeKey = () => createHash('sha256').update(`admin-mfa:${env.JWT_ACCESS_SECRET}`).digest('hex');

export function signAdminAccess(user, sessionId) {
  return jwt.sign({ sub: String(user._id), sid: String(sessionId), typ: 'admin' }, adminAccessKey(), { algorithm: 'HS256', expiresIn: '15m', issuer: 'zorinmart', audience: 'zorinmart-admin' });
}

// ---------------- Role → permission resolution (cached briefly) ----------------
let roleCache = { at: 0, map: new Map() };
export function invalidateRoleCache() {
  roleCache = { at: 0, map: new Map() };
}
export async function permissionsFor(roleKey) {
  if (roleKey === 'super_admin') return ALL_PERMISSIONS;
  if (Date.now() - roleCache.at > 30_000) {
    const roles = await Role.find({}).lean();
    const map = new Map(SYSTEM_ROLES.map((r) => [r.key, r.permissions]));
    for (const r of roles) map.set(r.key, r.permissions);
    roleCache = { at: Date.now(), map };
  }
  return roleCache.map.get(roleKey) || [];
}

/** Staff role for a user; legacy accounts with admin/superadmin marketplace roles map to system roles. */
export function staffRoleOf(user) {
  if (user?.staff?.roleKey && user.staff.status !== 'disabled') return user.staff.roleKey;
  if (user?.roles?.includes('superadmin')) return 'super_admin';
  if (user?.roles?.includes('admin')) return 'operations_admin';
  return null;
}

/**
 * Requires a valid admin access token bound to an active admin session.
 * Sets req.admin = { user, role, permissions, sessionId }.
 */
export async function adminAuthenticate(req, _res, next) {
  try {
    const [scheme, token] = (req.get('authorization') || '').split(' ');
    if (scheme !== 'Bearer' || !token) throw ApiError.unauthorized('Admin sign-in required');
    let payload;
    try {
      payload = jwt.verify(token, adminAccessKey(), { algorithms: ['HS256'], issuer: 'zorinmart', audience: 'zorinmart-admin' });
    } catch (err) {
      throw ApiError.unauthorized(err.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid admin session');
    }
    const [user, session] = await Promise.all([User.findById(payload.sub).lean(), AdminSession.findById(payload.sid).lean()]);
    if (!session || session.revokedAt || String(session.userId) !== payload.sub) throw ApiError.unauthorized('Admin session ended');
    const role = staffRoleOf(user);
    if (!user || user.status !== 'active' || !role) throw ApiError.forbidden('Admin access is not enabled for this account');
    req.admin = { user, role, permissions: await permissionsFor(role), sessionId: session._id };
    // Invited staff must set their own password before using the console.
    if (user.staff?.mustChangePassword && !req.originalUrl.includes('/admin/auth/')) {
      throw new ApiError(403, 'Change your temporary password to continue', 'PASSWORD_CHANGE_REQUIRED');
    }
    next();
  } catch (err) {
    next(err);
  }
}

/** Permission guard (any of the listed permissions). Use after adminAuthenticate. */
export const can = (...perms) => (req, _res, next) => {
  const granted = req.admin?.permissions || [];
  if (perms.some((p) => granted.includes(p))) return next();
  next(new ApiError(403, 'Your admin role does not allow this action', 'PERMISSION_DENIED'));
};

/** Writes an audit entry; never throws. */
export async function audit(req, action, { entity, entityId, summary, changes, outcome = 'success', actor } = {}) {
  try {
    const user = actor || req.admin?.user;
    await AuditLog.create({
      actorId: user?._id,
      actorEmail: user?.email,
      actorRole: req.admin?.role,
      action,
      entity,
      entityId: entityId ? String(entityId) : undefined,
      summary: summary?.slice(0, 500),
      changes,
      outcome,
      ip: req.ip,
      userAgent: req.get('user-agent')?.slice(0, 300),
    });
  } catch (err) {
    logger.error({ err: err.message, action }, 'audit write failed');
  }
}

/**
 * Audits every successful mutating request on a router (POST/PUT/PATCH/DELETE), recording the
 * route, target id and the changed field names (values are not stored, to avoid copying PII).
 */
export function auditMutations(entity) {
  return (req, res, next) => {
    if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) return next();
    res.on('finish', () => {
      if (res.statusCode >= 400 || !req.admin) return;
      const fields = req.body && typeof req.body === 'object' ? Object.keys(req.body).filter((k) => !/password|secret|token|code/i.test(k)) : [];
      audit(req, `${entity}.${req.method.toLowerCase()}`, {
        entity,
        entityId: req.params?.id,
        summary: `${req.method} ${req.baseUrl}${req.route?.path || ''}`,
        changes: fields.length ? { fields, ...(req.body.status ? { status: req.body.status } : {}), ...(req.body.verificationStatus ? { verificationStatus: req.body.verificationStatus } : {}), ...(req.body.moderationStatus ? { moderationStatus: req.body.moderationStatus } : {}) } : undefined,
      });
    });
    next();
  };
}
