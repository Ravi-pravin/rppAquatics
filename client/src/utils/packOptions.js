export const FISH_PACK_OPTIONS = Object.freeze([
  Object.freeze({
    id: 'single',
    label: 'Single',
    compactLabel: 'Single',
    detail: '1 fish',
    badgeLabel: 'Single (1)',
    units: 1,
  }),
  Object.freeze({
    id: 'pair',
    label: 'Pair',
    compactLabel: 'Pair (1M+1F)',
    detail: '1M + 1F',
    badgeLabel: 'Pair (1M + 1F)',
    units: 2,
  }),
  Object.freeze({
    id: 'trio',
    label: 'Trio',
    compactLabel: 'Trio (1M+2F)',
    detail: '1M + 2F',
    badgeLabel: 'Trio (1M + 2F)',
    units: 3,
  }),
]);

const PACK_BY_ID = Object.fromEntries(FISH_PACK_OPTIONS.map((opt) => [opt.id, opt]));

export const isFishCategory = (categoryName, categorySlug) => {
  const slug = String(categorySlug || '').trim().toLowerCase();
  if (slug === 'fish') return true;
  const name = String(categoryName || '').trim().toLowerCase();
  return name === 'fish';
};

export const getPackOptionMeta = (packOption = 'single') =>
  PACK_BY_ID[packOption] || PACK_BY_ID.single;

export const getPackUnits = (packOption = 'single') =>
  getPackOptionMeta(packOption).units;

export const formatPackBadge = (packOption, packLabel) => {
  if (packLabel) return packLabel;
  if (!packOption || packOption === 'single') return '';
  return getPackOptionMeta(packOption).badgeLabel;
};
