import pino from 'pino';
import { createRequire } from 'node:module';

const isDev = process.env.NODE_ENV !== 'production';
let prettyAvailable = false;
try { createRequire(import.meta.url).resolve('pino-pretty'); prettyAvailable = true; } catch { /* Production-only installs use JSON logs. */ }

export const logger = pino({
  level: process.env.NODE_ENV === 'test' ? 'silent' : process.env.LOG_LEVEL || 'info',
  redact: ['req.headers.authorization', 'req.headers.cookie', 'res.headers["set-cookie"]', '*.password', '*.passwordHash'],
  ...(isDev && prettyAvailable && process.env.NODE_ENV !== 'test' && process.env.LOG_PRETTY !== 'false'
    ? { transport: { target: 'pino-pretty', options: { colorize: true, translateTime: 'HH:MM:ss', ignore: 'pid,hostname' } } }
    : {}),
});
