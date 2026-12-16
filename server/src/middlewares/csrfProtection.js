import crypto from 'node:crypto';
import env from '../config/env.js';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
const REQUIRED_REQUESTED_WITH = 'xmlhttprequest';

const normalizeOrigin = (value) => {
  try {
    return new URL(value).origin;
  } catch {
    return null;
  }
};

const trustedOrigins = new Set([normalizeOrigin(env.clientUrl)].filter(Boolean));

if (env.corsAllowLocalhost) {
  trustedOrigins.add('http://localhost:5173');
}

const getRequestOrigin = (req) => {
  const origin = req.get('origin');

  if (origin) {
    return normalizeOrigin(origin);
  }

  const referer = req.get('referer');

  if (!referer) {
    return null;
  }

  return normalizeOrigin(referer);
};

const safeEqual = (left, right) => {
  const leftBuffer = Buffer.from(String(left));
  const rightBuffer = Buffer.from(String(right));

  return (
    leftBuffer.length === rightBuffer.length && crypto.timingSafeEqual(leftBuffer, rightBuffer)
  );
};

const reject = (res, message) =>
  res.status(403).json({
    success: false,
    message,
  });

/**
 * CSRF protection for cookie-authenticated, state-changing requests:
 * 1. If the browser supplies an Origin/Referer, it must be the trusted frontend.
 * 2. A custom header is required, which cross-site HTML forms cannot send.
 * 3. When an auth cookie is present, a double-submit CSRF token must match.
 */
export const csrfProtection = (req, res, next) => {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const requestOrigin = getRequestOrigin(req);

  if (requestOrigin && !trustedOrigins.has(requestOrigin)) {
    return reject(res, 'Request origin is not allowed');
  }

  const requestedWith = req.get('x-requested-with');

  if (!requestedWith || requestedWith.toLowerCase() !== REQUIRED_REQUESTED_WITH) {
    return reject(res, 'Missing required custom request header');
  }

  const hasAuthCookie = Boolean(req.cookies?.[env.cookieName]);

  if (hasAuthCookie) {
    const headerToken = req.get('x-csrf-token');
    const cookieToken = req.cookies?.[env.csrfCookieName];

    if (!headerToken || !cookieToken || !safeEqual(headerToken, cookieToken)) {
      return reject(res, 'Invalid or missing CSRF token');
    }
  }

  return next();
};

export default csrfProtection;
