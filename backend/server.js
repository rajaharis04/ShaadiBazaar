// ============================================================
// SHAADI BAZAAR — Express Server Entry Point
// ============================================================

const express = require('express');
const cors = require('cors');
const dotenv = require('dotenv');
const path = require('path');
const {
  Counter,
  Histogram,
  Registry,
  collectDefaultMetrics,
  contentType
} = require('@prometheus-io/client');

dotenv.config();

const app = express();
const PORT = process.env.PORT || 5001;
const metricsRegistry = new Registry();
collectDefaultMetrics({ register: metricsRegistry });
const httpRequests = new Counter({
  name: 'http_requests_total',
  help: 'Total number of HTTP requests',
  labelNames: ['method', 'status_code'],
  registers: [metricsRegistry]
});
const httpRequestDuration = new Histogram({
  name: 'http_request_duration_seconds',
  help: 'HTTP request duration in seconds',
  labelNames: ['method', 'status_code'],
  buckets: [0.005, 0.01, 0.025, 0.05, 0.1, 0.25, 0.5, 1, 2.5, 5],
  registers: [metricsRegistry]
});
const allowedOrigins = new Set([
  process.env.FRONTEND_URL,
  'http://127.0.0.1:5500',
  'http://localhost:5500',
  'http://localhost:3000'
].filter(Boolean));

app.use(cors({
  origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));
app.use((req, res, next) => {
  const stopTimer = httpRequestDuration.startTimer({ method: req.method });
  res.once('finish', () => {
    const labels = { method: req.method, status_code: String(res.statusCode) };
    httpRequests.inc(labels);
    stopTimer(labels);
  });
  next();
});

// Request logger (development)
if (process.env.NODE_ENV === 'development') {
  app.use((req, _res, next) => {
    console.log(`[${new Date().toISOString()}] ${req.method} ${req.url}`);
    next();
  });
}

// ============================================================
// ROUTES
// ============================================================
const authRoutes = require('./routes/auth.routes');
const productRoutes = require('./routes/product.routes');
const serviceRoutes = require('./routes/service.routes');
const orderRoutes = require('./routes/order.routes');
const bookingRoutes = require('./routes/booking.routes');
const adminRoutes = require('./routes/admin.routes');
const categoryRoutes = require('./routes/category.routes');
const cartRoutes = require('./routes/cart.routes');
const reviewRoutes = require('./routes/review.routes');
const uploadRoutes = require('./routes/upload.routes');

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/services', serviceRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/bookings', bookingRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/uploads', uploadRoutes);

// ============================================================
// HEALTH CHECK
// ============================================================
app.get('/', (_req, res) => {
  res.json({
    success: true,
    message: '💍 Shaadi Bazaar API is running!',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', uptime: process.uptime() });
});

app.get('/api/ready', async (_req, res) => {
  try {
    await require('./db').query('SELECT 1');
    res.json({ status: 'ready' });
  } catch (error) {
    console.error('Readiness check failed:', error.message);
    res.status(503).json({ status: 'not_ready' });
  }
});

app.get('/metrics', async (_req, res, next) => {
  try {
    res.set('Content-Type', contentType);
    res.end(await metricsRegistry.metrics());
  } catch (error) {
    next(error);
  }
});

// ============================================================
// 404 HANDLER
// ============================================================
app.use((_req, res) => {
  res.status(404).json({ success: false, message: 'Route not found' });
});

// ============================================================
// GLOBAL ERROR HANDLER
// ============================================================
app.use((err, _req, res, _next) => {
  console.error('Error:', err.message);
  res.status(err.status || 500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

// ============================================================
// START SERVER
// ============================================================
if (require.main === module) {
  if (!process.env.JWT_SECRET) {
    throw new Error('JWT_SECRET must be configured');
  }
  require('./storage').validateStorageConfig();

  const pool = require('./db');
  pool.query('SELECT 1')
    .then(() => {
      app.listen(PORT, () => {
        console.log(`\nShaadi Bazaar API listening on port ${PORT}`);
        console.log(`Environment: ${process.env.NODE_ENV || 'development'}\n`);
      });
    })
    .catch((error) => {
      console.error('Unable to connect to PostgreSQL:', error.message);
      process.exitCode = 1;
    });
}

module.exports = app;
