import ApiError from '../../utils/ApiError.js';
import Product from '../products/product.model.js';
import Category from './category.model.js';

const CREATE_FIELDS = ['name', 'description', 'image', 'isActive'];
const UPDATE_FIELDS = ['name', 'description', 'image', 'isActive'];

const buildSlug = (name) =>
  String(name)
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 100) || 'category';

const pickFields = (source, fields) =>
  fields.reduce((result, field) => {
    if (source[field] !== undefined) {
      result[field] = source[field];
    }
    return result;
  }, {});

const normalizeImage = (image) => {
  if (image === undefined) {
    return undefined;
  }

  if (image === null) {
    return { url: '', altText: '' };
  }

  return {
    url: String(image.url).trim(),
    altText: String(image.altText || '').trim(),
  };
};

const normalizeInput = (input, fields) => {
  const values = pickFields(input, fields);

  if (values.image !== undefined) {
    values.image = normalizeImage(values.image);
  }

  return values;
};

const ensureUniqueSlug = async (baseSlug, excludeId = null) => {
  let candidate = baseSlug;
  let suffix = 2;

  while (await Category.exists(excludeId ? { slug: candidate, _id: { $ne: excludeId } } : { slug: candidate })) {
    candidate = `${baseSlug}-${suffix}`;
    suffix += 1;
  }

  return candidate;
};

const assertUniqueName = async (name, excludeId = null) => {
  const query = { name };

  if (excludeId) {
    query._id = { $ne: excludeId };
  }

  const existing = await Category.findOne(query).collation({ locale: 'en', strength: 2 }).select('_id');

  if (existing) {
    throw new ApiError(409, 'A category with this name already exists');
  }
};

const toCategoryResponse = (category) =>
  typeof category?.toPublicObject === 'function'
    ? category.toPublicObject()
    : Category.hydrate(category).toPublicObject();

export const listCategories = async (query) => {
  const filter = { isActive: true };
  const skip = (query.page - 1) * query.limit;

  const [categories, total] = await Promise.all([
    Category.find(filter).sort(query.sort).skip(skip).limit(query.limit).lean(),
    Category.countDocuments(filter),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    categories: categories.map(toCategoryResponse),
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

export const listAdminCategories = async (query) => {
  const filter = {};
  if (query.status !== 'all') {
    filter.isActive = query.status === 'active';
  }
  if (query.search) {
    const search = query.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    filter.name = { $regex: search, $options: 'i' };
  }

  const skip = (query.page - 1) * query.limit;
  const [categories, total] = await Promise.all([
    Category.find(filter).sort(query.sort).skip(skip).limit(query.limit),
    Category.countDocuments(filter),
  ]);
  const categoryIds = categories.map((category) => category._id);
  const productCounts = categoryIds.length
    ? await Product.aggregate([
        { $match: { category: { $in: categoryIds } } },
        {
          $group: {
            _id: '$category',
            productCount: { $sum: 1 },
            activeProductCount: {
              $sum: { $cond: ['$isActive', 1, 0] },
            },
          },
        },
      ])
    : [];
  const countsByCategory = new Map(
    productCounts.map((entry) => [entry._id.toString(), entry])
  );
  const totalPages = Math.max(1, Math.ceil(total / query.limit));

  return {
    categories: categories.map((category) => {
      const counts = countsByCategory.get(category._id.toString());
      return {
        ...toCategoryResponse(category),
        productCount: counts?.productCount ?? 0,
        activeProductCount: counts?.activeProductCount ?? 0,
      };
    }),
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

export const getCategoryBySlugForPublic = async (slug) => {
  const category = await Category.findOne({ slug, isActive: true });

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  return toCategoryResponse(category);
};

export const createCategory = async (input) => {
  const values = normalizeInput(input, CREATE_FIELDS);
  const slug = await ensureUniqueSlug(buildSlug(values.name));

  await assertUniqueName(values.name);

  try {
    const category = await Category.create({ ...values, slug });
    return toCategoryResponse(category);
  } catch (error) {
    if (error?.code === 11000) {
      const key = Object.keys(error.keyPattern || {})[0];

      if (key === 'slug') {
        throw new ApiError(409, 'A category with this slug already exists');
      }
    }

    throw error;
  }
};

export const updateCategory = async (id, input) => {
  const category = await Category.findById(id);

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  const values = normalizeInput(input, UPDATE_FIELDS);

  if (values.name !== undefined && values.name !== category.name) {
    await assertUniqueName(values.name, id);
  }

  if (values.isActive === false && category.isActive === true) {
    const referencedByActiveProduct = await Product.exists({ category: category._id, isActive: true });

    if (referencedByActiveProduct) {
      throw new ApiError(409, 'Cannot deactivate a category that is assigned to active products');
    }
  }

  if (values.name !== undefined) {
    category.name = values.name;
  }

  if (values.description !== undefined) {
    category.description = values.description;
  }

  if (values.image !== undefined) {
    category.image = values.image;
  }

  if (values.isActive !== undefined) {
    category.isActive = values.isActive;
  }

  try {
    await category.save();
  } catch (error) {
    if (error?.code === 11000) {
      const key = Object.keys(error.keyPattern || {})[0];

      if (key === 'slug') {
        throw new ApiError(409, 'A category with this slug already exists');
      }
    }

    throw error;
  }

  return toCategoryResponse(category);
};

export const deleteCategory = async (id) => {
  const category = await Category.findById(id);

  if (!category) {
    throw new ApiError(404, 'Category not found');
  }

  const referencedByProduct = await Product.exists({ category: category._id });

  if (referencedByProduct) {
    throw new ApiError(409, 'Cannot delete a category that is assigned to products');
  }

  await category.deleteOne();

  return { id: category._id.toString() };
};