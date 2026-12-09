import env from '../config/env.js';
import { redactSensitiveData } from '../utils/redact.js';

const errorHandler = (err, req, res, _next) => {
  const statusCode = err.statusCode || 500;
  const safeMessage = redactSensitiveData(err.message || 'Internal server error', [env.mongodbUri]);
  const message =
    env.nodeEnv === 'production' && statusCode >= 500 ? 'Internal server error' : safeMessage;

  if (env.nodeEnv !== 'production') {
    console.error(redactSensitiveData(err.stack || err.message || String(err), [env.mongodbUri]));
  }

  res.status(statusCode).json({
    success: false,
    message,
  });
};

export default errorHandler;
