import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  getDashboard: vi.fn(),
}));

vi.mock('../src/api/adminApi.js', () => ({
  getDashboard: mocks.getDashboard,
}));

import AdminDashboardPage from '../src/admin/AdminDashboardPage.jsx';

beforeEach(() => {
  mocks.getDashboard.mockReset();
});

afterEach(() => cleanup());

describe('AdminDashboardPage', () => {
  it('renders inventory, stock purchase, and order summaries with active-product note and tables', async () => {
    mocks.getDashboard.mockResolvedValue({
      inventory: {
        totalProducts: 6,
        activeProducts: 4,
        totalStockUnits: 26,
        outOfStockCount: 1,
        lowStockCount: 2,
        lowStockThreshold: 5,
        attentionProducts: [
          { id: 'p-1', name: 'Zero Plant', sku: 'SKU-ZERO', stockQuantity: 0 },
          { id: 'p-2', name: 'Low Plant', sku: 'SKU-LOW', stockQuantity: 3 },
        ],
      },
      stockPurchases: {
        totalPurchases: 2,
        totalUnitsPurchased: 15,
        totalSpendMinor: 125050,
        recentPurchases: [
          {
            id: 'sp-1',
            productName: 'Low Plant',
            sku: 'SKU-LOW',
            supplierName: 'Aqua Farms',
            quantity: 10,
            totalCostMinor: 100000,
            purchaseDate: '2026-01-15T00:00:00.000Z',
          },
        ],
      },
      orders: {
        totalOrders: 7,
        pending: 2,
        confirmed: 1,
        processing: 1,
        shipped: 1,
        delivered: 1,
        cancelled: 1,
      },
    });

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    expect(
      await screen.findByText(/include active products only/i)
    ).toBeTruthy();
    expect(screen.getByText('Zero Plant')).toBeTruthy();
    expect(screen.getByText('Out of stock')).toBeTruthy();
    expect(screen.getByText('Low stock')).toBeTruthy();
    expect(screen.getByText('₹1,250.50')).toBeTruthy();
    expect(screen.getByText('Aqua Farms')).toBeTruthy();
    expect(screen.getByText('Total orders')).toBeTruthy();
    expect(screen.queryByText(/pending payments/i)).toBeNull();
    expect(screen.queryByText(/paid orders/i)).toBeNull();
  });

  it('renders empty-database all-zero summary without crashing', async () => {
    mocks.getDashboard.mockResolvedValue({
      inventory: {
        totalProducts: 0,
        activeProducts: 0,
        totalStockUnits: 0,
        outOfStockCount: 0,
        lowStockCount: 0,
        lowStockThreshold: 5,
        attentionProducts: [],
      },
      stockPurchases: {
        totalPurchases: 0,
        totalUnitsPurchased: 0,
        totalSpendMinor: 0,
        recentPurchases: [],
      },
      orders: {
        totalOrders: 0,
        pending: 0,
        confirmed: 0,
        processing: 0,
        shipped: 0,
        delivered: 0,
        cancelled: 0,
      },
    });

    render(
      <MemoryRouter>
        <AdminDashboardPage />
      </MemoryRouter>
    );

    expect(
      await screen.findByText('No active products are currently low or out of stock.')
    ).toBeTruthy();
    expect(screen.getByText('No stock purchases recorded yet.')).toBeTruthy();
    expect(screen.getByText('₹0.00')).toBeTruthy();
  });
});
