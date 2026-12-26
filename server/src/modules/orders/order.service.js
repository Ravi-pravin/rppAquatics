import { createHash, randomBytes } from 'node:crypto';
import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { parseMoneyToMinorUnits } from '../../utils/money.js';
import Cart from '../cart/cart.model.js';
import {
  getPackLabel,
  getPackUnits,
  isFishProduct,
  normalizePackOption,
} from '../cart/packOptions.js';
import Product from '../products/product.model.js';
import Order, {
  ACTIVE_ORDERS_FILTER,
  ORDER_EFFECTIVE_STATUS_EXPR,
  buildOrderStatusFilter,
  resolveOrderStatus,
} from './order.model.js';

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
  items: order.items.map((item) => {
    const packOption = normalizePackOption(item.packOption);
    const packUnits = Number.isInteger(item.packUnits) && item.packUnits >= 1 ? item.packUnits : getPackUnits(packOption);
    return {
      productId: item.product.toString(),
      productName: item.productName,
      sku: item.sku,
      packOption,
      packUnits,
      packLabel: getPackLabel(packOption),
      image: item.image
        ? { url: item.image.url, altText: item.image.altText || '' }
        : null,
      quantity: item.quantity,
      unitPriceMinor: item.unitPriceMinor,
      lineTotalMinor: item.lineTotalMinor,
    };
  }),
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
  status: resolveOrderStatus(order),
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

const ensureAvailableProduct = (product, requiredStock) => {
  if (!product) {
    throw new ApiError(409, 'A product in your cart is no longer available');
  }
  if (!product.isActive) {
    throw new ApiError(409, `${product.name} is no longer available`);
  }
  if (product.stockQuantity < requiredStock) {
    throw new ApiError(409, `Insufficient stock for ${product.name}`);
  }
};

export const createOrderFromCart = async (
  userId,
  { idempotencyKey, shippingAddress }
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
          const product = await Product.findById(cartItem.product)
            .populate('category', 'slug')
            .session(session);
          const packOption = normalizePackOption(cartItem.packOption);
          if (packOption !== 'single' && !isFishProduct(product)) {
            throw new ApiError(409, `Invalid pack option for ${product?.name || 'product'}`);
          }
          const packUnits = getPackUnits(packOption);
          const requiredStock = cartItem.quantity * packUnits;
          ensureAvailableProduct(product, requiredStock);

          const baseUnitPriceMinor = getEffectivePriceMinor(product);
          const unitPriceMinor = baseUnitPriceMinor * packUnits;
          const lineTotalMinor = unitPriceMinor * cartItem.quantity;
          if (!Number.isSafeInteger(unitPriceMinor) || !Number.isSafeInteger(lineTotalMinor)) {
            throw new ApiError(409, 'The order total is outside the supported range');
          }

          const stockUpdate = await Product.updateOne(
            {
              _id: product._id,
              isActive: true,
              stockQuantity: { $gte: requiredStock },
            },
            { $inc: { stockQuantity: -requiredStock } },
            { session }
          );
          if (stockUpdate.modifiedCount !== 1) {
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
            packOption,
            packUnits,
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
              status: 'pending',
              idempotencyKey,
              requestHash,
            },
          ],
          { session }
        );

        await Cart.updateOne(
          { _id: cart._id },
          { $set: { items: [] } },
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

const buildUserOrderFilter = (userId, statusGroup) => {
  if (statusGroup === 'in_process') {
    return { $and: [{ user: userId }, ACTIVE_ORDERS_FILTER] };
  }
  if (statusGroup === 'delivered') {
    return { $and: [{ user: userId }, buildOrderStatusFilter('delivered')] };
  }
  if (statusGroup === 'cancelled') {
    return { $and: [{ user: userId }, buildOrderStatusFilter('cancelled')] };
  }
  return { user: userId };
};

export const listOrdersForUser = async (userId, { page, limit, statusGroup = 'all' }) => {
  const skip = (page - 1) * limit;
  const filter = buildUserOrderFilter(userId, statusGroup);
  const [orders, total, statusBuckets] = await Promise.all([
    Order.find(filter).sort({ createdAt: -1, _id: -1 }).skip(skip).limit(limit),
    Order.countDocuments(filter),
    Order.aggregate([
      { $match: { user: userId } },
      { $project: { effectiveStatus: ORDER_EFFECTIVE_STATUS_EXPR } },
      { $group: { _id: '$effectiveStatus', count: { $sum: 1 } } },
    ]),
  ]);

  const counts = {
    all: 0,
    in_process: 0,
    delivered: 0,
    cancelled: 0,
  };
  for (const bucket of statusBuckets) {
    const count = bucket.count || 0;
    counts.all += count;
    if (bucket._id === 'delivered') {
      counts.delivered += count;
    } else if (bucket._id === 'cancelled') {
      counts.cancelled += count;
    } else {
      counts.in_process += count;
    }
  }

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    orders: orders.map(toOrderResponse),
    counts,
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
