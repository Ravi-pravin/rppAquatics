import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  FAVICON_FALLBACK_SRC,
  applySiteIcons,
  resolveImageUrl,
} from '../src/utils/imageUrl.js';

const mocks = vi.hoisted(() => ({
  listProducts: vi.fn(),
  listCategories: vi.fn(),
  createProduct: vi.fn(),
  createCategory: vi.fn(),
}));

vi.mock('../src/api/adminApi.js', () => ({
  listProducts: mocks.listProducts,
  listCategories: mocks.listCategories,
}));

vi.mock('../src/api/productApi.js', () => ({
  createProduct: mocks.createProduct,
  updateProduct: vi.fn(),
  deleteProduct: vi.fn(),
}));

vi.mock('../src/api/categoryApi.js', () => ({
  createCategory: mocks.createCategory,
  updateCategory: vi.fn(),
  deleteCategory: vi.fn(),
}));

import AdminProductsPage from '../src/admin/AdminProductsPage.jsx';
import AdminCategoriesPage from '../src/admin/AdminCategoriesPage.jsx';

beforeEach(() => {
  mocks.listProducts.mockReset();
  mocks.listCategories.mockReset();
  mocks.createProduct.mockReset();
  mocks.createCategory.mockReset();

  mocks.listProducts.mockResolvedValue({
    products: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  });
  mocks.listCategories.mockResolvedValue({
    categories: [],
    pagination: { page: 1, limit: 20, total: 0, totalPages: 1 },
  });
});

afterEach(() => {
  cleanup();
  document.head.querySelectorAll('link[rel="icon"], link[rel="apple-touch-icon"]').forEach((node) => {
    node.remove();
  });
});

describe('Site icons and Admin image path forms', () => {
  it('applies ImageKit logo favicon and apple-touch-icon when base URL is set, and SVG fallback otherwise', () => {
    applySiteIcons(document, 'https://ik.imagekit.io/demo/');

    const iconLink = document.head.querySelector('link[rel="icon"]');
    const touchLink = document.head.querySelector('link[rel="apple-touch-icon"]');
    expect(iconLink?.getAttribute('href')).toBe(
      'https://ik.imagekit.io/demo/rppProducts/aquarium/logo.jpg'
    );
    expect(iconLink?.getAttribute('type')).toBe('image/jpeg');
    expect(touchLink?.getAttribute('href')).toBe(
      'https://ik.imagekit.io/demo/rppProducts/aquarium/logo.jpg'
    );

    applySiteIcons(document, '');
    expect(iconLink?.getAttribute('href')).toBe(FAVICON_FALLBACK_SRC);
    expect(iconLink?.getAttribute('type')).toBe('image/svg+xml');
    expect(touchLink?.getAttribute('href')).toBe(FAVICON_FALLBACK_SRC);
  });

  it('allows %20, capitals, and nested ImageKit paths in AdminProductsPage with preview via imageUrl.js', async () => {
    const nestedPath = '/rppProducts/Shrimps/Snail/zebra%20snail.jpg';
    render(
      <MemoryRouter>
        <AdminProductsPage />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add product' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add image URL' }));

    const imageInput = screen.getByLabelText('Image URL or path 1');
    expect(imageInput.getAttribute('type')).toBe('text');
    fireEvent.change(imageInput, { target: { value: nestedPath } });
    expect(imageInput.value).toBe(nestedPath);

    const preview = screen.getByAltText('Product preview 1');
    expect(preview.getAttribute('src')).toBe(resolveImageUrl(nestedPath));
  });

  it('allows %20 and nested ImageKit paths in AdminCategoriesPage, renders preview, and submits exact path', async () => {
    const categoryPath = '/rppProducts/fish/gold%20fish.webp';
    mocks.createCategory.mockResolvedValue({ id: 'cat-1', name: 'Fish' });

    render(
      <MemoryRouter>
        <AdminCategoriesPage />
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Add category' }));
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Fish' } });

    const imageInput = screen.getByLabelText('Image URL or path');
    expect(imageInput.getAttribute('type')).toBe('text');
    fireEvent.change(imageInput, { target: { value: categoryPath } });
    expect(imageInput.value).toBe(categoryPath);

    const preview = screen.getByAltText('Fish');
    expect(preview.getAttribute('src')).toBe(resolveImageUrl(categoryPath));

    fireEvent.click(screen.getByRole('button', { name: 'Save category' }));

    await waitFor(() => {
      expect(mocks.createCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Fish',
          image: { url: categoryPath, altText: '' },
        })
      );
    });
  });
});
