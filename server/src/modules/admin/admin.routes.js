import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorizeRoles } from '../../middlewares/authorizeRoles.js';
import { validate, validateParams, validateQuery } from '../../middlewares/validate.js';
import {
  getDashboard,
  getOrder,
  listOrders,
  listCategories,
  listProducts,
  updateOrderFulfillment,
  requestOrderRefund,
} from './admin.controller.js';
import {
  adminOrderIdParamSchema,
  adminOrderListQuerySchema,
  adminCategoryListQuerySchema,
  adminProductListQuerySchema,
  updateFulfillmentStatusSchema,
  requestOrderRefundSchema,
} from './admin.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/dashboard', getDashboard);
router.get('/orders', validateQuery(adminOrderListQuerySchema), listOrders);
router.get('/orders/:id', validateParams(adminOrderIdParamSchema), getOrder);
router.patch(
  '/orders/:id/fulfillment',
  validateParams(adminOrderIdParamSchema),
  validate(updateFulfillmentStatusSchema),
  updateOrderFulfillment
);
router.post(
  '/orders/:id/refunds',
  validateParams(adminOrderIdParamSchema),
  validate(requestOrderRefundSchema),
  requestOrderRefund
);
router.get('/products', validateQuery(adminProductListQuerySchema), listProducts);
router.get('/categories', validateQuery(adminCategoryListQuerySchema), listCategories);

export default router;
