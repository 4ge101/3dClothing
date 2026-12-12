import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Eye, Search } from 'lucide-react';
import { adminFetchOrders } from '@/services/adminService';
import type { Order } from '@/types/database';
import {
  formatDateTime,
  formatMoney,
  ORDER_STATUS_LIST,
  ORDER_STATUS_META,
  PAYMENT_STATUS_META,
} from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { EmptyState } from '@/components/ui/EmptyState';

export function AdminOrdersPage() {
  const { currencySymbol } = useStore();
  const { notify } = useToast();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchOrders({ search, status, fromDate, toDate });
      setOrders(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load orders.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, status, fromDate, toDate, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div className="space-y-6">
      <div className="border-b border-hairline pb-5">
        <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Fulfillment</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium">Orders (Cash on Delivery)</h1>
      </div>

      {/* Filter Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white border border-hairline p-4">
        <div className="sm:col-span-4 relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Order #, customer name, phone, district..."
            className="editorial-input pl-9 text-xs py-2"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by order status"
            className="editorial-input text-xs py-2"
          >
            <option value="all">All Order Statuses</option>
            {ORDER_STATUS_LIST.map((s) => (
              <option key={s} value={s}>
                {ORDER_STATUS_META[s].label}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-2">
          <input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            aria-label="From date"
            className="editorial-input text-xs py-2"
          />
        </div>
        <div className="sm:col-span-2">
          <input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            aria-label="To date"
            className="editorial-input text-xs py-2"
          />
        </div>
        <div className="sm:col-span-1">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setStatus('all');
              setFromDate('');
              setToDate('');
            }}
            className="btn-secondary w-full py-2 px-2 text-xs"
          >
            Reset
          </button>
        </div>
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading orders...
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          title="No orders yet"
          description="Cash on Delivery orders submitted from the storefront will appear here in real time."
        />
      ) : (
        <div className="border border-hairline bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                <th className="py-3 px-5">Order #</th>
                <th className="py-3 px-4">Customer &amp; Location</th>
                <th className="py-3 px-4">Items</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">COD Payment</th>
                <th className="py-3 px-4">Total</th>
                <th className="py-3 px-5 text-right">Manage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {orders.map((order) => (
                <tr key={order.id} className="hover:bg-linen/30">
                  <td className="py-3.5 px-5">
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="font-mono text-xs font-medium underline hover:text-accent"
                    >
                      {order.order_number}
                    </Link>
                    <p className="text-[11px] text-muted mt-0.5">{formatDateTime(order.created_at)}</p>
                  </td>
                  <td className="py-3.5 px-4">
                    <p className="font-medium text-sm">{order.customer_name}</p>
                    <p className="text-xs text-muted">
                      {order.phone} &middot; {order.municipality}, {order.district}
                    </p>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-muted">
                    {(order.items || []).reduce((s, i) => s + i.quantity, 0)} item(s)
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 text-[11px] border ${
                        ORDER_STATUS_META[order.order_status]?.tone
                      }`}
                    >
                      {ORDER_STATUS_META[order.order_status]?.label}
                    </span>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-block px-2.5 py-0.5 text-[11px] border ${
                        PAYMENT_STATUS_META[order.payment_status]?.tone
                      }`}
                    >
                      {PAYMENT_STATUS_META[order.payment_status]?.label}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 font-medium tabular-nums">
                    {formatMoney(order.total_amount, currencySymbol)}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <Link
                      to={`/admin/orders/${order.id}`}
                      className="inline-flex items-center gap-1 text-xs uppercase tracking-editorial hover:underline"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Open
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
