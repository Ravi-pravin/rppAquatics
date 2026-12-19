import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.NODE_ENV = 'test';
process.env.PORT = '5102';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_payments_test';
process.env.JWT_SECRET = 'payments-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';
process.env.RAZORPAY_KEY_ID = 'rzp_test_paymentKey123';
process.env.RAZORPAY_KEY_SECRET = 'payments-test-provider-secret';
process.env.RAZORPAY_WEBHOOK_SECRET = 'payments-test-webhook-secret';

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
let PaymentAttempt;
let Refund;
let WebhookEvent;
let env;
let signAccessToken;
let memoryReplicaSet;
let server;
let baseUrl;
let nativeFetch;
let providerOrderSequence;
let providerOrderRequests;
let onProviderOrderRequest;
let holdProviderOrderResponse;
let providerRefundSequence;
let providerRefundRequests;
let providerRefundFailure;
const providerPayments = new Map();
const providerOrders = new Map();

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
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
  const response = await nativeFetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: rawBody ?? (body === undefined ? undefined : JSON.stringify(body)),
  });
  return { status: response.status, body: await response.json() };
};

const createUser = ({ name, email, role = 'customer' }) =>
  User.create({ name, email, password: VALID_PASSWORD, role });

const authCookiesFor = (user) => ({
  [env.cookieName]: signAccessToken(user._id),
  [env.csrfCookieName]: 'payments-test-csrf-token',
});

const authedRequest = (path, { method = 'GET', body, user, csrf = true } = {}) => {
  const cookies = authCookiesFor(user);
  return api(path, {
    method,
    body,
    cookies,
    headers: {
      origin: TRUSTED_ORIGIN,
      'x-requested-with': 'XMLHttpRequest',
      ...(csrf ? { 'x-csrf-token': cookies[env.csrfCookieName] } : {}),
    },
  });
};

const sendRefundWebhook = (eventId, event, refund, { signature } = {}) => {
  const rawBody = JSON.stringify({
    event,
    payload: { refund: { entity: refund } },
  });
  const webhookSignature =
    signature ??
    createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
      .update(rawBody)
      .digest('hex');
  return api('/api/v1/payments/webhook', {
    method: 'POST',
    rawBody,
    headers: {
      'x-razorpay-event-id': eventId,
      'x-razorpay-signature': webhookSignature,
    },
  });
};

const requestAdminRefund = (admin, orderId, body, { csrf = true } = {}) =>
  authedRequest(`/api/v1/admin/orders/${orderId}/refunds`, {
    method: 'POST',
    user: admin,
    body,
    csrf,
  });

const createProduct = (overrides = {}) =>
  Product.create({
    name: 'Java Fern',
    slug: `java-fern-${randomUUID().slice(0, 8)}`,
    description: 'A hardy aquarium plant suitable for freshwater tanks.',
    sku: `PLANT-${randomUUID().slice(0, 8).toUpperCase()}`,
    price: 25,
    discountPrice: null,
    images: [],
    stockQuantity: 5,
    isActive: true,
    ...overrides,
  });

const createOrder = async (user, product, quantity = 1) => {
  const cart = await Cart.findOne({ user: user._id });
  if (cart) {
    cart.items = [{ product: product._id, quantity }];
    await cart.save();
  } else {
    await Cart.create({ user: user._id, items: [{ product: product._id, quantity }] });
  }
  const response = await authedRequest('/api/v1/orders', {
    method: 'POST',
    user,
    body: {
      idempotencyKey: `checkout-${randomUUID()}`,
      shippingAddress: { ...SHIPPING_ADDRESS },
    },
  });
  assert.equal(response.status, 201);
  return response.body.data.order;
};

const withProviderMock = async (callback) => {
  globalThis.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url);
    if (url.origin !== 'https://api.razorpay.com') {
      return nativeFetch(input, init);
    }

    assert.equal(
      init.headers.Authorization,
      `Basic ${Buffer.from(`${process.env.RAZORPAY_KEY_ID}:${process.env.RAZORPAY_KEY_SECRET}`).toString('base64')}`
    );
    const path = url.pathname;
    if (init.method === 'POST' && path === '/v1/orders') {
      providerOrderRequests += 1;
      onProviderOrderRequest?.(providerOrderRequests);
      if (holdProviderOrderResponse) await holdProviderOrderResponse;
      const request = JSON.parse(init.body);
      const id = `order_test${++providerOrderSequence}`;
      const providerOrder = {
        id,
        amount: request.amount,
        currency: request.currency,
        receipt: request.receipt,
        status: 'created',
      };
      providerOrders.set(id, providerOrder);
      return new Response(JSON.stringify(providerOrder), { status: 200 });
    }

    const captureMatch = /^\/v1\/payments\/(pay_[A-Za-z0-9]+)\/capture$/.exec(path);
    if (init.method === 'POST' && captureMatch) {
      const payment = providerPayments.get(captureMatch[1]);
      if (!payment) return new Response('{}', { status: 404 });
      payment.status = 'captured';
      payment.captured = true;
      return new Response(JSON.stringify(payment), { status: 200 });
    }

    const refundMatch = /^\/v1\/payments\/(pay_[A-Za-z0-9]+)\/refund$/.exec(path);
    if (init.method === 'POST' && refundMatch) {
      providerRefundRequests += 1;
      if (providerRefundFailure) {
        return new Response(JSON.stringify({ error: { code: 'BAD_REQUEST_ERROR' } }), { status: 400 });
      }
      const request = JSON.parse(init.body);
      const providerRefund = {
        id: `rfnd_test${++providerRefundSequence}`,
        payment_id: refundMatch[1],
        amount: request.amount,
        currency: 'INR',
        status: 'pending',
        notes: request.notes,
      };
      return new Response(JSON.stringify(providerRefund), { status: 200 });
    }

    const paymentMatch = /^\/v1\/payments\/(pay_[A-Za-z0-9]+)$/.exec(path);
    if (init.method === 'GET' && paymentMatch) {
      const payment = providerPayments.get(paymentMatch[1]);
      return payment
        ? new Response(JSON.stringify(payment), { status: 200 })
        : new Response('{}', { status: 404 });
    }
    return new Response('{}', { status: 404 });
  };

  try {
    return await callback();
  } finally {
    globalThis.fetch = nativeFetch;
  }
};

const createPaymentAttempt = async (user, order, key = `payment-${randomUUID()}`) =>
  authedRequest(`/api/v1/payments/orders/${order.id}`, {
    method: 'POST',
    user,
    body: { idempotencyKey: key },
  });

const signPayment = (providerOrderId, paymentId) =>
  createHmac('sha256', process.env.RAZORPAY_KEY_SECRET)
    .update(`${providerOrderId}|${paymentId}`)
    .digest('hex');

const sendWebhook = (eventId, event, payment, rawBody) => {
  const body =
    rawBody ||
    JSON.stringify({
      event,
      payload: { payment: { entity: payment } },
    });
  const signature = createHmac('sha256', process.env.RAZORPAY_WEBHOOK_SECRET)
    .update(body)
    .digest('hex');
  return api('/api/v1/payments/webhook', {
    method: 'POST',
    rawBody: body,
    headers: {
      'x-razorpay-event-id': eventId,
      'x-razorpay-signature': signature,
    },
  });
};

const createCapturedOrder = async (user, product, amountMinor = 2500) => {
  const order = await createOrder(user, product);
  const prepared = await createPaymentAttempt(user, order, `captured-${randomUUID()}`);
  const payment = {
    id: `pay_${randomUUID().replaceAll('-', '').slice(0, 20)}`,
    order_id: prepared.body.data.payment.orderId,
    amount: amountMinor,
    amount_refunded: 0,
    currency: 'INR',
    status: 'captured',
    captured: true,
  };
  providerPayments.set(payment.id, payment);
  const captured = await sendWebhook(
    `evt_capture_${randomUUID()}`,
    'payment.captured',
    payment
  );
  assert.equal(captured.status, 200);
  return { order, attemptId: prepared.body.data.attempt.id, payment };
};

before(async () => {
  nativeFetch = globalThis.fetch;
  memoryReplicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_payments_test'));
  ({ signAccessToken } = await import('../src/modules/auth/auth.tokens.js'));
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Cart } = await import('../src/modules/cart/cart.model.js'));
  ({ default: Order } = await import('../src/modules/orders/order.model.js'));
  ({ default: PaymentAttempt } = await import('../src/modules/payments/paymentAttempt.model.js'));
  ({ default: Refund } = await import('../src/modules/payments/refund.model.js'));
  ({ default: WebhookEvent } = await import('../src/modules/payments/webhookEvent.model.js'));
  ({ default: env } = await import('../src/config/env.js'));
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Cart.syncIndexes(),
    Order.syncIndexes(),
    PaymentAttempt.syncIndexes(),
    Refund.syncIndexes(),
    WebhookEvent.syncIndexes(),
  ]);
  server = app.listen(0, '127.0.0.1');
  await new Promise((resolve, reject) => {
    server.once('listening', resolve);
    server.once('error', reject);
  });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

beforeEach(async () => {
  providerOrderSequence = 0;
  providerOrderRequests = 0;
  onProviderOrderRequest = undefined;
  holdProviderOrderResponse = undefined;
  providerRefundSequence = 0;
  providerRefundRequests = 0;
  providerRefundFailure = false;
  providerPayments.clear();
  providerOrders.clear();
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
    PaymentAttempt.deleteMany({}),
    Refund.deleteMany({}),
    WebhookEvent.deleteMany({}),
  ]);
});

after(async () => {
  globalThis.fetch = nativeFetch;
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryReplicaSet) await memoryReplicaSet.stop();
});

describe('Razorpay Test Mode payments', () => {
  it('creates provider orders from stored INR snapshots and clears cart only after verified capture', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-success@example.com' });
      const product = await createProduct({ price: 50, stockQuantity: 3 });
      const order = await createOrder(user, product, 2);

      const created = await createPaymentAttempt(
        user,
        order,
        'payment-create-idempotency-0001'
      );
      assert.equal(created.status, 200);
      assert.equal(created.body.data.payment.amount, 10000);
      assert.equal(created.body.data.payment.currency, 'INR');
      assert.equal(created.body.data.payment.keyId, process.env.RAZORPAY_KEY_ID);
      assert.equal(providerOrders.get(created.body.data.payment.orderId).amount, 10000);

      const paymentId = 'pay_testPayment123';
      providerPayments.set(paymentId, {
        id: paymentId,
        order_id: created.body.data.payment.orderId,
        amount: 10000,
        currency: 'INR',
        status: 'authorized',
        captured: false,
      });

      const verified = await authedRequest(`/api/v1/payments/orders/${order.id}/verify`, {
        method: 'POST',
        user,
        body: {
          paymentAttemptId: created.body.data.attempt.id,
          providerOrderId: created.body.data.payment.orderId,
          providerPaymentId: paymentId,
          signature: signPayment(created.body.data.payment.orderId, paymentId),
        },
      });

      assert.equal(verified.status, 200);
      assert.equal(verified.body.data.order.paymentStatus, 'paid');
      assert.equal(verified.body.data.order.fulfillmentStatus, 'processing');
      assert.equal(providerPayments.get(paymentId).captured, true);
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 0);
      assert.equal((await Product.findById(product._id)).stockQuantity, 1);
      assert.equal((await PaymentAttempt.findById(created.body.data.attempt.id)).status, 'captured');
    });
  });

  it('reuses an idempotent provider order and verifies webhook signatures over exact raw bytes', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-idempotency@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const idempotencyKey = 'payment-idempotency-key-0001';
      const first = await createPaymentAttempt(user, order, idempotencyKey);
      const repeated = await createPaymentAttempt(user, order, idempotencyKey);

      assert.equal(first.status, 200);
      assert.equal(repeated.status, 200);
      assert.equal(repeated.body.data.attempt.id, first.body.data.attempt.id);
      assert.equal(repeated.body.data.payment.orderId, first.body.data.payment.orderId);
      assert.equal(providerOrderRequests, 1);

      const payment = {
        id: 'pay_exactRawBody123',
        order_id: first.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'captured',
        captured: true,
      };
      const exactRawBody = `{\n  "event": "payment.captured",\n  "payload": { "payment": { "entity": ${JSON.stringify(payment)} } }\n}`;
      const captured = await sendWebhook(
        'evt_exact_raw_body_001',
        'payment.captured',
        payment,
        exactRawBody
      );
      assert.equal(captured.status, 200);
      assert.equal(captured.body.data.outcome, 'processed');
      assert.equal((await Order.findById(order.id)).paymentStatus, 'paid');
    });
  });

  it('submits only one provider order for concurrent requests with the same idempotency key', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-race@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      let releaseProviderResponse;
      let markFirstRequestStarted;
      let markSecondRequestStarted;
      const providerResponseGate = new Promise((resolve) => {
        releaseProviderResponse = resolve;
      });
      const firstRequestStarted = new Promise((resolve) => {
        markFirstRequestStarted = resolve;
      });
      const secondRequestStarted = new Promise((resolve) => {
        markSecondRequestStarted = resolve;
      });
      onProviderOrderRequest = (count) => {
        if (count === 1) markFirstRequestStarted();
        if (count === 2) markSecondRequestStarted();
      };
      holdProviderOrderResponse = providerResponseGate;

      const firstPending = createPaymentAttempt(
        user,
        order,
        'payment-concurrent-same-key-001'
      );
      await firstRequestStarted;
      const secondPending = createPaymentAttempt(
        user,
        order,
        'payment-concurrent-same-key-001'
      );
      const secondOutcome = await Promise.race([
        secondPending.then((response) => ({ response })),
        secondRequestStarted.then(() => ({ secondProviderSubmission: true })),
      ]);
      releaseProviderResponse();
      const [first, second] = await Promise.all([firstPending, secondPending]);

      assert.equal(first.status, 200);
      assert.equal(second.status, 409);
      assert.equal(secondOutcome.secondProviderSubmission, undefined);
      assert.equal(providerOrderRequests, 1);
      assert.equal(
        (await PaymentAttempt.countDocuments({ order: order.id, status: 'created' })),
        1
      );
    });
  });

  it('does not create simultaneous active payment attempts with different idempotency keys', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-attempt-race@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      let releaseProviderResponse;
      let markProviderRequestStarted;
      let markSecondProviderRequestStarted;
      const providerResponseGate = new Promise((resolve) => {
        releaseProviderResponse = resolve;
      });
      const providerRequestStarted = new Promise((resolve) => {
        markProviderRequestStarted = resolve;
      });
      const secondProviderRequestStarted = new Promise((resolve) => {
        markSecondProviderRequestStarted = resolve;
      });
      onProviderOrderRequest = (count) => {
        if (count === 1) markProviderRequestStarted();
        if (count === 2) markSecondProviderRequestStarted();
      };
      holdProviderOrderResponse = providerResponseGate;

      const firstPending = createPaymentAttempt(
        user,
        order,
        'payment-attempt-race-key-one'
      );
      await providerRequestStarted;
      const secondPending = createPaymentAttempt(
        user,
        order,
        'payment-attempt-race-key-two'
      );
      const secondOutcome = await Promise.race([
        secondPending.then((response) => ({ response })),
        secondProviderRequestStarted.then(() => ({ secondProviderSubmission: true })),
      ]);
      releaseProviderResponse();
      const [first, second] = await Promise.all([firstPending, secondPending]);

      assert.equal(first.status, 200);
      assert.equal(second.status, 409);
      assert.equal(secondOutcome.secondProviderSubmission, undefined);
      assert.equal(providerOrderRequests, 1);
      assert.equal(
        await PaymentAttempt.countDocuments({
          order: order.id,
          status: { $in: ['creating', 'created', 'authorized'] },
        }),
        1
      );
    });
  });

  it('rejects invalid client signatures without changing payment, order, or cart state', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-invalid-signature@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const created = await createPaymentAttempt(user, order, 'invalid-signature-key-0001');
      const response = await authedRequest(`/api/v1/payments/orders/${order.id}/verify`, {
        method: 'POST',
        user,
        body: {
          paymentAttemptId: created.body.data.attempt.id,
          providerOrderId: created.body.data.payment.orderId,
          providerPaymentId: 'pay_testInvalidSig123',
          signature: '0'.repeat(64),
        },
      });

      assert.equal(response.status, 400);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'pending');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 1);
    });
  });

  it('requires authentication, CSRF, and order ownership for payment mutations', async () => {
    await withProviderMock(async () => {
      const owner = await createUser({ name: 'Owner', email: 'payment-owner@example.com' });
      const other = await createUser({ name: 'Other', email: 'payment-other@example.com' });
      const product = await createProduct();
      const order = await createOrder(owner, product);
      const unauthenticated = await api(`/api/v1/payments/orders/${order.id}`, {
        method: 'POST',
        body: { idempotencyKey: 'unauthenticated-payment-key' },
        headers: {
          origin: TRUSTED_ORIGIN,
          'x-requested-with': 'XMLHttpRequest',
        },
      });
      const missingCsrf = await authedRequest(`/api/v1/payments/orders/${order.id}`, {
        method: 'POST',
        user: owner,
        csrf: false,
        body: { idempotencyKey: 'missing-csrf-payment-key' },
      });
      const idor = await createPaymentAttempt(other, order, 'payment-idor-key-00000001');

      assert.equal(unauthenticated.status, 401);
      assert.equal(missingCsrf.status, 403);
      assert.equal(idor.status, 404);
      assert.equal(providerOrderRequests, 0);
      assert.equal(await PaymentAttempt.countDocuments(), 0);
    });
  });

  it('deduplicates webhook event IDs and clears the cart once after captured payment', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'webhook-duplicate@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const prepared = await createPaymentAttempt(user, order, 'webhook-create-key-000001');
      const payment = {
        id: 'pay_webhookDuplicate123',
        order_id: prepared.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'captured',
        captured: true,
      };

      const first = await sendWebhook('evt_capture_duplicate_001', 'payment.captured', payment);
      const duplicate = await sendWebhook('evt_capture_duplicate_001', 'payment.captured', payment);

      assert.equal(first.status, 200);
      assert.equal(first.body.data.duplicate, false);
      assert.equal(duplicate.status, 200);
      assert.equal(duplicate.body.data.duplicate, true);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'paid');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 0);
      assert.equal(await WebhookEvent.countDocuments(), 1);
    });
  });

  it('handles out-of-order failed then captured events and allows a new retry after failure', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-retry@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const prepared = await createPaymentAttempt(user, order, 'payment-first-attempt-0001');
      const payment = {
        id: 'pay_retryPayment123',
        order_id: prepared.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'failed',
        error_code: 'BAD_REQUEST_ERROR',
      };

      const failed = await sendWebhook('evt_payment_failed_001', 'payment.failed', payment);
      assert.equal(failed.status, 200);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'failed');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 1);

      payment.status = 'captured';
      payment.captured = true;
      const captured = await sendWebhook('evt_payment_captured_002', 'payment.captured', payment);
      assert.equal(captured.status, 200);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'paid');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 0);

      const anotherOrder = await createOrder(user, product);
      const firstFailureOrder = await createPaymentAttempt(
        user,
        anotherOrder,
        'payment-retry-first-000001'
      );
      const failedPayment = {
        id: 'pay_retryFailure123',
        order_id: firstFailureOrder.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'failed',
      };
      await sendWebhook('evt_retry_failed_003', 'payment.failed', failedPayment);
      const retry = await createPaymentAttempt(
        user,
        anotherOrder,
        'payment-retry-second-00001'
      );

      assert.equal(retry.status, 200);
      assert.notEqual(retry.body.data.payment.orderId, firstFailureOrder.body.data.payment.orderId);
      assert.equal(providerOrderRequests, 3);
    });
  });

  it('rejects invalid webhook signatures and records signed amount mismatches for reconciliation', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'webhook-mismatch@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const prepared = await createPaymentAttempt(user, order, 'webhook-mismatch-key-0001');
      const payment = {
        id: 'pay_webhookMismatch123',
        order_id: prepared.body.data.payment.orderId,
        amount: 2600,
        currency: 'INR',
        status: 'captured',
        captured: true,
      };
      const rawBody = JSON.stringify({
        event: 'payment.captured',
        payload: { payment: { entity: payment } },
      });
      const invalid = await api('/api/v1/payments/webhook', {
        method: 'POST',
        rawBody,
        headers: {
          'x-razorpay-event-id': 'evt_invalid_signature_001',
          'x-razorpay-signature': 'f'.repeat(64),
        },
      });
      const mismatch = await sendWebhook(
        'evt_amount_mismatch_001',
        'payment.captured',
        payment,
        rawBody
      );

      assert.equal(invalid.status, 400);
      assert.equal(await WebhookEvent.countDocuments(), 1);
      assert.equal(mismatch.status, 200);
      assert.equal(mismatch.body.data.outcome, 'manual_reconciliation');
      assert.equal((await Order.findById(order.id)).paymentStatus, 'pending');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 1);
      assert.equal((await PaymentAttempt.findOne({ order: order.id })).reconciliationRequired, true);
    });
  });

  it('does not apply a captured event when the signed provider entity is not captured', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-state-mismatch@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const prepared = await createPaymentAttempt(user, order);
      const mismatchedPayment = {
        id: `pay_${randomUUID().replaceAll('-', '').slice(0, 20)}`,
        order_id: prepared.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'failed',
        captured: false,
      };

      const response = await sendWebhook(
        `evt_mismatched_state_${randomUUID()}`,
        'payment.captured',
        mismatchedPayment
      );

      assert.equal(response.status, 200);
      assert.equal(response.body.data.outcome, 'manual_reconciliation');
      assert.equal((await Order.findById(order.id)).paymentStatus, 'pending');
      assert.equal(
        await PaymentAttempt.countDocuments({
          order: order.id,
          status: 'captured',
        }),
        0
      );
    });
  });

  it('does not process a late captured payment after the reservation has expired', async () => {
    await withProviderMock(async () => {
      const user = await createUser({ name: 'Buyer', email: 'payment-late@example.com' });
      const product = await createProduct();
      const order = await createOrder(user, product);
      const prepared = await createPaymentAttempt(user, order, 'payment-late-key-0000001');
      await Order.updateOne(
        { _id: order.id },
        { $set: { reservationExpiresAt: new Date(Date.now() - 1000) } }
      );
      const payment = {
        id: 'pay_latePayment123',
        order_id: prepared.body.data.payment.orderId,
        amount: 2500,
        currency: 'INR',
        status: 'captured',
        captured: true,
      };

      const response = await sendWebhook('evt_late_capture_001', 'payment.captured', payment);

      assert.equal(response.status, 200);
      assert.equal(response.body.data.outcome, 'manual_reconciliation');
      assert.equal((await Order.findById(order.id)).paymentStatus, 'pending');
      assert.equal((await Cart.findOne({ user: user._id })).items.length, 1);
      const attempt = await PaymentAttempt.findOne({ order: order.id });
      assert.equal(attempt.status, 'captured_after_expiry');
      assert.equal(attempt.reconciliationRequired, true);
    });
  });

  it('allows authorized admins to request bounded partial refunds and applies confirmed events once', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'Refund Admin',
        email: 'refund-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'Refund Customer',
        email: 'refund-customer@example.com',
      });
      const product = await createProduct();
      const { order, attemptId, payment } = await createCapturedOrder(customer, product);
      const firstRequest = {
        amountMinor: 1000,
        idempotencyKey: 'refund-partial-first-0001',
        reason: 'Item adjustment',
      };

      const first = await requestAdminRefund(admin, order.id, firstRequest);
      const repeated = await requestAdminRefund(admin, order.id, firstRequest);
      const tooMuch = await requestAdminRefund(admin, order.id, {
        amountMinor: 1501,
        idempotencyKey: 'refund-partial-over-limit-01',
        reason: 'Exceeds remaining balance',
      });

      assert.equal(first.status, 202);
      assert.equal(first.body.data.refund.status, 'pending');
      assert.equal(first.body.data.order.paymentStatus, 'paid');
      assert.equal(repeated.status, 202);
      assert.equal(repeated.body.data.refund.id, first.body.data.refund.id);
      assert.equal(providerRefundRequests, 1);
      assert.equal(tooMuch.status, 409);

      const refundEntity = {
        id: 'rfnd_test1',
        payment_id: payment.id,
        amount: 1000,
        currency: 'INR',
        status: 'processed',
        notes: { internal_refund_id: first.body.data.refund.id },
      };
      const processed = await sendRefundWebhook(
        'evt_refund_processed_001',
        'refund.processed',
        refundEntity
      );
      const duplicate = await sendRefundWebhook(
        'evt_refund_processed_001',
        'refund.processed',
        refundEntity
      );
      refundEntity.status = 'pending';
      const outOfOrderCreated = await sendRefundWebhook(
        'evt_refund_created_late_001',
        'refund.created',
        refundEntity
      );

      assert.equal(processed.status, 200);
      assert.equal(duplicate.body.data.duplicate, true);
      assert.equal(outOfOrderCreated.status, 200);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'partially_refunded');
      let attempt = await PaymentAttempt.findById(attemptId);
      assert.equal(attempt.refundedAmountMinor, 1000);
      assert.equal(attempt.pendingRefundAmountMinor, 0);
      payment.amount_refunded = 1000;

      const second = await requestAdminRefund(admin, order.id, {
        amountMinor: 1500,
        idempotencyKey: 'refund-partial-second-0001',
        reason: 'Remaining balance',
      });
      assert.equal(second.status, 202);
      const finalRefundEntity = {
        id: 'rfnd_test2',
        payment_id: payment.id,
        amount: 1500,
        currency: 'INR',
        status: 'processed',
        notes: { internal_refund_id: second.body.data.refund.id },
      };
      await sendRefundWebhook(
        'evt_refund_processed_002',
        'refund.processed',
        finalRefundEntity
      );

      assert.equal((await Order.findById(order.id)).paymentStatus, 'refunded');
      attempt = await PaymentAttempt.findById(attemptId);
      assert.equal(attempt.refundedAmountMinor, 2500);
      assert.equal(attempt.pendingRefundAmountMinor, 0);
      assert.equal(await Refund.countDocuments({ order: order.id, status: 'processed' }), 2);
    });
  });

  it('releases refund capacity after a definitive provider rejection and permits a new request', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'Refund Failure Admin',
        email: 'refund-failure-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'Refund Failure Customer',
        email: 'refund-failure-customer@example.com',
      });
      const product = await createProduct();
      const { order, attemptId } = await createCapturedOrder(customer, product);
      providerRefundFailure = true;

      const rejected = await requestAdminRefund(admin, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-provider-rejected-001',
        reason: 'Provider failure test',
      });
      assert.equal(rejected.status, 502);
      assert.equal(await Refund.countDocuments({ order: order.id, status: 'failed' }), 1);
      assert.equal((await PaymentAttempt.findById(attemptId)).pendingRefundAmountMinor, 0);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'paid');

      providerRefundFailure = false;
      const retried = await requestAdminRefund(admin, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-provider-retry-0001',
        reason: 'Retry after provider rejection',
      });
      assert.equal(retried.status, 202);
      assert.equal(providerRefundRequests, 2);
      assert.equal((await PaymentAttempt.findById(attemptId)).pendingRefundAmountMinor, 1000);
    });
  });

  it('serializes concurrent partial refund requests against the remaining captured balance', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'Concurrent Refund Admin',
        email: 'refund-concurrent-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'Concurrent Refund Customer',
        email: 'refund-concurrent-customer@example.com',
      });
      const product = await createProduct();
      const { order, attemptId } = await createCapturedOrder(customer, product);
      const responses = await Promise.all([
        requestAdminRefund(admin, order.id, {
          amountMinor: 1500,
          idempotencyKey: 'refund-concurrent-request-0001',
          reason: 'Concurrent partial one',
        }),
        requestAdminRefund(admin, order.id, {
          amountMinor: 1500,
          idempotencyKey: 'refund-concurrent-request-0002',
          reason: 'Concurrent partial two',
        }),
      ]);

      assert.deepEqual(responses.map((response) => response.status).sort(), [202, 409]);
      assert.equal(providerRefundRequests, 1);
      assert.equal((await PaymentAttempt.findById(attemptId)).pendingRefundAmountMinor, 1500);
      assert.equal(await Refund.countDocuments({ order: order.id }), 1);
    });
  });

  it('blocks new refunds when the provider reports prior refunds missing from internal records', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'External Refund Admin',
        email: 'refund-external-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'External Refund Customer',
        email: 'refund-external-customer@example.com',
      });
      const product = await createProduct();
      const { order, attemptId, payment } = await createCapturedOrder(customer, product);
      payment.amount_refunded = 500;

      const response = await requestAdminRefund(admin, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-external-prior-0001',
        reason: 'External refund mismatch',
      });

      assert.equal(response.status, 409);
      assert.equal(providerRefundRequests, 0);
      assert.equal((await PaymentAttempt.findById(attemptId)).reconciliationRequired, true);
      assert.equal(await Refund.countDocuments({ order: order.id }), 0);
    });
  });

  it('rejects refund webhooks with invalid raw-body signatures and restricts initiation to admins with CSRF', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'Refund Security Admin',
        email: 'refund-security-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'Refund Security Customer',
        email: 'refund-security-customer@example.com',
      });
      const product = await createProduct();
      const { order, payment } = await createCapturedOrder(customer, product);

      const customerDenied = await requestAdminRefund(customer, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-customer-denied-0001',
      });
      const missingCsrf = await requestAdminRefund(
        admin,
        order.id,
        {
          amountMinor: 1000,
          idempotencyKey: 'refund-csrf-missing-0001',
        },
        { csrf: false }
      );
      const request = await requestAdminRefund(admin, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-invalid-signature-001',
      });
      const invalidWebhook = await sendRefundWebhook(
        'evt_refund_invalid_sig_001',
        'refund.processed',
        {
          id: 'rfnd_test1',
          payment_id: payment.id,
          amount: 1000,
          currency: 'INR',
          status: 'processed',
          notes: { internal_refund_id: request.body.data.refund.id },
        },
        { signature: '0'.repeat(64) }
      );

      assert.equal(customerDenied.status, 403);
      assert.equal(missingCsrf.status, 403);
      assert.equal(request.status, 202);
      assert.equal(invalidWebhook.status, 400);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'paid');
      assert.equal((await Refund.findById(request.body.data.refund.id)).status, 'pending');
      assert.equal(providerRefundRequests, 1);
    });
  });

  it('handles refund failure and later provider processing events without duplicate accounting', async () => {
    await withProviderMock(async () => {
      const admin = await createUser({
        name: 'Refund Events Admin',
        email: 'refund-events-admin@example.com',
        role: 'admin',
      });
      const customer = await createUser({
        name: 'Refund Events Customer',
        email: 'refund-events-customer@example.com',
      });
      const product = await createProduct();
      const { order, attemptId, payment } = await createCapturedOrder(customer, product);
      const request = await requestAdminRefund(admin, order.id, {
        amountMinor: 1000,
        idempotencyKey: 'refund-event-ordering-0001',
        reason: 'Event ordering test',
      });
      const entity = {
        id: 'rfnd_test1',
        payment_id: payment.id,
        amount: 1000,
        currency: 'INR',
        status: 'failed',
        notes: { internal_refund_id: request.body.data.refund.id },
      };

      await sendRefundWebhook('evt_refund_failed_001', 'refund.failed', entity);
      entity.status = 'pending';
      await sendRefundWebhook('evt_refund_created_after_failure_001', 'refund.created', entity);
      assert.equal((await Refund.findById(request.body.data.refund.id)).status, 'failed');
      assert.equal((await PaymentAttempt.findById(attemptId)).pendingRefundAmountMinor, 0);

      entity.status = 'processed';
      await sendRefundWebhook('evt_refund_processed_after_failure_001', 'refund.processed', entity);
      const refund = await Refund.findById(request.body.data.refund.id);
      const attempt = await PaymentAttempt.findById(attemptId);
      assert.equal(refund.status, 'processed');
      assert.equal(refund.failureCode, 'refund_processed_after_failure');
      assert.equal(attempt.refundedAmountMinor, 1000);
      assert.equal(attempt.reconciliationRequired, true);
      assert.equal((await Order.findById(order.id)).paymentStatus, 'partially_refunded');
    });
  });
});
