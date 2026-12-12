import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  DollarSign,
  Package,
  ShoppingCart,
  Users,
  XCircle,
} from 'lucide-react';
import { fetchDashboardMetrics } from '@/services/adminService';
import type { DashboardMetrics } from '@/types/database';
import { useStore } from '@/context/StoreContext';
import { formatDateShort, formatMoney, ORDER_STATUS_META, PAYMENT_STATUS_META } from '@/lib/format';

export function AdminOverviewPage() {
  const { settings, currencySymbol } = useStore();
  const [days, setDays] = useState<number>(30);
  const [metrics, setMetrics] = useState<DashboardMetrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);
    fetchDashboardMetrics(days)
      .then((res) => {
        if (active) setMetrics(res);
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [days]);

  const series = metrics?.sales_series || [];
  const maxRev = Math.max(1, ...series.map((d) => Number(d.revenue)));

  const needsSetup =
    !settings?.brand_name?.trim() || (metrics && metrics.total_products === 0);

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Live Telemetry</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">Business Overview</h1>
        </div>
        <div className="inline-flex border border-hairline bg-white">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => setDays(d)}
              className={`px-3.5 py-2 text-xs font-medium ${
                days === d ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
              }`}
            >
              {d} Days
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">{error}</div>
      )}

      {/* First-Run Store Setup Checklist */}
      {needsSetup && !loading && (
        <section className="border border-hairline bg-linen/70 p-6 space-y-4">
          <h2 className="font-display text-2xl font-medium">First-Run Setup Checklist</h2>
          <p className="text-xs text-muted">
            Configure your brand identity and publish your first garments to launch your live
            storefront.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <Link
              to="/admin/settings"
              className="border border-hairline bg-white p-4 hover:border-ink transition-colors flex items-center justify-between"
            >
              <span>1. Configure Brand &amp; Delivery Settings</span>
              <ArrowRight className="w-4 h-4 text-muted" />
            </Link>
            <Link
              to="/admin/categories"
              className="border border-hairline bg-white p-4 hover:border-ink transition-colors flex items-center justify-between"
            >
              <span>2. Create Categories &amp; Collections</span>
              <ArrowRight className="w-4 h-4 text-muted" />
            </Link>
            <Link
              to="/admin/products/new"
              className="border border-hairline bg-white p-4 hover:border-ink transition-colors flex items-center justify-between"
            >
              <span>3. Publish Your First Product</span>
              <ArrowRight className="w-4 h-4 text-muted" />
            </Link>
          </div>
        </section>
      )}

      {/* Primary KPI Grid */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="border border-hairline bg-white p-5">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-[10px] uppercase tracking-editorial">Completed Revenue</span>
            <DollarSign className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-medium">
            {loading ? '—' : formatMoney(metrics?.completed_revenue ?? 0, currencySymbol)}
          </p>
          <p className="text-[11px] text-muted mt-1">Delivered &amp; COD collected</p>
        </div>

        <div className="border border-hairline bg-white p-5">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-[10px] uppercase tracking-editorial">Total Orders</span>
            <ShoppingCart className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-medium">
            {loading ? '—' : metrics?.total_orders ?? 0}
          </p>
          <p className="text-[11px] text-muted mt-1">All-time COD orders</p>
        </div>

        <div className="border border-hairline bg-white p-5">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-[10px] uppercase tracking-editorial">Active Products</span>
            <Package className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-medium">
            {loading ? '—' : metrics?.total_products ?? 0}
          </p>
          <p className="text-[11px] text-muted mt-1">
            {metrics?.low_stock_variants ?? 0} low-stock &middot; {metrics?.out_of_stock_variants ?? 0} out
          </p>
        </div>

        <div className="border border-hairline bg-white p-5">
          <div className="flex items-center justify-between text-muted mb-2">
            <span className="text-[10px] uppercase tracking-editorial">Customers</span>
            <Users className="w-4 h-4" />
          </div>
          <p className="font-display text-2xl sm:text-3xl font-medium">
            {loading ? '—' : metrics?.total_customers ?? 0}
          </p>
          <p className="text-[11px] text-muted mt-1">Unique verified recipients</p>
        </div>
      </section>

      {/* Order Pipeline Status Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="border border-hairline bg-white px-4 py-3.5 flex items-center gap-3">
          <Clock className="w-4 h-4 text-amber-700" />
          <div>
            <p className="text-[10px] uppercase tracking-editorial text-muted">Pending</p>
            <p className="text-lg font-semibold">{metrics?.pending_orders ?? 0}</p>
          </div>
        </div>
        <div className="border border-hairline bg-white px-4 py-3.5 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-sky-700" />
          <div>
            <p className="text-[10px] uppercase tracking-editorial text-muted">Confirmed</p>
            <p className="text-lg font-semibold">{metrics?.confirmed_orders ?? 0}</p>
          </div>
        </div>
        <div className="border border-hairline bg-white px-4 py-3.5 flex items-center gap-3">
          <CheckCircle2 className="w-4 h-4 text-emerald-700" />
          <div>
            <p className="text-[10px] uppercase tracking-editorial text-muted">Delivered</p>
            <p className="text-lg font-semibold">{metrics?.delivered_orders ?? 0}</p>
          </div>
        </div>
        <div className="border border-hairline bg-white px-4 py-3.5 flex items-center gap-3">
          <XCircle className="w-4 h-4 text-red-700" />
          <div>
            <p className="text-[10px] uppercase tracking-editorial text-muted">Cancelled</p>
            <p className="text-lg font-semibold">{metrics?.cancelled_orders ?? 0}</p>
          </div>
        </div>
        <Link
          to="/admin/inventory"
          className="border border-hairline bg-white px-4 py-3.5 flex items-center gap-3 hover:border-ink transition-colors"
        >
          <AlertTriangle className="w-4 h-4 text-amber-700" />
          <div>
            <p className="text-[10px] uppercase tracking-editorial text-muted">Low Stock Alerts</p>
            <p className="text-lg font-semibold">
              {(metrics?.low_stock_variants ?? 0) + (metrics?.out_of_stock_variants ?? 0)}
            </p>
          </div>
        </Link>
      </section>

      {/* Sales Over Time Chart + Best Sellers */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8 border border-hairline bg-white p-6">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="font-display text-2xl font-medium">Sales Over Time</h2>
              <p className="text-xs text-muted">
                Gross order volume (excluding cancelled/returned) over the last {days} days
              </p>
            </div>
          </div>

          {series.length === 0 ? (
            <div className="h-56 flex items-center justify-center text-xs text-muted">
              No sales data recorded in this period yet.
            </div>
          ) : (
            <div className="h-60 flex flex-col">
              <div className="flex-1 flex items-end gap-1 border-b border-hairline pb-2">
                {series.map((pt) => {
                  const pct = Math.max(2, Math.round((Number(pt.revenue) / maxRev) * 100));
                  return (
                    <div
                      key={pt.date}
                      className="flex-1 h-full flex flex-col justify-end group relative"
                      title={`${pt.date}: ${pt.orders} order(s), ${formatMoney(pt.revenue, currencySymbol)}`}
                    >
                      <div
                        className={`w-full transition-colors ${
                          Number(pt.revenue) > 0
                            ? 'bg-ink group-hover:bg-accent'
                            : 'bg-hairline/70'
                        }`}
                        style={{ height: `${Number(pt.revenue) > 0 ? pct : 3}%` }}
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex justify-between text-[10px] text-muted pt-2">
                <span>{series[0]?.date}</span>
                <span>{series[Math.floor(series.length / 2)]?.date}</span>
                <span>{series[series.length - 1]?.date}</span>
              </div>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 border border-hairline bg-white p-6">
          <h2 className="font-display text-2xl font-medium mb-4">Best-Selling Products</h2>
          {!metrics?.best_sellers || metrics.best_sellers.length === 0 ? (
            <p className="text-xs text-muted py-10 text-center">
              Best-selling products will appear once customers place orders.
            </p>
          ) : (
            <div className="divide-y divide-hairline">
              {metrics.best_sellers.map((item, idx) => (
                <div key={`${item.product_id}-${idx}`} className="py-3 flex items-center gap-3 text-sm">
                  <div className="w-10 h-12 bg-linen border border-hairline shrink-0 overflow-hidden">
                    {item.image_url && (
                      <img src={item.image_url} alt={item.product_name} className="w-full h-full object-cover" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.product_name}</p>
                    <p className="text-xs text-muted">{item.units_sold} unit(s) sold</p>
                  </div>
                  <span className="text-xs font-semibold tabular-nums">
                    {formatMoney(item.gross_revenue, currencySymbol)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Recent Orders */}
      <section className="border border-hairline bg-white">
        <div className="px-6 py-4 border-b border-hairline flex items-center justify-between">
          <h2 className="font-display text-2xl font-medium">Recent Orders</h2>
          <Link to="/admin/orders" className="text-xs uppercase tracking-editorial hover:underline">
            View All Orders
          </Link>
        </div>

        {!metrics?.recent_orders || metrics.recent_orders.length === 0 ? (
          <p className="p-8 text-center text-xs text-muted">
            No orders have been placed yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                  <th className="py-3 px-6">Order #</th>
                  <th className="py-3 px-4">Customer</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-4">Payment</th>
                  <th className="py-3 px-6 text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {metrics.recent_orders.map((ord) => (
                  <tr key={ord.id} className="hover:bg-linen/30">
                    <td className="py-3.5 px-6 font-mono text-xs">
                      <Link to={`/admin/orders/${ord.id}`} className="underline hover:text-accent">
                        {ord.order_number}
                      </Link>
                    </td>
                    <td className="py-3.5 px-4">
                      <p className="font-medium">{ord.customer_name}</p>
                      <p className="text-xs text-muted">{ord.phone}</p>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted">
                      {formatDateShort(ord.created_at)}
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 text-[11px] border ${
                          ORDER_STATUS_META[ord.order_status]?.tone
                        }`}
                      >
                        {ORDER_STATUS_META[ord.order_status]?.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-4">
                      <span
                        className={`inline-block px-2.5 py-0.5 text-[11px] border ${
                          PAYMENT_STATUS_META[ord.payment_status]?.tone
                        }`}
                      >
                        {PAYMENT_STATUS_META[ord.payment_status]?.label}
                      </span>
                    </td>
                    <td className="py-3.5 px-6 text-right font-medium tabular-nums">
                      {formatMoney(ord.total_amount, currencySymbol)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
