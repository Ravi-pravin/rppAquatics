import crypto from 'node:crypto';
import jsonwebtoken from 'jsonwebtoken';
import ApiError from '../../utils/ApiError.js';

const GOOGLE_JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const GOOGLE_ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const JWKS_TIMEOUT_MS = 10_000;

let cachedKeys = null;
let cacheExpiresAt = 0;
let testVerifierOverride = null;

const parseMaxAgeMs = (cacheControlHeader) => {
  const match = /max-age=(\d+)/i.exec(cacheControlHeader || '');
  if (!match) return DEFAULT_CACHE_TTL_MS;
  const seconds = Number.parseInt(match[1], 10);
  if (!Number.isFinite(seconds) || seconds <= 0) return DEFAULT_CACHE_TTL_MS;
  return Math.min(seconds * 1000, 60 * 60 * 1000);
};

const fetchGoogleJwks = async (forceRefresh = false) => {
  const now = Date.now();
  if (!forceRefresh && cachedKeys && now < cacheExpiresAt) {
    return cachedKeys;
  }

  let response;
  try {
    response = await fetch(GOOGLE_JWKS_URL, {
      signal: AbortSignal.timeout(JWKS_TIMEOUT_MS),
    });
  } catch {
    throw new ApiError(503, 'Unable to verify Google sign-in right now. Please try again.');
  }

  if (!response.ok) {
    throw new ApiError(503, 'Unable to verify Google sign-in right now. Please try again.');
  }

  const data = await response.json();
  if (!Array.isArray(data?.keys) || data.keys.length === 0) {
    throw new ApiError(503, 'Unable to verify Google sign-in right now. Please try again.');
  }

  cachedKeys = data.keys;
  cacheExpiresAt = now + parseMaxAgeMs(response.headers.get('cache-control'));
  return cachedKeys;
};

const sanitizeGoogleAvatarUrl = (value) => {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 500) return '';

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    return parsed.toString();
  } catch {
    return '';
  }
};

export const setGoogleTokenVerifierForTests = (verifier) => {
  testVerifierOverride = typeof verifier === 'function' ? verifier : null;
};

export const verifyGoogleIdToken = async (idToken, expectedClientId) => {
  if (!expectedClientId) {
    throw new ApiError(503, 'Google sign-in is not configured on this server');
  }

  if (testVerifierOverride) {
    return testVerifierOverride(idToken, expectedClientId);
  }

  const decoded = jsonwebtoken.decode(idToken, { complete: true });
  const kid = decoded?.header?.kid;
  const alg = decoded?.header?.alg;

  if (!decoded || alg !== 'RS256' || typeof kid !== 'string' || !kid) {
    throw new ApiError(401, 'Invalid Google sign-in token');
  }

  let keys = await fetchGoogleJwks(false);
  let matchingJwk = keys.find((key) => key.kid === kid);

  if (!matchingJwk) {
    keys = await fetchGoogleJwks(true);
    matchingJwk = keys.find((key) => key.kid === kid);
  }

  if (!matchingJwk) {
    throw new ApiError(401, 'Invalid Google sign-in token');
  }

  let payload;
  try {
    const publicKey = crypto.createPublicKey({ key: matchingJwk, format: 'jwk' });
    payload = jsonwebtoken.verify(idToken, publicKey, {
      algorithms: ['RS256'],
      audience: expectedClientId,
      issuer: GOOGLE_ISSUERS,
    });
  } catch {
    throw new ApiError(401, 'Invalid or expired Google sign-in token');
  }

  if (
    !payload ||
    typeof payload !== 'object' ||
    typeof payload.sub !== 'string' ||
    !payload.sub.trim() ||
    typeof payload.email !== 'string' ||
    !payload.email.trim() ||
    payload.email_verified !== true
  ) {
    throw new ApiError(401, 'A verified Google email address is required');
  }

  return {
    googleId: payload.sub.trim(),
    email: payload.email.trim().toLowerCase(),
    name: typeof payload.name === 'string' ? payload.name.trim() : '',
    avatarUrl: sanitizeGoogleAvatarUrl(payload.picture),
  };
};
