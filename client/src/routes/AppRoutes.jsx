import { Route, Routes } from 'react-router-dom';
import AccountPage from '../pages/AccountPage.jsx';
import CartPage from '../pages/CartPage.jsx';
import CheckoutPage from '../pages/CheckoutPage.jsx';
import HomePage from '../pages/HomePage.jsx';
import LoginPage from '../pages/LoginPage.jsx';
import ProductDetailPage from '../pages/ProductDetailPage.jsx';
import ProductsPage from '../pages/ProductsPage.jsx';
import RegisterPage from '../pages/RegisterPage.jsx';
import OrderDetailPage from '../pages/OrderDetailPage.jsx';
import OrderHistoryPage from '../pages/OrderHistoryPage.jsx';
import AdminCategoriesPage from '../admin/AdminCategoriesPage.jsx';
import AdminDashboardPage from '../admin/AdminDashboardPage.jsx';
import AdminOrderDetailPage from '../admin/AdminOrderDetailPage.jsx';
import AdminOrdersPage from '../admin/AdminOrdersPage.jsx';
import AdminLayout from '../admin/AdminLayout.jsx';
import AdminProductsPage from '../admin/AdminProductsPage.jsx';
import AdminStockPurchasesPage from '../admin/AdminStockPurchasesPage.jsx';
import AdminRoute from '../admin/AdminRoute.jsx';
import CustomerRoute from './CustomerRoute.jsx';
import ProtectedRoute from './ProtectedRoute.jsx';

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<HomePage />} />
      <Route path="/products" element={<ProductsPage />} />
      <Route path="/products/:slug" element={<ProductDetailPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/register" element={<RegisterPage />} />
      <Route element={<AdminRoute />}>
        <Route path="/admin" element={<AdminLayout />}>
          <Route index element={<AdminDashboardPage />} />
          <Route path="products" element={<AdminProductsPage />} />
          <Route path="stock-purchases" element={<AdminStockPurchasesPage />} />
          <Route path="categories" element={<AdminCategoriesPage />} />
          <Route path="orders" element={<AdminOrdersPage />} />
          <Route path="orders/:id" element={<AdminOrderDetailPage />} />
        </Route>
      </Route>
      <Route element={<ProtectedRoute />}>
        <Route path="/account" element={<AccountPage />} />
      </Route>
      <Route element={<CustomerRoute />}>
        <Route path="/cart" element={<CartPage />} />
        <Route path="/checkout" element={<CheckoutPage />} />
        <Route path="/orders" element={<OrderHistoryPage />} />
        <Route path="/orders/:id/confirmation" element={<OrderDetailPage confirmation />} />
        <Route path="/orders/:id" element={<OrderDetailPage />} />
      </Route>
    </Routes>
  );
}