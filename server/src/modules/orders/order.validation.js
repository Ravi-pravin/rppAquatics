import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z
  .string()
  .trim()
  .refine((value) => mongoose.isValidObjectId(value), {
    message: 'Must be a valid id',
  });

const idempotencyKeySchema = z
  .string()
  .trim()
  .min(16, 'Idempotency key must be at least 16 characters')
  .max(128, 'Idempotency key must be at most 128 characters')
  .regex(/^[A-Za-z0-9._:-]+$/, 'Idempotency key contains invalid characters');

const shippingAddressSchema = z
  .object({
    recipientName: z.string().trim().min(2).max(100),
    phone: z
      .string()
      .trim()
      .min(7)
      .max(30)
      .regex(/^[+0-9][0-9\s().-]+$/, 'Phone number is invalid'),
    addressLine1: z.string().trim().min(3).max(200),
    addressLine2: z.string().trim().max(200).optional().default(''),
    city: z.string().trim().min(2).max(100),
    state: z.string().trim().min(2).max(100),
    postalCode: z.string().trim().min(2).max(20),
    countryCode: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, 'Country code must be a two-letter ISO code'),
  })
  .strict();

export const createOrderSchema = z
  .object({
    idempotencyKey: idempotencyKeySchema,
    shippingAddress: shippingAddressSchema,
  })
  .strict();

export const orderListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  statusGroup: z.enum(['all', 'in_process', 'delivered', 'cancelled']).optional().default('all'),
});

export const orderIdParamSchema = z.object({
  id: objectIdSchema,
});
