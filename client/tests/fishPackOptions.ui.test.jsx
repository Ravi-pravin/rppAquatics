import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  addItem: vi.fn(),
  updateItem: vi.fn(),
  auth: { isAuthenticated: true, user: { id: 'u1', role: 'customer', name: 'Buyer' } },
  cart: { cart: { items: [] }, isLoading: false, isMutating: false },
}));

vi.mock('../src/hooks/useAuth.js', () => ({
  useAuth: () => mocks.auth,
}));

vi.mock('../src/hooks/useCart.js', () => ({
  useCart: () => ({
    ...mocks.cart,
    addItem: mocks.addItem,
    updateItem: mocks.updateItem,
  }),
}));

import ProductCard from '../src/components/ProductCard.jsx';

afterEach(() => {
  mocks.addItem.mockReset();
  mocks.updateItem.mockReset();
  mocks.cart = { cart: { items: [] }, isLoading: false, isMutating: false };
  cleanup();
});

const fishProduct = {
  id: 'fish-1',
  name: 'Albino Full Red Guppy',
  slug: 'albino-full-red-guppy',
  description: 'Vibrant red guppy.',
  price: 100,
  discountPrice: null,
  stockQuantity: 10,
  isActive: true,
  images: [],
};

const plantProduct = {
  id: 'plant-1',
  name: 'Water Wisteria',
  slug: 'water-wisteria',
  description: 'Fast growing stem plant.',
  price: 150,
  discountPrice: null,
  stockQuantity: 10,
  isActive: true,
  images: [],
};

describe('Fish Pair (1M+1F) and Trio (1M+2F) options on ProductCard', () => {
  it('shows Single, Pair (1M+1F), and Trio (1M+2F) on Fish cards, updates price live, and sends selected packOption to cart', async () => {
    mocks.addItem.mockResolvedValue({});

    render(
      <MemoryRouter>
        <ProductCard product={fishProduct} categoryName="Fish" />
      </MemoryRouter>
    );

    expect(screen.getByText('₹100.00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Pair (1M+1F)' }));
    expect(screen.getByText('₹200.00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Trio (1M+2F)' }));
    expect(screen.getByText('₹300.00')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Add to cart' }));

    await waitFor(() => {
      expect(mocks.addItem).toHaveBeenCalledWith('fish-1', 1, 'trio');
    });
  });

  it('does not show Pair or Trio buttons on non-Fish product cards', () => {
    render(
      <MemoryRouter>
        <ProductCard product={plantProduct} categoryName="Plants" />
      </MemoryRouter>
    );

    expect(screen.queryByRole('button', { name: /Pair/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /Trio/i })).toBeNull();
  });

  it('changes button text to Added to cart when product is in cart, and offers Update when switching Fish pack', async () => {
    mocks.cart = {
      cart: {
        items: [{ productId: 'fish-1', packOption: 'single', quantity: 1 }],
      },
      isLoading: false,
      isMutating: false,
    };
    mocks.updateItem.mockResolvedValue({});

    render(
      <MemoryRouter>
        <ProductCard product={fishProduct} categoryName="Fish" />
      </MemoryRouter>
    );

    const addedLink = screen.getByRole('link', { name: 'Added to cart' });
    expect(addedLink.getAttribute('href')).toBe('/cart');

    fireEvent.click(screen.getByRole('button', { name: 'Pair (1M+1F)' }));
    const updateBtn = screen.getByRole('button', { name: 'Update to Pair' });
    fireEvent.click(updateBtn);

    await waitFor(() => {
      expect(mocks.updateItem).toHaveBeenCalledWith('fish-1', 1, 'pair');
    });
  });
});
