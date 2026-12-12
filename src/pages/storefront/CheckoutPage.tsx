import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Banknote, CheckCircle2, ShieldCheck, Tag, Truck } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { codCheckoutSchema, type CodCheckoutFormValues } from '@/lib/validation';
import {
  calculateDeliveryQuote,
  createCodOrder,
  fetchActiveDeliveryZones,
  validateDiscountCode,
} from '@/services/storefrontService';
import type { DeliveryQuote, DeliveryZone, DiscountValidationResult } from '@/types/database';
import { formatMoney } from '@/lib/format';
import { isSupabaseConfigured } from '@/lib/supabase';
import { EmptyState } from '@/components/ui/EmptyState';

const INITIAL_FORM: CodCheckoutFormValues = {
  full_name: '',
  phone: '',
  alt_phone: '',
  email: '',
  province: '',
  district: '',
  municipality: '',
  ward_number: '',
  street_address: '',
  delivery_instructions: '',
};

export function CheckoutPage() {
  const navigate = useNavigate();
  const {
    items,
    subtotal,
    hasUnavailableItems,
    idempotencyKey,
    validateCartStock,
    clearCart,
  } = useCart();
  const { settings, currencySymbol } = useStore();
  const { notify } = useToast();

  const [form, setForm] = useState<CodCheckoutFormValues>(INITIAL_FORM);
  const [touched, setTouched] = useState<Record<string, boolean>>({});
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [deliveryQuote, setDeliveryQuote] = useState<DeliveryQuote | null>(null);
  const [discountInput, setDiscountInput] = useState('');
  const [appliedDiscount, setAppliedDiscount] = useState<DiscountValidationResult | null>(null);
  const [discountLoading, setDiscountLoading] = useState(false);
  const [discountError, setDiscountError] = useState<string | null>(null);

  useEffect(() => {
    fetchActiveDeliveryZones()
      .then(setZones)
      .catch(() => {});
  }, []);

  const provinceSuggestions = useMemo(
    () => Array.from(new Set(zones.map((z) => z.province))).sort(),
    [zones]
  );

  const districtSuggestions = useMemo(() => {
    const filtered = form.province
      ? zones.filter((z) => z.province.toLowerCase() === form.province.toLowerCase())
      : zones;
    return Array.from(new Set(filtered.map((z) => z.district))).sort();
  }, [zones, form.province]);

  // Live server-side delivery fee quote
  useEffect(() => {
    if (!isSupabaseConfigured || items.length === 0) return;
    const discountedSubtotal = Math.max(0, subtotal - Number(appliedDiscount?.discount_amount || 0));
    const timer = window.setTimeout(() => {
      calculateDeliveryQuote({
        province: form.province,
        district: form.district,
        municipality: form.municipality,
        subtotal: discountedSubtotal,
      })
        .then(setDeliveryQuote)
        .catch(() => {});
    }, 250);
    return () => window.clearTimeout(timer);
  }, [form.province, form.district, form.municipality, subtotal, appliedDiscount, items.length]);

  const validateSingleField = (name: keyof CodCheckoutFormValues, nextForm: CodCheckoutFormValues) => {
    const parsed = codCheckoutSchema.safeParse(nextForm);
    if (parsed.success) {
      setFieldErrors((prev) => {
        const copy = { ...prev };
        delete copy[name];
        return copy;
      });
    } else {
      const issue = parsed.error.issues.find((i) => i.path[0] === name);
      setFieldErrors((prev) => {
        const copy = { ...prev };
        if (issue) copy[name] = issue.message;
        else delete copy[name];
        return copy;
      });
    }
  };

  const handleChange = (name: keyof CodCheckoutFormValues, value: string) => {
    const next = { ...form, [name]: value };
    setForm(next);
    if (touched[name]) {
      validateSingleField(name, next);
    }
  };

  const handleBlur = (name: keyof CodCheckoutFormValues) => {
    setTouched((prev) => ({ ...prev, [name]: true }));
    validateSingleField(name, form);
  };

  const handleApplyDiscount = async () => {
    if (!discountInput.trim()) return;
    setDiscountLoading(true);
    setDiscountError(null);
    try {
      const res = await validateDiscountCode(discountInput.trim(), subtotal);
      if (!res.valid) {
        setAppliedDiscount(null);
        setDiscountError(res.message || 'Invalid discount code.');
      } else {
        setAppliedDiscount(res);
        setDiscountError(null);
        notify(`Discount code ${res.code} applied.`, 'success');
      }
    } catch (err) {
      setDiscountError(err instanceof Error ? err.message : 'Unable to validate discount code.');
    } finally {
      setDiscountLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting) return;
    setSubmitError(null);

    // Mark all fields touched & validate with Zod
    const allTouched: Record<string, boolean> = {};
    Object.keys(form).forEach((k) => {
      allTouched[k] = true;
    });
    setTouched(allTouched);

    const parsed = codCheckoutSchema.safeParse(form);
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        const key = String(issue.path[0]);
        if (!errs[key]) errs[key] = issue.message;
      });
      setFieldErrors(errs);
      setSubmitError('Please review the highlighted fields before confirming your order.');
      return;
    }

    if (hasUnavailableItems || items.length === 0) {
      setSubmitError('Your bag contains unavailable items. Please update your bag first.');
      return;
    }

    setSubmitting(true);
    try {
      // Re-verify live stock right before placing order
      const stockCheck = await validateCartStock();
      if (!stockCheck.valid) {
        setSubmitError(stockCheck.issues.join(' '));
        setSubmitting(false);
        return;
      }

      const confirmation = await createCodOrder({
        idempotencyKey,
        customer: parsed.data,
        items: items.map((i) => ({ variant_id: i.variantId, quantity: i.quantity })),
        discountCode: appliedDiscount?.valid ? appliedDiscount.code : null,
      });

      // Store receipt in sessionStorage for confirmation screen
      try {
        window.sessionStorage.setItem(
          `order_receipt_${confirmation.order_number}`,
          JSON.stringify(confirmation)
        );
      } catch {
        // Ignore storage errors
      }

      clearCart();
      notify(`Order ${confirmation.order_number} confirmed!`, 'success');
      navigate(`/order-confirmation/${encodeURIComponent(confirmation.order_number)}`, {
        state: { confirmation },
        replace: true,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to place your order. Please try again.';
      setSubmitError(msg);
      notify(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <EmptyState
          title="No items to check out"
          description="Add garments to your shopping bag before placing a Cash on Delivery order."
          actionLabel="Explore Catalog"
          actionTo="/shop"
        />
      </div>
    );
  }

  const discountAmount = appliedDiscount?.valid ? Number(appliedDiscount.discount_amount || 0) : 0;
  const deliveryFee =
    deliveryQuote != null ? Number(deliveryQuote.delivery_fee) : Number(settings?.default_delivery_fee ?? 0);
  const payableTotal = Math.max(0, subtotal - discountAmount) + deliveryFee;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="border-b border-hairline pb-5 mb-10">
        <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
          Cash on Delivery Checkout
        </p>
        <h1 className="font-display text-4xl font-medium">Complete Your Order</h1>
      </div>

      {submitError && (
        <div
          role="alert"
          className="mb-8 flex items-start gap-3 border border-red-300 bg-red-50 px-5 py-4 text-sm text-red-900"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <div>
            <p className="font-medium">Could not complete checkout</p>
            <p className="mt-0.5 text-xs">{submitError}</p>
          </div>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* Left Column: Customer & Delivery Form */}
        <div className="lg:col-span-7 space-y-8">
          <section className="border border-hairline bg-white p-6 sm:p-8 space-y-5">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              1. Recipient Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="full_name" className="editorial-label">
                  Customer Full Name *
                </label>
                <input
                  id="full_name"
                  type="text"
                  autoComplete="name"
                  value={form.full_name}
                  onChange={(e) => handleChange('full_name', e.target.value)}
                  onBlur={() => handleBlur('full_name')}
                  className="editorial-input"
                  placeholder="Full name"
                />
                {touched.full_name && fieldErrors.full_name && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.full_name}</p>
                )}
              </div>

              <div>
                <label htmlFor="phone" className="editorial-label">
                  Phone Number *
                </label>
                <input
                  id="phone"
                  type="tel"
                  autoComplete="tel"
                  value={form.phone}
                  onChange={(e) => handleChange('phone', e.target.value)}
                  onBlur={() => handleBlur('phone')}
                  className="editorial-input"
                  placeholder="e.g. 98XXXXXXXX"
                />
                {touched.phone && fieldErrors.phone && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <label htmlFor="alt_phone" className="editorial-label">
                  Alternative Phone (Optional)
                </label>
                <input
                  id="alt_phone"
                  type="tel"
                  value={form.alt_phone}
                  onChange={(e) => handleChange('alt_phone', e.target.value)}
                  onBlur={() => handleBlur('alt_phone')}
                  className="editorial-input"
                  placeholder="Backup contact number"
                />
                {touched.alt_phone && fieldErrors.alt_phone && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.alt_phone}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="email" className="editorial-label">
                  Email Address (Optional)
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={form.email}
                  onChange={(e) => handleChange('email', e.target.value)}
                  onBlur={() => handleBlur('email')}
                  className="editorial-input"
                  placeholder="name@example.com"
                />
                {touched.email && fieldErrors.email && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.email}</p>
                )}
              </div>
            </div>
          </section>

          <section className="border border-hairline bg-white p-6 sm:p-8 space-y-5">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              2. Delivery Address
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="province" className="editorial-label">
                  Province *
                </label>
                <input
                  id="province"
                  type="text"
                  list="province-options"
                  value={form.province}
                  onChange={(e) => handleChange('province', e.target.value)}
                  onBlur={() => handleBlur('province')}
                  className="editorial-input"
                  placeholder="e.g. Bagmati"
                />
                <datalist id="province-options">
                  {provinceSuggestions.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
                {touched.province && fieldErrors.province && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.province}</p>
                )}
              </div>

              <div>
                <label htmlFor="district" className="editorial-label">
                  District *
                </label>
                <input
                  id="district"
                  type="text"
                  list="district-options"
                  value={form.district}
                  onChange={(e) => handleChange('district', e.target.value)}
                  onBlur={() => handleBlur('district')}
                  className="editorial-input"
                  placeholder="e.g. Kathmandu"
                />
                <datalist id="district-options">
                  {districtSuggestions.map((d) => (
                    <option key={d} value={d} />
                  ))}
                </datalist>
                {touched.district && fieldErrors.district && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.district}</p>
                )}
              </div>

              <div>
                <label htmlFor="municipality" className="editorial-label">
                  Municipality / City *
                </label>
                <input
                  id="municipality"
                  type="text"
                  value={form.municipality}
                  onChange={(e) => handleChange('municipality', e.target.value)}
                  onBlur={() => handleBlur('municipality')}
                  className="editorial-input"
                  placeholder="e.g. Kathmandu Metropolitan"
                />
                {touched.municipality && fieldErrors.municipality && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.municipality}</p>
                )}
              </div>

              <div>
                <label htmlFor="ward_number" className="editorial-label">
                  Ward Number *
                </label>
                <input
                  id="ward_number"
                  type="text"
                  value={form.ward_number}
                  onChange={(e) => handleChange('ward_number', e.target.value)}
                  onBlur={() => handleBlur('ward_number')}
                  className="editorial-input"
                  placeholder="e.g. 10"
                />
                {touched.ward_number && fieldErrors.ward_number && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.ward_number}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="street_address" className="editorial-label">
                  Street &amp; Detailed Delivery Address *
                </label>
                <input
                  id="street_address"
                  type="text"
                  value={form.street_address}
                  onChange={(e) => handleChange('street_address', e.target.value)}
                  onBlur={() => handleBlur('street_address')}
                  className="editorial-input"
                  placeholder="Tole, street name, house number, nearby landmark"
                />
                {touched.street_address && fieldErrors.street_address && (
                  <p className="text-xs text-red-700 mt-1">{fieldErrors.street_address}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="delivery_instructions" className="editorial-label">
                  Delivery Instructions (Optional)
                </label>
                <textarea
                  id="delivery_instructions"
                  rows={2}
                  value={form.delivery_instructions}
                  onChange={(e) => handleChange('delivery_instructions', e.target.value)}
                  className="editorial-input"
                  placeholder="Preferred delivery time or call-before-arrival note"
                />
              </div>
            </div>
          </section>

          <section className="border border-hairline bg-linen/70 p-6 sm:p-8">
            <div className="flex items-start gap-4">
              <Banknote className="w-6 h-6 text-ink shrink-0 mt-0.5" />
              <div>
                <h2 className="font-display text-2xl font-medium">3. Payment Method: Cash on Delivery</h2>
                <p className="text-xs text-muted mt-1.5 leading-relaxed">
                  You will NOT be charged online. Inspect your parcel upon delivery and pay the exact
                  verified amount in cash directly to the courier.
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: Live Verified Order Summary */}
        <aside className="lg:col-span-5">
          <div className="border border-hairline bg-white p-6 sm:p-8 space-y-6 sticky top-24">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              Order Summary
            </h2>

            <div className="space-y-4 max-h-72 overflow-y-auto pr-1">
              {items.map((item) => (
                <div key={item.variantId} className="flex items-center gap-3.5 text-sm">
                  <div className="w-14 h-16 bg-linen border border-hairline shrink-0 overflow-hidden">
                    {item.imageUrl && (
                      <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.productName}</p>
                    <p className="text-xs text-muted">
                      {item.colorName} / {item.size} &times; {item.quantity}
                    </p>
                  </div>
                  <span className="font-medium tabular-nums">
                    {formatMoney(item.unitPrice * item.quantity, currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            {/* Discount Code */}
            <div className="border-t border-hairline pt-5">
              <label htmlFor="discount-code" className="editorial-label">
                Discount Code
              </label>
              <div className="flex gap-2">
                <input
                  id="discount-code"
                  type="text"
                  value={discountInput}
                  onChange={(e) => setDiscountInput(e.target.value.toUpperCase())}
                  placeholder="Enter code"
                  className="editorial-input flex-1 uppercase text-xs"
                />
                <button
                  type="button"
                  disabled={discountLoading || !discountInput.trim()}
                  onClick={handleApplyDiscount}
                  className="btn-secondary py-2 px-4 text-xs"
                >
                  <Tag className="w-3.5 h-3.5" />
                  {discountLoading ? 'Checking...' : 'Apply'}
                </button>
              </div>
              {discountError && <p className="text-xs text-red-700 mt-1.5">{discountError}</p>}
              {appliedDiscount?.valid && (
                <div className="mt-2 flex items-center justify-between text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 px-3 py-2">
                  <span className="inline-flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    Code <strong>{appliedDiscount.code}</strong> applied
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedDiscount(null);
                      setDiscountInput('');
                    }}
                    className="underline text-ink"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* Totals Breakdown */}
            <div className="border-t border-hairline pt-5 space-y-2.5 text-sm">
              <div className="flex justify-between">
                <span className="text-muted">Product Subtotal</span>
                <span>{formatMoney(subtotal, currencySymbol)}</span>
              </div>
              {discountAmount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount ({appliedDiscount?.code})</span>
                  <span>-{formatMoney(discountAmount, currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-muted inline-flex items-center gap-1.5">
                  <Truck className="w-3.5 h-3.5" />
                  Delivery Fee
                </span>
                <span>
                  {deliveryFee === 0 ? 'Complimentary' : formatMoney(deliveryFee, currencySymbol)}
                </span>
              </div>
              {deliveryQuote?.estimated_days && (
                <p className="text-[11px] text-muted">
                  Estimated delivery: {deliveryQuote.estimated_days}
                </p>
              )}
            </div>

            <div className="border-t border-hairline pt-4 flex items-baseline justify-between">
              <span className="text-xs uppercase tracking-editorial font-semibold">
                Payable on Delivery (COD)
              </span>
              <span className="text-2xl font-medium tabular-nums">
                {formatMoney(payableTotal, currencySymbol)}
              </span>
            </div>

            <button
              type="submit"
              disabled={submitting || hasUnavailableItems || !isSupabaseConfigured}
              className="btn-primary w-full py-4"
            >
              {submitting ? 'Placing Cash on Delivery Order...' : 'Confirm Cash on Delivery Order'}
            </button>

            <div className="flex items-center justify-between text-[11px] text-muted pt-1">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5" />
                Totals verified server-side
              </span>
              <Link to="/cart" className="underline hover:text-ink">
                Edit Bag
              </Link>
            </div>
          </div>
        </aside>
      </form>
    </div>
  );
}
