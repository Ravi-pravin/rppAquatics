import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5100';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_wishlist_test';
process.env.JWT_SECRET = 'wishlist-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';
const unsafeHeaders = {
  origin: TRUSTED_ORIGIN,
  'x-requested-with': 'XMLHttpRequest',
};

let app;
let User;
let Product;
let Wishlist;
let env;
let memoryServer;
let server;
let baseUrl;

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .filter(([, value]) => value !== undefined)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const api = async (path, { method = 'GET', body, cookies = {}, headers = {} } = {}) => {
  const requestHeaders = { ...headers };
  if (body !== undefined) requestHeaders['content-type'] = 'application/json';
  if (Object.keys(cookies).length > 0) requestHeaders.cookie = buildCookieHeader(cookies);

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

  return { status: response.status, body: parsedBody };
};

const createUser = async ({ name, email }) =>
  User.create({ name, email, password: VALID_PASSWORD, role: 'customer', isActive: true });

const authCookiesFor = (user) => ({
  [env.cookieName]: signAccessToken(user._id),
  [env.csrfCookieName]: 'wishlist-test-csrf-token',
});

const authedRequest = async (path, { method = 'GET', body, user }) => {
  const cookies = authCookiesFor(user);
  return api(path, {
    method,
    body,
    cookies,
    headers: { ...unsafeHeaders, 'x-csrf-token': cookies[env.csrfCookieName] },
  });
};

const createProduct = async (overrides = {}) =>
  Product.create({
    name: 'Java Fern',
    slug: `java-fern-${Math.random().toString(16).slice(2, 8)}`,
    description: 'A hardy aquarium plant suitable for freshwater tanks.',
    sku: `PLANT-${Math.random().toString(16).slice(2, 10).toUpperCase()}`,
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
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_wishlist_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Wishlist } = await import('../src/modules/wishlist/wishlist.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Promise.all([Product.syncIndexes(), Wishlist.syncIndexes()]);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Product.deleteMany({}), Wishlist.deleteMany({})]);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

describe('Wishlist module', () => {
  it('requires authentication for every wishlist endpoint', async () => {
    const product = await createProduct();
    const productId = product._id.toString();
    const responses = await Promise.all([
      api('/api/v1/wishlist'),
      api('/api/v1/wishlist/items', {
        method: 'POST',
        headers: unsafeHeaders,
        body: { productId },
      }),
      api(`/api/v1/wishlist/items/${productId}`, { method: 'DELETE', headers: unsafeHeaders }),
      api('/api/v1/wishlist', { method: 'DELETE', headers: unsafeHeaders }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    }
  });

  it('returns an empty wishlist and creates at most one wishlist per user', async () => {
    const user = await createUser({ name: 'Buyer', email: 'empty-wishlist@example.com' });

    const [first, second] = await Promise.all([
      authedRequest('/api/v1/wishlist', { user }),
      authedRequest('/api/v1/wishlist', { user }),
    ]);

    assert.equal(first.status, 200);
    assert.equal(second.status, 200);
    assert.deepEqual(first.body.data.wishlist.items, []);
    assert.equal(first.body.data.wishlist.itemCount, 0);
    assert.equal(await Wishlist.countDocuments({ user: user._id }), 1);
  });

  it('adds product references without storing product details', async () => {
    const user = await createUser({ name: 'Buyer', email: 'add-wishlist@example.com' });
    const product = await createProduct();

    const response = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), price: 1, name: 'Untrusted name' },
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.wishlist.itemCount, 1);
    assert.equal(response.body.data.wishlist.items[0].productId, product._id.toString());
    assert.equal(response.body.data.wishlist.items[0].product.name, product.name);

    const storedWishlist = await Wishlist.findOne({ user: user._id }).lean();
    assert.deepEqual(Object.keys(storedWishlist.items[0]).sort(), ['addedAt', 'product']);
    assert.equal(storedWishlist.items[0].price, undefined);
    assert.equal(storedWishlist.items[0].name, undefined);
  });

  it('rejects duplicate additions', async () => {
    const user = await createUser({ name: 'Buyer', email: 'duplicate-wishlist@example.com' });
    const product = await createProduct();
    const body = { productId: product._id.toString() };

    const first = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body,
    });
    const duplicate = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body,
    });

    assert.equal(first.status, 200);
    assert.equal(duplicate.status, 409);
    assert.equal((await Wishlist.findOne({ user: user._id }).lean()).items.length, 1);
  });

  it('prevents duplicates when concurrent requests add the same product', async () => {
    const user = await createUser({ name: 'Buyer', email: 'concurrent-wishlist@example.com' });
    const product = await createProduct();
    const body = { productId: product._id.toString() };

    const responses = await Promise.all([
      authedRequest('/api/v1/wishlist/items', { method: 'POST', user, body }),
      authedRequest('/api/v1/wishlist/items', { method: 'POST', user, body }),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [200, 409]
    );
    const wishlist = await Wishlist.findOne({ user: user._id }).lean();
    assert.equal(wishlist.items.length, 1);
  });

  it('rejects malformed, nonexistent, and inactive product IDs', async () => {
    const user = await createUser({ name: 'Buyer', email: 'invalid-wishlist@example.com' });
    const inactive = await createProduct({
      isActive: false,
      slug: 'inactive-wishlist-product',
      sku: 'INACTIVE-WISH-1',
    });
    const missingId = new mongoose.Types.ObjectId().toString();

    const malformed = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: 'not-an-id' },
    });
    const malformedPath = await authedRequest('/api/v1/wishlist/items/not-an-id', {
      method: 'DELETE',
      user,
    });
    const missing = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: missingId },
    });
    const inactiveProduct = await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: inactive._id.toString() },
    });

    assert.equal(malformed.status, 400);
    assert.equal(malformedPath.status, 400);
    assert.equal(missing.status, 404);
    assert.equal(inactiveProduct.status, 400);
    assert.equal(await Wishlist.countDocuments({ user: user._id }), 0);
  });

  it('removes items and clears the current user wishlist', async () => {
    const user = await createUser({ name: 'Buyer', email: 'remove-wishlist@example.com' });
    const productA = await createProduct({ slug: 'wishlist-a', sku: 'WISH-A' });
    const productB = await createProduct({ slug: 'wishlist-b', sku: 'WISH-B' });

    await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: productA._id.toString() },
    });
    await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: productB._id.toString() },
    });

    const removed = await authedRequest(`/api/v1/wishlist/items/${productA._id.toString()}`, {
      method: 'DELETE',
      user,
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.data.wishlist.itemCount, 1);
    assert.equal(removed.body.data.wishlist.items[0].productId, productB._id.toString());

    const cleared = await authedRequest('/api/v1/wishlist', { method: 'DELETE', user });
    assert.equal(cleared.status, 200);
    assert.deepEqual(cleared.body.data.wishlist.items, []);
    assert.equal(cleared.body.data.wishlist.itemCount, 0);
  });

  it('returns safe unavailable states for deleted and inactive saved products', async () => {
    const user = await createUser({ name: 'Buyer', email: 'unavailable-wishlist@example.com' });
    const inactive = await createProduct({
      isActive: true,
      slug: 'wishlist-inactive',
      sku: 'WISH-INACTIVE',
    });
    const deleted = await createProduct({ slug: 'wishlist-deleted', sku: 'WISH-DELETED' });

    await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: inactive._id.toString() },
    });
    await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user,
      body: { productId: deleted._id.toString() },
    });
    await Product.updateOne({ _id: inactive._id }, { $set: { isActive: false } });
    await Product.deleteOne({ _id: deleted._id });

    const response = await authedRequest('/api/v1/wishlist', { user });
    const inactiveItem = response.body.data.wishlist.items.find(
      (item) => item.productId === inactive._id.toString()
    );
    const deletedItem = response.body.data.wishlist.items.find(
      (item) => item.productId === deleted._id.toString()
    );

    assert.equal(response.status, 200);
    assert.equal(inactiveItem.availabilityStatus, 'inactive');
    assert.equal(inactiveItem.product.isActive, false);
    assert.equal(deletedItem.availabilityStatus, 'deleted');
    assert.equal(deletedItem.product, null);

    const removedDeleted = await authedRequest(
      `/api/v1/wishlist/items/${deleted._id.toString()}`,
      { method: 'DELETE', user }
    );
    assert.equal(removedDeleted.status, 200);
    assert.equal(removedDeleted.body.data.wishlist.itemCount, 1);
  });

  it('isolates wishlist operations by authenticated user', async () => {
    const userA = await createUser({ name: 'User A', email: 'wishlist-a@example.com' });
    const userB = await createUser({ name: 'User B', email: 'wishlist-b@example.com' });
    const product = await createProduct();
    const productId = product._id.toString();

    await authedRequest('/api/v1/wishlist/items', {
      method: 'POST',
      user: userA,
      body: { productId },
    });

    const userBWishlist = await authedRequest('/api/v1/wishlist', { user: userB });
    const userBRemove = await authedRequest(`/api/v1/wishlist/items/${productId}`, {
      method: 'DELETE',
      user: userB,
    });
    await authedRequest('/api/v1/wishlist', { method: 'DELETE', user: userB });

    assert.equal(userBWishlist.body.data.wishlist.items.length, 0);
    assert.equal(userBRemove.status, 404);
    const userAWishlist = await Wishlist.findOne({ user: userA._id }).lean();
    assert.equal(userAWishlist.items.length, 1);
    assert.equal(userAWishlist.items[0].product.toString(), productId);
  });

  it('requires CSRF tokens for every wishlist mutation endpoint', async () => {
    const user = await createUser({ name: 'Buyer', email: 'csrf-wishlist@example.com' });
    const product = await createProduct();
    const productId = product._id.toString();
    const cookies = authCookiesFor(user);
    const headers = { ...unsafeHeaders };

    const responses = await Promise.all([
      api('/api/v1/wishlist/items', {
        method: 'POST',
        cookies,
        headers,
        body: { productId },
      }),
      api(`/api/v1/wishlist/items/${productId}`, { method: 'DELETE', cookies, headers }),
      api('/api/v1/wishlist', { method: 'DELETE', cookies, headers }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    }
    assert.equal(await Wishlist.countDocuments({ user: user._id }), 0);
  });

  it('rejects removal of a product that is not in the wishlist', async () => {
    const user = await createUser({ name: 'Buyer', email: 'missing-item@example.com' });
    const product = await createProduct();

    const response = await authedRequest(`/api/v1/wishlist/items/${product._id.toString()}`, {
      method: 'DELETE',
      user,
    });

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
  });
});
