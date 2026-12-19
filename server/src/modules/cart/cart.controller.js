import { asyncHandler } from '../../utils/asyncHandler.js';
import * as cartService from './cart.service.js';

export const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Cart retrieved successfully',
    data: { cart },
  });
});

export const addCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addCartItem(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: 'Item added to cart',
    data: { cart },
  });
});

export const updateCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateCartItemQuantity(req.user._id, req.params.productId, req.body);

  res.status(200).json({
    success: true,
    message: 'Cart item updated',
    data: { cart },
  });
});

export const removeCartItem = asyncHandler(async (req, res) => {
  const cart = await cartService.removeCartItem(req.user._id, req.params.productId);

  res.status(200).json({
    success: true,
    message: 'Cart item removed',
    data: { cart },
  });
});

export const clearCart = asyncHandler(async (req, res) => {
  const cart = await cartService.clearCart(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Cart cleared',
    data: { cart },
  });
});