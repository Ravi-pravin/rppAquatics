import { asyncHandler } from '../../utils/asyncHandler.js';
import * as stockPurchaseService from './stockPurchase.service.js';

export const createStockPurchase = asyncHandler(async (req, res) => {
  const result = await stockPurchaseService.createStockPurchase(req.user._id, req.body);
  res.status(201).json({
    success: true,
    message: 'Stock purchase recorded successfully',
    data: result,
  });
});

export const listStockPurchases = asyncHandler(async (req, res) => {
  const result = await stockPurchaseService.listStockPurchases(req.query);
  res.status(200).json({
    success: true,
    message: 'Stock purchases retrieved successfully',
    data: result,
  });
});
