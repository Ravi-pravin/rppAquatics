import { asyncHandler } from '../../utils/asyncHandler.js';
import * as productService from './product.service.js';

export const listProducts = asyncHandler(async (req, res) => {
  const result = await productService.listProducts(req.query);

  res.status(200).json({
    success: true,
    message: 'Products retrieved successfully',
    data: result,
  });
});

export const getProductBySlug = asyncHandler(async (req, res) => {
  const product = await productService.getProductBySlugForPublic(req.params.slug);

  res.status(200).json({
    success: true,
    message: 'Product retrieved successfully',
    data: { product },
  });
});

export const createProduct = asyncHandler(async (req, res) => {
  const product = await productService.createProduct(req.body);

  res.status(201).json({
    success: true,
    message: 'Product created successfully',
    data: { product },
  });
});

export const updateProduct = asyncHandler(async (req, res) => {
  const product = await productService.updateProduct(req.params.id, req.body);

  res.status(200).json({
    success: true,
    message: 'Product updated successfully',
    data: { product },
  });
});

export const deleteProduct = asyncHandler(async (req, res) => {
  const result = await productService.deleteProduct(req.params.id);

  res.status(200).json({
    success: true,
    message: 'Product deleted successfully',
    data: result,
  });
});
