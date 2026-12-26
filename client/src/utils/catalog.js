export const formatPrice = (value) => {
  const amount = Number(value);
  if (!Number.isFinite(amount)) return '';
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
};

export const getProductPrice = (product) => {
  const hasDiscount =
    product?.discountPrice !== null &&
    product?.discountPrice !== undefined &&
    Number(product.discountPrice) < Number(product.price);

  return {
    current: hasDiscount ? product.discountPrice : product?.price,
    original: hasDiscount ? product.price : null,
    hasDiscount,
  };
};

export const getStockLabel = (product) => {
  if (!product) return { label: 'Unknown', inStock: false };
  const inStock = typeof product.inStock === 'boolean' ? product.inStock : Number(product.stockQuantity) > 0;
  return {
    inStock,
    label: inStock ? `In stock (${product.stockQuantity ?? 0})` : 'Out of stock',
  };
};

export const PRODUCT_SORT_OPTIONS = [
  { value: '-createdAt', label: 'Newest' },
  { value: 'price', label: 'Price: low to high' },
  { value: '-price', label: 'Price: high to low' },
  { value: 'name', label: 'Name: A to Z' },
  { value: '-name', label: 'Name: Z to A' },
];

export const DEFAULT_PRODUCT_FILTERS = {
  search: '',
  category: '',
  sort: '-createdAt',
  featured: '',
  inStock: '',
  page: 1,
};

const ALLOWED_SORTS = new Set(PRODUCT_SORT_OPTIONS.map((option) => option.value));
const ALLOWED_BOOLEAN_FILTERS = new Set(['true', 'false']);

const normalizePositiveInteger = (value, fallback) => {
  const parsed = Number(value);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return fallback;
  }
  return parsed;
};

export const parseCategoryFilterTokens = (categoryParam) => {
  if (typeof categoryParam !== 'string' || !categoryParam.trim()) return [];
  const seen = new Set();
  const tokens = [];
  for (const raw of categoryParam.split(',')) {
    const token = raw.trim();
    if (token && !seen.has(token)) {
      seen.add(token);
      tokens.push(token);
    }
  }
  return tokens;
};

export const serializeCategoryFilterTokens = (tokens) =>
  Array.from(new Set(tokens.map((token) => String(token).trim()).filter(Boolean))).join(',');

export const parseProductFilters = (searchParams) => {
  const rawSort = searchParams.get('sort') || DEFAULT_PRODUCT_FILTERS.sort;
  const rawFeatured = searchParams.get('featured') || '';
  const rawInStock = searchParams.get('inStock') || '';
  const normalizedCategory = serializeCategoryFilterTokens(
    parseCategoryFilterTokens(searchParams.get('category') || '')
  );

  return {
    search: searchParams.get('search') || '',
    category: normalizedCategory,
    sort: ALLOWED_SORTS.has(rawSort) ? rawSort : DEFAULT_PRODUCT_FILTERS.sort,
    featured: ALLOWED_BOOLEAN_FILTERS.has(rawFeatured) ? rawFeatured : '',
    inStock: ALLOWED_BOOLEAN_FILTERS.has(rawInStock) ? rawInStock : '',
    page: normalizePositiveInteger(searchParams.get('page') || '1', 1),
  };
};

export const buildProductSearchParams = (filters) => {
  const params = new URLSearchParams();
  if (filters.search) params.set('search', filters.search);
  if (filters.category) params.set('category', filters.category);
  if (filters.sort && filters.sort !== '-createdAt') params.set('sort', filters.sort);
  if (filters.featured) params.set('featured', filters.featured);
  if (filters.inStock) params.set('inStock', filters.inStock);
  if (filters.page && Number(filters.page) > 1) params.set('page', String(filters.page));
  return params;
};