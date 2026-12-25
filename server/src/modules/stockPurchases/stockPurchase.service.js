import mongoose from 'mongoose';
import ApiError from '../../utils/ApiError.js';
import { parseMoneyToMinorUnits } from '../../utils/money.js';
import Product from '../products/product.model.js';
import StockPurchase from './stockPurchase.model.js';
import { parsePurchaseDate } from './stockPurchase.validation.js';

export const toStockPurchaseResponse = (purchase) => ({
  id: purchase._id.toString(),
  productId: purchase.product?._id
    ? purchase.product._id.toString()
    : purchase.product.toString(),
  productName: purchase.productName,
  sku: purchase.sku,
  product: purchase.product?._id
    ? {
        id: purchase.product._id.toString(),
        name: purchase.product.name,
        sku: purchase.product.sku,
        stockQuantity: purchase.product.stockQuantity,
        isActive: purchase.product.isActive,
      }
    : null,
  supplierName: purchase.supplierName,
  quantity: purchase.quantity,
  currency: purchase.currency,
  unitCostMinor: purchase.unitCostMinor,
  totalCostMinor: purchase.totalCostMinor,
  purchaseDate: purchase.purchaseDate,
  notes: purchase.notes || '',
  recordedBy: purchase.recordedBy?._id
    ? {
        id: purchase.recordedBy._id.toString(),
        name: purchase.recordedBy.name,
      }
    : purchase.recordedBy?.toString?.() || null,
  createdAt: purchase.createdAt,
});

export const createStockPurchase = async (
  adminId,
  { productId, supplierName, quantity, unitCost, purchaseDate, notes = '' },
  now = new Date()
) => {
  const parsedDate = parsePurchaseDate(purchaseDate);
  if (!parsedDate) {
    throw new ApiError(400, 'Purchase date must be a valid date');
  }
  if (parsedDate.getTime() > now.getTime()) {
    throw new ApiError(400, 'Purchase date cannot be in the future');
  }

  const unitCostMinor = parseMoneyToMinorUnits(unitCost);
  if (unitCostMinor === null) {
    throw new ApiError(400, 'Unit cost must be a nonnegative INR amount with at most two decimal places');
  }

  const totalCostMinor = unitCostMinor * quantity;
  if (!Number.isSafeInteger(totalCostMinor)) {
    throw new ApiError(400, 'Total purchase cost is outside the supported range');
  }

  const session = await mongoose.startSession();
  let result;

  try {
    await session.withTransaction(
      async () => {
        result = undefined;
        const product = await Product.findById(productId).session(session);
        if (!product) {
          throw new ApiError(404, 'Product not found');
        }
        if (!product.isActive) {
          throw new ApiError(409, 'Cannot record a stock purchase for an inactive product');
        }

        const updatedProduct = await Product.findOneAndUpdate(
          { _id: product._id, isActive: true },
          { $inc: { stockQuantity: quantity } },
          { returnDocument: 'after', session }
        );
        if (!updatedProduct) {
          throw new ApiError(409, 'Product is no longer active or available');
        }

        const [createdPurchase] = await StockPurchase.create(
          [
            {
              product: product._id,
              productName: product.name,
              sku: product.sku,
              supplierName,
              quantity,
              currency: 'INR',
              unitCostMinor,
              totalCostMinor,
              purchaseDate: parsedDate,
              notes,
              recordedBy: adminId,
            },
          ],
          { session }
        );

        await createdPurchase.populate([
          { path: 'product', select: 'name sku stockQuantity isActive' },
          { path: 'recordedBy', select: 'name' },
        ]);

        result = {
          stockPurchase: toStockPurchaseResponse(createdPurchase),
          product: {
            id: updatedProduct._id.toString(),
            name: updatedProduct.name,
            sku: updatedProduct.sku,
            stockQuantity: updatedProduct.stockQuantity,
          },
        };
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

export const listStockPurchases = async ({ page, limit, product }) => {
  const filter = {};
  if (product) {
    filter.product = product;
  }

  const skip = (page - 1) * limit;
  const [purchases, total] = await Promise.all([
    StockPurchase.find(filter)
      .populate('product', 'name sku stockQuantity isActive')
      .populate('recordedBy', 'name')
      .sort({ purchaseDate: -1, createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit),
    StockPurchase.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  return {
    stockPurchases: purchases.map(toStockPurchaseResponse),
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
