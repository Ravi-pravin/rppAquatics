import ApiError from '../../utils/ApiError.js';
import Product from '../products/product.model.js';
import Wishlist from './wishlist.model.js';

const getWishlistOrCreate = async (userId) => {
  const existing = await Wishlist.findOne({ user: userId });
  if (existing) return existing;

  try {
    return await Wishlist.create({ user: userId, items: [] });
  } catch (error) {
    if (error?.code === 11000) {
      const wishlist = await Wishlist.findOne({ user: userId });
      if (wishlist) return wishlist;
    }
    throw error;
  }
};

const toProductSummary = (product) => ({
  id: product._id.toString(),
  name: product.name,
  slug: product.slug,
  price: product.price,
  discountPrice: product.discountPrice ?? null,
  images: (product.images || []).map((image) => ({
    url: image.url,
    altText: image.altText || '',
  })),
  stockQuantity: product.stockQuantity,
  inStock: product.stockQuantity > 0,
  isActive: product.isActive,
});

const getAvailability = (product) => {
  if (!product) {
    return { status: 'deleted', note: 'Product is no longer available.' };
  }
  if (!product.isActive) {
    return { status: 'inactive', note: 'Product is currently unavailable.' };
  }
  if (product.stockQuantity <= 0) {
    return { status: 'out_of_stock', note: 'Product is out of stock.' };
  }
  return { status: 'available', note: '' };
};

const toWishlistResponse = (wishlist, productsById) => {
  const items = (wishlist.items || []).map((item) => {
    const productId = item.product.toString();
    const product = productsById.get(productId) || null;
    const availability = getAvailability(product);

    return {
      productId,
      product: product ? toProductSummary(product) : null,
      availabilityStatus: availability.status,
      availabilityNote: availability.note,
      addedAt: item.addedAt,
    };
  });

  return {
    id: wishlist._id.toString(),
    items,
    itemCount: items.length,
    createdAt: wishlist.createdAt,
    updatedAt: wishlist.updatedAt,
  };
};

const loadProductsForWishlist = async (wishlist) => {
  const productIds = (wishlist.items || []).map((item) => item.product);
  if (productIds.length === 0) return new Map();

  const products = await Product.find({ _id: { $in: productIds } });
  return new Map(products.map((product) => [product._id.toString(), product]));
};

export const getWishlist = async (userId) => {
  const wishlist = await getWishlistOrCreate(userId);
  const productsById = await loadProductsForWishlist(wishlist);
  return toWishlistResponse(wishlist, productsById);
};

export const addWishlistItem = async (userId, { productId }) => {
  const product = await Product.findById(productId);
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }
  if (!product.isActive) {
    throw new ApiError(400, 'Product is not available');
  }

  await getWishlistOrCreate(userId);

  const updated = await Wishlist.findOneAndUpdate(
    { user: userId, 'items.product': { $ne: productId } },
    { $push: { items: { product: productId, addedAt: new Date() } } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    const wishlist = await Wishlist.findOne({ user: userId });
    const hasProduct = wishlist?.items?.some(
      (item) => item.product.toString() === String(productId)
    );
    if (hasProduct) {
      throw new ApiError(409, 'Product is already in wishlist');
    }
    throw new ApiError(500, 'Unable to update wishlist');
  }

  const productsById = await loadProductsForWishlist(updated);
  return toWishlistResponse(updated, productsById);
};

export const removeWishlistItem = async (userId, productId) => {
  const wishlist = await getWishlistOrCreate(userId);
  const exists = wishlist.items.some((item) => item.product.toString() === String(productId));
  if (!exists) {
    throw new ApiError(404, 'Wishlist item not found');
  }

  const updated = await Wishlist.findOneAndUpdate(
    { user: userId },
    { $pull: { items: { product: productId } } },
    { returnDocument: 'after' }
  );

  const productsById = await loadProductsForWishlist(updated || wishlist);
  return toWishlistResponse(updated || wishlist, productsById);
};

export const clearWishlist = async (userId) => {
  const wishlist = await getWishlistOrCreate(userId);
  const updated = await Wishlist.findOneAndUpdate(
    { user: userId },
    { $set: { items: [] } },
    { returnDocument: 'after' }
  );

  return toWishlistResponse(updated || wishlist, new Map());
};
