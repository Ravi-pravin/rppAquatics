import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest as edgeMiddleware } from '../functions/_middleware.js';
import { onRequest as apiProxy } from '../functions/api/[[path]].js';

const basicHeader = (user, pass) => `Basic ${btoa(`${user}:${pass}`)}`;

const okNext = async () =>
  new Response('<html>ok</html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });

test('develop middleware requires Basic Auth, sets noindex, and fails closed if credentials are missing', async () => {
  const missingCreds = await edgeMiddleware({
    request: new Request('https://dev.rppaquatics.pages.dev/products'),
    env: { APP_ENV: 'develop' },
    next: okNext,
  });
  assert.equal(missingCreds.status, 503);
  assert.equal(missingCreds.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  const unauthenticated = await edgeMiddleware({
    request: new Request('https://dev.rppaquatics.pages.dev/products'),
    env: {
      APP_ENV: 'develop',
      DEVELOP_BASIC_AUTH_USER: 'reviewer',
      DEVELOP_BASIC_AUTH_PASS: 's3cr3t-pass',
    },
    next: okNext,
  });
  assert.equal(unauthenticated.status, 401);
  assert.match(unauthenticated.headers.get('WWW-Authenticate'), /^Basic /);
  assert.equal(unauthenticated.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  const wrongPassword = await edgeMiddleware({
    request: new Request('https://dev.rppaquatics.pages.dev/products', {
      headers: { Authorization: basicHeader('reviewer', 'wrong') },
    }),
    env: {
      APP_ENV: 'develop',
      DEVELOP_BASIC_AUTH_USER: 'reviewer',
      DEVELOP_BASIC_AUTH_PASS: 's3cr3t-pass',
    },
    next: okNext,
  });
  assert.equal(wrongPassword.status, 401);

  const authorized = await edgeMiddleware({
    request: new Request('https://dev.rppaquatics.pages.dev/products', {
      headers: { Authorization: basicHeader('reviewer', 's3cr3t-pass') },
    }),
    env: {
      APP_ENV: 'develop',
      DEVELOP_BASIC_AUTH_USER: 'reviewer',
      DEVELOP_BASIC_AUTH_PASS: 's3cr3t-pass',
    },
    next: okNext,
  });
  assert.equal(authorized.status, 200);
  assert.equal(authorized.headers.get('X-Robots-Tag'), 'noindex, nofollow');
});

test('develop serves Disallow: / robots.txt; production never enables Basic Auth or noindex', async () => {
  const devRobots = await edgeMiddleware({
    request: new Request('https://dev.rppaquatics.pages.dev/robots.txt'),
    env: {
      APP_ENV: 'develop',
      DEVELOP_BASIC_AUTH_USER: 'reviewer',
      DEVELOP_BASIC_AUTH_PASS: 's3cr3t-pass',
    },
    next: okNext,
  });
  assert.equal(devRobots.status, 200);
  assert.equal(await devRobots.text(), 'User-agent: *\nDisallow: /\n');
  assert.equal(devRobots.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  // Even if someone accidentally sets DEVELOP_BASIC_AUTH_* on production, production ignores them.
  const prodPage = await edgeMiddleware({
    request: new Request('https://rppaquatics.pages.dev/products'),
    env: {
      APP_ENV: 'production',
      DEVELOP_BASIC_AUTH_USER: 'reviewer',
      DEVELOP_BASIC_AUTH_PASS: 's3cr3t-pass',
    },
    next: okNext,
  });
  assert.equal(prodPage.status, 200);
  assert.equal(prodPage.headers.get('X-Robots-Tag'), null);

  const prodRobots = await edgeMiddleware({
    request: new Request('https://rppaquatics.pages.dev/robots.txt'),
    env: { APP_ENV: 'production' },
    next: okNext,
  });
  assert.equal(prodRobots.status, 200);
  assert.equal(prodRobots.headers.get('X-Robots-Tag'), null);
  assert.equal((await prodRobots.text()).includes('Allow: /'), true);
});

test('middleware fails closed with 503 if APP_ENV is missing or invalid', async () => {
  const missingEnv = await edgeMiddleware({
    request: new Request('https://rppaquatics.pages.dev/'),
    env: {},
    next: okNext,
  });
  assert.equal(missingEnv.status, 503);
  assert.equal(missingEnv.headers.get('X-Robots-Tag'), 'noindex, nofollow');
});

test('API proxy forwards cookies and CSRF headers while stripping Basic Auth Authorization', async () => {
  let capturedUrl = '';
  let capturedOptions = null;

  const mockFetch = async (url, options) => {
    capturedUrl = url;
    capturedOptions = options;
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Set-Cookie': 'rpp_access_token=abc; Path=/; HttpOnly; Secure; SameSite=Lax',
      },
    });
  };

  const response = await apiProxy({
    request: new Request('https://dev.rppaquatics.pages.dev/api/v1/auth/login?from=test', {
      method: 'POST',
      headers: {
        Authorization: basicHeader('reviewer', 's3cr3t-pass'),
        Origin: 'https://dev.rppaquatics.pages.dev',
        Cookie: 'rpp_csrf=token123',
        'X-CSRF-Token': 'token123',
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'a@example.com', password: 'Password123!' }),
    }),
    env: { API_ORIGIN: 'https://rpp-aquatics-api-develop.onrender.com' },
    fetchImpl: mockFetch,
  });

  assert.equal(response.status, 200);
  assert.equal(
    capturedUrl,
    'https://rpp-aquatics-api-develop.onrender.com/api/v1/auth/login?from=test'
  );
  assert.equal(capturedOptions.headers.get('authorization'), null);
  assert.equal(capturedOptions.headers.get('origin'), 'https://dev.rppaquatics.pages.dev');
  assert.equal(capturedOptions.headers.get('cookie'), 'rpp_csrf=token123');
  assert.equal(capturedOptions.headers.get('x-csrf-token'), 'token123');
  assert.equal(capturedOptions.headers.get('x-requested-with'), 'XMLHttpRequest');
  assert.equal(capturedOptions.headers.get('x-proxy-secret'), null);
  assert.match(response.headers.get('set-cookie'), /rpp_access_token=abc/);
});

test('API proxy overwrites spoofed X-Proxy-Secret with configured PROXY_SHARED_SECRET', async () => {
  let forwardedSecret = null;

  const mockFetch = async (_url, options) => {
    forwardedSecret = options.headers.get('x-proxy-secret');
    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  };

  const response = await apiProxy({
    request: new Request('https://dev.rppaquatics.pages.dev/api/v1/products', {
      headers: { 'X-Proxy-Secret': 'spoofed-by-caller' },
    }),
    env: {
      API_ORIGIN: 'https://rpp-aquatics-api-develop.onrender.com',
      PROXY_SHARED_SECRET: 'real-shared-secret-value-1234',
    },
    fetchImpl: mockFetch,
  });

  assert.equal(response.status, 200);
  assert.equal(forwardedSecret, 'real-shared-secret-value-1234');
});
