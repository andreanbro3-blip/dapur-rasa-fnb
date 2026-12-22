import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './contexts/AuthContext';
import { CartProvider } from './contexts/CartContext';
import { StoreProvider } from './contexts/StoreContext';
import { ToastProvider } from './contexts/ToastContext';
import { ProtectedRoute } from './components/ProtectedRoute';

import { CustomerLayout } from './components/layouts/CustomerLayout';
import { HomePage } from './pages/customer/HomePage';

// Lazy-loaded routes so homepage visitors don't download Admin/Owner/Charts/Excel/PDF bundles
const MenuPage = lazy(() => import('./pages/customer/MenuPage').then((m) => ({ default: m.MenuPage })));
const CartPage = lazy(() => import('./pages/customer/CartPage').then((m) => ({ default: m.CartPage })));
const CheckoutPage = lazy(() => import('./pages/customer/CheckoutPage').then((m) => ({ default: m.CheckoutPage })));
const OrdersPage = lazy(() => import('./pages/customer/OrdersPage').then((m) => ({ default: m.OrdersPage })));

const AdminLayout = lazy(() => import('./components/layouts/AdminLayout').then((m) => ({ default: m.AdminLayout })));
const AdminLoginPage = lazy(() => import('./pages/admin/AdminLoginPage').then((m) => ({ default: m.AdminLoginPage })));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard').then((m) => ({ default: m.AdminDashboard })));
const AdminProducts = lazy(() => import('./pages/admin/AdminProducts').then((m) => ({ default: m.AdminProducts })));
const AdminOrders = lazy(() => import('./pages/admin/AdminOrders').then((m) => ({ default: m.AdminOrders })));
const AdminInventory = lazy(() => import('./pages/admin/AdminInventory').then((m) => ({ default: m.AdminInventory })));
const AdminTransactions = lazy(() => import('./pages/admin/AdminTransactions').then((m) => ({ default: m.AdminTransactions })));
const AdminSettings = lazy(() => import('./pages/admin/AdminSettings').then((m) => ({ default: m.AdminSettings })));

const OwnerLayout = lazy(() => import('./components/layouts/OwnerLayout').then((m) => ({ default: m.OwnerLayout })));
const OwnerLoginPage = lazy(() => import('./pages/owner/OwnerLoginPage').then((m) => ({ default: m.OwnerLoginPage })));
const OwnerDashboard = lazy(() => import('./pages/owner/OwnerDashboard').then((m) => ({ default: m.OwnerDashboard })));
const OwnerAnalytics = lazy(() => import('./pages/owner/OwnerAnalytics').then((m) => ({ default: m.OwnerAnalytics })));
const OwnerProducts = lazy(() => import('./pages/owner/OwnerProducts').then((m) => ({ default: m.OwnerProducts })));
const OwnerTransactions = lazy(() => import('./pages/owner/OwnerTransactions').then((m) => ({ default: m.OwnerTransactions })));
const OwnerFinance = lazy(() => import('./pages/owner/OwnerFinance').then((m) => ({ default: m.OwnerFinance })));
const OwnerReports = lazy(() => import('./pages/owner/OwnerReports').then((m) => ({ default: m.OwnerReports })));
const OwnerSettings = lazy(() => import('./pages/owner/OwnerSettings').then((m) => ({ default: m.OwnerSettings })));

function RouteFallback() {
  return (
    <div className="flex min-h-[40vh] items-center justify-center">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#EAE4DA] border-t-[#C66A35]" aria-label="Memuat halaman" />
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <StoreProvider>
            <CartProvider>
              <Suspense fallback={<RouteFallback />}>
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
              </Suspense>
            </CartProvider>
          </StoreProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
