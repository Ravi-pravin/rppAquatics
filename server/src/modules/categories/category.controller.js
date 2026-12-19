import { asyncHandler } from '../../utils/asyncHandler.js';
import * as categoryService from './category.service.js';

export const listCategories = asyncHandler(async (req, res) => {
  const result = await categoryService.listCategories(req.query);

  res.status(200).json({
    success: true,
    message: 'Categories retrieved successfully',
    data: result,
  });
});

export const getCategoryBySlug = asyncHandler(async (req, res) => {
  const category = await categoryService.getCategoryBySlugForPublic(req.params.slug);

  res.status(200).json({
    success: true,
    message: 'Category retrieved successfully',
    data: { category },
  });
});

export const createCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.createCategory(req.body);

  res.status(201).json({
    success: true,
    message: 'Category created successfully',
    data: { category },
  });
});

export const updateCategory = asyncHandler(async (req, res) => {
  const category = await categoryService.updateCategory(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: 'Category updated successfully',
    data: { category },
  });
});

export const deleteCategory = asyncHandler(async (req, res) => {
  const result = await categoryService.deleteCategory(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Category deleted successfully',
    data: result,
  });
});