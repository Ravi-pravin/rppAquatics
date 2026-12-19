import apiClient from './client.js';

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

export const listCategories = async (params = {}) => {
  const response = await apiClient.get('/categories', { params: cleanParams(params) });
  return response.data?.data ?? { categories: [], pagination: null };
};

export const getCategoryBySlug = async (slug) => {
  const response = await apiClient.get(`/categories/${encodeURIComponent(slug)}`);
  return response.data?.data?.category ?? null;
};

export const createCategory = async (category) => {
  const response = await apiClient.post('/categories', category);
  return response.data?.data?.category ?? null;
};

export const updateCategory = async (categoryId, updates) => {
  const response = await apiClient.patch(`/categories/${encodeURIComponent(categoryId)}`, updates);
  return response.data?.data?.category ?? null;
};

export const deleteCategory = async (categoryId) => {
  const response = await apiClient.delete(`/categories/${encodeURIComponent(categoryId)}`);
  return response.data?.data ?? null;
};