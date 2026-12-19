import apiClient from './client.js';

export const createPayment = async (orderId, idempotencyKey) => {
  const response = await apiClient.post(
    `/payments/orders/${encodeURIComponent(orderId)}`,
    { idempotencyKey }
  );
  return response.data?.data ?? null;
};

export const verifyPayment = async (orderId, paymentDetails) => {
  const response = await apiClient.post(
    `/payments/orders/${encodeURIComponent(orderId)}/verify`,
    paymentDetails
  );
  return response.data?.data ?? null;
};
