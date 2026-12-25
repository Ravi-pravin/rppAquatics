import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5097';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_categories_test';
process.env.JWT_SECRET = 'category-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';

let app;
let User;
let Category;
let Product;
let env;
let memoryServer;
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

const api = async (path, { method = 'GET', body, cookies = {}, headers = {} } = {}) => {
  const requestHeaders = { ...headers };

  if (body !== undefined) {
    requestHeaders['content-type'] = 'application/json';
  }

  if (Object.keys(cookies).length > 0) {
    requestHeaders.cookie = buildCookieHeader(cookies);
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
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

const adminRequest = async (path, { method = 'POST', body, user }) => {
  const cookies = authCookiesFor(user);

  return api(path, {
    method,
    body,
    cookies,
    headers: { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] },
  });
};

const makeCategoryPayload = (overrides = {}) => ({
  name: 'Aquatic Plants',
  description: 'Live plants for freshwater aquariums.',
  image: { url: 'https://example.com/plants.jpg', altText: 'Plants' },
  isActive: true,
  ...overrides,
});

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
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_categories_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Category } = await import('../src/modules/categories/category.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Promise.all([Category.syncIndexes(), Product.syncIndexes()]);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Category.deleteMany({}), Product.deleteMany({})]);
});

after(async () => {
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await mongoose.disconnect();

  if (memoryServer) {
    await memoryServer.stop();
  }
});

describe('Category module', () => {
  it('creates a category as admin and normalizes slug', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin@example.com', role: 'admin' });

    const response = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: '  Aquatic Plants  ' }),
    });

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.category.name, 'Aquatic Plants');
    assert.equal(response.body.data.category.slug, 'aquatic-plants');
    assert.equal(response.body.data.category.isActive, true);
    assert.equal(response.body.data.category.image.url, 'https://example.com/plants.jpg');
  });

  it('rejects category creation for unauthenticated and non-admin users', async () => {
    const unauthenticated = await api('/api/v1/categories', {
      method: 'POST',
      headers: unsafeHeaders,
      body: makeCategoryPayload(),
    });

    const customer = await createUser({ name: 'Customer', email: 'customer@example.com', role: 'customer' });
    const forbidden = await adminRequest('/api/v1/categories', { user: customer, body: makeCategoryPayload() });

    assert.equal(unauthenticated.status, 401);
    assert.equal(forbidden.status, 403);
    assert.equal(await Category.countDocuments(), 0);
  });

  it('validates category input and rejects unknown bad values', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-validate@example.com', role: 'admin' });

    const response = await adminRequest('/api/v1/categories', {
      user: admin,
      body: { name: 'A', description: 'x'.repeat(1001), image: { url: 'not-a-url' }, isActive: 'yes' },
    });

    assert.equal(response.status, 400);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Validation failed');
    assert.ok(Array.isArray(response.body.errors));
  });

  it('handles slug collisions and duplicate names', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-dup@example.com', role: 'admin' });

    const first = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Aquatic Plants' }),
    });
    assert.equal(first.status, 201);

    const duplicateName = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'aquatic plants' }),
    });
    assert.equal(duplicateName.status, 409);

    const sameSlugDifferentName = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Aquatic  Plants!!!' }),
    });
    assert.equal(sameSlugDifferentName.status, 201);
    assert.equal(sameSlugDifferentName.body.data.category.slug, 'aquatic-plants-2');
  });

  it('lists only active categories publicly with pagination and sorting', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-list@example.com', role: 'admin' });

    const payloads = [
      makeCategoryPayload({ name: 'Shrimp' }),
      makeCategoryPayload({ name: 'Plants' }),
      makeCategoryPayload({ name: 'Hidden', isActive: false }),
    ];

    for (const payload of payloads) {
      const response = await adminRequest('/api/v1/categories', { user: admin, body: payload });
      assert.equal(response.status, 201);
    }

    const list = await api('/api/v1/categories?page=1&limit=10&sort=name');
    assert.equal(list.status, 200);
    assert.deepEqual(list.body.data.categories.map((category) => category.name), ['Plants', 'Shrimp']);
    assert.equal(list.body.data.pagination.total, 2);
    assert.equal(list.body.data.pagination.hasNextPage, false);
  });

  it('returns category by slug and hides inactive categories from public', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-slug@example.com', role: 'admin' });
    const created = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Aquascaping' }),
    });

    const slug = created.body.data.category.slug;
    const detail = await api(`/api/v1/categories/${slug}`);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.category.slug, slug);

    await adminRequest(`/api/v1/categories/${created.body.data.category.id}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false },
    });

    const hidden = await api(`/api/v1/categories/${slug}`);
    assert.equal(hidden.status, 404);
  });

  it('updates a category without allowing slug updates', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-update@example.com', role: 'admin' });
    const created = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Original Name' }),
    });
    const id = created.body.data.category.id;

    const updated = await adminRequest(`/api/v1/categories/${id}`, {
      method: 'PATCH',
      user: admin,
      body: { name: 'Renamed Name', description: 'Updated', slug: 'hacked-slug' },
    });

    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.category.name, 'Renamed Name');
    assert.equal(updated.body.data.category.slug, 'original-name');
    assert.equal(updated.body.data.category.description, 'Updated');
  });

  it('rejects invalid ids, empty updates, and unauthorized category writes', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-guard@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Customer', email: 'customer-guard@example.com', role: 'customer' });
    const created = await adminRequest('/api/v1/categories', { user: admin, body: makeCategoryPayload() });

    const badId = await adminRequest('/api/v1/categories/not-an-id', {
      method: 'PATCH',
      user: admin,
      body: { name: 'X' },
    });
    assert.equal(badId.status, 400);

    const emptyUpdate = await adminRequest(`/api/v1/categories/${created.body.data.category.id}`, {
      method: 'PATCH',
      user: admin,
      body: {},
    });
    assert.equal(emptyUpdate.status, 400);

    const forbidden = await adminRequest(`/api/v1/categories/${created.body.data.category.id}`, {
      method: 'DELETE',
      user: customer,
    });
    assert.equal(forbidden.status, 403);
  });

  it('validates category existence for product assignment and supports category filtering', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-product@example.com', role: 'admin' });
    const category = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Plants' }),
    });
    const categoryId = category.body.data.category.id;

    const created = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Java Fern', sku: 'CAT-P-1', category: categoryId }),
    });
    assert.equal(created.status, 201);
    assert.equal(created.body.data.product.category, categoryId);

    const other = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Shrimp Food', sku: 'CAT-P-2', category: null }),
    });
    assert.equal(other.status, 201);

    const filtered = await api(`/api/v1/products?category=${categoryId}`);
    assert.equal(filtered.status, 200);
    assert.equal(filtered.body.data.products.length, 1);
    assert.equal(filtered.body.data.products[0].name, 'Java Fern');

    const filteredBySlug = await api('/api/v1/products?category=plants');
    assert.equal(filteredBySlug.status, 200);
    assert.equal(filteredBySlug.body.data.products.length, 1);
    assert.equal(filteredBySlug.body.data.products[0].name, 'Java Fern');

    const missingSlug = await api('/api/v1/products?category=missing-category');
    assert.equal(missingSlug.status, 404);

    const missing = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Bad Ref', sku: 'CAT-P-3', category: '665f00000000000000000000' }),
    });
    assert.equal(missing.status, 400);

    await adminRequest(`/api/v1/categories/${categoryId}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: true },
    });

    const inactiveCategory = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Inactive', isActive: false }),
    });
    const inactiveId = inactiveCategory.body.data.category.id;

    const inactiveAssignment = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Inactive Category Product', sku: 'CAT-P-4', category: inactiveId }),
    });
    assert.equal(inactiveAssignment.status, 400);
  });

  it('keeps Fish category results separate from Fish Food products', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'admin-fish-isolation@example.com',
      role: 'admin',
    });
    const fishCategory = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Fish' }),
    });
    const fishFoodCategory = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Fish Food' }),
    });
    assert.equal(fishCategory.status, 201);
    assert.equal(fishFoodCategory.status, 201);

    const fish = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Neon Tetra',
        sku: 'FISH-ISOLATION-1',
        category: fishCategory.body.data.category.id,
      }),
    });
    const fishFood = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({
        name: 'Tropical Pellets',
        sku: 'FISH-ISOLATION-2',
        category: fishFoodCategory.body.data.category.id,
      }),
    });
    assert.equal(fish.status, 201);
    assert.equal(fishFood.status, 201);

    const fishResults = await api('/api/v1/products?category=fish');

    assert.equal(fishResults.status, 200);
    assert.deepEqual(
      fishResults.body.data.products.map((product) => product.name),
      ['Neon Tetra']
    );
  });

  it('blocks category deactivation and deletion when referenced by products', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-block@example.com', role: 'admin' });
    const category = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Fish' }),
    });
    const categoryId = category.body.data.category.id;

    const product = await adminRequest('/api/v1/products', {
      user: admin,
      body: makeProductPayload({ name: 'Guppy', sku: 'CAT-P-5', category: categoryId }),
    });
    assert.equal(product.status, 201);

    const deactivate = await adminRequest(`/api/v1/categories/${categoryId}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false },
    });
    assert.equal(deactivate.status, 409);

    const remove = await adminRequest(`/api/v1/categories/${categoryId}`, {
      method: 'DELETE',
      user: admin,
    });
    assert.equal(remove.status, 409);

    // Make product inactive; deactivation is still only for active products, but delete remains blocked.
    await adminRequest(`/api/v1/products/${product.body.data.product.id}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false },
    });

    const deactivateAfterInactive = await adminRequest(`/api/v1/categories/${categoryId}`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false },
    });
    assert.equal(deactivateAfterInactive.status, 200);

    const deleteStillBlocked = await adminRequest(`/api/v1/categories/${categoryId}`, {
      method: 'DELETE',
      user: admin,
    });
    assert.equal(deleteStillBlocked.status, 409);
  });

  it('deletes an unreferenced category', async () => {
    const admin = await createUser({ name: 'Admin', email: 'admin-delete@example.com', role: 'admin' });
    const category = await adminRequest('/api/v1/categories', {
      user: admin,
      body: makeCategoryPayload({ name: 'Temporary' }),
    });

    const response = await adminRequest(`/api/v1/categories/${category.body.data.category.id}`, {
      method: 'DELETE',
      user: admin,
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(await Category.countDocuments(), 0);
  });
});