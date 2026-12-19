export const APP_NAME = 'RPP Aquatics';

export const APP_TAGLINE = 'Nature in every tank';

export const API_PREFIX = '/api/v1';

export const NAV_LINKS = [
  { label: 'Home', to: '/', visibility: 'always' },
  { label: 'Products', to: '/products', visibility: 'always' },
  { label: 'Cart', to: '/cart', visibility: 'auth' },
  { label: 'Wishlist', to: '/wishlist', visibility: 'auth' },
  { label: 'Orders', to: '/orders', visibility: 'customer' },
  { label: 'Log in', to: '/login', visibility: 'guest' },
  { label: 'Register', to: '/register', visibility: 'guest' },
  { label: 'Account', to: '/account', visibility: 'auth' },
  { label: 'Admin', to: '/admin', visibility: 'admin' },
];