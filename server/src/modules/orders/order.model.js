import mongoose from 'mongoose';
import { isMinorUnits } from '../../utils/money.js';

export const ORDER_CURRENCIES = Object.freeze(['INR']);
export const ORDER_PAYMENT_STATUSES = Object.freeze([
  'pending',
  'paid',
  'partially_refunded',
  'failed',
  'expired',
  'refunded',
]);
export const ORDER_FULFILLMENT_STATUSES = Object.freeze([
  'awaiting_payment',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);
export const INVENTORY_RESERVATION_STATUSES = Object.freeze([
  'reserved',
  'released',
  'committed',
]);

const imageSnapshotSchema = new mongoose.Schema(
  {
    url: { type: String, trim: true, maxlength: 2048 },
    altText: { type: String, trim: true, maxlength: 120, default: '' },
  },
  { _id: false }
);

const orderItemSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true,
      immutable: true,
    },
    productName: { type: String, required: true, trim: true, maxlength: 160, immutable: true },
    sku: { type: String, required: true, trim: true, maxlength: 64, immutable: true },
    image: { type: imageSnapshotSchema, default: null, immutable: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      max: 99,
      validate: Number.isSafeInteger,
      immutable: true,
    },
    unitPriceMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: isMinorUnits,
      immutable: true,
    },
    lineTotalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: isMinorUnits,
      immutable: true,
    },
  },
  { _id: false }
);

const shippingAddressSchema = new mongoose.Schema(
  {
    recipientName: { type: String, required: true, trim: true, maxlength: 100, immutable: true },
    phone: { type: String, required: true, trim: true, maxlength: 30, immutable: true },
    addressLine1: { type: String, required: true, trim: true, maxlength: 200, immutable: true },
    addressLine2: { type: String, trim: true, maxlength: 200, default: '', immutable: true },
    city: { type: String, required: true, trim: true, maxlength: 100, immutable: true },
    state: { type: String, required: true, trim: true, maxlength: 100, immutable: true },
    postalCode: { type: String, required: true, trim: true, maxlength: 20, immutable: true },
    countryCode: { type: String, required: true, uppercase: true, minlength: 2, maxlength: 2, immutable: true },
  },
  { _id: false }
);

const fulfillmentHistorySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    fromStatus: { type: String, enum: ORDER_FULFILLMENT_STATUSES, required: true },
    toStatus: { type: String, enum: ORDER_FULFILLMENT_STATUSES, required: true },
    changedAt: { type: Date, required: true },
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      immutable: true,
      trim: true,
      maxlength: 48,
    },
    user: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
      index: true,
    },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items) => Array.isArray(items) && items.length > 0,
        message: 'An order must contain at least one item',
      },
      immutable: true,
    },
    currency: {
      type: String,
      enum: ORDER_CURRENCIES,
      required: true,
      immutable: true,
    },
    subtotalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: isMinorUnits,
      immutable: true,
    },
    shippingMinor: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: isMinorUnits,
      immutable: true,
    },
    taxMinor: {
      type: Number,
      required: true,
      min: 0,
      default: 0,
      validate: isMinorUnits,
      immutable: true,
    },
    totalMinor: {
      type: Number,
      required: true,
      min: 0,
      validate: isMinorUnits,
      immutable: true,
    },
    shippingAddress: { type: shippingAddressSchema, required: true, immutable: true },
    paymentStatus: {
      type: String,
      enum: ORDER_PAYMENT_STATUSES,
      required: true,
      default: 'pending',
    },
    fulfillmentStatus: {
      type: String,
      enum: ORDER_FULFILLMENT_STATUSES,
      required: true,
      default: 'awaiting_payment',
    },
    fulfillmentHistory: { type: [fulfillmentHistorySchema], default: [] },
    inventoryReservationStatus: {
      type: String,
      enum: INVENTORY_RESERVATION_STATUSES,
      required: true,
      default: 'reserved',
    },
    reservationExpiresAt: { type: Date, required: true },
    reservationReleasedAt: { type: Date, default: null },
    paymentAttemptVersion: {
      type: Number,
      min: 0,
      default: 0,
      select: false,
    },
    idempotencyKey: { type: String, required: true, select: false, immutable: true },
    requestHash: { type: String, required: true, select: false, immutable: true },
  },
  { timestamps: true }
);

orderSchema.pre('validate', function () {
  const itemTotals = this.items.map((item) => item.unitPriceMinor * item.quantity);
  const subtotalMinor = itemTotals.reduce((total, itemTotal) => total + itemTotal, 0);
  const totalMinor = subtotalMinor + this.shippingMinor + this.taxMinor;

  if (
    itemTotals.some((itemTotal, index) => !isMinorUnits(itemTotal) || itemTotal !== this.items[index].lineTotalMinor)
  ) {
    this.invalidate('items', 'Order line totals must match unit price and quantity');
  }
  if (!isMinorUnits(subtotalMinor) || subtotalMinor !== this.subtotalMinor) {
    this.invalidate('subtotalMinor', 'Order subtotal must match its line totals');
  }
  if (!isMinorUnits(totalMinor) || totalMinor !== this.totalMinor) {
    this.invalidate('totalMinor', 'Order total must match subtotal, shipping, and tax');
  }
});

orderSchema.index({ user: 1, idempotencyKey: 1 }, { unique: true });
orderSchema.index({ user: 1, createdAt: -1 });
orderSchema.index({ inventoryReservationStatus: 1, reservationExpiresAt: 1 });

const Order = mongoose.model('Order', orderSchema);

export default Order;
