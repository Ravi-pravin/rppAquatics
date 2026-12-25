import apiClient from './client.js';

export const createOrder = async (checkout) => {
  const response = await apiClient.post('/orders', checkout);
  return response.data?.data?.order ?? null;
};

export const listOrders = async (params = {}) => {
  const response = await apiClient.get('/orders', { params });
  return response.data?.data ?? { orders: [], pagination: null };
};

export const getOrder = async (orderId) => {
  const response = await apiClient.get(`/orders/${encodeURIComponent(orderId)}`);
  return response.data?.data?.order ?? null;
};
