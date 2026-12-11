import { randomInt } from 'node:crypto';
import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { can } from '../../middleware/adminAuth.js';
import { validate } from '../../middleware/validate.js';
import { asyncHandler, assertObjectId, ok } from '../../utils/http.js';
import { ApiError } from '../../utils/ApiError.js';
import { User } from '../../models/User.js';
import { RefreshSession } from '../../models/Auth.js';
import { notifyUsers } from '../../services/notify.js';

/**
 * Super admin → set a new password for any buyer / seller account.
 * Stored passwords are one-way bcrypt hashes, so no one (not even the database owner) can read an existing password.
 * The super admin instead sets one (or generates one), sees it once, and shares it with the member.
 */
export const accountAccessRouter = Router();

const ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
export const generatePassword = () => {
  let out = '';
  for (let i = 0; i < 10; i += 1) out += ALPHABET[randomInt(ALPHABET.length)];
  return `${out}#${randomInt(10, 99)}`;
};

accountAccessRouter.post(
  '/users/:id/set-password',
  can('users.manage'),
  validate(z.object({
    password: z.string().min(8, 'At least 8 characters').max(128).regex(/[A-Za-z]/, 'Add a letter').regex(/\d/, 'Add a number').optional().or(z.literal('')),
    notify: z.boolean().default(true),
  }).strict()),
  asyncHandler(async (req, res) => {
    if (req.admin.user.staff?.roleKey !== 'super_admin') throw ApiError.forbidden('Only a super admin can set member passwords');
    assertObjectId(req.params.id);
    const user = await User.findById(req.params.id);
    if (!user || user.status === 'deleted') throw ApiError.notFound('User not found');
    if (user.staff?.roleKey && String(user._id) !== String(req.admin.user._id)) throw ApiError.badRequest('Staff passwords are changed from Staff & roles');
    const password = req.body.password || generatePassword();
    user.passwordHash = await bcrypt.hash(password, 12);
    await user.save();
    await RefreshSession.deleteMany({ userId: user._id }); // signs the member out everywhere
    if (req.body.notify) {
      notifyUsers({
        userIds: [user._id], type: 'security', link: '/login',
        title: 'Your password was reset by ZorinMart support',
        body: 'Sign in with the new password shared by our team, then change it from Account settings.',
      });
    }
    ok(res, { password, email: user.email, phone: user.phone });
  }),
);
