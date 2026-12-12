import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { CartItem, Product, ProductVariant } from '@/types/database';
import { fetchLiveVariantsByIds } from '@/services/storefrontService';
import { getEffectivePrice, getPrimaryImage } from '@/lib/format';
import { isSupabaseConfigured } from '@/lib/supabase';

const CART_STORAGE_KEY = 'atelier_commerce_cart_v1';

interface CartContextValue {
  items: CartItem[];
  drawerOpen: boolean;
  setDrawerOpen: (open: boolean) => void;
  syncing: boolean;
  idempotencyKey: string;
  regenerateIdempotencyKey: () => void;
  addItem: (product: Product, variant: ProductVariant, quantity: number) => { ok: boolean; error?: string };
  updateQuantity: (variantId: string, quantity: number) => void;
  removeItem: (variantId: string) => void;
  clearCart: () => void;
  validateCartStock: () => Promise<{ valid: boolean; issues: string[] }>;
  totalItems: number;
  subtotal: number;
  hasUnavailableItems: boolean;
}

const CartContext = createContext<CartContextValue | null>(null);

function loadStoredCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>(loadStoredCart);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  useEffect(() => {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota errors
    }
  }, [items]);

  const regenerateIdempotencyKey = useCallback(() => {
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  const validateCartStock = useCallback(async (): Promise<{ valid: boolean; issues: string[] }> => {
    if (!isSupabaseConfigured || items.length === 0) {
      return { valid: items.length > 0, issues: items.length === 0 ? ['Your cart is empty.'] : [] };
    }

    setSyncing(true);
    try {
      const ids = items.map((i) => i.variantId);
      const liveVariants = await fetchLiveVariantsByIds(ids);
      const map = new Map(liveVariants.map((v) => [v.id, v]));
      const issues: string[] = [];

      const updated: CartItem[] = items.map((item) => {
        const live = map.get(item.variantId);
        if (!live || !live.is_active || !live.product || live.product.status !== 'published') {
          issues.push(`${item.productName} (${item.size} / ${item.colorName}) is no longer available.`);
          return { ...item, maxStock: 0, available: false };
        }
        const livePrice = getEffectivePrice(live.product, live);
        const liveStock = Math.max(0, live.stock_quantity);
        if (liveStock === 0) {
          issues.push(`${live.product.name} (${live.size} / ${live.color_name}) is out of stock.`);
          return {
            ...item,
            productName: live.product.name,
            unitPrice: livePrice,
            regularPrice: Number(live.product.regular_price),
            maxStock: 0,
            available: false,
          };
        }

        let nextQty = item.quantity;
        if (item.quantity > liveStock) {
          nextQty = liveStock;
          issues.push(
            `Adjusted ${live.product.name} (${live.size} / ${live.color_name}) to ${liveStock} available.`
          );
        }

        return {
          ...item,
          productName: live.product.name,
          productSlug: live.product.slug,
          imageUrl: getPrimaryImage(live.product) || item.imageUrl,
          unitPrice: livePrice,
          regularPrice: Number(live.product.regular_price),
          quantity: nextQty,
          maxStock: liveStock,
          available: true,
        };
      });

      setItems(updated);
      return { valid: issues.length === 0 && updated.every((i) => i.available), issues };
    } catch (err) {
      return {
        valid: false,
        issues: [err instanceof Error ? err.message : 'Unable to verify live inventory.'],
      };
    } finally {
      setSyncing(false);
    }
  }, [items]);

  // Sync live stock once on initial mount if cart is non-empty
  useEffect(() => {
    if (items.length > 0 && isSupabaseConfigured) {
      void validateCartStock();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const addItem = useCallback(
    (product: Product, variant: ProductVariant, quantity: number) => {
      if (!variant.is_active || variant.stock_quantity <= 0) {
        return { ok: false, error: 'Selected variant is currently out of stock.' };
      }
      const existing = items.find((i) => i.variantId === variant.id);
      const nextQty = (existing?.quantity || 0) + quantity;
      if (nextQty > variant.stock_quantity) {
        return {
          ok: false,
          error: `Only ${variant.stock_quantity} left in stock for ${variant.size} / ${variant.color_name}.`,
        };
      }

      const unitPrice = getEffectivePrice(product, variant);
      const imageUrl = getPrimaryImage(product);

      setItems((prev) => {
        if (existing) {
          return prev.map((i) =>
            i.variantId === variant.id
              ? { ...i, quantity: nextQty, maxStock: variant.stock_quantity, unitPrice, available: true }
              : i
          );
        }
        return [
          ...prev,
          {
            variantId: variant.id,
            productId: product.id,
            productName: product.name,
            productSlug: product.slug,
            imageUrl,
            size: variant.size,
            colorName: variant.color_name,
            colorHex: variant.color_hex,
            unitPrice,
            regularPrice: Number(product.regular_price),
            quantity,
            maxStock: variant.stock_quantity,
            available: true,
          },
        ];
      });
      regenerateIdempotencyKey();
      return { ok: true };
    },
    [items, regenerateIdempotencyKey]
  );

  const updateQuantity = useCallback(
    (variantId: string, quantity: number) => {
      if (quantity <= 0) {
        setItems((prev) => prev.filter((i) => i.variantId !== variantId));
        regenerateIdempotencyKey();
        return;
      }
      setItems((prev) =>
        prev.map((i) =>
          i.variantId === variantId
            ? { ...i, quantity: Math.min(quantity, Math.max(1, i.maxStock)) }
            : i
        )
      );
      regenerateIdempotencyKey();
    },
    [regenerateIdempotencyKey]
  );

  const removeItem = useCallback(
    (variantId: string) => {
      setItems((prev) => prev.filter((i) => i.variantId !== variantId));
      regenerateIdempotencyKey();
    },
    [regenerateIdempotencyKey]
  );

  const clearCart = useCallback(() => {
    setItems([]);
    regenerateIdempotencyKey();
  }, [regenerateIdempotencyKey]);

  const totalItems = useMemo(() => items.reduce((sum, i) => sum + i.quantity, 0), [items]);
  const subtotal = useMemo(
    () => items.reduce((sum, i) => sum + (i.available ? i.unitPrice * i.quantity : 0), 0),
    [items]
  );
  const hasUnavailableItems = useMemo(() => items.some((i) => !i.available || i.maxStock <= 0), [items]);

  return (
    <CartContext.Provider
      value={{
        items,
        drawerOpen,
        setDrawerOpen,
        syncing,
        idempotencyKey,
        regenerateIdempotencyKey,
        addItem,
        updateQuantity,
        removeItem,
        clearCart,
        validateCartStock,
        totalItems,
        subtotal,
        hasUnavailableItems,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error('useCart must be used within CartProvider');
  return ctx;
}
