import apiClient from './client.js';

const cleanParams = (params) =>
  Object.fromEntries(
    Object.entries(params).filter(([, value]) => value !== undefined && value !== null && value !== '')
  );

export const getDashboard = async () => {
  const response = await apiClient.get('/admin/dashboard');
  return response.data?.data ?? null;
};

export const listProducts = async (params = {}) => {
  const response = await apiClient.get('/admin/products', { params: cleanParams(params) });
  return response.data?.data ?? { products: [], pagination: null };
};

export const listCategories = async (params = {}) => {
  const response = await apiClient.get('/admin/categories', { params: cleanParams(params) });
  return response.data?.data ?? { categories: [], pagination: null };
};

export const listOrders = async (params = {}) => {
  const response = await apiClient.get('/admin/orders', { params: cleanParams(params) });
  return response.data?.data ?? { orders: [], pagination: null };
};

export const getOrder = async (orderId) => {
  const response = await apiClient.get(`/admin/orders/${encodeURIComponent(orderId)}`);
  return response.data?.data?.order ?? null;
};

export const updateOrderStatus = async (orderId, status) => {
  const response = await apiClient.patch(
    `/admin/orders/${encodeURIComponent(orderId)}/status`,
    { status }
  );
  return response.data?.data?.order ?? null;
};

export const listStockPurchases = async (params = {}) => {
  const response = await apiClient.get('/admin/stock-purchases', { params: cleanParams(params) });
  return response.data?.data ?? { stockPurchases: [], pagination: null };
};

export const createStockPurchase = async (payload) => {
  const response = await apiClient.post('/admin/stock-purchases', payload);
  return response.data?.data ?? null;
};
