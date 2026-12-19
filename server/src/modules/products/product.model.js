import mongoose from 'mongoose';
import { isValidMoney, parseMoneyToMinorUnits } from '../../utils/money.js';

export const PRODUCT_STATUSES = Object.freeze(['active', 'inactive']);

const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

const imageSchema = new mongoose.Schema(
  {
    url: {
      type: String,
      required: [true, 'Image URL is required'],
      trim: true,
      maxlength: [2048, 'Image URL must be at most 2048 characters'],
    },
    altText: {
      type: String,
      trim: true,
      maxlength: [120, 'Image alt text must be at most 120 characters'],
      default: '',
    },
  },
  { _id: false }
);

const productSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Product name is required'],
      trim: true,
      minlength: [2, 'Product name must be at least 2 characters'],
      maxlength: [160, 'Product name must be at most 160 characters'],
    },
    slug: {
      type: String,
      required: [true, 'Product slug is required'],
      trim: true,
      lowercase: true,
      minlength: [2, 'Product slug must be at least 2 characters'],
      maxlength: [180, 'Product slug must be at most 180 characters'],
      match: [slugPattern, 'Product slug must contain only lowercase letters, numbers, and hyphens'],
    },
    description: {
      type: String,
      required: [true, 'Product description is required'],
      trim: true,
      minlength: [10, 'Product description must be at least 10 characters'],
      maxlength: [5000, 'Product description must be at most 5000 characters'],
    },
    sku: {
      type: String,
      required: [true, 'SKU is required'],
      trim: true,
      uppercase: true,
      minlength: [2, 'SKU must be at least 2 characters'],
      maxlength: [64, 'SKU must be at most 64 characters'],
    },
    price: {
      type: Number,
      required: [true, 'Price is required'],
      min: [0, 'Price cannot be negative'],
      validate: {
        validator: isValidMoney,
        message: 'Price must be INR with at most two decimal places',
      },
    },
    discountPrice: {
      type: Number,
      min: [0, 'Discount price cannot be negative'],
      default: null,
      validate: {
        validator(value) {
          if (value === null || value === undefined) {
            return true;
          }

          const discountMinor = parseMoneyToMinorUnits(value);
          const currentPrice =
            this.price ?? (typeof this.get === 'function' ? this.get('price') : undefined);
          const priceMinor =
            currentPrice === undefined ? null : parseMoneyToMinorUnits(currentPrice);

          return (
            discountMinor !== null &&
            (priceMinor === null || discountMinor < priceMinor)
          );
        },
        message: 'Discount price must be less than price',
      },
    },
    category: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Category',
      default: null,
    },
    images: {
      type: [imageSchema],
      default: [],
      validate: {
        validator(value) {
          return Array.isArray(value) && value.length <= 10;
        },
        message: 'A product can have at most 10 images',
      },
    },
    stockQuantity: {
      type: Number,
      required: [true, 'Stock quantity is required'],
      min: [0, 'Stock quantity cannot be negative'],
      validate: {
        validator: Number.isInteger,
        message: 'Stock quantity must be a whole number',
      },
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    isFeatured: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

productSchema.index({ slug: 1 }, { unique: true });
productSchema.index({ sku: 1 }, { unique: true });
productSchema.index({ isActive: 1, createdAt: -1 });
productSchema.index({ category: 1, isActive: 1, createdAt: -1 });
productSchema.index({ isFeatured: 1, isActive: 1, createdAt: -1 });
productSchema.index({ name: 'text', description: 'text', sku: 'text' });

productSchema.methods.toPublicObject = function toPublicObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    slug: this.slug,
    description: this.description,
    sku: this.sku,
    price: this.price,
    discountPrice: this.discountPrice ?? null,
    category: this.category
      ? typeof this.category === 'object' && this.category._id && typeof this.category.name === 'string'
        ? {
            id: this.category._id.toString(),
            name: this.category.name,
            slug: this.category.slug,
          }
        : this.category.toString()
      : null,
    images: (this.images || []).map((image) => ({
      url: image.url,
      altText: image.altText || '',
    })),
    stockQuantity: this.stockQuantity,
    inStock: this.stockQuantity > 0,
    isActive: this.isActive,
    isFeatured: this.isFeatured,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  };
};

productSchema.set('toJSON', {
  virtuals: false,
  transform: (_document, returnedObject) => {
    returnedObject.id = returnedObject._id?.toString();
    delete returnedObject._id;
    delete returnedObject.__v;
    return returnedObject;
  },
});

const Product = mongoose.model('Product', productSchema);

export default Product;
