import mongoose from 'mongoose';
import { z } from 'zod';

const objectIdSchema = z.string().refine(mongoose.isValidObjectId, {
  message: 'Must be a valid id',
});

export const paymentAttemptSchema = z.object({
  idempotencyKey: z
    .string()
    .trim()
    .min(16)
    .max(128)
    .regex(/^[A-Za-z0-9._:-]+$/),
});

export const verifyPaymentSchema = z
  .object({
    paymentAttemptId: objectIdSchema,
    providerOrderId: z.string().regex(/^order_[A-Za-z0-9]+$/).max(64),
    providerPaymentId: z.string().regex(/^pay_[A-Za-z0-9]+$/).max(64),
    signature: z.string().regex(/^[a-f\d]{64}$/i),
  })
  .strict();

export const paymentOrderIdParamSchema = z.object({
  id: objectIdSchema,
});
