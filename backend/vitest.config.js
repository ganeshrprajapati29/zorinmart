import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js'],
    fileParallelism: false,
    testTimeout: 20000,
    hookTimeout: 30000,
    env: {
      NODE_ENV: 'test',
      JWT_ACCESS_SECRET: 'test-access-secret-0123456789-abcdefghijkl',
      JWT_REFRESH_SECRET: 'test-refresh-secret-0123456789-abcdefghijk',
      // Never reach real SMS/email providers from tests, whatever backend/.env contains
      // (dotenv does not override variables that are already set).
      APITXT_AUTH_KEY: '',
      SMTP_HOST: '',
      FIREBASE_SERVICE_ACCOUNT_BASE64: '',
      ADMIN_MFA_REQUIRED: 'true', // the suite covers the full two-factor flow; the password-only mode has its own test
      UPLOAD_DIR: join(tmpdir(), 'zorinmart-test-uploads'),
      MONGODB_URI: process.env.MONGODB_TEST_URI || 'mongodb://127.0.0.1:27017/zorinmart_test',
    },
  },
});
