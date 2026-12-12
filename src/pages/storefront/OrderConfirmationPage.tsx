import { useMemo } from 'react';
import { Link, useLocation, useParams } from 'react-router-dom';
import { CheckCircle2, PackageSearch } from 'lucide-react';
import type { OrderConfirmationPayload } from '@/types/database';
import { useStore } from '@/context/StoreContext';
import { formatDateTime, formatMoney, ORDER_STATUS_META } from '@/lib/format';

export function OrderConfirmationPage() {
  const { orderNumber } = useParams<{ orderNumber: string }>();
  const location = useLocation();
  const { currencySymbol } = useStore();

  const confirmation: OrderConfirmationPayload | null = useMemo(() => {
    const fromState = (location.state as { confirmation?: OrderConfirmationPayload } | null)?.confirmation;
    if (fromState) return fromState;
    if (!orderNumber) return null;
    try {
      const raw = window.sessionStorage.getItem(`order_receipt_${orderNumber}`);
      return raw ? (JSON.parse(raw) as OrderConfirmationPayload) : null;
    } catch {
      return null;
    }
  }, [location.state, orderNumber]);

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
      <div className="border border-hairline bg-white p-8 sm:p-12">
        <div className="text-center border-b border-hairline pb-8">
          <CheckCircle2 className="w-10 h-10 text-emerald-800 mx-auto mb-4" />
          <p className="text-[11px] uppercase tracking-widecaps text-muted mb-2">
            Cash on Delivery Confirmed
          </p>
          <h1 className="font-display text-4xl font-medium">Thank you for your order</h1>
          <p className="mt-3 text-sm text-muted">
            Order Number:{' '}
            <strong className="text-ink font-mono tracking-wider">
              {confirmation?.order_number || orderNumber}
            </strong>
          </p>
          <p className="text-xs text-muted mt-2">
            Please keep your order number and phone number handy to track delivery status.
          </p>
        </div>

        {confirmation ? (
          <div className="py-8 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm bg-linen/60 border border-hairline p-5">
              <div>
                <p className="text-[10px] uppercase tracking-editorial text-muted mb-1">
                  Order Status
                </p>
                <p className="font-medium">
                  {ORDER_STATUS_META[confirmation.order_status]?.label || confirmation.order_status}
                </p>
                <p className="text-xs text-muted mt-1">{formatDateTime(confirmation.created_at)}</p>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-editorial text-muted mb-1">
                  Payment Method
                </p>
                <p className="font-medium">Cash on Delivery (Unpaid)</p>
                <p className="text-xs text-muted mt-1">
                  Amount to pay upon arrival:{' '}
                  <strong className="text-ink">
                    {formatMoney(confirmation.total_amount, currencySymbol)}
                  </strong>
                </p>
              </div>
              <div className="sm:col-span-2 border-t border-hairline pt-4">
                <p className="text-[10px] uppercase tracking-editorial text-muted mb-1">
                  Delivery Details
                </p>
                <p className="font-medium">
                  {confirmation.customer_name} &middot; {confirmation.phone}
                </p>
                {confirmation.street_address && (
                  <p className="text-xs text-muted mt-0.5">
                    {confirmation.street_address}, Ward {confirmation.ward_number},{' '}
                    {confirmation.municipality}, {confirmation.district}, {confirmation.province}
                  </p>
                )}
              </div>
            </div>

            {confirmation.items && confirmation.items.length > 0 && (
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-editorial text-muted mb-3">
                  Items Ordered
                </h2>
                <div className="divide-y divide-hairline border-t border-b border-hairline">
                  {confirmation.items.map((item) => (
                    <div key={item.id} className="py-3.5 flex items-center justify-between gap-4 text-sm">
                      <div>
                        <p className="font-medium">{item.product_name}</p>
                        <p className="text-xs text-muted">
                          {item.color_name} / {item.size} &times; {item.quantity}
                        </p>
                      </div>
                      <span className="font-medium">
                        {formatMoney(item.line_total, currencySymbol)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="space-y-2 text-sm pt-2">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span>{formatMoney(confirmation.subtotal, currencySymbol)}</span>
              </div>
              {Number(confirmation.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount {confirmation.discount_code ? `(${confirmation.discount_code})` : ''}</span>
                  <span>-{formatMoney(confirmation.discount_amount, currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <span>Delivery Fee</span>
                <span>
                  {Number(confirmation.delivery_fee) === 0
                    ? 'Complimentary'
                    : formatMoney(confirmation.delivery_fee, currencySymbol)}
                </span>
              </div>
              <div className="flex justify-between text-base font-semibold border-t border-hairline pt-3">
                <span>Total Payable (COD)</span>
                <span>{formatMoney(confirmation.total_amount, currencySymbol)}</span>
              </div>
            </div>
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-muted">
            Use the Order Tracking page with your order number and phone number to check live
            updates anytime.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-center gap-3 pt-4 border-t border-hairline">
          <Link
            to={`/track-order?order=${encodeURIComponent(confirmation?.order_number || orderNumber || '')}`}
            className="btn-primary"
          >
            <PackageSearch className="w-4 h-4" />
            Track Your Order
          </Link>
          <Link to="/shop" className="btn-secondary">
            Continue Shopping
          </Link>
        </div>
      </div>
    </div>
  );
}
