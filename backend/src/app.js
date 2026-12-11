import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import pinoHttp from 'pino-http';
import mongoose from 'mongoose';
import { env } from './config/env.js';
import { logger } from './utils/logger.js';
import { requestId } from './middleware/requestId.js';
import { apiLimiter } from './middleware/rateLimit.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';
import { catalogRouter } from './modules/catalog/catalog.routes.js';
import { contentRouter } from './modules/content/content.routes.js';
import { formsRouter } from './modules/forms/forms.routes.js';
import { geoRouter } from './modules/geo/geo.routes.js';
import { ordersRouter } from './modules/orders/orders.routes.js';
import { authRouter } from './modules/auth/auth.routes.js';
import { accountRouter } from './modules/account/account.routes.js';
import { trucksRouter } from './modules/logistics/trucks.routes.js';
import { orderRequestsRouter } from './modules/orders/orderRequests.routes.js';
import { engagementRouter } from './modules/engagement/engagement.routes.js';
import { vendorRouter } from './modules/vendors/vendor.routes.js';
import { adminRoot } from './modules/admin/index.js';
import { leadsRouter } from './modules/leads/leads.routes.js';
import { paymentsRouter } from './modules/payments/payments.routes.js';
import { uploadRoot } from './services/uploads.js';

export function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', env.TRUST_PROXY_HOPS);
  app.use(requestId);
  if (!env.isTest) app.use(pinoHttp({ logger, genReqId: (req) => req.id, autoLogging: { ignore: (req) => req.url === '/api/v1/health' } }));
  app.use(helmet());
  // CORS alone only prevents reading responses; reject untrusted browser writes too.
  app.use((req, res, next) => {
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method)) {
      const origin = req.get('origin');
      if ((origin && !env.clientOrigins.includes(origin)) || (!origin && req.get('sec-fetch-site') === 'cross-site')) {
        return res.status(403).json({ success: false, error: { code: 'ORIGIN_FORBIDDEN', message: 'Request origin is not allowed' } });
      }
    }
    next();
  });
  app.use(
    cors({
      origin(origin, cb) {
        if (!origin || env.clientOrigins.includes(origin)) return cb(null, true);
        return cb(null, false);
      },
      credentials: true,
    }),
  );
  app.use(compression());
  app.use(express.json({ limit: '200kb' }));
  app.use(express.urlencoded({ extended: false, limit: '200kb' }));
  app.use(cookieParser());

  // Process status for opening the backend URL directly and host liveness probes.
  app.get(['/', '/health', '/healthz', '/api/v1/live'], (_req, res) => {
    res.set('Cache-Control', 'no-store').json({
      success: true,
      message: 'ZorinMart backend is running',
      data: { status: 'ok', service: 'zorinmart-api', uptime: Math.floor(process.uptime()), time: new Date().toISOString() },
    });
  });

  // Readiness remains dependent on MongoDB; do not route application traffic to an unready API.
  app.get(['/ready', '/api/v1/health'], (_req, res) => {
    const ready = mongoose.connection.readyState === 1;
    res.set('Cache-Control', 'no-store');
    res.status(ready ? 200 : 503).json({ success: ready, data: { status: ready ? 'ok' : 'unavailable', db: ready ? 'up' : 'down', time: new Date().toISOString() } });
  });

  // Uploaded images (Nginx serves this directory directly in production).
  app.use('/uploads', express.static(uploadRoot, { maxAge: '30d', immutable: true, index: false, dotfiles: 'deny' }));

  const api = express.Router();
  api.use((_req, res, next) => {
    if (mongoose.connection.readyState !== 1) {
      return res.status(503).json({ success: false, error: { code: 'DATABASE_UNAVAILABLE', message: 'Database is unavailable. Please try again shortly.' } });
    }
    next();
  });
  api.use(apiLimiter);
  api.use(catalogRouter);
  api.use(contentRouter);
  api.use(formsRouter);
  api.use(geoRouter);
  api.use(ordersRouter);
  api.use(orderRequestsRouter);
  api.use('/auth', authRouter);
  api.use(trucksRouter); // truck search / booking + transporter panel (before accountRouter's /seller routes)
  api.use(accountRouter);
  api.use(leadsRouter);
  api.use(paymentsRouter);
  api.use(engagementRouter);
  api.use(vendorRouter);
  api.use('/admin', adminRoot);
  app.use('/api/v1', api);

  app.use(notFoundHandler);
  app.use(errorHandler);
  return app;
}
