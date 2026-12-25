import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  listProducts: vi.fn(),
  listStockPurchases: vi.fn(),
  createStockPurchase: vi.fn(),
}));

vi.mock('../src/api/adminApi.js', () => ({
  listProducts: mocks.listProducts,
  listStockPurchases: mocks.listStockPurchases,
  createStockPurchase: mocks.createStockPurchase,
}));

import AdminStockPurchasesPage from '../src/admin/AdminStockPurchasesPage.jsx';

const products = [
  { id: 'prod-1', name: 'Java Fern', sku: 'PLANT-1', stockQuantity: 10, isActive: true },
  { id: 'prod-2', name: 'Anubias Nana', sku: 'PLANT-2', stockQuantity: 4, isActive: true },
  { id: 'prod-3', name: 'Archived Plant', sku: 'PLANT-3', stockQuantity: 2, isActive: false },
];

const purchaseOne = {
  id: 'sp-1',
  productId: 'prod-1',
  productName: 'Java Fern',
  sku: 'PLANT-1',
  supplierName: 'Aqua Nursery',
  quantity: 5,
  currency: 'INR',
  unitCostMinor: 12000,
  totalCostMinor: 60000,
  purchaseDate: '2026-01-15T00:00:00.000Z',
  notes: 'Fresh batch',
  recordedBy: { id: 'admin-1', name: 'Store Admin' },
};

beforeEach(() => {
  mocks.listProducts.mockReset();
  mocks.listStockPurchases.mockReset();
  mocks.createStockPurchase.mockReset();

  mocks.listProducts.mockResolvedValue({ products, pagination: null });
  mocks.listStockPurchases.mockResolvedValue({
    stockPurchases: [purchaseOne],
    pagination: { page: 1, limit: 20, total: 25, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
  });
});

afterEach(() => cleanup());

describe('AdminStockPurchasesPage', () => {
  it('displays before and after stock preview, records a purchase, and hides inactive products from the form', async () => {
    mocks.createStockPurchase.mockResolvedValue({
      stockPurchase: { ...purchaseOne, id: 'sp-new', quantity: 6 },
      product: { id: 'prod-1', name: 'Java Fern', sku: 'PLANT-1', stockQuantity: 16 },
    });

    render(
      <MemoryRouter>
        <AdminStockPurchasesPage />
      </MemoryRouter>
    );

    const productSelect = await screen.findByLabelText('Product (active only)');
    await waitFor(() => {
      expect(productSelect.textContent).toContain('Java Fern');
    });
    expect(productSelect.textContent).not.toContain('Archived Plant');

    fireEvent.change(productSelect, { target: { value: 'prod-1' } });
    fireEvent.change(screen.getByLabelText('Supplier name'), { target: { value: 'Aqua Nursery' } });
    fireEvent.change(screen.getByLabelText('Quantity'), { target: { value: '6' } });
    fireEvent.change(screen.getByLabelText('Unit cost (INR)'), { target: { value: '120' } });
    fireEvent.change(screen.getByLabelText('Purchase date'), { target: { value: '2026-01-15' } });
    fireEvent.change(screen.getByLabelText('Notes (optional)'), { target: { value: 'Box A' } });

    const preview = screen.getByLabelText('Stock impact preview');
    expect(preview.textContent).toContain('Current stock');
    expect(preview.textContent).toContain('10');
    expect(preview.textContent).toContain('Stock after purchase');
    expect(preview.textContent).toContain('16');

    fireEvent.click(screen.getByRole('button', { name: 'Record stock purchase' }));

    await waitFor(() => {
      expect(mocks.createStockPurchase).toHaveBeenCalledWith({
        productId: 'prod-1',
        supplierName: 'Aqua Nursery',
        quantity: 6,
        unitCost: 120,
        purchaseDate: '2026-01-15',
        notes: 'Box A',
      });
    });

    expect(await screen.findByText('Stock purchase recorded. Java Fern stock is now 16.')).toBeTruthy();
  });

  it('filters purchases by product and supports pagination without edit/delete controls', async () => {
    render(
      <MemoryRouter>
        <AdminStockPurchasesPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Aqua Nursery')).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    expect(screen.queryByRole('button', { name: /edit/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /delete/i })).toBeNull();

    fireEvent.change(screen.getByLabelText('Filter by product'), { target: { value: 'prod-2' } });
    await waitFor(() => {
      expect(mocks.listStockPurchases).toHaveBeenCalledWith({
        page: 1,
        limit: 20,
        product: 'prod-2',
      });
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(mocks.listStockPurchases).toHaveBeenCalledWith({
        page: 2,
        limit: 20,
        product: 'prod-2',
      });
    });
  });
});
