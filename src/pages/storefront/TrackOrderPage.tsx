import React, { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Clock, PackageSearch, XCircle } from 'lucide-react';
import { trackOrderSchema } from '@/lib/validation';
import { trackOrder } from '@/services/storefrontService';
import type { OrderStatus, TrackedOrder } from '@/types/database';
import { formatDateTime, formatMoney, ORDER_STATUS_META, PAYMENT_STATUS_META } from '@/lib/format';
import { useStore } from '@/context/StoreContext';

const PROGRESS_STEPS: OrderStatus[] = [
  'pending_confirmation',
  'confirmed',
  'processing',
  'shipped',
  'out_for_delivery',
  'delivered',
];

export function TrackOrderPage() {
  const [searchParams] = useSearchParams();
  const { currencySymbol } = useStore();
  const [orderNumber, setOrderNumber] = useState(searchParams.get('order') || '');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tracked, setTracked] = useState<TrackedOrder | null>(null);
  const [searched, setSearched] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const parsed = trackOrderSchema.safeParse({ order_number: orderNumber, phone });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message || 'Enter both order number and phone number.');
      return;
    }

    setLoading(true);
    setSearched(true);
    try {
      const result = await trackOrder(parsed.data.order_number, parsed.data.phone);
      setTracked(result);
      if (!result) {
        setError('No order found matching that order number and phone number.');
      }
    } catch (err) {
      setTracked(null);
      setError(err instanceof Error ? err.message : 'Unable to look up order.');
    } finally {
      setLoading(false);
    }
  };

  const currentStep = tracked ? ORDER_STATUS_META[tracked.order_status]?.stepIndex ?? -1 : -1;

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16">
      <div className="text-center max-w-xl mx-auto mb-10">
        <PackageSearch className="w-7 h-7 mx-auto text-muted mb-3" />
        <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Client Service</p>
        <h1 className="font-display text-4xl font-medium">Track Your Order</h1>
        <p className="text-sm text-muted mt-2">
          Enter both your order number and the phone number provided at checkout to verify your
          identity and view live delivery status.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="border border-hairline bg-white p-6 sm:p-8 grid grid-cols-1 sm:grid-cols-12 gap-4 items-end"
      >
        <div className="sm:col-span-5">
          <label htmlFor="track-order-number" className="editorial-label">
            Order Number *
          </label>
          <input
            id="track-order-number"
            type="text"
            value={orderNumber}
            onChange={(e) => setOrderNumber(e.target.value.toUpperCase())}
            placeholder="ORD-YYYYMMDD-XXXXXX"
            className="editorial-input font-mono text-xs"
          />
        </div>
        <div className="sm:col-span-4">
          <label htmlFor="track-phone" className="editorial-label">
            Phone Number *
          </label>
          <input
            id="track-phone"
            type="tel"
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            placeholder="Phone used at checkout"
            className="editorial-input text-xs"
          />
        </div>
        <div className="sm:col-span-3">
          <button type="submit" disabled={loading} className="btn-primary w-full py-2.5">
            {loading ? 'Searching...' : 'Track Order'}
          </button>
        </div>
      </form>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center gap-3 border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {tracked && (
        <div className="mt-8 border border-hairline bg-white p-6 sm:p-8 space-y-8 animate-editorial-in">
          <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-6">
            <div>
              <p className="text-[10px] uppercase tracking-editorial text-muted">Order Number</p>
              <h2 className="font-mono text-xl font-semibold mt-0.5">{tracked.order_number}</h2>
              <p className="text-xs text-muted mt-1">Placed on {formatDateTime(tracked.created_at)}</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <span
                className={`px-3 py-1 text-xs border font-medium ${
                  ORDER_STATUS_META[tracked.order_status]?.tone
                }`}
              >
                {ORDER_STATUS_META[tracked.order_status]?.label}
              </span>
              <span
                className={`px-3 py-1 text-xs border font-medium ${
                  PAYMENT_STATUS_META[tracked.payment_status]?.tone
                }`}
              >
                {PAYMENT_STATUS_META[tracked.payment_status]?.label}
              </span>
            </div>
          </div>

          {/* Visual Fulfillment Stepper */}
          {tracked.order_status === 'cancelled' || tracked.order_status === 'returned' ? (
            <div className="flex items-center gap-3 bg-red-50 border border-red-200 p-4 text-sm text-red-900">
              <XCircle className="w-5 h-5 shrink-0" />
              <span>
                This order has been marked as{' '}
                <strong>{ORDER_STATUS_META[tracked.order_status].label}</strong>.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3">
              {PROGRESS_STEPS.map((step, idx) => {
                const done = idx <= currentStep;
                return (
                  <div
                    key={step}
                    className={`border p-3 text-center ${
                      done ? 'border-ink bg-ink text-canvas' : 'border-hairline bg-linen/50 text-muted'
                    }`}
                  >
                    <div className="flex justify-center mb-1.5">
                      {done ? (
                        <CheckCircle2 className="w-4 h-4" />
                      ) : (
                        <Clock className="w-4 h-4 opacity-50" />
                      )}
                    </div>
                    <p className="text-[10px] uppercase tracking-editorial leading-tight">
                      {ORDER_STATUS_META[step].label}
                    </p>
                  </div>
                );
              })}
            </div>
          )}

          {/* Delivery & Totals */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 bg-linen/60 border border-hairline p-5 text-sm">
            <div>
              <p className="text-[10px] uppercase tracking-editorial text-muted mb-1">
                Recipient &amp; Address
              </p>
              <p className="font-medium">{tracked.customer_name}</p>
              <p className="text-xs text-muted mt-1 leading-relaxed">
                {tracked.street_address}, Ward {tracked.ward_number}, {tracked.municipality},{' '}
                {tracked.district}, {tracked.province}
              </p>
            </div>
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span>{formatMoney(tracked.subtotal, currencySymbol)}</span>
              </div>
              {Number(tracked.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount {tracked.discount_code ? `(${tracked.discount_code})` : ''}</span>
                  <span>-{formatMoney(tracked.discount_amount, currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <span>Delivery Fee</span>
                <span>{formatMoney(tracked.delivery_fee, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-sm font-semibold text-ink border-t border-hairline pt-2 mt-2">
                <span>Total (COD)</span>
                <span>{formatMoney(tracked.total_amount, currencySymbol)}</span>
              </div>
            </div>
          </div>

          {/* Items */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-editorial text-muted mb-3">
              Ordered Items
            </h3>
            <div className="divide-y divide-hairline border-t border-b border-hairline">
              {tracked.items.map((item) => (
                <div key={item.id} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3">
                    {item.product_image_url && (
                      <img
                        src={item.product_image_url}
                        alt={item.product_name}
                        className="w-12 h-14 object-cover border border-hairline bg-linen"
                      />
                    )}
                    <div>
                      <p className="font-medium">{item.product_name}</p>
                      <p className="text-xs text-muted">
                        {item.color_name} / {item.size} &times; {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="font-medium">{formatMoney(item.line_total, currencySymbol)}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Activity Timeline */}
          {tracked.history && tracked.history.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-editorial text-muted mb-3">
                Status Timeline
              </h3>
              <ol className="space-y-3 border-l border-hairline pl-4 ml-1.5">
                {tracked.history.map((h) => (
                  <li key={h.id} className="text-xs">
                    <p className="font-medium text-ink">
                      {ORDER_STATUS_META[h.new_status]?.label || h.new_status}
                    </p>
                    {h.note && <p className="text-muted mt-0.5">{h.note}</p>}
                    <p className="text-[11px] text-muted/80 mt-0.5">{formatDateTime(h.created_at)}</p>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}

      {searched && !loading && !tracked && !error && (
        <p className="mt-6 text-center text-sm text-muted">No matching order found.</p>
      )}
    </div>
  );
}
