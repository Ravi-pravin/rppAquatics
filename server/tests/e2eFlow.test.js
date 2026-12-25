import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';

process.env.APP_ENV = 'local';
process.env.NODE_ENV = 'test';
process.env.PORT = '5109';
process.env.CLIENT_URL = 'http://localhost:5173';
process.env.RATE_LIMIT_WINDOW_MS = '900000';
process.env.RATE_LIMIT_MAX = '10000';
process.env.AUTH_RATE_LIMIT_WINDOW_MS = '900000';
process.env.AUTH_RATE_LIMIT_MAX = '10000';
process.env.MONGODB_URI = 'mongodb://127.0.0.1:27017/rpp_aquatics_e2e_test';
process.env.JWT_SECRET = 'e2e-test-only-jwt-secret-value-1234567890';
process.env.JWT_EXPIRES_IN = '1h';
process.env.COOKIE_SAME_SITE = 'lax';
process.env.COOKIE_SECURE = 'false';

const ORIGIN = 'http://localhost:5173';

class CookieJarClient {
  constructor(baseUrl) {
    this.baseUrl = baseUrl;
    this.cookies = new Map();
    this.csrfToken = null;
  }

  captureSetCookies(response) {
    const setCookies = response.headers.getSetCookie?.() || [];
    for (const raw of setCookies) {
      const pair = raw.split(';')[0];
      const eq = pair.indexOf('=');
      if (eq === -1) continue;
      const name = pair.slice(0, eq).trim();
      const value = pair.slice(eq + 1).trim();
      if (!value) this.cookies.delete(name);
      else this.cookies.set(name, value);
    }
  }

  cookieHeader() {
    return [...this.cookies.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async refreshCsrf() {
    const res = await this.request('/api/v1/auth/csrf');
    this.csrfToken = res.body?.data?.csrfToken || null;
    return this.csrfToken;
  }

  async request(path, { method = 'GET', body } = {}) {
    const headers = {
      origin: ORIGIN,
      'x-requested-with': 'XMLHttpRequest',
    };
    const cookie = this.cookieHeader();
    if (cookie) headers.cookie = cookie;
    if (method !== 'GET' && this.csrfToken) {
      headers['x-csrf-token'] = this.csrfToken;
    }
    if (body !== undefined) {
      headers['content-type'] = 'application/json';
    }

    const response = await fetch(`${this.baseUrl}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    this.captureSetCookies(response);

    let parsed = null;
    try {
      parsed = await response.json();
    } catch {
      parsed = null;
    }
    return { status: response.status, body: parsed };
  }
}

let app;
let User;
let Category;
let Product;
let Order;
let StockPurchase;
let memoryReplicaSet;
let server;
let baseUrl;

before(async () => {
  memoryReplicaSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(memoryReplicaSet.getUri('rpp_aquatics_e2e_test'));

  ({ default: app } = await import('../src/app.js'));
  ({ default: User } = await import('../src/modules/users/user.model.js'));
  ({ default: Category } = await import('../src/modules/categories/category.model.js'));
  ({ default: Product } = await import('../src/modules/products/product.model.js'));
  ({ default: Order } = await import('../src/modules/orders/order.model.js'));
  ({ default: StockPurchase } = await import('../src/modules/stockPurchases/stockPurchase.model.js'));

  await Promise.all([
    User.syncIndexes(),
    Category.syncIndexes(),
    Product.syncIndexes(),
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

after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await mongoose.disconnect();
  if (memoryReplicaSet) await memoryReplicaSet.stop();
});

describe('Full end-to-end storefront + admin lifecycle', () => {
  it('runs guest -> register -> cart -> order -> admin fulfillment -> cancel restore -> stock purchase -> dashboard', async () => {
    // Seed 1 admin + 1 category + 1 product (stock = 10)
    await User.create({
      name: 'Store Admin',
      email: 'e2e-admin@example.com',
      password: 'AdminPassword123!',
      role: 'admin',
    });
    const category = await Category.create({
      name: 'Aquatic Plants',
      slug: 'aquatic-plants',
      description: 'Live freshwater plants',
      isActive: true,
    });
    const product = await Product.create({
      name: 'Java Fern',
      slug: 'java-fern',
      description: 'Hardy aquarium plant for low-light freshwater tanks.',
      sku: 'RPP-JAVA-01',
      price: 250,
      discountPrice: 200,
      category: category._id,
      images: [{ url: '/products/java-fern.jpg', altText: 'Java Fern' }],
      stockQuantity: 10,
      isActive: true,
    });

    const guestClient = new CookieJarClient(baseUrl);
    const customerClient = new CookieJarClient(baseUrl);
    const adminClient = new CookieJarClient(baseUrl);

    // 1. Guest browses catalog and gets 401 on protected routes
    const publicList = await guestClient.request('/api/v1/products?category=aquatic-plants');
    assert.equal(publicList.status, 200);
    assert.equal(publicList.body.data.products.length, 1);
    assert.equal(publicList.body.data.products[0].slug, 'java-fern');

    const publicDetail = await guestClient.request('/api/v1/products/java-fern');
    assert.equal(publicDetail.status, 200);
    assert.equal(publicDetail.body.data.product.stockQuantity, 10);

    assert.equal((await guestClient.request('/api/v1/admin/dashboard')).status, 401);
    assert.equal((await guestClient.request('/api/v1/cart')).status, 401);
    assert.equal((await guestClient.request('/api/v1/orders')).status, 401);

    // 2. Customer registers, logs in, and is blocked (403) from admin routes
    await customerClient.refreshCsrf();
    const reg = await customerClient.request('/api/v1/auth/register', {
      method: 'POST',
      body: {
        name: 'Asha Customer',
        email: 'asha@example.com',
        password: 'CustomerPassword123!',
      },
    });
    assert.equal(reg.status, 201);
    assert.equal(reg.body.data.user.role, 'customer');

    const custLogin = await customerClient.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'asha@example.com', password: 'CustomerPassword123!' },
    });
    assert.equal(custLogin.status, 200);
    await customerClient.refreshCsrf();

    assert.equal((await customerClient.request('/api/v1/admin/dashboard')).status, 403);
    assert.equal((await customerClient.request('/api/v1/admin/orders')).status, 403);
    assert.equal((await customerClient.request('/api/v1/admin/stock-purchases')).status, 403);

    // 3. Customer adds to cart and places order #1 (qty 3 -> stock 10 -> 7, cart cleared)
    const addCart1 = await customerClient.request('/api/v1/cart/items', {
      method: 'POST',
      body: { productId: product._id.toString(), quantity: 3 },
    });
    assert.equal(addCart1.status, 200);
    assert.equal(addCart1.body.data.cart.itemCount, 3);

    const shippingAddress = {
      recipientName: 'Asha Customer',
      phone: '+91 98765 43210',
      addressLine1: '12 Lake View Road',
      addressLine2: '',
      city: 'Bengaluru',
      state: 'Karnataka',
      postalCode: '560001',
      countryCode: 'IN',
    };
    const order1Res = await customerClient.request('/api/v1/orders', {
      method: 'POST',
      body: { idempotencyKey: 'e2e-order-one-idempotency-0001', shippingAddress },
    });
    assert.equal(order1Res.status, 201);
    assert.equal(order1Res.body.data.order.status, 'pending');
    assert.equal(order1Res.body.data.order.totalMinor, 60000);
    const order1Id = order1Res.body.data.order.id;

    const cartAfterOrder1 = await customerClient.request('/api/v1/cart');
    assert.equal(cartAfterOrder1.status, 200);
    assert.equal(cartAfterOrder1.body.data.cart.items.length, 0);
    assert.equal((await Product.findById(product._id)).stockQuantity, 7);

    // 4. Admin logs in, gets 403 on cart/orders, sees order #1, advances through full lifecycle
    await adminClient.refreshCsrf();
    const adminLogin = await adminClient.request('/api/v1/auth/login', {
      method: 'POST',
      body: { email: 'e2e-admin@example.com', password: 'AdminPassword123!' },
    });
    assert.equal(adminLogin.status, 200);
    assert.equal(adminLogin.body.data.user.role, 'admin');
    await adminClient.refreshCsrf();

    assert.equal((await adminClient.request('/api/v1/cart')).status, 403);
    assert.equal((await adminClient.request('/api/v1/orders')).status, 403);

    const adminOrders = await adminClient.request('/api/v1/admin/orders');
    assert.equal(adminOrders.status, 200);
    assert.equal(adminOrders.body.data.orders.length, 1);
    assert.equal(adminOrders.body.data.orders[0].id, order1Id);

    for (const nextStatus of ['confirmed', 'processing', 'shipped', 'delivered']) {
      const stepRes = await adminClient.request(`/api/v1/admin/orders/${order1Id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      assert.equal(stepRes.status, 200);
      assert.equal(stepRes.body.data.order.status, nextStatus);
    }

    // 5. Customer places order #2 (qty 4 -> stock 7 -> 3); admin cancels it -> stock restored to 7
    const addCart2 = await customerClient.request('/api/v1/cart/items', {
      method: 'POST',
      body: { productId: product._id.toString(), quantity: 4 },
    });
    assert.equal(addCart2.status, 200);

    const order2Res = await customerClient.request('/api/v1/orders', {
      method: 'POST',
      body: { idempotencyKey: 'e2e-order-two-idempotency-0002', shippingAddress },
    });
    assert.equal(order2Res.status, 201);
    const order2Id = order2Res.body.data.order.id;
    assert.equal((await Product.findById(product._id)).stockQuantity, 3);

    const cancelOrder2 = await adminClient.request(`/api/v1/admin/orders/${order2Id}/status`, {
      method: 'PATCH',
      body: { status: 'cancelled' },
    });
    assert.equal(cancelOrder2.status, 200);
    assert.equal(cancelOrder2.body.data.order.status, 'cancelled');
    assert.equal((await Product.findById(product._id)).stockQuantity, 7);

    // 6. Admin records a stock purchase (+5 units @ ₹120.50 -> stock 7 -> 12)
    const purchaseRes = await adminClient.request('/api/v1/admin/stock-purchases', {
      method: 'POST',
      body: {
        productId: product._id.toString(),
        supplierName: 'Green Leaf Nursery',
        quantity: 5,
        unitCost: 120.5,
        purchaseDate: '2026-01-20',
        notes: 'Fresh stock delivery',
      },
    });
    assert.equal(purchaseRes.status, 201);
    assert.equal(purchaseRes.body.data.product.stockQuantity, 12);
    assert.equal((await Product.findById(product._id)).stockQuantity, 12);

    // 7. Admin dashboard numbers match exact state
    const dashboardRes = await adminClient.request('/api/v1/admin/dashboard');
    assert.equal(dashboardRes.status, 200);
    const { inventory, stockPurchases, orders } = dashboardRes.body.data;

    assert.equal(inventory.totalProducts, 1);
    assert.equal(inventory.activeProducts, 1);
    assert.equal(inventory.totalStockUnits, 12);
    assert.equal(inventory.outOfStockCount, 0);
    assert.equal(inventory.lowStockCount, 0);

    assert.equal(stockPurchases.totalPurchases, 1);
    assert.equal(stockPurchases.totalUnitsPurchased, 5);
    assert.equal(stockPurchases.totalSpendMinor, 60250);
    assert.equal(stockPurchases.recentPurchases.length, 1);

    assert.deepEqual(orders, {
      totalOrders: 2,
      pending: 0,
      confirmed: 0,
      processing: 0,
      shipped: 0,
      delivered: 1,
      cancelled: 1,
    });
  });
});
