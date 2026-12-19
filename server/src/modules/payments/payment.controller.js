import ApiError from '../../utils/ApiError.js';
import { asyncHandler } from '../../utils/asyncHandler.js';
import * as paymentService from './payment.service.js';

export const createPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.createPaymentOrder(
    req.user._id,
    req.params.id,
    req.body.idempotencyKey
  );
  res.status(200).json({
    success: true,
    message: 'Payment order prepared',
    data: result,
  });
});

export const verifyPayment = asyncHandler(async (req, res) => {
  const result = await paymentService.verifyPaymentForOrder(
    req.user._id,
    req.params.id,
    req.body
  );
  res.status(result.outcome === 'pending' ? 202 : 200).json({
    success: true,
    message:
      result.outcome === 'pending'
        ? 'Payment is awaiting provider confirmation'
        : 'Payment verification completed',
    data: result,
  });
});

export const receiveRazorpayWebhook = asyncHandler(async (req, res) => {
  const eventId = req.get('x-razorpay-event-id');
  const signature = req.get('x-razorpay-signature');
  if (!eventId || eventId.length > 255) {
    throw new ApiError(400, 'Webhook event ID is missing or invalid');
  }
  if (!Buffer.isBuffer(req.body)) {
    throw new ApiError(400, 'Webhook body is invalid');
  }
  if (!paymentService.verifyRazorpayWebhookSignature(req.body, signature)) {
    throw new ApiError(400, 'Webhook signature is invalid');
  }

  let payload;
  try {
    payload = JSON.parse(req.body.toString('utf8'));
  } catch {
    throw new ApiError(400, 'Webhook body is not valid JSON');
  }
  if (typeof payload?.event !== 'string' || payload.event.length > 100) {
    throw new ApiError(400, 'Webhook event type is invalid');
  }

  const result = await paymentService.processRazorpayWebhook({
    eventId,
    eventType: payload.event,
    payload: payload.payload,
    rawBody: req.body,
  });
  res.status(200).json({
    success: true,
    message: 'Webhook received',
    data: result,
  });
});
