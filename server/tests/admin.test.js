import { after, before, beforeEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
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
let StockPurchase;
let env;
let memoryReplicaSet;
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

const createOrder = ({ customer, product, quantity = 2, status = 'pending', orderNumber }) =>
  Order.create({
    orderNumber: orderNumber || `RPP-ADMIN-${Math.random().toString(16).slice(2, 8).toUpperCase()}`,
    user: customer._id,
    items: [
      {
        product: product?._id || new mongoose.Types.ObjectId(),
        productName: product?.name || 'Java Fern',
        sku: product?.sku || 'PLANT-ADMIN',
        quantity,
        unitPriceMinor: 1250,
        lineTotalMinor: 1250 * quantity,
      },
    ],
    currency: 'INR',
    subtotalMinor: 1250 * quantity,
    shippingMinor: 0,
    taxMinor: 0,
    totalMinor: 1250 * quantity,
    shippingAddress: {
      recipientName: customer.name,
      phone: '+91 98765 43210',
      addressLine1: '12 Example Road',
      addressLine2: '',
      city: 'Pune',
      state: 'Maharashtra',
      postalCode: '411001',
      countryCode: 'IN',
    },
    status,
    idempotencyKey: `admin-order-idempotency-${Math.random().toString(16).slice(2, 10)}`,
    requestHash: 'a'.repeat(64),
  });

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({
    replSet: { count: 1 },
  });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_admin_test'));
  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Category } = await import('../src/modules/categories/category.model.js'));
  ({ default: Order } = await import('../src/modules/orders/order.model.js'));
  ({ default: StockPurchase } = await import('../src/modules/stockPurchases/stockPurchase.model.js'));
  ({ default: env } = await import('../src/config/env.js'));
  await Promise.all([
    User.syncIndexes(),
    Product.syncIndexes(),
    Category.syncIndexes(),
    Order.syncIndexes(),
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
    Category.deleteMany({}),
    Order.deleteMany({}),
    StockPurchase.deleteMany({}),
  ]);
});

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryReplicaSet) await memoryReplicaSet.stop();
});

describe('Admin API', () => {
  it('requires authentication for all admin endpoints', async () => {
    const id = new mongoose.Types.ObjectId().toString();
    const responses = await Promise.all([
      api('/api/v1/admin/dashboard'),
      api('/api/v1/admin/products'),
      api('/api/v1/admin/categories'),
      api('/api/v1/admin/orders'),
      api(`/api/v1/admin/orders/${id}`),
      api(`/api/v1/admin/orders/${id}/status`, {
        method: 'PATCH',
        body: { status: 'confirmed' },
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
      api('/api/v1/admin/orders', { user: customer }),
      api(`/api/v1/admin/orders/${id}/status`, {
        method: 'PATCH',
        user: customer,
        body: { status: 'confirmed' },
      }),
    ]);

    for (const response of responses) {
      assert.equal(response.status, 403);
      assert.equal(response.body.success, false);
    }
  });

  it('returns all-zero dashboard summary safely on an empty database', async () => {
    const admin = await createUser({
      name: 'Empty Dashboard Admin',
      email: 'empty-dashboard-admin@example.com',
      role: 'admin',
    });

    const response = await api('/api/v1/admin/dashboard', { user: admin });

    assert.equal(response.status, 200);
    assert.deepEqual(response.body.data, {
      inventory: {
        totalProducts: 0,
        activeProducts: 0,
        totalStockUnits: 0,
        outOfStockCount: 0,
        lowStockCount: 0,
        lowStockThreshold: 5,
        attentionProducts: [],
      },
      stockPurchases: {
        totalPurchases: 0,
        totalUnitsPurchased: 0,
        totalSpendMinor: 0,
        recentPurchases: [],
      },
      orders: {
        totalOrders: 0,
        pending: 0,
        confirmed: 0,
        processing: 0,
        shipped: 0,
        delivered: 0,
        cancelled: 0,
      },
    });
    assert.equal(response.body.data.metrics, undefined);
  });

  it('aggregates active-only inventory, stock purchases, and new + legacy order counts accurately', async () => {
    const admin = await createUser({ name: 'Admin', email: 'dashboard-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Customer', email: 'dashboard-customer@example.com' });

    const outOfStockActive = await createProduct({ name: 'Zero Plant', sku: 'SKU-ZERO', stockQuantity: 0, isActive: true });
    const lowStockA = await createProduct({ name: 'Low Plant A', sku: 'SKU-LOW-A', stockQuantity: 1, isActive: true });
    const lowStockB = await createProduct({ name: 'Low Plant B', sku: 'SKU-LOW-B', stockQuantity: 5, isActive: true });
    const healthyActive = await createProduct({ name: 'Healthy Plant', sku: 'SKU-HEALTHY', stockQuantity: 20, isActive: true });
    // Inactive products must be included in totalProducts ONLY, excluded from stock/low/out counts and attention list
    await createProduct({ name: 'Inactive Zero', sku: 'SKU-INACT-0', stockQuantity: 0, isActive: false });
    await createProduct({ name: 'Inactive Low', sku: 'SKU-INACT-3', stockQuantity: 3, isActive: false });

    // Create 6 stock purchases to verify exact aggregation and limit-5 recent list
    const purchaseInputs = [
      { product: healthyActive, supplierName: 'Supplier 1', quantity: 2, unitCostMinor: 10000, purchaseDate: new Date('2026-01-01T00:00:00Z') },
      { product: healthyActive, supplierName: 'Supplier 2', quantity: 3, unitCostMinor: 15000, purchaseDate: new Date('2026-01-02T00:00:00Z') },
      { product: lowStockA, supplierName: 'Supplier 3', quantity: 4, unitCostMinor: 20000, purchaseDate: new Date('2026-01-03T00:00:00Z') },
      { product: lowStockB, supplierName: 'Supplier 4', quantity: 5, unitCostMinor: 25000, purchaseDate: new Date('2026-01-04T00:00:00Z') },
      { product: outOfStockActive, supplierName: 'Supplier 5', quantity: 6, unitCostMinor: 30000, purchaseDate: new Date('2026-01-05T00:00:00Z') },
      { product: healthyActive, supplierName: 'Supplier 6', quantity: 7, unitCostMinor: 35000, purchaseDate: new Date('2026-01-06T00:00:00Z') },
    ];
    await StockPurchase.insertMany(
      purchaseInputs.map((item) => ({
        product: item.product._id,
        productName: item.product.name,
        sku: item.product.sku,
        supplierName: item.supplierName,
        quantity: item.quantity,
        currency: 'INR',
        unitCostMinor: item.unitCostMinor,
        totalCostMinor: item.unitCostMinor * item.quantity,
        purchaseDate: item.purchaseDate,
        notes: '',
        recordedBy: admin._id,
      }))
    );

    // New-schema orders across statuses
    await createOrder({ customer, status: 'pending' });
    await createOrder({ customer, status: 'processing' });
    await createOrder({ customer, status: 'shipped' });
    await createOrder({ customer, status: 'delivered' });

    // Legacy-schema orders (no `status` field)
    const now = new Date();
    const baseLegacy = {
      user: customer._id,
      items: [{
        product: healthyActive._id,
        productName: healthyActive.name,
        sku: healthyActive.sku,
        quantity: 1,
        unitPriceMinor: 1000,
        lineTotalMinor: 1000,
      }],
      currency: 'INR',
      subtotalMinor: 1000,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 1000,
      shippingAddress: {
        recipientName: 'Legacy Buyer',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        addressLine2: '',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
      requestHash: 'e'.repeat(64),
      createdAt: now,
      updatedAt: now,
    };
    await Order.collection.insertMany([
      {
        ...baseLegacy,
        orderNumber: 'RPP-DASH-LEGACY-PENDING',
        paymentStatus: 'pending',
        fulfillmentStatus: 'awaiting_payment',
        idempotencyKey: 'dash-legacy-1',
      },
      {
        ...baseLegacy,
        orderNumber: 'RPP-DASH-LEGACY-CONFIRMED',
        paymentStatus: 'paid',
        fulfillmentStatus: 'awaiting_payment',
        idempotencyKey: 'dash-legacy-2',
      },
      {
        ...baseLegacy,
        orderNumber: 'RPP-DASH-LEGACY-CANCELLED',
        paymentStatus: 'expired',
        fulfillmentStatus: 'cancelled',
        idempotencyKey: 'dash-legacy-3',
      },
    ]);

    const response = await api('/api/v1/admin/dashboard', { user: admin });

    assert.equal(response.status, 200);
    const { inventory, stockPurchases, orders } = response.body.data;

    // Inventory (active products only for stock units / low / out / attention)
    assert.equal(inventory.totalProducts, 6);
    assert.equal(inventory.activeProducts, 4);
    assert.equal(inventory.totalStockUnits, 26); // 0 + 1 + 5 + 20
    assert.equal(inventory.outOfStockCount, 1);
    assert.equal(inventory.lowStockCount, 2);
    assert.deepEqual(
      inventory.attentionProducts.map((p) => ({ sku: p.sku, stockQuantity: p.stockQuantity })),
      [
        { sku: 'SKU-ZERO', stockQuantity: 0 },
        { sku: 'SKU-LOW-A', stockQuantity: 1 },
        { sku: 'SKU-LOW-B', stockQuantity: 5 },
      ]
    );

    // Stock purchases (2+3+4+5+6+7 = 27 units; 20000+45000+80000+125000+180000+245000 = 695000 paise)
    assert.equal(stockPurchases.totalPurchases, 6);
    assert.equal(stockPurchases.totalUnitsPurchased, 27);
    assert.equal(stockPurchases.totalSpendMinor, 695000);
    assert.equal(stockPurchases.recentPurchases.length, 5);
    assert.equal(stockPurchases.recentPurchases[0].supplierName, 'Supplier 6');
    assert.equal(stockPurchases.recentPurchases[4].supplierName, 'Supplier 2');

    // Orders (new + legacy mapped identically and summing to totalOrders)
    assert.deepEqual(orders, {
      totalOrders: 7,
      pending: 2,
      confirmed: 1,
      processing: 1,
      shipped: 1,
      delivered: 1,
      cancelled: 1,
    });
    const statusSum =
      orders.pending +
      orders.confirmed +
      orders.processing +
      orders.shipped +
      orders.delivered +
      orders.cancelled;
    assert.equal(statusSum, orders.totalOrders);
    assert.equal(orders.pendingPaymentOrders, undefined);
    assert.equal(orders.paidOrders, undefined);
  });

  it('lists and scopes admin order details with safe customer projections', async () => {
    const admin = await createUser({ name: 'Admin', email: 'orders-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Order Customer', email: 'order-customer@example.com' });
    const order = await createOrder({
      customer,
      status: 'pending',
      orderNumber: 'RPP-ADMIN-ORDER-0001',
    });

    const list = await api('/api/v1/admin/orders?status=pending&search=order-customer', {
      user: admin,
    });
    const detail = await api(`/api/v1/admin/orders/${order._id}`, { user: admin });

    assert.equal(list.status, 200);
    assert.equal(list.body.data.orders.length, 1);
    assert.equal(list.body.data.orders[0].customer.email, customer.email);
    assert.equal(list.body.data.orders[0].status, 'pending');
    assert.equal(detail.status, 200);
    assert.equal(detail.body.data.order.shippingAddress.city, 'Pune');
    assert.equal(detail.body.data.order.user, undefined);
    assert.equal(detail.body.data.order.idempotencyKey, undefined);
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
    const order = await createOrder({
      customer: lastCustomer,
      status: 'processing',
      orderNumber: 'RPP-SEARCH-CUTOFF-0001',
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

  it('enforces pending -> confirmed -> processing -> shipped -> delivered transitions and records history', async () => {
    const admin = await createUser({ name: 'Status Admin', email: 'status-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Status Customer', email: 'status-customer@example.com' });
    const order = await createOrder({ customer, status: 'pending' });

    const invalidSkip = await api(`/api/v1/admin/orders/${order._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'shipped' },
    });
    assert.equal(invalidSkip.status, 409);

    for (const nextStatus of ['confirmed', 'processing', 'shipped', 'delivered']) {
      const response = await api(`/api/v1/admin/orders/${order._id}/status`, {
        method: 'PATCH',
        user: admin,
        body: { status: nextStatus },
      });
      assert.equal(response.status, 200);
      assert.equal(response.body.data.order.status, nextStatus);
    }

    const cancelAfterDelivered = await api(`/api/v1/admin/orders/${order._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'cancelled' },
    });
    assert.equal(cancelAfterDelivered.status, 409);

    const detail = await api(`/api/v1/admin/orders/${order._id}`, { user: admin });
    assert.equal(detail.body.data.order.statusHistory.length, 4);
    assert.equal(detail.body.data.order.statusHistory[0].actor.id, admin._id.toString());
    assert.equal(detail.body.data.order.statusHistory[0].fromStatus, 'pending');
    assert.equal(detail.body.data.order.statusHistory[0].toStatus, 'confirmed');
  });

  it('cancels an order before delivery and restores product stock in the same transaction', async () => {
    const admin = await createUser({ name: 'Cancel Admin', email: 'cancel-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Cancel Customer', email: 'cancel-customer@example.com' });
    const product = await createProduct({ stockQuantity: 3 });
    const order = await createOrder({ customer, product, quantity: 2, status: 'confirmed' });

    const cancelled = await api(`/api/v1/admin/orders/${order._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'cancelled' },
    });

    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.order.status, 'cancelled');
    assert.equal((await Product.findById(product._id)).stockQuantity, 5);

    const secondCancel = await api(`/api/v1/admin/orders/${order._id}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'cancelled' },
    });
    assert.equal(secondCancel.status, 409);
    assert.equal((await Product.findById(product._id)).stockQuantity, 5);
  });

  it('safely maps, filters, and updates legacy awaiting_payment and paid orders without deleting them', async () => {
    const admin = await createUser({ name: 'Legacy Admin', email: 'legacy-admin@example.com', role: 'admin' });
    const customer = await createUser({ name: 'Legacy Customer', email: 'legacy-customer@example.com' });
    const product = await createProduct({ stockQuantity: 4 });

    const legacyPendingId = new mongoose.Types.ObjectId();
    const legacyPaidId = new mongoose.Types.ObjectId();
    const now = new Date();
    const baseLegacyDoc = {
      user: customer._id,
      items: [
        {
          product: product._id,
          productName: product.name,
          sku: product.sku,
          quantity: 1,
          unitPriceMinor: 1000,
          lineTotalMinor: 1000,
        },
      ],
      currency: 'INR',
      subtotalMinor: 1000,
      shippingMinor: 0,
      taxMinor: 0,
      totalMinor: 1000,
      shippingAddress: {
        recipientName: 'Legacy Customer',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        addressLine2: '',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
      requestHash: 'd'.repeat(64),
      createdAt: now,
      updatedAt: now,
    };

    await Order.collection.insertMany([
      {
        ...baseLegacyDoc,
        _id: legacyPendingId,
        orderNumber: 'RPP-LEGACY-PENDING',
        paymentStatus: 'pending',
        fulfillmentStatus: 'awaiting_payment',
        idempotencyKey: 'legacy-pending-key-0001',
      },
      {
        ...baseLegacyDoc,
        _id: legacyPaidId,
        orderNumber: 'RPP-LEGACY-PAID',
        paymentStatus: 'paid',
        fulfillmentStatus: 'awaiting_payment',
        idempotencyKey: 'legacy-paid-key-0002',
      },
    ]);

    const pendingList = await api('/api/v1/admin/orders?status=pending', { user: admin });
    const confirmedList = await api('/api/v1/admin/orders?status=confirmed', { user: admin });

    assert.equal(pendingList.status, 200);
    assert.equal(pendingList.body.data.orders.length, 1);
    assert.equal(pendingList.body.data.orders[0].orderNumber, 'RPP-LEGACY-PENDING');
    assert.equal(pendingList.body.data.orders[0].status, 'pending');

    assert.equal(confirmedList.status, 200);
    assert.equal(confirmedList.body.data.orders.length, 1);
    assert.equal(confirmedList.body.data.orders[0].orderNumber, 'RPP-LEGACY-PAID');
    assert.equal(confirmedList.body.data.orders[0].status, 'confirmed');

    const advancedLegacy = await api(`/api/v1/admin/orders/${legacyPaidId}/status`, {
      method: 'PATCH',
      user: admin,
      body: { status: 'processing' },
    });
    assert.equal(advancedLegacy.status, 200);
    assert.equal(advancedLegacy.body.data.order.status, 'processing');
    assert.equal(await Order.countDocuments({}), 2);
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

  it('requires CSRF for admin mutation requests', async () => {
    const admin = await createUser({ name: 'Admin', email: 'csrf-admin@example.com', role: 'admin' });
    const id = new mongoose.Types.ObjectId().toString();

    const response = await api(`/api/v1/admin/orders/${id}/status`, {
      method: 'PATCH',
      user: admin,
      csrf: false,
      body: { status: 'confirmed' },
    });

    assert.equal(response.status, 403);
  });
});
