import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5099';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_cart_test';
process.env.JWT_SECRET = 'cart-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';

let app;
let User;
let Product;
let Cart;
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

  return { status: response.status, body: parsedBody };
};

const createUser = async ({ name, email, role = 'customer', isActive = true }) =>
  User.create({ name, email, password: VALID_PASSWORD, role, isActive });

const authCookiesFor = (user) => ({
  [env.cookieName]: signAccessToken(user._id),
  [env.csrfCookieName]: 'test-csrf-token',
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
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_cart_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Cart } = await import('../src/modules/cart/cart.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Promise.all([Product.syncIndexes(), Cart.syncIndexes()]);

  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });

  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  await Promise.all([User.deleteMany({}), Product.deleteMany({}), Cart.deleteMany({})]);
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

describe('Cart module', () => {
  it('requires authentication for cart endpoints', async () => {
    const product = await createProduct();
    const responses = await Promise.all([
      api('/api/v1/cart'),
      api('/api/v1/cart/items', { method: 'POST', headers: unsafeHeaders, body: { productId: product._id.toString(), quantity: 1 } }),
      api(`/api/v1/cart/items/${product._id.toString()}`, { method: 'PATCH', headers: unsafeHeaders, body: { quantity: 2 } }),
      api(`/api/v1/cart/items/${product._id.toString()}`, { method: 'DELETE', headers: unsafeHeaders }),
      api('/api/v1/cart', { method: 'DELETE', headers: unsafeHeaders }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    }
  });

  it('returns an empty cart for an authenticated user', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer@example.com' });

    const response = await authedRequest('/api/v1/cart', { user });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.deepEqual(response.body.data.cart.items, []);
    assert.equal(response.body.data.cart.itemCount, 0);
    assert.equal(response.body.data.cart.subtotal, 0);
  });

  it('adds an item and calculates trusted server-side price/subtotal', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer2@example.com' });
    const product = await createProduct({ price: 500, discountPrice: 400, stockQuantity: 5 });

    const response = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 2, price: 1, subtotal: 2 },
    });

    assert.equal(response.status, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.data.cart.items.length, 1);
    assert.equal(response.body.data.cart.items[0].quantity, 2);
    assert.equal(response.body.data.cart.items[0].unitPrice, 400);
    assert.equal(response.body.data.cart.items[0].lineTotal, 800);
    assert.equal(response.body.data.cart.subtotal, 800);
    assert.equal(response.body.data.cart.itemCount, 2);
    assert.equal(response.body.data.cart.items[0].product.name, product.name);
  });

  it('uses current product pricing whenever the cart is retrieved', async () => {
    const user = await createUser({ name: 'Buyer', email: 'current-price@example.com' });
    const product = await createProduct({ price: 500, discountPrice: 400 });

    await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 2 },
    });
    await Product.updateOne(
      { _id: product._id },
      { $set: { price: 350, discountPrice: 300, stockQuantity: 3 } }
    );

    const response = await authedRequest('/api/v1/cart', { user });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.cart.items[0].unitPrice, 300);
    assert.equal(response.body.data.cart.items[0].lineTotal, 600);
    assert.equal(response.body.data.cart.items[0].product.stockQuantity, 3);
    assert.equal(response.body.data.cart.items[0].availabilityStatus, 'available');
    assert.equal(response.body.data.cart.subtotal, 600);
  });

  it('prevents duplicate product entries in cart', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer3@example.com' });
    const product = await createProduct();

    const first = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 1 },
    });
    const second = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 1 },
    });

    assert.equal(first.status, 200);
    assert.equal(second.status, 409);
    assert.equal(second.body.success, false);

    const cart = await Cart.findOne({ user: user._id }).lean();
    assert.equal(cart.items.length, 1);
  });

  it('prevents duplicate entries when concurrent requests add the same product', async () => {
    const user = await createUser({ name: 'Buyer', email: 'concurrent-add@example.com' });
    const product = await createProduct();

    const responses = await Promise.all([
      authedRequest('/api/v1/cart/items', {
        method: 'POST',
        user,
        body: { productId: product._id.toString(), quantity: 1 },
      }),
      authedRequest('/api/v1/cart/items', {
        method: 'POST',
        user,
        body: { productId: product._id.toString(), quantity: 2 },
      }),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [200, 409]
    );
    const cart = await Cart.findOne({ user: user._id }).lean();
    assert.equal(cart.items.length, 1);
    assert.ok([1, 2].includes(cart.items[0].quantity));
  });

  it('validates quantity and stock limits', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer4@example.com' });
    const product = await createProduct({ stockQuantity: 3 });
    const highStockProduct = await createProduct({
      stockQuantity: 120,
      slug: 'high-stock-product',
      sku: 'HIGH-STOCK-1',
    });

    const zeroQty = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 0 },
    });
    const tooMuch = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: product._id.toString(), quantity: 4 },
    });
    const overLimit = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: highStockProduct._id.toString(), quantity: 100 },
    });

    assert.equal(zeroQty.status, 400);
    assert.equal(tooMuch.status, 400);
    assert.match(tooMuch.body.message, /Only 3 item\(s\) available in stock/);
    assert.equal(overLimit.status, 400);
    assert.equal(overLimit.body.message, 'Validation failed');
  });

  it('rejects invalid, nonexistent, inactive, and out-of-stock products on add', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer5@example.com' });
    const inactive = await createProduct({ isActive: false, slug: 'inactive-product', sku: 'INACTIVE-1' });
    const outOfStock = await createProduct({ stockQuantity: 0, slug: 'oos-product', sku: 'OOS-1' });
    const missingId = new mongoose.Types.ObjectId().toString();

    const invalidId = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: 'not-an-id', quantity: 1 },
    });
    const missing = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: missingId, quantity: 1 },
    });
    const inactiveRes = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: inactive._id.toString(), quantity: 1 },
    });
    const oosRes = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId: outOfStock._id.toString(), quantity: 1 },
    });

    assert.equal(invalidId.status, 400);
    assert.equal(missing.status, 404);
    assert.equal(inactiveRes.status, 400);
    assert.equal(oosRes.status, 400);
  });

  it('updates quantity, removes item, and clears cart', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer6@example.com' });
    const productA = await createProduct({ name: 'Plant A', slug: 'prod-a', sku: 'A-1', price: 100, discountPrice: null, stockQuantity: 10 });
    const productB = await createProduct({ name: 'Plant B', slug: 'prod-b', sku: 'B-1', price: 50, discountPrice: null, stockQuantity: 10 });

    await authedRequest('/api/v1/cart/items', { method: 'POST', user, body: { productId: productA._id.toString(), quantity: 1 } });
    await authedRequest('/api/v1/cart/items', { method: 'POST', user, body: { productId: productB._id.toString(), quantity: 2 } });

    const updated = await authedRequest(`/api/v1/cart/items/${productA._id.toString()}`, {
      method: 'PATCH',
      user,
      body: { quantity: 3 },
    });
    assert.equal(updated.status, 200);
    const itemA = updated.body.data.cart.items.find((item) => item.productId === productA._id.toString());
    assert.equal(itemA.quantity, 3);
    assert.equal(itemA.lineTotal, 300);

    const removed = await authedRequest(`/api/v1/cart/items/${productB._id.toString()}`, {
      method: 'DELETE',
      user,
    });
    assert.equal(removed.status, 200);
    assert.equal(removed.body.data.cart.items.length, 1);
    assert.equal(removed.body.data.cart.subtotal, 300);

    const cleared = await authedRequest('/api/v1/cart', { method: 'DELETE', user });
    assert.equal(cleared.status, 200);
    assert.deepEqual(cleared.body.data.cart.items, []);
    assert.equal(cleared.body.data.cart.subtotal, 0);
  });

  it('returns 404 for updating/removing an item not in cart', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer7@example.com' });
    const product = await createProduct();

    const update = await authedRequest(`/api/v1/cart/items/${product._id.toString()}`, {
      method: 'PATCH',
      user,
      body: { quantity: 2 },
    });
    const remove = await authedRequest(`/api/v1/cart/items/${product._id.toString()}`, {
      method: 'DELETE',
      user,
    });
    const invalidId = await authedRequest('/api/v1/cart/items/not-an-id', {
      method: 'DELETE',
      user,
    });

    assert.equal(update.status, 404);
    assert.equal(remove.status, 404);
    assert.equal(invalidId.status, 400);
  });

  it('requires valid CSRF headers for cart mutations', async () => {
    const user = await createUser({ name: 'Buyer', email: 'csrf-cart@example.com' });
    const product = await createProduct();
    const cookies = authCookiesFor(user);

    const response = await api('/api/v1/cart/items', {
      method: 'POST',
      cookies,
      body: { productId: product._id.toString(), quantity: 1 },
    });

    assert.equal(response.status, 403);
    assert.equal(response.body.success, false);
    assert.equal(await Cart.countDocuments({ user: user._id }), 0);
  });

  it('revalidates active status and stock when changing an existing quantity', async () => {
    const user = await createUser({ name: 'Buyer', email: 'revalidate-cart@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    const productId = product._id.toString();

    await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId, quantity: 4 },
    });

    await Product.updateOne({ _id: product._id }, { $set: { stockQuantity: 3 } });
    const overStockCart = await authedRequest('/api/v1/cart', { user });
    assert.equal(overStockCart.body.data.cart.items[0].isAvailable, false);
    assert.equal(overStockCart.body.data.cart.items[0].availabilityStatus, 'insufficient_stock');
    assert.match(overStockCart.body.data.cart.items[0].availabilityNote, /Reduce the quantity/);

    const stillOverStock = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user,
      body: { quantity: 4 },
    });
    assert.equal(stillOverStock.status, 400);

    const reduced = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user,
      body: { quantity: 3 },
    });
    assert.equal(reduced.status, 200);
    assert.equal(reduced.body.data.cart.items[0].isAvailable, true);
    assert.equal(reduced.body.data.cart.items[0].availabilityStatus, 'available');

    await Product.updateOne({ _id: product._id }, { $set: { stockQuantity: 0 } });
    const outOfStockCart = await authedRequest('/api/v1/cart', { user });
    assert.equal(outOfStockCart.body.data.cart.items[0].availabilityStatus, 'out_of_stock');

    const zeroStockUpdate = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user,
      body: { quantity: 1 },
    });
    assert.equal(zeroStockUpdate.status, 400);

    await Product.updateOne({ _id: product._id }, { $set: { isActive: false, stockQuantity: 5 } });
    const inactiveCart = await authedRequest('/api/v1/cart', { user });
    assert.equal(inactiveCart.body.data.cart.items[0].availabilityStatus, 'inactive');

    const inactive = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user,
      body: { quantity: 1 },
    });
    assert.equal(inactive.status, 400);

    const cart = await Cart.findOne({ user: user._id }).lean();
    assert.equal(cart.items[0].quantity, 3);
  });

  it('isolates carts by user', async () => {
    const userA = await createUser({ name: 'User A', email: 'a@example.com' });
    const userB = await createUser({ name: 'User B', email: 'b@example.com' });
    const product = await createProduct({ price: 100, discountPrice: null, stockQuantity: 10 });

    await authedRequest('/api/v1/cart/items', { method: 'POST', user: userA, body: { productId: product._id.toString(), quantity: 1 } });
    const cartA = await authedRequest('/api/v1/cart', { user: userA });
    const cartB = await authedRequest('/api/v1/cart', { user: userB });

    assert.equal(cartA.body.data.cart.items.length, 1);
    assert.equal(cartB.body.data.cart.items.length, 0);
  });

  it('does not allow one user to update, remove, or clear another user cart', async () => {
    const userA = await createUser({ name: 'User A', email: 'scope-a@example.com' });
    const userB = await createUser({ name: 'User B', email: 'scope-b@example.com' });
    const product = await createProduct();
    const productId = product._id.toString();

    await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user: userA,
      body: { productId, quantity: 1 },
    });

    const update = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user: userB,
      body: { quantity: 2 },
    });
    const remove = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'DELETE',
      user: userB,
    });
    const clear = await authedRequest('/api/v1/cart', { method: 'DELETE', user: userB });

    assert.equal(update.status, 404);
    assert.equal(remove.status, 404);
    assert.equal(clear.status, 200);

    const cartA = await Cart.findOne({ user: userA._id }).lean();
    assert.equal(cartA.items.length, 1);
    assert.equal(cartA.items[0].quantity, 1);
  });

  it('marks inactive or deleted products safely in cart responses', async () => {
    const user = await createUser({ name: 'Buyer', email: 'buyer8@example.com' });
    const product = await createProduct({ price: 200, discountPrice: null, stockQuantity: 5, slug: 'will-change', sku: 'CHANGE-1' });

    await authedRequest('/api/v1/cart/items', { method: 'POST', user, body: { productId: product._id.toString(), quantity: 2 } });
    await Product.updateOne({ _id: product._id }, { $set: { isActive: false } });

    const inactiveCart = await authedRequest('/api/v1/cart', { user });
    assert.equal(inactiveCart.status, 200);
    assert.equal(inactiveCart.body.data.cart.items[0].isAvailable, false);
    assert.equal(inactiveCart.body.data.cart.items[0].availabilityStatus, 'inactive');
    assert.equal(inactiveCart.body.data.cart.items[0].lineTotal, 0);
    assert.equal(inactiveCart.body.data.cart.subtotal, 0);

    await Product.deleteOne({ _id: product._id });
    const deletedCart = await authedRequest('/api/v1/cart', { user });
    assert.equal(deletedCart.status, 200);
    assert.equal(deletedCart.body.data.cart.items[0].product, null);
    assert.equal(deletedCart.body.data.cart.items[0].isAvailable, false);
    assert.equal(deletedCart.body.data.cart.items[0].availabilityStatus, 'deleted');
  });

  it('rejects quantity updates after the cart product is deleted', async () => {
    const user = await createUser({ name: 'Buyer', email: 'deleted-update@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    const productId = product._id.toString();

    await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user,
      body: { productId, quantity: 2 },
    });
    await Product.deleteOne({ _id: product._id });

    const response = await authedRequest(`/api/v1/cart/items/${productId}`, {
      method: 'PATCH',
      user,
      body: { quantity: 3 },
    });

    assert.equal(response.status, 404);
    assert.equal(response.body.success, false);
    assert.equal(response.body.message, 'Product not found');

    const cart = await Cart.findOne({ user: user._id }).lean();
    assert.equal(cart.items.length, 1);
    assert.equal(cart.items[0].product.toString(), productId);
    assert.equal(cart.items[0].quantity, 2);
  });
});