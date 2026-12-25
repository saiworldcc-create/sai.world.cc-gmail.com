require('dotenv').config();
const config = require('./config/env');
const path = require('path');
const costService = require('./services/costService');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const mongoSanitize = require('express-mongo-sanitize');
const xss = require('xss-clean');
const connectDB = require('./config/db');
const mongoose = require('mongoose');
const http = require('http');
const { initSocket } = require('./services/socketService');

// Route imports
const trackingRoutes = require('./routes/tracking.routes');
const bookingRoutes = require('./routes/booking.routes');
const contactRoutes = require('./routes/contact.routes');
const ratesRoutes = require('./routes/rates.routes');
const contentRoutes = require('./routes/content.routes');
const adminRoutes = require('./routes/admin.routes');
const imagekitRoutes = require('./routes/imagekit.routes');
const userRoutes = require('./routes/user.routes');
const paymentRoutes = require('./routes/payment.routes');
const aiRoutes = require('./routes/ai.routes');
const ecommerceRoutes = require('./routes/ecommerce.routes');
const deliveryRoutes = require('./routes/delivery.routes');
const vendorRoutes = require('./routes/vendor.routes');
const rfqRoutes = require('./routes/rfq.routes');
const enterpriseRoutes = require('./routes/enterprise.routes');
const analyticsRoutes = require('./routes/analytics.routes'); // Phase 9
const fleetRoutes = require('./routes/fleet.routes'); // Phase 12
const pdfRoutes = require('./routes/pdf.routes'); // Phase 13
const externalRoutes = require('./routes/external.routes'); // Phase 14
const geoRoutes = require('./routes/geo.routes'); // Free Geo Service

// Initialize Enterprise Workers
require('./workers/logisticsWorker');

const app = express();
// Render sits in front of the app: use its real client address (needed for login-attempt limits)
app.set('trust proxy', 1);
const server = http.createServer(app);

// Initialize Socket.io
initSocket(server);

const PORT = process.env.PORT || 5000;

// ── Security & Middleware ──────────────────────────────────────────────────
app.use(helmet({
  crossOriginEmbedderPolicy: false, // allow iframe embeds for maps
}));
// Only Sai's own websites (and local development) may call this API from a browser.
// Add other site addresses on Render with CORS_ORIGIN=https://a.com,https://b.com
const ALLOWED_ORIGINS = new Set([
  'https://saiexpresscourier.com', 'https://www.saiexpresscourier.com',
  'https://saiinternationalcouriers.com', 'https://www.saiinternationalcouriers.com',
  'https://localhost', // the installed Android app (its pages are served from inside the phone)
  ...String(process.env.CORS_ORIGIN || '').split(',').map(o => o.trim().replace(/\/$/, '')).filter(Boolean),
]);
const isDevOrigin = (o) => process.env.NODE_ENV !== 'production'
  && /^https?:\/\/(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|10\.\d+\.\d+\.\d+)(:\d+)?$/.test(o);
const isSaiPreview = (o) => /^https:\/\/[a-z0-9-]*sai[a-z0-9-]*\.pages\.dev$/.test(o); // Cloudflare Pages previews
app.use(cors({
  origin: (origin, callback) => {
    // No origin = phone apps, server-to-server calls, curl: allowed (they carry their own login token)
    if (!origin || ALLOWED_ORIGINS.has(origin) || isDevOrigin(origin) || isSaiPreview(origin)) return callback(null, true);
    return callback(null, false);
  },
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-api-key'],
  credentials: false, // logins use a token header, not cookies
}));
// Counter bookings carry KYC and parcel photos: allow a bigger body on that one route only
app.use('/api/v1/admin/shipments', express.json({ limit: '25mb' }));
app.use(express.json({ limit: '5mb' }));
app.use(express.urlencoded({ extended: true }));

// Data Sanitization against NoSQL query injection
app.use(mongoSanitize());

// Data Sanitization against XSS
app.use(xss());

// ── Health Check ──────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  const isDbConnected = mongoose.connection.readyState === 1;
  res.json({
    status: 'ok',
    service: 'Sai International Couriers API',
    version: '2.0.0',
    // No database name or host here: this page is public
    database: { status: isDbConnected ? 'connected' : 'disconnected' },
    timestamp: new Date().toISOString(),
  });
});

// ── Free Tier Cost Audit & Quota Monitoring ──────────────────────────────
app.get('/api/v1/cost-audit', (req, res) => {
  res.json({ success: true, ...costService.getCostAuditSummary() });
});

// ── Static File Uploads (Local Storage Fallback) ─────────────────────────
app.use('/uploads', express.static(path.join(__dirname, '../public/uploads')));

// ── API Routes ────────────────────────────────────────────────────────────
app.use('/api/v1/tracking', trackingRoutes);
app.use('/api/v1/bookings', bookingRoutes);
app.use('/api/v1/contact', contactRoutes);
app.use('/api/v1/rates', ratesRoutes);
app.use('/api/v1/content', contentRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/imagekit', imagekitRoutes);
app.use('/api/v1/users', userRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/ai', aiRoutes);
app.use('/api/v1/ecommerce', ecommerceRoutes);
app.use('/api/v1/delivery', deliveryRoutes);
app.use('/api/v1/vendor', vendorRoutes);
app.use('/api/v1/rfq', rfqRoutes);
app.use('/api/v1/enterprise', enterpriseRoutes);
app.use('/api/v1/analytics', analyticsRoutes); // Phase 9
app.use('/api/v1/fleet', fleetRoutes); // Phase 12
app.use('/api/v1/pdf', pdfRoutes); // Phase 13
app.use('/api/v2/external', externalRoutes); // Phase 14 (Headless)
app.use('/api/v1/geo', geoRoutes); // Free Geo Service

// ── 404 Handler ───────────────────────────────────────────────────────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found.` });
});

// ── Global Error Handler ──────────────────────────────────────────────────
app.use((err, req, res, _next) => {
  console.error('Unhandled error:', err.stack);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal server error.',
  });
});

// ── Start ─────────────────────────────────────────────────────────────────
const { verifySMTP } = require('./services/emailService');

connectDB().then(async () => {
  verifySMTP();

  // Security: staff passwords used to be kept in readable form ("displayPassword").
  // Wipe any that are still stored. Real passwords stay hashed in "password".
  try {
    const Admin = require('./models/Admin');
    const wiped = await Admin.collection.updateMany({ displayPassword: { $exists: true } }, { $unset: { displayPassword: '' } });
    if (wiped.modifiedCount) console.log(`🔒 Removed readable passwords from ${wiped.modifiedCount} staff account(s)`);
  } catch (e) {
    console.error('Could not clean stored staff passwords:', e.message);
  }
  
  // Security: demo logins with published passwords are no longer created.
  // If an old demo login still has its published password, lock the demo customer and warn about the rest.
  try {
    const bcrypt = require('bcryptjs');
    const crypto = require('crypto');
    const User = require('./models/User');
    const Admin = require('./models/Admin');
    const demoCustomer = await User.findOne({ email: 'customer@sai.com' }).select('+password');
    if (demoCustomer?.password && await bcrypt.compare('Customer@2026', demoCustomer.password)) {
      demoCustomer.password = crypto.randomBytes(24).toString('hex');
      await demoCustomer.save();
      console.warn('🔒 Locked demo customer login customer@sai.com (its password was public).');
    }
    const driver = await User.findOne({ email: 'driver@sai.com' }).select('+password');
    if (driver?.password && await bcrypt.compare('Driver@2026', driver.password)) {
      console.warn('⚠️  driver@sai.com still uses the old public password — change it now.');
    }
    const admins = await Admin.find({}).select('+password email');
    for (const a of admins) {
      if (a.password && await bcrypt.compare('SaiAdmin@2026', a.password)) {
        console.warn(`⚠️  Admin ${a.email} still uses the old public password — change it in Settings now.`);
      }
    }
  } catch (checkErr) {
    console.error('Default-password check failed:', checkErr.message);
  }

  server.listen(PORT, () => {
    console.log(`\n🚀 Sai Couriers API v2.0 running on http://localhost:${PORT}`);
    console.log(`   Health:   http://localhost:${PORT}/api/health`);
    console.log(`   Tracking: http://localhost:${PORT}/api/v1/tracking/:awb`);
    console.log(`   Content:  http://localhost:${PORT}/api/v1/content/:page`);
    console.log(`   Admin:    http://localhost:${PORT}/api/v1/admin/login\n`);
  });
});

