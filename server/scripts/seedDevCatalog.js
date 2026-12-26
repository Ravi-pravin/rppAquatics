import env from '../src/config/env.js';
import { connectToDatabase, disconnectFromDatabase } from '../src/config/db.js';
import Category from '../src/modules/categories/category.model.js';
import Product from '../src/modules/products/product.model.js';
import { redactSensitiveData } from '../src/utils/redact.js';
import { validateDevSeedMongoUri } from './seedDevCatalogSafety.js';

const CONFIRM_FLAG = '--confirm-development-seed';

// Local development test categories matching the RPP Aquatics shop and ImageKit folders.
const categoriesToSeed = [
  {
    name: 'Fish',
    slug: 'fish',
    description: 'Freshwater aquarium fish for community and planted tanks.',
    image: {
      url: '/rppProducts/fish/gold%20fish.webp',
      altText: 'Gold Fish swimming in a freshwater aquarium',
    },
    isActive: true,
  },
  {
    name: 'Plants',
    slug: 'plants',
    description: 'Live freshwater aquarium plants for natural aquascapes.',
    image: {
      url: '/rppProducts/plants/amazon%20sward.jpg',
      altText: 'Amazon Sword freshwater aquarium plant',
    },
    isActive: true,
  },
  {
    name: 'Fish Food',
    slug: 'fish-food',
    description: 'Daily nutrition and specialty fish food for healthy tanks.',
    image: {
      url: '/rppProducts/fish-food/tetra%20bites.jpg',
      altText: 'Tetra Bites fish food container',
    },
    isActive: true,
  },
  {
    name: 'Accessories',
    slug: 'accessories',
    description: 'Essential filters, air motors, and aquarium care accessories.',
    image: {
      url: '/rppProducts/accessories/filter.jpg',
      altText: 'Aquarium filter accessory',
    },
    isActive: true,
  },
  {
    name: 'Shrimps',
    slug: 'shrimps',
    description: 'Freshwater ornamental shrimp for planted and nano aquariums.',
    image: {
      url: '/rppProducts/Shrimps/cardinia%20shrimp.jpg',
      altText: 'Cardinia Shrimp in a freshwater aquarium',
    },
    isActive: true,
  },
  {
    name: 'Snails',
    slug: 'snails',
    description: 'Freshwater aquarium snails that help keep tanks clean.',
    image: {
      url: '/rppProducts/Shrimps/Snail/apple%20snail.jpg',
      altText: 'Apple Snail in a freshwater aquarium',
    },
    isActive: true,
  },
];

/**
 * Local development test products matching the RPP Aquatics shop.
 *
 * NOTE: All price and stockQuantity values below are simple round-number
 * PLACEHOLDERS for local testing only — NOT real retail prices or live stock.
 * Update them to real shop values before going live.
 */
const productsToSeed = [
  {
    name: 'Betta',
    slug: 'betta',
    description: 'Vibrant freshwater Betta fish suited for calm, planted aquariums.',
    sku: 'RPP-FISH-BETTA',
    price: 200, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/betta.jpg',
        altText: 'Betta freshwater aquarium fish',
      },
    ],
    stockQuantity: 10, // PLACEHOLDER stock
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Gold Fish',
    slug: 'gold-fish',
    description: 'Classic freshwater Gold Fish with bright coloration for home aquariums.',
    sku: 'RPP-FISH-GOLD-FISH',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/gold%20fish.webp',
        altText: 'Gold Fish swimming in an aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Guppy',
    slug: 'guppy',
    description: 'Colorful, active freshwater Guppy fish ideal for community aquariums.',
    sku: 'RPP-FISH-GUPPY',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/guppy.webp',
        altText: 'Guppy freshwater aquarium fish',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Molly',
    slug: 'molly',
    description: 'Hardy, peaceful freshwater Molly fish well suited for beginner and community tanks.',
    sku: 'RPP-FISH-MOLLY',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/molly.webp',
        altText: 'Molly freshwater aquarium fish',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Amazon Sword',
    slug: 'amazon-sword',
    description: 'Lush green Amazon Sword aquarium plant ideal for background aquascaping.',
    sku: 'RPP-PLANT-AMAZON-SWORD',
    price: 200, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/amazon%20sward.jpg',
        altText: 'Amazon Sword green freshwater aquarium plant',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Lily',
    slug: 'lily',
    description: 'Broad-leafed freshwater aquarium Lily plant that adds natural height and shade.',
    sku: 'RPP-PLANT-LILY',
    price: 200, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/lily.webp',
        altText: 'Lily freshwater aquarium plant',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Moss',
    slug: 'moss',
    description: 'Versatile freshwater aquarium Moss for attaching to driftwood, rocks, and shrimp tanks.',
    sku: 'RPP-PLANT-MOSS',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/moss.avif',
        altText: 'Freshwater aquarium Moss',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Tetra Bites',
    slug: 'tetra-bites',
    description: 'Nutrient-rich daily fish food granules formulated for tropical freshwater fish.',
    sku: 'RPP-FOOD-TETRA-BITES',
    price: 250, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish-food',
    images: [
      {
        url: '/rppProducts/fish-food/tetra%20bites.jpg',
        altText: 'Tetra Bites aquarium fish food',
      },
    ],
    stockQuantity: 25, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Taiyo',
    slug: 'taiyo',
    description: 'Balanced everyday aquarium fish food pellets supporting healthy growth and color.',
    sku: 'RPP-FOOD-TAIYO',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish-food',
    images: [
      {
        url: '/rppProducts/fish-food/taiyo.jpg',
        altText: 'Taiyo aquarium fish food',
      },
    ],
    stockQuantity: 25, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Filter',
    slug: 'filter',
    description: 'Reliable freshwater aquarium filter to keep water clear, oxygenated, and healthy.',
    sku: 'RPP-ACC-FILTER',
    price: 500, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'accessories',
    images: [
      {
        url: '/rppProducts/accessories/filter.jpg',
        altText: 'Aquarium filter accessory',
      },
    ],
    stockQuantity: 10, // PLACEHOLDER stock
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Air Motor',
    slug: 'air-motor',
    description: 'Quiet aquarium air motor for steady aeration and water surface circulation.',
    sku: 'RPP-ACC-AIR-MOTOR',
    price: 400, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'accessories',
    images: [
      {
        url: '/rppProducts/accessories/air%20motor.jpg',
        altText: 'Aquarium air motor pump',
      },
    ],
    stockQuantity: 10, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Red Shrimp',
    slug: 'red-shrimp',
    description: 'Bright freshwater Red Shrimp ideal for planted aquariums and nano tanks.',
    sku: 'RPP-SHRIMP-RED',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'shrimps',
    images: [
      {
        url: '/rppProducts/Shrimps/redshrimp.jpg',
        altText: 'Red Shrimp in a planted aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: true,
  },
  {
    name: 'Cardinal Shrimp',
    slug: 'cardinal-shrimp',
    description: 'Distinctive ornamental Cardinal Shrimp suited for dedicated freshwater shrimp setups.',
    sku: 'RPP-SHRIMP-CARDINAL',
    price: 300, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'shrimps',
    images: [
      {
        url: '/rppProducts/Shrimps/cardinal%20shrimp.webp',
        altText: 'Cardinal Shrimp freshwater aquarium shrimp',
      },
    ],
    stockQuantity: 10, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Cardinia Shrimp',
    slug: 'cardinia-shrimp',
    description: 'Ornamental freshwater Cardinia Shrimp popular for peaceful planted aquascapes.',
    sku: 'RPP-SHRIMP-CARDINIA',
    price: 250, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'shrimps',
    images: [
      {
        url: '/rppProducts/Shrimps/cardinia%20shrimp.jpg',
        altText: 'Cardinia Shrimp in a freshwater aquarium',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Zebra Snail',
    slug: 'zebra-snail',
    description: 'Striped freshwater Zebra Snail that helps keep aquarium glass and decor clean.',
    sku: 'RPP-SNAIL-ZEBRA',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'snails',
    images: [
      {
        url: '/rppProducts/Shrimps/Snail/zebra%20snail.jpg',
        altText: 'Zebra Snail in a freshwater aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Apple Snail',
    slug: 'apple-snail',
    description: 'Peaceful freshwater Apple Snail well suited as a tank clean-up companion.',
    sku: 'RPP-SNAIL-APPLE',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'snails',
    images: [
      {
        url: '/rppProducts/Shrimps/Snail/apple%20snail.jpg',
        altText: 'Apple Snail in a freshwater aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Albino Full Red Guppy',
    slug: 'albino-full-red-guppy',
    description: 'Striking ruby-red Albino Full Red Guppy ideal for vibrant planted community tanks.',
    sku: 'RPP-FISH-ALBINO-FULL-RED-GUPPY',
    price: 250, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/albinoFullRedGuppy.jpg',
        altText: 'Albino Full Red Guppy freshwater aquarium fish',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Orange Rice Fish',
    slug: 'orange-rice-fish',
    description: 'Hardy, peaceful Orange Medaka Rice Fish well suited for nano tanks and patio ponds.',
    sku: 'RPP-FISH-ORANGE-RICE-FISH',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/orangeRice%20fish.jpg',
        altText: 'Orange Rice Fish in a freshwater aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Green Terror',
    slug: 'green-terror',
    description: 'Bold, iridescent Green Terror cichlid with metallic green-blue markings for spacious tanks.',
    sku: 'RPP-FISH-GREEN-TERROR',
    price: 300, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/greenTerror.webp',
        altText: 'Green Terror freshwater cichlid fish',
      },
    ],
    stockQuantity: 10, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Blue Rice Fish',
    slug: 'blue-rice-fish',
    description: 'Shimmering Blue Medaka Rice Fish that thrives in peaceful planted and nano setups.',
    sku: 'RPP-FISH-BLUE-RICE-FISH',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/blueRiceFish.avif',
        altText: 'Blue Rice Fish freshwater aquarium fish',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Jewel Fish',
    slug: 'jewel-fish',
    description: 'Vivid red-and-blue spotted Jewel Cichlid that brings striking color to cichlid aquariums.',
    sku: 'RPP-FISH-JEWEL-FISH',
    price: 200, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/jewelveFish.webp',
        altText: 'Jewel Fish freshwater aquarium cichlid',
      },
    ],
    stockQuantity: 12, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Blue Polar Parrot',
    slug: 'blue-polar-parrot',
    description: 'Charming, rounded Blue Polar Parrot cichlid with icy-blue stripes and active personality.',
    sku: 'RPP-FISH-BLUE-POLAR-PARROT',
    price: 250, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/bluePolarParrot.jpg',
        altText: 'Blue Polar Parrot freshwater aquarium fish',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Lamp Eye Tetra',
    slug: 'lamp-eye-tetra',
    description: 'Peaceful schooling Lamp Eye Tetra with bright glowing blue eyes for planted tanks.',
    sku: 'RPP-FISH-LAMP-EYE-TETRA',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/lampEyeTetra.jpg',
        altText: 'Lamp Eye Tetra schooling freshwater fish',
      },
    ],
    stockQuantity: 25, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'White Polar Parrot',
    slug: 'white-polar-parrot',
    description: 'Pearl-white Polar Parrot cichlid with a compact body, easy care, and lively swimming.',
    sku: 'RPP-FISH-WHITE-POLAR-PARROT',
    price: 250, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'fish',
    images: [
      {
        url: '/rppProducts/fish/whitePolarParrot.avif',
        altText: 'White Polar Parrot freshwater aquarium fish',
      },
    ],
    stockQuantity: 15, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Water Wisteria',
    slug: 'water-wisteria',
    description: 'Fast-growing lacy green Water Wisteria stem plant great for beginners and water clarity.',
    sku: 'RPP-PLANT-WATER-WISTERIA',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/Wisteria.jpg',
        altText: 'Water Wisteria freshwater aquarium plant',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Red Cabomba Plant',
    slug: 'red-cabomba-plant',
    description: 'Feathery reddish-bronze Red Cabomba background stem plant for lush planted aquascapes.',
    sku: 'RPP-PLANT-RED-CABOMBA',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/redCabombaplant.avif',
        altText: 'Red Cabomba freshwater aquarium plant',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Duckweed Large',
    slug: 'duckweed-large',
    description: 'Natural floating large-leaf Duckweed that absorbs excess nutrients and shades shy fish.',
    sku: 'RPP-PLANT-DUCKWEED-LARGE',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/duckweedLarge.webp',
        altText: 'Large Duckweed floating aquarium plant',
      },
    ],
    stockQuantity: 25, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Duckweed Small',
    slug: 'duckweed-small',
    description: 'Fine floating small-leaf Duckweed ideal for nano aquariums, shrimp tanks, and fry cover.',
    sku: 'RPP-PLANT-DUCKWEED-SMALL',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/duckweedSmall.jpg',
        altText: 'Small Duckweed floating aquarium plant',
      },
    ],
    stockQuantity: 25, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Green Cabomba Plant',
    slug: 'green-cabomba-plant',
    description: 'Bright green fan-leafed Green Cabomba stem plant that oxygenates water and shelters fish.',
    sku: 'RPP-PLANT-GREEN-CABOMBA',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'plants',
    images: [
      {
        url: '/rppProducts/plants/greenCabombaplant.jpg',
        altText: 'Green Cabomba freshwater aquarium plant',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Assassin Snail',
    slug: 'assassin-snail',
    description: 'Striped freshwater Assassin Snail that naturally helps control pest snail populations.',
    sku: 'RPP-SNAIL-ASSASSIN',
    price: 150, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'snails',
    images: [
      {
        url: '/rppProducts/snails/assassinSnails.avif',
        altText: 'Assassin Snail in a freshwater aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
    isActive: true,
    isFeatured: false,
  },
  {
    name: 'Red Ramshorn Snail',
    slug: 'red-ramshorn-snail',
    description: 'Colorful Red Ramshorn Snail that grazes on algae and leftover food in planted tanks.',
    sku: 'RPP-SNAIL-RED-RAMSHORN',
    price: 100, // PLACEHOLDER price
    discountPrice: null,
    categorySlug: 'snails',
    images: [
      {
        url: '/rppProducts/snails/redRamsHornSnail.jpeg',
        altText: 'Red Ramshorn Snail in a freshwater aquarium',
      },
    ],
    stockQuantity: 20, // PLACEHOLDER stock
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
