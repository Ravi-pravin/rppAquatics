import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate, validateParams } from '../../middlewares/validate.js';
import { createPayment, verifyPayment } from './payment.controller.js';
import {
  paymentAttemptSchema,
  paymentOrderIdParamSchema,
  verifyPaymentSchema,
} from './payment.validation.js';

const router = Router();

router.use(authenticate);
router.post(
  '/orders/:id',
  validateParams(paymentOrderIdParamSchema),
  validate(paymentAttemptSchema),
  createPayment
);
router.post(
  '/orders/:id/verify',
  validateParams(paymentOrderIdParamSchema),
  validate(verifyPaymentSchema),
  verifyPayment
);

export default router;
