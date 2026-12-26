import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5098';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_products_test';
process.env.JWT_SECRET = 'product-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';

let app;
let User;
let Product;
let env;
let memoryReplicaSet;
let server;
let baseUrl;

const unsafeHeaders = {
  origin: TRUSTED_ORIGIN,
  'x-requested-with': 'XMLHttpRequest',
};

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const api = async (
  path,
  { method = 'GET', body, rawBody, cookies = {}, headers = {} } = {}
) => {
  const requestHeaders = { ...headers };

  if (body !== undefined || rawBody !== undefined) {
    requestHeaders['content-type'] = 'application/json';
  }

  if (Object.keys(cookies).length > 0) {
    requestHeaders.cookie = buildCookieHeader(cookies);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });

  let parsedBody = null;

  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  return {
    status: response.status,
    body: parsedBody,
  };
};

const createUser = async ({ name, email, role = 'customer', isActive = true }) =>
  User.create({
    name,
    email,
    password: VALID_PASSWORD,
    role,
    isActive,
  });

const authCookiesFor = (user) => ({
  [env.cookieName]: signAccessToken(user._id),
  [env.csrfCookieName]: 'test-csrf-token',
});

const adminRequest = async (path, { method = 'POST', body, rawBody, user }) => {
  const cookies = authCookiesFor(user);

  return api(path, {
    method,
    body,
    rawBody,
    cookies,
    headers: { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] },
  });
};

const makeProductPayload = (overrides = {}) => ({
  name: 'Java Fern',
  description: 'A hardy aquarium plant suitable for freshwater tanks.',
  sku: 'PLANT-001',
  price: 299,
  discountPrice: 249,
  category: null,
  images: [{ url: 'https://example.com/java-fern.jpg', altText: 'Java fern' }],
  stockQuantity: 10,
  isActive: true,
  isFeatured: false,
  ...overrides,
});

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_products_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Product.syncIndexes();

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Product.deleteMany({})]);
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await mongoose.disconnect();

  if (memoryReplicaSet) {
    await memoryReplicaSet.stop();
  }
});

describe('Product module', () => {
  it('creates a product as admin and stores normalized values', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin@example.com',
      role: 'admin',
    });

    const response = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ sku: 'plant-001', name: '  Java Fern  ' }),
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.product.name, 'Java Fern');
    assert.equal(response.body.data.product.slug, 'java-fern');
    assert.equal(response.body.data.product.sku, 'PLANT-001');
    assert.equal(response.body.data.product.inStock, true);
    assert.equal(response.body.data.product.isActive, true);
  });

  it('rejects product creation for unauthenticated and non-admin users', async () => {
    const unauthenticated = await api('/api/v1/products', {
      method: 'POST',
      headers: unsafeHeaders,
      body: makeProductPayload(),
    });

    const customer = await createUser({
      name: 'Customer',
      email: 'customer@example.com',
      role: 'customer',
    });
    const forbidden = await adminRequest('/api/v1/products', {
      user: customer,
      body: makeProductPayload(),
    });

    assert.equal(unauthenticated.status, 401);
    assert.equal(forbidden.status, 403);
    assert.equal(await Product.countDocuments(), 0);
  });

  it('validates product input', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-validate@example.com',
      role: 'admin',
    });

    const response = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'A',
        price: -1,
        discountPrice: 500,
        stockQuantity: -2,
        images: [{ url: 'not-a-url' }],
      }),
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Validation failed');
    assert.ok(Array.isArray(response.body.errors));

    const fractionalPaise = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ price: 1.005 }),
    });
    assert.equal(fractionalPaise.status, 400);
  });

  it('rejects invalid discount and duplicate sku/slug conflicts', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-conflict@example.com',
      role: 'admin',
    });

    const invalidDiscount = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ price: 100, discountPrice: 100 }),
    });
    assert.equal(invalidDiscount.status, 400);

    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Anubias', sku: 'PLANT-100' }),
    });
    assert.equal(created.status, 201);

    const duplicateSku = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Anubias Nana', sku: 'PLANT-100' }),
    });
    assert.equal(duplicateSku.status, 409);

    const duplicateSlug = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Anubias', sku: 'PLANT-101' }),
    });
    assert.equal(duplicateSlug.status, 201);
    assert.equal(duplicateSlug.body.data.product.slug, 'anubias-2');
  });

  it('accepts canonical INR prices and rejects fractional-paise prices and discounts', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-money@example.com',
      role: 'admin',
    });

    for (const [index, price] of [1, 1.01, 1.99, 10.5, 123456789.99].entries()) {
      const response = await adminRequest('/api/v1/products', {
        user: admin,
        body: makeProductPayload({
          name: `INR Price ${index}`,
          sku: `INR-PRICE-${index}`,
          price,
          discountPrice: null,
        }),
      });
      assert.equal(response.status, 201);
      assert.equal(response.body.data.product.price, price);
    }

    const rawWholeRupee = makeProductPayload({
      name: 'Raw Whole Rupee',
      description: 'Valid product text containing the token "price": 1.005.',
      sku: 'RAW-WHOLE-RUPEE',
      price: 1,
      discountPrice: null,
    });
    const rawWholeRupeeResponse = await adminRequest('/api/v1/products', {
      user: admin,
      rawBody: JSON.stringify(rawWholeRupee).replace('"price":1,', '"price":1.00,'),
    });
    assert.equal(rawWholeRupeeResponse.status, 201);
    assert.equal(rawWholeRupeeResponse.body.data.product.price, 1);

    const invalidDiscount = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Fractional Discount',
        sku: 'INR-DISCOUNT-INVALID',
        price: 10,
        discountPrice: 1.005,
      }),
    });
    assert.equal(invalidDiscount.status, 400);
  });

  it('rejects money tokens that lose precision during JSON number parsing', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-money-token@example.com',
      role: 'admin',
    });
    const invalidTokens = [
      { field: 'price', token: '1.00000000000000001' },
      { field: 'price', token: '1e-400' },
      { field: 'discountPrice', token: '1.00000000000000001' },
      { field: 'discountPrice', token: '1e-400' },
      { field: 'price', token: '1.005' },
    ];

    for (const [index, { field, token }] of invalidTokens.entries()) {
      const payload = makeProductPayload({
        name: `Invalid Money Token ${index}`,
        sku: `INVALID-MONEY-${index}`,
        price: 10,
        discountPrice: field === 'discountPrice' ? 1 : null,
      });
      const originalValue = JSON.stringify(payload[field]);
      const rawBody = JSON.stringify(payload).replace(
        `"${field}":${originalValue}`,
        `"${field}":${token}`
      );
      const response = await adminRequest('/api/v1/products', {
        user: admin,
        rawBody,
      });

      assert.equal(response.status, 400, `${field} token ${token} should be rejected`);
      assert.equal(response.body.message, 'Validation failed');
      assert.ok(response.body.errors.some((issue) => issue.field === field));
    }

    const existing = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Update Precision Guard',
        sku: 'UPDATE-PRECISION-GUARD',
        price: 10,
        discountPrice: null,
      }),
    });
    const updateResponse = await adminRequest(
      `/api/v1/products/${existing.body.data.product.id}`,
      {
        method: 'PATCH',
        user: admin,
        rawBody: '{"price":1.00000000000000001}',
      }
    );
    assert.equal(updateResponse.status, 400);
    assert.equal(
      (await Product.findById(existing.body.data.product.id)).price,
      10
    );
  });

  it('lists only active products publicly with pagination, search, filter, and sort', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-list@example.com',
      role: 'admin',
    });

    const products = [
      makeProductPayload({
        name: 'Java Fern',
        description: 'Green plant for aquariums',
        sku: 'P-1',
        price: 200,
        discountPrice: 150,
        isFeatured: true,
        stockQuantity: 5,
      }),
      makeProductPayload({
        name: 'Anubias',
        description: 'Low light aquarium plant',
        sku: 'P-2',
        price: 100,
        discountPrice: null,
        isFeatured: false,
        stockQuantity: 0,
      }),
      makeProductPayload({
        name: 'Hidden Plant',
        description: 'Inactive product',
        sku: 'P-3',
        price: 50,
        discountPrice: null,
        isActive: false,
        stockQuantity: 3,
      }),
    ];

    for (const payload of products) {
      const response = await adminRequest('/api/v1/products', { user: admin, body: payload });
      assert.equal(response.status, 201);
    }

    const list = await api('/api/v1/products?page=1&limit=10&sort=price');
    assert.equal(list.status, 200);
    assert.equal(list.body.success, true);
    assert.equal(list.body.data.products.length, 2);
    assert.deepEqual(
      list.body.data.products.map((product) => product.name),
      ['Anubias', 'Java Fern']
    );
    assert.equal(list.body.data.pagination.total, 2);

    const featured = await api('/api/v1/products?featured=true');
    assert.equal(featured.body.data.products.length, 1);
    assert.equal(featured.body.data.products[0].name, 'Java Fern');

    const inStock = await api('/api/v1/products?inStock=true');
    assert.equal(inStock.body.data.products.length, 1);
    assert.equal(inStock.body.data.products[0].name, 'Java Fern');

    const search = await api('/api/v1/products?search=anubias');
    assert.equal(search.status, 200);
    assert.equal(search.body.data.products.length, 1);
    assert.equal(search.body.data.products[0].slug, 'anubias');
  });

  it('filters products by their effective discounted price', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-effective-price@example.com',
      role: 'admin',
    });

    const discounted = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Discounted Plant',
        sku: 'EFFECTIVE-PRICE-1',
        price: 300,
        discountPrice: 200,
      }),
    });
    const regular = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Regular Plant',
        sku: 'EFFECTIVE-PRICE-2',
        price: 250,
        discountPrice: null,
      }),
    });
    assert.equal(discounted.status, 201);
    assert.equal(regular.status, 201);

    const discountedRange = await api('/api/v1/products?minPrice=190&maxPrice=210');
    assert.deepEqual(
      discountedRange.body.data.products.map((product) => product.name),
      ['Discounted Plant']
    );

    const sortedByEffectivePrice = await api('/api/v1/products?sort=price');
    assert.deepEqual(
      sortedByEffectivePrice.body.data.products.map((product) => product.name),
      ['Discounted Plant', 'Regular Plant']
    );

    const aboveDiscountedPrice = await api('/api/v1/products?minPrice=250');
    assert.deepEqual(
      aboveDiscountedPrice.body.data.products.map((product) => product.name),
      ['Regular Plant']
    );
  });

  it('returns product details by slug and hides inactive products from public', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-slug@example.com',
      role: 'admin',
    });

    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Amazon Sword', sku: 'P-SLUG-1' }),
    });
    const slug = created.body.data.product.slug;

    const detail = await api(`/api/v1/products/${slug}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.product.slug, slug);

    await adminRequest(`/api/v1/products/${created.body.data.product.id}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false },
    });

    const hidden = await api(`/api/v1/products/${slug}`);
    assert.equal(hidden.status, 404);
  });

  it('updates and deletes a product as admin', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-update@example.com',
      role: 'admin',
    });

    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Update Me', sku: 'P-UPD-1', price: 500, discountPrice: 400 }),
    });
    const id = created.body.data.product.id;

    const updated = await adminRequest(`/api/v1/products/${id}`, {
      method: 'PATCH',
      user: admin,
      body: {
        price: 450,
        discountPrice: 300,
        stockQuantity: 0,
        expectedStockQuantity: 10,
        isFeatured: true,
      },
    });

    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.product.price, 450);
    assert.equal(updated.body.data.product.discountPrice, 300);
    assert.equal(updated.body.data.product.inStock, false);
    assert.equal(updated.body.data.product.isFeatured, true);

    const deleted = await adminRequest(`/api/v1/products/${id}`, {
      method: 'DELETE',
      user: admin,
    });
    assert.equal(deleted.status, 200);
    assert.equal(deleted.body.data.id, id);

    const afterDelete = await api(`/api/v1/products/${created.body.data.product.slug}`);
    assert.equal(afterDelete.status, 404);
  });

  it('requires the expected stock value and rejects stale stock edits safely', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-stock-conflict@example.com',
      role: 'admin',
    });
    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Stock Conflict', sku: 'P-STOCK-CONFLICT' }),
    });
    const id = created.body.data.product.id;

    const missingExpectedValue = await adminRequest(`/api/v1/products/${id}`, {
      method: 'PATCH',
      user: admin,
      body: { stockQuantity: 4 },
    });
    assert.equal(missingExpectedValue.status, 400);

    await Product.updateOne({ _id: id }, { $inc: { stockQuantity: -1 } });

    const staleUpdate = await adminRequest(`/api/v1/products/${id}`, {
      method: 'PATCH',
      user: admin,
      body: { stockQuantity: 20, expectedStockQuantity: 10 },
    });
    assert.equal(staleUpdate.status, 409);
    assert.match(staleUpdate.body.message, /stock changed/i);
    assert.equal((await Product.findById(id)).stockQuantity, 9);

    const currentValueUpdate = await adminRequest(`/api/v1/products/${id}`, {
      method: 'PATCH',
      user: admin,
      body: {
        stockQuantity: 12,
        expectedStockQuantity: 9,
        name: 'Stock Conflict Renamed',
      },
    });
    assert.equal(currentValueUpdate.status, 200);
    const stored = await Product.findById(id);
    assert.equal(stored.stockQuantity, 12);
    assert.equal(stored.name, 'Stock Conflict Renamed');
  });

  it('allows ordinary product edits after inventory changes without resetting stock', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-nonstock-edit@example.com',
      role: 'admin',
    });
    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Non-stock Edit', sku: 'P-NONSTOCK-EDIT' }),
    });
    const id = created.body.data.product.id;

    await Product.updateOne({ _id: id }, { $inc: { stockQuantity: -1 } });
    const updated = await adminRequest(`/api/v1/products/${id}`, {
      method: 'PATCH',
      user: admin,
      body: { name: 'Renamed Without Stock Update' },
    });

    assert.equal(updated.status, 200);
    const stored = await Product.findById(id);
    assert.equal(stored.name, 'Renamed Without Stock Update');
    assert.equal(stored.stockQuantity, 9);
  });

  it('rejects invalid ids, invalid updates, and unauthorized admin actions', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-guard@example.com',
      role: 'admin',
    });
    const customer = await createUser({
      name: 'Customer',
      email: 'customer-guard@example.com',
      role: 'customer',
    });

    const badId = await adminRequest('/api/v1/products/not-an-id', {
      method: 'PATCH',
      user: admin,
      body: { price: 10 },
    });
    assert.equal(badId.status, 400);

    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Guard Product', sku: 'P-GUARD-1' }),
    });

    const forbidden = await adminRequest(`/api/v1/products/${created.body.data.product.id}`, {
      method: 'DELETE',
      user: customer,
    });
    assert.equal(forbidden.status, 403);

    const emptyUpdate = await adminRequest(`/api/v1/products/${created.body.data.product.id}`, {
      method: 'PATCH',
      user: admin,
      body: {},
    });
    assert.equal(emptyUpdate.status, 400);

    const badDiscount = await adminRequest(`/api/v1/products/${created.body.data.product.id}`, {
      method: 'PATCH',
      user: admin,
      body: { discountPrice: 9999 },
    });
    assert.equal(badDiscount.status, 400);
  });

  it('filters products by multiple comma-separated category slugs and rejects invalid tokens', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-multi-cat@example.com',
      role: 'admin',
    });

    const fishCat = await adminRequest('/api/v1/categories', {
      user: admin,
      body: { name: 'Fish' },
    });
    const plantsCat = await adminRequest('/api/v1/categories', {
      user: admin,
      body: { name: 'Plants' },
    });
    const snailsCat = await adminRequest('/api/v1/categories', {
      user: admin,
      body: { name: 'Snails' },
    });

    assert.equal(fishCat.status, 201);
    assert.equal(plantsCat.status, 201);
    assert.equal(snailsCat.status, 201);

    await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Betta',
        sku: 'MULTI-FISH-1',
        category: fishCat.body.data.category.id,
      }),
    });
    await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Amazon Sword',
        sku: 'MULTI-PLANT-1',
        category: plantsCat.body.data.category.id,
      }),
    });
    await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Apple Snail',
        sku: 'MULTI-SNAIL-1',
        category: snailsCat.body.data.category.id,
      }),
    });

    const multi = await api('/api/v1/products?category=fish,plants&sort=name');
    assert.equal(multi.status, 200);
    assert.deepEqual(
      multi.body.data.products.map((product) => product.name),
      ['Amazon Sword', 'Betta']
    );

    const invalidToken = await api('/api/v1/products?category=fish,BAD%20SLUG!');
    assert.equal(invalidToken.status, 400);

    const unknownSlug = await api('/api/v1/products?category=fish,nonexistent-category');
    assert.equal(unknownSlug.status, 404);
  });
});
