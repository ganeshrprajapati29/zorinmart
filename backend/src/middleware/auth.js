import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { ApiError } from '../utils/ApiError.js';

async function resolveUser(req) {
  const header = req.get('authorization') || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return null;
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_ACCESS_SECRET, { algorithms: ['HS256'], issuer: 'zorinmart' });
  } catch (err) {
    throw ApiError.unauthorized(err.name === 'TokenExpiredError' ? 'Session expired' : 'Invalid session');
  }
  const user = await User.findById(payload.sub).lean();
  if (!user || user.status === 'deleted') throw ApiError.unauthorized('Account not found');
  if (user.status === 'suspended') throw ApiError.forbidden('This account has been suspended');
  return user;
}

/** Requires a valid access token; sets req.user. */
export async function authenticate(req, _res, next) {
  try {
    const user = await resolveUser(req);
    if (!user) throw ApiError.unauthorized();
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/** Attaches req.user when a valid token is present; never rejects anonymous requests. */
export async function optionalAuth(req, _res, next) {
  try {
    req.user = (await resolveUser(req)) || undefined;
  } catch {
    req.user = undefined;
  }
  next();
}

/** Role guard — use after authenticate. Superadmin passes every role check. */
export const authorize = (...roles) => (req, _res, next) => {
  const userRoles = req.user?.roles || [];
  if (userRoles.includes('superadmin') || roles.some((r) => userRoles.includes(r))) return next();
  next(ApiError.forbidden());
};
