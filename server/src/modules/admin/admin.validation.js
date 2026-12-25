import mongoose from 'mongoose';
import { z } from 'zod';
import { ORDER_STATUSES } from '../orders/order.model.js';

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

export const adminOrderListQuerySchema = z.object({
  page: pageFields.page,
  limit: pageFields.limit,
  search: pageFields.search,
  status: z
    .enum(['all', ...ORDER_STATUSES])
    .optional()
    .default('all'),
});

export const adminOrderIdParamSchema = z.object({
  id: objectIdSchema,
});

export const updateOrderStatusSchema = z
  .object({
    status: z.enum([...ORDER_STATUSES]),
  })
  .strict();
