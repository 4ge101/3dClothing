import { describe, expect, it, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CartProvider, useCart } from '@/context/CartContext';
import type { Product, ProductVariant } from '@/types/database';

const sampleProduct: Product = {
  id: 'prod-1',
  name: 'Tailored Overcoat',
  slug: 'tailored-overcoat',
  description: '',
  category_id: null,
  collection_id: null,
  regular_price: 8000,
  discounted_price: 6800,
  sku: 'COAT-1',
  fabric_details: '',
  care_instructions: '',
  is_featured: false,
  is_best_seller: false,
  is_new_arrival: false,
  status: 'published',
  model_3d_url: null,
  model_3d_storage_path: null,
  seo_title: '',
  seo_description: '',
  created_at: '',
  updated_at: '',
};

const inStockVariant: ProductVariant = {
  id: 'var-1',
  product_id: 'prod-1',
  size: 'M',
  color_name: 'Obsidian',
  color_hex: '#141413',
  sku: 'COAT-1-M',
  price_override: null,
  stock_quantity: 2,
  is_active: true,
  created_at: '',
  updated_at: '',
};

const outOfStockVariant: ProductVariant = {
  ...inStockVariant,
  id: 'var-2',
  size: 'L',
  stock_quantity: 0,
};

function CartHarness() {
  const { items, subtotal, idempotencyKey, addItem, updateQuantity } = useCart();
  return (
    <div>
      <div data-testid="count">{items.reduce((s, i) => s + i.quantity, 0)}</div>
      <div data-testid="subtotal">{subtotal}</div>
      <div data-testid="idem">{idempotencyKey}</div>
      <button onClick={() => addItem(sampleProduct, inStockVariant, 1)}>Add In-Stock</button>
      <button
        onClick={() => {
          const r = addItem(sampleProduct, outOfStockVariant, 1);
          const el = document.getElementById('err');
          if (el) el.textContent = r.error || '';
        }}
      >
        Add Out-Of-Stock
      </button>
      <button onClick={() => updateQuantity(inStockVariant.id, 10)}>Over-Increment</button>
      <div id="err" data-testid="err" />
    </div>
  );
}

describe('Cart Stock & Idempotency Rules', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('prevents adding out-of-stock variants and caps quantity at live stock', () => {
    render(
      <CartProvider>
        <CartHarness />
      </CartProvider>
    );

    const initialIdem = screen.getByTestId('idem').textContent;

    fireEvent.click(screen.getByText('Add Out-Of-Stock'));
    expect(screen.getByTestId('count').textContent).toBe('0');
    expect(screen.getByTestId('err').textContent).toContain('out of stock');

    fireEvent.click(screen.getByText('Add In-Stock'));
    expect(screen.getByTestId('count').textContent).toBe('1');
    expect(screen.getByTestId('subtotal').textContent).toBe('6800');
    expect(screen.getByTestId('idem').textContent).not.toBe(initialIdem);

    // Attempting to set quantity to 10 clamps cleanly to maxStock (2)
    fireEvent.click(screen.getByText('Over-Increment'));
    expect(screen.getByTestId('count').textContent).toBe('2');
    expect(screen.getByTestId('subtotal').textContent).toBe('13600');
  });
});
