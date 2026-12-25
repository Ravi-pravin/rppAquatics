const SAFE_RELATIVE_PATH_PATTERN = /^\/[^\s\\]+$/;
const HAS_SCHEME_PATTERN = /^[A-Za-z][A-Za-z0-9+.-]*:/;

const hasControlChars = (value) => {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code <= 0x1f || code === 0x7f) return true;
  }
  return false;
};

export const IMAGE_URL_ERROR_MESSAGE =
  'Image URL must be a valid http(s) URL or a relative path starting with / (no "..", backslashes, or unsafe schemes)';

export const isValidImageUrlOrPath = (value) => {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 2048) return false;
  if (hasControlChars(trimmed)) return false;
  if (trimmed.includes('\\') || trimmed.includes('..')) return false;
  if (trimmed.startsWith('//')) return false;

  if (HAS_SCHEME_PATTERN.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      return parsed.protocol === 'http:' || parsed.protocol === 'https:';
    } catch {
      return false;
    }
  }

  return SAFE_RELATIVE_PATH_PATTERN.test(trimmed) && trimmed.length > 1;
};
