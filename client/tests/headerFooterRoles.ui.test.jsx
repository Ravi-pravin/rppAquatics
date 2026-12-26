import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { APP_NAME, APP_TAGLINE, NAV_LINKS } from '../src/utils/constants.js';

const mocks = vi.hoisted(() => ({
  auth: { isAuthenticated: false, user: null },
  cart: { itemCount: 0 },
}));

vi.mock('../src/hooks/useApp.js', () => ({
  useApp: () => ({
    appName: APP_NAME,
    tagline: APP_TAGLINE,
    navLinks: NAV_LINKS,
  }),
}));

vi.mock('../src/hooks/useAuth.js', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('../src/hooks/useCart.js', () => ({
  useCart: () => mocks.cart,
}));

import Header from '../src/components/Header.jsx';
import Footer from '../src/components/Footer.jsx';

const LocationProbe = () => {
  const location = useLocation();
  return <output data-testid="current-location">{`${location.pathname}${location.search}`}</output>;
};

const renderShell = (initialPath = '/') =>
  render(
    <MemoryRouter initialEntries={[initialPath]}>
      <Header />
      <LocationProbe />
      <Footer />
    </MemoryRouter>
  );

beforeEach(() => {
  mocks.auth = { isAuthenticated: false, user: null };
  mocks.cart = { itemCount: 0 };
});

afterEach(() => cleanup());

describe('Header and Footer role-based navigation', () => {
  it('shows only guest navigation links for unauthenticated visitors and never shows Wishlist or Admin', () => {
    renderShell();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const footerNav = screen.getByRole('navigation', { name: 'Footer navigation' });

    for (const nav of [primaryNav, footerNav]) {
      expect(within(nav).getByRole('link', { name: 'Home' })).toBeTruthy();
      expect(within(nav).getByRole('link', { name: 'Products' })).toBeTruthy();
      expect(within(nav).getByRole('link', { name: 'Sign in' })).toBeTruthy();
      expect(within(nav).getByRole('link', { name: 'Register' })).toBeTruthy();

      expect(within(nav).queryByRole('link', { name: /admin/i })).toBeNull();
      expect(within(nav).queryByRole('link', { name: /cart/i })).toBeNull();
      expect(within(nav).queryByRole('link', { name: /orders/i })).toBeNull();
      expect(within(nav).queryByRole('link', { name: /account/i })).toBeNull();
      expect(within(nav).queryByRole('link', { name: /profile/i })).toBeNull();
      expect(within(nav).queryByRole('link', { name: /wishlist/i })).toBeNull();
    }
  });

  it('shows customer links with cart badge and profile avatar icon (including Google photo) while hiding Admin, Sign in, and Register', () => {
    mocks.auth = {
      isAuthenticated: true,
      user: {
        name: 'Asha Menon',
        role: 'customer',
        avatarUrl: 'https://lh3.googleusercontent.com/a/asha-photo=s96-c',
      },
    };
    mocks.cart = { itemCount: 3 };

    renderShell();

    const primaryNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const footerNav = screen.getByRole('navigation', { name: 'Footer navigation' });

    expect(within(primaryNav).getByRole('link', { name: 'Home' })).toBeTruthy();
    expect(within(primaryNav).getByRole('link', { name: 'Products' })).toBeTruthy();
    expect(within(primaryNav).getByRole('link', { name: /Cart/ })).toBeTruthy();
    expect(within(primaryNav).getByText('3')).toBeTruthy();
    expect(within(primaryNav).getByRole('link', { name: 'Orders' })).toBeTruthy();

    const profileLink = within(primaryNav).getByRole('link', { name: 'Asha Menon profile' });
    expect(profileLink.getAttribute('href')).toBe('/account');
    const avatarImage = profileLink.querySelector('img.profile-avatar-img');
    expect(avatarImage).toBeTruthy();
    expect(avatarImage.getAttribute('src')).toBe(
      'https://lh3.googleusercontent.com/a/asha-photo=s96-c'
    );
    expect(avatarImage.getAttribute('referrerpolicy')).toBe('no-referrer');

    expect(within(primaryNav).queryByRole('link', { name: /admin/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /sign in/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /register/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /wishlist/i })).toBeNull();

    expect(within(footerNav).getByRole('link', { name: 'Cart' })).toBeTruthy();
    expect(within(footerNav).getByRole('link', { name: 'Orders' })).toBeTruthy();
    expect(within(footerNav).getByRole('link', { name: 'Account' })).toBeTruthy();
    expect(within(footerNav).queryByRole('link', { name: /admin/i })).toBeNull();
  });

  it('shows Admin link and fallback SVG profile icon when avatarUrl is absent, hiding Cart and Orders', () => {
    mocks.auth = {
      isAuthenticated: true,
      user: { name: 'Pravin Ravi', role: 'admin', avatarUrl: '' },
    };

    renderShell('/admin');

    const primaryNav = screen.getByRole('navigation', { name: 'Primary navigation' });
    const footerNav = screen.getByRole('navigation', { name: 'Footer navigation' });

    expect(within(primaryNav).getByRole('link', { name: 'Home' })).toBeTruthy();
    expect(within(primaryNav).getByRole('link', { name: 'Products' })).toBeTruthy();
    const profileLink = within(primaryNav).getByRole('link', { name: 'Pravin Ravi profile' });
    expect(profileLink.querySelector('svg.profile-avatar-icon')).toBeTruthy();
    expect(profileLink.querySelector('img')).toBeNull();
    expect(within(primaryNav).getByRole('link', { name: 'Admin' })).toBeTruthy();

    expect(within(primaryNav).queryByRole('link', { name: /cart/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /orders/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /sign in/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /register/i })).toBeNull();
    expect(within(primaryNav).queryByRole('link', { name: /wishlist/i })).toBeNull();

    expect(within(footerNav).getByRole('link', { name: 'Admin' })).toBeTruthy();
    expect(within(footerNav).getByRole('link', { name: 'Account' })).toBeTruthy();
    expect(within(footerNav).queryByRole('link', { name: /cart/i })).toBeNull();
    expect(within(footerNav).queryByRole('link', { name: /orders/i })).toBeNull();
  });

  it('opens and closes the mobile menu drawer and routes header search to /products', () => {
    renderShell();

    const menuButton = screen.getByRole('button', { name: 'Open menu' });
    const drawer = document.getElementById('primary-nav-drawer');

    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(drawer?.classList.contains('is-open')).toBe(false);

    fireEvent.click(menuButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('true');
    expect(drawer?.classList.contains('is-open')).toBe(true);

    const closeButton = screen.getByRole('button', { name: 'Close navigation menu' });
    fireEvent.click(closeButton);
    expect(menuButton.getAttribute('aria-expanded')).toBe('false');
    expect(drawer?.classList.contains('is-open')).toBe(false);

    const searchToggle = screen.getByRole('button', { name: 'Search products' });
    fireEvent.click(searchToggle);
    const searchInput = screen.getByRole('searchbox', { name: 'Search products' });
    fireEvent.change(searchInput, { target: { value: 'Java Fern' } });
    fireEvent.submit(searchInput.closest('form'));

    expect(screen.getByTestId('current-location').textContent).toBe('/products?search=Java%20Fern');
  });
});
