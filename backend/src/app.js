import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { tenantResolver } from './middleware/tenantResolver.js';
import { enforceClientRegistration } from './middleware/license.js';

import authRoutes from './routes/auth.js';
import billRoutes from './routes/bills.js';
import itemRoutes from './routes/items.js';
import customerRoutes from './routes/customers.js';
import supplierRoutes from './routes/suppliers.js';
import purchaseRoutes from './routes/purchases.js';
import expenseRoutes from './routes/expenses.js';
import dayCloseRoutes from './routes/dayclose.js';
import reportRoutes from './routes/reports.js';
import settingRoutes from './routes/settings.js';
import categoryRoutes from './routes/categories.js';
import transliterateRoutes from './routes/transliterate.js';
import retailerRoutes from './routes/retailers.js';

import { connectDB } from './config/db.js';

dotenv.config();

const app = express();

// Restore original request URL if rewritten by Vercel serverless function
app.use((req, res, next) => {
  if (req.query && req.query.__path !== undefined) {
    const rawPath = Array.isArray(req.query.__path) ? req.query.__path.join('/') : req.query.__path;
    req.url = `/${rawPath}`;
    delete req.query.__path;
  } else if (req.url === '/api/index.js' || req.url.startsWith('/api/index.js')) {
    const original = req.headers['x-matched-path'] || req.headers['x-forwarded-uri'] || req.url.replace(/^\/api\/index\.js/, '');
    if (original) {
      req.url = original.startsWith('/') ? original : `/${original}`;
    }
  }
  next();
});

// Global Permissive CORS middleware for cross-origin Vercel deployments
app.use((req, res, next) => {
  const origin = req.headers.origin || '*';
  res.header('Access-Control-Allow-Origin', origin);
  res.header('Access-Control-Allow-Credentials', 'true');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, PATCH, OPTIONS');
  const requestHeaders = req.headers['access-control-request-headers'];
  res.header(
    'Access-Control-Allow-Headers',
    requestHeaders || 'Origin, X-Requested-With, Content-Type, Accept, Authorization, X-Customer-Code, X-Customer-Id, X-Language, x-language, *'
  );

  // Immediately respond to OPTIONS preflight without waiting for DB or routes
  if (req.method === 'OPTIONS') {
    return res.status(200).end();
  }
  next();
});

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Ensure database connection is ready for serverless requests
app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (err) {
    next(err);
  }
});

app.use(tenantResolver);
app.use(enforceClientRegistration);

// Routes
app.use('/api/auth', authRoutes);
app.use('/api/bills', billRoutes);
app.use('/api/items', itemRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/customers', customerRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/purchases', purchaseRoutes);
app.use('/api/expenses', expenseRoutes);
app.use('/api/dayclose', dayCloseRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/settings', settingRoutes);
app.use('/api/transliterate', transliterateRoutes);
app.use('/api/retailers', retailerRoutes);

app.get('/', (req, res) => {
  res.json({
    status: 'online',
    service: 'Simple Retail & Petti Shop Billing API',
    health: '/api/health',
    time: new Date().toISOString()
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'Simple Retail & Petti Shop Billing',
    tenant: req.customerCode,
    timestamp: new Date().toISOString()
  });
});

app.use((err, req, res, next) => {
  console.error('[API Error]:', err);
  res.status(500).json({
    message: err.message || 'Internal Server Error',
    error: process.env.NODE_ENV === 'development' ? err.stack : undefined
  });
});

export default app;
