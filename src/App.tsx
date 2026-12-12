import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { StoreProvider } from '@/context/StoreContext';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';

import { StorefrontLayout } from '@/components/storefront/StorefrontLayout';
import { HomePage } from '@/pages/storefront/HomePage';
import { ShopPage } from '@/pages/storefront/ShopPage';
import { ProductDetailPage } from '@/pages/storefront/ProductDetailPage';
import { CartPage } from '@/pages/storefront/CartPage';
import { CheckoutPage } from '@/pages/storefront/CheckoutPage';
import { OrderConfirmationPage } from '@/pages/storefront/OrderConfirmationPage';
import { TrackOrderPage } from '@/pages/storefront/TrackOrderPage';
import { PolicyPage } from '@/pages/storefront/PolicyPage';

import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { AdminLoginPage } from '@/pages/admin/AdminLoginPage';
import { AdminOverviewPage } from '@/pages/admin/AdminOverviewPage';
import { AdminProductsPage } from '@/pages/admin/AdminProductsPage';
import { AdminProductEditorPage } from '@/pages/admin/AdminProductEditorPage';
import { AdminOrdersPage } from '@/pages/admin/AdminOrdersPage';
import { AdminOrderDetailPage } from '@/pages/admin/AdminOrderDetailPage';
import { AdminInventoryPage } from '@/pages/admin/AdminInventoryPage';
import { AdminCustomersPage } from '@/pages/admin/AdminCustomersPage';
import { AdminCategoriesPage } from '@/pages/admin/AdminCategoriesPage';
import { AdminHomepagePage } from '@/pages/admin/AdminHomepagePage';
import { AdminHeroStudioPage } from '@/pages/admin/AdminHeroStudioPage';
import { AdminWorldManagerPage } from '@/pages/admin/AdminWorldManagerPage';
import { AdminSettingsPage } from '@/pages/admin/AdminSettingsPage';

export function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <StoreProvider>
          <AuthProvider>
            <CartProvider>
              <Routes>
                {/* Customer Storefront */}
                <Route element={<StorefrontLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/shop" element={<ShopPage />} />
                  <Route path="/product/:slug" element={<ProductDetailPage />} />
                  <Route path="/cart" element={<CartPage />} />
                  <Route path="/checkout" element={<CheckoutPage />} />
                  <Route path="/order-confirmation/:orderNumber" element={<OrderConfirmationPage />} />
                  <Route path="/track-order" element={<TrackOrderPage />} />
                  <Route path="/policies/:type" element={<PolicyPage />} />
                </Route>

                {/* Admin Auth */}
                <Route path="/admin/login" element={<AdminLoginPage />} />

                {/* Protected Admin Control Center */}
                <Route
                  path="/admin"
                  element={
                    <AdminGuard>
                      <AdminLayout />
                    </AdminGuard>
                  }
                >
                  <Route index element={<AdminOverviewPage />} />
                  <Route path="products" element={<AdminProductsPage />} />
                  <Route path="products/new" element={<AdminProductEditorPage />} />
                  <Route path="products/:id" element={<AdminProductEditorPage />} />
                  <Route path="orders" element={<AdminOrdersPage />} />
                  <Route path="orders/:id" element={<AdminOrderDetailPage />} />
                  <Route path="inventory" element={<AdminInventoryPage />} />
                  <Route path="customers" element={<AdminCustomersPage />} />
                  <Route path="categories" element={<AdminCategoriesPage />} />
                  <Route path="homepage" element={<AdminHomepagePage />} />
                  <Route path="hero-studio" element={<AdminHeroStudioPage />} />
                  <Route path="world" element={<AdminWorldManagerPage />} />
                  <Route path="settings" element={<AdminSettingsPage />} />
                </Route>

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </CartProvider>
          </AuthProvider>
        </StoreProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}

export default App;
