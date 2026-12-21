import crypto from 'node:crypto';

const HEALTH_PATH = '/api/v1/health';
const ROBOTS_PATH = '/robots.txt';

const safeEqual = (left, right) => {
  const leftBuf = Buffer.from(String(left));
  const rightBuf = Buffer.from(String(right));
  return leftBuf.length === rightBuf.length && crypto.timingSafeEqual(leftBuf, rightBuf);
};

/**
 * Optional shared-secret gate so a hosted develop API only accepts requests
 * forwarded through the Cloudflare Pages /api/* proxy (preventing direct calls
 * to the Render URL from bypassing Cloudflare's develop Basic Auth gate).
 *
 * Disabled when PROXY_SHARED_SECRET is unset (e.g. local development).
 * Allows GET /api/v1/health and GET /robots.txt for Render health checks/crawlers.
 */
export const createProxySharedSecretMiddleware = (sharedSecret) => (req, res, next) => {
  if (!sharedSecret) {
    return next();
  }

  if (
    req.method === 'GET' &&
    (req.path === HEALTH_PATH || req.path === ROBOTS_PATH)
  ) {
    return next();
  }

  const provided = req.get('x-proxy-secret');
  if (!provided || !safeEqual(provided, sharedSecret)) {
    return res.status(403).json({
      success: false,
      message: 'Forbidden',
    });
  }

  return next();
};
