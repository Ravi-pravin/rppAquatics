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

export const listCustomers = async (params = {}) => {
  const response = await apiClient.get('/admin/customers', { params: cleanParams(params) });
  return response.data?.data ?? { customers: [], pagination: null };
};

export const getCustomer = async (customerId) => {
  const response = await apiClient.get(`/admin/customers/${encodeURIComponent(customerId)}`);
  return response.data?.data?.customer ?? null;
};

export const updateCustomerStatus = async (customerId, isActive) => {
  const response = await apiClient.patch(
    `/admin/customers/${encodeURIComponent(customerId)}/status`,
    { isActive }
  );
  return response.data?.data?.customer ?? null;
};

export const listOrders = async (params = {}) => {
  const response = await apiClient.get('/admin/orders', { params: cleanParams(params) });
  return response.data?.data ?? { orders: [], pagination: null };
};

export const getOrder = async (orderId) => {
  const response = await apiClient.get(`/admin/orders/${encodeURIComponent(orderId)}`);
  return response.data?.data?.order ?? null;
};

export const updateOrderFulfillment = async (orderId, fulfillmentStatus) => {
  const response = await apiClient.patch(
    `/admin/orders/${encodeURIComponent(orderId)}/fulfillment`,
    { fulfillmentStatus }
  );
  return response.data?.data?.order ?? null;
};

export const requestOrderRefund = async (orderId, refund) => {
  const response = await apiClient.post(
    `/admin/orders/${encodeURIComponent(orderId)}/refunds`,
    refund
  );
  return response.data?.data ?? null;
};
