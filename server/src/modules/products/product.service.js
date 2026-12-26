import ApiError from '../../utils/ApiError.js';
import { minorUnitsToNumber, toMinorUnits } from '../../utils/money.js';
import mongoose from 'mongoose';
import Category from '../categories/category.model.js';
import Order, { ACTIVE_ORDERS_FILTER } from '../orders/order.model.js';
import Product from './product.model.js';

const CREATE_FIELDS = [
  'name',
  'slug',
  'description',
  'sku',
  'price',
  'discountPrice',
  'category',
  'images',
  'stockQuantity',
  'isActive',
  'isFeatured',
];
const UPDATE_FIELDS = CREATE_FIELDS.filter((field) => field !== 'slug');

const buildSlug = (name) =>
  String(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 160) || 'product';

const normalizeMoney = (value) => minorUnitsToNumber(toMinorUnits(value));

const pickFields = (source, fields) =>
  fields.reduce((result, field) => {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
    return result;
  }, {});

const assertDiscountIsValid = ({ price, discountPrice }) => {
  if (
    discountPrice !== null &&
    discountPrice !== undefined &&
    toMinorUnits(discountPrice) >= toMinorUnits(price)
  ) {
    throw new ApiError(400, 'Discount price must be less than price');
  }
};

const assertCategoryExists = async (category) => {
  if (!category) {
    return;
  }

  const exists = await Category.exists({ _id: category, isActive: true });

  if (!exists) {
    throw new ApiError(400, 'Category does not exist or is inactive');
  }
};

const assertUniqueField = async (field, value, excludeId = null) => {
  const query = { [field]: value };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const exists = await Product.exists(query);

  if (exists) {
    throw new ApiError(409, `A product with this ${field === 'sku' ? 'SKU' : 'slug'} already exists`);
  }
};

const ensureUniqueSlug = async (baseSlug, excludeId = null) => {
  let candidate = baseSlug;
  let suffix = 2;

  while (await Product.exists(excludeId ? { slug: candidate, _id: { $ne: excludeId } } : { slug: candidate })) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return candidate;
};

const normalizeInput = (input, fields) => {
  const values = pickFields(input, fields);

  if (values.price !== undefined) {
    values.price = normalizeMoney(values.price);
  }

  if (values.discountPrice !== undefined && values.discountPrice !== null) {
    values.discountPrice = normalizeMoney(values.discountPrice);
  }

  if (values.sku !== undefined) {
    values.sku = String(values.sku).trim().toUpperCase();
  }

  if (values.images !== undefined) {
    values.images = values.images.map((image) => ({
      url: String(image.url).trim(),
      altText: String(image.altText || '').trim(),
    }));
  }

  return values;
};

const toProductResponse = (product) =>
  typeof product?.toPublicObject === 'function'
    ? product.toPublicObject()
    : Product.hydrate(product).toPublicObject();

const resolveCategoryFilter = async (category) => {
  if (!category) return null;

  const tokens = String(category)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean);

  if (tokens.length === 0) return null;

  const objectIdTokens = [];
  const slugTokens = [];
  for (const token of tokens) {
    if (mongoose.isValidObjectId(token)) {
      objectIdTokens.push(new mongoose.Types.ObjectId(token));
    } else {
      slugTokens.push(token);
    }
  }

  let slugIds = [];
  if (slugTokens.length > 0) {
    const matchedCategories = await Category.find({
      slug: { $in: slugTokens },
      isActive: true,
    }).select('_id slug');

    const matchedSlugSet = new Set(matchedCategories.map((item) => item.slug));
    if (slugTokens.some((slug) => !matchedSlugSet.has(slug))) {
      throw new ApiError(404, 'Category not found');
    }
    slugIds = matchedCategories.map((item) => item._id);
  }

  const allIds = [...objectIdTokens, ...slugIds];
  if (allIds.length === 1) {
    return allIds[0];
  }

  return { $in: allIds };
};

const buildListFilter = async (query) => {
  const filter = { isActive: true };
  const andClauses = [];

  if (query.search) {
    andClauses.push({ $text: { $search: query.search } });
  }

  if (query.category) {
    filter.category = await resolveCategoryFilter(query.category);
  }

  if (query.featured !== undefined) {
    filter.isFeatured = query.featured === 'true';
  }

  if (query.inStock !== undefined) {
    filter.stockQuantity = query.inStock === 'true' ? { $gt: 0 } : 0;
  }

  if (query.minPrice !== undefined || query.maxPrice !== undefined) {
    const effectivePrice = { $ifNull: ['$discountPrice', '$price'] };
    const priceComparisons = [];
    if (query.minPrice !== undefined) {
      priceComparisons.push({ $gte: [effectivePrice, query.minPrice] });
    }
    if (query.maxPrice !== undefined) {
      priceComparisons.push({ $lte: [effectivePrice, query.maxPrice] });
    }
    andClauses.push({ $expr: { $and: priceComparisons } });
  }

  if (andClauses.length > 0) {
    filter.$and = andClauses;
  }

  return filter;
};

export const listProducts = async (query) => {
  const filter = await buildListFilter(query);
  const skip = (query.page - 1) * query.limit;
  const sort = query.sort;

  const productsQuery =
    sort === 'price' || sort === '-price'
      ? Product.aggregate([
          { $match: filter },
          {
            $addFields: {
              _effectivePrice: { $ifNull: ['$discountPrice', '$price'] },
            },
          },
          {
            $sort: {
              _effectivePrice: sort === 'price' ? 1 : -1,
              _id: 1,
            },
          },
          { $skip: skip },
          { $limit: query.limit },
          { $project: { _effectivePrice: 0 } },
        ])
      : Product.find(filter).sort(sort).skip(skip).limit(query.limit).lean();

  const [products, total] = await Promise.all([
    productsQuery,
    Product.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    products: products.map(toProductResponse),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
};

export const listAdminProducts = async (query) => {
  const filter = {};
  const andClauses = [];

  if (query.status !== 'all') {
    filter.isActive = query.status === 'active';
  }
  if (query.category) {
    filter.category = query.category;
  }
  if (query.search) {
    andClauses.push({ $text: { $search: query.search } });
  }
  if (andClauses.length > 0) {
    filter.$and = andClauses;
  }

  const skip = (query.page - 1) * query.limit;
  const [products, total] = await Promise.all([
    Product.find(filter)
      .populate('category', 'name slug')
      .sort(query.sort)
      .skip(skip)
      .limit(query.limit),
    Product.countDocuments(filter),
  ]);
  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    products: products.map(toProductResponse),
    pagination: {
      page: query.page,
      limit: query.limit,
      total,
      totalPages,
      hasNextPage: query.page < totalPages,
      hasPreviousPage: query.page > 1,
    },
  };
};

export const getProductBySlugForPublic = async (slug) => {
  const product = await Product.findOne({ slug, isActive: true });

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  return toProductResponse(product);
};

export const createProduct = async (input) => {
  const values = normalizeInput(input, CREATE_FIELDS);
  const baseSlug = values.slug || buildSlug(values.name);
  const slug = await ensureUniqueSlug(baseSlug);

  assertDiscountIsValid({ price: values.price, discountPrice: values.discountPrice });
  await assertUniqueField('sku', values.sku);
  await assertCategoryExists(values.category);

  try {
    const product = await Product.create({ ...values, slug });
    return toProductResponse(product);
  } catch (error) {
    if (error?.code === 11000) {
      const key = Object.keys(error.keyPattern || {})[0];

      if (key === 'slug') {
        throw new ApiError(409, 'A product with this slug already exists');
      }

      if (key === 'sku') {
        throw new ApiError(409, 'A product with this SKU already exists');
      }
    }

    throw error;
  }
};

export const updateProduct = async (id, input) => {
  const product = await Product.findById(id);

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  const values = normalizeInput(input, UPDATE_FIELDS);
  const nextPrice = values.price ?? product.price;
  const nextDiscountPrice =
    values.discountPrice !== undefined ? values.discountPrice : product.discountPrice;

  assertDiscountIsValid({ price: nextPrice, discountPrice: nextDiscountPrice });

  if (values.sku !== undefined && values.sku !== product.sku) {
    await assertUniqueField('sku', values.sku, id);
  }

  if (values.category !== undefined) {
    await assertCategoryExists(values.category);
  }

  if (values.stockQuantity !== undefined) {
    let updatedProduct;
    try {
      updatedProduct = await Product.findOneAndUpdate(
        { _id: id, stockQuantity: input.expectedStockQuantity },
        { $set: values },
        { returnDocument: 'after', runValidators: true }
      );
    } catch (error) {
      if (error?.code === 11000) {
        const key = Object.keys(error.keyPattern || {})[0];
        if (key === 'sku') {
          throw new ApiError(409, 'A product with this SKU already exists');
        }
      }
      throw error;
    }

    if (!updatedProduct) {
      const stillExists = await Product.exists({ _id: id });
      if (!stillExists) {
        throw new ApiError(404, 'Product not found');
      }
      throw new ApiError(
        409,
        'Available stock changed while you were editing. Cancel and reopen this product to refresh stock, then retry.'
      );
    }

    return toProductResponse(updatedProduct);
  }

  Object.assign(product, values);

  try {
    await product.save();
  } catch (error) {
    if (error?.code === 11000) {
      const key = Object.keys(error.keyPattern || {})[0];

      if (key === 'slug') {
        throw new ApiError(409, 'A product with this slug already exists');
      }

      if (key === 'sku') {
        throw new ApiError(409, 'A product with this SKU already exists');
      }
    }

    throw error;
  }

  return toProductResponse(product);
};

export const deleteProduct = async (id) => {
  const session = await mongoose.startSession();
  let product;

  try {
    await session.withTransaction(
      async () => {
        const hasActiveOrder = await Order.exists({
          'items.product': id,
          ...ACTIVE_ORDERS_FILTER,
        }).session(session);

        if (hasActiveOrder) {
          throw new ApiError(409, 'Product cannot be deleted while active orders reference it');
        }

        product = await Product.findOneAndDelete({ _id: id }, { session });
      },
      {
        readConcern: { level: 'snapshot' },
        writeConcern: { w: 'majority' },
        readPreference: 'primary',
      }
    );
  } finally {
    await session.endSession();
  }

  if (!product) {
    throw new ApiError(404, 'Product not found');
  }

  return { id: product._id.toString() };
};
