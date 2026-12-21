import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidImageUrlOrPath } from '../src/utils/imageUrlValidation.js';
import { createProductSchema } from '../src/modules/products/product.validation.js';
import { createCategorySchema } from '../src/modules/categories/category.validation.js';

describe('Image URL and path validation', () => {
  it('accepts full http(s) URLs and safe relative paths starting with /', () => {
    const validValues = [
      'https://ik.imagekit.io/demo/products/betta.jpg',
      'https://images.unsplash.com/photo-1520301255226-bf5f144451c1?auto=format&fit=crop&w=1200&q=80',
      'http://localhost:8080/assets/betta.jpg',
      '/products/betta.jpg',
      '/categories/aquatic-plants/java-fern.webp',
    ];

    for (const value of validValues) {
      assert.equal(isValidImageUrlOrPath(value), true, `Expected valid: ${value}`);
      assert.equal(
        createCategorySchema.safeParse({ name: 'Plants', image: { url: value, altText: 'Plant' } }).success,
        true,
        `Category schema should accept: ${value}`
      );
      assert.equal(
        createProductSchema.safeParse({
          name: 'Java Fern',
          description: 'Hardy aquarium plant for low light tanks.',
          sku: 'PLANT-01',
          price: 199,
          stockQuantity: 5,
          images: [{ url: value, altText: 'Java Fern' }],
        }).success,
        true,
        `Product schema should accept: ${value}`
      );
    }
  });

  it('rejects traversal, backslashes, protocol-relative URLs, unsafe schemes, and bare strings', () => {
    const invalidValues = [
      '',
      '   ',
      '/',
      'not-a-url',
      'products/betta.jpg',
      '../betta.jpg',
      '/products/../secret.jpg',
      '/products\\betta.jpg',
      '//evil.example.com/betta.jpg',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/betta.jpg',
      '/products/with spaces.jpg',
    ];

    for (const value of invalidValues) {
      assert.equal(isValidImageUrlOrPath(value), false, `Expected invalid: ${value}`);
      assert.equal(
        createCategorySchema.safeParse({ name: 'Plants', image: { url: value, altText: 'Plant' } }).success,
        false,
        `Category schema should reject: ${value}`
      );
      assert.equal(
        createProductSchema.safeParse({
          name: 'Java Fern',
          description: 'Hardy aquarium plant for low light tanks.',
          sku: 'PLANT-01',
          price: 199,
          stockQuantity: 5,
          images: [{ url: value, altText: 'Java Fern' }],
        }).success,
        false,
        `Product schema should reject: ${value}`
      );
    }
  });
});
