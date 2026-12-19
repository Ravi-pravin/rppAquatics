import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

export const cartProductParamSchema = z.object({
  productId: objectIdSchema,
});

export const addCartItemSchema = z.object({
  productId: objectIdSchema,
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(99, 'Quantity cannot exceed 99').optional().default(1),
});

export const updateCartItemSchema = z.object({
  quantity: z.coerce.number().int('Quantity must be a whole number').min(1, 'Quantity must be at least 1').max(99, 'Quantity cannot exceed 99'),
});