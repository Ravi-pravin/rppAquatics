import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorizeRoles } from '../../middlewares/authorizeRoles.js';
import { validate, validateParams, validateQuery } from '../../middlewares/validate.js';
import {
  getCustomer,
  getDashboard,
  getOrder,
  listOrders,
  listCategories,
  listCustomers,
  listProducts,
  updateOrderFulfillment,
  requestOrderRefund,
  updateCustomerStatus,
} from './admin.controller.js';
import {
  adminOrderIdParamSchema,
  adminOrderListQuerySchema,
  adminCategoryListQuerySchema,
  adminCustomerIdParamSchema,
  adminCustomerListQuerySchema,
  adminProductListQuerySchema,
  updateFulfillmentStatusSchema,
  requestOrderRefundSchema,
  updateCustomerStatusSchema,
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
router.get('/customers', validateQuery(adminCustomerListQuerySchema), listCustomers);
router.get('/customers/:id', validateParams(adminCustomerIdParamSchema), getCustomer);
router.patch(
  '/customers/:id/status',
  validateParams(adminCustomerIdParamSchema),
  validate(updateCustomerStatusSchema),
  updateCustomerStatus
);

export default router;
