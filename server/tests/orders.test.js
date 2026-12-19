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

const createCart = async (user, items) => Cart.create({ user: user._id, items });

const orderRequest = (user, body = checkout()) =>
  authedRequest('/api/v1/orders', { method: 'POST', user, body });

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_orders_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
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

describe('Orders API and inventory reservations', () => {
  it('creates an order from current product records and leaves the cart intact', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-create@example.com' });
    const product = await createProduct({ price: 500, discountPrice: 400, stockQuantity: 5 });
    const cart = await createCart(user, [{ product: product._id, quantity: 2 }]);
    const startedAt = Date.now();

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
    assert.equal(order.paymentStatus, 'pending');
    assert.equal(order.fulfillmentStatus, 'awaiting_payment');
    assert.ok(
      new Date(order.reservationExpiresAt).getTime() >=
        startedAt + 15 * 60 * 1000
    );
    assert.ok(
      new Date(order.reservationExpiresAt).getTime() <=
        Date.now() + 15 * 60 * 1000
    );

    const updatedProduct = await Product.findById(product._id);
    const unchangedCart = await Cart.findById(cart._id);
    assert.equal(updatedProduct.stockQuantity, 3);
    assert.equal(unchangedCart.items.length, 1);
    assert.equal(unchangedCart.items[0].quantity, 2);
  });

  it('rejects client-supplied prices and totals without reserving inventory', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-tamper@example.com' });
    const product = await createProduct({ stockQuantity: 4 });
    await createCart(user, [{ product: product._id, quantity: 1 }]);

    const response = await orderRequest(
      user,
      checkout({
        subtotalMinor: 1,
        totalMinor: 1,
        price: 0,
        items: [],
        userId: 'another-user',
        paymentStatus: 'paid',
        fulfillmentStatus: 'delivered',
      })
    );

    assert.equal(response.status, 400);
    assert.equal(response.body.message, 'Validation failed');
    assert.equal(await Product.findById(product._id).then((value) => value.stockQuantity), 4);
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

  it('rejects inactive and deleted products without creating an order', async () => {
    const inactiveUser = await createUser({ name: 'Buyer', email: 'inactive-order@example.com' });
    const inactiveProduct = await createProduct({ isActive: false });
    await createCart(inactiveUser, [{ product: inactiveProduct._id, quantity: 1 }]);

    const inactiveResponse = await orderRequest(inactiveUser);
    assert.equal(inactiveResponse.status, 409);

    const deletedUser = await createUser({ name: 'Buyer', email: 'deleted-order@example.com' });
    const deletedProduct = await createProduct();
    await createCart(deletedUser, [{ product: deletedProduct._id, quantity: 1 }]);
    await Product.deleteOne({ _id: deletedProduct._id });

    const deletedResponse = await orderRequest(deletedUser);
    assert.equal(deletedResponse.status, 409);
    assert.equal(await Order.countDocuments({}), 0);
  });

  it('rejects insufficient stock and rolls back earlier item reservations', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-rollback@example.com' });
    const firstProduct = await createProduct({ stockQuantity: 4 });
    const secondProduct = await createProduct({ stockQuantity: 0 });
    await createCart(user, [
      { product: firstProduct._id, quantity: 2 },
      { product: secondProduct._id, quantity: 1 },
    ]);

    const response = await orderRequest(user);

    assert.equal(response.status, 409);
    assert.equal((await Product.findById(firstProduct._id)).stockQuantity, 4);
    assert.equal((await Product.findById(secondProduct._id)).stockQuantity, 0);
    assert.equal(await Order.countDocuments({ user: user._id }), 0);
  });

  it('allows only one concurrent checkout to reserve the last unit', async () => {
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

  it('rejects a stale admin stock edit after checkout reserved inventory', async () => {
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

  it('keeps checkout and an admin stock edit consistent when they race', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'order-racing-stock-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'order-racing-stock-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(buyer, [{ product: product._id, quantity: 1 }]);

    const originalUpdateOne = Product.updateOne;
    let checkoutUpdateStarted;
    const checkoutUpdateStartedPromise = new Promise((resolve) => {
      checkoutUpdateStarted = resolve;
    });
    let allowCheckoutUpdate;
    const allowCheckoutUpdatePromise = new Promise((resolve) => {
      allowCheckoutUpdate = resolve;
    });
    let intercepted = false;

    Product.updateOne = function (filter, update, options) {
      if (options?.session && !intercepted) {
        intercepted = true;
        checkoutUpdateStarted();
        return allowCheckoutUpdatePromise.then(() =>
          originalUpdateOne.call(this, filter, update, options)
        );
      }
      return originalUpdateOne.call(this, filter, update, options);
    };

    let checkoutPromise;
    try {
      checkoutPromise = orderRequest(buyer);
      await checkoutUpdateStartedPromise;

      const stockEdit = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'PATCH',
        user: admin,
        body: { stockQuantity: 8, expectedStockQuantity: 5 },
      });
      assert.equal(stockEdit.status, 200);
      allowCheckoutUpdate();

      const checkoutResponse = await checkoutPromise;
      assert.equal(checkoutResponse.status, 201);
      assert.equal((await Product.findById(product._id)).stockQuantity, 7);
    } finally {
      allowCheckoutUpdate();
      Product.updateOne = originalUpdateOne;
    }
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

  it('releases expired inventory exactly once and leaves unexpired reservations alone', async () => {
    const user = await createUser({ name: 'Buyer', email: 'order-release@example.com' });
    const product = await createProduct({ stockQuantity: 3 });
    await createCart(user, [{ product: product._id, quantity: 2 }]);
    const response = await orderRequest(user);
    const orderId = response.body.data.order.id;
    const { releaseExpiredReservation } = await import('../src/modules/orders/order.service.js');

    const early = await releaseExpiredReservation(orderId, new Date());
    assert.equal(early.released, false);
    assert.equal(early.reason, 'not_expired');
    assert.equal((await Product.findById(product._id)).stockQuantity, 1);

    const expirationTime = new Date(Date.now() + 16 * 60 * 1000);
    const releaseResults = await Promise.all([
      releaseExpiredReservation(orderId, expirationTime),
      releaseExpiredReservation(orderId, expirationTime),
    ]);

    assert.deepEqual(
      releaseResults.map((result) => result.released).sort(),
      [false, true]
    );
    const released = releaseResults.find((result) => result.released);
    assert.equal(released.order.paymentStatus, 'expired');
    assert.equal(released.order.fulfillmentStatus, 'cancelled');
    assert.equal((await Product.findById(product._id)).stockQuantity, 3);
    assert.equal(
      (await Order.findById(orderId)).inventoryReservationStatus,
      'released'
    );
  });

  it('rejects product deletion while an inventory reservation is active without changing records', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'reservation-delete-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'reservation-delete-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 4 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const orderResponse = await orderRequest(buyer);
    const orderId = orderResponse.body.data.order.id;
    const stockBeforeDelete = (await Product.findById(product._id)).stockQuantity;

    const deletion = await authedRequest(`/api/v1/products/${product._id}`, {
      method: 'DELETE',
      user: admin,
    });

    assert.equal(deletion.status, 409);
    assert.match(deletion.body.message, /reservations are active/i);
    assert.equal((await Product.findById(product._id)).stockQuantity, stockBeforeDelete);
    assert.equal((await Order.findById(orderId)).inventoryReservationStatus, 'reserved');
    assert.equal(await Order.countDocuments({ _id: orderId }), 1);
  });

  it('allows product deletion when its reservations are released or committed', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'reservation-history-admin@example.com',
      role: 'admin',
    });

    for (const [status, email] of [
      ['released', 'reservation-released@example.com'],
      ['committed', 'reservation-committed@example.com'],
    ]) {
      const buyer = await createUser({ name: 'Buyer', email });
      const product = await createProduct();
      await createCart(buyer, [{ product: product._id, quantity: 1 }]);
      const orderResponse = await orderRequest(buyer);
      const orderId = orderResponse.body.data.order.id;
      await Order.updateOne({ _id: orderId }, { $set: { inventoryReservationStatus: status } });

      const deletion = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'DELETE',
        user: admin,
      });

      assert.equal(deletion.status, 200);
      assert.equal(await Product.exists({ _id: product._id }), null);
      assert.equal((await Order.findById(orderId)).inventoryReservationStatus, status);
    }
  });

  it('keeps checkout and product deletion consistent when their transactions race', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'reservation-checkout-delete-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({
      name: 'Buyer',
      email: 'reservation-checkout-delete-buyer@example.com',
    });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(buyer, [{ product: product._id, quantity: 1 }]);

    const originalUpdateOne = Product.updateOne;
    const originalFindOneAndDelete = Product.findOneAndDelete;
    let checkoutWriteStarted;
    const checkoutWriteStartedPromise = new Promise((resolve) => {
      checkoutWriteStarted = resolve;
    });
    let deletionWriteStarted;
    const deletionWriteStartedPromise = new Promise((resolve) => {
      deletionWriteStarted = resolve;
    });
    let allowCheckoutWrite;
    const allowCheckoutWritePromise = new Promise((resolve) => {
      allowCheckoutWrite = resolve;
    });
    let allowDeletionWrite;
    const allowDeletionWritePromise = new Promise((resolve) => {
      allowDeletionWrite = resolve;
    });
    let checkoutIntercepted = false;
    let deletionIntercepted = false;

    Product.updateOne = function (filter, update, options) {
      if (
        options?.session &&
        update?.$inc?.stockQuantity < 0 &&
        !checkoutIntercepted
      ) {
        checkoutIntercepted = true;
        checkoutWriteStarted();
        return allowCheckoutWritePromise.then(() =>
          originalUpdateOne.call(this, filter, update, options)
        );
      }
      return originalUpdateOne.call(this, filter, update, options);
    };
    Product.findOneAndDelete = function (filter, options) {
      if (options?.session && !deletionIntercepted) {
        deletionIntercepted = true;
        deletionWriteStarted();
        return allowDeletionWritePromise.then(() =>
          originalFindOneAndDelete.call(this, filter, options)
        );
      }
      return originalFindOneAndDelete.call(this, filter, options);
    };

    let checkoutPromise;
    let deletionPromise;
    try {
      checkoutPromise = orderRequest(buyer);
      await checkoutWriteStartedPromise;
      deletionPromise = authedRequest(`/api/v1/products/${product._id}`, {
        method: 'DELETE',
        user: admin,
      });
      await deletionWriteStartedPromise;

      allowCheckoutWrite();
      allowDeletionWrite();
      const [checkoutResponse, deletionResponse] = await Promise.all([
        checkoutPromise,
        deletionPromise,
      ]);

      assert.ok([201, 409].includes(checkoutResponse.status));
      assert.ok([200, 409].includes(deletionResponse.status));

      const storedProduct = await Product.findById(product._id);
      const referencingOrders = await Order.find({ 'items.product': product._id });
      const activeOrders = referencingOrders.filter(
        (order) => order.inventoryReservationStatus === 'reserved'
      );

      if (storedProduct) {
        assert.equal(deletionResponse.status, 409);
        assert.equal(checkoutResponse.status, 201);
        assert.equal(storedProduct.stockQuantity, 4);
        assert.equal(activeOrders.length, 1);
      } else {
        assert.equal(deletionResponse.status, 200);
        assert.equal(checkoutResponse.status, 409);
        assert.equal(referencingOrders.length, 0);
        assert.equal(activeOrders.length, 0);
      }

      assert.equal(activeOrders.length > 0 && !storedProduct, false);
    } finally {
      allowCheckoutWrite();
      allowDeletionWrite();
      Product.updateOne = originalUpdateOne;
      Product.findOneAndDelete = originalFindOneAndDelete;
    }
  });

  it('preserves inventory and order state when deletion races with reservation release', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'reservation-release-delete-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({
      name: 'Buyer',
      email: 'reservation-release-delete-buyer@example.com',
    });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const checkoutResponse = await orderRequest(buyer);
    const orderId = checkoutResponse.body.data.order.id;
    assert.equal(checkoutResponse.status, 201);
    assert.equal((await Product.findById(product._id)).stockQuantity, 3);

    const originalUpdateOne = Product.updateOne;
    let releaseWriteStarted;
    const releaseWriteStartedPromise = new Promise((resolve) => {
      releaseWriteStarted = resolve;
    });
    let allowReleaseWrite;
    const allowReleaseWritePromise = new Promise((resolve) => {
      allowReleaseWrite = resolve;
    });
    let releaseIntercepted = false;
    Product.updateOne = function (filter, update, options) {
      if (
        options?.session &&
        update?.$inc?.stockQuantity > 0 &&
        !releaseIntercepted
      ) {
        releaseIntercepted = true;
        releaseWriteStarted();
        return allowReleaseWritePromise.then(() =>
          originalUpdateOne.call(this, filter, update, options)
        );
      }
      return originalUpdateOne.call(this, filter, update, options);
    };

    const { releaseExpiredReservation } = await import('../src/modules/orders/order.service.js');
    let releasePromise;
    try {
      releasePromise = releaseExpiredReservation(
        orderId,
        new Date(Date.now() + 16 * 60 * 1000)
      );
      await releaseWriteStartedPromise;

      const deletion = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'DELETE',
        user: admin,
      });
      assert.equal(deletion.status, 409);
      assert.equal((await Product.findById(product._id)).stockQuantity, 3);
      assert.equal((await Order.findById(orderId)).inventoryReservationStatus, 'reserved');

      allowReleaseWrite();
      const releaseResult = await releasePromise;
      assert.equal(releaseResult.released, true);
      assert.equal((await Product.findById(product._id)).stockQuantity, 5);

      const releasedOrder = await Order.findById(orderId);
      assert.equal(releasedOrder.inventoryReservationStatus, 'released');
      assert.equal(await Order.countDocuments({
        'items.product': product._id,
        inventoryReservationStatus: 'reserved',
      }), 0);

      const deletionAfterRelease = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'DELETE',
        user: admin,
      });
      assert.equal(deletionAfterRelease.status, 200);
      assert.equal(await Product.exists({ _id: product._id }), null);
      assert.equal((await Order.findById(orderId)).inventoryReservationStatus, 'released');
      assert.equal(await Order.countDocuments({
        'items.product': product._id,
        inventoryReservationStatus: 'reserved',
      }), 0);
    } finally {
      allowReleaseWrite();
      Product.updateOne = originalUpdateOne;
    }
  });

  it('releases failed-payment reservations in bounded batches', async () => {
    const buyerA = await createUser({ name: 'Buyer A', email: 'order-batch-a@example.com' });
    const buyerB = await createUser({ name: 'Buyer B', email: 'order-batch-b@example.com' });
    const productA = await createProduct({ stockQuantity: 3 });
    const productB = await createProduct({ stockQuantity: 3 });
    await createCart(buyerA, [{ product: productA._id, quantity: 1 }]);
    await createCart(buyerB, [{ product: productB._id, quantity: 1 }]);
    const responseA = await orderRequest(
      buyerA,
      checkout({ shippingAddress: SHIPPING_ADDRESS })
    );
    const responseB = await orderRequest(buyerB);
    await Order.updateOne(
      { _id: responseA.body.data.order.id },
      { $set: { paymentStatus: 'failed', reservationExpiresAt: new Date(Date.now() - 1000) } }
    );
    await Order.updateOne(
      { _id: responseB.body.data.order.id },
      { $set: { reservationExpiresAt: new Date(Date.now() - 1000) } }
    );

    const { releaseExpiredReservationsBatch } = await import(
      '../src/modules/orders/order.service.js'
    );
    const now = new Date();
    const firstBatch = await releaseExpiredReservationsBatch({ now, limit: 1 });
    const secondBatch = await releaseExpiredReservationsBatch({ now, limit: 1 });

    assert.equal(firstBatch.checked, 1);
    assert.equal(firstBatch.released, 1);
    assert.equal(secondBatch.checked, 1);
    assert.equal(secondBatch.released, 1);
    assert.equal((await Product.findById(productA._id)).stockQuantity, 3);
    assert.equal((await Product.findById(productB._id)).stockQuantity, 3);
    assert.equal(
      await Order.countDocuments({ inventoryReservationStatus: 'released' }),
      2
    );
  });

  it('restores a reservation on top of a later admin stock edit', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'order-release-stock-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'order-release-stock-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const response = await orderRequest(buyer);
    assert.equal(response.status, 201);

    const stockEdit = await authedRequest(`/api/v1/products/${product._id}`, {
      method: 'PATCH',
      user: admin,
      body: { stockQuantity: 7, expectedStockQuantity: 3 },
    });
    assert.equal(stockEdit.status, 200);

    const { releaseExpiredReservation } = await import('../src/modules/orders/order.service.js');
    const released = await releaseExpiredReservation(
      response.body.data.order.id,
      new Date(Date.now() + 16 * 60 * 1000)
    );

    assert.equal(released.released, true);
    assert.equal((await Product.findById(product._id)).stockQuantity, 9);
  });

  it('retries reservation release safely when an admin stock edit wins the write race', async () => {
    const admin = await createUser({
      name: 'Admin',
      email: 'order-release-race-admin@example.com',
      role: 'admin',
    });
    const buyer = await createUser({ name: 'Buyer', email: 'order-release-race-buyer@example.com' });
    const product = await createProduct({ stockQuantity: 5 });
    await createCart(buyer, [{ product: product._id, quantity: 2 }]);
    const response = await orderRequest(buyer);
    assert.equal(response.status, 201);

    const originalUpdateOne = Product.updateOne;
    let releaseUpdateStarted;
    const releaseUpdateStartedPromise = new Promise((resolve) => {
      releaseUpdateStarted = resolve;
    });
    let allowReleaseUpdate;
    const allowReleaseUpdatePromise = new Promise((resolve) => {
      allowReleaseUpdate = resolve;
    });
    let intercepted = false;
    Product.updateOne = function (filter, update, options) {
      if (options?.session && update?.$inc?.stockQuantity > 0 && !intercepted) {
        intercepted = true;
        releaseUpdateStarted();
        return allowReleaseUpdatePromise.then(() =>
          originalUpdateOne.call(this, filter, update, options)
        );
      }
      return originalUpdateOne.call(this, filter, update, options);
    };

    const { releaseExpiredReservation } = await import('../src/modules/orders/order.service.js');
    let releasePromise;
    try {
      releasePromise = releaseExpiredReservation(
        response.body.data.order.id,
        new Date(Date.now() + 16 * 60 * 1000)
      );
      await releaseUpdateStartedPromise;

      const stockEdit = await authedRequest(`/api/v1/products/${product._id}`, {
        method: 'PATCH',
        user: admin,
        body: { stockQuantity: 7, expectedStockQuantity: 3 },
      });
      assert.equal(stockEdit.status, 200);
      allowReleaseUpdate();

      const releaseResult = await releasePromise;
      assert.equal(releaseResult.released, true);
      assert.equal((await Product.findById(product._id)).stockQuantity, 9);

      const secondRelease = await releaseExpiredReservation(
        response.body.data.order.id,
        new Date(Date.now() + 17 * 60 * 1000)
      );
      assert.equal(secondRelease.released, false);
      assert.equal(secondRelease.reason, 'already_released');
      assert.equal((await Product.findById(product._id)).stockQuantity, 9);
    } finally {
      allowReleaseUpdate();
      Product.updateOne = originalUpdateOne;
    }
  });

  it('leaves a reservation pending when a referenced product is missing during release', async () => {
    const buyer = await createUser({ name: 'Buyer', email: 'order-release-missing@example.com' });
    const existingProduct = await createProduct({ stockQuantity: 4 });
    const deletedProduct = await createProduct({ stockQuantity: 4 });
    await createCart(buyer, [
      { product: existingProduct._id, quantity: 1 },
      { product: deletedProduct._id, quantity: 1 },
    ]);
    const response = await orderRequest(buyer);
    assert.equal(response.status, 201);
    assert.equal((await Product.findById(existingProduct._id)).stockQuantity, 3);
    await Product.deleteOne({ _id: deletedProduct._id });

    const { releaseExpiredReservation } = await import('../src/modules/orders/order.service.js');
    await assert.rejects(
      releaseExpiredReservation(
        response.body.data.order.id,
        new Date(Date.now() + 16 * 60 * 1000)
      ),
      (error) =>
        error.statusCode === 409 &&
        /manual reconciliation/i.test(error.message)
    );

    const order = await Order.findById(response.body.data.order.id);
    assert.equal(order.inventoryReservationStatus, 'reserved');
    assert.equal(order.paymentStatus, 'pending');
    assert.equal(order.reservationReleasedAt, null);
    assert.equal((await Product.findById(existingProduct._id)).stockQuantity, 3);
  });

  it('retries a transient transaction failure without duplicating inventory decrements', async () => {
    const buyer = await createUser({ name: 'Buyer', email: 'order-transient-retry@example.com' });
    const firstProduct = await createProduct({ stockQuantity: 4 });
    const secondProduct = await createProduct({ stockQuantity: 4 });
    await createCart(buyer, [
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
});
