import { z } from 'zod';

const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .refine((value) => Buffer.byteLength(value, 'utf8') <= 72, {
    message: 'Password must be at most 72 bytes',
  });

const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email must be at most 254 characters')
  .email('A valid email address is required');

const phoneSchema = z
  .string()
  .trim()
  .max(30, 'Phone number must be at most 30 characters')
  .refine((value) => value === '' || (value.length >= 7 && /^[0-9+\-()\s]+$/.test(value)), {
    message: 'Phone number must be 7 to 30 digits/characters',
  });

const addressSchema = z.object({
  addressLine1: z
    .string()
    .trim()
    .max(200, 'Address line 1 must be at most 200 characters')
    .optional()
    .default(''),
  addressLine2: z
    .string()
    .trim()
    .max(200, 'Address line 2 must be at most 200 characters')
    .optional()
    .default(''),
  city: z
    .string()
    .trim()
    .max(100, 'City must be at most 100 characters')
    .optional()
    .default(''),
  state: z
    .string()
    .trim()
    .max(100, 'State must be at most 100 characters')
    .optional()
    .default(''),
  postalCode: z
    .string()
    .trim()
    .max(20, 'Postal code must be at most 20 characters')
    .optional()
    .default(''),
  countryCode: z
    .string()
    .trim()
    .toUpperCase()
    .refine((value) => value === '' || /^[A-Z]{2}$/.test(value), {
      message: 'Country code must be a 2-letter ISO code (e.g. IN)',
    })
    .optional()
    .default('IN'),
});

export const registerSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Name must be at least 2 characters')
    .max(80, 'Name must be at most 80 characters'),
  email: emailSchema,
  password: passwordSchema,
  // Captured only so the service can explicitly reject role escalation.
  role: z.enum(['customer', 'admin']).optional(),
});

export const verifyRegistrationOtpSchema = z
  .object({
    email: emailSchema,
    otp: z
      .string()
      .trim()
      .regex(/^\d{6}$/, 'Verification code must be a 6-digit number'),
  })
  .strict();

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
});

export const googleLoginSchema = z
  .object({
    credential: z
      .string()
      .trim()
      .min(10, 'Google sign-in credential is required')
      .max(8192, 'Invalid Google sign-in credential'),
  })
  .strict();

export const updateProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name must be at most 80 characters'),
    email: emailSchema,
    phone: phoneSchema.optional().default(''),
    alternateContact: z
      .string()
      .trim()
      .max(120, 'Alternate contact must be at most 120 characters')
      .optional()
      .default(''),
    address: addressSchema.optional(),
  })
  .strict();
