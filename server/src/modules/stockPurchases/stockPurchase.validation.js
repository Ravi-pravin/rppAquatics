import mongoose from 'mongoose';
import { z } from 'zod';
import {
  isValidMoney,
  minorUnitsToNumber,
  parseMoneyDecimalTokenToMinorUnits,
} from '../../utils/money.js';
import { readRawJsonObjectProperties } from '../../utils/rawJsonProperties.js';

const UNIT_COST_MESSAGE =
  'Unit cost must be a nonnegative INR amount with at most two decimal places';

export const validateStockPurchaseMoneyToken = (req, res, next) => {
  if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
    return next();
  }

  if (!Object.prototype.hasOwnProperty.call(req.body, 'unitCost')) {
    return next();
  }

  const rawValues = readRawJsonObjectProperties(req.rawJsonBody, ['unitCost']);
  const minorUnits = parseMoneyDecimalTokenToMinorUnits(rawValues.unitCost);
  if (minorUnits === null) {
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'unitCost', message: UNIT_COST_MESSAGE }],
    });
  }

  try {
    req.body.unitCost = minorUnitsToNumber(minorUnits);
  } catch (error) {
    if (!(error instanceof RangeError)) throw error;
    return res.status(400).json({
      success: false,
      message: 'Validation failed',
      errors: [{ field: 'unitCost', message: UNIT_COST_MESSAGE }],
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

const DATE_ONLY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

export const parsePurchaseDate = (value) => {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const dateOnlyMatch = DATE_ONLY_PATTERN.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    if (
      parsed.getUTCFullYear() !== year ||
      parsed.getUTCMonth() !== month - 1 ||
      parsed.getUTCDate() !== day
    ) {
      return null;
    }
    return parsed;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) {
    return null;
  }
  return parsed;
};

export const createStockPurchaseSchema = z
  .object({
    productId: objectIdSchema,
    supplierName: z
      .string()
      .trim()
      .min(2, 'Supplier name must be at least 2 characters')
      .max(160, 'Supplier name must be at most 160 characters'),
    quantity: z
      .number({ message: 'Quantity must be a positive whole number' })
      .int('Quantity must be a positive whole number')
      .min(1, 'Quantity must be at least 1')
      .max(100000, 'Quantity cannot exceed 100000'),
    unitCost: z
      .number({ message: UNIT_COST_MESSAGE })
      .finite(UNIT_COST_MESSAGE)
      .min(0, 'Unit cost cannot be negative')
      .refine(isValidMoney, UNIT_COST_MESSAGE),
    purchaseDate: z
      .string()
      .trim()
      .min(1, 'Purchase date is required')
      .refine((value) => parsePurchaseDate(value) !== null, {
        message: 'Purchase date must be a valid date',
      })
      .refine((value) => {
        const parsed = parsePurchaseDate(value);
        return parsed !== null && parsed.getTime() <= Date.now();
      }, {
        message: 'Purchase date cannot be in the future',
      }),
    notes: z
      .string()
      .trim()
      .max(500, 'Notes must be at most 500 characters')
      .optional()
      .default(''),
  })
  .strict();

export const listStockPurchasesQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional().default(1),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  product: objectIdSchema.optional(),
});
