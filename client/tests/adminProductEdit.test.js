import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  buildProductPayload,
  refreshEditedProductAfterStockConflict,
} from '../src/admin/productEditUtils.js';

const originalProduct = {
  id: 'product-1',
  name: 'Java Fern',
  description: 'Original description',
  sku: 'PLANT-1',
  price: 10,
  discountPrice: null,
  stockQuantity: 8,
  category: null,
  images: [],
  isActive: true,
  isFeatured: false,
};

const productForm = (overrides = {}) => ({
  name: originalProduct.name,
  description: originalProduct.description,
  sku: originalProduct.sku,
  price: '10',
  discountPrice: '',
  stockQuantity: '8',
  categoryId: '',
  images: [],
  isActive: true,
  isFeatured: false,
  ...overrides,
});

test('name-only and description-only edits omit stock concurrency fields', () => {
  const nameOnly = buildProductPayload(
    productForm({ name: 'New product name' }),
    originalProduct
  );
  const descriptionOnly = buildProductPayload(
    productForm({ description: 'Updated product description' }),
    originalProduct
  );

  for (const payload of [nameOnly, descriptionOnly]) {
    assert.equal(Object.hasOwn(payload, 'stockQuantity'), false);
    assert.equal(Object.hasOwn(payload, 'expectedStockQuantity'), false);
  }
});

test('intentional stock edits include the requested and expected values', () => {
  const payload = buildProductPayload(
    productForm({ stockQuantity: '12' }),
    originalProduct
  );

  assert.equal(payload.stockQuantity, 12);
  assert.equal(payload.expectedStockQuantity, 8);
});

test('stock conflict refresh updates the list and stock baseline without losing unsaved fields', async () => {
  let resolveList;
  const listRequest = new Promise((resolve) => {
    resolveList = resolve;
  });
  let results = { products: [originalProduct], pagination: { page: 1 } };
  let editingProduct = originalProduct;
  let form = productForm({ name: 'Unsaved name', description: 'Unsaved description' });

  const refresh = refreshEditedProductAfterStockConflict({
    productId: originalProduct.id,
    reloadCurrentList: () => listRequest,
    setResults: (update) => {
      results = update(results);
    },
    setEditingProduct: (product) => {
      editingProduct = product;
    },
    setForm: (update) => {
      form = update(form);
    },
  });

  resolveList({
    products: [{ ...originalProduct, stockQuantity: 5 }],
    pagination: { page: 1 },
  });
  const refreshedProduct = await refresh;

  assert.equal(refreshedProduct.stockQuantity, 5);
  assert.equal(results.products[0].stockQuantity, 5);
  assert.equal(editingProduct.stockQuantity, 5);
  assert.equal(form.stockQuantity, '5');
  assert.equal(form.name, 'Unsaved name');
  assert.equal(form.description, 'Unsaved description');
});

test('stock conflict refresh finds the product when it is outside the current list page', async () => {
  let form = productForm();
  let editingProduct;
  let fallbackCalls = 0;
  const latestProduct = { ...originalProduct, stockQuantity: 3 };

  const refreshed = await refreshEditedProductAfterStockConflict({
    productId: originalProduct.id,
    reloadCurrentList: async () => ({ products: [], pagination: { page: 2 } }),
    loadProductFallback: async () => {
      fallbackCalls += 1;
      return latestProduct;
    },
    setResults: () => {},
    setEditingProduct: (product) => {
      editingProduct = product;
    },
    setForm: (update) => {
      form = update(form);
    },
  });

  assert.equal(fallbackCalls, 1);
  assert.equal(refreshed.stockQuantity, 3);
  assert.equal(editingProduct.stockQuantity, 3);
  assert.equal(form.stockQuantity, '3');
});

test('ignores a fallback response after a newer product-list generation completes', async () => {
  let generation = 1;
  let resolveFallback;
  let fallbackStarted;
  const fallbackStartedPromise = new Promise((resolve) => {
    fallbackStarted = resolve;
  });
  const fallbackRequest = new Promise((resolve) => {
    resolveFallback = resolve;
  });
  const currentProduct = { ...originalProduct, stockQuantity: 7 };
  let results = { products: [originalProduct], pagination: { page: 1 } };
  let editingProduct = originalProduct;
  let form = productForm({ name: 'Unsaved name' });

  const staleRefresh = refreshEditedProductAfterStockConflict({
    productId: originalProduct.id,
    reloadCurrentList: async () => ({ products: [], pagination: { page: 2 } }),
    loadProductFallback: () => {
      fallbackStarted();
      return fallbackRequest;
    },
    getRequestGeneration: () => generation,
    setResults: (update) => {
      results = update(results);
    },
    setEditingProduct: (product) => {
      editingProduct = product;
    },
    setForm: (update) => {
      form = update(form);
    },
  });

  await fallbackStartedPromise;

  const newerGeneration = ++generation;
  const newerListResponse = {
    products: [currentProduct],
    pagination: { page: 1 },
  };
  if (generation === newerGeneration) {
    results = newerListResponse;
    editingProduct = currentProduct;
    form = { ...form, stockQuantity: String(currentProduct.stockQuantity) };
  }

  resolveFallback({ ...originalProduct, stockQuantity: 3 });
  assert.equal(await staleRefresh, null);
  assert.equal(results.products[0].stockQuantity, 7);
  assert.equal(editingProduct.stockQuantity, 7);
  assert.equal(form.stockQuantity, '7');
  assert.equal(form.name, 'Unsaved name');
});
