const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const compression = require('compression');
const { globalApiLimiter } = require('./src/middleware/rateLimit.middleware');
const { apiActivityLogger } = require('./src/middleware/activityLogger.middleware');
const { cleanResponseMiddleware } = require('./src/middleware/cleanResponse.middleware');
 
const authRoutes = require('./src/routes/auth.route');
const projectRoutes = require('./src/routes/project.route');
const dashboardRoutes = require('./src/routes/dashboard.route');
const notificationRoutes = require('./src/routes/notification.route');
const meetingRoutes = require('./src/routes/meeting.route');
const subscriptionRoutes = require('./src/routes/subscription.route');
const adminRoutes = require('./src/routes/admin.route');
const paymentRoutes = require('./src/routes/payment.route');
const intakeRoutes = require('./src/routes/intake.route');
const eventsRoutes = require('./src/routes/events.route');
 
const app = express();
app.set('trust proxy', 1);
 
// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(helmet({
  contentSecurityPolicy: false, // Managed by client / reverse proxy to allow WebRTC & external media
  crossOriginEmbedderPolicy: false,
}));
app.use(compression({
  filter: (req, res) => {
    const url = req.originalUrl || req.url || '';
    if (url.startsWith('/api/events') || req.headers.accept === 'text/event-stream') {
      return false;
    }
    return compression.filter(req, res);
  },
}));

const allowedOrigins = [
  process.env.CLIENT_URL,
  ...(process.env.CORS_ALLOWED_ORIGINS || '').split(','),
]
  .map((origin) => (origin || '').trim().replace(/\/+$/, ''))
  .filter(Boolean);

app.use(cors({
  origin: (origin, callback) => {
    const normalizedOrigin = origin ? origin.trim().replace(/\/+$/, '') : '';
    if (
      !origin ||
      allowedOrigins.includes(normalizedOrigin) ||
      (process.env.NODE_ENV !== 'production' && /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(normalizedOrigin))
    ) {
      return callback(null, true);
    }
    const corsError = new Error('Origin is not allowed by CORS configuration (check CLIENT_URL / CORS_ALLOWED_ORIGINS in .env).');
    corsError.statusCode = 403;
    return callback(corsError);
  },
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With', 'x-razorpay-signature', 'X-Client-IP'],
}));

// Log every API request (including rate limits, failed logins/signups & invalid JSON)
app.use('/api', apiActivityLogger);
// Clean null/internal/redundant fields from every outgoing JSON response (and logged response)
app.use('/api', cleanResponseMiddleware);

// Apply global rate limiting on all API routes
app.use('/api', globalApiLimiter);
app.use(express.json({
  limit: '10mb',
  verify: (req, _res, buf) => {
    req.rawBody = buf;
  },
}));
app.use(express.urlencoded({ extended: true }));
app.use(cookieParser());
 
// Normalize double /api/api/* prefixes to /api/* for resilience against stale client bundles
app.use((req, res, next) => {
  if (req.url.startsWith('/api/api/')) {
    req.url = req.url.replace('/api/api/', '/api/');
  }
  next();
});

// ─── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/projects', projectRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/meetings', meetingRoutes);
app.use('/api/subscriptions', subscriptionRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/intake', intakeRoutes);
app.use('/api/events', eventsRoutes);
app.use('/api', paymentRoutes);
 
// Health check
app.get('/api/v1/health', (req, res) => res.json({ status: 'ok', timestamp: new Date().toLocaleString() }));
 
// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
});
 
// Global error handler
app.use((err, req, res, _next) => {
  console.error(err);
  const status = err.statusCode || 500;
  res.status(status).json({ success: false, message: err.message || 'Internal server error' });
});

module.exports=app