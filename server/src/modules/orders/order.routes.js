import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorizeRoles } from '../../middlewares/authorizeRoles.js';
import { validate, validateParams, validateQuery } from '../../middlewares/validate.js';
import { createOrder, getOrder, listOrders } from './order.controller.js';
import {
  createOrderSchema,
  orderIdParamSchema,
  orderListQuerySchema,
} from './order.validation.js';

const router = Router();

router.use(authenticate, authorizeRoles('customer'));

router.post('/', validate(createOrderSchema), createOrder);
router.get('/', validateQuery(orderListQuerySchema), listOrders);
router.get('/:id', validateParams(orderIdParamSchema), getOrder);

export default router;
