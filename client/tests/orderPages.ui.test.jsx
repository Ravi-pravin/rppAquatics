import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

const mocks = vi.hoisted(() => ({
  createOrder: vi.fn(),
  listOrders: vi.fn(),
  getCustomerOrder: vi.fn(),
  createPayment: vi.fn(),
  verifyPayment: vi.fn(),
  openCheckout: vi.fn(),
  createIdempotencyKey: vi.fn(),
  refreshCart: vi.fn(),
  useCart: vi.fn(),
  useAuth: vi.fn(),
  listAdminOrders: vi.fn(),
  getAdminOrder: vi.fn(),
  updateFulfillment: vi.fn(),
  requestRefund: vi.fn(),
}));

vi.mock('../src/api/orderApi.js', () => ({
  createOrder: mocks.createOrder,
  listOrders: mocks.listOrders,
  getOrder: mocks.getCustomerOrder,
}));
vi.mock('../src/api/paymentApi.js', () => ({
  createPayment: mocks.createPayment,
  verifyPayment: mocks.verifyPayment,
}));
vi.mock('../src/utils/razorpayCheckout.js', () => ({
  createIdempotencyKey: mocks.createIdempotencyKey,
  openRazorpayCheckout: mocks.openCheckout,
}));
vi.mock('../src/hooks/useCart.js', () => ({
  useCart: mocks.useCart,
}));
vi.mock('../src/hooks/useAuth.js', () => ({
  useAuth: mocks.useAuth,
}));
vi.mock('../src/api/adminApi.js', () => ({
  listOrders: mocks.listAdminOrders,
  getOrder: mocks.getAdminOrder,
  updateOrderFulfillment: mocks.updateFulfillment,
  requestOrderRefund: mocks.requestRefund,
}));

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
  paymentStatus: 'pending',
  fulfillmentStatus: 'awaiting_payment',
  reservationExpiresAt: new Date(Date.now() + 60000).toISOString(),
  createdAt: new Date().toISOString(),
};

const adminOrder = {
  ...pendingOrder,
  customer: { id: 'customer-1', name: 'Customer Name', email: 'customer@example.com' },
  paymentStatus: 'paid',
  fulfillmentStatus: 'processing',
  inventoryReservationStatus: 'committed',
  fulfillmentHistory: [],
};

const LocationProbe = () => {
  const location = useLocation();
  return <p>Current route: {location.pathname}</p>;
};

beforeEach(() => {
  mocks.createOrder.mockReset();
  mocks.listOrders.mockReset();
  mocks.getCustomerOrder.mockReset();
  mocks.createPayment.mockReset();
  mocks.verifyPayment.mockReset();
  mocks.openCheckout.mockReset();
  mocks.createIdempotencyKey.mockReset();
  mocks.refreshCart.mockReset();
  mocks.useCart.mockReset();
  mocks.useAuth.mockReset();
  mocks.listAdminOrders.mockReset();
  mocks.getAdminOrder.mockReset();
  mocks.updateFulfillment.mockReset();
  mocks.requestRefund.mockReset();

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
  mocks.useAuth.mockReturnValue({
    user: { name: 'Customer', email: 'customer@example.com' },
  });
  mocks.createIdempotencyKey.mockReturnValue('checkout-idempotency-key-001');
});

afterEach(() => cleanup());

describe('customer order pages', () => {
  it('validates shipping details and creates one order before navigating to payment', async () => {
    mocks.createOrder.mockResolvedValue({ id: 'order-1' });
    render(
      <MemoryRouter initialEntries={['/checkout']}>
        <Routes>
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/orders/:id" element={<LocationProbe />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(screen.getByLabelText('Recipient name'), { target: { value: 'Customer Name' } });
    fireEvent.change(screen.getByLabelText('Phone'), { target: { value: '+91 98765 43210' } });
    fireEvent.change(screen.getByLabelText('Address line 1'), { target: { value: '12 Example Road' } });
    fireEvent.change(screen.getByLabelText('City'), { target: { value: 'Pune' } });
    fireEvent.change(screen.getByLabelText('State'), { target: { value: 'Maharashtra' } });
    fireEvent.change(screen.getByLabelText('Postal code'), { target: { value: '411001' } });
    fireEvent.click(screen.getByRole('button', { name: /create order and continue/i }));

    expect(await screen.findByText('Current route: /orders/order-1')).toBeTruthy();
    expect(mocks.createOrder).toHaveBeenCalledTimes(1);
    expect(mocks.createOrder).toHaveBeenCalledWith({
      idempotencyKey: 'checkout-idempotency-key-001',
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
    });
  });

  it('shows an authenticated customer order history and detail snapshot', async () => {
    mocks.listOrders.mockResolvedValue({
      orders: [pendingOrder],
      pagination: { page: 1, totalPages: 1 },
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

    cleanup();
    render(
      <MemoryRouter initialEntries={['/orders/order-1']}>
        <Routes>
          <Route path="/orders/:id" element={<OrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    );
    expect(await screen.findByText('Java Fern')).toBeTruthy();
    expect(screen.getByRole('complementary').textContent).toContain('12 Example Road');
    expect(screen.getByRole('button', { name: 'Pay now' })).toBeTruthy();
  });

  it('verifies successful provider callbacks before confirming and refreshing the cart', async () => {
    const paidOrder = { ...pendingOrder, paymentStatus: 'paid', fulfillmentStatus: 'processing' };
    mocks.getCustomerOrder.mockResolvedValueOnce(pendingOrder).mockResolvedValueOnce(paidOrder);
    mocks.createPayment.mockResolvedValue({
      attempt: { id: 'attempt-1' },
      payment: { keyId: 'rzp_test_public', orderId: 'order_provider_1', amount: 2500, currency: 'INR' },
    });
    mocks.openCheckout.mockResolvedValue({
      type: 'success',
      response: {
        razorpay_order_id: 'order_provider_1',
        razorpay_payment_id: 'pay_provider_1',
        razorpay_signature: 'a'.repeat(64),
      },
    });
    mocks.verifyPayment.mockResolvedValue({ outcome: 'processed', order: paidOrder });

    render(
      <MemoryRouter initialEntries={['/orders/order-1']}>
        <Routes>
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/orders/:id/confirmation" element={<OrderDetailPage confirmation />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await screen.findByRole('heading', { name: 'Order confirmed' })).toBeTruthy();
    expect(mocks.verifyPayment).toHaveBeenCalledWith('order-1', {
      paymentAttemptId: 'attempt-1',
      providerOrderId: 'order_provider_1',
      providerPaymentId: 'pay_provider_1',
      signature: 'a'.repeat(64),
    });
    expect(mocks.refreshCart).toHaveBeenCalledTimes(1);
  });

  it('retains the cart and offers retry when verified payment failed', async () => {
    const failedOrder = { ...pendingOrder, paymentStatus: 'failed' };
    mocks.getCustomerOrder.mockResolvedValueOnce(pendingOrder).mockResolvedValueOnce(failedOrder);
    mocks.createPayment.mockResolvedValue({
      attempt: { id: 'attempt-failed' },
      payment: { keyId: 'rzp_test_public', orderId: 'order_provider_2', amount: 2500, currency: 'INR' },
    });
    mocks.openCheckout.mockResolvedValue({
      type: 'success',
      response: {
        razorpay_order_id: 'order_provider_2',
        razorpay_payment_id: 'pay_provider_2',
        razorpay_signature: 'b'.repeat(64),
      },
    });
    mocks.verifyPayment.mockResolvedValue({ outcome: 'processed', order: failedOrder });

    render(
      <MemoryRouter initialEntries={['/orders/order-1']}>
        <Routes>
          <Route path="/orders/:id" element={<OrderDetailPage />} />
          <Route path="/orders/:id/confirmation" element={<OrderDetailPage confirmation />} />
        </Routes>
      </MemoryRouter>
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Pay now' }));

    expect(await screen.findByText(/This payment attempt failed/)).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Retry payment' })).toBeTruthy();
    expect(mocks.refreshCart).not.toHaveBeenCalled();
  });
});

describe('admin order pages', () => {
  it('lists filtered orders with customer and status information', async () => {
    mocks.listAdminOrders.mockResolvedValue({
      orders: [adminOrder],
      pagination: { page: 1, totalPages: 1 },
    });
    render(
      <MemoryRouter initialEntries={['/admin/orders']}>
        <AdminOrdersPage />
      </MemoryRouter>
    );

    expect(await screen.findByText('RPP-ORDER-0001')).toBeTruthy();
    expect(screen.getByText('Customer Name')).toBeTruthy();
    expect(screen.getByRole('row', { name: /RPP-ORDER-0001/ }).textContent).toContain('processing');
    expect(mocks.listAdminOrders).toHaveBeenCalledWith({
      search: '',
      paymentStatus: 'all',
      fulfillmentStatus: 'all',
      page: 1,
      limit: 20,
    });
  });

  it('advances fulfillment through the admin-only action and reports success', async () => {
    mocks.getAdminOrder.mockResolvedValue(adminOrder);
    mocks.updateFulfillment.mockResolvedValue({ ...adminOrder, fulfillmentStatus: 'shipped' });
    render(
      <MemoryRouter initialEntries={['/admin/orders/order-1']}>
        <Routes>
          <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.click(await screen.findByRole('button', { name: 'Mark as shipped' }));

    await waitFor(() => expect(mocks.updateFulfillment).toHaveBeenCalledWith('order-1', 'shipped'));
    expect(await screen.findByText('Fulfillment updated to shipped.')).toBeTruthy();
  });

  it('submits an admin refund request in integer paise and waits for provider confirmation', async () => {
    const paidOrder = {
      ...adminOrder,
      refundBalance: {
        capturedAmountMinor: 2500,
        refundedAmountMinor: 0,
        pendingRefundAmountMinor: 0,
        refundableAmountMinor: 2500,
      },
      refunds: [],
    };
    const updatedOrder = {
      ...paidOrder,
      refunds: [{
        id: 'refund-1',
        amountMinor: 1000,
        status: 'pending',
        reason: 'Item adjustment',
        requestedBy: { name: 'Customer Name' },
      }],
      refundBalance: {
        ...paidOrder.refundBalance,
        pendingRefundAmountMinor: 1000,
        refundableAmountMinor: 1500,
      },
    };
    mocks.getAdminOrder.mockResolvedValue(paidOrder);
    mocks.requestRefund.mockResolvedValue({
      refund: { status: 'pending' },
      order: updatedOrder,
    });
    render(
      <MemoryRouter initialEntries={['/admin/orders/order-1']}>
        <Routes>
          <Route path="/admin/orders/:id" element={<AdminOrderDetailPage />} />
        </Routes>
      </MemoryRouter>
    );

    fireEvent.change(await screen.findByLabelText('Refund amount (INR)'), {
      target: { value: '10.00' },
    });
    fireEvent.change(screen.getByLabelText('Reason (optional)'), {
      target: { value: 'Item adjustment' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Request refund' }));

    await waitFor(() => {
      expect(mocks.requestRefund).toHaveBeenCalledWith(
        'order-1',
        expect.objectContaining({
          amountMinor: 1000,
          reason: 'Item adjustment',
        })
      );
    });
    expect(await screen.findByText(/Razorpay confirms it/)).toBeTruthy();
    expect(screen.getByRole('list', { name: 'Refund history' }).textContent).toContain('pending');
  });
});
