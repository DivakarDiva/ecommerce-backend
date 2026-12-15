/**
 * ShopSphere E-Commerce Backend Server
 * Node.js & Express RESTful API with MySQL connection pooling, JWT & Google OAuth 2.0.
 */

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const dotenv = require('dotenv');

dotenv.config();

// Route imports
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const reviewRoutes = require('./routes/reviewRoutes');

const pool = require('./config/db');
const { initializeDatabase } = require('./config/initSchema');
const { notFoundHandler, errorHandler } = require('./middleware/errorMiddleware');

const app = express();
const PORT = process.env.PORT || 5000;
const CLIENT_URL = process.env.CLIENT_URL || 'http://localhost:3000';

// Trust reverse proxy (required for express-rate-limit on Vercel/Render)
app.set('trust proxy', 1);

// Security Headers with Helmet
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    contentSecurityPolicy: false // Allows loading images from external CDNs (Unsplash, etc.)
  })
);

// CORS configuration
const allowedOrigins = [
  CLIENT_URL,
  'http://localhost:3000',
  'http://127.0.0.1:3000'
];

app.use(
  cors({
    origin: function (origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        callback(null, true); // Allow during local development
      }
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
  })
);

// General Rate Limiting to prevent API abuse
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 500, // Limit each IP to 500 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP. Please try again after 15 minutes.'
  }
});
app.use('/api', limiter);

// Request body parsers
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// HTTP Request Logger
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}

// Root & Health Check APIs
app.get('/', (req, res) => {
  res.status(200).json({
    status: 'online',
    appName: 'ShopSphere E-Commerce API',
    healthCheck: '/api/health'
  });
});

app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'online',
    appName: 'ShopSphere E-Commerce API',
    version: '1.0.0',
    timestamp: new Date().toISOString()
  });
});

// Protected One-Time Cloud Database Setup Endpoint (creates tables in whatever DB_NAME is active, e.g. defaultdb)
app.get('/api/init-db', async (req, res) => {
  try {
    const expectedKey = process.env.DB_INIT_KEY || process.env.JWT_SECRET;
    if (!expectedKey || req.query.key !== expectedKey) {
      return res.status(403).json({
        success: false,
        message: 'Forbidden: valid ?key= matching JWT_SECRET is required.'
      });
    }
    const result = await initializeDatabase(pool);
    return res.status(200).json({
      success: true,
      database: process.env.DB_NAME || 'shopsphere_db',
      ...result
    });
  } catch (err) {
    console.error('[Init DB Error]', err);
    return res.status(500).json({
      success: false,
      message: err.message
    });
  }
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/reviews', reviewRoutes);

// 404 & Centralized Error Handlers
app.use(notFoundHandler);
app.use(errorHandler);

// Start HTTP Server (skipped in serverless environments like Vercel)
if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`\n=================================================`);
    console.log(`  ShopSphere Server running on port ${PORT}`);
    console.log(`  Health Check: http://localhost:${PORT}/api/health`);
    console.log(`  Client Origin: ${CLIENT_URL}`);
    console.log(`=================================================\n`);
  });
}

module.exports = app;
