import apiClient from './client.js';

export const getCart = async () => {
  const response = await apiClient.get('/cart');
  return response.data?.data?.cart ?? null;
};

export const addCartItem = async ({ productId, quantity = 1, packOption = 'single' }) => {
  const payload =
    packOption && packOption !== 'single'
      ? { productId, quantity, packOption }
      : { productId, quantity };
  const response = await apiClient.post('/cart/items', payload);
  return response.data?.data?.cart ?? null;
};

export const updateCartItem = async (productId, quantity, packOption) => {
  const payload = packOption ? { quantity, packOption } : { quantity };
  const response = await apiClient.patch(`/cart/items/${encodeURIComponent(productId)}`, payload);
  return response.data?.data?.cart ?? null;
};

export const removeCartItem = async (productId) => {
  const response = await apiClient.delete(`/cart/items/${encodeURIComponent(productId)}`);
  return response.data?.data?.cart ?? null;
};

export const clearCart = async () => {
  const response = await apiClient.delete('/cart');
  return response.data?.data?.cart ?? null;
};
