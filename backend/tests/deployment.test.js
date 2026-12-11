import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { spawnSync } from 'node:child_process';

const app = createApp();
describe('Deployment checks', () => {
  it('keeps liveness available without a database', async () => {
    const response = await request(app).get('/api/v1/live');
    expect(response.status).toBe(200);
  });
  it.each(['/', '/health', '/healthz'])('reports backend process status at %s', async (path) => {
    const response = await request(app).get(path);
    expect(response.status).toBe(200);
    expect(response.body.message).toBe('ZorinMart backend is running');
    expect(response.body.data.status).toBe('ok');
    expect(response.headers['cache-control']).toBe('no-store');
  });
  it('keeps readiness separate from process status', async () => {
    const response = await request(app).get('/ready');
    expect(response.status).toBe(503);
    expect(response.body.data.db).toBe('down');
  });
  it('fails readiness when the database is disconnected', async () => {
    const response = await request(app).get('/api/v1/health');
    expect(response.status).toBe(503);
    expect(response.body.data.db).toBe('down');
  });
  it('returns a clear API error instead of buffering database operations', async () => {
    const response = await request(app).get('/api/v1/categories');
    expect(response.status).toBe(503);
    expect(response.body.error.code).toBe('DATABASE_UNAVAILABLE');
  });
  it('allows production startup with messaging integrations left blank', () => {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', "import './src/config/env.js'"], {
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', CLIENT_ORIGINS: 'https://shop.example.com', PUBLIC_SITE_URL: 'https://shop.example.com', JWT_ACCESS_SECRET: 'a'.repeat(64), JWT_REFRESH_SECRET: 'b'.repeat(64), SMS_WEBHOOK_URL: '', EMAIL_WEBHOOK_URL: '', MESSAGING_WEBHOOK_TOKEN: '' },
    });
    expect(result.status, result.stderr).toBe(0);
  });
  it('blocks cookie-authenticated writes from an untrusted browser origin', async () => {
    const response = await request(app).post('/api/v1/auth/logout').set('Origin', 'https://untrusted.example');
    expect(response.status).toBe(403);
    expect(response.body.error.code).toBe('ORIGIN_FORBIDDEN');
  });
  it('accepts complete production settings without loading development log transport', () => {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', "import './src/config/env.js'; import './src/utils/logger.js'"], {
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', CLIENT_ORIGINS: 'https://shop.example.com', PUBLIC_SITE_URL: 'https://shop.example.com', JWT_ACCESS_SECRET: 'a'.repeat(64), JWT_REFRESH_SECRET: 'b'.repeat(64), SMS_WEBHOOK_URL: 'https://gateway.example/sms', EMAIL_WEBHOOK_URL: 'https://gateway.example/email', MESSAGING_WEBHOOK_TOKEN: 'c'.repeat(64) },
    });
    expect(result.status, result.stderr).toBe(0);
  });
  it('rejects unsafe production configuration before starting', () => {
    const result = spawnSync(process.execPath, ['--input-type=module', '-e', "import './src/config/env.js'"], {
      encoding: 'utf8',
      env: { ...process.env, NODE_ENV: 'production', CLIENT_ORIGINS: 'http://localhost:5173', PUBLIC_SITE_URL: 'http://localhost:5173', JWT_ACCESS_SECRET: 'change-me-access-secret-min-32-chars-long', JWT_REFRESH_SECRET: 'change-me-refresh-secret-min-32-chars-long', SMS_WEBHOOK_URL: '', EMAIL_WEBHOOK_URL: '' },
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Production origins must use HTTPS');
    expect(result.stderr).toContain('Generate a unique production secret');
  });
});
