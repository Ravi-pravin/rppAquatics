import { asyncHandler } from '../../utils/asyncHandler.js';
import * as orderService from './order.service.js';

export const createOrder = asyncHandler(async (req, res) => {
  const result = await orderService.createOrderFromCart(req.user._id, req.body);

  res.status(result.replayed ? 200 : 201).json({
    success: true,
    message: result.replayed ? 'Existing order returned' : 'Order created',
    data: { order: result.order },
  });
});

export const listOrders = asyncHandler(async (req, res) => {
  const result = await orderService.listOrdersForUser(req.user._id, req.query);

  res.status(200).json({
    success: true,
    message: 'Orders retrieved successfully',
    data: result,
  });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await orderService.getOrderForUser(req.user._id, req.params.id);

  res.status(200).json({
    success: true,
    message: 'Order retrieved successfully',
    data: { order },
  });
});
