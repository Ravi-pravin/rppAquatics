import { useEffect } from 'react';

const PROTECTED_TAGS = new Set(['IMG', 'VIDEO', 'PICTURE', 'SOURCE', 'CANVAS']);
const PROTECTED_CONTAINER_SELECTOR =
  '.hero-media, .product-card-media, .product-detail-media, .category-card-media, .inspiration-media';

const isProtectedMediaTarget = (target) => {
  if (!(target instanceof Element)) return false;
  if (PROTECTED_TAGS.has(target.tagName)) return true;
  return Boolean(target.closest(PROTECTED_CONTAINER_SELECTOR));
};

export function useMediaProtection() {
  useEffect(() => {
    const preventMediaAction = (event) => {
      if (isProtectedMediaTarget(event.target)) {
        event.preventDefault();
      }
    };

    document.addEventListener('contextmenu', preventMediaAction);
    document.addEventListener('dragstart', preventMediaAction);

    return () => {
      document.removeEventListener('contextmenu', preventMediaAction);
      document.removeEventListener('dragstart', preventMediaAction);
    };
  }, []);
}
