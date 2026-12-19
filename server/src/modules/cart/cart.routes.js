import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate, validateParams } from '../../middlewares/validate.js';
import {
  addCartItem,
  clearCart,
  getCart,
  removeCartItem,
  updateCartItem,
} from './cart.controller.js';
import {
  addCartItemSchema,
  cartProductParamSchema,
  updateCartItemSchema,
} from './cart.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', getCart);
router.post('/items', validate(addCartItemSchema), addCartItem);
router.patch(
  '/items/:productId',
  validateParams(cartProductParamSchema),
  validate(updateCartItemSchema),
  updateCartItem
);
router.delete('/items/:productId', validateParams(cartProductParamSchema), removeCartItem);
router.delete('/', clearCart);

export default router;