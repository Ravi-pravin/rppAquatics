export const PACK_OPTIONS = Object.freeze(['single', 'pair', 'trio']);

export const PACK_OPTION_DETAILS = Object.freeze({
  single: Object.freeze({
    id: 'single',
    label: 'Single',
    shortLabel: 'Single (1)',
    units: 1,
  }),
  pair: Object.freeze({
    id: 'pair',
    label: 'Pair (1M + 1F)',
    shortLabel: 'Pair (1M + 1F)',
    units: 2,
  }),
  trio: Object.freeze({
    id: 'trio',
    label: 'Trio (1M + 2F)',
    shortLabel: 'Trio (1M + 2F)',
    units: 3,
  }),
});

export const normalizePackOption = (value) =>
  PACK_OPTIONS.includes(value) ? value : 'single';

export const getPackUnits = (packOption) =>
  PACK_OPTION_DETAILS[normalizePackOption(packOption)].units;

export const getPackLabel = (packOption) => {
  const normalized = normalizePackOption(packOption);
  return normalized === 'single' ? '' : PACK_OPTION_DETAILS[normalized].label;
};

export const isFishProduct = (product) => {
  const slug = product?.category?.slug;
  return typeof slug === 'string' && slug.toLowerCase() === 'fish';
};
