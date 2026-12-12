import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { History, Search, Users } from 'lucide-react';
import { adminFetchCustomerOrders, adminFetchCustomers } from '@/services/adminService';
import type { Customer, Order } from '@/types/database';
import { formatDateShort, formatMoney, ORDER_STATUS_META } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState } from '@/components/ui/EmptyState';

export function AdminCustomersPage() {
  const { currencySymbol } = useStore();
  const { notify } = useToast();

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
  const [customerOrders, setCustomerOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await adminFetchCustomers(search);
      setCustomers(data);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load customers.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const openCustomerHistory = async (customer: Customer) => {
    setSelectedCustomer(customer);
    setOrdersLoading(true);
    try {
      const orders = await adminFetchCustomerOrders(customer.id);
      setCustomerOrders(orders);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load customer orders.', 'error');
    } finally {
      setOrdersLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-hairline pb-5">
        <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Directory</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium">Customers</h1>
      </div>

      <div className="bg-white border border-hairline p-4 max-w-md relative">
        <Search className="w-4 h-4 text-muted absolute left-7 top-1/2 -translate-y-1/2" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search by name, phone, email, or district..."
          className="editorial-input pl-9 text-xs py-2"
        />
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading customers...
        </div>
      ) : customers.length === 0 ? (
        <EmptyState
          icon={<Users className="w-7 h-7" />}
          title="No customers recorded yet"
          description="Customer records are automatically created and updated whenever a customer places an order."
        />
      ) : (
        <div className="border border-hairline bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                <th className="py-3 px-5">Customer</th>
                <th className="py-3 px-4">Contact</th>
                <th className="py-3 px-4">Default Delivery Area</th>
                <th className="py-3 px-4">Orders</th>
                <th className="py-3 px-4">Total Spent</th>
                <th className="py-3 px-5 text-right">History</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {customers.map((c) => (
                <tr key={c.id} className="hover:bg-linen/30">
                  <td className="py-3.5 px-5">
                    <p className="font-medium">{c.full_name}</p>
                    <p className="text-[11px] text-muted">Since {formatDateShort(c.created_at)}</p>
                  </td>
                  <td className="py-3.5 px-4 text-xs">
                    <p>{c.phone}</p>
                    {c.email && <p className="text-muted">{c.email}</p>}
                  </td>
                  <td className="py-3.5 px-4 text-xs text-muted">
                    {c.default_street ? (
                      <>
                        {c.default_street}, Ward {c.default_ward}, {c.default_municipality},{' '}
                        {c.default_district}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-xs font-medium tabular-nums">{c.total_orders}</td>
                  <td className="py-3.5 px-4 text-xs font-medium tabular-nums">
                    {formatMoney(c.total_spent, currencySymbol)}
                  </td>
                  <td className="py-3.5 px-5 text-right">
                    <button
                      type="button"
                      onClick={() => openCustomerHistory(c)}
                      className="btn-secondary py-1.5 px-3 text-[11px]"
                    >
                      <History className="w-3.5 h-3.5" />
                      View Orders
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={Boolean(selectedCustomer)}
        onClose={() => setSelectedCustomer(null)}
        title={selectedCustomer ? `${selectedCustomer.full_name} — Order History` : 'Customer History'}
        maxWidthClass="max-w-2xl"
      >
        {selectedCustomer && (
          <div className="space-y-5">
            <div className="bg-linen/70 border border-hairline p-4 text-xs grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <p className="text-muted uppercase tracking-editorial text-[10px]">Contact</p>
                <p className="font-medium mt-0.5">{selectedCustomer.phone}</p>
                {selectedCustomer.alt_phone && <p className="text-muted">Alt: {selectedCustomer.alt_phone}</p>}
                {selectedCustomer.email && <p className="text-muted">{selectedCustomer.email}</p>}
              </div>
              <div>
                <p className="text-muted uppercase tracking-editorial text-[10px]">Saved Address</p>
                <p className="mt-0.5">
                  {selectedCustomer.default_street}, Ward {selectedCustomer.default_ward},{' '}
                  {selectedCustomer.default_municipality}, {selectedCustomer.default_district},{' '}
                  {selectedCustomer.default_province}
                </p>
              </div>
            </div>

            {ordersLoading ? (
              <p className="text-xs text-muted text-center py-6">Loading orders...</p>
            ) : customerOrders.length === 0 ? (
              <p className="text-xs text-muted text-center py-6">No orders found.</p>
            ) : (
              <div className="divide-y divide-hairline border border-hairline">
                {customerOrders.map((ord) => (
                  <div key={ord.id} className="p-4 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <Link
                        to={`/admin/orders/${ord.id}`}
                        className="font-mono font-medium underline hover:text-accent"
                      >
                        {ord.order_number}
                      </Link>
                      <p className="text-muted mt-0.5">{formatDateShort(ord.created_at)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span
                        className={`px-2 py-0.5 border ${ORDER_STATUS_META[ord.order_status]?.tone}`}
                      >
                        {ORDER_STATUS_META[ord.order_status]?.label}
                      </span>
                      <span className="font-semibold tabular-nums">
                        {formatMoney(ord.total_amount, currencySymbol)}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
