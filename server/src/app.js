import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import env from './config/env.js';
import { isDatabaseConnected } from './config/db.js';
import authRoutes from './modules/auth/auth.routes.js';
import adminRoutes from './modules/admin/admin.routes.js';
import cartRoutes from './modules/cart/cart.routes.js';
import categoryRoutes from './modules/categories/category.routes.js';
import orderRoutes from './modules/orders/order.routes.js';
import paymentRoutes from './modules/payments/payment.routes.js';
import { receiveRazorpayWebhook } from './modules/payments/payment.controller.js';
import productRoutes from './modules/products/product.routes.js';
import wishlistRoutes from './modules/wishlist/wishlist.routes.js';
import { csrfProtection } from './middlewares/csrfProtection.js';
import errorHandler from './middlewares/errorHandler.js';
import notFoundHandler from './middlewares/notFoundHandler.js';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin: env.corsAllowLocalhost ? [env.clientUrl, 'http://localhost:5173'] : env.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
  })
);
app.get('/api/v1/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'RPP Aquatics API is running',
  });
});
app.get('/api/v1/health/ready', (req, res) => {
  const databaseConnected = isDatabaseConnected();

  res.status(databaseConnected ? 200 : 503).json({
    success: databaseConnected,
    message: databaseConnected ? 'RPP Aquatics API is ready' : 'RPP Aquatics API is not ready',
    data: {
      database: databaseConnected ? 'connected' : 'disconnected',
    },
  });
});
app.use(
  rateLimit({
    windowMs: env.rateLimitWindowMs,
    max: env.rateLimitMax,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      message: 'Too many requests, please try again later.',
    },
  })
);
app.post(
  '/api/v1/payments/webhook',
  express.raw({ type: 'application/json', limit: '64kb' }),
  receiveRazorpayWebhook
);
app.use(
  express.json({
    limit: '16kb',
    verify: (req, _res, buffer) => {
      req.rawJsonBody = buffer.toString('utf8');
    },
  })
);
app.use(express.urlencoded({ extended: true, limit: '16kb' }));
app.use(cookieParser());
app.use(csrfProtection);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/admin', adminRoutes);
app.use('/api/v1/cart', cartRoutes);
app.use('/api/v1/categories', categoryRoutes);
app.use('/api/v1/orders', orderRoutes);
app.use('/api/v1/payments', paymentRoutes);
app.use('/api/v1/products', productRoutes);
app.use('/api/v1/wishlist', wishlistRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
