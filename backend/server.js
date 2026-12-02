import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
dotenv.config({ path: path.join(__dirname, '.env') });

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';

import { authenticate, requireAuthentication, resolveAuth } from './middleware/auth.js';
import barbersRouter from './routes/barbers.js';
import servicesRouter from './routes/services.js';
import transactionsRouter from './routes/transactions.js';
import expensesRouter from './routes/expenses.js';
import settlementsRouter from './routes/settlements.js';
import reportsRouter from './routes/reports.js';
import dashboardRouter from './routes/dashboard.js';
import settingsRouter from './routes/settings.js';
import authRouter from './routes/auth.js';
import invitationsRouter from './routes/invitations.js';
import appointmentsRouter from './routes/appointments.js';
import realtimeRouter from './routes/realtime.js';
import publicRouter from './routes/public.js';
import adminRouter from './routes/admin.js';
import { errorHandler } from './middleware/errorHandler.js';
import { realtimeHub, realtimePublisher } from './realtime/hub.js';
import { activityTrackerMiddleware } from './utils/activityLogger.js';
import { signedReceiptUrl } from './utils/receiptStorage.js';
import { createSupabaseBus } from './realtime/bus.js';
import supabase from './config/supabase.js';

const app = express();
const PORT = Number(process.env.PORT) || 3001;
const IS_PROD = process.env.NODE_ENV === 'production';
const startedAt = Date.now();
let shuttingDown = false;

// Behind nginx / a load balancer: trust the first proxy hop so req.ip and
// rate limiting use the real client address.
app.set('trust proxy', Number(process.env.TRUST_PROXY ?? 1));
app.disable('x-powered-by');

// ─── Request ID ───────────────────────────────────────────────────────────────
app.use((req, res, next) => {
  const incoming = String(req.headers['x-request-id'] || '');
  req.id = /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
  res.setHeader('X-Request-Id', req.id);
  next();
});

// ─── Security Headers ─────────────────────────────────────────────────────────
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: false, // API only returns JSON / SSE; the SPA sets its own CSP
}));

// ─── Compression (never for event streams — it would buffer realtime frames) ─
app.use(compression({
  filter: (req, res) => {
    if (req.path.startsWith('/api/realtime')) return false;
    const type = String(res.getHeader('Content-Type') || '');
    if (type.includes('text/event-stream')) return false;
    return compression.filter(req, res);
  },
}));

// ─── CORS: explicit allowlist from FRONTEND_URL (comma separated) ────────────
const allowedOrigins = String(process.env.FRONTEND_URL || '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);
// In development any localhost port is allowed (Vite may pick 5174, 5175...).
const DEV_ORIGIN_RE = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;

app.use(cors({
  origin(origin, callback) {
    // Same-origin requests, curl and server-to-server calls send no Origin.
    if (!origin) return callback(null, true);
    if (allowedOrigins.includes(origin.replace(/\/+$/, ''))) return callback(null, true);
    if (!IS_PROD && DEV_ORIGIN_RE.test(origin)) return callback(null, true);
    return callback(null, false);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: [
    'Content-Type', 'Authorization', 'X-Requested-With', 'x-shop-id', 'x-pin-token',
    'x-client-id', 'x-request-id', 'last-event-id', 'idempotency-key', 'x-act-as-shop',
  ],
  exposedHeaders: ['X-Request-Id', 'RateLimit-Remaining', 'RateLimit-Reset'],
  maxAge: 600,
}));

// ─── Rate Limiting ────────────────────────────────────────────────────────────
const rateLimitMessage = {
  success: false,
  error: 'تم تجاوز الحد المسموح به من الطلبات. يرجى المحاولة بعد قليل.',
};

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.RATE_LIMIT_MAX || 1500),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: rateLimitMessage,
  // Long-lived realtime streams are limited separately by the hub.
  skip: (req) => req.path.startsWith('/realtime/'),
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: Number(process.env.AUTH_RATE_LIMIT_MAX || 30),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: rateLimitMessage,
});

const publicWriteLimiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: Number(process.env.BOOKING_RATE_LIMIT_MAX || 20),
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  message: rateLimitMessage,
  skip: (req) => Boolean(req.headers.authorization),
});

app.use('/api/', apiLimiter);
app.use(['/api/auth/login', '/api/auth/register-owner', '/api/auth/register-customer',
  '/api/auth/forgot-password', '/api/auth/reset-password'], authLimiter);
app.post('/api/appointments', publicWriteLimiter);

// ─── Logging ──────────────────────────────────────────────────────────────────
morgan.token('id', (req) => req.id);
app.use(morgan(IS_PROD
  ? ':remote-addr :id :method :url :status :res[content-length] - :response-time ms'
  : 'dev', {
  skip: (req) => req.path === '/health' || req.path === '/api/health' || req.path === '/ready',
}));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

// ─── Health & Readiness (before auth) ────────────────────────────────────────
// Liveness: the process is up. Never touches the database.
app.get('/health', (_req, res) => {
  res.status(shuttingDown ? 503 : 200).json({
    success: !shuttingDown,
    data: { status: shuttingDown ? 'shutting_down' : 'ok', uptime_s: Math.round((Date.now() - startedAt) / 1000) },
  });
});

// Readiness: can we serve traffic (database reachable)?
async function readiness(_req, res) {
  const started = Date.now();
  try {
    const { error } = await supabase.from('shops').select('id', { head: true, count: 'exact' }).limit(1);
    const ok = !error && !shuttingDown;
    return res.status(ok ? 200 : 503).json({
      success: ok,
      data: {
        status: ok ? 'ok' : 'degraded',
        database: error ? 'error' : 'connected',
        db_latency_ms: Date.now() - started,
        realtime: realtimeHub.stats(),
        timestamp: new Date().toISOString(),
        ...(IS_PROD ? {} : { dbDetails: error?.message || 'OK' }),
      },
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      data: { status: 'degraded', database: 'error', timestamp: new Date().toISOString(), ...(IS_PROD ? {} : { dbDetails: err.message }) },
    });
  }
}
app.get('/ready', readiness);
app.get('/api/health', readiness);

// Cross-instance realtime bus (required on Vercel / multiple instances)
if (process.env.REALTIME_BUS !== 'off' && !process.env.NODE_TEST_CONTEXT && process.env.SUPABASE_URL) {
  try {
    realtimeHub.attachBus(createSupabaseBus({
      url: process.env.SUPABASE_URL,
      serviceKey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      secret: process.env.JWT_SECRET,
    }));
  } catch (err) {
    console.error('[realtime-bus] disabled:', err.message);
  }
}

// Resolve authenticated user globally on every API request
app.use('/api/', resolveAuth, requireAuthentication);

// Publish realtime events & record user/customer activity for every successful mutation
app.use('/api', realtimePublisher);
app.use('/api', activityTrackerMiddleware);

// ─── Expense receipts (private Supabase Storage → short-lived signed URL) ───
app.get('/api/receipts/*', async (req, res) => {
  const objectPath = String(req.params[0] || '');
  const url = await signedReceiptUrl(objectPath, req.user?.shop_id);
  if (!url) return res.status(404).json({ success: false, error: 'الإيصال غير موجود' });
  return res.redirect(302, url);
});

// ─── API Routes ───────────────────────────────────────────────────────────────
app.use('/api/auth', authRouter);
app.use('/api/public', publicRouter);
app.use('/api/realtime', realtimeRouter);
app.use('/api/invitations', invitationsRouter);
app.use('/api/appointments', appointmentsRouter);
app.use('/api/barbers', barbersRouter);
app.use('/api/services', servicesRouter);
app.use('/api/transactions', transactionsRouter);
app.use('/api/expenses', expensesRouter);
app.use('/api/settlements', settlementsRouter);
app.use('/api/reports', reportsRouter);
app.use('/api/dashboard', dashboardRouter);
app.use('/api/settings', settingsRouter);
app.use('/api/admin', adminRouter);

// ─── 404 Handler ──────────────────────────────────────────────────────────────
app.use((_req, res) => {
  res.status(404).json({ success: false, error: 'Route not found' });
});

// ─── Global Error Handler ─────────────────────────────────────────────────────
app.use(errorHandler);

// ─── Start ────────────────────────────────────────────────────────────────────
// On Vercel the app is exported as a serverless handler (see /api/index.js);
// it must not open its own port.
const isTestRun = Boolean(process.env.NODE_TEST_CONTEXT) || Boolean(process.env.VERCEL);
let server = null;

if (!isTestRun) {
  server = app.listen(PORT, async () => {
    console.log(`\n🚀 Ajjem API running on port ${PORT}`);
    console.log(`   Environment : ${process.env.NODE_ENV || 'development'}`);
    console.log(`   Health      : http://localhost:${PORT}/health  |  Ready: /ready`);
    console.log(`   Realtime    : SSE /api/realtime/stream`);
    if (IS_PROD && allowedOrigins.length === 0) {
      console.warn('⚠️  FRONTEND_URL is not set: browsers on other origins will be blocked by CORS.');
    }

    try {
      const { error } = await supabase.from('shops').select('id', { head: true, count: 'exact' }).limit(1);
      if (error) console.error(`❌ Supabase Database Warning: ${error.message}`);
      else console.log('✅ Supabase Database Connected successfully\n');
    } catch (err) {
      console.error(`❌ Supabase Database Connection Error: ${err.message}\n`);
    }
  });

  // Keep-alive must outlive the load balancer's idle timeout.
  server.keepAliveTimeout = 65_000;
  server.headersTimeout = 66_000;
}

// ─── Graceful Shutdown ────────────────────────────────────────────────────────
const handleShutdown = (signal) => {
  if (shuttingDown) return;
  shuttingDown = true;
  console.log(`\n🛑 Received ${signal}. Gracefully shutting down...`);
  realtimeHub.closeAll();
  if (!server) process.exit(0);
  server.close(() => {
    console.log('✅ HTTP server closed. Process terminating.');
    process.exit(0);
  });
  setTimeout(() => {
    console.error('⚠️ Forcefully terminating after timeout');
    process.exit(1);
  }, 10000).unref();
};

process.on('SIGTERM', () => handleShutdown('SIGTERM'));
process.on('SIGINT', () => handleShutdown('SIGINT'));
process.on('unhandledRejection', (reason) => {
  console.error('[unhandledRejection]', reason);
});
process.on('uncaughtException', (err) => {
  console.error('[uncaughtException]', err);
  handleShutdown('uncaughtException');
});

export default app;
