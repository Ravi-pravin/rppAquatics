import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { parseMoneyToMinorUnits } from '../../utils/money.js';
import Cart from '../cart/cart.model.js';
import Product from '../products/product.model.js';
import Order from './order.model.js';

export const ORDER_RESERVATION_DURATION_MS = 15 * 60 * 1000;

const toMinorUnits = (amount) => {
  const minorUnits = parseMoneyToMinorUnits(amount);
  if (minorUnits === null) {
    throw new ApiError(409, 'A product price is invalid');
  }
  return minorUnits;
};

const getEffectivePriceMinor = (product) => {
  const priceMinor = toMinorUnits(product.price);
  const discountPriceMinor =
    product.discountPrice === null || product.discountPrice === undefined
      ? null
      : toMinorUnits(product.discountPrice);
  return discountPriceMinor !== null && discountPriceMinor < priceMinor
    ? discountPriceMinor
    : priceMinor;
};

const createOrderNumber = () =>
  `RPP-${Date.now().toString(36).toUpperCase()}-${randomBytes(5).toString('hex').toUpperCase()}`;

const hashRequest = (shippingAddress) =>
  createHash('sha256')
    .update(
      JSON.stringify([
        shippingAddress.recipientName,
        shippingAddress.phone,
        shippingAddress.addressLine1,
        shippingAddress.addressLine2,
        shippingAddress.city,
        shippingAddress.state,
        shippingAddress.postalCode,
        shippingAddress.countryCode,
      ])
    )
    .digest('hex');

export const toOrderResponse = (order) => ({
  id: order._id.toString(),
  orderNumber: order.orderNumber,
  items: order.items.map((item) => ({
    productId: item.product.toString(),
    productName: item.productName,
    sku: item.sku,
    image: item.image
      ? { url: item.image.url, altText: item.image.altText || '' }
      : null,
    quantity: item.quantity,
    unitPriceMinor: item.unitPriceMinor,
    lineTotalMinor: item.lineTotalMinor,
  })),
  currency: order.currency,
  subtotalMinor: order.subtotalMinor,
  shippingMinor: order.shippingMinor,
  taxMinor: order.taxMinor,
  totalMinor: order.totalMinor,
  shippingAddress: {
    recipientName: order.shippingAddress.recipientName,
    phone: order.shippingAddress.phone,
    addressLine1: order.shippingAddress.addressLine1,
    addressLine2: order.shippingAddress.addressLine2 || '',
    city: order.shippingAddress.city,
    state: order.shippingAddress.state,
    postalCode: order.shippingAddress.postalCode,
    countryCode: order.shippingAddress.countryCode,
  },
  paymentStatus: order.paymentStatus,
  fulfillmentStatus: order.fulfillmentStatus,
  reservationExpiresAt: order.reservationExpiresAt,
  createdAt: order.createdAt,
  updatedAt: order.updatedAt,
});

const ensureMatchingIdempotentRequest = (existingOrder, requestHash) => {
  if (existingOrder.requestHash !== requestHash) {
    throw new ApiError(409, 'Idempotency key was already used for a different request');
  }

  return { order: toOrderResponse(existingOrder), replayed: true };
};

const getIdempotentOrder = (userId, idempotencyKey, session) => {
  let query = Order.findOne({ user: userId, idempotencyKey }).select('+idempotencyKey +requestHash');
  if (session) query = query.session(session);
  return query;
};

const ensureValidQuantity = (quantity) => {
  if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) {
    throw new ApiError(409, 'A cart item has an invalid quantity');
  }
};

const ensureAvailableProduct = (product, quantity) => {
  if (!product) {
    throw new ApiError(409, 'A product in your cart is no longer available');
  }
  if (!product.isActive) {
    throw new ApiError(409, `${product.name} is no longer available`);
  }
  if (product.stockQuantity < quantity) {
    throw new ApiError(409, `Insufficient stock for ${product.name}`);
  }
};

export const createOrderFromCart = async (
  userId,
  { idempotencyKey, shippingAddress },
  now = new Date()
) => {
  const requestHash = hashRequest(shippingAddress);
  const existingOrder = await getIdempotentOrder(userId, idempotencyKey);
  if (existingOrder) {
    return ensureMatchingIdempotentRequest(existingOrder, requestHash);
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(
      async () => {
        result = undefined;
        const duplicateOrder = await getIdempotentOrder(userId, idempotencyKey, session);
        if (duplicateOrder) {
          result = ensureMatchingIdempotentRequest(duplicateOrder, requestHash);
          return;
        }

        const cart = await Cart.findOne({ user: userId }).session(session);
        if (!cart?.items?.length) {
          throw new ApiError(400, 'Your cart is empty');
        }

        const seenProductIds = new Set();
        const itemSnapshots = [];
        let subtotalMinor = 0;

        for (const cartItem of cart.items) {
          const productId = cartItem.product.toString();
          if (seenProductIds.has(productId)) {
            throw new ApiError(409, 'Your cart contains duplicate products');
          }
          seenProductIds.add(productId);

          ensureValidQuantity(cartItem.quantity);
          const product = await Product.findById(cartItem.product).session(session);
          ensureAvailableProduct(product, cartItem.quantity);

          const unitPriceMinor = getEffectivePriceMinor(product);
          const lineTotalMinor = unitPriceMinor * cartItem.quantity;
          if (!Number.isSafeInteger(lineTotalMinor)) {
            throw new ApiError(409, 'The order total is outside the supported range');
          }

          const reservation = await Product.updateOne(
            {
              _id: product._id,
              isActive: true,
              stockQuantity: { $gte: cartItem.quantity },
            },
            { $inc: { stockQuantity: -cartItem.quantity } },
            { session }
          );
          if (reservation.modifiedCount !== 1) {
            throw new ApiError(409, `Stock changed while checking out ${product.name}`);
          }

          subtotalMinor += lineTotalMinor;
          if (!Number.isSafeInteger(subtotalMinor)) {
            throw new ApiError(409, 'The order total is outside the supported range');
          }

          itemSnapshots.push({
            product: product._id,
            productName: product.name,
            sku: product.sku,
            image: product.images?.[0]?.url
              ? {
                  url: product.images[0].url,
                  altText: product.images[0].altText || '',
                }
              : null,
            quantity: cartItem.quantity,
            unitPriceMinor,
            lineTotalMinor,
          });
        }

        const shippingMinor = 0;
        const taxMinor = 0;
        const orderDocuments = await Order.create(
          [
            {
              orderNumber: createOrderNumber(),
              user: userId,
              items: itemSnapshots,
              currency: 'INR',
              subtotalMinor,
              shippingMinor,
              taxMinor,
              totalMinor: subtotalMinor + shippingMinor + taxMinor,
              shippingAddress,
              paymentStatus: 'pending',
              fulfillmentStatus: 'awaiting_payment',
              inventoryReservationStatus: 'reserved',
              reservationExpiresAt: new Date(now.getTime() + ORDER_RESERVATION_DURATION_MS),
              idempotencyKey,
              requestHash,
            },
          ],
          { session }
        );

        result = { order: toOrderResponse(orderDocuments[0]), replayed: false };
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );

    return result;
  } catch (error) {
    if (error?.code === 11000) {
      const replayedOrder = await getIdempotentOrder(userId, idempotencyKey);
      if (replayedOrder) {
        return ensureMatchingIdempotentRequest(replayedOrder, requestHash);
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

export const listOrdersForUser = async (userId, { page, limit }) => {
  const skip = (page - 1) * limit;
  const [orders, total] = await Promise.all([
    Order.find({ user: userId }).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    Order.countDocuments({ user: userId }),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    orders: orders.map(toOrderResponse),
    pagination: {
      page,
      limit,
      total,
      totalPages,
      hasNextPage: page < totalPages,
      hasPreviousPage: page > 1,
    },
  };
};

export const getOrderForUser = async (userId, orderId) => {
  const order = await Order.findOne({ _id: orderId, user: userId });
  if (!order) {
    throw new ApiError(404, 'Order not found');
  }
  return toOrderResponse(order);
};

export const releaseExpiredReservation = async (orderId, now = new Date()) => {
  if (!(now instanceof Date) || Number.isNaN(now.getTime())) {
    throw new TypeError('Reservation release time must be a valid Date');
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(
      async () => {
        const order = await Order.findOne({
          _id: orderId,
          inventoryReservationStatus: 'reserved',
          paymentStatus: { $in: ['pending', 'failed'] },
          reservationExpiresAt: { $lte: now },
        }).session(session);

        if (!order) {
          const currentOrder = await Order.findById(orderId).session(session);
          if (!currentOrder) {
            throw new ApiError(404, 'Order not found');
          }
          result = {
            released: false,
            reason:
              currentOrder.inventoryReservationStatus === 'reserved'
                ? 'not_expired'
                : 'already_released',
            order: toOrderResponse(currentOrder),
          };
          return;
        }

        const products = await Product.find({
          _id: { $in: order.items.map((item) => item.product) },
        })
          .select('_id')
          .session(session);
        const foundProductIds = new Set(products.map((product) => product._id.toString()));

        if (order.items.some((item) => !foundProductIds.has(item.product.toString()))) {
          throw new ApiError(
            409,
            'Reservation inventory could not be restored because a product is missing; the reservation remains pending and requires manual reconciliation'
          );
        }

        for (const item of order.items) {
          const restoration = await Product.updateOne(
            { _id: item.product },
            { $inc: { stockQuantity: item.quantity } },
            { session }
          );
          if (restoration.modifiedCount !== 1) {
            throw new ApiError(
              409,
              'Reservation inventory could not be restored; the reservation remains pending and requires manual reconciliation'
            );
          }
        }

        order.inventoryReservationStatus = 'released';
        order.reservationReleasedAt = now;
        order.paymentStatus = 'expired';
        order.fulfillmentStatus = 'cancelled';
        await order.save({ session });

        result = { released: true, reason: 'expired', order: toOrderResponse(order) };
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );

    return result;
  } finally {
    await session.endSession();
  }
};

export const releaseExpiredReservationsBatch = async ({
  now = new Date(),
  limit = 50,
} = {}) => {
  const boundedLimit = Math.min(100, Math.max(1, Math.trunc(limit) || 50));
  const expiredOrders = await Order.find({
    inventoryReservationStatus: 'reserved',
    paymentStatus: { $in: ['pending', 'failed'] },
    reservationExpiresAt: { $lte: now },
  })
    .sort({ reservationExpiresAt: 1, _id: 1 })
    .limit(boundedLimit)
    .select('_id')
    .lean();

  let released = 0;
  const failures = [];

  for (const order of expiredOrders) {
    try {
      const result = await releaseExpiredReservation(order._id, now);
      if (result.released) released += 1;
    } catch (error) {
      failures.push({
        orderId: order._id.toString(),
        statusCode: error?.statusCode || 500,
        message: error?.message || 'Reservation release failed',
      });
    }
  }

  return { checked: expiredOrders.length, released, failures };
};
