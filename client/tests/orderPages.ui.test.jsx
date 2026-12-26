import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  listOrders: vi.fn(),
  getCustomerOrder: vi.fn(),
  refreshCart: vi.fn(),
  useCart: vi.fn(),
  listAdminOrders: vi.fn(),
  getAdminOrder: vi.fn(),
  updateOrderStatus: vi.fn(),
}));

vi.mock('../src/api/orderApi.js', () => ({
  createOrder: mocks.createOrder,
  listOrders: mocks.listOrders,
  getOrder: mocks.getCustomerOrder,
}));
vi.mock('../src/hooks/useCart.js', () => ({
  useCart: mocks.useCart,
}));
vi.mock('../src/api/adminApi.js', () => ({
  listOrders: mocks.listAdminOrders,
  getOrder: mocks.getAdminOrder,
  updateOrderStatus: mocks.updateOrderStatus,
}));

import CartPage from '../src/pages/CartPage.jsx';
import CheckoutPage from '../src/pages/CheckoutPage.jsx';
import OrderDetailPage from '../src/pages/OrderDetailPage.jsx';
import OrderHistoryPage from '../src/pages/OrderHistoryPage.jsx';
import AdminOrderDetailPage from '../src/admin/AdminOrderDetailPage.jsx';
import AdminOrdersPage from '../src/admin/AdminOrdersPage.jsx';

const pendingOrder = {
  id: 'order-1',
  orderNumber: 'RPP-ORDER-0001',
  items: [{
    productId: 'product-1',
    productName: 'Java Fern',
    sku: 'PLANT-1',
    image: null,
    quantity: 2,
    unitPriceMinor: 1250,
    lineTotalMinor: 2500,
  }],
  currency: 'INR',
  subtotalMinor: 2500,
  shippingMinor: 0,
  taxMinor: 0,
  totalMinor: 2500,
  shippingAddress: {
    recipientName: 'Customer',
    phone: '+91 98765 43210',
    addressLine1: '12 Example Road',
    addressLine2: '',
    city: 'Pune',
    state: 'Maharashtra',
    postalCode: '411001',
    countryCode: 'IN',
  },
  status: 'pending',
  createdAt: new Date().toISOString(),
};

const adminOrder = {
  ...pendingOrder,
  customer: { id: 'customer-1', name: 'Customer Name', email: 'customer@example.com' },
  statusHistory: [],
};

const LocationProbe = () => {
  const location = useLocation();
  return <p>Current route: {location.pathname}</p>;
};

beforeEach(() => {
  mocks.createOrder.mockReset();
  mocks.listOrders.mockReset();
  mocks.getCustomerOrder.mockReset();
  mocks.refreshCart.mockReset();
  mocks.useCart.mockReset();
  mocks.listAdminOrders.mockReset();
  mocks.getAdminOrder.mockReset();
  mocks.updateOrderStatus.mockReset();

  mocks.useCart.mockReturnValue({
    cart: {
      subtotal: 25,
      itemCount: 2,
      items: [{
        productId: 'product-1',
        product: { name: 'Java Fern' },
        quantity: 2,
        lineTotal: 25,
        isAvailable: true,
      }],
    },
    isLoading: false,
    error: '',
    refreshCart: mocks.refreshCart,
  });
  mocks.refreshCart.mockResolvedValue({});
});

afterEach(() => {
  vi.restoreAllMocks();
  cleanup();
});

describe('customer order pages', () => {
  it('places an order without online payment, refreshes cart, and navigates to confirmation', async () => {
    mocks.createOrder.mockResolvedValue({ id: 'order-1', status: 'pending' });
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders/:id/confirmation" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Recipient name'), { target: { value: 'Customer Name' } });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+91 98765 43210' } });
    fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '12 Example Road' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Pune' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Maharashtra' } });
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: '411001' } });
    fireEvent.click(screen.getByRole('button', { name: 'Place order' }));

    expect(await screen.findByText('Current route: /orders/order-1/confirmation')).toBeTruthy();
    expect(mocks.createOrder).toHaveBeenCalledTimes(1);
    expect(mocks.createOrder).toHaveBeenCalledWith(expect.objectContaining({
      idempotencyKey: expect.any(String),
      shippingAddress: {
        recipientName: 'Customer Name',
        phone: '+91 98765 43210',
        addressLine1: '12 Example Road',
        addressLine2: '',
        city: 'Pune',
        state: 'Maharashtra',
        postalCode: '411001',
        countryCode: 'IN',
      },
    }));
    expect(mocks.refreshCart).toHaveBeenCalledTimes(1);
  });

  it('shows customer order history with working pagination and clean order detail', async () => {
    mocks.listOrders
      .mockResolvedValueOnce({
        orders: [pendingOrder],
        pagination: { page: 1, limit: 10, total: 12, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })
      .mockResolvedValueOnce({
        orders: [{ ...pendingOrder, id: 'order-2', orderNumber: 'RPP-ORDER-0002' }],
        pagination: { page: 2, limit: 10, total: 12, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
      });
    mocks.getCustomerOrder.mockResolvedValue(pendingOrder);

    render(
      <MemoryRouter initialEntries={['/orders']}>
        <Routes>
          <Route path="/orders" element={<OrderHistoryPage />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByText('RPP-ORDER-0001')).toBeTruthy();
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('RPP-ORDER-0002')).toBeTruthy();
    expect(mocks.listOrders).toHaveBeenLastCalledWith({ page: 2, limit: 10 });

    cleanup();
    render(
      <MemoryRouter initialEntries={['/orders/order-1/confirmation']}>
        <Routes>
          <Route path="/orders/:id/confirmation" element={<OrderDetailPage confirmation />} />
        </Routes>
      </MemoryRouter>
    );

    expect(await screen.findByRole('heading', { name: 'Order received' })).toBeTruthy();
    expect(screen.getByText('Java Fern')).toBeTruthy();
    expect(screen.getByRole('complementary').textContent).toContain('12 Example Road');
    expect(screen.queryByRole('button', { name: /pay now/i })).toBeNull();
  });

  it('filters order history by In process, Delivered, and Cancelled tabs on Orders and Cart pages', async () => {
    const deliveredOrder = { ...pendingOrder, id: 'order-d', orderNumber: 'RPP-DELIVERED-1', status: 'delivered' };
    const cancelledOrder = { ...pendingOrder, id: 'order-c', orderNumber: 'RPP-CANCELLED-1', status: 'cancelled' };
    const counts = { all: 3, in_process: 1, delivered: 1, cancelled: 1 };

    mocks.listOrders.mockImplementation(async (params) => {
      if (params?.statusGroup === 'in_process') {
        return { orders: [pendingOrder], counts, pagination: { page: 1, limit: params.limit, total: 1, totalPages: 1 } };
      }
      if (params?.statusGroup === 'delivered') {
        return { orders: [deliveredOrder], counts, pagination: { page: 1, limit: params.limit, total: 1, totalPages: 1 } };
      }
      if (params?.statusGroup === 'cancelled') {
        return { orders: [cancelledOrder], counts, pagination: { page: 1, limit: params.limit, total: 1, totalPages: 1 } };
      }
      return {
        orders: [pendingOrder, deliveredOrder, cancelledOrder],
        counts,
        pagination: { page: 1, limit: params.limit, total: 3, totalPages: 1 },
      };
    });

    render(
      <MemoryRouter initialEntries={['/cart']}>
        <CartPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('Your order history')).toBeTruthy();
    expect(await screen.findByText('RPP-ORDER-0001')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /In process/i }));
    await waitFor(() => {
      expect(mocks.listOrders).toHaveBeenCalledWith({ page: 1, limit: 5, statusGroup: 'in_process' });
    });
    expect(await screen.findByText('RPP-ORDER-0001')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Delivered/i }));
    await waitFor(() => {
      expect(mocks.listOrders).toHaveBeenCalledWith({ page: 1, limit: 5, statusGroup: 'delivered' });
    });
    expect(await screen.findByText('RPP-DELIVERED-1')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Cancelled/i }));
    await waitFor(() => {
      expect(mocks.listOrders).toHaveBeenCalledWith({ page: 1, limit: 5, statusGroup: 'cancelled' });
    });
    expect(await screen.findByText('RPP-CANCELLED-1')).toBeTruthy();
  });
});

describe('admin order pages', () => {
  it('lists filtered orders with working pagination', async () => {
    mocks.listAdminOrders
      .mockResolvedValueOnce({
        orders: [adminOrder],
        pagination: { page: 1, limit: 20, total: 25, totalPages: 2, hasNextPage: true, hasPreviousPage: false },
      })
      .mockResolvedValueOnce({
        orders: [{ ...adminOrder, id: 'order-2', orderNumber: 'RPP-ORDER-0002' }],
        pagination: { page: 2, limit: 20, total: 25, totalPages: 2, hasNextPage: false, hasPreviousPage: true },
      });

    render(
      <MemoryRouter initialEntries={['/admin/orders']}>
        <AdminOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('RPP-ORDER-0001')).toBeTruthy();
    expect(screen.getByText('Customer Name')).toBeTruthy();
    expect(screen.getByRole('row', { name: /RPP-ORDER-0001/ }).textContent).toContain('Pending');
    expect(screen.getByText('Page 1 of 2')).toBeTruthy();
    expect(mocks.listAdminOrders).toHaveBeenCalledWith({
      search: '',
      status: 'all',
      page: 1,
      limit: 20,
    });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    expect(await screen.findByText('RPP-ORDER-0002')).toBeTruthy();
    expect(mocks.listAdminOrders).toHaveBeenLastCalledWith({
      search: '',
      status: 'all',
      page: 2,
      limit: 20,
    });
  });

  it('advances order status and allows cancelling before delivery', async () => {
    mocks.getAdminOrder.mockResolvedValue(adminOrder);
    mocks.updateOrderStatus
      .mockResolvedValueOnce({ ...adminOrder, status: 'confirmed' })
      .mockResolvedValueOnce({ ...adminOrder, status: 'cancelled' });
    vi.spyOn(window, 'confirm').mockReturnValue(true);

    render(
      <MemoryRouter initialEntries={['/admin/orders/order-1']}>
        <Routes>
          <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Mark as confirmed' }));
    await waitFor(() => expect(mocks.updateOrderStatus).toHaveBeenCalledWith('order-1', 'confirmed'));
    expect(await screen.findByText('Order status updated to Confirmed.')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Cancel order' }));
    await waitFor(() => expect(mocks.updateOrderStatus).toHaveBeenCalledWith('order-1', 'cancelled'));
    expect(await screen.findByText('Order cancelled and inventory restored.')).toBeTruthy();
  });
});
