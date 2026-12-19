import env from '../src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/db.js';
import Category from '../src/modules/categories/category.model.js';
import Product from '../src/modules/products/product.model.js';
import { redactSensitiveData } from '../src/utils/redact.js';
import { validateDevSeedMongoUri } from './seedDevCatalogSafety.js';

const CONFIRM_FLAG = '--confirm-development-seed';

const categoriesToSeed = [
  {
    name: 'Aquatic Plants',
    slug: 'aquatic-plants',
    description: 'Live freshwater plants for aquascaping, oxygenation, and natural aquarium balance.',
    image: {
      url: 'https://images.unsplash.com/photo-1520301255226-bf5f144451c1?auto=format&fit=crop&w=1200&q=80',
      altText: 'Green aquatic plants growing in a freshwater aquarium',
    },
    isActive: true,
  },
  {
    name: 'Fish Food & Nutrition',
    slug: 'fish-food-nutrition',
    description: 'Quality daily nutrition and specialty foods for tropical fish, shrimp, and community tanks.',
    image: {
      url: 'https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?auto=format&fit=crop&w=1200&q=80',
      altText: 'Colorful tropical fish swimming in an aquarium',
    },
    isActive: true,
  },
  {
    name: 'Aquascaping Tools',
    slug: 'aquascaping-tools',
    description: 'Precision tools and accessories for planting, trimming, and maintaining planted aquariums.',
    image: {
      url: 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=80',
      altText: 'Aquarium aquascape with rocks and plants',
    },
    isActive: true,
  },
  {
    name: 'Tanks & Equipment',
    slug: 'tanks-equipment',
    description: 'Essential aquarium equipment for healthy water, filtration, and reliable tank setups.',
    image: {
      url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80',
      altText: 'Aquarium tank with clear water and aquatic life',
    },
    isActive: true,
  },
];

const productsToSeed = [
  {
    name: 'Java Fern',
    slug: 'java-fern',
    description:
      'A hardy low-light aquatic plant ideal for beginner aquariums. Java Fern attaches easily to driftwood and rocks, making it perfect for natural aquascapes with minimal maintenance.',
    sku: 'RPP-PLANT-JAVA-FERN',
    price: 249,
    discountPrice: 199,
    categorySlug: 'aquatic-plants',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1520301255226-bf5f144451c1?auto=format&fit=crop&w=1200&q=80',
        altText: 'Java fern style green aquatic plant in an aquarium',
      },
    ],
    stockQuantity: 25,
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Anubias Nana',
    slug: 'anubias-nana',
    description:
      'Compact Anubias Nana with broad green leaves suited for foreground and midground placement. Thrives in low to medium light and is a great choice for shrimp and community tanks.',
    sku: 'RPP-PLANT-ANUBIAS-NANA',
    price: 349,
    discountPrice: null,
    categorySlug: 'aquatic-plants',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1535591273668-578e31182c4f?auto=format&fit=crop&w=1200&q=80',
        altText: 'Lush green aquarium plants in clear water',
      },
    ],
    stockQuantity: 18,
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Amazon Sword Plant',
    slug: 'amazon-sword-plant',
    description:
      'A classic background aquarium plant with vibrant green leaves. Amazon Sword creates a bold focal point and provides shelter for fish in freshwater planted tanks.',
    sku: 'RPP-PLANT-AMAZON-SWORD',
    price: 299,
    discountPrice: 249,
    categorySlug: 'aquatic-plants',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1513039464749-94912b3841ce?auto=format&fit=crop&w=1200&q=80',
        altText: 'Freshwater aquarium with tall green plants',
      },
    ],
    stockQuantity: 0,
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Premium Tropical Flakes',
    slug: 'premium-tropical-flakes',
    description:
      'Balanced daily flake food for tropical community fish. Formulated for easy digestion, vibrant color support, and clean feeding with minimal waste.',
    sku: 'RPP-FOOD-TROPICAL-FLAKES',
    price: 199,
    discountPrice: null,
    categorySlug: 'fish-food-nutrition',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1522069169874-c58ec4b76be5?auto=format&fit=crop&w=1200&q=80',
        altText: 'Tropical fish feeding in a community aquarium',
      },
    ],
    stockQuantity: 40,
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Shrimp Protein Pellets',
    slug: 'shrimp-protein-pellets',
    description:
      'Slow-sinking protein pellets designed for freshwater shrimp and bottom feeders. Supports healthy growth and molting while keeping water clearer when fed as directed.',
    sku: 'RPP-FOOD-SHRIMP-PELLETS',
    price: 329,
    discountPrice: 279,
    categorySlug: 'fish-food-nutrition',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1544551763-77ef2d0cfc6c?auto=format&fit=crop&w=1200&q=80',
        altText: 'Aquatic life in a planted freshwater tank',
      },
    ],
    stockQuantity: 12,
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Aquascaping Curved Scissors',
    slug: 'aquascaping-curved-scissors',
    description:
      'Stainless steel curved scissors for precise trimming of foreground and carpet plants. The ergonomic design helps maintain clean aquascape lines with better control.',
    sku: 'RPP-TOOL-CURVED-SCISSORS',
    price: 799,
    discountPrice: 699,
    categorySlug: 'aquascaping-tools',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1518837695005-2083093ee35b?auto=format&fit=crop&w=1200&q=80',
        altText: 'Aquascaped aquarium with plants and hardscape',
      },
    ],
    stockQuantity: 9,
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Aquatic Planting Tweezers',
    slug: 'aquatic-planting-tweezers',
    description:
      'Straight stainless steel tweezers for planting delicate stems and small aquatic plants. Provides a firm grip for accurate placement in substrate during aquascaping.',
    sku: 'RPP-TOOL-PLANTING-TWEEZERS',
    price: 549,
    discountPrice: null,
    categorySlug: 'aquascaping-tools',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1520301255226-bf5f144451c1?auto=format&fit=crop&w=1200&q=80',
        altText: 'Aquatic plants arranged in a freshwater aquarium',
      },
    ],
    stockQuantity: 0,
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Nano Sponge Filter',
    slug: 'nano-sponge-filter',
    description:
      'Gentle sponge filter suitable for nano and shrimp tanks. Provides biological filtration and safe water movement for fry, shrimp, and small freshwater fish.',
    sku: 'RPP-EQ-NANO-SPONGE-FILTER',
    price: 649,
    discountPrice: 599,
    categorySlug: 'tanks-equipment',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1544551763-46a013bb70d5?auto=format&fit=crop&w=1200&q=80',
        altText: 'Aquarium tank equipment and clear water setup',
      },
    ],
    stockQuantity: 15,
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Adjustable Aquarium Heater 100W',
    slug: 'adjustable-aquarium-heater-100w',
    description:
      'Reliable 100W submersible aquarium heater for stable tropical water temperatures. Includes adjustable temperature control for freshwater tanks up to medium size.',
    sku: 'RPP-EQ-HEATER-100W',
    price: 1499,
    discountPrice: null,
    categorySlug: 'tanks-equipment',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1520990269081-cf4d0c2d8f51?auto=format&fit=crop&w=1200&q=80',
        altText: 'Fish swimming in a warm tropical aquarium',
      },
    ],
    stockQuantity: 7,
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'LED Aquarium Light Bar',
    slug: 'led-aquarium-light-bar',
    description:
      'Energy-efficient LED light bar designed to enhance plant growth and fish colors. Provides bright, even illumination for freshwater planted aquarium displays.',
    sku: 'RPP-EQ-LED-LIGHT-BAR',
    price: 2299,
    discountPrice: 1999,
    categorySlug: 'tanks-equipment',
    images: [
      {
        url: 'https://images.unsplash.com/photo-1513039464749-94912b3841ce?auto=format&fit=crop&w=1200&q=80',
        altText: 'Planted aquarium illuminated with bright lighting',
      },
    ],
    stockQuantity: 4,
    isActive: true,
    isFeatured: false,
  },
];

const assertSafeToRun = () => {
  if (env.nodeEnv !== 'development') {
    console.error('Seed aborted: NODE_ENV must be exactly "development".');
    process.exitCode = 1;
    return false;
  }

  if (!process.argv.includes(CONFIRM_FLAG)) {
    console.error(`Seed aborted: missing required confirmation flag ${CONFIRM_FLAG}.`);
    process.exitCode = 1;
    return false;
  }

  const uriValidation = validateDevSeedMongoUri(env.mongodbUri);

  if (!uriValidation.valid) {
    console.error(`Seed aborted: ${uriValidation.reason}`);
    process.exitCode = 1;
    return false;
  }

  return true;
};

const seedCategories = async () => {
  let inserted = 0;
  let skipped = 0;
  const categoryIdsBySlug = new Map();

  for (const categoryData of categoriesToSeed) {
    const existing = await Category.findOne({ slug: categoryData.slug }).select('_id slug').lean();

    if (existing) {
      categoryIdsBySlug.set(existing.slug, existing._id);
      skipped += 1;
      console.log(`SKIP category (exists): ${categoryData.slug}`);
      continue;
    }

    const created = await Category.create(categoryData);
    categoryIdsBySlug.set(created.slug, created._id);
    inserted += 1;
    console.log(`INSERT category: ${created.slug}`);
  }

  return { inserted, skipped, categoryIdsBySlug };
};

const seedProducts = async (categoryIdsBySlug) => {
  let inserted = 0;
  let skipped = 0;

  for (const productData of productsToSeed) {
    const existing = await Product.findOne({ sku: productData.sku }).select('_id sku').lean();

    if (existing) {
      skipped += 1;
      console.log(`SKIP product (exists): ${productData.sku}`);
      continue;
    }

    const categoryId = categoryIdsBySlug.get(productData.categorySlug);

    if (!categoryId) {
      throw new Error(`Missing category for product seed: ${productData.sku} (${productData.categorySlug})`);
    }

    const { categorySlug, ...productFields } = productData;
    const created = await Product.create({
      ...productFields,
      category: categoryId,
    });

    inserted += 1;
    console.log(`INSERT product: ${created.sku}`);
  }

  return { inserted, skipped };
};

const run = async () => {
  if (!assertSafeToRun()) {
    return;
  }

  console.log('Development catalog seed starting (insert-only).');

  await connectToDatabase();

  const categoryResult = await seedCategories();
  const productResult = await seedProducts(categoryResult.categoryIdsBySlug);

  console.log('Development catalog seed complete.');
  console.log(
    `Categories - inserted: ${categoryResult.inserted}, skipped: ${categoryResult.skipped}`
  );
  console.log(`Products - inserted: ${productResult.inserted}, skipped: ${productResult.skipped}`);
};

try {
  await run();
} catch (error) {
  console.error(
    `Development catalog seed failed: ${redactSensitiveData(error?.message || String(error), [
      env.mongodbUri,
      env.jwtSecret,
    ])}`
  );
  process.exitCode = 1;
} finally {
  await disconnectFromDatabase().catch(() => {});
}
