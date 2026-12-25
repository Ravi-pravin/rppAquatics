import assert from 'node:assert/strict';
import { test } from 'node:test';
import { onRequest as edgeMiddleware } from '../functions/_middleware.js';
import { onRequest as apiProxy } from '../functions/api/[[path]].js';

const okNext = async () =>
  new Response('<html>ok</html>', {
    status: 200,
    headers: { 'Content-Type': 'text/html' },
  });

test('edge middleware serves public robots.txt disallowing /admin and passes pages through without noindex', async () => {
  const page = await edgeMiddleware({
    request: new Request('https://rppaquatics.pages.dev/products'),
    env: {},
    next: okNext,
  });
  assert.equal(page.status, 200);
  assert.equal(page.headers.get('X-Robots-Tag'), null);

  const robots = await edgeMiddleware({
    request: new Request('https://rppaquatics.pages.dev/robots.txt'),
    env: {},
    next: okNext,
  });
  assert.equal(robots.status, 200);
  assert.equal(robots.headers.get('X-Robots-Tag'), null);
  assert.equal(await robots.text(), 'User-agent: *\nAllow: /\nDisallow: /admin\n');
});

test('API proxy forwards cookies, Origin, and CSRF headers to Render API_ORIGIN', async () => {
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
    request: new Request('https://rppaquatics.pages.dev/api/v1/auth/login?from=test', {
      method: 'POST',
      headers: {
        Origin: 'https://rppaquatics.pages.dev',
        Cookie: 'rpp_csrf=token123',
        'X-CSRF-Token': 'token123',
        'X-Requested-With': 'XMLHttpRequest',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: 'a@example.com', password: 'Password123!' }),
    }),
    env: { API_ORIGIN: 'https://rpp-aquatics-api.onrender.com' },
    fetchImpl: mockFetch,
  });

  assert.equal(response.status, 200);
  assert.equal(
    capturedUrl,
    'https://rpp-aquatics-api.onrender.com/api/v1/auth/login?from=test'
  );
  assert.equal(capturedOptions.headers.get('origin'), 'https://rppaquatics.pages.dev');
  assert.equal(capturedOptions.headers.get('cookie'), 'rpp_csrf=token123');
  assert.equal(capturedOptions.headers.get('x-csrf-token'), 'token123');
  assert.equal(capturedOptions.headers.get('x-requested-with'), 'XMLHttpRequest');
  assert.match(response.headers.get('set-cookie'), /rpp_access_token=abc/);
});

test('API proxy returns 503 when API_ORIGIN is missing or invalid', async () => {
  const response = await apiProxy({
    request: new Request('https://rppaquatics.pages.dev/api/v1/products'),
    env: {},
  });
  assert.equal(response.status, 503);
});
