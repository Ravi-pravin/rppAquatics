import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import Product from '../products/product.model.js';
import StockPurchase from '../stockPurchases/stockPurchase.model.js';
import User from '../users/user.model.js';
import Order, {
  ORDER_EFFECTIVE_STATUS_EXPR,
  ORDER_STATUSES,
  buildOrderStatusFilter,
  resolveOrderHistory,
  resolveOrderStatus,
} from '../orders/order.model.js';
import { toOrderResponse } from '../orders/order.service.js';
import * as categoryService from '../categories/category.service.js';
import * as productService from '../products/product.service.js';

const LOW_STOCK_THRESHOLD = 5;
const ATTENTION_PRODUCTS_LIMIT = 10;
const RECENT_PURCHASES_LIMIT = 5;

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const ALLOWED_ORDER_TRANSITIONS = Object.freeze({
  pending: new Set(['confirmed', 'cancelled']),
  confirmed: new Set(['processing', 'cancelled']),
  processing: new Set(['shipped', 'cancelled']),
  shipped: new Set(['delivered', 'cancelled']),
  delivered: new Set(),
  cancelled: new Set(),
});

export const getDashboard = async () => {
  const [inventoryAgg, purchaseAgg, recentPurchases, orderStatusAgg] = await Promise.all([
    Product.aggregate([
      {
        $facet: {
          summary: [
            {
              $group: {
                _id: null,
                totalProducts: { $sum: 1 },
                activeProducts: { $sum: { $cond: ['$isActive', 1, 0] } },
                totalStockUnits: {
                  $sum: { $cond: ['$isActive', '$stockQuantity', 0] },
                },
                outOfStockCount: {
                  $sum: {
                    $cond: [
                      { $and: ['$isActive', { $eq: ['$stockQuantity', 0] }] },
                      1,
                      0,
                    ],
                  },
                },
                lowStockCount: {
                  $sum: {
                    $cond: [
                      {
                        $and: [
                          '$isActive',
                          { $gte: ['$stockQuantity', 1] },
                          { $lte: ['$stockQuantity', LOW_STOCK_THRESHOLD] },
                        ],
                      },
                      1,
                      0,
                    ],
                  },
                },
              },
            },
          ],
          attentionProducts: [
            {
              $match: {
                isActive: true,
                stockQuantity: { $lte: LOW_STOCK_THRESHOLD },
              },
            },
            { $sort: { stockQuantity: 1, name: 1, _id: 1 } },
            { $limit: ATTENTION_PRODUCTS_LIMIT },
            {
              $project: {
                name: 1,
                sku: 1,
                stockQuantity: 1,
              },
            },
          ],
        },
      },
    ]),
    StockPurchase.aggregate([
      {
        $group: {
          _id: null,
          totalPurchases: { $sum: 1 },
          totalUnitsPurchased: { $sum: '$quantity' },
          totalSpendMinor: { $sum: '$totalCostMinor' },
        },
      },
    ]),
    StockPurchase.find({})
      .populate('recordedBy', 'name')
      .sort({ purchaseDate: -1, createdAt: -1, _id: -1 })
      .limit(RECENT_PURCHASES_LIMIT)
      .lean(),
    Order.aggregate([
      {
        $project: {
          effectiveStatus: ORDER_EFFECTIVE_STATUS_EXPR,
        },
      },
      {
        $group: {
          _id: '$effectiveStatus',
          count: { $sum: 1 },
        },
      },
    ]),
  ]);

  const inventorySummary = inventoryAgg[0]?.summary?.[0] || {};
  const attentionProducts = (inventoryAgg[0]?.attentionProducts || []).map((product) => ({
    id: product._id.toString(),
    name: product.name,
    sku: product.sku,
    stockQuantity: product.stockQuantity,
  }));

  const purchaseSummary = purchaseAgg[0] || {};

  const orderCounts = ORDER_STATUSES.reduce((acc, status) => {
    acc[status] = 0;
    return acc;
  }, {});
  for (const row of orderStatusAgg) {
    if (Object.prototype.hasOwnProperty.call(orderCounts, row._id)) {
      orderCounts[row._id] = row.count;
    }
  }
  const totalOrders = ORDER_STATUSES.reduce((sum, status) => sum + orderCounts[status], 0);

  return {
    inventory: {
      totalProducts: inventorySummary.totalProducts || 0,
      activeProducts: inventorySummary.activeProducts || 0,
      totalStockUnits: inventorySummary.totalStockUnits || 0,
      outOfStockCount: inventorySummary.outOfStockCount || 0,
      lowStockCount: inventorySummary.lowStockCount || 0,
      lowStockThreshold: LOW_STOCK_THRESHOLD,
      attentionProducts,
    },
    stockPurchases: {
      totalPurchases: purchaseSummary.totalPurchases || 0,
      totalUnitsPurchased: purchaseSummary.totalUnitsPurchased || 0,
      totalSpendMinor: purchaseSummary.totalSpendMinor || 0,
      recentPurchases: recentPurchases.map((purchase) => ({
        id: purchase._id.toString(),
        productId: purchase.product.toString(),
        productName: purchase.productName,
        sku: purchase.sku,
        supplierName: purchase.supplierName,
        quantity: purchase.quantity,
        currency: purchase.currency,
        unitCostMinor: purchase.unitCostMinor,
        totalCostMinor: purchase.totalCostMinor,
        purchaseDate: purchase.purchaseDate,
        recordedBy: purchase.recordedBy?._id
          ? {
              id: purchase.recordedBy._id.toString(),
              name: purchase.recordedBy.name,
            }
          : null,
      })),
    },
    orders: {
      totalOrders,
      ...orderCounts,
    },
  };
};

export const listProducts = (query) => productService.listAdminProducts(query);

export const listCategories = (query) => categoryService.listAdminCategories(query);

const toAdminOrder = (order) => ({
  ...toOrderResponse(order),
  customer: order.user?._id
    ? {
        id: order.user._id.toString(),
        name: order.user.name,
        email: order.user.email,
      }
    : null,
  statusHistory: resolveOrderHistory(order).map((entry) => ({
    fromStatus: entry.fromStatus,
    toStatus: entry.toStatus,
    changedAt: entry.changedAt,
    actor: entry.actor?._id
      ? {
          id: entry.actor._id.toString(),
          name: entry.actor.name,
        }
      : entry.actor?.toString?.() || null,
  })),
});

export const listOrders = async (query) => {
  const filter = query.status && query.status !== 'all' ? buildOrderStatusFilter(query.status) : {};
  const skip = (query.page - 1) * query.limit;
  let orders;
  let total;

  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), 'i');
    const [result] = await Order.aggregate([
      { $match: filter },
      {
        $lookup: {
          from: User.collection.name,
          localField: 'user',
          foreignField: '_id',
          as: '_matchedUser',
        },
      },
      {
        $match: {
          $or: [
            { orderNumber: search },
            { '_matchedUser.name': search },
            { '_matchedUser.email': search },
          ],
        },
      },
      {
        $facet: {
          orders: [
            { $sort: { createdAt: -1, _id: -1 } },
            { $skip: skip },
            { $limit: query.limit },
            { $project: { _matchedUser: 0 } },
          ],
          pagination: [{ $count: 'total' }],
        },
      },
    ]);
    orders = await Order.populate(result?.orders || [], [
      { path: 'user', select: 'name email' },
      { path: 'statusHistory.actor', select: 'name' },
    ]);
    total = result?.pagination?.[0]?.total || 0;
  } else {
    [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('user', 'name email')
        .populate('statusHistory.actor', 'name')
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(query.limit),
      Order.countDocuments(filter),
    ]);
  }

  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    orders: orders.map(toAdminOrder),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
};

export const getOrder = async (id) => {
  const order = await Order.findById(id)
    .populate('user', 'name email')
    .populate('statusHistory.actor', 'name');
  if (!order) throw new ApiError(404, 'Order not found');
  return toAdminOrder(order);
};

export const updateOrderStatus = async (id, adminId, nextStatus) => {
  const session = await mongoose.startSession();
  let updatedOrder;

  try {
    await session.withTransaction(
      async () => {
        updatedOrder = undefined;
        const current = await Order.findById(id).session(session);
        if (!current) {
          throw new ApiError(404, 'Order not found');
        }

        const currentStatus = resolveOrderStatus(current);
        if (!ALLOWED_ORDER_TRANSITIONS[currentStatus]?.has(nextStatus)) {
          throw new ApiError(409, 'This order status transition is not allowed');
        }

        if (nextStatus === 'cancelled') {
          const productIds = current.items.map((item) => item.product);
          const products = await Product.find({ _id: { $in: productIds } })
            .select('_id')
            .session(session);
          const foundIds = new Set(products.map((product) => product._id.toString()));

          if (current.items.some((item) => !foundIds.has(item.product.toString()))) {
            throw new ApiError(
              409,
              'Order cannot be cancelled automatically because a referenced product no longer exists'
            );
          }

          for (const item of current.items) {
            const unitsToRestore = item.quantity * (Number.isInteger(item.packUnits) && item.packUnits >= 1 ? item.packUnits : 1);
            const restoration = await Product.updateOne(
              { _id: item.product },
              { $inc: { stockQuantity: unitsToRestore } },
              { session }
            );
            if (restoration.modifiedCount !== 1) {
              throw new ApiError(409, 'Order inventory could not be restored during cancellation');
            }
          }
        }

        const changedAt = new Date();
        const optimisticFilter = current._doc?.status
          ? { _id: id, status: current._doc.status }
          : { _id: id, status: { $exists: false } };

        const updated = await Order.findOneAndUpdate(
          optimisticFilter,
          {
            $set: { status: nextStatus },
            $push: {
              statusHistory: {
                actor: adminId,
                fromStatus: currentStatus,
                toStatus: nextStatus,
                changedAt,
              },
            },
          },
          { returnDocument: 'after', runValidators: true, session }
        )
          .populate('user', 'name email')
          .populate('statusHistory.actor', 'name');

        if (!updated) {
          throw new ApiError(409, 'Order changed while the status update was in progress');
        }

        updatedOrder = toAdminOrder(updated);
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );

    return updatedOrder;
  } finally {
    await session.endSession();
  }
};
