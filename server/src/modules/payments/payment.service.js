import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import mongoose from 'mongoose';
import env from '../../config/env.js';
import ApiError from '../../utils/ApiError.js';
import Cart from '../cart/cart.model.js';
import Order from '../orders/order.model.js';
import { toOrderResponse } from '../orders/order.service.js';
import PaymentAttempt from './paymentAttempt.model.js';
import Refund from './refund.model.js';
import WebhookEvent from './webhookEvent.model.js';
import {
  captureProviderPayment,
  createProviderOrder,
  createProviderRefund,
  getProviderPayment,
} from './razorpayClient.js';

const ACTIVE_ATTEMPT_STATUSES = ['creating', 'created', 'authorized'];
const PAYMENT_EVENT_TYPES = new Set([
  'payment.authorized',
  'payment.captured',
  'payment.failed',
]);
const REFUND_EVENT_TYPES = new Set([
  'refund.created',
  'refund.processed',
  'refund.failed',
]);

const isValidSignature = (actualSignature, expectedSignature) => {
  if (
    typeof actualSignature !== 'string' ||
    !/^[a-f\d]{64}$/i.test(actualSignature)
  ) {
    return false;
  }
  const actual = Buffer.from(actualSignature, 'hex');
  const expected = Buffer.from(expectedSignature, 'hex');
  return actual.length === expected.length && timingSafeEqual(actual, expected);
};

const getApiCredentials = () => {
  if (
    !env.razorpayKeyId?.startsWith('rzp_test_') ||
    !env.razorpayKeySecret
  ) {
    throw new ApiError(503, 'Razorpay Test Mode is not configured');
  }
};

const getPublicAttempt = (attempt) => ({
  id: attempt._id.toString(),
  status: attempt.status,
  providerOrderId: attempt.providerOrderId,
  amountMinor: attempt.amountMinor,
  currency: attempt.currency,
});

const getRefundResponse = (refund) => ({
  id: refund._id.toString(),
  amountMinor: refund.amountMinor,
  currency: refund.currency,
  reason: refund.reason,
  status: refund.status,
  failureCode: refund.failureCode,
  createdAt: refund.createdAt,
  updatedAt: refund.updatedAt,
  processedAt: refund.processedAt,
  requestedBy: refund.requestedBy?._id
    ? {
        id: refund.requestedBy._id.toString(),
        name: refund.requestedBy.name,
      }
    : refund.requestedBy?.toString?.() || null,
});

const buildPaymentOrderResponse = (attempt, order) => ({
  attempt: getPublicAttempt(attempt),
  payment: {
    keyId: env.razorpayKeyId,
    orderId: attempt.providerOrderId,
    amount: attempt.amountMinor,
    currency: attempt.currency,
    name: 'RPP Aquatics',
    description: `Order ${order.orderNumber}`,
  },
});

const assertOrderCanBePaid = (order, now) => {
  if (!order) throw new ApiError(404, 'Order not found');
  if (
    !['pending', 'failed'].includes(order.paymentStatus) ||
    order.fulfillmentStatus !== 'awaiting_payment' ||
    order.inventoryReservationStatus !== 'reserved'
  ) {
    throw new ApiError(409, 'This order is not available for payment');
  }
  if (order.reservationExpiresAt <= now) {
    throw new ApiError(409, 'The inventory reservation has expired');
  }
  if (!Number.isSafeInteger(order.totalMinor) || order.totalMinor <= 0) {
    throw new ApiError(409, 'This order cannot be processed by the payment provider');
  }
};

export const createPaymentOrder = async (
  userId,
  orderId,
  idempotencyKey,
  now = new Date()
) => {
  getApiCredentials();
  const session = await mongoose.startSession();
  let order;
  let attempt;
  let shouldSubmitProviderOrder = false;

  try {
    await session.withTransaction(async () => {
      shouldSubmitProviderOrder = false;
      order = await Order.findOne({ _id: orderId, user: userId }).session(session);
      assertOrderCanBePaid(order, now);

      const attemptLock = await Order.updateOne(
        { _id: order._id },
        { $inc: { paymentAttemptVersion: 1 } },
        { session }
      );
      if (attemptLock.modifiedCount !== 1) {
        throw new ApiError(404, 'Order not found');
      }

      const existing = await PaymentAttempt.findOne({
        user: userId,
        order: order._id,
        idempotencyKey,
      }).session(session);
      if (existing) {
        attempt = existing;
        return;
      }

      const activeAttempt = await PaymentAttempt.findOne({
        order: order._id,
        status: { $in: ACTIVE_ATTEMPT_STATUSES },
      })
        .sort({ createdAt: -1 })
        .session(session);
      if (activeAttempt) {
        attempt = activeAttempt;
        return;
      }

      if (order.paymentStatus === 'failed') {
        order.paymentStatus = 'pending';
        await order.save({ session });
      }

      [attempt] = await PaymentAttempt.create(
        [
          {
            user: userId,
            order: order._id,
            idempotencyKey,
            amountMinor: order.totalMinor,
            currency: 'INR',
            status: 'creating',
          },
        ],
        { session }
      );
      shouldSubmitProviderOrder = true;
    });

    if (attempt.providerOrderId) {
      if (attempt.status === 'failed') {
        throw new ApiError(409, 'This payment attempt failed; start a new retry');
      }
      return buildPaymentOrderResponse(attempt, order);
    }

    if (attempt.status === 'failed') {
      throw new ApiError(409, 'This payment attempt failed; start a new retry');
    }
    if (!shouldSubmitProviderOrder || attempt.status !== 'creating') {
      throw new ApiError(409, 'A payment attempt is already being prepared; retry shortly');
    }

    try {
      const providerOrder = await createProviderOrder(order);
      if (
        typeof providerOrder?.id !== 'string' ||
        providerOrder.amount !== attempt.amountMinor ||
        providerOrder.currency !== attempt.currency
      ) {
        throw new ApiError(502, 'Razorpay returned an invalid order');
      }

      const submittedAttempt = await PaymentAttempt.findOneAndUpdate(
        {
          _id: attempt._id,
          status: 'creating',
          providerOrderId: { $exists: false },
        },
        {
          $set: {
            providerOrderId: providerOrder.id,
            status: 'created',
          },
        },
        { returnDocument: 'after', runValidators: true }
      );
      if (!submittedAttempt) {
        const currentAttempt = await PaymentAttempt.findById(attempt._id);
        if (currentAttempt?.providerOrderId) {
          return buildPaymentOrderResponse(currentAttempt, order);
        }
        throw new ApiError(409, 'Payment attempt changed while creating the provider order');
      }
      attempt = submittedAttempt;
    } catch (error) {
      const failedAttempt = await PaymentAttempt.findOneAndUpdate(
        {
          _id: attempt._id,
          status: 'creating',
          providerOrderId: { $exists: false },
        },
        {
          $set: {
            status: 'failed',
            failureCode: 'provider_order_creation_failed',
          },
        },
        { returnDocument: 'after', runValidators: true }
      );
      if (failedAttempt) {
        await Order.updateOne(
          {
            _id: order._id,
            paymentStatus: 'pending',
            inventoryReservationStatus: 'reserved',
          },
          { $set: { paymentStatus: 'failed' } }
        );
      }
      throw error;
    }

    const currentOrder = await Order.findOne({
      _id: order._id,
      user: userId,
      paymentStatus: 'pending',
      inventoryReservationStatus: 'reserved',
      reservationExpiresAt: { $gt: new Date() },
    });
    if (!currentOrder) {
      throw new ApiError(409, 'The inventory reservation expired before payment could start');
    }

    return buildPaymentOrderResponse(attempt, currentOrder);
  } finally {
    await session.endSession();
  }
};

const assertProviderPaymentMatchesAttempt = (payment, attempt) => {
  if (
    !payment ||
    payment.order_id !== attempt.providerOrderId ||
    payment.amount !== attempt.amountMinor ||
    payment.currency !== attempt.currency
  ) {
    throw new ApiError(409, 'Payment details do not match this order');
  }
};

const paymentSignature = (providerOrderId, paymentId) => {
  getApiCredentials();
  return createHmac('sha256', env.razorpayKeySecret)
    .update(`${providerOrderId}|${paymentId}`)
    .digest('hex');
};

const clearPurchasedCartItems = async (order, session) => {
  const cart = await Cart.findOne({ user: order.user }).session(session);
  if (!cart) return;

  for (const orderedItem of order.items) {
    const cartItem = cart.items.find(
      (item) => item.product.toString() === orderedItem.product.toString()
    );
    if (!cartItem) continue;

    if (cartItem.quantity <= orderedItem.quantity) {
      cart.items = cart.items.filter(
        (item) => item.product.toString() !== orderedItem.product.toString()
      );
    } else {
      cartItem.quantity -= orderedItem.quantity;
    }
  }

  await cart.save({ session });
};

const markAttemptForReconciliation = async (attempt, paymentId, session, issue) => {
  attempt.reconciliationRequired = true;
  attempt.failureCode = issue;
  if (paymentId && !attempt.duplicatePaymentIds.includes(paymentId)) {
    attempt.duplicatePaymentIds.push(paymentId);
  }
  await attempt.save({ session });
  return { outcome: 'manual_reconciliation', issue };
};

const applyAuthorizedPayment = async (attempt, payment, session) => {
  if (attempt.status === 'captured') return { outcome: 'processed' };
  if (attempt.status === 'created') {
    attempt.status = 'authorized';
    await attempt.save({ session });
  }
  return { outcome: 'processed' };
};

const applyFailedPayment = async (attempt, order, payment, session) => {
  if (
    attempt.providerPaymentId &&
    attempt.providerPaymentId !== payment.id
  ) {
    return markAttemptForReconciliation(
      attempt,
      payment.id,
      session,
      'multiple_payment_ids'
    );
  }

  const otherAttempt = await PaymentAttempt.findOne({
    providerPaymentId: payment.id,
    _id: { $ne: attempt._id },
  }).session(session);
  if (otherAttempt) {
    return markAttemptForReconciliation(
      attempt,
      payment.id,
      session,
      'payment_id_already_associated'
    );
  }

  if (attempt.status !== 'captured') {
    attempt.providerPaymentId = payment.id;
    attempt.status = 'failed';
    attempt.failureCode =
      typeof payment.error_code === 'string'
        ? payment.error_code.slice(0, 80)
        : 'payment_failed';
    await attempt.save({ session });
  }

  if (
    order.paymentStatus !== 'paid' &&
    order.inventoryReservationStatus === 'reserved'
  ) {
    order.paymentStatus = 'failed';
    await order.save({ session });
  }

  return { outcome: 'processed' };
};

const applyCapturedPayment = async (attempt, order, payment, session, now) => {
  if (
    attempt.providerPaymentId &&
    attempt.providerPaymentId !== payment.id
  ) {
    return markAttemptForReconciliation(
      attempt,
      payment.id,
      session,
      'multiple_payment_ids'
    );
  }

  const otherAttempt = await PaymentAttempt.findOne({
    providerPaymentId: payment.id,
    _id: { $ne: attempt._id },
  }).session(session);
  if (otherAttempt) {
    return markAttemptForReconciliation(
      attempt,
      payment.id,
      session,
      'payment_id_already_associated'
    );
  }

  if (order.paymentStatus === 'paid') {
    if (attempt.status === 'captured' && attempt.providerPaymentId === payment.id) {
      return { outcome: 'processed', order: toOrderResponse(order) };
    }
    attempt.providerPaymentId = payment.id;
    attempt.status = 'captured_after_order_paid';
    attempt.reconciliationRequired = true;
    attempt.failureCode = 'order_already_paid';
    attempt.verifiedAt = now;
    await attempt.save({ session });
    return { outcome: 'manual_reconciliation', issue: 'order_already_paid' };
  }

  if (
    order.inventoryReservationStatus !== 'reserved' ||
    order.reservationExpiresAt <= now ||
    order.paymentStatus === 'expired'
  ) {
    attempt.providerPaymentId = payment.id;
    attempt.status = 'captured_after_expiry';
    attempt.reconciliationRequired = true;
    attempt.failureCode = 'reservation_expired';
    attempt.verifiedAt = now;
    await attempt.save({ session });
    return { outcome: 'manual_reconciliation', issue: 'reservation_expired' };
  }

  attempt.providerPaymentId = payment.id;
  attempt.status = 'captured';
  attempt.failureCode = null;
  attempt.verifiedAt = now;
  await attempt.save({ session });

  order.paymentStatus = 'paid';
  order.inventoryReservationStatus = 'committed';
  order.fulfillmentHistory.push({
    actor: null,
    fromStatus: order.fulfillmentStatus,
    toStatus: 'processing',
    changedAt: now,
  });
  order.fulfillmentStatus = 'processing';
  await order.save({ session });
  await clearPurchasedCartItems(order, session);

  return { outcome: 'processed', order: toOrderResponse(order) };
};

const applyRefundEvent = async (eventType, entity, session, now) => {
  if (
    !entity ||
    typeof entity.id !== 'string' ||
    !/^rfnd_[A-Za-z0-9]{1,59}$/.test(entity.id) ||
    typeof entity.payment_id !== 'string' ||
    !/^pay_[A-Za-z0-9]{1,60}$/.test(entity.payment_id) ||
    !Number.isSafeInteger(entity.amount) ||
    entity.amount <= 0 ||
    entity.currency !== 'INR' ||
    (eventType === 'refund.processed' && entity.status !== 'processed') ||
    (eventType === 'refund.failed' && entity.status !== 'failed') ||
    (eventType === 'refund.created' && !['created', 'pending'].includes(entity.status))
  ) {
    return { outcome: 'manual_reconciliation', issue: 'invalid_refund_entity' };
  }

  const refundIdFromNotes = entity.notes?.internal_refund_id;
  const lookup = [{ providerRefundId: entity.id }];
  if (mongoose.isValidObjectId(refundIdFromNotes)) {
    lookup.push({ _id: refundIdFromNotes });
  }
  const refund = await Refund.findOne({ $or: lookup }).session(session);
  if (!refund) {
    return { outcome: 'manual_reconciliation', issue: 'refund_request_not_found' };
  }
  if (
    refund.paymentId !== entity.payment_id ||
    refund.amountMinor !== entity.amount ||
    refund.currency !== entity.currency ||
    (refund.providerRefundId && refund.providerRefundId !== entity.id)
  ) {
    refund.status = 'manual_reconciliation';
    refund.failureCode = 'refund_details_mismatch';
    await refund.save({ session });
    return { outcome: 'manual_reconciliation', issue: refund.failureCode };
  }

  const attempt = await PaymentAttempt.findById(refund.paymentAttempt).session(session);
  const order = await Order.findById(refund.order).session(session);
  if (
    !attempt ||
    !order ||
    attempt.order.toString() !== order._id.toString() ||
    attempt.providerPaymentId !== entity.payment_id
  ) {
    refund.status = 'manual_reconciliation';
    refund.failureCode = 'refund_order_association_mismatch';
    await refund.save({ session });
    return { outcome: 'manual_reconciliation', issue: refund.failureCode };
  }

  refund.providerRefundId = entity.id;
  if (eventType === 'refund.created') {
    if (['submitting', 'pending'].includes(refund.status)) {
      refund.status = 'pending';
      refund.failureCode = null;
    }
    await refund.save({ session });
    return { outcome: refund.status === 'manual_reconciliation' ? 'manual_reconciliation' : 'processed' };
  }

  if (eventType === 'refund.failed') {
    if (refund.status === 'processed') {
      await refund.save({ session });
      return { outcome: 'processed' };
    }
    if (refund.status === 'failed') {
      return { outcome: 'processed' };
    }

    attempt.pendingRefundAmountMinor = Math.max(
      0,
      (attempt.pendingRefundAmountMinor || 0) - refund.amountMinor
    );
    refund.status = 'failed';
    refund.failureCode =
      typeof entity.error_code === 'string'
        ? entity.error_code.slice(0, 80)
        : 'provider_refund_failed';
    await Promise.all([attempt.save({ session }), refund.save({ session })]);
    return { outcome: 'processed' };
  }

  if (refund.status === 'processed') {
    return { outcome: 'processed' };
  }
  const currentRefunded = attempt.refundedAmountMinor || 0;
  const currentPending = attempt.pendingRefundAmountMinor || 0;
  const processedAfterFailure = refund.status === 'failed';
  if (!processedAfterFailure) {
    attempt.pendingRefundAmountMinor = Math.max(0, currentPending - refund.amountMinor);
  }
  attempt.refundedAmountMinor = currentRefunded + refund.amountMinor;
  if (
    processedAfterFailure ||
    attempt.refundedAmountMinor + attempt.pendingRefundAmountMinor > attempt.amountMinor
  ) {
    attempt.reconciliationRequired = true;
    attempt.failureCode = processedAfterFailure
      ? 'refund_processed_after_failure'
      : 'refund_total_exceeds_captured_amount';
  }
  refund.status = 'processed';
  refund.failureCode = processedAfterFailure ? 'refund_processed_after_failure' : null;
  refund.processedAt = now;
  order.paymentStatus =
    attempt.refundedAmountMinor >= attempt.amountMinor
      ? 'refunded'
      : 'partially_refunded';

  await Promise.all([
    attempt.save({ session }),
    refund.save({ session }),
    order.save({ session }),
  ]);
  return {
    outcome: attempt.reconciliationRequired
      ? 'manual_reconciliation'
      : 'processed',
    issue: attempt.reconciliationRequired ? attempt.failureCode : undefined,
  };
};

const applyPaymentEvent = async (eventType, payment, session, now) => {
  const paymentStateMatchesEvent =
    (eventType === 'payment.authorized' && payment?.status === 'authorized') ||
    (eventType === 'payment.failed' && payment?.status === 'failed') ||
    (eventType === 'payment.captured' &&
      (payment?.status === 'captured' || payment?.captured === true));
  if (
    !payment ||
    typeof payment.order_id !== 'string' ||
    typeof payment.id !== 'string' ||
    !Number.isSafeInteger(payment.amount) ||
    payment.currency !== 'INR' ||
    !paymentStateMatchesEvent
  ) {
    return { outcome: 'manual_reconciliation', issue: 'invalid_payment_entity_or_state' };
  }

  const attempt = await PaymentAttempt.findOne({
    providerOrderId: payment.order_id,
  }).session(session);
  if (!attempt) {
    return { outcome: 'manual_reconciliation', issue: 'attempt_not_found' };
  }

  if (
    payment.amount !== attempt.amountMinor ||
    payment.currency !== attempt.currency
  ) {
    attempt.reconciliationRequired = true;
    attempt.failureCode = 'payment_amount_or_currency_mismatch';
    await attempt.save({ session });
    return {
      outcome: 'manual_reconciliation',
      issue: 'payment_amount_or_currency_mismatch',
      attempt,
    };
  }

  const order = await Order.findById(attempt.order).session(session);
  if (!order || order.user.toString() !== attempt.user.toString()) {
    attempt.reconciliationRequired = true;
    attempt.failureCode = 'internal_order_association_mismatch';
    await attempt.save({ session });
    return {
      outcome: 'manual_reconciliation',
      issue: 'internal_order_association_mismatch',
      attempt,
    };
  }

  if (eventType === 'payment.authorized') {
    return { ...(await applyAuthorizedPayment(attempt, payment, session)), attempt };
  }
  if (eventType === 'payment.failed') {
    return { ...(await applyFailedPayment(attempt, order, payment, session)), attempt };
  }
  if (eventType === 'payment.captured') {
    return {
      ...(await applyCapturedPayment(attempt, order, payment, session, now)),
      attempt,
    };
  }
  return { outcome: 'ignored' };
};

const updatePaymentFromProvider = async (attempt, payment, now) => {
  assertProviderPaymentMatchesAttempt(payment, attempt);
  if (payment.id !== attempt.providerPaymentId && attempt.providerPaymentId) {
    throw new ApiError(409, 'Payment ID does not match this payment attempt');
  }

  if (payment.status === 'failed') {
    const result = await recordPaymentEvent('payment.failed', payment, now);
    return result;
  }

  let confirmedPayment = payment;
  if (payment.status === 'authorized' && payment.captured !== true) {
    try {
      confirmedPayment = await captureProviderPayment(payment.id, {
        amount: attempt.amountMinor,
        currency: attempt.currency,
      });
    } catch {
      confirmedPayment = await getProviderPayment(payment.id);
    }
    assertProviderPaymentMatchesAttempt(confirmedPayment, attempt);
  }

  if (confirmedPayment.status === 'captured' || confirmedPayment.captured === true) {
    return recordPaymentEvent('payment.captured', confirmedPayment, now);
  }

  await recordPaymentEvent('payment.authorized', confirmedPayment, now);
  return { outcome: 'pending', order: null };
};

export const verifyPaymentForOrder = async (
  userId,
  orderId,
  { paymentAttemptId, providerOrderId, providerPaymentId, signature },
  now = new Date()
) => {
  getApiCredentials();
  const attempt = await PaymentAttempt.findOne({
    _id: paymentAttemptId,
    user: userId,
    order: orderId,
  });
  if (!attempt?.providerOrderId) {
    throw new ApiError(404, 'Payment attempt not found');
  }
  if (attempt.providerOrderId !== providerOrderId) {
    throw new ApiError(400, 'Payment order does not match this attempt');
  }
  if (
    !isValidSignature(
      signature,
      paymentSignature(providerOrderId, providerPaymentId)
    )
  ) {
    throw new ApiError(400, 'Payment signature is invalid');
  }

  const payment = await getProviderPayment(providerPaymentId);
  assertProviderPaymentMatchesAttempt(payment, attempt);
  if (payment.id !== providerPaymentId) {
    throw new ApiError(409, 'Payment ID does not match the provider response');
  }

  const result = await updatePaymentFromProvider(attempt, payment, now);
  if (result.outcome === 'manual_reconciliation') {
    throw new ApiError(
      409,
      'Payment was received after the reservation changed; contact support for reconciliation'
    );
  }

  const order = await Order.findOne({ _id: orderId, user: userId });
  return {
    outcome: result.outcome,
    order: order ? toOrderResponse(order) : null,
  };
};

const setRefundSubmissionState = async (refundId, status, failureCode = null) => {
  const session = await mongoose.startSession();
  let refund;
  try {
    await session.withTransaction(async () => {
      refund = await Refund.findById(refundId).session(session);
      if (!refund || refund.status !== 'submitting') return;

      if (status === 'failed') {
        const attempt = await PaymentAttempt.findById(refund.paymentAttempt).session(session);
        if (!attempt) throw new ApiError(409, 'Payment attempt for refund was not found');
        attempt.pendingRefundAmountMinor = Math.max(
          0,
          (attempt.pendingRefundAmountMinor || 0) - refund.amountMinor
        );
        await attempt.save({ session });
      }

      refund.status = status;
      refund.failureCode = failureCode;
      await refund.save({ session });
    });
    return refund;
  } finally {
    await session.endSession();
  }
};

export const requestRefundForOrder = async (
  adminId,
  orderId,
  { amountMinor, idempotencyKey, reason = '' }
) => {
  getApiCredentials();

  const existing = await Refund.findOne({ order: orderId, idempotencyKey })
    .select('+idempotencyKey');
  if (existing) {
    if (existing.amountMinor !== amountMinor || existing.reason !== reason) {
      throw new ApiError(409, 'Refund idempotency key was already used for a different request');
    }
    return getRefundResponse(existing);
  }

  const order = await Order.findById(orderId);
  if (!order) throw new ApiError(404, 'Order not found');
  if (
    !['paid', 'partially_refunded'].includes(order.paymentStatus) ||
    order.inventoryReservationStatus !== 'committed'
  ) {
    throw new ApiError(409, 'Only a verified paid order can be refunded');
  }

  const attempts = await PaymentAttempt.find({
    order: order._id,
    status: 'captured',
    providerPaymentId: { $exists: true },
    verifiedAt: { $ne: null },
    reconciliationRequired: false,
  }).sort({ verifiedAt: -1 });
  if (attempts.length !== 1) {
    throw new ApiError(409, 'A single verified captured payment is required to refund this order');
  }
  const verifiedAttempt = attempts[0];
  const providerPayment = await getProviderPayment(verifiedAttempt.providerPaymentId);
  if (
    providerPayment?.id !== verifiedAttempt.providerPaymentId ||
    providerPayment.order_id !== verifiedAttempt.providerOrderId ||
    providerPayment.amount !== verifiedAttempt.amountMinor ||
    providerPayment.currency !== verifiedAttempt.currency ||
    providerPayment.currency !== 'INR' ||
    (providerPayment.status !== 'captured' && providerPayment.captured !== true)
  ) {
    throw new ApiError(409, 'The provider payment is not verified as captured');
  }
  if (
    !Number.isSafeInteger(providerPayment.amount_refunded) ||
    providerPayment.amount_refunded < 0 ||
    providerPayment.amount_refunded > verifiedAttempt.amountMinor ||
    providerPayment.amount_refunded !== (verifiedAttempt.refundedAmountMinor || 0)
  ) {
    await PaymentAttempt.updateOne(
      { _id: verifiedAttempt._id, status: 'captured' },
      {
        $set: {
          reconciliationRequired: true,
          failureCode: 'provider_refund_total_mismatch',
        },
      }
    );
    throw new ApiError(409, 'Provider refund totals require reconciliation before another refund');
  }

  const session = await mongoose.startSession();
  let refund;
  let shouldSubmit = false;
  try {
    await session.withTransaction(async () => {
      refund = await Refund.findOne({ order: order._id, idempotencyKey })
        .select('+idempotencyKey')
        .session(session);
      shouldSubmit = false;
      if (refund) {
        if (refund.amountMinor !== amountMinor || refund.reason !== reason) {
          throw new ApiError(409, 'Refund idempotency key was already used for a different request');
        }
        return;
      }

      const currentOrder = await Order.findById(order._id).session(session);
      const attempt = await PaymentAttempt.findOne({
        _id: verifiedAttempt._id,
        order: order._id,
        status: 'captured',
        providerPaymentId: verifiedAttempt.providerPaymentId,
        verifiedAt: { $ne: null },
        reconciliationRequired: false,
      }).session(session);
      if (
        !currentOrder ||
        !['paid', 'partially_refunded'].includes(currentOrder.paymentStatus) ||
        currentOrder.inventoryReservationStatus !== 'committed' ||
        !attempt
      ) {
        throw new ApiError(409, 'The verified payment changed while preparing the refund');
      }
      const unresolvedRefund = await Refund.exists({
        paymentAttempt: attempt._id,
        status: 'manual_reconciliation',
      }).session(session);
      if (unresolvedRefund) {
        throw new ApiError(409, 'An earlier refund requires provider reconciliation');
      }

      const refunded = attempt.refundedAmountMinor || 0;
      const pending = attempt.pendingRefundAmountMinor || 0;
      if (
        !Number.isSafeInteger(amountMinor) ||
        amountMinor <= 0 ||
        refunded + pending + amountMinor > attempt.amountMinor
      ) {
        throw new ApiError(409, 'Refund amount exceeds the remaining captured balance');
      }

      attempt.pendingRefundAmountMinor = pending + amountMinor;
      await attempt.save({ session });
      [refund] = await Refund.create(
        [
          {
            order: currentOrder._id,
            paymentAttempt: attempt._id,
            requestedBy: adminId,
            idempotencyKey,
            paymentId: attempt.providerPaymentId,
            amountMinor,
            currency: attempt.currency,
            reason,
            status: 'submitting',
          },
        ],
        { session }
      );
      shouldSubmit = true;
    });
  } catch (error) {
    if (error?.code === 11000) {
      const duplicate = await Refund.findOne({ order: order._id, idempotencyKey });
      if (duplicate) {
        if (duplicate.amountMinor !== amountMinor || duplicate.reason !== reason) {
          throw new ApiError(409, 'Refund idempotency key was already used for a different request');
        }
        return getRefundResponse(duplicate);
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }

  if (!shouldSubmit) return getRefundResponse(refund);

  let providerRefund;
  try {
    providerRefund = await createProviderRefund(refund.paymentId, {
      amount: refund.amountMinor,
      notes: {
        internal_refund_id: refund._id.toString(),
        internal_order_id: order._id.toString(),
        reason: refund.reason,
      },
    });
  } catch (error) {
    if (error.providerRejected) {
      await setRefundSubmissionState(
        refund._id,
        'failed',
        'provider_refund_request_rejected'
      );
      throw error;
    }
    const unresolved = await setRefundSubmissionState(
      refund._id,
      'manual_reconciliation',
      'provider_refund_submission_unknown'
    );
    return getRefundResponse(unresolved);
  }

  if (
    typeof providerRefund?.id !== 'string' ||
    !/^rfnd_[A-Za-z0-9]{1,59}$/.test(providerRefund.id) ||
    providerRefund.payment_id !== refund.paymentId ||
    providerRefund.amount !== refund.amountMinor ||
    providerRefund.currency !== refund.currency
  ) {
    const unresolved = await setRefundSubmissionState(
      refund._id,
      'manual_reconciliation',
      'provider_refund_response_mismatch'
    );
    return getRefundResponse(unresolved);
  }

  const persisted = await Refund.findOneAndUpdate(
    { _id: refund._id, status: 'submitting' },
    {
      $set: {
        providerRefundId: providerRefund.id,
        status: 'pending',
        failureCode: null,
      },
    },
    { returnDocument: 'after', runValidators: true }
  );
  const currentRefund = persisted || (await Refund.findById(refund._id));
  return getRefundResponse(currentRefund);
};

const recordPaymentEvent = async (eventType, payment, now = new Date()) => {
  const session = await mongoose.startSession();
  let result;
  try {
    await session.withTransaction(async () => {
      result = await applyPaymentEvent(eventType, payment, session, now);
    });
    return result;
  } finally {
    await session.endSession();
  }
};

export const processRazorpayWebhook = async ({
  eventId,
  eventType,
  payload,
  rawBody,
  now = new Date(),
}) => {
  if (
    !env.razorpayWebhookSecret ||
    !env.razorpayKeyId?.startsWith('rzp_test_')
  ) {
    throw new ApiError(503, 'Razorpay webhooks are not configured');
  }
  if (!Buffer.isBuffer(rawBody)) {
    throw new ApiError(400, 'Webhook body is invalid');
  }

  const bodyHash = createHash('sha256').update(rawBody).digest('hex');
  const payment = payload?.payment?.entity;
  const refund = payload?.refund?.entity;
  const eventEntity = REFUND_EVENT_TYPES.has(eventType) ? refund : payment;
  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(async () => {
      const existingEvent = await WebhookEvent.findOne({ eventId })
        .select('+bodyHash')
        .session(session);
      if (existingEvent) {
        if (existingEvent.bodyHash !== bodyHash) {
          throw new ApiError(409, 'Webhook event ID was reused with different content');
        }
        result = { duplicate: true, outcome: existingEvent.status };
        return;
      }

      let outcome = { outcome: 'ignored' };
      if (PAYMENT_EVENT_TYPES.has(eventType)) {
        outcome = await applyPaymentEvent(eventType, payment, session, now);
      } else if (REFUND_EVENT_TYPES.has(eventType)) {
        outcome = await applyRefundEvent(eventType, refund, session, now);
      }

      const eventStatus =
        outcome.outcome === 'manual_reconciliation'
          ? 'manual_reconciliation'
          : outcome.outcome === 'ignored'
            ? 'ignored'
            : 'processed';
      await WebhookEvent.create(
        [
          {
            eventId,
            eventType,
            bodyHash,
            paymentId:
              typeof eventEntity?.payment_id === 'string'
                ? eventEntity.payment_id
                : typeof eventEntity?.id === 'string'
                  ? eventEntity.id
                  : null,
            status: eventStatus,
            issue: outcome.issue || null,
            processedAt: now,
          },
        ],
        { session }
      );
      result = { duplicate: false, outcome: eventStatus };
    });
    return result;
  } catch (error) {
    if (error?.code === 11000) {
      const existingEvent = await WebhookEvent.findOne({ eventId }).select('+bodyHash');
      if (existingEvent?.bodyHash === bodyHash) {
        return { duplicate: true, outcome: existingEvent.status };
      }
      if (existingEvent) {
        throw new ApiError(409, 'Webhook event ID was reused with different content');
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

export const verifyRazorpayWebhookSignature = (rawBody, signature) => {
  if (
    !env.razorpayWebhookSecret ||
    !env.razorpayKeyId?.startsWith('rzp_test_')
  ) {
    throw new ApiError(503, 'Razorpay webhooks are not configured');
  }
  if (!Buffer.isBuffer(rawBody) || typeof signature !== 'string') return false;
  const expected = createHmac('sha256', env.razorpayWebhookSecret)
    .update(rawBody)
    .digest('hex');
  return isValidSignature(signature, expected);
};
