import { afterEach, describe, expect, it, vi } from 'vitest';
import { env } from '../src/config/env.js';
import { emailLayout, sms } from '../src/integrations/messaging.js';

const original = { key: env.APITXT_AUTH_KEY, configured: env.smsConfigured, isProd: env.isProd };
afterEach(() => {
  env.APITXT_AUTH_KEY = original.key;
  env.smsConfigured = original.configured;
  env.isProd = original.isProd;
  vi.unstubAllGlobals();
});

const configure = () => {
  env.APITXT_AUTH_KEY = 'test-apitxt-key';
  env.smsConfigured = true;
};

describe('APITxT OTP SMS', () => {
  it('posts the default-OTP payload with the 91 country code', async () => {
    configure();
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'success', message: 'Sms OTP Sent Successfully' }) });
    vi.stubGlobal('fetch', fetchMock);
    await expect(sms.sendOtp('9876543210', '482913')).resolves.toEqual({ delivered: true });
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://apitxt.com/api/sendOTP');
    expect(options.method).toBe('POST');
    expect(JSON.parse(options.body)).toEqual({ authkey: 'test-apitxt-key', mobile: '919876543210', otp: '482913', channel: 'sms' });
  });

  it('turns provider rejections into a 503 without leaking the key', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({ status: 'AUTH_FAILED', message: 'Invalid Auth Key' }) }));
    await expect(sms.sendOtp('9876543210', '111111')).rejects.toMatchObject({ status: 503, code: 'MESSAGING_UNAVAILABLE' });
  });

  it('treats a 200 response without status=success as a failure', async () => {
    configure();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: 200, json: async () => ({ status: 'failed' }) }));
    await expect(sms.sendOtp('9876543210', '111111')).rejects.toMatchObject({ status: 503 });
  });

  it('fails closed in production when no key is configured', async () => {
    env.APITXT_AUTH_KEY = '';
    env.smsConfigured = false;
    env.isProd = true;
    await expect(sms.sendOtp('9876543210', '111111')).rejects.toMatchObject({ status: 503 });
  });

  it('only returns the code in development without a provider', async () => {
    env.APITXT_AUTH_KEY = '';
    env.smsConfigured = false;
    env.isProd = false;
    await expect(sms.sendOtp('9876543210', '222222')).resolves.toEqual({ delivered: false, devCode: '222222' });
  });
});

describe('email layout', () => {
  it('escapes user content', () => {
    const html = emailLayout({ heading: 'Hi <b>', intro: 'x', rows: [['Name', '<script>alert(1)</script>']] });
    expect(html).not.toContain('<script>alert(1)</script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
