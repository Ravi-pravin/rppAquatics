export const categories = {
  fish: {
    name: 'Fish',
    description: 'Explore the freshwater fish available from RPP Aquatics.',
    badge: 'Fish',
  },
  'aquarium-plants': {
    name: 'Aquarium Plants',
    description: 'Browse live plants for natural aquarium landscapes.',
    badge: 'Live plant',
  },
  'fish-food': {
    name: 'Fish Food & Nutrition',
    description: 'Browse fish foods and nutrition products.',
    badge: 'Fish food',
  },
  accessories: {
    name: 'Accessories',
    description: 'Find equipment and essentials for your aquarium.',
    badge: 'Accessory',
  },
  shrimp: {
    name: 'Shrimp',
    description: 'Explore freshwater shrimp available from RPP Aquatics.',
    badge: 'Shrimp',
  },
  snails: {
    name: 'Snails',
    description: 'Browse aquarium snails available from RPP Aquatics.',
    badge: 'Snail',
  },
};

export const products = [
  { id: 'betta-fish', category: 'fish', name: 'Betta Fish', image: 'betta.jpg', alt: 'Betta fish', description: 'A vibrant favourite for freshwater aquariums.' },
  { id: 'goldfish', category: 'fish', name: 'Goldfish', image: 'gold fish.webp', alt: 'Goldfish' },
  { id: 'guppy', category: 'fish', name: 'Guppy', image: 'guppy.webp', alt: 'Guppy fish' },
  { id: 'molly', category: 'fish', name: 'Molly', image: 'molly.webp', alt: 'Molly fish' },
  { id: 'amazon-sword', category: 'aquarium-plants', name: 'Amazon Sword', image: 'amazon sward.jpg', alt: 'Amazon sword aquarium plant', description: 'A classic green plant for natural aquascapes.' },
  { id: 'water-lily', category: 'aquarium-plants', name: 'Water Lily', image: 'lily.webp', alt: 'Aquatic water lily' },
  { id: 'aquarium-moss', category: 'aquarium-plants', name: 'Aquarium Moss', image: 'moss.avif', alt: 'Aquarium moss' },
  { id: 'tetra-bites', category: 'fish-food', name: 'Tetra Bites', image: 'tetra bites.jpg', alt: 'Tetra Bites fish food' },
  { id: 'taiyo-grow', category: 'fish-food', name: 'Taiyo Grow+', image: 'taiyo.jpg', alt: 'Taiyo Grow+ fish food' },
  { id: 'air-pump', category: 'accessories', name: 'Air Pump', image: 'air motor.jpg', alt: 'Aquarium air pump', description: 'Essential support for a healthy aquarium setup.' },
  { id: 'aquarium-filter', category: 'accessories', name: 'Aquarium Filter', image: 'filter.jpg', alt: 'Aquarium filter' },
  { id: 'red-shrimp', category: 'shrimp', name: 'Red Shrimp', image: 'redshrimp.jpg', alt: 'Red freshwater shrimp', description: 'Adds colour and life to planted tanks.' },
  { id: 'cardinal-shrimp', category: 'shrimp', name: 'Cardinal Shrimp', image: 'cardinal shrimp.webp', alt: 'Cardinal shrimp' },
  { id: 'cardinia-shrimp', category: 'shrimp', name: 'Cardinia Shrimp', image: 'cardinia shrimp.jpg', alt: 'Cardinia shrimp' },
  { id: 'apple-snail', category: 'snails', name: 'Apple Snail', image: 'apple snail.jpg', alt: 'Apple snail' },
  { id: 'zebra-snail', category: 'snails', name: 'Zebra Snail', image: 'zebra snail.jpg', alt: 'Zebra snail' },
];

const productById = new Map(products.map((product) => [product.id, product]));
const cartStorageKey = 'rpp-aquatics:static-cart:v1';
const wishlistStorageKey = 'rpp-aquatics:static-wishlist:v1';
const featuredProductIds = ['betta-fish', 'amazon-sword', 'red-shrimp', 'air-pump'];
let feedbackTimeout;

const showFeedback = (message, isError = false) => {
  let feedback = document.getElementById('store-feedback');
  if (!feedback) {
    feedback = document.createElement('p');
    feedback.id = 'store-feedback';
    feedback.className = 'store-feedback';
    feedback.setAttribute('role', 'status');
    feedback.setAttribute('aria-live', 'polite');
    document.body.append(feedback);
  }

  feedback.textContent = message;
  feedback.classList.toggle('is-error', isError);
  feedback.classList.add('is-visible');
  window.clearTimeout(feedbackTimeout);
  feedbackTimeout = window.setTimeout(() => feedback.classList.remove('is-visible'), 2800);
};

const readStoredArray = (key) => {
  let serialized;
  try {
    serialized = window.localStorage.getItem(key);
  } catch (error) {
    console.error(`Unable to read storefront data from ${key}.`, error);
    showFeedback('Saved cart or wishlist data is unavailable in this browser.', true);
    return [];
  }

  if (serialized === null) return [];

  try {
    const parsed = JSON.parse(serialized);
    if (Array.isArray(parsed)) return parsed;
    console.error(`Saved storefront data in ${key} is not a list.`);
  } catch (error) {
    console.error(`Unable to parse storefront data in ${key}.`, error);
  }

  showFeedback('Some saved cart or wishlist data could not be read.', true);
  return [];
};

const writeStoredArray = (key, value) => {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.error(`Unable to save storefront data to ${key}.`, error);
    showFeedback('Your change could not be saved. Check browser storage and try again.', true);
    return false;
  }
};

export const getCartItems = () => {
  const quantities = new Map();
  for (const item of readStoredArray(cartStorageKey)) {
    if (!item || typeof item.productId !== 'string' || !productById.has(item.productId)) continue;
    if (!Number.isSafeInteger(item.quantity) || item.quantity < 1) continue;
    const total = (quantities.get(item.productId) || 0) + item.quantity;
    if (Number.isSafeInteger(total)) quantities.set(item.productId, total);
  }
  return [...quantities].map(([productId, quantity]) => ({ productId, quantity }));
};

export const getWishlistIds = () => {
  const ids = new Set();
  for (const productId of readStoredArray(wishlistStorageKey)) {
    if (typeof productId === 'string' && productById.has(productId)) ids.add(productId);
  }
  return [...ids];
};

const saveCart = (items) => {
  if (!writeStoredArray(cartStorageKey, items)) return false;
  window.dispatchEvent(new Event('storefront:cart-change'));
  return true;
};

const saveWishlist = (ids) => {
  if (!writeStoredArray(wishlistStorageKey, ids)) return false;
  window.dispatchEvent(new Event('storefront:wishlist-change'));
  return true;
};

export const addToCart = (productId) => {
  if (!productById.has(productId)) {
    showFeedback('This product is not available in the catalog.', true);
    return false;
  }

  const items = getCartItems();
  const existing = items.find((item) => item.productId === productId);
  if (existing) {
    if (existing.quantity === Number.MAX_SAFE_INTEGER) {
      showFeedback('The maximum cart quantity has been reached.', true);
      return false;
    }
    existing.quantity += 1;
  } else {
    items.push({ productId, quantity: 1 });
  }

  return saveCart(items);
};

export const ensureCartItem = (productId) => {
  if (!productById.has(productId)) {
    showFeedback('This product is not available in the catalog.', true);
    return false;
  }

  const items = getCartItems();
  if (items.some((item) => item.productId === productId)) return true;
  items.push({ productId, quantity: 1 });
  return saveCart(items);
};

export const setCartQuantity = (productId, quantity) => {
  if (!Number.isSafeInteger(quantity) || quantity < 1) return false;
  const items = getCartItems();
  const item = items.find((entry) => entry.productId === productId);
  if (!item) return false;
  item.quantity = quantity;
  return saveCart(items);
};

export const removeCartItem = (productId) => {
  const items = getCartItems().filter((item) => item.productId !== productId);
  return saveCart(items);
};

export const toggleWishlist = (productId) => {
  if (!productById.has(productId)) {
    showFeedback('This product is not available in the catalog.', true);
    return false;
  }

  const ids = getWishlistIds();
  const index = ids.indexOf(productId);
  const wasSaved = index !== -1;
  if (wasSaved) ids.splice(index, 1);
  else ids.push(productId);

  return saveWishlist(ids) ? !wasSaved : null;
};

export const removeWishlistItem = (productId) => {
  return saveWishlist(getWishlistIds().filter((id) => id !== productId));
};

const formatPrice = (price) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(price);

const makeButton = (text, className, action, productId, ariaLabel = text) => {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = text;
  button.dataset.storeAction = action;
  button.dataset.productId = productId;
  button.setAttribute('aria-label', ariaLabel);
  return button;
};

export const createProductCard = (product, { headingLevel = 2, wishlistPage = false, savedIds } = {}) => {
  const card = document.createElement('article');
  card.className = 'product-card';
  card.dataset.productId = product.id;

  const media = document.createElement('div');
  media.className = 'product-media';
  const image = document.createElement('img');
  image.src = `./assets/images/${product.image}`;
  image.alt = product.alt;
  image.loading = 'lazy';
  image.decoding = 'async';
  media.append(image);

  const badge = document.createElement('span');
  badge.className = 'product-badge';
  badge.textContent = categories[product.category].badge;
  media.append(badge);

  const body = document.createElement('div');
  body.className = 'product-body';
  const name = document.createElement(`h${headingLevel}`);
  name.className = 'product-name';
  name.textContent = product.name;
  body.append(name);

  if (product.description) {
    const description = document.createElement('p');
    description.className = 'product-meta';
    description.textContent = product.description;
    body.append(description);
  }

  const footer = document.createElement('div');
  footer.className = 'product-footer';
  const priceOrAvailability = document.createElement('span');
  priceOrAvailability.className = 'product-note';
  priceOrAvailability.textContent = Number.isFinite(product.price)
    ? formatPrice(product.price)
    : 'Availability on enquiry';
  footer.append(priceOrAvailability);
  body.append(footer);

  const actions = document.createElement('div');
  actions.className = 'product-actions';
  actions.append(makeButton('Add to Cart', 'btn btn-primary store-button add-to-cart', 'add-to-cart', product.id));
  actions.append(makeButton('Buy Now', 'btn btn-outline store-button buy-now', 'buy-now', product.id));

  const isSaved = (savedIds || getWishlistIds()).includes(product.id);
  const heart = document.createElement('button');
  heart.type = 'button';
  heart.className = `wishlist-toggle${isSaved ? ' is-saved' : ''}`;
  heart.dataset.storeAction = 'toggle-wishlist';
  heart.dataset.productId = product.id;
  heart.setAttribute('aria-pressed', String(isSaved));
  heart.setAttribute('aria-label', `${isSaved ? 'Remove' : 'Add'} ${product.name} ${isSaved ? 'from' : 'to'} wishlist`);
  heart.title = isSaved ? 'Remove from wishlist' : 'Add to wishlist';
  const heartGlyph = document.createElement('span');
  heartGlyph.className = 'wishlist-heart';
  heartGlyph.setAttribute('aria-hidden', 'true');
  heartGlyph.textContent = isSaved ? '♥' : '♡';
  heart.append(heartGlyph);
  actions.append(heart);

  if (wishlistPage) {
    actions.append(
      makeButton('Remove from Wishlist', 'wishlist-remove-button', 'remove-wishlist', product.id),
    );
  }

  body.append(actions);
  card.append(media, body);
  return card;
};

const renderProductGrid = (container, items, options = {}) => {
  container.replaceChildren();
  const savedIds = getWishlistIds();
  for (const product of items) {
    container.append(createProductCard(product, { ...options, savedIds }));
  }
};

const createEmptyMessage = (message) => {
  const wrapper = document.createElement('div');
  wrapper.className = 'storefront-empty';
  const text = document.createElement('p');
  text.textContent = message;
  wrapper.append(text);
  return wrapper;
};

const showCategoryMessage = (element, text, role = 'status') => {
  element.replaceChildren(document.createTextNode(`${text} `));
  const link = document.createElement('a');
  link.href = './index.html#categories';
  link.textContent = 'Browse all categories';
  element.append(link);
  element.setAttribute('role', role);
  element.hidden = false;
};

const renderCategoryPage = () => {
  const container = document.getElementById('category-products');
  if (!container) return;

  const key = new URLSearchParams(window.location.search).get('category');
  const category = categories[key];
  const title = document.getElementById('category-title');
  const description = document.getElementById('category-description');
  const message = document.getElementById('category-message');

  if (!category) {
    title.textContent = 'Category not found';
    description.textContent = 'This category is not available.';
    container.hidden = true;
    showCategoryMessage(message, 'We could not find that category.', 'alert');
    document.title = 'Category not found | RPP Aquatics';
    return;
  }

  title.textContent = category.name;
  description.textContent = category.description;
  document.title = `${category.name} | RPP Aquatics`;

  const categoryProducts = products.filter((product) => product.category === key);
  if (!categoryProducts.length) {
    container.hidden = true;
    showCategoryMessage(message, 'There are no products listed in this category yet.');
    return;
  }

  message.hidden = true;
  container.hidden = false;
  renderProductGrid(container, categoryProducts);
};

const renderFeaturedProducts = () => {
  const container = document.getElementById('featured-product-grid');
  if (!container) return;
  renderProductGrid(container, featuredProductIds.map((id) => productById.get(id)), { headingLevel: 3 });
};

const renderProductsPage = () => {
  const container = document.getElementById('all-products-grid');
  if (!container) return;
  renderProductGrid(container, products, { headingLevel: 2 });
};

const createCartLine = ({ productId, quantity }, { controls = true } = {}) => {
  const product = productById.get(productId);
  const line = document.createElement('article');
  line.className = 'cart-line';

  const image = document.createElement('img');
  image.src = `./assets/images/${product.image}`;
  image.alt = product.alt;
  image.loading = 'lazy';
  image.decoding = 'async';

  const details = document.createElement('div');
  details.className = 'cart-line-details';
  const name = document.createElement('h2');
  name.textContent = product.name;
  const category = document.createElement('p');
  category.textContent = categories[product.category].name;
  const price = document.createElement('p');
  price.className = 'cart-line-price';
  price.textContent = Number.isFinite(product.price) ? formatPrice(product.price) : 'Price on enquiry';
  details.append(name, category, price);

  line.append(image, details);
  if (!controls) return line;

  const actions = document.createElement('div');
  actions.className = 'cart-line-actions';
  const quantityControls = document.createElement('div');
  quantityControls.className = 'quantity-controls';
  const decrease = makeButton('−', 'quantity-button', 'decrease-quantity', productId, `Decrease ${product.name} quantity`);
  decrease.disabled = quantity <= 1;
  const quantityLabel = document.createElement('span');
  quantityLabel.className = 'quantity-value';
  quantityLabel.textContent = String(quantity);
  quantityLabel.setAttribute('aria-label', `Quantity ${quantity}`);
  const increase = makeButton('+', 'quantity-button', 'increase-quantity', productId, `Increase ${product.name} quantity`);
  increase.disabled = quantity === Number.MAX_SAFE_INTEGER;
  quantityControls.append(decrease, quantityLabel, increase);
  actions.append(quantityControls, makeButton('Remove', 'cart-remove-button', 'remove-cart', productId, `Remove ${product.name} from cart`));
  line.append(actions);
  return line;
};

const renderCartPage = () => {
  const container = document.getElementById('cart-items');
  if (!container) return;

  const items = getCartItems();
  const summary = document.getElementById('cart-summary');
  const actions = document.getElementById('cart-actions');
  container.replaceChildren();

  if (!items.length) {
    container.append(createEmptyMessage('Your cart is empty.'));
    summary.hidden = true;
    actions.hidden = true;
    return;
  }

  for (const item of items) container.append(createCartLine(item));
  actions.hidden = false;
  summary.replaceChildren();
  summary.hidden = false;

  const allPricesAvailable = items.every(({ productId }) => Number.isFinite(productById.get(productId).price));
  const summaryText = document.createElement('p');
  summaryText.className = 'cart-subtotal';
  summaryText.textContent = allPricesAvailable
    ? `Subtotal: ${formatPrice(items.reduce((total, item) => total + productById.get(item.productId).price * item.quantity, 0))}`
    : 'Prices are confirmed on enquiry; a subtotal is not available.';
  summary.append(summaryText);
};

const renderWishlistPage = () => {
  const container = document.getElementById('wishlist-products');
  if (!container) return;

  const savedIds = getWishlistIds();
  const savedProducts = savedIds.map((id) => productById.get(id));
  container.replaceChildren();
  if (!savedProducts.length) {
    container.classList.remove('product-grid');
    container.append(createEmptyMessage('Your wishlist is empty.'));
    return;
  }

  container.classList.add('product-grid');
  renderProductGrid(container, savedProducts, { wishlistPage: true });
};

const renderPurchasePage = () => {
  const container = document.getElementById('purchase-items');
  if (!container) return;

  const selectedProductId = new URLSearchParams(window.location.search).get('product');
  const selectedProduct = selectedProductId ? productById.get(selectedProductId) : null;
  const selection = document.getElementById('purchase-selection');
  if (selection) {
    selection.textContent = selectedProduct
      ? `Selected product: ${selectedProduct.name}`
      : selectedProductId
        ? 'The selected product could not be found in this catalog.'
        : '';
    selection.hidden = !selection.textContent;
  }

  const items = getCartItems();
  container.replaceChildren();
  if (!items.length) {
    container.append(createEmptyMessage('Your cart is empty. Add a product before continuing.'));
    return;
  }

  for (const item of items) container.append(createCartLine(item, { controls: false }));
};

const updateHeaderCounts = () => {
  const cartCount = getCartItems().reduce((total, item) => total + item.quantity, 0);
  const wishlistCount = getWishlistIds().length;

  document.querySelectorAll('[data-cart-count]').forEach((element) => {
    element.textContent = String(cartCount);
  });
  document.querySelectorAll('[data-wishlist-count]').forEach((element) => {
    element.textContent = String(wishlistCount);
  });

  const cartLink = document.getElementById('cartNavBtn');
  if (cartLink) cartLink.setAttribute('aria-label', `Cart, ${cartCount} ${cartCount === 1 ? 'item' : 'items'}`);
  const wishlistLink = document.getElementById('wishlistNavBtn');
  if (wishlistLink) wishlistLink.setAttribute('aria-label', `Wishlist, ${wishlistCount} ${wishlistCount === 1 ? 'item' : 'items'}`);
};

const handleStoreAction = (event) => {
  const button = event.target.closest('[data-store-action]');
  if (!button) return;

  const { storeAction, productId } = button.dataset;
  const product = productById.get(productId);
  if (!product) {
    showFeedback('This product is not available in the catalog.', true);
    return;
  }

  event.preventDefault();
  switch (storeAction) {
    case 'add-to-cart':
      if (addToCart(productId)) showFeedback(`${product.name} added to cart.`);
      break;
    case 'buy-now':
      if (ensureCartItem(productId)) window.location.href = `./checkout.html?product=${encodeURIComponent(productId)}`;
      break;
    case 'toggle-wishlist': {
      const saved = toggleWishlist(productId);
      if (saved === null) break;
      button.classList.toggle('is-saved', saved);
      button.setAttribute('aria-pressed', String(saved));
      button.setAttribute('aria-label', `${saved ? 'Remove' : 'Add'} ${product.name} ${saved ? 'from' : 'to'} wishlist`);
      button.title = saved ? 'Remove from wishlist' : 'Add to wishlist';
      button.querySelector('.wishlist-heart').textContent = saved ? '♥' : '♡';
      showFeedback(saved ? `${product.name} added to wishlist.` : `${product.name} removed from wishlist.`);
      break;
    }
    case 'remove-wishlist':
      if (removeWishlistItem(productId)) showFeedback(`${product.name} removed from wishlist.`);
      break;
    case 'increase-quantity': {
      const item = getCartItems().find((entry) => entry.productId === productId);
      if (item && setCartQuantity(productId, item.quantity + 1)) showFeedback(`${product.name} quantity updated.`);
      break;
    }
    case 'decrease-quantity': {
      const item = getCartItems().find((entry) => entry.productId === productId);
      if (item && item.quantity > 1 && setCartQuantity(productId, item.quantity - 1)) showFeedback(`${product.name} quantity updated.`);
      break;
    }
    case 'remove-cart':
      if (removeCartItem(productId)) showFeedback(`${product.name} removed from cart.`);
      break;
    default:
      break;
  }
};

const initializeStorefront = () => {
  renderFeaturedProducts();
  renderProductsPage();
  renderCategoryPage();
  renderCartPage();
  renderWishlistPage();
  renderPurchasePage();
  updateHeaderCounts();
  document.addEventListener('click', handleStoreAction);

  window.addEventListener('storefront:cart-change', () => {
    updateHeaderCounts();
    renderCartPage();
    renderPurchasePage();
  });
  window.addEventListener('storefront:wishlist-change', () => {
    updateHeaderCounts();
    renderWishlistPage();
  });
  window.addEventListener('storage', (event) => {
    if (!event.key || event.key === cartStorageKey || event.key === wishlistStorageKey) {
      updateHeaderCounts();
      renderFeaturedProducts();
      renderProductsPage();
      renderCategoryPage();
      renderCartPage();
      renderWishlistPage();
      renderPurchasePage();
    }
  });
};

initializeStorefront();
