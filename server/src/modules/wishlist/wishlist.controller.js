import { asyncHandler } from '../../utils/asyncHandler.js';
import * as wishlistService from './wishlist.service.js';

export const getWishlist = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.getWishlist(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Wishlist retrieved successfully',
    data: { wishlist },
  });
});

export const addWishlistItem = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.addWishlistItem(req.user._id, req.body);

  res.status(200).json({
    success: true,
    message: 'Product added to wishlist',
    data: { wishlist },
  });
});

export const removeWishlistItem = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.removeWishlistItem(req.user._id, req.params.productId);

  res.status(200).json({
    success: true,
    message: 'Product removed from wishlist',
    data: { wishlist },
  });
});

export const clearWishlist = asyncHandler(async (req, res) => {
  const wishlist = await wishlistService.clearWishlist(req.user._id);

  res.status(200).json({
    success: true,
    message: 'Wishlist cleared',
    data: { wishlist },
  });
});
