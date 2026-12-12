import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Box, Check, Image as ImageIcon, Minus, Plus, ShoppingBag, X } from 'lucide-react';
import type { Product, ProductVariant } from '@/types/database';
import { formatMoney, getEffectivePrice } from '@/lib/format';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';

const Product3DViewer = lazy(() => import('@/components/three/Product3DViewer'));

interface ProductInspectionDrawerProps {
  product: Product | null;
  currencySymbol: string;
  relatedProducts: Product[];
  onClose: () => void;
  onSelectRelated: (product: Product) => void;
}

/**
 * Integrated Product Exploration Space triggered directly inside the 3D Boutique:
 * - Renders genuine interactive 3D inspection when `product.model_3d_url` exists.
 * - Renders high-resolution real product photography gallery when no 3D model exists.
 * - Full Size × Color selection, live stock verification, Cash on Delivery add-to-bag,
 *   and related garments discovery without leaving the immersive world.
 */
export function ProductInspectionDrawer({
  product,
  currencySymbol,
  relatedProducts,
  onClose,
  onSelectRelated,
}: ProductInspectionDrawerProps) {
  const { addItem, setDrawerOpen } = useCart();
  const { notify } = useToast();

  const [selectedColor, setSelectedColor] = useState('');
  const [selectedSize, setSelectedSize] = useState('');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');

  const sortedImages = useMemo(() => {
    if (!product?.images) return [];
    return [...product.images].sort((a, b) => {
      if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
      return a.sort_order - b.sort_order;
    });
  }, [product]);

  const activeVariants = useMemo(
    () => (product?.variants || []).filter((v) => v.is_active),
    [product]
  );

  const uniqueColors = useMemo(() => {
    const map = new Map<string, { name: string; hex: string }>();
    activeVariants.forEach((v) => {
      if (!map.has(v.color_name)) map.set(v.color_name, { name: v.color_name, hex: v.color_hex });
    });
    return Array.from(map.values());
  }, [activeVariants]);

  const uniqueSizes = useMemo(() => {
    const set = new Set<string>();
    activeVariants.forEach((v) => set.add(v.size));
    return Array.from(set);
  }, [activeVariants]);

  useEffect(() => {
    if (!product) return;
    setActiveImageIdx(0);
    setQuantity(1);
    setViewMode(product.model_3d_url ? '3d' : 'gallery');
    const firstInStock = activeVariants.find((v) => v.stock_quantity > 0) || activeVariants[0];
    if (firstInStock) {
      setSelectedColor(firstInStock.color_name);
      setSelectedSize(firstInStock.size);
    } else {
      setSelectedColor('');
      setSelectedSize('');
    }
  }, [product, activeVariants]);

  const selectedVariant: ProductVariant | null = useMemo(() => {
    if (!selectedColor || !selectedSize) return null;
    return (
      activeVariants.find((v) => v.color_name === selectedColor && v.size === selectedSize) || null
    );
  }, [activeVariants, selectedColor, selectedSize]);

  if (!product) return null;

  const effectivePrice = getEffectivePrice(product, selectedVariant);
  const hasDiscount =
    product.discounted_price != null && Number(product.discounted_price) < Number(product.regular_price);
  const maxStock = selectedVariant?.stock_quantity ?? 0;

  const handleAddToBag = () => {
    if (!selectedVariant) {
      notify('Please select an available color and size.', 'error');
      return;
    }
    const res = addItem(product, selectedVariant, quantity);
    if (!res.ok) {
      notify(res.error || 'Could not add garment to bag.', 'error');
      return;
    }
    notify(`${product.name} added to your bag.`, 'success');
    onClose();
    setDrawerOpen(true);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-ink/45 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={`Inspect ${product.name}`}
    >
      <button
        type="button"
        aria-label="Close product presentation"
        onClick={onClose}
        className="flex-1 cursor-default"
      />
      <div className="w-full max-w-xl bg-canvas border-l border-hairline h-full overflow-y-auto flex flex-col shadow-2xl">
        {/* Top Studio Bar */}
        <div className="sticky top-0 z-10 bg-canvas/95 backdrop-blur-sm border-b border-hairline px-6 py-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-widecaps text-accent">
              {product.collection?.name || product.category?.name || 'Atelier Piece'}
            </p>
            <h2 className="font-display text-2xl text-ink truncate">{product.name}</h2>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Link
              to={`/product/${product.slug}`}
              className="inline-flex items-center gap-1 border border-hairline px-3 py-1.5 text-[10px] uppercase tracking-editorial text-ink hover:border-ink transition-colors"
            >
              Full Page
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close presentation panel"
              className="p-2 border border-hairline text-ink hover:border-ink transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Media Presentation: True 3D Viewer (when .glb exists) OR Real Product Photography */}
        <div className="p-6 space-y-6">
          {product.model_3d_url && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setViewMode('3d')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] uppercase tracking-editorial border transition-colors ${
                  viewMode === '3d'
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-white text-ink border-hairline hover:border-ink'
                }`}
              >
                <Box className="w-3.5 h-3.5" />
                3D Garment View
              </button>
              <button
                type="button"
                onClick={() => setViewMode('gallery')}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] uppercase tracking-editorial border transition-colors ${
                  viewMode === 'gallery'
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-white text-ink border-hairline hover:border-ink'
                }`}
              >
                <ImageIcon className="w-3.5 h-3.5" />
                Photography ({sortedImages.length})
              </button>
            </div>
          )}

          {viewMode === '3d' && product.model_3d_url ? (
            <Suspense
              fallback={
                <div className="w-full aspect-[4/5] bg-linen border border-hairline flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                  Loading 3D Garment...
                </div>
              }
            >
              <Product3DViewer modelUrl={product.model_3d_url} productName={product.name} />
            </Suspense>
          ) : (
            <div className="space-y-3">
              <div className="aspect-[4/5] bg-linen border border-hairline overflow-hidden">
                {sortedImages[activeImageIdx]?.url ? (
                  <img
                    src={sortedImages[activeImageIdx].url}
                    alt={sortedImages[activeImageIdx].alt_text || product.name}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                    No product photography uploaded
                  </div>
                )}
              </div>
              {sortedImages.length > 1 && (
                <div className="grid grid-cols-5 gap-2">
                  {sortedImages.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`aspect-square overflow-hidden border transition-colors ${
                        activeImageIdx === idx ? 'border-ink' : 'border-hairline opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img src={img.url} alt="" className="w-full h-full object-cover" />
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Price & Stock Status */}
          <div className="flex items-baseline justify-between gap-4 border-b border-hairline pb-4">
            <div className="flex items-baseline gap-2.5">
              <span className="font-display text-3xl text-ink">
                {formatMoney(effectivePrice, currencySymbol)}
              </span>
              {hasDiscount && (
                <span className="text-sm text-muted line-through">
                  {formatMoney(product.regular_price, currencySymbol)}
                </span>
              )}
            </div>
            <span className="text-[11px] uppercase tracking-editorial text-muted">
              {selectedVariant
                ? maxStock > 0
                  ? `${maxStock} In Stock · Cash on Delivery`
                  : 'Out of Stock'
                : 'Select Variant'}
            </span>
          </div>

          {product.description && (
            <p className="text-sm text-muted leading-relaxed whitespace-pre-line">{product.description}</p>
          )}

          {/* Color Selector */}
          {uniqueColors.length > 0 && (
            <div>
              <p className="editorial-label">
                Color · <span className="text-ink">{selectedColor}</span>
              </p>
              <div className="flex flex-wrap gap-2">
                {uniqueColors.map((c) => {
                  const active = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => setSelectedColor(c.name)}
                      className={`inline-flex items-center gap-2 px-3 py-1.5 border text-xs transition-colors ${
                        active ? 'border-ink bg-linen text-ink' : 'border-hairline bg-white text-muted hover:border-ink'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-ink/20"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                      {active && <Check className="w-3 h-3" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Size Selector */}
          {uniqueSizes.length > 0 && (
            <div>
              <p className="editorial-label">Size</p>
              <div className="flex flex-wrap gap-2">
                {uniqueSizes.map((size) => {
                  const variantForSize = activeVariants.find(
                    (v) => v.color_name === selectedColor && v.size === size
                  );
                  const inStock = Boolean(variantForSize && variantForSize.stock_quantity > 0);
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      disabled={!inStock}
                      onClick={() => setSelectedSize(size)}
                      className={`min-w-[44px] px-3 py-2 text-xs uppercase tracking-editorial border transition-colors ${
                        active
                          ? 'bg-ink text-canvas border-ink'
                          : inStock
                          ? 'bg-white text-ink border-hairline hover:border-ink'
                          : 'bg-linen text-muted/45 border-hairline line-through cursor-not-allowed'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity + Add to Bag */}
          <div className="flex items-center gap-3 pt-2">
            <div className="inline-flex items-center border border-hairline bg-white">
              <button
                type="button"
                aria-label="Decrease quantity"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="p-3 text-ink hover:bg-linen"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <span className="w-10 text-center text-xs font-medium tabular-nums">{quantity}</span>
              <button
                type="button"
                aria-label="Increase quantity"
                onClick={() => setQuantity((q) => Math.min(Math.max(1, maxStock), q + 1))}
                className="p-3 text-ink hover:bg-linen"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={handleAddToBag}
              disabled={!selectedVariant || maxStock <= 0}
              className="btn-primary flex-1"
            >
              <ShoppingBag className="w-4 h-4" />
              {maxStock > 0 ? 'Add to Bag (COD)' : 'Unavailable'}
            </button>
          </div>

          {/* Related Pieces */}
          {relatedProducts.length > 0 && (
            <div className="pt-6 border-t border-hairline">
              <p className="text-[10px] uppercase tracking-widecaps text-muted mb-3">
                Related Pieces in Boutique
              </p>
              <div className="grid grid-cols-2 gap-3">
                {relatedProducts.slice(0, 4).map((rel) => {
                  const relImg = rel.images?.find((i) => i.is_primary)?.url || rel.images?.[0]?.url;
                  return (
                    <button
                      key={rel.id}
                      type="button"
                      onClick={() => onSelectRelated(rel)}
                      className="text-left border border-hairline bg-white hover:border-ink transition-colors overflow-hidden"
                    >
                      <div className="aspect-[4/5] bg-linen overflow-hidden">
                        {relImg ? (
                          <img src={relImg} alt={rel.name} loading="lazy" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[10px] uppercase tracking-editorial text-muted">
                            {rel.name}
                          </div>
                        )}
                      </div>
                      <div className="p-2.5">
                        <p className="font-display text-sm text-ink truncate">{rel.name}</p>
                        <p className="text-[11px] text-muted">
                          {formatMoney(getEffectivePrice(rel), currencySymbol)}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
