import { asyncHandler } from '../../utils/asyncHandler.js';
import * as adminService from './admin.service.js';

export const getDashboard = asyncHandler(async (_req, res) => {
  const dashboard = await adminService.getDashboard();
  res.status(200).json({
    success: true,
    message: 'Admin dashboard retrieved successfully',
    data: dashboard,
  });
});

export const listProducts = asyncHandler(async (req, res) => {
  const result = await adminService.listProducts(req.query);
  res.status(200).json({
    success: true,
    message: 'Admin products retrieved successfully',
    data: result,
  });
});

export const listCategories = asyncHandler(async (req, res) => {
  const result = await adminService.listCategories(req.query);
  res.status(200).json({
    success: true,
    message: 'Admin categories retrieved successfully',
    data: result,
  });
});

export const listOrders = asyncHandler(async (req, res) => {
  const result = await adminService.listOrders(req.query);
  res.status(200).json({
    success: true,
    message: 'Admin orders retrieved successfully',
    data: result,
  });
});

export const getOrder = asyncHandler(async (req, res) => {
  const order = await adminService.getOrder(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Admin order retrieved successfully',
    data: { order },
  });
});

export const updateOrderStatus = asyncHandler(async (req, res) => {
  const order = await adminService.updateOrderStatus(
    req.params.id,
    req.user._id,
    req.body.status
  );
  res.status(200).json({
    success: true,
    message: 'Order status updated successfully',
    data: { order },
  });
});
