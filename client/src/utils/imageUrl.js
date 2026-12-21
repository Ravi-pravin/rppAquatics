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
 * Expected relative ImageKit paths for brand and editorial visuals.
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
 * - Relative paths (e.g. "/products/betta.jpg") are prefixed with VITE_IMAGE_BASE_URL.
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
