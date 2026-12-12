import { Link } from 'react-router-dom';
import { AlertTriangle, Minus, Plus, RefreshCw, ShoppingBag, Trash2 } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { formatMoney } from '@/lib/format';
import { EmptyState } from '@/components/ui/EmptyState';

export function CartPage() {
  const {
    items,
    subtotal,
    syncing,
    hasUnavailableItems,
    updateQuantity,
    removeItem,
    validateCartStock,
  } = useCart();
  const { settings, currencySymbol } = useStore();
  const { notify } = useToast();

  const handleRefreshStock = async () => {
    const res = await validateCartStock();
    if (res.issues.length > 0) {
      notify(res.issues[0], 'error');
    } else {
      notify('All items in your bag are available.', 'success');
    }
  };

  if (items.length === 0) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <EmptyState
          icon={<ShoppingBag className="w-8 h-8" />}
          title="Your shopping bag is empty"
          description="Browse our collection to add garments before proceeding to Cash on Delivery checkout."
          actionLabel="Browse Catalog"
          actionTo="/shop"
        />
      </div>
    );
  }

  const defaultFee = Number(settings?.default_delivery_fee ?? 0);
  const freeThreshold = settings?.free_delivery_threshold;
  const estDelivery =
    freeThreshold != null && subtotal >= Number(freeThreshold) ? 0 : defaultFee;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5 mb-8">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Review Bag</p>
          <h1 className="font-display text-4xl font-medium">Shopping Bag</h1>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={handleRefreshStock}
          className="btn-ghost text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          Verify Live Stock
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <div className="lg:col-span-8 divide-y divide-hairline border-t border-b border-hairline">
          {items.map((item) => (
            <div key={item.variantId} className="py-6 flex gap-5">
              <Link
                to={`/product/${item.productSlug}`}
                className="w-24 h-32 bg-linen border border-hairline shrink-0 overflow-hidden"
              >
                {item.imageUrl ? (
                  <img src={item.imageUrl} alt={item.productName} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[10px] uppercase text-muted">
                    No photo
                  </div>
                )}
              </Link>
              <div className="flex-1 min-w-0 flex flex-col justify-between">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <Link
                      to={`/product/${item.productSlug}`}
                      className="font-medium text-base text-ink hover:underline"
                    >
                      {item.productName}
                    </Link>
                    <div className="flex items-center gap-2 mt-1.5 text-xs text-muted">
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-hairline"
                        style={{ backgroundColor: item.colorHex }}
                      />
                      <span>
                        {item.colorName} &middot; Size {item.size}
                      </span>
                    </div>
                    {!item.available && (
                      <p className="mt-2 inline-flex items-center gap-1.5 text-xs text-red-700 font-medium">
                        <AlertTriangle className="w-3.5 h-3.5" />
                        Item is out of stock or no longer available. Remove it to proceed.
                      </p>
                    )}
                  </div>
                  <p className="font-medium text-base">
                    {formatMoney(item.unitPrice * item.quantity, currencySymbol)}
                  </p>
                </div>

                <div className="flex items-center justify-between mt-4">
                  <div className="inline-flex items-center border border-hairline bg-white">
                    <button
                      type="button"
                      disabled={!item.available}
                      onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                      aria-label="Decrease quantity"
                      className="px-3 py-1.5 text-muted hover:text-ink disabled:opacity-40"
                    >
                      <Minus className="w-3.5 h-3.5" />
                    </button>
                    <span className="px-3 text-xs font-medium tabular-nums">{item.quantity}</span>
                    <button
                      type="button"
                      disabled={!item.available || item.quantity >= item.maxStock}
                      onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                      aria-label="Increase quantity"
                      className="px-3 py-1.5 text-muted hover:text-ink disabled:opacity-40"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.variantId)}
                    className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-red-700"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Remove
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        <aside className="lg:col-span-4">
          <div className="border border-hairline bg-white p-6 space-y-5 sticky top-24">
            <h2 className="font-display text-2xl font-medium">Order Summary</h2>
            <div className="space-y-3 text-sm border-b border-hairline pb-4">
              <div className="flex justify-between">
                <span className="text-muted">Subtotal</span>
                <span>{formatMoney(subtotal, currencySymbol)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted">Estimated Delivery</span>
                <span>
                  {estDelivery === 0 ? 'Complimentary' : formatMoney(estDelivery, currencySymbol)}
                </span>
              </div>
            </div>
            <div className="flex justify-between text-base font-semibold">
              <span>Estimated Total</span>
              <span>{formatMoney(subtotal + estDelivery, currencySymbol)}</span>
            </div>
            <p className="text-xs text-muted leading-relaxed">
              Exact delivery fee and any discount codes are verified server-side during Cash on
              Delivery checkout.
            </p>
            {hasUnavailableItems && (
              <p className="text-xs text-red-700">
                Please remove unavailable items from your bag before checking out.
              </p>
            )}
            <Link
              to="/checkout"
              onClick={(e) => {
                if (hasUnavailableItems) e.preventDefault();
              }}
              aria-disabled={hasUnavailableItems}
              className={`btn-primary w-full ${hasUnavailableItems ? 'opacity-45 pointer-events-none' : ''}`}
            >
              Proceed to Cash on Delivery Checkout
            </Link>
            <Link to="/shop" className="btn-secondary w-full">
              Continue Shopping
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
