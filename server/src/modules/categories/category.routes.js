import { Router } from 'express';
import { authenticate } from '../../middlewares/authenticate.js';
import { authorizeRoles } from '../../middlewares/authorizeRoles.js';
import { validate, validateParams, validateQuery } from '../../middlewares/validate.js';
import {
  createCategory,
  deleteCategory,
  getCategoryBySlug,
  listCategories,
  updateCategory,
} from './category.controller.js';
import {
  categoryIdParamSchema,
  categoryListQuerySchema,
  categorySlugParamSchema,
  createCategorySchema,
  updateCategorySchema,
} from './category.validation.js';

const router = Router();

router.get('/', validateQuery(categoryListQuerySchema), listCategories);
router.get('/:slug', validateParams(categorySlugParamSchema), getCategoryBySlug);

router.post(
  '/',
  authenticate,
  authorizeRoles('admin'),
  validate(createCategorySchema),
  createCategory
);

router.patch(
  '/:id',
  authenticate,
  authorizeRoles('admin'),
  validateParams(categoryIdParamSchema),
  validate(updateCategorySchema),
  updateCategory
);

router.delete(
  '/:id',
  authenticate,
  authorizeRoles('admin'),
  validateParams(categoryIdParamSchema),
  deleteCategory
);

export default router;