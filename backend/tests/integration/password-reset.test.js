import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import bcrypt from 'bcryptjs';
import { api, setupDb, teardownDb } from './helpers.js';
import { User } from '../../src/models/User.js';
import { OtpChallenge } from '../../src/models/Auth.js';

let user;
beforeAll(async () => {
  await setupDb();
  user = await User.create({ name: 'Reset Me', email: 'reset-me@t.invalid', phone: '9444444444', roles: ['buyer'], passwordHash: await bcrypt.hash('OldPass#123', 4) });
});
afterAll(teardownDb);

describe('forgot password', () => {
  it('accepts the account email or its mobile number and issues a reset link for the account email', async () => {
    const byEmail = await api().post('/api/v1/auth/forgot-password').send({ email: 'Reset-Me@t.invalid' });
    expect(byEmail.status).toBe(200);
    const byPhone = await api().post('/api/v1/auth/forgot-password').send({ email: '+91 94444 44444' });
    expect(byPhone.status).toBe(200);
    const challenges = await OtpChallenge.find({ userId: user._id, purpose: 'reset_password' }).lean();
    expect(challenges).toHaveLength(2);
    expect(challenges.every((c) => c.target === 'reset-me@t.invalid')).toBe(true);
  });

  it('does not reveal unknown accounts and rejects junk input', async () => {
    expect((await api().post('/api/v1/auth/forgot-password').send({ email: 'nobody@t.invalid' })).status).toBe(200);
    expect((await api().post('/api/v1/auth/forgot-password').send({ email: 'not-an-email' })).status).toBe(400);
  });
});
