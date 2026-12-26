import mongoose from 'mongoose';
import { isMinorUnits } from '../../utils/money.js';
import { PACK_OPTIONS } from '../cart/packOptions.js';

export const ORDER_CURRENCIES = Object.freeze(['INR']);
export const ORDER_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'processing',
  'shipped',
  'delivered',
  'cancelled',
]);
export const ACTIVE_ORDER_STATUSES = Object.freeze([
  'pending',
  'confirmed',
  'processing',
  'shipped',
]);

const VALID_STATUS_SET = new Set(ORDER_STATUSES);

const readRawField = (order, field) => {
  if (!order) return undefined;
  if (order._doc && Object.prototype.hasOwnProperty.call(order._doc, field)) {
    return order._doc[field];
  }
  return order[field];
};

/**
 * Resolves an order's current status while safely mapping legacy orders
 * (created under the previous payment/fulfillment schema) without deleting or
 * mutating them on read.
 */
export const resolveOrderStatus = (order) => {
  const explicitStatus = readRawField(order, 'status');
  if (VALID_STATUS_SET.has(explicitStatus)) {
    return explicitStatus;
  }

  const legacyFulfillment = readRawField(order, 'fulfillmentStatus');
  const legacyPayment = readRawField(order, 'paymentStatus');

  if (
    legacyFulfillment === 'cancelled' ||
    legacyPayment === 'expired' ||
    legacyPayment === 'refunded'
  ) {
    return 'cancelled';
  }
  if (legacyFulfillment === 'delivered') return 'delivered';
  if (legacyFulfillment === 'shipped') return 'shipped';
  if (legacyFulfillment === 'processing') return 'processing';
  if (
    legacyFulfillment === 'awaiting_payment' &&
    ['paid', 'partially_refunded'].includes(legacyPayment)
  ) {
    return 'confirmed';
  }
  return 'pending';
};

const mapLegacyHistoryStatus = (status) => {
  if (VALID_STATUS_SET.has(status)) return status;
  if (status === 'awaiting_payment') return 'pending';
  return 'pending';
};

export const resolveOrderHistory = (order) => {
  const statusHistory = readRawField(order, 'statusHistory');
  if (Array.isArray(statusHistory) && statusHistory.length > 0) {
    return statusHistory;
  }

  const legacyHistory = readRawField(order, 'fulfillmentHistory');
  if (!Array.isArray(legacyHistory) || legacyHistory.length === 0) {
    return [];
  }

  return legacyHistory.map((entry) => ({
    actor: entry.actor ?? null,
    fromStatus: mapLegacyHistoryStatus(entry.fromStatus),
    toStatus: mapLegacyHistoryStatus(entry.toStatus),
    changedAt: entry.changedAt,
  }));
};

export const buildOrderStatusFilter = (status) => {
  switch (status) {
    case 'pending':
      return {
        $or: [
          { status: 'pending' },
          {
            status: { $exists: false },
            fulfillmentStatus: 'awaiting_payment',
            paymentStatus: { $nin: ['paid', 'partially_refunded', 'expired', 'refunded'] },
          },
          {
            status: { $exists: false },
            fulfillmentStatus: { $exists: false },
            paymentStatus: { $nin: ['expired', 'refunded'] },
          },
        ],
      };
    case 'confirmed':
      return {
        $or: [
          { status: 'confirmed' },
          {
            status: { $exists: false },
            fulfillmentStatus: 'awaiting_payment',
            paymentStatus: { $in: ['paid', 'partially_refunded'] },
          },
        ],
      };
    case 'processing':
      return {
        $or: [
          { status: 'processing' },
          {
            status: { $exists: false },
            fulfillmentStatus: 'processing',
            paymentStatus: { $nin: ['expired', 'refunded'] },
          },
        ],
      };
    case 'shipped':
      return {
        $or: [
          { status: 'shipped' },
          {
            status: { $exists: false },
            fulfillmentStatus: 'shipped',
            paymentStatus: { $nin: ['expired', 'refunded'] },
          },
        ],
      };
    case 'delivered':
      return {
        $or: [
          { status: 'delivered' },
          {
            status: { $exists: false },
            fulfillmentStatus: 'delivered',
            paymentStatus: { $nin: ['expired', 'refunded'] },
          },
        ],
      };
    case 'cancelled':
      return {
        $or: [
          { status: 'cancelled' },
          {
            status: { $exists: false },
            $or: [
              { fulfillmentStatus: 'cancelled' },
              { paymentStatus: { $in: ['expired', 'refunded'] } },
            ],
          },
        ],
      };
    default:
      return {};
  }
};

export const ACTIVE_ORDERS_FILTER = Object.freeze({
  $or: [
    { status: { $in: ACTIVE_ORDER_STATUSES } },
    {
      status: { $exists: false },
      fulfillmentStatus: { $nin: ['delivered', 'cancelled'] },
      paymentStatus: { $nin: ['expired', 'refunded'] },
    },
  ],
});

/**
 * MongoDB aggregation expression matching resolveOrderStatus() 1-to-1 so
 * dashboard order counts match the orders list filter for both new and legacy
 * documents, and always sum cleanly to totalOrders.
 */
export const ORDER_EFFECTIVE_STATUS_EXPR = Object.freeze({
  $switch: {
    branches: [
      {
        case: { $in: ['$status', ORDER_STATUSES] },
        then: '$status',
      },
      {
        case: {
          $or: [
            { $eq: ['$fulfillmentStatus', 'cancelled'] },
            { $in: ['$paymentStatus', ['expired', 'refunded']] },
          ],
        },
        then: 'cancelled',
      },
      { case: { $eq: ['$fulfillmentStatus', 'delivered'] }, then: 'delivered' },
      { case: { $eq: ['$fulfillmentStatus', 'shipped'] }, then: 'shipped' },
      { case: { $eq: ['$fulfillmentStatus', 'processing'] }, then: 'processing' },
      {
        case: {
          $and: [
            { $eq: ['$fulfillmentStatus', 'awaiting_payment'] },
            { $in: ['$paymentStatus', ['paid', 'partially_refunded']] },
          ],
        },
        then: 'confirmed',
      },
    ],
    default: 'pending',
  },
});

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
    packOption: { type: String, enum: PACK_OPTIONS, default: 'single', immutable: true },
    packUnits: {
      type: Number,
      default: 1,
      min: 1,
      max: 3,
      validate: Number.isSafeInteger,
      immutable: true,
    },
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

const statusHistorySchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    fromStatus: { type: String, enum: ORDER_STATUSES, required: true },
    toStatus: { type: String, enum: ORDER_STATUSES, required: true },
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
    status: {
      type: String,
      enum: ORDER_STATUSES,
      required: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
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
orderSchema.index({ status: 1, createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);

export default Order;
