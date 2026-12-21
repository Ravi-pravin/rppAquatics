import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  IMAGE_PLACEHOLDER_SRC,
  SITE_IMAGE_PATHS,
  resolveImageUrl,
  resolveSiteImageUrl,
} from '../src/utils/imageUrl.js';

test('resolveImageUrl passes full https and http URLs through unchanged', () => {
  const httpsUrl = 'https://ik.imagekit.io/demo/products/betta.jpg?tr=w-400';
  const httpUrl = 'http://localhost:8080/images/betta.jpg';

  assert.equal(resolveImageUrl(httpsUrl, ''), httpsUrl);
  assert.equal(resolveImageUrl(httpsUrl, 'https://ik.imagekit.io/other'), httpsUrl);
  assert.equal(resolveImageUrl(httpUrl, ''), httpUrl);
});

test('resolveImageUrl prefixes relative paths with configured base URL without duplicate slashes', () => {
  assert.equal(
    resolveImageUrl('/products/betta.jpg', 'https://ik.imagekit.io/demo'),
    'https://ik.imagekit.io/demo/products/betta.jpg'
  );
  assert.equal(
    resolveImageUrl('/products/betta.jpg', 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/products/betta.jpg'
  );
  assert.equal(
    resolveImageUrl('products/betta.jpg', 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/products/betta.jpg'
  );
});

test('resolveImageUrl returns safe placeholder when base URL is empty for a relative path', () => {
  assert.equal(resolveImageUrl('/products/betta.jpg', ''), IMAGE_PLACEHOLDER_SRC);
  assert.equal(resolveImageUrl('/products/betta.jpg', '   '), IMAGE_PLACEHOLDER_SRC);
});

test('resolveImageUrl returns safe placeholder for empty, null, traversal, and unsafe scheme inputs', () => {
  const badInputs = [
    '',
    '   ',
    null,
    undefined,
    123,
    '/',
    '../secret.jpg',
    '/products/../secret.jpg',
    '/products\\betta.jpg',
    '//evil.example.com/betta.jpg',
    'javascript:alert(1)',
    'data:image/svg+xml,<svg/>',
    'vbscript:msgbox(1)',
    'ftp://example.com/betta.jpg',
  ];

  for (const input of badInputs) {
    assert.equal(
      resolveImageUrl(input, 'https://ik.imagekit.io/demo'),
      IMAGE_PLACEHOLDER_SRC,
      `Expected placeholder for bad input: ${String(input)}`
    );
  }
});

test('resolveSiteImageUrl returns null without base URL and resolves ImageKit site paths when set', () => {
  assert.equal(SITE_IMAGE_PATHS.logo, '/rppProducts/aquarium/logo.jpg');
  assert.equal(SITE_IMAGE_PATHS.hero, '/rppProducts/aquarium/hero.jpeg');
  assert.equal(SITE_IMAGE_PATHS.inspiration, '/rppProducts/plants/lily.webp');

  assert.equal(resolveSiteImageUrl(SITE_IMAGE_PATHS.hero, ''), null);
  assert.equal(
    resolveSiteImageUrl(SITE_IMAGE_PATHS.hero, 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/rppProducts/aquarium/hero.jpeg'
  );
  assert.equal(
    resolveSiteImageUrl(SITE_IMAGE_PATHS.logo, 'https://ik.imagekit.io/demo'),
    'https://ik.imagekit.io/demo/rppProducts/aquarium/logo.jpg'
  );
  assert.equal(
    resolveSiteImageUrl(SITE_IMAGE_PATHS.inspiration, 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/rppProducts/plants/lily.webp'
  );
  assert.equal(resolveSiteImageUrl('../evil.jpg', 'https://ik.imagekit.io/demo'), null);
});
