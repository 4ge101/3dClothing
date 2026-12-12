import { describe, expect, it } from 'vitest';
import { codCheckoutSchema, productFormSchema, trackOrderSchema } from '@/lib/validation';
import {
  formatMoney,
  getEffectivePrice,
  getTotalStock,
  slugify,
  validateUploadFile,
} from '@/lib/format';

describe('COD Checkout Validation', () => {
  it('accepts a complete valid Cash on Delivery checkout form', () => {
    const res = codCheckoutSchema.safeParse({
      full_name: 'Aarav Sharma',
      phone: '9841234567',
      alt_phone: '',
      email: '',
      province: 'Bagmati',
      district: 'Kathmandu',
      municipality: 'Kathmandu Metropolitan',
      ward_number: '10',
      street_address: 'New Baneshwor, House 14',
      delivery_instructions: 'Call on arrival',
    });
    expect(res.success).toBe(true);
  });

  it('rejects incomplete address and invalid phone numbers', () => {
    const res = codCheckoutSchema.safeParse({
      full_name: 'A',
      phone: '123',
      province: '',
      district: '',
      municipality: '',
      ward_number: '',
      street_address: 'x',
    });
    expect(res.success).toBe(false);
    if (!res.success) {
      const fields = res.error.issues.map((i) => i.path[0]);
      expect(fields).toContain('full_name');
      expect(fields).toContain('phone');
      expect(fields).toContain('province');
      expect(fields).toContain('ward_number');
    }
  });
});

describe('Order Tracking Validation', () => {
  it('requires both order number and phone number', () => {
    expect(trackOrderSchema.safeParse({ order_number: '', phone: '' }).success).toBe(false);
    expect(
      trackOrderSchema.safeParse({ order_number: 'ORD-20261207-AB12CD', phone: '9841234567' })
        .success
    ).toBe(true);
  });
});

describe('Product Validation & Pricing Helpers', () => {
  it('rejects discounted_price greater than or equal to regular_price', () => {
    const bad = productFormSchema.safeParse({
      name: 'Linen Shirt',
      slug: 'linen-shirt',
      regular_price: 2500,
      discounted_price: 2500,
    });
    expect(bad.success).toBe(false);

    const good = productFormSchema.safeParse({
      name: 'Linen Shirt',
      slug: 'linen-shirt',
      regular_price: 2500,
      discounted_price: 1990,
    });
    expect(good.success).toBe(true);
  });

  it('computes effective prices and variant totals accurately', () => {
    expect(getEffectivePrice({ regular_price: 5000, discounted_price: 4200 })).toBe(4200);
    expect(
      getEffectivePrice({ regular_price: 5000, discounted_price: 4200 }, { price_override: 4500 })
    ).toBe(4500);
    expect(formatMoney(4500, 'Rs.')).toBe('Rs. 4,500');
    expect(slugify('Double-Breasted Wool Coat!')).toBe('double-breasted-wool-coat');
    expect(
      getTotalStock({
        variants: [
          {
            id: '1',
            product_id: 'p1',
            size: 'M',
            color_name: 'Black',
            color_hex: '#000',
            sku: null,
            price_override: null,
            stock_quantity: 4,
            is_active: true,
            created_at: '',
            updated_at: '',
          },
          {
            id: '2',
            product_id: 'p1',
            size: 'L',
            color_name: 'Black',
            color_hex: '#000',
            sku: null,
            price_override: null,
            stock_quantity: 10,
            is_active: false,
            created_at: '',
            updated_at: '',
          },
        ],
      })
    ).toBe(4);
  });
});

describe('Upload File Validation', () => {
  it('blocks unsupported file types and oversized files', () => {
    const htmlFile = new File(['<script>alert(1)</script>'], 'evil.html', { type: 'text/html' });
    expect(validateUploadFile(htmlFile)).not.toBeNull();

    const okWebp = new File([new Uint8Array(1024)], 'coat.webp', { type: 'image/webp' });
    expect(validateUploadFile(okWebp)).toBeNull();

    const glbFile = new File([new Uint8Array(2048)], 'coat.glb', { type: 'model/gltf-binary' });
    expect(validateUploadFile(glbFile, false)).not.toBeNull();
    expect(validateUploadFile(glbFile, true)).toBeNull();

    const oversized = new File([new Uint8Array(11 * 1024 * 1024)], 'huge.png', {
      type: 'image/png',
    });
    expect(validateUploadFile(oversized)).toContain('10 MB');
  });
});
