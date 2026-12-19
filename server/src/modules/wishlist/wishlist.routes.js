import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { validate, validateParams } from '../../middlewares/validate.js';
import {
  addWishlistItem,
  clearWishlist,
  getWishlist,
  removeWishlistItem,
} from './wishlist.controller.js';
import {
  addWishlistItemSchema,
  wishlistProductParamSchema,
} from './wishlist.validation.js';

const router = Router();

router.use(authenticate);

router.get('/', getWishlist);
router.post('/items', validate(addWishlistItemSchema), addWishlistItem);
router.delete('/items/:productId', validateParams(wishlistProductParamSchema), removeWishlistItem);
router.delete('/', clearWishlist);

export default router;
