import { env } from './config/env.js';
import { connectDB, disconnectDB } from './config/db.js';
import { createApp } from './app.js';
import { loadBranding } from './services/branding.js';
import { logger } from './utils/logger.js';

async function main() {
  if (env.isProd && !env.smsConfigured) logger.warn('APITXT_AUTH_KEY is not set: OTP SMS (signup, OTP login, phone verification) will fail until it is configured.');
  if (env.isProd && !env.emailConfigured) logger.warn('SMTP_HOST is not set: password-reset and notification emails are disabled.');
  const app = createApp();
  const server = app.listen(env.PORT, env.HOST, () => logger.info(`ZorinMart API listening on port ${env.PORT}`));
  server.requestTimeout = 30_000;
  server.headersTimeout = 35_000;
  server.on('error', (err) => {
    logger.fatal({ err }, 'HTTP server error');
    disconnectDB().finally(() => process.exit(1));
  });

  let stopping = false;
  let retryTimer;
  const connect = async () => {
    try {
      await connectDB();
      await loadBranding();
    } catch {
      logger.error('MongoDB unavailable. Check MONGODB_URI, database credentials and network access. Retrying in 5 seconds; /health remains available.');
      if (!stopping) retryTimer = setTimeout(connect, 5000);
    }
  };
  const shutdown = (signal) => {
    if (stopping) return;
    stopping = true;
    clearTimeout(retryTimer);
    logger.info({ signal }, 'Shutting down');
    server.close(async () => {
      await disconnectDB();
      process.exit(0);
    });
    server.closeIdleConnections();
    setTimeout(() => process.exit(1), 10_000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
  void connect();
}

main().catch((err) => {
  logger.fatal({ err }, 'Failed to start server');
  process.exit(1);
});
