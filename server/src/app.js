import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import env from './config/env.js';
import { isDatabaseConnected } from './config/db.js';
import authRoutes from './modules/auth/auth.routes.js';
import { csrfProtection } from './middlewares/csrfProtection.js';
import errorHandler from './middlewares/errorHandler.js';
import notFoundHandler from './middlewares/notFoundHandler.js';

const app = express();

app.set('trust proxy', 1);

app.use(helmet());
app.use(
  cors({
    origin:
      env.nodeEnv === 'development'
        ? [env.clientUrl, 'http://localhost:5173']
        : env.clientUrl,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-CSRF-Token', 'X-Requested-With'],
  })
);
app.use(express.json({ limit: '16kb' }));
app.use(express.urlencoded({ extended: true, limit: '16kb' }));
app.use(cookieParser());
app.use(csrfProtection);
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
app.use('/api/v1/auth', authRoutes);
app.use(notFoundHandler);
app.use(errorHandler);

export default app;
