const headerMarkup = `
  <header class="site-header" id="site-header">
    <nav class="nav-bar" aria-label="Primary navigation">
      <div class="nav-container">
        <a class="brand" href="./index.html#home" aria-label="RPP Aquatics home">
          <img src="./assets/images/logo.jpg" class="logo" alt="RPP Aquatics logo" />
          <div class="brand-text">
            <span class="brand-name">RPP Aquatics</span>
            <span class="brand-tagline">Nature in every tank</span>
          </div>
        </a>
        <button class="nav-toggle" type="button" aria-label="Open menu" aria-controls="navMenu" aria-expanded="false">
          <i class="fa-solid fa-bars" aria-hidden="true"></i>
        </button>
        <div class="nav-items" id="navMenu">
          <div class="nav-drawer-header">
            <span class="nav-drawer-title">Menu</span>
            <button class="close-menu" type="button" aria-label="Close menu">
              <i class="fa-solid fa-xmark" aria-hidden="true"></i>
            </button>
          </div>
          <ul class="nav-links">
            <li><a class="nav-link" href="./index.html#home">Home</a></li>
            <li><a class="nav-link" href="./products.html">Products</a></li>
            <li><a class="nav-link" href="./about.html">About Us</a></li>
          </ul>
          <div class="nav-actions">
            <a class="nav-item nav-icon-btn" id="cartNavBtn" href="./cart.html" aria-label="Cart">
              <i class="fa-solid fa-bag-shopping" aria-hidden="true"></i>
              <span class="nav-action-label">Cart</span>
            </a>
            <a class="nav-item nav-icon-btn" id="wishlistNavBtn" href="./wishlist.html" aria-label="Wishlist">
              <span class="wishlist-nav-heart" aria-hidden="true">♡</span>
              <span class="nav-action-label">Wishlist</span>
            </a>
            <button class="nav-item nav-icon-btn" id="profileNavBtn" type="button" aria-haspopup="dialog" aria-label="Open account">
              <i class="fa-solid fa-user" aria-hidden="true"></i>
              <span class="nav-label nav-action-label">Profile</span>
            </button>
            <button class="nav-item nav-icon-btn" id="searchToggleBtn" type="button" aria-label="Search" aria-expanded="false" aria-controls="navSearchBar">
              <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
              <span class="nav-action-label">Search</span>
            </button>
          </div>
        </div>
      </div>
      <div class="nav-search-bar" id="navSearchBar" aria-hidden="true">
        <div class="nav-search-inner">
          <label class="search-field" for="siteSearchInput">
            <i class="fa-solid fa-magnifying-glass" aria-hidden="true"></i>
            <span class="sr-only">Search the site</span>
            <input id="siteSearchInput" type="search" placeholder="Search fish, plants, food, accessories..." autocomplete="off" />
          </label>
          <p class="search-note">Use the categories below to browse our current range.</p>
        </div>
      </div>
    </nav>
  </header>
`;

const footerMarkup = `
  <footer class="site-footer">
    <div class="container footer-grid">
      <div class="footer-brand">
        <div class="footer-brand-row">
          <img src="./assets/images/logo.jpg" class="footer-logo" alt="RPP Aquatics logo" loading="lazy" />
          <div>
            <p class="footer-name">RPP Aquatics</p>
            <p class="footer-tagline">Nature in every tank</p>
          </div>
        </div>
        <p class="footer-about">Your trusted destination for aquarium fish, live plants, and aquascaping essentials.</p>
      </div>
      <div class="footer-col">
        <h2 class="footer-heading">Quick Links</h2>
        <ul class="footer-links">
          <li><a href="./index.html#home">Home</a></li>
          <li><a href="./products.html">Products</a></li>
          <li><a href="./about.html">About Us</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2 class="footer-heading">Categories</h2>
        <ul class="footer-links">
          <li><a href="./category.html?category=fish">Fish</a></li>
          <li><a href="./category.html?category=aquarium-plants">Aquarium Plants</a></li>
          <li><a href="./category.html?category=fish-food">Fish Food</a></li>
          <li><a href="./category.html?category=accessories">Accessories</a></li>
          <li><a href="./category.html?category=shrimp">Shrimp</a></li>
          <li><a href="./category.html?category=snails">Snails</a></li>
        </ul>
      </div>
      <div class="footer-col">
        <h2 class="footer-heading">Visit</h2>
        <a class="footer-contact-line" href="tel:8098290455"><i class="fa-solid fa-phone" aria-hidden="true"></i> 8098290455</a>
        <a class="footer-contact-line" href="https://wa.me/918098290455" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-whatsapp" aria-hidden="true"></i> WhatsApp: 8098290455</a>
        <a class="footer-contact-line" href="mailto:pravinravi.p03@gmail.com"><i class="fa-solid fa-envelope" aria-hidden="true"></i> pravinravi.p03@gmail.com</a>
        <a class="footer-contact-line" href="https://www.instagram.com/the_fish_luvr/" target="_blank" rel="noopener noreferrer"><i class="fa-brands fa-instagram" aria-hidden="true"></i> @the_fish_luvr</a>
      </div>
    </div>
    <div class="footer-bottom">
      <div class="container footer-bottom-inner">
        <p class="copyright">Copyright &copy; 2025 RPP Aquatics. All rights reserved.</p>
        <a class="back-to-top" href="./index.html#home">Back to top <i class="fa-solid fa-arrow-up" aria-hidden="true"></i></a>
      </div>
    </div>
  </footer>
`;

const headerPlaceholder = document.querySelector('[data-storefront-header]');
const footerPlaceholder = document.querySelector('[data-storefront-footer]');

if (!headerPlaceholder || !footerPlaceholder) {
  throw new Error('The storefront page is missing its header or footer placeholder.');
}

headerPlaceholder.insertAdjacentHTML('beforebegin', headerMarkup);
headerPlaceholder.remove();
footerPlaceholder.insertAdjacentHTML('beforebegin', footerMarkup);
footerPlaceholder.remove();

await import('./script.js');
await import('./auth.js');
await import('./storefront.js');
