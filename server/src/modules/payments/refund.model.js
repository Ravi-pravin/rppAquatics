import mongoose from 'mongoose';
import { isMinorUnits } from '../../utils/money.js';

export const REFUND_STATUSES = Object.freeze([
  'submitting',
  'pending',
  'processed',
  'failed',
  'manual_reconciliation',
]);

const refundSchema = new mongoose.Schema(
  {
    order: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Order',
      required: true,
      immutable: true,
      index: true,
    },
    paymentAttempt: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'PaymentAttempt',
      required: true,
      immutable: true,
    },
    requestedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    idempotencyKey: {
      type: String,
      required: true,
      immutable: true,
      maxlength: 128,
      select: false,
    },
    providerRefundId: { type: String, default: undefined, maxlength: 64 },
    paymentId: { type: String, required: true, maxlength: 64, immutable: true },
    amountMinor: {
      type: Number,
      required: true,
      min: 1,
      validate: isMinorUnits,
      immutable: true,
    },
    currency: { type: String, required: true, enum: ['INR'], immutable: true },
    reason: { type: String, trim: true, maxlength: 200, default: '' },
    status: {
      type: String,
      enum: REFUND_STATUSES,
      required: true,
      default: 'submitting',
    },
    failureCode: { type: String, maxlength: 80, default: null },
    processedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

refundSchema.index({ order: 1, idempotencyKey: 1 }, { unique: true });
refundSchema.index(
  { providerRefundId: 1 },
  { unique: true, sparse: true }
);
refundSchema.index({ paymentAttempt: 1, status: 1 });

const Refund = mongoose.model('Refund', refundSchema);

export default Refund;
