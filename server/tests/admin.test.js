import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { signAccessToken } from '../src/modules/auth/auth.tokens.js';

process.env.NODE_ENV = 'test';
process.env.PORT = '5101';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_admin_test';
process.env.JWT_SECRET = 'admin-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const TRUSTED_ORIGIN = 'http://localhost:5173';
const VALID_PASSWORD = 'Password123!';
const requestOriginHeaders = {
  origin: TRUSTED_ORIGIN,
  'x-requested-with': 'XMLHttpRequest',
};

let app;
let User;
let Product;
let Category;
let Order;
let PaymentAttempt;
let env;
let memoryServer;
let server;
let baseUrl;

const buildCookieHeader = (cookies) =>
  Object.entries(cookies)
    .map(([name, value]) => `${name}=${value}`)
    .join('; ');

const api = async (
  path,
  { method = 'GET', body, user, csrf = true, headers = {} } = {}
) => {
  const requestHeaders = { ...requestOriginHeaders, ...headers };
  if (body !== undefined) requestHeaders['content-type'] = 'application/json';
  if (user) {
    const cookies = {
      [env.cookieName]: signAccessToken(user._id),
      [env.csrfCookieName]: 'admin-test-csrf-token',
    };
    requestHeaders.cookie = buildCookieHeader(cookies);
    if (csrf) requestHeaders['x-csrf-token'] = cookies[env.csrfCookieName];
  }

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: requestHeaders,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let responseBody = null;
  try {
    responseBody = await response.json();
  } catch {
    responseBody = null;
  }
  return { status: response.status, body: responseBody };
};

const createUser = ({ name, email, role = 'customer', isActive = true }) =>
  User.create({ name, email, password: VALID_PASSWORD, role, isActive });

const createCategory = (overrides = {}) =>
  Category.create({
    name: `Category ${Math.random().toString(16).slice(2, 8)}`,
    slug: `category-${Math.random().toString(16).slice(2, 8)}`,
    description: 'Aquarium category description',
    image: { url: '', altText: '' },
    isActive: true,
    ...overrides,
  });

const createProduct = (overrides = {}) =>
  Product.create({
    name: `Aquarium Product ${Math.random().toString(16).slice(2, 8)}`,
    slug: `aquarium-product-${Math.random().toString(16).slice(2, 8)}`,
    description: 'A practical product for freshwater aquariums.',
    sku: `ADMIN-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
    price: 100,
    discountPrice: null,
    category: null,
    images: [],
    stockQuantity: 5,
    isActive: true,
    isFeatured: false,
    ...overrides,
  });

before(async () => {
  memoryServer = await MongoMemoryServer.create();
  await mongoose.connect(memoryServer.getUri('rpp_aquatics_admin_test'));
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Category } = await import('../src/modules/categories/category.model.js'));
  ({ default: Order } = await import('../src/modules/orders/order.model.js'));
  ({ default: PaymentAttempt } = await import('../src/modules/payments/paymentAttempt.model.js'));
  ({ default: env } = await import('../src/config/env.js'));
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Category.syncIndexes(),
    Order.syncIndexes(),
    PaymentAttempt.syncIndexes(),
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
    Category.deleteMany({}),
    Order.deleteMany({}),
    PaymentAttempt.deleteMany({}),
  ]);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryServer) await memoryServer.stop();
});

describe('Admin API', () => {
  it('requires authentication for all admin endpoints', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const responses = await Promise.all([
      api('/api/v1/admin/dashboard'),
      api('/api/v1/admin/products'),
      api('/api/v1/admin/categories'),
      api('/api/v1/admin/customers'),
      api(`/api/v1/admin/customers/${id}`),
      api('/api/v1/admin/orders'),
      api(`/api/v1/admin/orders/${id}`),
      api(`/api/v1/admin/customers/${id}/status`, {
        method: 'PATCH',
        body: { isActive: false },
      }),
      api(`/api/v1/admin/orders/${id}/fulfillment`, {
        method: 'PATCH',
        body: { fulfillmentStatus: 'shipped' },
      }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 401);
      assert.equal(response.body.success, false);
    }
  });

  it('rejects customer access to admin endpoints', async () => {
    const customer = await createUser({ name: 'Customer One', email: 'customer-one@example.com' });
    const id = new mongoose.Types.ObjectId().toString();
    const responses = await Promise.all([
      api('/api/v1/admin/dashboard', { user: customer }),
      api('/api/v1/admin/products', { user: customer }),
      api('/api/v1/admin/categories', { user: customer }),
      api('/api/v1/admin/customers', { user: customer }),
      api('/api/v1/admin/orders', { user: customer }),
      api(`/api/v1/admin/customers/${id}/status`, {
        method: 'PATCH',
        user: customer,
        body: { isActive: false },
      }),
      api(`/api/v1/admin/orders/${id}/fulfillment`, {
        method: 'PATCH',
        user: customer,
        body: { fulfillmentStatus: 'shipped' },
      }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    }
  });

  it('returns dashboard metrics from current database records', async () => {
    const admin = await createUser({ name: 'Admin', email: 'dashboard-admin@example.com', role: 'admin' });
    await createProduct();
    await createProduct({ isActive: false });
    await createCategory();
    await createCategory({ isActive: false });
    await createUser({ name: 'Customer', email: 'dashboard-customer@example.com' });
    await createUser({
      name: 'Inactive Customer',
      email: 'dashboard-inactive@example.com',
      isActive: false,
    });

    const response = await api('/api/v1/admin/dashboard', { user: admin });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data.metrics, {
      totalProducts: 2,
      activeProducts: 1,
      totalCategories: 2,
      activeCategories: 1,
      totalCustomers: 2,
      activeCustomers: 1,
      totalOrders: 0,
      pendingPaymentOrders: 0,
      paidOrders: 0,
      processingOrders: 0,
    });
  });

  it('lists and scopes admin order details with safe customer projections', async () => {
    const admin = await createUser({ name: 'Admin', email: 'orders-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Order Customer', email: 'order-customer@example.com' });
    const order = await Order.create({
      orderNumber: 'RPP-ADMIN-ORDER-0001',
      user: customer._id,
      items: [{
        product: new mongoose.Types.ObjectId(),
        productName: 'Java Fern',
        sku: 'PLANT-ADMIN',
        quantity: 2,
        unitPriceMinor: 1250,
        lineTotalMinor: 2500,
      }],
      currency: 'INR',
      subtotalMinor: 2500,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 2500,
      shippingAddress: {
        recipientName: 'Order Customer',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        addressLine2: '',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
      paymentStatus: 'paid',
      fulfillmentStatus: 'processing',
      inventoryReservationStatus: 'committed',
      reservationExpiresAt: new Date(),
      idempotencyKey: 'admin-order-idempotency-0001',
      requestHash: 'a'.repeat(64),
    });
    await PaymentAttempt.create({
      user: customer._id,
      order: order._id,
      idempotencyKey: 'admin-payment-attempt-key-0001',
      providerOrderId: 'order_adminReview1',
      providerPaymentId: 'pay_adminReview1',
      amountMinor: 2500,
      currency: 'INR',
      status: 'captured_after_expiry',
      reconciliationRequired: true,
      failureCode: 'reservation_expired',
    });

    const list = await api('/api/v1/admin/orders?paymentStatus=paid&search=order-customer', {
      user: admin,
    });
    const detail = await api(`/api/v1/admin/orders/${order._id}`, { user: admin });

    assert.equal(list.status, 200);
    assert.equal(list.body.data.orders.length, 1);
    assert.equal(list.body.data.orders[0].customer.email, customer.email);
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.order.shippingAddress.city, 'Pune');
    assert.equal(detail.body.data.order.user, undefined);
    assert.equal(detail.body.data.order.idempotencyKey, undefined);
    assert.equal(detail.body.data.order.paymentReconciliationRequired, true);
    assert.equal(detail.body.data.order.paymentIssues[0].issue, 'reservation_expired');
    assert.equal(detail.body.data.order.paymentIssues[0].providerPaymentId, undefined);
  });

  it('searches matching customers beyond the previous 500-record cutoff', async () => {
    const admin = await createUser({
      name: 'Search Admin',
      email: 'search-admin@example.com',
      role: 'admin',
    });
    const firstCustomer = await createUser({
      name: 'Matching Customer',
      email: 'matching-customer-0@example.com',
    });
    const storedCustomer = await User.findById(firstCustomer._id)
      .select('+password')
      .lean();
    const additionalCustomers = await User.insertMany(
      Array.from({ length: 500 }, (_, index) => ({
        ...storedCustomer,
        _id: new mongoose.Types.ObjectId(),
        email: `matching-customer-${index + 1}@example.com`,
      }))
    );
    const lastCustomer = additionalCustomers[additionalCustomers.length - 1];
    const order = await Order.create({
      orderNumber: 'RPP-SEARCH-CUTOFF-0001',
      user: lastCustomer._id,
      items: [{
        product: new mongoose.Types.ObjectId(),
        productName: 'Java Fern',
        sku: 'PLANT-SEARCH-CUTOFF',
        quantity: 1,
        unitPriceMinor: 2500,
        lineTotalMinor: 2500,
      }],
      currency: 'INR',
      subtotalMinor: 2500,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 2500,
      shippingAddress: {
        recipientName: 'Matching Customer',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
      paymentStatus: 'paid',
      fulfillmentStatus: 'processing',
      inventoryReservationStatus: 'committed',
      reservationExpiresAt: new Date(),
      idempotencyKey: 'order-search-cutoff-idempotency-0001',
      requestHash: 'c'.repeat(64),
    });

    const response = await api(
      `/api/v1/admin/orders?search=${encodeURIComponent('Matching Customer')}`,
      { user: admin }
    );

    assert.equal(response.status, 200);
    assert.equal(response.body.data.pagination.total, 1);
    assert.equal(response.body.data.orders[0].id, order._id.toString());
    assert.equal(response.body.data.orders[0].customer.email, lastCustomer.email);
  });

  it('allows only validated fulfillment transitions and records the admin actor', async () => {
    const admin = await createUser({ name: 'Fulfillment Admin', email: 'fulfillment-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Fulfillment Customer', email: 'fulfillment-customer@example.com' });
    const order = await Order.create({
      orderNumber: 'RPP-FULFILLMENT-0001',
      user: customer._id,
      items: [{
        product: new mongoose.Types.ObjectId(),
        productName: 'Java Fern',
        sku: 'PLANT-FULFILLMENT',
        quantity: 1,
        unitPriceMinor: 2500,
        lineTotalMinor: 2500,
      }],
      currency: 'INR',
      subtotalMinor: 2500,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 2500,
      shippingAddress: {
        recipientName: 'Fulfillment Customer',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
      paymentStatus: 'paid',
      fulfillmentStatus: 'processing',
      inventoryReservationStatus: 'committed',
      reservationExpiresAt: new Date(),
      idempotencyKey: 'fulfillment-order-idempotency-0001',
      requestHash: 'b'.repeat(64),
    });

    const invalidSkip = await api(`/api/v1/admin/orders/${order._id}/fulfillment`, {
      method: 'PATCH',
      user: admin,
      body: { fulfillmentStatus: 'delivered' },
    });
    const shipped = await api(`/api/v1/admin/orders/${order._id}/fulfillment`, {
      method: 'PATCH',
      user: admin,
      body: { fulfillmentStatus: 'shipped' },
    });
    const delivered = await api(`/api/v1/admin/orders/${order._id}/fulfillment`, {
      method: 'PATCH',
      user: admin,
      body: { fulfillmentStatus: 'delivered' },
    });
    const attemptToMarkPayment = await api(`/api/v1/admin/orders/${order._id}/fulfillment`, {
      method: 'PATCH',
      user: admin,
      body: { fulfillmentStatus: 'paid' },
    });

    assert.equal(invalidSkip.status, 409);
    assert.equal(shipped.status, 200);
    assert.equal(shipped.body.data.order.fulfillmentHistory[0].actor.id, admin._id.toString());
    await Order.updateOne(
      { _id: order._id },
      { $set: { paymentStatus: 'partially_refunded' } }
    );
    assert.equal(delivered.status, 200);
    assert.equal(attemptToMarkPayment.status, 400);
    assert.equal((await Order.findById(order._id)).paymentStatus, 'partially_refunded');
  });

  it('lists active and inactive products with validated search and pagination', async () => {
    const admin = await createUser({ name: 'Admin', email: 'products-admin@example.com', role: 'admin' });
    await createProduct({ name: 'Admin Search Plant', slug: 'admin-search-plant', sku: 'ADMIN-PLANT-1' });
    await createProduct({
      name: 'Archived Admin Plant',
      slug: 'archived-admin-plant',
      sku: 'ADMIN-PLANT-2',
      isActive: false,
    });

    const response = await api('/api/v1/admin/products?status=inactive&search=Archived&page=1&limit=1', {
      user: admin,
    });
    const invalid = await api('/api/v1/admin/products?limit=51', { user: admin });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.products.length, 1);
    assert.equal(response.body.data.products[0].isActive, false);
    assert.equal(response.body.data.pagination.total, 1);
    assert.equal(invalid.status, 400);
  });

  it('lists inactive categories and includes product reference counts', async () => {
    const admin = await createUser({ name: 'Admin', email: 'categories-admin@example.com', role: 'admin' });
    const activeCategory = await createCategory({ name: 'Plant Category', slug: 'plant-category' });
    await createProduct({ category: activeCategory._id });
    await createProduct({ category: activeCategory._id, isActive: false });
    await createCategory({
      name: 'Archived Category',
      slug: 'archived-category',
      isActive: false,
    });

    const response = await api('/api/v1/admin/categories?status=active&search=Plant', { user: admin });

    assert.equal(response.status, 200);
    assert.equal(response.body.data.categories.length, 1);
    assert.equal(response.body.data.categories[0].productCount, 2);
    assert.equal(response.body.data.categories[0].activeProductCount, 1);
  });

  it('lists and updates customers using safe fields without allowing role changes', async () => {
    const admin = await createUser({ name: 'Admin', email: 'customers-admin@example.com', role: 'admin' });
    const customer = await createUser({
      name: 'Searchable Customer',
      email: 'searchable@example.com',
    });
    const list = await api('/api/v1/admin/customers?search=Searchable&status=active', { user: admin });
    const details = await api(`/api/v1/admin/customers/${customer._id}`, { user: admin });
    const updated = await api(`/api/v1/admin/customers/${customer._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: false, role: 'admin' },
    });
    const promoted = await User.findById(customer._id);

    assert.equal(list.status, 200);
    assert.equal(list.body.data.customers.length, 1);
    assert.equal(details.status, 200);
    assert.equal(details.body.data.customer.password, undefined);
    assert.equal(details.body.data.customer.passwordHash, undefined);
    assert.equal(details.body.data.customer.role, 'customer');
    assert.equal(updated.status, 200);
    assert.equal(updated.body.data.customer.isActive, false);
    assert.equal(promoted.role, 'customer');
    assert.equal(promoted.isActive, false);
  });

  it('rejects invalid customer IDs and status input, and hides non-customer accounts', async () => {
    const admin = await createUser({ name: 'Admin', email: 'validation-admin@example.com', role: 'admin' });
    const otherAdmin = await createUser({
      name: 'Other Admin',
      email: 'other-admin@example.com',
      role: 'admin',
    });
    const invalidId = await api('/api/v1/admin/customers/not-an-id', { user: admin });
    const invalidStatus = await api(`/api/v1/admin/customers/${otherAdmin._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { isActive: 'false' },
    });
    const hiddenAdmin = await api(`/api/v1/admin/customers/${otherAdmin._id}`, { user: admin });

    assert.equal(invalidId.status, 400);
    assert.equal(invalidStatus.status, 400);
    assert.equal(hiddenAdmin.status, 404);
  });

  it('requires CSRF for customer status changes', async () => {
    const admin = await createUser({ name: 'Admin', email: 'csrf-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Customer', email: 'csrf-customer@example.com' });

    const response = await api(`/api/v1/admin/customers/${customer._id}/status`, {
      method: 'PATCH',
      user: admin,
      csrf: false,
      body: { isActive: false },
    });
    const unchanged = await User.findById(customer._id);

    assert.equal(response.status, 403);
    assert.equal(unchanged.isActive, true);
  });
});
