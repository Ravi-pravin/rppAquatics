import ApiError from '../../utils/ApiError.js';
import Category from '../categories/category.model.js';
import Product from '../products/product.model.js';
import User from '../users/user.model.js';
import Order from '../orders/order.model.js';
import { toOrderResponse } from '../orders/order.service.js';
import PaymentAttempt from '../payments/paymentAttempt.model.js';
import Refund from '../payments/refund.model.js';
import { requestRefundForOrder } from '../payments/payment.service.js';
import * as categoryService from '../categories/category.service.js';
import * as productService from '../products/product.service.js';

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const buildStatusFilter = (status) => {
  if (status === 'all') return {};
  return { isActive: status === 'active' };
};

const toPagination = (page, limit, total) => {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return {
    page,
    limit,
    total,
    totalPages,
    hasNextPage: page < totalPages,
    hasPreviousPage: page > 1,
  };
};

export const getDashboard = async () => {
  const [
    totalProducts,
    activeProducts,
    totalCategories,
    activeCategories,
    totalCustomers,
    activeCustomers,
    totalOrders,
    pendingPaymentOrders,
    paidOrders,
    processingOrders,
  ] = await Promise.all([
    Product.countDocuments({}),
    Product.countDocuments({ isActive: true }),
    Category.countDocuments({}),
    Category.countDocuments({ isActive: true }),
    User.countDocuments({ role: 'customer' }),
    User.countDocuments({ role: 'customer', isActive: true }),
    Order.countDocuments({}),
    Order.countDocuments({ paymentStatus: { $in: ['pending', 'failed'] } }),
    Order.countDocuments({ paymentStatus: 'paid' }),
    Order.countDocuments({ fulfillmentStatus: 'processing' }),
  ]);

  return {
    metrics: {
      totalProducts,
      activeProducts,
      totalCategories,
      activeCategories,
      totalCustomers,
      activeCustomers,
      totalOrders,
      pendingPaymentOrders,
      paidOrders,
      processingOrders,
    },
  };
};

export const listProducts = (query) => productService.listAdminProducts(query);

export const listCategories = (query) => categoryService.listAdminCategories(query);

export const listCustomers = async (query) => {
  const filter = { role: 'customer', ...buildStatusFilter(query.status) };
  if (query.search) {
    const search = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ name: search }, { email: search }];
  }

  const skip = (query.page - 1) * query.limit;
  const [customers, total] = await Promise.all([
    User.find(filter)
      .select('name email role isActive createdAt updatedAt')
      .sort(query.sort)
      .skip(skip)
      .limit(query.limit),
    User.countDocuments(filter),
  ]);

  return {
    customers: customers.map((customer) => customer.toSafeObject()),
    pagination: toPagination(query.page, query.limit, total),
  };
};

export const getCustomer = async (id) => {
  const customer = await User.findOne({ _id: id, role: 'customer' }).select(
    'name email role isActive createdAt updatedAt'
  );
  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }
  return customer.toSafeObject();
};

export const updateCustomerStatus = async (id, { isActive }) => {
  const customer = await User.findOneAndUpdate(
    { _id: id, role: 'customer' },
    { $set: { isActive } },
    { returnDocument: 'after', runValidators: true }
  ).select('name email role isActive createdAt updatedAt');

  if (!customer) {
    throw new ApiError(404, 'Customer not found');
  }
  return customer.toSafeObject();
};

const toAdminOrder = (order) => ({
  ...toOrderResponse(order),
  customer: order.user?._id
    ? {
        id: order.user._id.toString(),
        name: order.user.name,
        email: order.user.email,
      }
    : null,
  fulfillmentHistory: (order.fulfillmentHistory || []).map((entry) => ({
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

const withPaymentReconciliation = async (order) => {
  const [paymentIssues, refunds, capturedAttempt] = await Promise.all([
    PaymentAttempt.find({
      order: order._id,
      reconciliationRequired: true,
    })
      .select('status failureCode createdAt')
      .sort({ createdAt: -1 })
      .lean(),
    Refund.find({ order: order._id })
      .populate('requestedBy', 'name')
      .sort({ createdAt: -1 })
      .lean(),
    PaymentAttempt.findOne({
      order: order._id,
      status: 'captured',
      verifiedAt: { $ne: null },
    })
      .select('amountMinor refundedAmountMinor pendingRefundAmountMinor')
      .lean(),
  ]);
  const refundedAmountMinor = capturedAttempt?.refundedAmountMinor || 0;
  const pendingRefundAmountMinor = capturedAttempt?.pendingRefundAmountMinor || 0;
  return {
    ...toAdminOrder(order),
    paymentReconciliationRequired: paymentIssues.length > 0,
    paymentIssues: paymentIssues.map((issue) => ({
      status: issue.status,
      issue: issue.failureCode || 'payment_requires_review',
      createdAt: issue.createdAt,
    })),
    refunds: refunds.map((refund) => ({
      id: refund._id.toString(),
      amountMinor: refund.amountMinor,
      currency: refund.currency,
      reason: refund.reason,
      status: refund.status,
      failureCode: refund.failureCode,
      createdAt: refund.createdAt,
      updatedAt: refund.updatedAt,
      processedAt: refund.processedAt,
      requestedBy: refund.requestedBy
        ? { id: refund.requestedBy._id.toString(), name: refund.requestedBy.name }
        : null,
    })),
    refundReconciliationRequired: refunds.some(
      (refund) => refund.status === 'manual_reconciliation'
    ),
    refundBalance: capturedAttempt
      ? {
          capturedAmountMinor: capturedAttempt.amountMinor,
          refundedAmountMinor,
          pendingRefundAmountMinor,
          refundableAmountMinor: Math.max(
            0,
            capturedAttempt.amountMinor - refundedAmountMinor - pendingRefundAmountMinor
          ),
        }
      : null,
  };
};

export const listOrders = async (query) => {
  const filter = {};
  if (query.paymentStatus !== 'all') filter.paymentStatus = query.paymentStatus;
  if (query.fulfillmentStatus !== 'all') {
    filter.fulfillmentStatus = query.fulfillmentStatus;
  }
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
      { path: 'fulfillmentHistory.actor', select: 'name' },
    ]);
    total = result?.pagination?.[0]?.total || 0;
  } else {
    [orders, total] = await Promise.all([
      Order.find(filter)
        .populate('user', 'name email')
        .populate('fulfillmentHistory.actor', 'name')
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
    .populate('fulfillmentHistory.actor', 'name');
  if (!order) throw new ApiError(404, 'Order not found');
  return withPaymentReconciliation(order);
};

const NEXT_FULFILLMENT_STATUS = Object.freeze({
  awaiting_payment: new Set(['processing']),
  processing: new Set(['shipped']),
  shipped: new Set(['delivered']),
  delivered: new Set(),
  cancelled: new Set(),
});

export const updateOrderFulfillment = async (id, adminId, nextStatus) => {
  const current = await Order.findById(id);
  if (!current) throw new ApiError(404, 'Order not found');
  if (
    !['paid', 'partially_refunded'].includes(current.paymentStatus) ||
    !NEXT_FULFILLMENT_STATUS[current.fulfillmentStatus]?.has(nextStatus)
  ) {
    throw new ApiError(409, 'This fulfillment status transition is not allowed');
  }

  const changedAt = new Date();
  const updated = await Order.findOneAndUpdate(
    {
      _id: id,
      paymentStatus: { $in: ['paid', 'partially_refunded'] },
      fulfillmentStatus: current.fulfillmentStatus,
    },
    {
      $set: { fulfillmentStatus: nextStatus },
      $push: {
        fulfillmentHistory: {
          actor: adminId,
          fromStatus: current.fulfillmentStatus,
          toStatus: nextStatus,
          changedAt,
        },
      },
    },
    { returnDocument: 'after', runValidators: true }
  )
    .populate('user', 'name email')
    .populate('fulfillmentHistory.actor', 'name');

  if (!updated) {
    throw new ApiError(409, 'Order changed while the fulfillment update was in progress');
  }
  return withPaymentReconciliation(updated);
};

export const requestOrderRefund = async (id, adminId, refundInput) => {
  const refund = await requestRefundForOrder(adminId, id, refundInput);
  const order = await getOrder(id);
  return { refund, order };
};
