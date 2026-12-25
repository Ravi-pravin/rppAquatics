import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  FAVICON_FALLBACK_SRC,
  IMAGE_PLACEHOLDER_SRC,
  SITE_IMAGE_PATHS,
  resolveFavicon,
  resolveImageUrl,
  resolveSiteImageUrl,
} from '../src/utils/imageUrl.js';

test('resolveImageUrl passes full https and http URLs through unchanged', () => {
  const httpsUrl = 'https://ik.imagekit.io/demo/rppProducts/fish/betta.jpg?tr=w-400';
  const httpUrl = 'http://localhost:8080/images/betta.jpg';

  assert.equal(resolveImageUrl(httpsUrl, ''), httpsUrl);
  assert.equal(resolveImageUrl(httpsUrl, 'https://ik.imagekit.io/other'), httpsUrl);
  assert.equal(resolveImageUrl(httpUrl, ''), httpUrl);
});

test('resolveImageUrl prefixes relative paths including %20, capitals, and nested folders without duplicate slashes', () => {
  assert.equal(
    resolveImageUrl('/rppProducts/fish/gold%20fish.webp', 'https://ik.imagekit.io/demo'),
    'https://ik.imagekit.io/demo/rppProducts/fish/gold%20fish.webp'
  );
  assert.equal(
    resolveImageUrl('/rppProducts/Shrimps/Snail/zebra%20snail.jpg', 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/rppProducts/Shrimps/Snail/zebra%20snail.jpg'
  );
  assert.equal(
    resolveImageUrl('rppProducts/plants/moss.avif', 'https://ik.imagekit.io/demo/'),
    'https://ik.imagekit.io/demo/rppProducts/plants/moss.avif'
  );
});

test('resolveImageUrl returns safe placeholder when base URL is empty for a relative path', () => {
  assert.equal(resolveImageUrl('/rppProducts/fish/betta.jpg', ''), IMAGE_PLACEHOLDER_SRC);
  assert.equal(resolveImageUrl('/rppProducts/fish/betta.jpg', '   '), IMAGE_PLACEHOLDER_SRC);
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
    '/rppProducts/../secret.jpg',
    '/rppProducts\\fish\\betta.jpg',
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

test('resolveFavicon uses SITE_IMAGE_PATHS.logo when base URL is set and inline SVG green R fallback otherwise', () => {
  assert.deepEqual(resolveFavicon('https://ik.imagekit.io/demo/'), {
    href: 'https://ik.imagekit.io/demo/rppProducts/aquarium/logo.jpg',
    type: 'image/jpeg',
    isFallback: false,
  });

  const fallback = resolveFavicon('');
  assert.deepEqual(fallback, {
    href: FAVICON_FALLBACK_SRC,
    type: 'image/svg+xml',
    isFallback: true,
  });
  assert.ok(fallback.href.startsWith('data:image/svg+xml,'));
  assert.ok(fallback.href.includes('%3Ccircle'));
  assert.ok(fallback.href.includes('%3ER%3C'));
});
