import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getAdminAccessState } from '../src/admin/adminAccess.js';

test('admin route access waits for auth and denies guests and customers', () => {
  assert.equal(
    getAdminAccessState({ isLoading: true, isAuthenticated: false, user: null }),
    'loading'
  );
  assert.equal(
    getAdminAccessState({ isLoading: false, isAuthenticated: false, user: null }),
    'login'
  );
  assert.equal(
    getAdminAccessState({
      isLoading: false,
      isAuthenticated: true,
      user: { role: 'customer' },
    }),
    'denied'
  );
  assert.equal(
    getAdminAccessState({
      isLoading: false,
      isAuthenticated: true,
      user: { role: 'admin' },
    }),
    'allowed'
  );
});
