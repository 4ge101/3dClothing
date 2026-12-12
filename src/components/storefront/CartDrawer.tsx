import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Minus, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import { useCart } from '@/context/CartContext';
import { useStore } from '@/context/StoreContext';
import { formatMoney } from '@/lib/format';

export function CartDrawer() {
  const {
    items,
    drawerOpen,
    setDrawerOpen,
    updateQuantity,
    removeItem,
    subtotal,
    totalItems,
    hasUnavailableItems,
  } = useCart();
  const { currencySymbol } = useStore();
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (drawerOpen && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', 'true');
    } else if (!drawerOpen && dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const onClose = () => setDrawerOpen(false);
    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) dialog.close();
      pressedOutside = false;
    };
    dialog.addEventListener('close', onClose);
    dialog.addEventListener('pointerdown', onDown);
    dialog.addEventListener('pointerup', onUp);
    return () => {
      dialog.removeEventListener('close', onClose);
      dialog.removeEventListener('pointerdown', onDown);
      dialog.removeEventListener('pointerup', onUp);
    };
  }, [setDrawerOpen]);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="cart-drawer-heading"
      className="m-0 ml-auto h-[100dvh] max-h-[100dvh] w-full max-w-md bg-canvas text-ink border-l border-hairline p-0 shadow-2xl"
    >
      <div className="flex flex-col h-full">
        <div className="flex items-center justify-between px-6 py-5 border-b border-hairline bg-white">
          <h1 id="cart-drawer-heading" className="font-display text-xl font-medium">
            Shopping Bag ({totalItems})
          </h1>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close shopping bag"
            className="p-1.5 text-muted hover:text-ink"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {items.length === 0 ? (
            <div className="py-16 text-center">
              <ShoppingBag className="w-8 h-8 text-muted/60 mx-auto mb-3" />
              <p className="font-display text-xl mb-1">Your bag is empty</p>
              <p className="text-xs text-muted mb-6">Explore the catalog to add garments to your bag.</p>
              <Link
                to="/shop"
                onClick={() => setDrawerOpen(false)}
                className="btn-primary"
              >
                Explore Catalog
              </Link>
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.variantId}
                className={`flex gap-4 pb-5 border-b border-hairline ${
                  !item.available ? 'opacity-70' : ''
                }`}
              >
                <Link
                  to={`/product/${item.productSlug}`}
                  onClick={() => setDrawerOpen(false)}
                  className="w-20 h-24 bg-linen border border-hairline shrink-0 overflow-hidden"
                >
                  {item.imageUrl ? (
                    <img
                      src={item.imageUrl}
                      alt={item.productName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center text-[10px] uppercase text-muted">
                      No photo
                    </div>
                  )}
                </Link>
                <div className="flex-1 min-w-0">
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      to={`/product/${item.productSlug}`}
                      onClick={() => setDrawerOpen(false)}
                      className="text-sm font-medium text-ink hover:underline truncate"
                    >
                      {item.productName}
                    </Link>
                    <button
                      type="button"
                      onClick={() => removeItem(item.variantId)}
                      aria-label={`Remove ${item.productName}`}
                      className="text-muted hover:text-red-700 p-0.5"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center gap-2 mt-1 text-xs text-muted">
                    <span
                      className="inline-block w-3 h-3 rounded-full border border-hairline"
                      style={{ backgroundColor: item.colorHex }}
                    />
                    <span>
                      {item.colorName} / {item.size}
                    </span>
                  </div>

                  {!item.available && (
                    <p className="mt-1.5 flex items-center gap-1 text-xs text-red-700">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Unavailable — remove to checkout
                    </p>
                  )}

                  <div className="flex items-center justify-between mt-3">
                    <div className="inline-flex items-center border border-hairline bg-white">
                      <button
                        type="button"
                        disabled={!item.available}
                        onClick={() => updateQuantity(item.variantId, item.quantity - 1)}
                        aria-label="Decrease quantity"
                        className="px-2 py-1 text-muted hover:text-ink disabled:opacity-40"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="px-2.5 text-xs font-medium">{item.quantity}</span>
                      <button
                        type="button"
                        disabled={!item.available || item.quantity >= item.maxStock}
                        onClick={() => updateQuantity(item.variantId, item.quantity + 1)}
                        aria-label="Increase quantity"
                        className="px-2 py-1 text-muted hover:text-ink disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <span className="text-sm font-medium">
                      {formatMoney(item.unitPrice * item.quantity, currencySymbol)}
                    </span>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {items.length > 0 && (
          <div className="border-t border-hairline bg-white px-6 py-5 space-y-4">
            <div className="flex items-center justify-between text-sm">
              <span className="uppercase tracking-editorial text-xs text-muted">Subtotal</span>
              <span className="font-medium text-base">{formatMoney(subtotal, currencySymbol)}</span>
            </div>
            <p className="text-xs text-muted">
              Delivery charge &amp; Cash on Delivery total calculated at checkout.
            </p>
            {hasUnavailableItems && (
              <p className="text-xs text-red-700">
                Remove unavailable items before proceeding to checkout.
              </p>
            )}
            <div className="grid grid-cols-2 gap-2.5">
              <Link
                to="/cart"
                onClick={() => setDrawerOpen(false)}
                className="btn-secondary text-center"
              >
                View Bag
              </Link>
              <Link
                to="/checkout"
                onClick={(e) => {
                  if (hasUnavailableItems) {
                    e.preventDefault();
                    return;
                  }
                  setDrawerOpen(false);
                }}
                aria-disabled={hasUnavailableItems}
                className={`btn-primary text-center ${hasUnavailableItems ? 'opacity-45 pointer-events-none' : ''}`}
              >
                Checkout (COD)
              </Link>
            </div>
          </div>
        )}
      </div>
    </dialog>
  );
}
