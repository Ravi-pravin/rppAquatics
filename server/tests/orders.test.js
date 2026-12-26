import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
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
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_orders_test';
process.env.JWT_SECRET = 'orders-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';
const SHIPPING_ADDRESS = {
  recipientName: 'Aquatics Customer',
  phone: '+91 98765 43210',
  addressLine1: '12 Example Road',
  addressLine2: '',
  city: 'Pune',
  state: 'Maharashtra',
  postalCode: '411001',
  countryCode: 'IN',
};

let app;
let User;
let Category;
let Product;
let Cart;
let Order;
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

  return { status: response.status, body: await response.json() };
};

const createUser = async ({ name, email, role = 'customer' }) =>
  User.create({ name, email, password: VALID_PASSWORD, role });

const authCookiesFor = (user) => ({
  [env.cookieName]: signAccessToken(user._id),
  [env.csrfCookieName]: 'orders-test-csrf-token',
});

const authedRequest = async (path, { method = 'GET', body, user }) => {
  const cookies = authCookiesFor(user);
  return api(path, {
    method,
    body,
    cookies,
    headers: {
      ...unsafeHeaders,
      'x-csrf-token': cookies[env.csrfCookieName],
    },
  });
};

const checkout = (overrides = {}) => ({
  idempotencyKey: `checkout-${randomUUID()}`,
  shippingAddress: { ...SHIPPING_ADDRESS },
  ...overrides,
});

const createProduct = async (overrides = {}) =>
  Product.create({
    name: 'Java Fern',
    slug: `java-fern-${randomUUID().slice(0, 8)}`,
    description: 'A hardy aquarium plant suitable for freshwater tanks.',
    sku: `PLANT-${randomUUID().slice(0, 8).toUpperCase()}`,
    price: 500,
    discountPrice: 400,
    images: [{ url: 'https://example.com/java-fern.jpg', altText: 'Java fern' }],
    stockQuantity: 10,
    isActive: true,
    ...overrides,
  });

const createCart = async (user, items) =>
  Cart.findOneAndUpdate(
    { user: user._id },
    { $set: { items } },
    { upsert: true, returnDocument: 'after' }
  );

const orderRequest = (user, body = checkout()) =>
  authedRequest('/api/v1/orders', { method: 'POST', user, body });

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_orders_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Category } = await import('../src/modules/categories/category.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Cart } = await import('../src/modules/cart/cart.model.js'));
  ({ default: Order } = await import('../src/modules/orders/order.model.js'));
  ({ default: env } = await import('../src/config/env.js'));

  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Order.syncIndexes(),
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
    Category.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
  ]);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryReplicaSet) await memoryReplicaSet.stop();
});

describe('Orders API', () => {
  it('places a pending order, deducts stock, and clears the cart in one transaction', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-create@example.com' });
    const product = await createProduct({ price: 500, discountPrice: 400, stockQuantity: 5 });
    const cart = await createCart(user, [{ product: product._id, quantity: 2 }]);

    const response = await orderRequest(user);

    assert.equal(response.status, 201);
    assert.equal(response.body.success, true);
    const order = response.body.data.order;
    assert.match(order.orderNumber, /^RPP-/);
    assert.equal(order.currency, 'INR');
    assert.equal(order.items[0].productId, product._id.toString());
    assert.equal(order.items[0].productName, product.name);
    assert.equal(order.items[0].sku, product.sku);
    assert.equal(order.items[0].quantity, 2);
    assert.equal(order.items[0].unitPriceMinor, 40000);
    assert.equal(order.items[0].lineTotalMinor, 80000);
    assert.equal(order.subtotalMinor, 80000);
    assert.equal(order.shippingMinor, 0);
    assert.equal(order.taxMinor, 0);
    assert.equal(order.totalMinor, 80000);
    assert.equal(order.status, 'pending');
    assert.equal(order.paymentStatus, undefined);
    assert.equal(order.fulfillmentStatus, undefined);
    assert.equal(order.reservationExpiresAt, undefined);

    const updatedProduct = await Product.findById(product._id);
    const updatedCart = await Cart.findById(cart._id);
    assert.equal(updatedProduct.stockQuantity, 3);
    assert.equal(updatedCart.items.length, 0);
  });

  it('rejects client-supplied prices, totals, and statuses without modifying stock or cart', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-tamper@example.com' });
    const product = await createProduct({ stockQuantity: 4 });
    const cart = await createCart(user, [{ product: product._id, quantity: 1 }]);

    const response = await orderRequest(
      user,
      checkout({
        subtotalMinor: 1,
        totalMinor: 1,
        price: 0,
        items: [],
        userId: 'another-user',
        status: 'delivered',
      })
    );

    assert.equal(response.status, 400);
    assert.equal(response.body.message, 'Validation failed');
    assert.equal((await Product.findById(product._id)).stockQuantity, 4);
    assert.equal((await Cart.findById(cart._id)).items.length, 1);
    assert.equal(await Order.countDocuments({ user: user._id }), 0);
  });

  it('uses the current database price rather than the price present when the cart was created', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-current-price@example.com' });
    const product = await createProduct({ price: 700, discountPrice: null, stockQuantity: 4 });
    await createCart(user, [{ product: product._id, quantity: 2 }]);
    await Product.updateOne({ _id: product._id }, { $set: { price: 325.5 } });

    const response = await orderRequest(user);

    assert.equal(response.status, 201);
    assert.equal(response.body.data.order.items[0].unitPriceMinor, 32550);
    assert.equal(response.body.data.order.totalMinor, 65100);
  });

  it('calculates discounted line totals from exact integer paise', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-paise@example.com' });
    const product = await createProduct({
      price: 10.5,
      discountPrice: 1.99,
      stockQuantity: 8,
    });
    await createCart(user, [{ product: product._id, quantity: 5 }]);

    const response = await orderRequest(user);

    assert.equal(response.status, 201);
    assert.equal(response.body.data.order.items[0].unitPriceMinor, 199);
    assert.equal(response.body.data.order.items[0].lineTotalMinor, 995);
    assert.equal(response.body.data.order.subtotalMinor, 995);
    assert.equal(response.body.data.order.totalMinor, 995);
  });

  it('rejects inactive and deleted products without creating an order or clearing the cart', async () => {
    const inactiveUser = await createUser({ name: 'Buyer', email: 'inactive-order@example.com' });
    const inactiveProduct = await createProduct({ isActive: false });
    const inactiveCart = await createCart(inactiveUser, [{ product: inactiveProduct._id, quantity: 1 }]);

    const inactiveResponse = await orderRequest(inactiveUser);
    assert.equal(inactiveResponse.status, 409);
    assert.equal((await Cart.findById(inactiveCart._id)).items.length, 1);

    const deletedUser = await createUser({ name: 'Buyer', email: 'deleted-order@example.com' });
    const deletedProduct = await createProduct();
    await createCart(deletedUser, [{ product: deletedProduct._id, quantity: 1 }]);
    await Product.deleteOne({ _id: deletedProduct._id });

    const deletedResponse = await orderRequest(deletedUser);
    assert.equal(deletedResponse.status, 409);
    assert.equal(await Order.countDocuments({}), 0);
  });

  it('rejects insufficient stock and rolls back earlier stock deductions and cart clearing', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-rollback@example.com' });
    const firstProduct = await createProduct({ stockQuantity: 4 });
    const secondProduct = await createProduct({ stockQuantity: 0 });
    const cart = await createCart(user, [
      { product: firstProduct._id, quantity: 2 },
      { product: secondProduct._id, quantity: 1 },
    ]);

    const response = await orderRequest(user);

    assert.equal(response.status, 409);
    assert.equal((await Product.findById(firstProduct._id)).stockQuantity, 4);
    assert.equal((await Product.findById(secondProduct._id)).stockQuantity, 0);
    assert.equal((await Cart.findById(cart._id)).items.length, 2);
    assert.equal(await Order.countDocuments({ user: user._id }), 0);
  });

  it('allows only one concurrent checkout to purchase the last unit', async () => {
    const userA = await createUser({ name: 'Buyer A', email: 'order-race-a@example.com' });
    const userB = await createUser({ name: 'Buyer B', email: 'order-race-b@example.com' });
    const product = await createProduct({ stockQuantity: 1 });
    await createCart(userA, [{ product: product._id, quantity: 1 }]);
    await createCart(userB, [{ product: product._id, quantity: 1 }]);

    const responses = await Promise.all([orderRequest(userA), orderRequest(userB)]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [201, 409]
    );
    assert.equal((await Product.findById(product._id)).stockQuantity, 0);
    assert.equal(await Order.countDocuments({ 'items.product': product._id }), 1);
  });

  it('rejects a stale admin stock edit after checkout deducted inventory', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'order-stale-stock-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'order-stale-stock-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 10 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const order = await orderRequest(buyer);
    assert.equal(order.status, 201);
    assert.equal((await Product.findById(product._id)).stockQuantity, 8);

    const staleStockEdit = await authedRequest(`/api/v1/products/${product._id}`, {
      method: 'PATCH',
      user: admin,
      body: { stockQuantity: 10, expectedStockQuantity: 10 },
    });

    assert.equal(staleStockEdit.status, 409);
    assert.match(staleStockEdit.body.message, /stock changed/i);
    assert.equal((await Product.findById(product._id)).stockQuantity, 8);
  });

  it('returns an existing order for a matching idempotency key and rejects changed requests', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-idempotency@example.com' });
    const product = await createProduct({ stockQuantity: 3 });
    await createCart(user, [{ product: product._id, quantity: 1 }]);
    const request = checkout({ idempotencyKey: 'same-request-identifier-1234' });

    const first = await orderRequest(user, request);
    const replay = await orderRequest(user, request);
    const changed = await orderRequest(
      user,
      checkout({
        idempotencyKey: request.idempotencyKey,
        shippingAddress: { ...SHIPPING_ADDRESS, city: 'Mumbai' },
      })
    );

    assert.equal(first.status, 201);
    assert.equal(replay.status, 200);
    assert.equal(replay.body.data.order.id, first.body.data.order.id);
    assert.equal(changed.status, 409);
    assert.equal((await Product.findById(product._id)).stockQuantity, 2);
    assert.equal(await Order.countDocuments({ user: user._id }), 1);
  });

  it('creates only one order when matching idempotent requests arrive concurrently', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-idempotency-race@example.com' });
    const product = await createProduct({ stockQuantity: 2 });
    await createCart(user, [{ product: product._id, quantity: 1 }]);
    const request = checkout({ idempotencyKey: 'concurrent-checkout-key-12345' });

    const responses = await Promise.all([
      orderRequest(user, request),
      orderRequest(user, request),
    ]);

    assert.deepEqual(
      responses.map((response) => response.status).sort(),
      [200, 201]
    );
    assert.equal(
      responses[0].body.data.order.id,
      responses[1].body.data.order.id
    );
    assert.equal((await Product.findById(product._id)).stockQuantity, 1);
    assert.equal(await Order.countDocuments({ user: user._id }), 1);
  });

  it('rejects product deletion while an active order references it', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'active-order-delete-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'active-order-delete-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 4 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const orderResponse = await orderRequest(buyer);
    const orderId = orderResponse.body.data.order.id;

    const deletion = await authedRequest(`/api/v1/products/${product._id}`, {
      method: 'DELETE',
      user: admin,
    });

    assert.equal(deletion.status, 409);
    assert.match(deletion.body.message, /active orders/i);
    assert.equal((await Product.findById(product._id)).stockQuantity, 2);
    assert.equal((await Order.findById(orderId)).status, 'pending');
  });

  it('allows product deletion once referencing orders are delivered or cancelled', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'terminal-order-delete-admin@example.com',
      role: 'admin',
    });

    for (const [status, email] of [
      ['delivered', 'order-delivered-delete@example.com'],
      ['cancelled', 'order-cancelled-delete@example.com'],
    ]) {
      const buyer = await createUser({ name: 'Buyer', email });
      const product = await createProduct();
      await createCart(buyer, [{ product: product._id, quantity: 1 }]);
      const orderResponse = await orderRequest(buyer);
      const orderId = orderResponse.body.data.order.id;
      await Order.updateOne({ _id: orderId }, { $set: { status } });

      const deletion = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'DELETE',
        user: admin,
      });

      assert.equal(deletion.status, 200);
      assert.equal(await Product.exists({ _id: product._id }), null);
    }
  });

  it('retries a transient transaction failure without duplicating inventory decrements', async () => {
    const buyer = await createUser({ name: 'Buyer', email: 'order-transient-retry@example.com' });
    const firstProduct = await createProduct({ stockQuantity: 4 });
    const secondProduct = await createProduct({ stockQuantity: 4 });
    const cart = await createCart(buyer, [
      { product: firstProduct._id, quantity: 1 },
      { product: secondProduct._id, quantity: 1 },
    ]);

    const originalUpdateOne = Product.updateOne;
    let injectedTransientError = false;
    let updateCount = 0;
    Product.updateOne = function (filter, update, options) {
      if (options?.session) {
        updateCount += 1;
        if (updateCount === 2 && !injectedTransientError) {
          injectedTransientError = true;
          const error = new mongoose.mongo.MongoServerError({
            message: 'synthetic transient transaction failure',
          });
          error.addErrorLabel('TransientTransactionError');
          return Promise.reject(error);
        }
      }
      return originalUpdateOne.call(this, filter, update, options);
    };

    let response;
    try {
      response = await orderRequest(buyer);
    } finally {
      Product.updateOne = originalUpdateOne;
    }

    assert.equal(injectedTransientError, true);
    assert.ok(updateCount >= 4);
    assert.equal(response.status, 201);
    assert.equal((await Product.findById(firstProduct._id)).stockQuantity, 3);
    assert.equal((await Product.findById(secondProduct._id)).stockQuantity, 3);
    assert.equal((await Cart.findById(cart._id)).items.length, 0);
    assert.equal(await Order.countDocuments({ user: buyer._id }), 1);
  });

  it('requires authentication and CSRF for order creation', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-auth@example.com' });
    const unauthenticated = await api('/api/v1/orders', {
      method: 'POST',
      headers: unsafeHeaders,
      body: checkout(),
    });
    const unauthenticatedHistory = await api('/api/v1/orders');
    const cookies = authCookiesFor(user);
    const missingCsrf = await api('/api/v1/orders', {
      method: 'POST',
      cookies,
      headers: { origin: TRUSTED_ORIGIN, 'x-requested-with': 'XMLHttpRequest' },
      body: checkout(),
    });

    assert.equal(unauthenticated.status, 401);
    assert.equal(unauthenticatedHistory.status, 401);
    assert.equal(missingCsrf.status, 403);
    assert.equal(await Order.countDocuments({}), 0);
  });

  it('restricts order details to their owner and paginates history', async () => {
    const owner = await createUser({ name: 'Owner', email: 'order-owner@example.com' });
    const otherUser = await createUser({ name: 'Other', email: 'order-other@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(owner, [{ product: product._id, quantity: 1 }]);
    const created = await orderRequest(owner);
    const orderId = created.body.data.order.id;
    await createCart(owner, [{ product: product._id, quantity: 1 }]);
    await orderRequest(owner);

    const ownerDetail = await authedRequest(`/api/v1/orders/${orderId}`, { user: owner });
    const otherDetail = await authedRequest(`/api/v1/orders/${orderId}`, { user: otherUser });
    const ownerList = await authedRequest('/api/v1/orders?page=1&limit=1', { user: owner });
    const ownerSecondPage = await authedRequest('/api/v1/orders?page=2&limit=1', { user: owner });
    const otherList = await authedRequest('/api/v1/orders', { user: otherUser });

    assert.equal(ownerDetail.status, 200);
    assert.equal(otherDetail.status, 404);
    assert.equal(ownerList.body.data.orders.length, 1);
    assert.equal(ownerList.body.data.pagination.total, 2);
    assert.equal(ownerList.body.data.pagination.hasNextPage, true);
    assert.equal(ownerSecondPage.body.data.orders.length, 1);
    assert.notEqual(
      ownerList.body.data.orders[0].id,
      ownerSecondPage.body.data.orders[0].id
    );
    assert.equal(otherList.body.data.orders.length, 0);
  });

  it('omits user and idempotency internals from order responses', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-projection@example.com' });
    const product = await createProduct({ stockQuantity: 2 });
    await createCart(user, [{ product: product._id, quantity: 1 }]);

    const response = await orderRequest(user);
    const order = response.body.data.order;

    assert.equal(order.user, undefined);
    assert.equal(order.idempotencyKey, undefined);
    assert.equal(order.requestHash, undefined);
    assert.equal(order.items[0].product, undefined);
    assert.equal(order.items[0].productId, product._id.toString());
  });

  it('keeps product and shipping snapshots immutable after order creation', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-snapshot@example.com' });
    const product = await createProduct({ stockQuantity: 2 });
    await createCart(user, [{ product: product._id, quantity: 1 }]);
    const response = await orderRequest(user);
    const orderId = response.body.data.order.id;

    const order = await Order.findById(orderId);
    order.items[0].productName = 'Changed product name';
    order.shippingAddress.city = 'Changed city';
    await order.save();

    const unchanged = await Order.findById(orderId);
    assert.equal(unchanged.items[0].productName, product.name);
    assert.equal(unchanged.shippingAddress.city, SHIPPING_ADDRESS.city);
  });

  it('filters customer orders by statusGroup (in_process, delivered, cancelled) and returns accurate counts', async () => {
    const buyer = await createUser({ name: 'History Buyer', email: 'order-groups@example.com' });
    const product = await createProduct({ stockQuantity: 10 });

    const createOrderWithStatus = async (status) => {
      await createCart(buyer, [{ product: product._id, quantity: 1 }]);
      const res = await orderRequest(buyer);
      const id = res.body.data.order.id;
      if (status !== 'pending') {
        await Order.updateOne({ _id: id }, { $set: { status } });
      }
      return id;
    };

    const pendingId = await createOrderWithStatus('pending');
    const shippedId = await createOrderWithStatus('shipped');
    const deliveredId = await createOrderWithStatus('delivered');
    const cancelledId = await createOrderWithStatus('cancelled');

    const allRes = await authedRequest('/api/v1/orders', { user: buyer });
    assert.equal(allRes.status, 200);
    assert.deepEqual(allRes.body.data.counts, {
      all: 4,
      in_process: 2,
      delivered: 1,
      cancelled: 1,
    });
    assert.equal(allRes.body.data.orders.length, 4);

    const inProcessRes = await authedRequest('/api/v1/orders?statusGroup=in_process', {
      user: buyer,
    });
    assert.equal(inProcessRes.status, 200);
    assert.deepEqual(
      inProcessRes.body.data.orders.map((o) => o.id).sort(),
      [pendingId, shippedId].sort()
    );

    const deliveredRes = await authedRequest('/api/v1/orders?statusGroup=delivered', {
      user: buyer,
    });
    assert.equal(deliveredRes.status, 200);
    assert.deepEqual(
      deliveredRes.body.data.orders.map((o) => o.id),
      [deliveredId]
    );

    const cancelledRes = await authedRequest('/api/v1/orders?statusGroup=cancelled', {
      user: buyer,
    });
    assert.equal(cancelledRes.status, 200);
    assert.deepEqual(
      cancelledRes.body.data.orders.map((o) => o.id),
      [cancelledId]
    );
  });

  it('prices Fish Pair (2x) and Trio (3x) packs accurately, deducts exact fish count, restores on cancel, and blocks non-fish packs', async () => {
    const admin = await createUser({
      name: 'Pack Admin',
      email: 'fish-pack-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({
      name: 'Fish Buyer',
      email: 'fish-pack-buyer@example.com',
    });
    const fishCategory = await Category.create({
      name: 'Fish',
      slug: 'fish',
      description: 'Aquarium fish',
      isActive: true,
    });
    const guppy = await Product.create({
      name: 'Albino Full Red Guppy',
      slug: 'albino-full-red-guppy',
      description: 'Vibrant Albino Full Red Guppy freshwater fish',
      sku: 'RPP-GUPPY-PACK',
      price: 100,
      category: fishCategory._id,
      stockQuantity: 10,
      isActive: true,
    });
    const plant = await createProduct({ stockQuantity: 10 });

    // Rejects pair/trio on non-fish products
    const nonFishAttempt = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user: buyer,
      body: { productId: plant._id.toString(), quantity: 1, packOption: 'pair' },
    });
    assert.equal(nonFishAttempt.status, 400);

    // Adds 2 Trios (6 fish total, 2 x 300 = 600 INR)
    const addTrio = await authedRequest('/api/v1/cart/items', {
      method: 'POST',
      user: buyer,
      body: { productId: guppy._id.toString(), quantity: 2, packOption: 'trio' },
    });
    assert.equal(addTrio.status, 200);
    assert.equal(addTrio.body.data.cart.items[0].packOption, 'trio');
    assert.equal(addTrio.body.data.cart.items[0].packUnits, 3);
    assert.equal(addTrio.body.data.cart.items[0].unitPrice, 300);
    assert.equal(addTrio.body.data.cart.items[0].lineTotal, 600);

    // Places order: deducts 6 fish (10 -> 4)
    const placed = await orderRequest(buyer);
    assert.equal(placed.status, 201);
    const order = placed.body.data.order;
    assert.equal(order.totalMinor, 60000);
    assert.equal(order.items[0].packOption, 'trio');
    assert.equal(order.items[0].packUnits, 3);
    assert.equal(order.items[0].packLabel, 'Trio (1M + 2F)');
    assert.equal((await Product.findById(guppy._id)).stockQuantity, 4);

    // Admin cancels order: restores all 6 fish (4 -> 10)
    const cancelled = await authedRequest(`/api/v1/admin/orders/${order.id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'cancelled' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal((await Product.findById(guppy._id)).stockQuantity, 10);
  });
});
