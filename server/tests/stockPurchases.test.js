import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5106';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_stock_purchases_test';
process.env.JWT_SECRET = 'stock-purchases-test-only-jwt-secret-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';

let app;
let User;
let Product;
let StockPurchase;
let env;
let memoryReplicaSet;
let server;
let baseUrl;

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const api = async (path, { method = 'GET', body, user, csrf = true } = {}) => {
  const headers = {
    origin: TRUSTED_ORIGIN,
    'x-requested-with': 'XMLHttpRequest',
  };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (user) {
    const cookies = {
      [env.cookieName]: signAccessToken(user._id),
      [env.csrfCookieName]: 'stock-purchase-csrf-token',
    };
    headers.cookie = buildCookieHeader(cookies);
    if (csrf) headers['x-csrf-token'] = cookies[env.csrfCookieName];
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

const createUser = ({ name, email, role = 'customer' }) =>
  User.create({ name, email, password: VALID_PASSWORD, role });

const createProduct = (overrides = {}) =>
  Product.create({
    name: `Java Fern ${Math.random().toString(16).slice(2, 6)}`,
    slug: `java-fern-${Math.random().toString(16).slice(2, 8)}`,
    description: 'A hardy aquarium plant for planted tanks.',
    sku: `SKU-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
    price: 250,
    discountPrice: null,
    stockQuantity: 10,
    isActive: true,
    ...overrides,
  });

const pastDate = '2026-01-15';

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_stock_purchases_test'));
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: StockPurchase } = await import('../src/modules/stockPurchases/stockPurchase.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    StockPurchase.syncIndexes(),
  ]);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    StockPurchase.deleteMany({}),
  ]);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryReplicaSet) await memoryReplicaSet.stop();
});

describe('Stock Purchases API', () => {
  it('enforces admin-only access (401 for guests, 403 for customers, 403 without CSRF)', async () => {
    const customer = await createUser({
      name: 'Customer',
      email: 'sp-customer@example.com',
      role: 'customer',
    });
    const admin = await createUser({
      name: 'Admin',
      email: 'sp-admin@example.com',
      role: 'admin',
    });
    const product = await createProduct({ stockQuantity: 5 });
    const payload = {
      productId: product._id.toString(),
      supplierName: 'Aqua Farms',
      quantity: 4,
      unitCost: 120.5,
      purchaseDate: pastDate,
      notes: 'Morning shipment',
    };

    const guestList = await api('/api/v1/admin/stock-purchases');
    const guestCreate = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      body: payload,
    });
    const customerList = await api('/api/v1/admin/stock-purchases', { user: customer });
    const customerCreate = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: customer,
      body: payload,
    });
    const adminNoCsrf = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      csrf: false,
      body: payload,
    });

    assert.equal(guestList.status, 401);
    assert.equal(guestCreate.status, 401);
    assert.equal(customerList.status, 403);
    assert.equal(customerCreate.status, 403);
    assert.equal(adminNoCsrf.status, 403);
    assert.equal((await Product.findById(product._id)).stockQuantity, 5);
    assert.equal(await StockPurchase.countDocuments({}), 0);
  });

  it('records a stock purchase and increases product stock by the exact quantity in one transaction', async () => {
    const admin = await createUser({
      name: 'Stock Admin',
      email: 'sp-record-admin@example.com',
      role: 'admin',
    });
    const product = await createProduct({ name: 'Anubias Nana', sku: 'PLANT-ANUBIAS', stockQuantity: 7 });

    const response = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      body: {
        productId: product._id.toString(),
        supplierName: 'Green Reef Nursery',
        quantity: 13,
        unitCost: 145.75,
        purchaseDate: pastDate,
        notes: 'Batch #42',
      },
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    const { stockPurchase, product: updatedProduct } = response.body.data;
    assert.equal(stockPurchase.productId, product._id.toString());
    assert.equal(stockPurchase.productName, 'Anubias Nana');
    assert.equal(stockPurchase.sku, 'PLANT-ANUBIAS');
    assert.equal(stockPurchase.supplierName, 'Green Reef Nursery');
    assert.equal(stockPurchase.quantity, 13);
    assert.equal(stockPurchase.currency, 'INR');
    assert.equal(stockPurchase.unitCostMinor, 14575);
    assert.equal(stockPurchase.totalCostMinor, 14575 * 13);
    assert.equal(stockPurchase.notes, 'Batch #42');
    assert.equal(stockPurchase.recordedBy.id, admin._id.toString());
    assert.equal(updatedProduct.stockQuantity, 20);

    const dbProduct = await Product.findById(product._id);
    assert.equal(dbProduct.stockQuantity, 20);
  });

  it('rolls back the product stock increase if saving the purchase fails', async () => {
    const admin = await createUser({
      name: 'Rollback Admin',
      email: 'sp-rollback-admin@example.com',
      role: 'admin',
    });
    const product = await createProduct({ stockQuantity: 12 });

    const originalCreate = StockPurchase.create;
    StockPurchase.create = () => Promise.reject(new Error('Simulated purchase write failure'));

    try {
      const response = await api('/api/v1/admin/stock-purchases', {
        method: 'POST',
        user: admin,
        body: {
          productId: product._id.toString(),
          supplierName: 'Aqua Supply Co',
          quantity: 8,
          unitCost: 90,
          purchaseDate: pastDate,
        },
      });
      assert.equal(response.status, 500);
    } finally {
      StockPurchase.create = originalCreate;
    }

    const dbProduct = await Product.findById(product._id);
    assert.equal(dbProduct.stockQuantity, 12);
    assert.equal(await StockPurchase.countDocuments({}), 0);
  });

  it('rejects purchases for non-existent or inactive products without changing stock', async () => {
    const admin = await createUser({
      name: 'Inactive Admin',
      email: 'sp-inactive-admin@example.com',
      role: 'admin',
    });
    const inactiveProduct = await createProduct({ isActive: false, stockQuantity: 3 });
    const missingId = new mongoose.Types.ObjectId().toString();

    const missingResponse = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      body: {
        productId: missingId,
        supplierName: 'Aqua Supply',
        quantity: 5,
        unitCost: 50,
        purchaseDate: pastDate,
      },
    });

    const inactiveResponse = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      body: {
        productId: inactiveProduct._id.toString(),
        supplierName: 'Aqua Supply',
        quantity: 5,
        unitCost: 50,
        purchaseDate: pastDate,
      },
    });

    assert.equal(missingResponse.status, 404);
    assert.equal(inactiveResponse.status, 409);
    assert.equal((await Product.findById(inactiveProduct._id)).stockQuantity, 3);
    assert.equal(await StockPurchase.countDocuments({}), 0);
  });

  it('rejects invalid quantity, unit cost, and future purchase dates', async () => {
    const admin = await createUser({
      name: 'Validation Admin',
      email: 'sp-validation-admin@example.com',
      role: 'admin',
    });
    const product = await createProduct({ stockQuantity: 9 });
    const tomorrow = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

    const invalidPayloads = [
      { quantity: 0, unitCost: 50, purchaseDate: pastDate },
      { quantity: -3, unitCost: 50, purchaseDate: pastDate },
      { quantity: 2.5, unitCost: 50, purchaseDate: pastDate },
      { quantity: 2, unitCost: -10, purchaseDate: pastDate },
      { quantity: 2, unitCost: 12.345, purchaseDate: pastDate },
      { quantity: 2, unitCost: 50, purchaseDate: tomorrow },
      { quantity: 2, unitCost: 50, purchaseDate: 'not-a-date' },
    ];

    for (const invalid of invalidPayloads) {
      const response = await api('/api/v1/admin/stock-purchases', {
        method: 'POST',
        user: admin,
        body: {
          productId: product._id.toString(),
          supplierName: 'Aqua Supply',
          ...invalid,
        },
      });
      assert.equal(
        response.status,
        400,
        `Expected 400 for invalid payload ${JSON.stringify(invalid)}, got ${response.status}`
      );
    }

    assert.equal((await Product.findById(product._id)).stockQuantity, 9);
    assert.equal(await StockPurchase.countDocuments({}), 0);
  });

  it('paginates stock purchases and filters by product without exposing edit or delete routes', async () => {
    const admin = await createUser({
      name: 'List Admin',
      email: 'sp-list-admin@example.com',
      role: 'admin',
    });
    const productA = await createProduct({ name: 'Product A', sku: 'SKU-A', stockQuantity: 1 });
    const productB = await createProduct({ name: 'Product B', sku: 'SKU-B', stockQuantity: 2 });

    const createdA = await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      body: {
        productId: productA._id.toString(),
        supplierName: 'Supplier One',
        quantity: 4,
        unitCost: 100,
        purchaseDate: '2026-01-10',
      },
    });
    await api('/api/v1/admin/stock-purchases', {
      method: 'POST',
      user: admin,
      body: {
        productId: productB._id.toString(),
        supplierName: 'Supplier Two',
        quantity: 6,
        unitCost: 200,
        purchaseDate: '2026-01-12',
      },
    });

    const page1 = await api('/api/v1/admin/stock-purchases?page=1&limit=1', { user: admin });
    const page2 = await api('/api/v1/admin/stock-purchases?page=2&limit=1', { user: admin });
    const filteredA = await api(`/api/v1/admin/stock-purchases?product=${productA._id}`, {
      user: admin,
    });
    const purchaseId = createdA.body.data.stockPurchase.id;
    const patchAttempt = await api(`/api/v1/admin/stock-purchases/${purchaseId}`, {
      method: 'PATCH',
      user: admin,
      body: { quantity: 10 },
    });
    const deleteAttempt = await api(`/api/v1/admin/stock-purchases/${purchaseId}`, {
      method: 'DELETE',
      user: admin,
    });

    assert.equal(page1.status, 200);
    assert.equal(page1.body.data.stockPurchases.length, 1);
    assert.equal(page1.body.data.stockPurchases[0].supplierName, 'Supplier Two');
    assert.equal(page1.body.data.pagination.total, 2);
    assert.equal(page1.body.data.pagination.totalPages, 2);
    assert.equal(page1.body.data.pagination.hasNextPage, true);

    assert.equal(page2.status, 200);
    assert.equal(page2.body.data.stockPurchases.length, 1);
    assert.equal(page2.body.data.stockPurchases[0].supplierName, 'Supplier One');

    assert.equal(filteredA.status, 200);
    assert.equal(filteredA.body.data.stockPurchases.length, 1);
    assert.equal(filteredA.body.data.stockPurchases[0].productId, productA._id.toString());

    assert.equal(patchAttempt.status, 404);
    assert.equal(deleteAttempt.status, 404);
  });
});
