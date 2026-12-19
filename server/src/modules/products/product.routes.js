import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorizeRoles } from '../../middlewares/authorizeRoles.js';
import { validate, validateParams, validateQuery } from '../../middlewares/validate.js';
import {
  createProduct,
  deleteProduct,
  getProductBySlug,
  listProducts,
  updateProduct,
} from './product.controller.js';
import {
  createProductSchema,
  productIdParamSchema,
  productListQuerySchema,
  productSlugParamSchema,
  updateProductSchema,
  validateProductMoneyTokens,
} from './product.validation.js';

const router = Router();

router.get('/', validateQuery(productListQuerySchema), listProducts);
router.get('/:slug', validateParams(productSlugParamSchema), getProductBySlug);

router.post(
  '/',
  authenticate,
  authorizeRoles('admin'),
  validateProductMoneyTokens,
  validate(createProductSchema),
  createProduct
);

router.patch(
  '/:id',
  authenticate,
  authorizeRoles('admin'),
  validateParams(productIdParamSchema),
  validateProductMoneyTokens,
  validate(updateProductSchema),
  updateProduct
);

router.delete(
  '/:id',
  authenticate,
  authorizeRoles('admin'),
  validateParams(productIdParamSchema),
  deleteProduct
);

export default router;
