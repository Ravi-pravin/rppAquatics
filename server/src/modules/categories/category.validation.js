import mongoose from 'mongoose';
import { z } from 'zod';
import {
  IMAGE_URL_ERROR_MESSAGE,
  isValidImageUrlOrPath,
} from '../../utils/imageUrlValidation.js';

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
  .max(120, 'Slug must be at most 120 characters')
  .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Slug must contain only lowercase letters, numbers, and hyphens');

const imageSchema = z
  .object({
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
  })
  .nullable();

const categoryFieldsSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, 'Category name must be at least 2 characters')
    .max(100, 'Category name must be at most 100 characters'),
  description: z
    .string()
    .trim()
    .max(1000, 'Category description must be at most 1000 characters'),
  image: imageSchema,
  isActive: z.boolean(),
});

export const createCategorySchema = categoryFieldsSchema.extend({
  description: z
    .string()
    .trim()
    .max(1000, 'Category description must be at most 1000 characters')
    .optional()
    .default(''),
  image: imageSchema.optional().default(null),
  isActive: z.boolean().optional().default(true),
});

export const updateCategorySchema = categoryFieldsSchema
  .partial()
  .extend({
    image: imageSchema.optional(),
  })
  .refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field must be provided for update',
  });

export const categoryIdParamSchema = z.object({
  id: objectIdSchema,
});

export const categorySlugParamSchema = z.object({
  slug: slugSchema,
});

const sortFields = new Set(['createdAt', '-createdAt', 'name', '-name', 'updatedAt', '-updatedAt']);

export const categoryListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  sort: z
    .string()
    .trim()
    .optional()
    .default('name')
    .refine((value) => sortFields.has(value), {
      message: 'Invalid sort value',
    }),
});