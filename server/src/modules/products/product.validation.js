import mongoose from 'mongoose';
import { z } from 'zod';
import {
  isValidMoney,
  minorUnitsToNumber,
  parseMoneyDecimalTokenToMinorUnits,
  parseMoneyToMinorUnits,
} from '../../utils/money.js';
import { readRawJsonObjectProperties } from '../../utils/rawJsonProperties.js';
import {
  IMAGE_URL_ERROR_MESSAGE,
  isValidImageUrlOrPath,
} from '../../utils/imageUrlValidation.js';

const PRODUCT_MONEY_FIELDS = ['price', 'discountPrice'];
const productMoneyMessages = {
  price: 'Price must be a nonnegative INR amount with at most two decimal places',
  discountPrice: 'Discount price must be a nonnegative INR amount with at most two decimal places',
};

export const validateProductMoneyTokens = (req, res, next) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return next();
  }

  const rawValues = readRawJsonObjectProperties(req.rawJsonBody, PRODUCT_MONEY_FIELDS);
  const errors = [];

  for (const field of PRODUCT_MONEY_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(req.body, field)) continue;
    if (field === 'discountPrice' && req.body[field] === null && rawValues[field] === 'null') {
      continue;
    }

    const minorUnits = parseMoneyDecimalTokenToMinorUnits(rawValues[field]);
    if (minorUnits === null) {
      errors.push({ field, message: productMoneyMessages[field] });
      continue;
    }

    try {
      req.body[field] = minorUnitsToNumber(minorUnits);
    } catch (error) {
      if (!(error instanceof RangeError)) throw error;
      errors.push({ field, message: productMoneyMessages[field] });
    }
  }

  if (errors.length > 0) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors,
    });
  }

  return next();
};

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

const slugSchema = z
  .string()
  .trim()
  .min(2, 'Slug must be at least 2 characters')
  .max(180, 'Slug must be at most 180 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain only lowercase letters, numbers, and hyphens');

const imageSchema = z.object({
  url: z
    .string()
    .trim()
    .max(2048, 'Image URL must be at most 2048 characters')
    .refine(isValidImageUrlOrPath, IMAGE_URL_ERROR_MESSAGE),
  altText: z
    .string()
    .trim()
    .max(120, 'Image alt text must be at most 120 characters')
    .optional()
    .default(''),
});

const priceSchema = z
  .number()
  .finite()
  .min(0, 'Price cannot be negative')
  .refine(isValidMoney, 'Price must be INR with at most two decimal places');
const discountPriceSchema = z
  .number()
  .finite()
  .min(0, 'Discount price cannot be negative')
  .refine(isValidMoney, 'Discount price must be INR with at most two decimal places')
  .nullable();
const stockQuantitySchema = z.number().int('Stock quantity must be a whole number').min(0, 'Stock quantity cannot be negative');

const productFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Product name must be at least 2 characters')
    .max(160, 'Product name must be at most 160 characters'),
  description: z
    .string()
    .trim()
    .min(10, 'Product description must be at least 10 characters')
    .max(5000, 'Product description must be at most 5000 characters'),
  sku: z
    .string()
    .trim()
    .min(2, 'SKU must be at least 2 characters')
    .max(64, 'SKU must be at most 64 characters'),
  price: priceSchema,
  discountPrice: discountPriceSchema.optional(),
  category: objectIdSchema.nullable().optional(),
  images: z.array(imageSchema).max(10, 'A product can have at most 10 images'),
  stockQuantity: stockQuantitySchema,
  isActive: z.boolean(),
  isFeatured: z.boolean(),
  slug: slugSchema.optional(),
});

const withDiscountRule = (schema) =>
  schema.superRefine((value, ctx) => {
    const priceMinor =
      value.price === undefined ? null : parseMoneyToMinorUnits(value.price);
    const discountMinor =
      value.discountPrice === null || value.discountPrice === undefined
        ? null
        : parseMoneyToMinorUnits(value.discountPrice);

    if (priceMinor !== null && discountMinor !== null && discountMinor >= priceMinor) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['discountPrice'],
        message: 'Discount price must be less than price',
      });
    }
  });

export const createProductSchema = withDiscountRule(
  productFieldsSchema.extend({
    images: z.array(imageSchema).max(10, 'A product can have at most 10 images').optional().default([]),
    isActive: z.boolean().optional().default(true),
    isFeatured: z.boolean().optional().default(false),
    discountPrice: discountPriceSchema.nullable().optional(),
    category: objectIdSchema.nullable().optional(),
  })
);

export const updateProductSchema = withDiscountRule(
  productFieldsSchema
    .omit({ slug: true })
    .partial()
    .extend({
      discountPrice: discountPriceSchema.nullable().optional(),
      category: objectIdSchema.nullable().optional(),
      expectedStockQuantity: stockQuantitySchema.optional(),
    })
    .refine((value) => Object.keys(value).length > 0, {
      message: 'At least one field must be provided for update',
    })
    .superRefine((value, ctx) => {
      if (value.stockQuantity !== undefined && value.expectedStockQuantity === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expectedStockQuantity'],
          message: 'Expected stock quantity is required when changing stock',
        });
      }

      if (value.stockQuantity === undefined && value.expectedStockQuantity !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['expectedStockQuantity'],
          message: 'Expected stock quantity requires a stock update',
        });
      }
    })
);

export const productIdParamSchema = z.object({
  id: objectIdSchema,
});

export const productSlugParamSchema = z.object({
  slug: slugSchema,
});

const sortFields = new Set([
  'createdAt',
  '-createdAt',
  'price',
  '-price',
  'name',
  '-name',
  'updatedAt',
  '-updatedAt',
]);

const singleCategoryTokenSchema = z.union([objectIdSchema, slugSchema]);

const categoryFilterSchema = z
  .string()
  .trim()
  .min(1)
  .transform((value) =>
    value
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean)
  )
  .refine((tokens) => tokens.length >= 1 && tokens.length <= 20, {
    message: 'Category filter must contain between 1 and 20 categories',
  })
  .refine(
    (tokens) => tokens.every((token) => singleCategoryTokenSchema.safeParse(token).success),
    {
      message: 'Category filter contains an invalid category identifier',
    }
  )
  .transform((tokens) => Array.from(new Set(tokens)).join(','));

export const productListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).optional().default(1),
    limit: z.coerce.number().int().min(1).max(50).optional().default(12),
    search: z.string().trim().max(120).optional().default(''),
    category: categoryFilterSchema.optional(),
    featured: z.enum(['true', 'false']).optional(),
    inStock: z.enum(['true', 'false']).optional(),
    minPrice: z.coerce
      .number()
      .min(0)
      .refine(isValidMoney, 'Minimum price must have at most two decimal places')
      .optional(),
    maxPrice: z.coerce
      .number()
      .min(0)
      .refine(isValidMoney, 'Maximum price must have at most two decimal places')
      .optional(),
    sort: z
      .string()
      .trim()
      .optional()
      .default('-createdAt')
      .refine((value) => sortFields.has(value), {
        message: 'Invalid sort value',
      }),
  })
  .superRefine((value, ctx) => {
    if (value.minPrice !== undefined && value.maxPrice !== undefined && value.minPrice > value.maxPrice) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['minPrice'],
        message: 'minPrice cannot be greater than maxPrice',
      });
    }
  });
