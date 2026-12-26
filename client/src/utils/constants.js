export const APP_NAME = 'RPP Aquatics';

export const APP_TAGLINE = 'Nature in every tank';

export const API_PREFIX = '/api/v1';

export const NAV_LINKS = [
  { label: 'Home', to: '/', visibility: 'always' },
  { label: 'Products', to: '/products', visibility: 'always' },
  { label: 'Cart', to: '/cart', visibility: 'customer' },
  { label: 'Orders', to: '/orders', visibility: 'customer' },
  { label: 'Sign in', to: '/login', visibility: 'guest' },
  { label: 'Register', to: '/register', visibility: 'guest' },
  { label: 'Account', to: '/account', visibility: 'auth' },
  { label: 'Admin', to: '/admin', visibility: 'admin' },
];

export const filterNavLinks = (links, { isAuthenticated, user }) =>
  links.filter((link) => {
    if (link.visibility === 'auth') return isAuthenticated;
    if (link.visibility === 'guest') return !isAuthenticated;
    if (link.visibility === 'admin') return isAuthenticated && user?.role === 'admin';
    if (link.visibility === 'customer') return isAuthenticated && user?.role === 'customer';
    return true;
  });
