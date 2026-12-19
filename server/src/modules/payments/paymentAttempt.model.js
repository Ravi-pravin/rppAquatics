import mongoose from 'mongoose';
import { isMinorUnits } from '../../utils/money.js';

export const PAYMENT_ATTEMPT_STATUSES = Object.freeze([
  'creating',
  'created',
  'authorized',
  'failed',
  'captured',
  'captured_after_expiry',
  'captured_after_order_paid',
]);

const paymentAttemptSchema = new mongoose.Schema(
  {
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      immutable: true,
      index: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      immutable: true,
      maxlength: 128,
      select: false,
    },
    providerOrderId: { type: String, default: undefined, maxlength: 64 },
    providerPaymentId: { type: String, default: undefined, maxlength: 64 },
    duplicatePaymentIds: { type: [String], default: [], select: false },
    amountMinor: { type: Number, required: true, validate: isMinorUnits, immutable: true },
    refundedAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: isMinorUnits,
    },
    pendingRefundAmountMinor: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: isMinorUnits,
    },
    currency: { type: String, required: true, enum: ['INR'], immutable: true },
    status: {
      type: String,
      enum: PAYMENT_ATTEMPT_STATUSES,
      required: true,
      default: 'creating',
    },
    reconciliationRequired: { type: Boolean, default: false },
    failureCode: { type: String, maxlength: 80, default: null },
    verifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

paymentAttemptSchema.index(
  { user: 1, order: 1, idempotencyKey: 1 },
  { unique: true }
);
paymentAttemptSchema.index(
  { providerOrderId: 1 },
  { unique: true, sparse: true }
);
paymentAttemptSchema.index(
  { providerPaymentId: 1 },
  { unique: true, sparse: true }
);
paymentAttemptSchema.index({ reconciliationRequired: 1, updatedAt: 1 });

const PaymentAttempt = mongoose.model('PaymentAttempt', paymentAttemptSchema);

export default PaymentAttempt;
