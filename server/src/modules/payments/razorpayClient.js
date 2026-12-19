import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';

const API_BASE_URL = 'https://api.razorpay.com/v1';
const REQUEST_TIMEOUT_MS = 10000;

const requireApiCredentials = () => {
  if (
    !env.razorpayKeyId?.startsWith('rzp_test_') ||
    !env.razorpayKeySecret
  ) {
    throw new ApiError(503, 'Razorpay Test Mode is not configured');
  }
};

const razorpayRequest = async (path, { method = 'GET', body } = {}) => {
  requireApiCredentials();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  const authorization = Buffer.from(
    `${env.razorpayKeyId}:${env.razorpayKeySecret}`
  ).toString('base64');

  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      method,
      headers: {
        Authorization: `Basic ${authorization}`,
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });

    let responseBody;
    try {
      responseBody = await response.json();
    } catch {
      throw new ApiError(502, 'Razorpay returned an invalid response');
    }

    if (!response.ok) {
      const error = new ApiError(502, 'Razorpay Test Mode request failed');
      error.providerRejected = response.status >= 400 && response.status < 500;
      throw error;
    }

    return responseBody;
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(502, 'Razorpay Test Mode is temporarily unavailable');
  } finally {
    clearTimeout(timeout);
  }
};

export const createProviderOrder = (order) =>
  razorpayRequest('/orders', {
    method: 'POST',
    body: {
      amount: order.totalMinor,
      currency: order.currency,
      receipt: order.orderNumber,
      notes: { internal_order_id: order._id.toString() },
    },
  });

export const getProviderPayment = (paymentId) =>
  razorpayRequest(`/payments/${encodeURIComponent(paymentId)}`);

export const captureProviderPayment = (paymentId, { amount, currency }) =>
  razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/capture`, {
    method: 'POST',
    body: { amount, currency },
  });

export const createProviderRefund = (paymentId, { amount, notes }) =>
  razorpayRequest(`/payments/${encodeURIComponent(paymentId)}/refund`, {
    method: 'POST',
    body: { amount, notes },
  });
