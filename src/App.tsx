import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { StoreProvider } from './contexts/StoreContext';
import { ToastProvider } from './contexts/ToastContext';
import { ProtectedRoute } from './components/ProtectedRoute';

import { CustomerLayout } from './components/layouts/CustomerLayout';
import { AdminLayout } from './components/layouts/AdminLayout';
import { OwnerLayout } from './components/layouts/OwnerLayout';

import { HomePage } from './pages/customer/HomePage';
import { MenuPage } from './pages/customer/MenuPage';
import { CartPage } from './pages/customer/CartPage';
import { CheckoutPage } from './pages/customer/CheckoutPage';
import { OrdersPage } from './pages/customer/OrdersPage';

import { AdminLoginPage } from './pages/admin/AdminLoginPage';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { AdminProducts } from './pages/admin/AdminProducts';
import { AdminOrders } from './pages/admin/AdminOrders';
import { AdminInventory } from './pages/admin/AdminInventory';
import { AdminTransactions } from './pages/admin/AdminTransactions';
import { AdminSettings } from './pages/admin/AdminSettings';

import { OwnerLoginPage } from './pages/owner/OwnerLoginPage';
import { OwnerDashboard } from './pages/owner/OwnerDashboard';
import { OwnerAnalytics } from './pages/owner/OwnerAnalytics';
import { OwnerProducts } from './pages/owner/OwnerProducts';
import { OwnerTransactions } from './pages/owner/OwnerTransactions';
import { OwnerFinance } from './pages/owner/OwnerFinance';
import { OwnerReports } from './pages/owner/OwnerReports';
import { OwnerSettings } from './pages/owner/OwnerSettings';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <StoreProvider>
            <CartProvider>
              <Routes>
                {/* WEBSITE 1A — Customer Website */}
                <Route element={<CustomerLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/menu" element={<MenuPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/orders" element={<OrdersPage />} />
                  <Route path="/login" element={<Navigate to="/orders" replace />} />
                </Route>

                {/* WEBSITE 1B — Admin Panel */}
                <Route path="/admin/login" element={<AdminLoginPage />} />
                <Route
                  path="/admin"
                  element={
                    <ProtectedRoute allowedRoles={['admin', 'owner']} redirectTo="/admin/login">
                      <AdminLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<AdminDashboard />} />
                  <Route path="products" element={<AdminProducts />} />
                  <Route path="orders" element={<AdminOrders />} />
                  <Route path="inventory" element={<AdminInventory />} />
                  <Route path="transactions" element={<AdminTransactions />} />
                  <Route path="settings" element={<AdminSettings />} />
                </Route>

                {/* WEBSITE 2 — Owner Dashboard (Strictly Owner Only) */}
                <Route path="/owner/login" element={<OwnerLoginPage />} />
                <Route
                  path="/owner"
                  element={
                    <ProtectedRoute allowedRoles={['owner']} redirectTo="/owner/login">
                      <OwnerLayout />
                    </ProtectedRoute>
                  }
                >
                  <Route index element={<Navigate to="/owner/dashboard" replace />} />
                  <Route path="dashboard" element={<OwnerDashboard />} />
                  <Route path="analytics" element={<OwnerAnalytics />} />
                  <Route path="products" element={<OwnerProducts />} />
                  <Route path="transactions" element={<OwnerTransactions />} />
                  <Route path="finance" element={<OwnerFinance />} />
                  <Route path="reports" element={<OwnerReports />} />
                  <Route path="settings" element={<OwnerSettings />} />
                </Route>

                {/* Fallback */}
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </CartProvider>
          </StoreProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
