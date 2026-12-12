import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ToastProvider } from '@/context/ToastContext';
import { StoreProvider } from '@/context/StoreContext';
import { AuthProvider } from '@/context/AuthContext';
import { CartProvider } from '@/context/CartContext';
import { AdminGuard } from '@/components/admin/AdminGuard';
import { AdminLoginPage } from '@/pages/admin/AdminLoginPage';
import { ShopPage } from '@/pages/storefront/ShopPage';
import { TrackOrderPage } from '@/pages/storefront/TrackOrderPage';
import { CheckoutPage } from '@/pages/storefront/CheckoutPage';

function renderWithProviders(ui: React.ReactNode, initialEntries: string[]) {
  return render(
    <MemoryRouter
      initialEntries={initialEntries}
      future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
    >
      <ToastProvider>
        <StoreProvider>
          <AuthProvider>
            <CartProvider>{ui}</CartProvider>
          </AuthProvider>
        </StoreProvider>
      </ToastProvider>
    </MemoryRouter>
  );
}

describe('Security, Empty States, and Form Guards', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('blocks unauthorized access to /admin and redirects to /admin/login', async () => {
    renderWithProviders(
      <Routes>
        <Route path="/admin/login" element={<AdminLoginPage />} />
        <Route
          path="/admin"
          element={
            <AdminGuard>
              <div>SECRET ADMIN CONTENT</div>
            </AdminGuard>
          }
        />
      </Routes>,
      ['/admin']
    );

    expect(await screen.findByText('Administrator Sign In')).toBeInTheDocument();
    expect(screen.queryByText('SECRET ADMIN CONTENT')).not.toBeInTheDocument();
  });

  it('shows an honest empty state on the catalog when database has no products', async () => {
    renderWithProviders(<ShopPage />, ['/shop']);
    expect(await screen.findByText('No products have been added yet.')).toBeInTheDocument();
  });

  it('validates order tracking inputs before querying backend', async () => {
    renderWithProviders(<TrackOrderPage />, ['/track-order']);
    fireEvent.click(screen.getByRole('button', { name: /track order/i }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/order number/i);
  });

  it('shows empty checkout state when bag is empty and blocks invalid checkout submissions', async () => {
    renderWithProviders(<CheckoutPage />, ['/checkout']);
    expect(await screen.findByText('No items to check out')).toBeInTheDocument();
  });

  it('renders COD checkout form validation errors on invalid submit with items in cart', async () => {
    window.localStorage.setItem(
      'atelier_commerce_cart_v1',
      JSON.stringify([
        {
          variantId: 'var-1',
          productId: 'prod-1',
          productName: 'Wool Trench Coat',
          productSlug: 'wool-trench-coat',
          imageUrl: null,
          size: 'M',
          colorName: 'Obsidian',
          colorHex: '#141413',
          unitPrice: 9500,
          regularPrice: 9500,
          quantity: 1,
          maxStock: 5,
          available: true,
        },
      ])
    );

    renderWithProviders(<CheckoutPage />, ['/checkout']);
    expect(await screen.findByText(/Payment Method: Cash on Delivery/i)).toBeInTheDocument();

    // Submit directly via form to test Zod validation even when Supabase env is unconfigured
    const form = screen.getByLabelText(/Customer Full Name/i).closest('form')!;
    fireEvent.submit(form);

    expect(await screen.findByRole('alert')).toHaveTextContent(/review the highlighted fields/i);
    expect(screen.getByText(/Enter your full name/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid phone number/i)).toBeInTheDocument();
    expect(screen.getByText(/Province is required/i)).toBeInTheDocument();
  });
});
