import assert from 'node:assert/strict';
import { test } from 'node:test';
import { NAV_LINKS, filterNavLinks } from '../src/utils/constants.js';

const pathsFor = (state) => filterNavLinks(NAV_LINKS, state).map((link) => link.to);

test('filterNavLinks hides Admin, Cart, Orders, and Account links from guests', () => {
  const paths = pathsFor({ isAuthenticated: false, user: null });

  assert.deepEqual(paths, ['/', '/products', '/login', '/register']);
  assert.equal(paths.includes('/admin'), false);
  assert.equal(paths.includes('/cart'), false);
  assert.equal(paths.includes('/orders'), false);
});

test('filterNavLinks shows customer links and hides Admin link from customers', () => {
  const paths = pathsFor({ isAuthenticated: true, user: { role: 'customer' } });

  assert.deepEqual(paths, ['/', '/products', '/cart', '/orders', '/account']);
  assert.equal(paths.includes('/admin'), false);
});

test('filterNavLinks shows Admin link and hides Cart and Orders links from admins', () => {
  const paths = pathsFor({ isAuthenticated: true, user: { role: 'admin' } });

  assert.deepEqual(paths, ['/', '/products', '/account', '/admin']);
  assert.equal(paths.includes('/cart'), false);
  assert.equal(paths.includes('/orders'), false);
});
