import mongoose from 'mongoose';
import { z } from 'zod';
import {
  ORDER_FULFILLMENT_STATUSES,
  ORDER_PAYMENT_STATUSES,
} from '../orders/order.model.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

const pageFields = {
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  search: z.string().trim().max(120).optional().default(''),
  status: z.enum(['all', 'active', 'inactive']).optional().default('all'),
};

const productSortFields = new Set([
  'createdAt',
  '-createdAt',
  'updatedAt',
  '-updatedAt',
  'name',
  '-name',
  'price',
  '-price',
]);

const categorySortFields = new Set([
  'createdAt',
  '-createdAt',
  'updatedAt',
  '-updatedAt',
  'name',
  '-name',
]);

const customerSortFields = new Set(['createdAt', '-createdAt', 'name', '-name', 'email', '-email']);

const sortSchema = (fields) =>
  z
    .string()
    .trim()
    .optional()
    .default('-createdAt')
    .refine((value) => fields.has(value), { message: 'Invalid sort value' });

export const adminProductListQuerySchema = z.object({
  ...pageFields,
  category: objectIdSchema.optional(),
  sort: sortSchema(productSortFields),
});

export const adminCategoryListQuerySchema = z.object({
  ...pageFields,
  sort: sortSchema(categorySortFields),
});

export const adminCustomerListQuerySchema = z.object({
  ...pageFields,
  sort: sortSchema(customerSortFields),
});

export const adminCustomerIdParamSchema = z.object({
  id: objectIdSchema,
});

export const updateCustomerStatusSchema = z.object({
  isActive: z.boolean(),
});

export const adminOrderListQuerySchema = z.object({
  page: pageFields.page,
  limit: pageFields.limit,
  search: pageFields.search,
  paymentStatus: z
    .enum(['all', ...ORDER_PAYMENT_STATUSES])
    .optional()
    .default('all'),
  fulfillmentStatus: z
    .enum(['all', ...ORDER_FULFILLMENT_STATUSES])
    .optional()
    .default('all'),
});

export const adminOrderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const updateFulfillmentStatusSchema = z
  .object({
    fulfillmentStatus: z.enum([...ORDER_FULFILLMENT_STATUSES]),
  })
  .strict();

export const requestOrderRefundSchema = z
  .object({
    amountMinor: z.number().int().safe().positive(),
    idempotencyKey: z
      .string()
      .trim()
      .min(16)
      .max(128)
      .regex(/^[A-Za-z0-9._:-]+$/),
    reason: z.string().trim().max(200).optional().default(''),
  })
  .strict();
