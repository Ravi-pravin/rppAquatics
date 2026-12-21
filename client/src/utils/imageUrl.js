const HAS_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

const hasControlChars = (value) => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
};

export const IMAGE_PLACEHOLDER_SRC =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='300' viewBox='0 0 400 300'%3E%3Crect width='400' height='300' fill='%23eef4ee'/%3E%3Ctext x='50%25' y='50%25' dominant-baseline='middle' text-anchor='middle' fill='%231f5a43' font-family='Georgia, serif' font-size='22' font-weight='400'%3ERPP Aquatics%3C/text%3E%3C/svg%3E";

/**
 * Inline SVG fallback for browser tab icon (favicon) and apple-touch-icon
 * when VITE_IMAGE_BASE_URL is not configured.
 */
export const FAVICON_FALLBACK_SRC =
  "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Ccircle cx='32' cy='32' r='32' fill='%231f5a43'/%3E%3Ctext x='50%25' y='54%25' dominant-baseline='middle' text-anchor='middle' fill='%23ffffff' font-family='Georgia, serif' font-size='36'%3ER%3C/text%3E%3C/svg%3E";

/**
 * Expected relative ImageKit paths for brand, favicon, and editorial visuals.
 * Upload these three assets to their ImageKit folders and set VITE_IMAGE_BASE_URL.
 */
export const SITE_IMAGE_PATHS = Object.freeze({
  logo: '/rppProducts/aquarium/logo.jpg',
  hero: '/rppProducts/aquarium/hero.jpeg',
  inspiration: '/rppProducts/plants/lily.webp',
});

const getDefaultImageBaseUrl = () => {
  const configured = import.meta.env?.VITE_IMAGE_BASE_URL;
  return typeof configured === 'string' ? configured.trim() : '';
};

const normalizeBaseUrl = (baseUrl) => {
  if (typeof baseUrl !== 'string') return '';
  const trimmed = baseUrl.trim().replace(/\/+$/, '');
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return '';
    return trimmed;
  } catch {
    return '';
  }
};

const resolveSafeUrlOrNull = (value, baseUrl) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || hasControlChars(trimmed)) return null;
  if (trimmed.includes('..') || trimmed.includes('\\') || trimmed.startsWith('//')) {
    return null;
  }

  if (HAS_SCHEME_PATTERN.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
        return trimmed;
      }
      return null;
    } catch {
      return null;
    }
  }

  const normalizedBase = normalizeBaseUrl(baseUrl);
  if (!normalizedBase) {
    return null;
  }

  const normalizedPath = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
  if (normalizedPath.length <= 1 || /\s/.test(normalizedPath)) {
    return null;
  }

  return `${normalizedBase}${normalizedPath}`;
};

/**
 * Centralized image URL resolver for ImageKit migration readiness.
 * - Full http(s) URLs pass through unchanged.
 * - Relative paths (e.g. "/rppProducts/fish/betta.jpg") are prefixed with VITE_IMAGE_BASE_URL.
 * - Unsafe/invalid inputs or relative paths with no configured base URL fall back to a safe placeholder.
 */
export const resolveImageUrl = (value, baseUrl = getDefaultImageBaseUrl()) =>
  resolveSafeUrlOrNull(value, baseUrl) ?? IMAGE_PLACEHOLDER_SRC;

/**
 * Resolves optional site/brand image paths (hero, logo, inspiration).
 * Returns null instead of the SVG placeholder when VITE_IMAGE_BASE_URL is unset
 * so UI surfaces can render their styled CSS gradient or monogram fallback cleanly.
 */
export const resolveSiteImageUrl = (value, baseUrl = getDefaultImageBaseUrl()) =>
  resolveSafeUrlOrNull(value, baseUrl);

/**
 * Resolves browser favicon and apple-touch-icon metadata from SITE_IMAGE_PATHS.logo.
 * Falls back to the inline green-circle R SVG when VITE_IMAGE_BASE_URL is unset.
 */
export const resolveFavicon = (baseUrl = getDefaultImageBaseUrl()) => {
  const logoUrl = resolveSiteImageUrl(SITE_IMAGE_PATHS.logo, baseUrl);
  if (logoUrl) {
    return { href: logoUrl, type: 'image/jpeg', isFallback: false };
  }
  return { href: FAVICON_FALLBACK_SRC, type: 'image/svg+xml', isFallback: true };
};

/**
 * Ensures document <link rel="icon"> and <link rel="apple-touch-icon"> match resolveFavicon().
 */
export const applySiteIcons = (doc = globalThis.document, baseUrl = getDefaultImageBaseUrl()) => {
  if (!doc?.head) return;
  const { href, type } = resolveFavicon(baseUrl);

  let iconLink = doc.head.querySelector('link[rel="icon"]');
  if (!iconLink) {
    iconLink = doc.createElement('link');
    iconLink.setAttribute('rel', 'icon');
    doc.head.appendChild(iconLink);
  }
  iconLink.setAttribute('type', type);
  iconLink.setAttribute('href', href);

  let touchLink = doc.head.querySelector('link[rel="apple-touch-icon"]');
  if (!touchLink) {
    touchLink = doc.createElement('link');
    touchLink.setAttribute('rel', 'apple-touch-icon');
    doc.head.appendChild(touchLink);
  }
  touchLink.setAttribute('href', href);
};
