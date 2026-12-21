import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { isValidImageUrlOrPath } from '../src/utils/imageUrlValidation.js';
import { createProductSchema } from '../src/modules/products/product.validation.js';
import { createCategorySchema } from '../src/modules/categories/category.validation.js';

describe('Image URL and path validation', () => {
  it('accepts full http(s) URLs and safe relative paths including %20, capitals, and nested folders', () => {
    const validValues = [
      'https://ik.imagekit.io/demo/rppProducts/fish/betta.jpg',
      'http://localhost:8080/assets/betta.jpg',
      '/rppProducts/aquarium/logo.jpg',
      '/rppProducts/aquarium/hero.jpeg',
      '/rppProducts/fish/betta.jpg',
      '/rppProducts/fish/gold%20fish.webp',
      '/rppProducts/fish/guppy.webp',
      '/rppProducts/fish/molly.webp',
      '/rppProducts/plants/amazon%20sward.jpg',
      '/rppProducts/plants/lily.webp',
      '/rppProducts/plants/moss.avif',
      '/rppProducts/fish-food/tetra%20bites.jpg',
      '/rppProducts/fish-food/taiyo.jpg',
      '/rppProducts/accessories/filter.jpg',
      '/rppProducts/accessories/air%20motor.jpg',
      '/rppProducts/Shrimps/redshrimp.jpg',
      '/rppProducts/Shrimps/cardinal%20shrimp.webp',
      '/rppProducts/Shrimps/cardinia%20shrimp.jpg',
      '/rppProducts/Shrimps/Snail/zebra%20snail.jpg',
      '/rppProducts/Shrimps/Snail/apple%20snail.jpg',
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
      '/rppProducts/../secret.jpg',
      '/rppProducts\\fish\\betta.jpg',
      '//evil.example.com/rppProducts/fish/betta.jpg',
      'javascript:alert(1)',
      'JAVASCRIPT:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      'data:text/html,<script>alert(1)</script>',
      'ftp://example.com/betta.jpg',
      '/rppProducts/fish/gold fish.webp',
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
