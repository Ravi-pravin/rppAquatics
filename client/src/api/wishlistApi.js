import apiClient from './client.js';

export const getWishlist = async () => {
  const response = await apiClient.get('/wishlist');
  return response.data?.data?.wishlist ?? null;
};

export const addWishlistItem = async (productId) => {
  const response = await apiClient.post('/wishlist/items', { productId });
  return response.data?.data?.wishlist ?? null;
};

export const removeWishlistItem = async (productId) => {
  const response = await apiClient.delete(`/wishlist/items/${encodeURIComponent(productId)}`);
  return response.data?.data?.wishlist ?? null;
};

export const clearWishlist = async () => {
  const response = await apiClient.delete('/wishlist');
  return response.data?.data?.wishlist ?? null;
};
