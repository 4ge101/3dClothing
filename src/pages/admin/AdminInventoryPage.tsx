import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, History, SlidersHorizontal } from 'lucide-react';
import {
  adminAdjustInventory,
  adminFetchInventory,
  adminFetchInventoryMovements,
  type InventoryVariantRow,
} from '@/services/adminService';
import type { InventoryMovement, InventoryMovementType } from '@/types/database';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { formatDateTime } from '@/lib/format';
import { ModalDialog } from '@/components/ui/ModalDialog';

export function AdminInventoryPage() {
  const { settings } = useStore();
  const { notify } = useToast();
  const lowThreshold = settings?.low_stock_threshold ?? 5;

  const [tab, setTab] = useState<'all' | 'low' | 'out' | 'movements'>('all');
  const [variants, setVariants] = useState<InventoryVariantRow[]>([]);
  const [movements, setMovements] = useState<InventoryMovement[]>([]);
  const [loading, setLoading] = useState(true);

  const [adjustTarget, setAdjustTarget] = useState<InventoryVariantRow | null>(null);
  const [qtyChange, setQtyChange] = useState('10');
  const [movementType, setMovementType] = useState<InventoryMovementType>('restock');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [inv, movs] = await Promise.all([
        adminFetchInventory(),
        adminFetchInventoryMovements(80),
      ]);
      setVariants(inv);
      setMovements(movs);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load inventory.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const filteredVariants = variants.filter((v) => {
    if (tab === 'low') return v.stock_quantity > 0 && v.stock_quantity <= lowThreshold;
    if (tab === 'out') return v.stock_quantity === 0;
    return true;
  });

  const lowCount = variants.filter((v) => v.stock_quantity > 0 && v.stock_quantity <= lowThreshold).length;
  const outCount = variants.filter((v) => v.stock_quantity === 0).length;

  const handleAdjustSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustTarget) return;
    const delta = Math.trunc(Number(qtyChange));
    if (!delta || Number.isNaN(delta)) {
      notify('Enter a non-zero integer adjustment (e.g. +10 or -2).', 'error');
      return;
    }
    if (adjustTarget.stock_quantity + delta < 0) {
      notify(`Stock cannot become negative. Current stock is ${adjustTarget.stock_quantity}.`, 'error');
      return;
    }
    if (!reason.trim()) {
      notify('Provide a reason for this stock adjustment.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      await adminAdjustInventory({
        variantId: adjustTarget.id,
        quantityChange: delta,
        movementType,
        reason: reason.trim(),
      });
      notify('Inventory adjusted and logged.', 'success');
      setAdjustTarget(null);
      setReason('');
      setQtyChange('10');
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Adjustment failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-hairline pb-5">
        <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Stock Control</p>
        <h1 className="font-display text-3xl sm:text-4xl font-medium">Inventory Management</h1>
        <p className="text-xs text-muted mt-1">
          Low-stock threshold is currently set to <strong>{lowThreshold}</strong> units (configurable
          in Store Settings).
        </p>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-hairline pb-3">
        {[
          { id: 'all', label: `All Variants (${variants.length})` },
          { id: 'low', label: `Low Stock (${lowCount})` },
          { id: 'out', label: `Out of Stock (${outCount})` },
          { id: 'movements', label: `Movement History (${movements.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs uppercase tracking-editorial border transition-colors ${
              tab === item.id
                ? 'bg-ink text-canvas border-ink'
                : 'bg-white text-muted border-hairline hover:text-ink'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading inventory...
        </div>
      ) : tab === 'movements' ? (
        <div className="border border-hairline bg-white overflow-x-auto">
          {movements.length === 0 ? (
            <p className="p-8 text-center text-xs text-muted">No inventory movements recorded yet.</p>
          ) : (
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-4">Product &amp; Variant</th>
                  <th className="py-3 px-4">Type</th>
                  <th className="py-3 px-4">Change</th>
                  <th className="py-3 px-4">Before &rarr; After</th>
                  <th className="py-3 px-4">Reason</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {movements.map((m) => (
                  <tr key={m.id}>
                    <td className="py-3 px-4 text-muted whitespace-nowrap">
                      {formatDateTime(m.created_at)}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-ink">{m.product?.name || 'Product'}</p>
                      {m.variant && (
                        <p className="text-muted">
                          {m.variant.color_name} / {m.variant.size}{' '}
                          {m.variant.sku ? `(${m.variant.sku})` : ''}
                        </p>
                      )}
                    </td>
                    <td className="py-3 px-4 uppercase tracking-wider text-[10px]">
                      {m.movement_type.replace(/_/g, ' ')}
                    </td>
                    <td
                      className={`py-3 px-4 font-semibold tabular-nums ${
                        m.quantity_change > 0 ? 'text-emerald-800' : 'text-red-700'
                      }`}
                    >
                      {m.quantity_change > 0 ? `+${m.quantity_change}` : m.quantity_change}
                    </td>
                    <td className="py-3 px-4 tabular-nums text-muted">
                      {m.previous_quantity} &rarr; <strong className="text-ink">{m.new_quantity}</strong>
                    </td>
                    <td className="py-3 px-4 text-muted">{m.reason}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="border border-hairline bg-white overflow-x-auto">
          {filteredVariants.length === 0 ? (
            <p className="p-8 text-center text-xs text-muted">
              No variants match this inventory view.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                  <th className="py-3 px-5">Product</th>
                  <th className="py-3 px-4">Variant</th>
                  <th className="py-3 px-4">SKU</th>
                  <th className="py-3 px-4">Stock Level</th>
                  <th className="py-3 px-5 text-right">Adjust</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {filteredVariants.map((v) => {
                  const isOut = v.stock_quantity === 0;
                  const isLow = !isOut && v.stock_quantity <= lowThreshold;
                  return (
                    <tr key={v.id} className="hover:bg-linen/30">
                      <td className="py-3.5 px-5">
                        {v.product ? (
                          <Link
                            to={`/admin/products/${v.product.id}`}
                            className="font-medium hover:underline"
                          >
                            {v.product.name}
                          </Link>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-3 h-3 rounded-full border border-hairline"
                            style={{ backgroundColor: v.color_hex }}
                          />
                          {v.color_name} / {v.size}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono text-xs text-muted">{v.sku || '—'}</td>
                      <td className="py-3.5 px-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 text-xs border font-medium ${
                            isOut
                              ? 'bg-red-50 text-red-900 border-red-200'
                              : isLow
                              ? 'bg-amber-50 text-amber-900 border-amber-200'
                              : 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          }`}
                        >
                          {(isOut || isLow) && <AlertTriangle className="w-3 h-3" />}
                          {v.stock_quantity} units
                        </span>
                      </td>
                      <td className="py-3.5 px-5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setAdjustTarget(v);
                            setQtyChange('10');
                            setMovementType('restock');
                            setReason('');
                          }}
                          className="btn-secondary py-1.5 px-3 text-[11px]"
                        >
                          <SlidersHorizontal className="w-3.5 h-3.5" />
                          Adjust Stock
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Adjust Stock Modal */}
      <ModalDialog
        open={Boolean(adjustTarget)}
        onClose={() => setAdjustTarget(null)}
        title="Adjust Variant Stock"
        maxWidthClass="max-w-md"
      >
        {adjustTarget && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="bg-linen/70 border border-hairline p-4 text-xs space-y-1">
              <p className="font-medium text-sm text-ink">{adjustTarget.product?.name}</p>
              <p className="text-muted">
                Variant: {adjustTarget.color_name} / {adjustTarget.size}
              </p>
              <p className="text-muted">
                Current Stock: <strong className="text-ink">{adjustTarget.stock_quantity}</strong>
              </p>
            </div>

            <div>
              <label htmlFor="adj-type" className="editorial-label">
                Movement Type
              </label>
              <select
                id="adj-type"
                value={movementType}
                onChange={(e) => setMovementType(e.target.value as InventoryMovementType)}
                className="editorial-input text-xs"
              >
                <option value="restock">Restock (Inbound Shipment)</option>
                <option value="adjustment">Manual Stock Audit / Adjustment</option>
              </select>
            </div>

            <div>
              <label htmlFor="adj-delta" className="editorial-label">
                Quantity Change (use negative to subtract) *
              </label>
              <input
                id="adj-delta"
                type="number"
                required
                value={qtyChange}
                onChange={(e) => setQtyChange(e.target.value)}
                className="editorial-input"
              />
              <p className="text-[11px] text-muted mt-1">
                Resulting stock:{' '}
                <strong>{adjustTarget.stock_quantity + (Math.trunc(Number(qtyChange)) || 0)}</strong>
              </p>
            </div>

            <div>
              <label htmlFor="adj-reason" className="editorial-label">
                Adjustment Reason *
              </label>
              <input
                id="adj-reason"
                type="text"
                required
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="editorial-input text-xs"
                placeholder="e.g. Received new batch from atelier / Damaged unit removed"
              />
            </div>

            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setAdjustTarget(null)}
                className="btn-secondary"
              >
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="btn-primary">
                <History className="w-3.5 h-3.5" />
                {submitting ? 'Saving...' : 'Apply & Log'}
              </button>
            </div>
          </form>
        )}
      </ModalDialog>
    </div>
  );
}
