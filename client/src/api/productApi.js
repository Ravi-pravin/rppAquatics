import apiClient from './client.js';

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

export const listProducts = async (params = {}) => {
  const response = await apiClient.get('/products', { params: cleanParams(params) });
  return response.data?.data ?? { products: [], pagination: null };
};

export const getProductBySlug = async (slug) => {
  const response = await apiClient.get(`/products/${encodeURIComponent(slug)}`);
  return response.data?.data?.product ?? null;
};

export const createProduct = async (product) => {
  const response = await apiClient.post('/products', product);
  return response.data?.data?.product ?? null;
};

export const updateProduct = async (productId, updates) => {
  const response = await apiClient.patch(`/products/${encodeURIComponent(productId)}`, updates);
  return response.data?.data?.product ?? null;
};

export const deleteProduct = async (productId) => {
  const response = await apiClient.delete(`/products/${encodeURIComponent(productId)}`);
  return response.data?.data ?? null;
};