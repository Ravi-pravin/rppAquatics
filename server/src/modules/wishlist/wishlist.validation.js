import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

export const wishlistProductParamSchema = z.object({
  productId: objectIdSchema,
});

export const addWishlistItemSchema = z.object({
  productId: objectIdSchema,
});
