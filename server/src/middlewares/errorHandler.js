import { ZodError } from 'zod';
import env from '../config/env.js';
import { redactSensitiveData } from '../utils/redact.js';

const errorHandler = (err, req, res, _next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal server error';

  if (err instanceof ZodError) {
    statusCode = 400;
    message = 'Validation failed';
  } else if (err?.name === 'ValidationError') {
    statusCode = 400;
    message = 'Validation failed';
  } else if (err?.name === 'CastError') {
    statusCode = 400;
    message = 'Invalid request data';
  } else if (err?.code === 11000) {
    statusCode = 409;
    message = 'A record with these details already exists';
  }

  const safeMessage = redactSensitiveData(message, [
    env.mongodbUri,
    env.jwtSecret,
    env.razorpayKeySecret,
    env.razorpayWebhookSecret,
  ]);
  const responseMessage =
    env.nodeEnv === 'production' && statusCode >= 500 ? 'Internal server error' : safeMessage;

  if (statusCode >= 500) {
    console.error(
      redactSensitiveData(err.stack || err.message || String(err), [
        env.mongodbUri,
        env.jwtSecret,
        env.razorpayKeySecret,
        env.razorpayWebhookSecret,
      ])
    );
  } else if (env.nodeEnv !== 'production') {
    console.warn(`${statusCode} ${safeMessage}`);
  }

  res.status(statusCode).json({
    success: false,
    message: responseMessage,
  });
};

export default errorHandler;
