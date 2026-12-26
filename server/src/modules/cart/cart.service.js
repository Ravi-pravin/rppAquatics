import ApiError from '../../utils/ApiError.js';
import Product from '../products/product.model.js';
import Cart from './cart.model.js';
import {
  getPackLabel,
  getPackUnits,
  isFishProduct,
  normalizePackOption,
} from './packOptions.js';

const MAX_QUANTITY = 99;

const roundMoney = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const toProductSummary = (product) => {
  if (!product) return null;

  const price = typeof product.price === 'number' ? product.price : Number(product.price);
  const discountPrice =
    product.discountPrice === null || product.discountPrice === undefined
      ? null
      : Number(product.discountPrice);
  const effectivePrice = roundMoney(discountPrice !== null && discountPrice < price ? discountPrice : price);
  const stockQuantity = Number.isFinite(Number(product.stockQuantity)) ? Number(product.stockQuantity) : 0;

  return {
    id: product._id?.toString?.() || String(product._id),
    name: product.name,
    slug: product.slug,
    categorySlug: product.category?.slug || null,
    price,
    discountPrice,
    effectivePrice,
    image: product.images?.[0]?.url
      ? {
          url: product.images[0].url,
          altText: product.images[0].altText || '',
        }
      : null,
    stockQuantity,
    inStock: stockQuantity > 0,
    isActive: Boolean(product.isActive),
  };
};

const getAvailability = (product, quantity, packOption = 'single') => {
  if (!product) {
    return {
      isAvailable: false,
      availabilityStatus: 'deleted',
      availabilityNote: 'Product is no longer available.',
    };
  }

  if (!product.isActive) {
    return {
      isAvailable: false,
      availabilityStatus: 'inactive',
      availabilityNote: 'Product is currently unavailable.',
    };
  }

  if (product.stockQuantity <= 0) {
    return {
      isAvailable: false,
      availabilityStatus: 'out_of_stock',
      availabilityNote: 'Product is out of stock.',
    };
  }

  const packUnits = getPackUnits(packOption);
  const requiredStock = quantity * packUnits;

  if (requiredStock > product.stockQuantity) {
    const packDetail = packUnits > 1 ? ` (${getPackLabel(packOption)} requires ${packUnits} per set)` : '';
    return {
      isAvailable: false,
      availabilityStatus: 'insufficient_stock',
      availabilityNote: `Only ${product.stockQuantity} item(s) available in stock${packDetail}. Reduce the quantity or remove this item.`,
    };
  }

  return { isAvailable: true, availabilityStatus: 'available', availabilityNote: '' };
};

const toCartResponse = (cart, productsById) => {
  const items = (cart.items || []).map((item) => {
    const productId = item.product?.toString?.() || String(item.product);
    const product = productsById.get(productId) || null;
    const quantity = item.quantity;
    const packOption = normalizePackOption(item.packOption);
    const packUnits = getPackUnits(packOption);
    const availability = getAvailability(product, quantity, packOption);
    const baseEffectivePrice = product ? product.effectivePrice : 0;
    const unitPrice = roundMoney(baseEffectivePrice * packUnits);
    const lineTotal = availability.isAvailable ? roundMoney(unitPrice * quantity) : 0;

    return {
      productId,
      product: product
        ? {
            id: product.id,
            name: product.name,
            slug: product.slug,
            categorySlug: product.categorySlug,
            price: product.price,
            discountPrice: product.discountPrice,
            image: product.image,
            stockQuantity: product.stockQuantity,
            inStock: product.inStock,
            isActive: product.isActive,
          }
        : null,
      packOption,
      packUnits,
      packLabel: getPackLabel(packOption),
      quantity,
      unitPrice,
      lineTotal,
      isAvailable: availability.isAvailable,
      availabilityStatus: availability.availabilityStatus,
      availabilityNote: availability.availabilityNote,
      addedAt: item.addedAt,
    };
  });

  const subtotal = roundMoney(items.reduce((sum, item) => sum + item.lineTotal, 0));
  const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);

  return {
    id: cart._id.toString(),
    user: cart.user.toString(),
    items,
    itemCount,
    uniqueItemCount: items.length,
    subtotal,
    createdAt: cart.createdAt,
    updatedAt: cart.updatedAt,
  };
};

const loadProductsForCart = async (cart) => {
  const productIds = (cart.items || []).map((item) => item.product);
  if (productIds.length === 0) {
    return new Map();
  }

  const products = await Product.find({ _id: { $in: productIds } }).populate('category', 'slug');
  return new Map(products.map((product) => [product._id.toString(), toProductSummary(product)]));
};

const getOrCreateCart = async (userId) => {
  const existing = await Cart.findOne({ user: userId });
  if (existing) {
    return existing;
  }

  try {
    return await Cart.create({ user: userId, items: [] });
  } catch (error) {
    if (error?.code === 11000) {
      const cart = await Cart.findOne({ user: userId });
      if (cart) return cart;
    }
    throw error;
  }
};

const assertPurchasableProduct = (product, quantity, packOption = 'single') => {
  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  if (!product.isActive) {
    throw new ApiError(400, 'Product is not available');
  }

  if (product.stockQuantity <= 0) {
    throw new ApiError(400, 'Product is out of stock');
  }

  const normalizedPack = normalizePackOption(packOption);
  if (normalizedPack !== 'single' && !isFishProduct(product)) {
    throw new ApiError(400, 'Pair and Trio options are only available for Fish products');
  }

  if (quantity > MAX_QUANTITY) {
    throw new ApiError(400, `Quantity cannot exceed ${MAX_QUANTITY}`);
  }

  const packUnits = getPackUnits(normalizedPack);
  const requiredStock = quantity * packUnits;

  if (requiredStock > product.stockQuantity) {
    const detail = packUnits > 1 ? ` (${getPackLabel(normalizedPack)} requires ${packUnits} fish per set)` : '';
    throw new ApiError(400, `Only ${product.stockQuantity} item(s) available in stock${detail}`);
  }
};

export const getCart = async (userId) => {
  const cart = await getOrCreateCart(userId);
  const productsById = await loadProductsForCart(cart);
  return toCartResponse(cart, productsById);
};

export const addCartItem = async (userId, { productId, quantity, packOption = 'single' }) => {
  const normalizedPack = normalizePackOption(packOption);
  const product = await Product.findById(productId).populate('category', 'slug');
  assertPurchasableProduct(product, quantity, normalizedPack);

  await getOrCreateCart(userId);

  const existing = await Cart.findOne(
    { user: userId, 'items.product': productId },
    { _id: 1 }
  ).lean();

  if (existing) {
    throw new ApiError(409, 'Product is already in cart');
  }

  const updated = await Cart.findOneAndUpdate(
    { user: userId, 'items.product': { $ne: productId } },
    {
      $push: {
        items: {
          product: productId,
          packOption: normalizedPack,
          quantity,
          addedAt: new Date(),
        },
      },
    },
    { returnDocument: 'after' }
  );

  if (!updated) {
    // Race: item may have been added concurrently.
    const cart = await Cart.findOne({ user: userId });
    const hasItem = cart?.items?.some((item) => item.product.toString() === String(productId));
    if (hasItem) {
      throw new ApiError(409, 'Product is already in cart');
    }
    throw new ApiError(500, 'Unable to update cart');
  }

  const productsById = await loadProductsForCart(updated);
  return toCartResponse(updated, productsById);
};

export const updateCartItemQuantity = async (userId, productId, { quantity, packOption }) => {
  const cart = await getOrCreateCart(userId);
  const cartItem = cart.items.find((item) => item.product.toString() === String(productId));

  if (!cartItem) {
    throw new ApiError(404, 'Cart item not found');
  }

  const nextPackOption = normalizePackOption(packOption ?? cartItem.packOption);
  const product = await Product.findById(productId).populate('category', 'slug');
  assertPurchasableProduct(product, quantity, nextPackOption);

  const updated = await Cart.findOneAndUpdate(
    { user: userId, 'items.product': productId },
    { $set: { 'items.$.quantity': quantity, 'items.$.packOption': nextPackOption } },
    { returnDocument: 'after' }
  );

  if (!updated) {
    throw new ApiError(404, 'Cart item not found');
  }

  const productsById = await loadProductsForCart(updated);
  return toCartResponse(updated, productsById);
};

export const removeCartItem = async (userId, productId) => {
  const cart = await getOrCreateCart(userId);
  const exists = cart.items.some((item) => item.product.toString() === String(productId));

  if (!exists) {
    throw new ApiError(404, 'Cart item not found');
  }

  const updated = await Cart.findOneAndUpdate(
    { user: userId },
    { $pull: { items: { product: productId } } },
    { returnDocument: 'after' }
  );

  const productsById = await loadProductsForCart(updated || cart);
  return toCartResponse(updated || cart, productsById);
};

export const clearCart = async (userId) => {
  const cart = await getOrCreateCart(userId);

  const updated = await Cart.findOneAndUpdate(
    { user: userId },
    { $set: { items: [] } },
    { returnDocument: 'after' }
  );

  return toCartResponse(updated || cart, new Map());
};