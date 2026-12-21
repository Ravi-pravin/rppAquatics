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
  updateOrderStatus,
} from './admin.controller.js';
import {
  adminOrderIdParamSchema,
  adminOrderListQuerySchema,
  adminCategoryListQuerySchema,
  adminProductListQuerySchema,
  updateOrderStatusSchema,
} from './admin.validation.js';
import {
  createStockPurchase,
  listStockPurchases,
} from '../stockPurchases/stockPurchase.controller.js';
import {
  createStockPurchaseSchema,
  listStockPurchasesQuerySchema,
  validateStockPurchaseMoneyToken,
} from '../stockPurchases/stockPurchase.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('admin'));

router.get('/dashboard', getDashboard);
router.get('/orders', validateQuery(adminOrderListQuerySchema), listOrders);
router.get('/orders/:id', validateParams(adminOrderIdParamSchema), getOrder);
router.patch(
  '/orders/:id/status',
  validateParams(adminOrderIdParamSchema),
  validate(updateOrderStatusSchema),
  updateOrderStatus
);
router.get('/products', validateQuery(adminProductListQuerySchema), listProducts);
router.get('/categories', validateQuery(adminCategoryListQuerySchema), listCategories);
router.get(
  '/stock-purchases',
  validateQuery(listStockPurchasesQuerySchema),
  listStockPurchases
);
router.post(
  '/stock-purchases',
  validateStockPurchaseMoneyToken,
  validate(createStockPurchaseSchema),
  createStockPurchase
);

export default router;
