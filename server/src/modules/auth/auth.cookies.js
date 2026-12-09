import crypto from 'node:crypto';
import env from '../../config/env.js';

const sharedCookieOptions = () => ({
  secure: env.cookieSecure,
  sameSite: env.cookieSameSite,
  path: '/',
  ...(env.cookieDomain ? { domain: env.cookieDomain } : {}),
});

export const setAccessTokenCookie = (res, token) => {
  res.cookie(env.cookieName, token, {
    ...sharedCookieOptions(),
    httpOnly: true,
    maxAge: env.jwtExpiresInMs,
  });
};

export const setCsrfCookie = (res) => {
  const csrfToken = crypto.randomBytes(32).toString('base64url');

  res.cookie(env.csrfCookieName, csrfToken, {
    ...sharedCookieOptions(),
    httpOnly: false,
    maxAge: env.jwtExpiresInMs,
  });

  return csrfToken;
};

export const setAuthSession = (res, accessToken) => {
  setAccessTokenCookie(res, accessToken);
  return setCsrfCookie(res);
};

export const clearAuthCookies = (res) => {
  res.clearCookie(env.cookieName, {
    ...sharedCookieOptions(),
    httpOnly: true,
  });
  res.clearCookie(env.csrfCookieName, {
    ...sharedCookieOptions(),
    httpOnly: false,
  });
};
