import React, { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, MapPin, RotateCcw, User } from 'lucide-react';
import { adminFetchOrderById, adminUpdateOrderStatus } from '@/services/adminService';
import type { Order, OrderStatus, PaymentStatus } from '@/types/database';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LIST,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';

export function AdminOrderDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { currencySymbol } = useStore();
  const { notify } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [nextStatus, setNextStatus] = useState<OrderStatus>('pending_confirmation');
  const [nextPaymentStatus, setNextPaymentStatus] = useState<PaymentStatus>('unpaid');
  const [statusNote, setStatusNote] = useState('');
  const [internalNotes, setInternalNotes] = useState('');

  const load = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    try {
      const data = await adminFetchOrderById(id);
      setOrder(data);
      if (data) {
        setNextStatus(data.order_status);
        setNextPaymentStatus(data.payment_status);
        setInternalNotes(data.internal_notes || '');
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load order.', 'error');
    } finally {
      setLoading(false);
    }
  }, [id, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!order) return;
    setSaving(true);
    try {
      await adminUpdateOrderStatus({
        orderId: order.id,
        newStatus: nextStatus,
        paymentStatus: nextPaymentStatus,
        note: statusNote,
        internalNotes,
      });
      setStatusNote('');
      notify('Order updated successfully.', 'success');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update order.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-xs text-muted">Loading order details...</div>;
  }

  if (!order) {
    return (
      <div className="p-10 text-center space-y-4">
        <p className="text-sm text-muted">Order not found.</p>
        <Link to="/admin/orders" className="btn-secondary">
          Back to Orders
        </Link>
      </div>
    );
  }

  const willRestoreInventory =
    !order.inventory_restored && (nextStatus === 'cancelled' || nextStatus === 'returned');

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <Link
            to="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Orders
          </Link>
          <h1 className="font-mono text-2xl sm:text-3xl font-semibold">{order.order_number}</h1>
          <p className="text-xs text-muted mt-1">Placed on {formatDateTime(order.created_at)}</p>
        </div>

        <div className="flex flex-wrap gap-2">
          <span
            className={`px-3 py-1 text-xs border font-medium ${
              ORDER_STATUS_META[order.order_status]?.tone
            }`}
          >
            {ORDER_STATUS_META[order.order_status]?.label}
          </span>
          <span
            className={`px-3 py-1 text-xs border font-medium ${
              PAYMENT_STATUS_META[order.payment_status]?.tone
            }`}
          >
            {PAYMENT_STATUS_META[order.payment_status]?.label}
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Left: Items, Customer, History */}
        <div className="lg:col-span-8 space-y-6">
          {/* Customer & Address */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 border border-hairline bg-white p-6 text-sm">
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-editorial text-muted inline-flex items-center gap-1.5">
                <User className="w-3.5 h-3.5" /> Customer
              </p>
              <p className="font-medium text-base">{order.customer_name}</p>
              <p className="text-xs text-muted">Phone: {order.phone}</p>
              {order.alt_phone && <p className="text-xs text-muted">Alt Phone: {order.alt_phone}</p>}
              {order.email && <p className="text-xs text-muted">Email: {order.email}</p>}
            </div>

            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-editorial text-muted inline-flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5" /> Delivery Address
              </p>
              <p className="text-xs leading-relaxed">
                {order.street_address}
                <br />
                Ward {order.ward_number}, {order.municipality}
                <br />
                {order.district}, {order.province}
              </p>
              {order.delivery_instructions && (
                <p className="text-xs text-accent pt-1">
                  Note: {order.delivery_instructions}
                </p>
              )}
            </div>
          </div>

          {/* Items Purchased */}
          <div className="border border-hairline bg-white p-6">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3 mb-4">
              Purchased Items
            </h2>
            <div className="divide-y divide-hairline">
              {(order.items || []).map((item) => (
                <div key={item.id} className="py-4 flex items-center justify-between gap-4 text-sm">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-16 bg-linen border border-hairline shrink-0 overflow-hidden">
                      {item.product_image_url && (
                        <img
                          src={item.product_image_url}
                          alt={item.product_name}
                          className="w-full h-full object-cover"
                        />
                      )}
                    </div>
                    <div>
                      <p className="font-medium">{item.product_name}</p>
                      <div className="flex items-center gap-2 text-xs text-muted mt-0.5">
                        <span
                          className="w-3 h-3 rounded-full border border-hairline"
                          style={{ backgroundColor: item.color_hex }}
                        />
                        <span>
                          {item.color_name} / {item.size}
                        </span>
                        {item.sku && <span className="font-mono">({item.sku})</span>}
                      </div>
                      <p className="text-xs text-muted mt-0.5">
                        {formatMoney(item.unit_price, currencySymbol)} &times; {item.quantity}
                      </p>
                    </div>
                  </div>
                  <span className="font-medium tabular-nums">
                    {formatMoney(item.line_total, currencySymbol)}
                  </span>
                </div>
              ))}
            </div>

            <div className="border-t border-hairline pt-4 mt-4 space-y-1.5 text-sm">
              <div className="flex justify-between text-muted">
                <span>Subtotal</span>
                <span>{formatMoney(order.subtotal, currencySymbol)}</span>
              </div>
              {Number(order.discount_amount) > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount {order.discount_code ? `(${order.discount_code})` : ''}</span>
                  <span>-{formatMoney(order.discount_amount, currencySymbol)}</span>
                </div>
              )}
              <div className="flex justify-between text-muted">
                <span>Delivery Fee</span>
                <span>{formatMoney(order.delivery_fee, currencySymbol)}</span>
              </div>
              <div className="flex justify-between text-base font-semibold border-t border-hairline pt-3">
                <span>Total (Cash on Delivery)</span>
                <span>{formatMoney(order.total_amount, currencySymbol)}</span>
              </div>
            </div>
          </div>

          {/* Activity Log */}
          <div className="border border-hairline bg-white p-6">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3 mb-4">
              Order Activity Log
            </h2>
            {!order.history || order.history.length === 0 ? (
              <p className="text-xs text-muted">No status events recorded.</p>
            ) : (
              <ol className="space-y-4 border-l border-hairline pl-4 ml-1.5">
                {order.history.map((h) => (
                  <li key={h.id} className="text-xs">
                    <p className="font-medium text-ink">
                      {ORDER_STATUS_META[h.new_status]?.label || h.new_status}
                      {h.previous_status && (
                        <span className="text-muted font-normal">
                          {' '}
                          (from {ORDER_STATUS_META[h.previous_status]?.label})
                        </span>
                      )}
                    </p>
                    {h.note && <p className="text-muted mt-0.5">{h.note}</p>}
                    <p className="text-[11px] text-muted/80 mt-0.5">{formatDateTime(h.created_at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>

        {/* Right: Status & COD Payment Control Panel */}
        <aside className="lg:col-span-4">
          <form
            onSubmit={handleUpdate}
            className="border border-hairline bg-white p-6 space-y-5 sticky top-24"
          >
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              Fulfillment &amp; COD Control
            </h2>

            <div>
              <label htmlFor="order-status" className="editorial-label">
                Order Status
              </label>
              <select
                id="order-status"
                value={nextStatus}
                onChange={(e) => setNextStatus(e.target.value as OrderStatus)}
                className="editorial-input"
              >
                {ORDER_STATUS_LIST.map((s) => (
                  <option key={s} value={s}>
                    {ORDER_STATUS_META[s].label}
                  </option>
                ))}
              </select>
            </div>

            {willRestoreInventory && (
              <div className="flex items-start gap-2.5 bg-amber-50 border border-amber-200 p-3 text-xs text-amber-950">
                <RotateCcw className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Saving this status will automatically restore ordered quantities back to variant
                  inventory and record an audit movement.
                </span>
              </div>
            )}

            {order.inventory_restored && (
              <p className="text-xs text-muted bg-linen px-3 py-2 border border-hairline">
                Inventory has already been restored for this order.
              </p>
            )}

            <div>
              <label htmlFor="payment-status" className="editorial-label">
                COD Payment Collection
              </label>
              <select
                id="payment-status"
                value={nextPaymentStatus}
                onChange={(e) => setNextPaymentStatus(e.target.value as PaymentStatus)}
                className="editorial-input"
              >
                <option value="unpaid">Unpaid (Cash pending)</option>
                <option value="paid">Paid (COD cash collected)</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>

            {nextStatus === 'delivered' && nextPaymentStatus === 'unpaid' && (
              <button
                type="button"
                onClick={() => setNextPaymentStatus('paid')}
                className="btn-secondary w-full text-xs py-2"
              >
                <Banknote className="w-4 h-4" />
                Mark COD as Collected (Paid)
              </button>
            )}

            <div>
              <label htmlFor="status-note" className="editorial-label">
                Customer-Visible Timeline Note (Optional)
              </label>
              <input
                id="status-note"
                type="text"
                value={statusNote}
                onChange={(e) => setStatusNote(e.target.value)}
                className="editorial-input text-xs"
                placeholder="e.g. Dispatched via courier, arriving today"
              />
            </div>

            <div>
              <label htmlFor="internal-notes" className="editorial-label">
                Internal Admin Notes (Private)
              </label>
              <textarea
                id="internal-notes"
                rows={3}
                value={internalNotes}
                onChange={(e) => setInternalNotes(e.target.value)}
                className="editorial-input text-xs"
                placeholder="Staff-only notes (never visible on customer tracking)"
              />
            </div>

            <button type="submit" disabled={saving} className="btn-primary w-full py-3">
              {saving ? 'Updating Order...' : 'Save Order Update'}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
