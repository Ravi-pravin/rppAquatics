import mongoose from 'mongoose';
import { z } from 'zod';
import { PACK_OPTIONS } from './packOptions.js';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

const packOptionSchema = z.enum(PACK_OPTIONS);

export const cartProductParamSchema = z.object({
  productId: objectIdSchema,
});

export const addCartItemSchema = z.object({
  productId: objectIdSchema,
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(99, 'Quantity cannot exceed 99').optional().default(1),
  packOption: packOptionSchema.optional().default('single'),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(99, 'Quantity cannot exceed 99'),
  packOption: packOptionSchema.optional(),
});