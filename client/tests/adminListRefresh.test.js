import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  ADMIN_CATEGORY_PAGE_SIZE,
  buildAdminCategoryQuery,
  getRetainedCategoryOption,
} from '../src/admin/adminCategoryOptions.js';
import { runMutationWithLatestFilters } from '../src/admin/adminUtils.js';

function deferred() {
  let resolve;
  const promise = new Promise((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

test('refreshes with current list filters after a deferred mutation resolves', async () => {
  const mutation = deferred();
  let currentFilters = { page: 1, limit: 20, search: 'plant', status: 'all' };
  const refreshedFilters = [];
  const pending = runMutationWithLatestFilters(
    () => mutation.promise,
    () => currentFilters,
    async (filters) => refreshedFilters.push(filters)
  );

  await Promise.resolve();
  assert.equal(refreshedFilters.length, 0);

  currentFilters = { page: 3, limit: 20, search: 'fern', status: 'inactive' };
  mutation.resolve('saved');
  await pending;

  assert.deepEqual(refreshedFilters, [
    { page: 3, limit: 20, search: 'fern', status: 'inactive' },
  ]);
});

test('uses bounded active-category pages and retains selections outside the current page', () => {
  const selectedCategory = { id: 'category-51', name: 'Later category' };
  const categoriesOnPage = [{ id: 'category-1', name: 'First category' }];

  assert.deepEqual(buildAdminCategoryQuery(6, 'later'), {
    page: 6,
    limit: ADMIN_CATEGORY_PAGE_SIZE,
    search: 'later',
    status: 'active',
    sort: 'name',
  });
  assert.equal(ADMIN_CATEGORY_PAGE_SIZE, 10);
  assert.deepEqual(getRetainedCategoryOption(selectedCategory, categoriesOnPage), selectedCategory);
  assert.equal(
    getRetainedCategoryOption(selectedCategory, [selectedCategory]),
    null
  );
});
