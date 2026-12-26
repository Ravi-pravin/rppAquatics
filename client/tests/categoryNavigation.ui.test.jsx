import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  listCategories: vi.fn(),
  getCategoryBySlug: vi.fn(),
  listProducts: vi.fn(),
}));

vi.mock('../src/api/categoryApi.js', () => ({
  listCategories: mocks.listCategories,
  getCategoryBySlug: mocks.getCategoryBySlug,
}));

vi.mock('../src/api/productApi.js', () => ({
  listProducts: mocks.listProducts,
}));

vi.mock('../src/hooks/useApp.js', () => ({
  useApp: () => ({
    appName: 'RPP Aquatics',
    tagline: 'Nature in every tank',
  }),
}));

vi.mock('../src/hooks/useAuth.js', () => ({
  useAuth: () => ({
    isAuthenticated: false,
    user: null,
  }),
}));

vi.mock('../src/components/AddToCartButton.jsx', () => ({
  default: ({ product }) => <button type="button">Add {product.name} to cart</button>,
}));

import HomePage from '../src/pages/HomePage.jsx';
import ProductsPage from '../src/pages/ProductsPage.jsx';

const categories = [
  {
    id: '64b000000000000000000001',
    name: 'Fish',
    slug: 'fish',
    description: 'Freshwater fish and supplies.',
    image: null,
  },
  {
    id: '64b000000000000000000002',
    name: 'Fish Food',
    slug: 'fish-food',
    description: 'Nutrition for fish.',
    image: null,
  },
];

const fishProduct = {
  id: '74b000000000000000000001',
  name: 'Neon Tetra',
  slug: 'neon-tetra',
  description: 'A small freshwater fish.',
  category: categories[0].id,
  price: 499,
  discountPrice: null,
  stockQuantity: 5,
  inStock: true,
  isFeatured: false,
  images: [],
};

const fishFoodProduct = {
  id: '74b000000000000000000002',
  name: 'Tropical Fish Pellets',
  slug: 'tropical-fish-pellets',
  description: 'Balanced nutrition pellets.',
  category: categories[1].id,
  price: 299,
  discountPrice: null,
  stockQuantity: 8,
  inStock: true,
  isFeatured: false,
  images: [],
};

const LocationProbe = () => {
  const location = useLocation();
  return <p>{`${location.pathname}${location.search}`}</p>;
};

beforeEach(() => {
  mocks.listCategories.mockReset();
  mocks.getCategoryBySlug.mockReset();
  mocks.listProducts.mockReset();
  mocks.listCategories.mockResolvedValue({
    categories,
    pagination: { page: 1, limit: 50, total: 2, totalPages: 1 },
  });
  mocks.getCategoryBySlug.mockImplementation(async (slug) =>
    categories.find((category) => category.slug === slug) || null
  );
  mocks.listProducts.mockImplementation(async (params) => {
    const products = params.category === 'fish-food' ? [fishFoodProduct] : [fishProduct];
    return {
      products,
      pagination: { page: 1, limit: 12, total: 1, totalPages: 1 },
    };
  });
});

afterEach(() => cleanup());

describe('category navigation', () => {
  it('navigates from a Fish home category card to the Fish product listing', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <LocationProbe />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    const fishLink = await screen.findByRole('link', { name: 'Browse Fish' });
    fireEvent.click(fishLink);

    await waitFor(() => {
      expect(screen.getAllByText('Fish').length).toBeGreaterThan(0);
    });
    expect(screen.getByText('/products?category=fish')).toBeTruthy();
    expect(screen.getByText('Neon Tetra')).toBeTruthy();
    expect(mocks.listProducts).toHaveBeenCalledWith(expect.objectContaining({
      category: 'fish',
    }));
  });

  it('opens another category without changing the route back to Home', async () => {
    render(
      <MemoryRouter initialEntries={['/']}>
        <LocationProbe />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    const fishFoodLink = await screen.findByRole('link', { name: 'Browse Fish Food' });
    fireEvent.click(fishFoodLink);

    expect(await screen.findByText('/products?category=fish-food')).toBeTruthy();
    expect(await screen.findByText('Tropical Fish Pellets')).toBeTruthy();
    expect(screen.queryByText('Neon Tetra')).toBeNull();
  });

  it('supports direct slug URLs and shows an invalid-category error instead of redirecting', async () => {
    render(
      <MemoryRouter initialEntries={['/products?category=fish']}>
        <LocationProbe />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('Neon Tetra')).toBeTruthy();
    expect(screen.getByText('/products?category=fish')).toBeTruthy();

    cleanup();
    mocks.getCategoryBySlug.mockResolvedValue(null);
    render(
      <MemoryRouter initialEntries={['/products?category=does-not-exist']}>
        <LocationProbe />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(screen.getByText('/products?category=does-not-exist')).toBeTruthy();
  });

  it('allows selecting multiple category and quick filter tags and clearing all filters with the Clear filters button', async () => {
    mocks.listProducts.mockImplementation(async (params) => {
      const selected = String(params.category || '').split(',').filter(Boolean);
      const products = [];
      if (selected.length === 0 || selected.includes('fish')) products.push(fishProduct);
      if (selected.length === 0 || selected.includes('fish-food')) products.push(fishFoodProduct);
      return {
        products,
        pagination: { page: 1, limit: 12, total: products.length, totalPages: 1 },
      };
    });

    render(
      <MemoryRouter initialEntries={['/products']}>
        <LocationProbe />
        <Routes>
          <Route path="/products" element={<ProductsPage />} />
        </Routes>
      </MemoryRouter>
    );

    const fishTag = await screen.findByRole('button', { name: 'Fish' });
    fireEvent.click(fishTag);

    await waitFor(() => {
      expect(mocks.listProducts).toHaveBeenCalledWith(expect.objectContaining({ category: 'fish' }));
    });

    const fishFoodTag = screen.getByRole('button', { name: 'Fish Food' });
    fireEvent.click(fishFoodTag);

    await waitFor(() => {
      expect(mocks.listProducts).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'fish,fish-food' })
      );
    });

    const featuredTag = screen.getByRole('button', { name: 'Featured' });
    fireEvent.click(featuredTag);

    await waitFor(() => {
      expect(mocks.listProducts).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'fish,fish-food', featured: 'true' })
      );
    });

    fireEvent.click(screen.getByRole('button', { name: /Sort products:/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Price: low to high' }));

    await waitFor(() => {
      expect(mocks.listProducts).toHaveBeenCalledWith(
        expect.objectContaining({ category: 'fish,fish-food', featured: 'true', sort: 'price' })
      );
    });

    const clearButton = screen.getByRole('button', { name: 'Clear filters (4)' });
    fireEvent.click(clearButton);

    await waitFor(() => {
      expect(screen.getByText('/products')).toBeTruthy();
      expect(mocks.listProducts).toHaveBeenLastCalledWith(
        expect.objectContaining({ category: undefined, featured: undefined })
      );
    });
  });
});
