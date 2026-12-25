import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5105';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_roles_test';
process.env.JWT_SECRET = 'roles-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';

let app;
let User;
let env;
let memoryServer;
let server;
let baseUrl;

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const request = async (path, { method = 'GET', body, user } = {}) => {
  const headers = {
    origin: TRUSTED_ORIGIN,
    'x-requested-with': 'XMLHttpRequest',
  };
  if (body !== undefined) {
    headers['content-type'] = 'application/json';
  }
  if (user) {
    const cookies = {
      [env.cookieName]: signAccessToken(user._id),
      [env.csrfCookieName]: 'roles-test-csrf-token',
    };
    headers.cookie = buildCookieHeader(cookies);
    headers['x-csrf-token'] = cookies[env.csrfCookieName];
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let parsedBody = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }
  return { status: response.status, body: parsedBody };
};

const createUser = ({ name, email, role }) =>
  User.create({ name, email, password: VALID_PASSWORD, role });

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_roles_test'));
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: env } = await import('../src/config/env.js'));
  await User.syncIndexes();

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await User.deleteMany({});
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

describe('Role-based access control boundaries', () => {
  const sampleId = new mongoose.Types.ObjectId().toString();

  const adminRoutes = [
    { path: '/api/v1/admin/dashboard', method: 'GET' },
    { path: '/api/v1/admin/products', method: 'GET' },
    { path: '/api/v1/admin/categories', method: 'GET' },
    { path: '/api/v1/admin/stock-purchases', method: 'GET' },
    {
      path: '/api/v1/admin/stock-purchases',
      method: 'POST',
      body: {
        productId: sampleId,
        supplierName: 'Aquatics Wholesale',
        quantity: 5,
        unitCost: 100,
        purchaseDate: '2026-01-10',
      },
    },
    { path: '/api/v1/admin/orders', method: 'GET' },
    { path: `/api/v1/admin/orders/${sampleId}`, method: 'GET' },
    {
      path: `/api/v1/admin/orders/${sampleId}/status`,
      method: 'PATCH',
      body: { status: 'confirmed' },
    },
  ];

  const customerRoutes = [
    { path: '/api/v1/cart', method: 'GET' },
    {
      path: '/api/v1/cart/items',
      method: 'POST',
      body: { productId: sampleId, quantity: 1 },
    },
    {
      path: `/api/v1/cart/items/${sampleId}`,
      method: 'PATCH',
      body: { quantity: 2 },
    },
    { path: `/api/v1/cart/items/${sampleId}`, method: 'DELETE' },
    { path: '/api/v1/cart', method: 'DELETE' },
    { path: '/api/v1/orders', method: 'GET' },
    { path: `/api/v1/orders/${sampleId}`, method: 'GET' },
    {
      path: '/api/v1/orders',
      method: 'POST',
      body: {
        idempotencyKey: 'roles-boundary-idempotency-1234',
        shippingAddress: {
          recipientName: 'Test User',
          phone: '+91 98765 43210',
          addressLine1: '12 Example Road',
          addressLine2: '',
          city: 'Pune',
          state: 'Maharashtra',
          postalCode: '411001',
          countryCode: 'IN',
        },
      },
    },
  ];

  it('returns 403 when a customer accesses any /api/v1/admin/* route', async () => {
    const customer = await createUser({
      name: 'Customer',
      email: 'rbac-customer@example.com',
      role: 'customer',
    });

    for (const route of adminRoutes) {
      const response = await request(route.path, {
        method: route.method,
        body: route.body,
        user: customer,
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for customer on ${route.method} ${route.path}, got ${response.status}`
      );
      assert.equal(response.body.success, false);
    }
  });

  it('returns 403 when an admin accesses any /api/v1/cart or /api/v1/orders route', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'rbac-admin@example.com',
      role: 'admin',
    });

    for (const route of customerRoutes) {
      const response = await request(route.path, {
        method: route.method,
        body: route.body,
        user: admin,
      });
      assert.equal(
        response.status,
        403,
        `Expected 403 for admin on ${route.method} ${route.path}, got ${response.status}`
      );
      assert.equal(response.body.success, false);
    }
  });

  it('returns 401 when an unauthenticated guest accesses any admin, cart, or order route', async () => {
    for (const route of [...adminRoutes, ...customerRoutes]) {
      const response = await request(route.path, {
        method: route.method,
        body: route.body,
      });
      assert.equal(
        response.status,
        401,
        `Expected 401 for guest on ${route.method} ${route.path}, got ${response.status}`
      );
      assert.equal(response.body.success, false);
    }
  });
});
