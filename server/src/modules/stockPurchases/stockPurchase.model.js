import mongoose from 'mongoose';
import { isMinorUnits } from '../../utils/money.js';

export const STOCK_PURCHASE_CURRENCIES = Object.freeze(['INR']);

const stockPurchaseSchema = new mongoose.Schema(
  {
    product: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: [true, 'Product is required'],
      immutable: true,
      index: true,
    },
    productName: {
      type: String,
      required: [true, 'Product name snapshot is required'],
      trim: true,
      maxlength: 160,
      immutable: true,
    },
    sku: {
      type: String,
      required: [true, 'Product SKU snapshot is required'],
      trim: true,
      maxlength: 64,
      immutable: true,
    },
    supplierName: {
      type: String,
      required: [true, 'Supplier name is required'],
      trim: true,
      minlength: [2, 'Supplier name must be at least 2 characters'],
      maxlength: [160, 'Supplier name must be at most 160 characters'],
      immutable: true,
    },
    quantity: {
      type: Number,
      required: [true, 'Quantity is required'],
      min: [1, 'Quantity must be at least 1'],
      max: [100000, 'Quantity cannot exceed 100000'],
      validate: {
        validator: Number.isSafeInteger,
        message: 'Quantity must be a positive whole number',
      },
      immutable: true,
    },
    currency: {
      type: String,
      enum: STOCK_PURCHASE_CURRENCIES,
      required: true,
      default: 'INR',
      immutable: true,
    },
    unitCostMinor: {
      type: Number,
      required: [true, 'Unit cost is required'],
      min: [0, 'Unit cost cannot be negative'],
      validate: {
        validator: isMinorUnits,
        message: 'Unit cost must be a nonnegative integer in paise',
      },
      immutable: true,
    },
    totalCostMinor: {
      type: Number,
      required: [true, 'Total cost is required'],
      min: [0, 'Total cost cannot be negative'],
      validate: {
        validator: isMinorUnits,
        message: 'Total cost must be a nonnegative integer in paise',
      },
      immutable: true,
    },
    purchaseDate: {
      type: Date,
      required: [true, 'Purchase date is required'],
      immutable: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: [500, 'Notes must be at most 500 characters'],
      default: '',
      immutable: true,
    },
    recordedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Recorded-by admin is required'],
      immutable: true,
    },
  },
  { timestamps: true }
);

stockPurchaseSchema.pre('validate', function () {
  const expectedTotal = this.unitCostMinor * this.quantity;
  if (!isMinorUnits(expectedTotal) || expectedTotal !== this.totalCostMinor) {
    this.invalidate('totalCostMinor', 'Total cost must match unit cost and quantity');
  }
});

stockPurchaseSchema.index({ purchaseDate: -1, createdAt: -1, _id: -1 });
stockPurchaseSchema.index({ product: 1, purchaseDate: -1, createdAt: -1, _id: -1 });

const StockPurchase = mongoose.model('StockPurchase', stockPurchaseSchema);

export default StockPurchase;
