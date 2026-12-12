import { Suspense, lazy, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Box,
  Check,
  ChevronRight,
  Image as ImageIcon,
  Maximize2,
  Minus,
  Plus,
  Ruler,
  Truck,
} from 'lucide-react';
import { fetchProductBySlug, fetchRelatedProducts } from '@/services/storefrontService';
import type { Product, ProductVariant } from '@/types/database';
import { formatMoney, getEffectivePrice } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/context/ToastContext';
import { ProductCard } from '@/components/storefront/ProductCard';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState } from '@/components/ui/EmptyState';

const Product3DViewer = lazy(() => import('@/components/three/Product3DViewer'));

export function ProductDetailPage() {
  const { slug } = useParams<{ slug: string }>();
  const { settings, currencySymbol } = useStore();
  const { addItem, setDrawerOpen } = useCart();
  const { notify } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [related, setRelated] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selectedColor, setSelectedColor] = useState<string>('');
  const [selectedSize, setSelectedSize] = useState<string>('');
  const [quantity, setQuantity] = useState(1);
  const [activeImageIdx, setActiveImageIdx] = useState(0);
  const [viewMode, setViewMode] = useState<'gallery' | '3d'>('gallery');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false);

  useEffect(() => {
    if (!slug) return;
    let active = true;
    setLoading(true);
    setError(null);
    setActiveImageIdx(0);
    setViewMode('gallery');
    setQuantity(1);

    fetchProductBySlug(slug)
      .then((prod) => {
        if (!active) return;
        setProduct(prod);
        if (prod) {
          const activeVariants = (prod.variants || []).filter((v) => v.is_active);
          const firstInStock = activeVariants.find((v) => v.stock_quantity > 0) || activeVariants[0];
          if (firstInStock) {
            setSelectedColor(firstInStock.color_name);
            setSelectedSize(firstInStock.size);
          } else {
            setSelectedColor('');
            setSelectedSize('');
          }
          void fetchRelatedProducts(prod).then((rel) => {
            if (active) setRelated(rel);
          });
        }
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load product.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [slug]);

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

  const selectedVariant: ProductVariant | null = useMemo(() => {
    if (!selectedColor || !selectedSize) return null;
    return (
      activeVariants.find(
        (v) => v.color_name === selectedColor && v.size === selectedSize
      ) || null
    );
  }, [activeVariants, selectedColor, selectedSize]);

  useEffect(() => {
    if (selectedVariant && quantity > selectedVariant.stock_quantity && selectedVariant.stock_quantity > 0) {
      setQuantity(selectedVariant.stock_quantity);
    }
  }, [selectedVariant, quantity]);

  const handleAddToCart = () => {
    if (!product || !selectedVariant) {
      notify('Please select an available color and size.', 'error');
      return;
    }
    const res = addItem(product, selectedVariant, quantity);
    if (!res.ok) {
      notify(res.error || 'Could not add item to bag.', 'error');
      return;
    }
    notify(`${product.name} added to your bag.`, 'success');
    setDrawerOpen(true);
  };

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-1 lg:grid-cols-12 gap-12">
        <div className="lg:col-span-7 aspect-[4/5] bg-linen animate-pulse" />
        <div className="lg:col-span-5 space-y-4">
          <div className="h-8 w-2/3 bg-linen animate-pulse" />
          <div className="h-5 w-1/3 bg-linen animate-pulse" />
          <div className="h-28 w-full bg-linen animate-pulse" />
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20">
        <EmptyState
          title="Garment not found"
          description={error || 'This product may have been archived or removed.'}
          actionLabel="Back to Catalog"
          actionTo="/shop"
        />
      </div>
    );
  }

  const effectivePrice = getEffectivePrice(product, selectedVariant);
  const hasDiscount = effectivePrice < Number(product.regular_price);
  const has3DAsset = Boolean(product.model_3d_url?.trim());
  const currentImg = sortedImages[activeImageIdx] || sortedImages[0] || null;
  const variantStock = selectedVariant?.stock_quantity ?? 0;
  const canPurchase = Boolean(selectedVariant && selectedVariant.is_active && variantStock > 0);
  const sizeGuideRows = Array.isArray(settings?.size_guide) ? settings.size_guide : [];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12">
      {/* Breadcrumb */}
      <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-xs text-muted mb-8">
        <Link to="/" className="hover:text-ink">
          Home
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to="/shop" className="hover:text-ink">
          Shop
        </Link>
        {product.category && (
          <>
            <ChevronRight className="w-3.5 h-3.5" />
            <Link
              to={`/shop?category=${encodeURIComponent(product.category.slug)}`}
              className="hover:text-ink"
            >
              {product.category.name}
            </Link>
          </>
        )}
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-ink truncate">{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14">
        {/* Left: Product Photography Gallery (+ Interactive 3D Viewer ONLY when product has a real 3D asset) */}
        <div className="lg:col-span-7 space-y-4">
          {(has3DAsset || currentImg) && (
            <div className="flex items-center justify-between border-b border-hairline pb-3">
              {has3DAsset ? (
                <div className="inline-flex border border-hairline bg-white">
                  <button
                    type="button"
                    onClick={() => setViewMode('gallery')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] uppercase tracking-editorial ${
                      viewMode === 'gallery' ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    Photography
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('3d')}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-[11px] uppercase tracking-editorial ${
                      viewMode === '3d' ? 'bg-ink text-canvas' : 'text-muted hover:text-ink'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    3D Inspection
                  </button>
                </div>
              ) : (
                <span className="text-[11px] uppercase tracking-editorial text-muted">
                  Product Photography
                </span>
              )}
              {viewMode === 'gallery' && currentImg && (
                <button
                  type="button"
                  onClick={() => setLightboxOpen(true)}
                  className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-editorial text-muted hover:text-ink"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                  Zoom
                </button>
              )}
            </div>
          )}

          {has3DAsset && viewMode === '3d' && product.model_3d_url ? (
            <Suspense
              fallback={
                <div className="aspect-[4/5] bg-linen border border-hairline flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                  Loading 3D Garment Inspection...
                </div>
              }
            >
              <Product3DViewer modelUrl={product.model_3d_url} productName={product.name} />
            </Suspense>
          ) : (
            <>
              <div className="aspect-[4/5] bg-linen border border-hairline overflow-hidden">
                {currentImg ? (
                  <img
                    src={currentImg.url}
                    alt={currentImg.alt_text || product.name}
                    className="w-full h-full object-cover cursor-zoom-in"
                    onClick={() => setLightboxOpen(true)}
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                    No product photography uploaded
                  </div>
                )}
              </div>

              {sortedImages.length > 1 && (
                <div className="grid grid-cols-5 gap-3">
                  {sortedImages.map((img, idx) => (
                    <button
                      key={img.id}
                      type="button"
                      onClick={() => setActiveImageIdx(idx)}
                      className={`aspect-[3/4] border overflow-hidden ${
                        idx === activeImageIdx ? 'border-ink ring-1 ring-ink' : 'border-hairline opacity-75 hover:opacity-100'
                      }`}
                    >
                      <img
                        src={img.url}
                        alt={img.alt_text || `${product.name} view ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        {/* Right: Product Info & Variant Purchase Controls */}
        <div className="lg:col-span-5 space-y-6">
          <div>
            {product.collection?.name && (
              <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium mb-2">
                {product.collection.name}
              </p>
            )}
            <h1 className="font-display text-3xl sm:text-4xl font-medium leading-tight">
              {product.name}
            </h1>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-2xl font-medium">
                {formatMoney(effectivePrice, currencySymbol)}
              </span>
              {hasDiscount && (
                <>
                  <span className="text-base text-muted line-through">
                    {formatMoney(product.regular_price, currencySymbol)}
                  </span>
                  <span className="text-[11px] uppercase tracking-editorial text-accent font-medium">
                    Save{' '}
                    {Math.round(
                      ((Number(product.regular_price) - effectivePrice) / Number(product.regular_price)) *
                        100
                    )}
                    %
                  </span>
                </>
              )}
            </div>
            {(selectedVariant?.sku || product.sku) && (
              <p className="text-[11px] text-muted mt-1.5 uppercase tracking-editorial">
                SKU: {selectedVariant?.sku || product.sku}
              </p>
            )}
          </div>

          {product.description && (
            <p className="text-sm text-muted leading-relaxed whitespace-pre-line border-t border-hairline pt-5">
              {product.description}
            </p>
          )}

          {/* Color Selection */}
          {uniqueColors.length > 0 && (
            <div className="border-t border-hairline pt-5">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase tracking-editorial text-muted">
                  Color: <strong className="text-ink font-medium">{selectedColor || 'Select'}</strong>
                </span>
              </div>
              <div className="flex flex-wrap gap-2.5">
                {uniqueColors.map((c) => {
                  const hasAnyStockInColor = activeVariants.some(
                    (v) => v.color_name === c.name && v.stock_quantity > 0
                  );
                  const active = selectedColor === c.name;
                  return (
                    <button
                      key={c.name}
                      type="button"
                      onClick={() => {
                        setSelectedColor(c.name);
                        // If current size unavailable in this color, switch to first available size
                        const matching = activeVariants.find(
                          (v) => v.color_name === c.name && v.size === selectedSize && v.stock_quantity > 0
                        );
                        if (!matching) {
                          const alt = activeVariants.find(
                            (v) => v.color_name === c.name && v.stock_quantity > 0
                          );
                          if (alt) setSelectedSize(alt.size);
                        }
                      }}
                      className={`inline-flex items-center gap-2 px-3 py-2 text-xs border transition-colors ${
                        active
                          ? 'border-ink bg-white font-medium'
                          : 'border-hairline bg-white/60 hover:border-ink'
                      } ${!hasAnyStockInColor ? 'opacity-50' : ''}`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-hairline"
                        style={{ backgroundColor: c.hex }}
                      />
                      <span>{c.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Size Selection */}
          {uniqueSizes.length > 0 && (
            <div>
              <div className="flex items-center justify-between mb-3">
                <span className="text-[11px] uppercase tracking-editorial text-muted">
                  Size: <strong className="text-ink font-medium">{selectedSize || 'Select'}</strong>
                </span>
                {sizeGuideRows.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setSizeGuideOpen(true)}
                    className="inline-flex items-center gap-1 text-[11px] uppercase tracking-editorial text-ink underline underline-offset-4 hover:text-muted"
                  >
                    <Ruler className="w-3.5 h-3.5" />
                    Size Guide
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                {uniqueSizes.map((s) => {
                  const variant = activeVariants.find(
                    (v) => v.color_name === selectedColor && v.size === s
                  );
                  const inStock = Boolean(variant && variant.stock_quantity > 0);
                  const active = selectedSize === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      disabled={!variant}
                      onClick={() => setSelectedSize(s)}
                      className={`min-w-[48px] px-3.5 py-2.5 text-xs border transition-colors ${
                        active
                          ? 'bg-ink text-canvas border-ink'
                          : inStock
                          ? 'bg-white text-ink border-hairline hover:border-ink'
                          : 'bg-linen text-muted border-hairline line-through opacity-60'
                      }`}
                    >
                      {s}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Live Stock Status */}
          <div className="text-xs">
            {activeVariants.length === 0 ? (
              <p className="text-red-700 font-medium">No active variants configured for this product.</p>
            ) : !selectedVariant ? (
              <p className="text-amber-800">Selected size and color combination is unavailable.</p>
            ) : variantStock <= 0 ? (
              <p className="text-red-700 font-medium">Out of Stock for this variant</p>
            ) : variantStock <= (settings?.low_stock_threshold ?? 5) ? (
              <p className="text-amber-800 font-medium">
                Low stock — only {variantStock} left in this size &amp; color
              </p>
            ) : (
              <p className="text-emerald-800 inline-flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" />
                In stock ({variantStock} available)
              </p>
            )}
          </div>

          {/* Quantity & Add to Bag */}
          <div className="flex flex-col sm:flex-row gap-3 pt-2">
            <div className="inline-flex items-center justify-between border border-hairline bg-white sm:w-32">
              <button
                type="button"
                disabled={!canPurchase || quantity <= 1}
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label="Decrease quantity"
                className="px-3 py-3 text-muted hover:text-ink disabled:opacity-40"
              >
                <Minus className="w-4 h-4" />
              </button>
              <span className="text-sm font-medium tabular-nums">{quantity}</span>
              <button
                type="button"
                disabled={!canPurchase || quantity >= variantStock}
                onClick={() => setQuantity((q) => Math.min(variantStock, q + 1))}
                aria-label="Increase quantity"
                className="px-3 py-3 text-muted hover:text-ink disabled:opacity-40"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              disabled={!canPurchase}
              onClick={handleAddToCart}
              className="btn-primary flex-1 py-3.5"
            >
              {canPurchase ? 'Add to Shopping Bag' : 'Unavailable'}
            </button>
          </div>

          {/* Delivery & Craft Accordion Details */}
          <div className="border-t border-hairline divide-y divide-hairline pt-2 text-sm">
            {product.fabric_details && (
              <details className="py-4" open>
                <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold uppercase tracking-editorial">
                  <span>Composition &amp; Craft</span>
                  <span className="text-muted">+</span>
                </summary>
                <p className="mt-3 text-xs text-muted leading-relaxed whitespace-pre-line">
                  {product.fabric_details}
                </p>
              </details>
            )}

            {product.care_instructions && (
              <details className="py-4">
                <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold uppercase tracking-editorial">
                  <span>Care Instructions</span>
                  <span className="text-muted">+</span>
                </summary>
                <p className="mt-3 text-xs text-muted leading-relaxed whitespace-pre-line">
                  {product.care_instructions}
                </p>
              </details>
            )}

            <details className="py-4" open>
              <summary className="cursor-pointer list-none flex items-center justify-between text-xs font-semibold uppercase tracking-editorial">
                <span className="inline-flex items-center gap-2">
                  <Truck className="w-4 h-4" />
                  Cash on Delivery &amp; Shipping
                </span>
                <span className="text-muted">+</span>
              </summary>
              <div className="mt-3 text-xs text-muted leading-relaxed space-y-2">
                <p>
                  <strong>Payment:</strong> Pay in cash when your order arrives at your doorstep. No
                  online prepayment required.
                </p>
                {settings?.delivery_info ? (
                  <p className="whitespace-pre-line">{settings.delivery_info}</p>
                ) : (
                  <p>
                    Delivery charges are calculated automatically based on your delivery province and
                    district at checkout.
                    {settings?.free_delivery_threshold != null && (
                      <>
                        {' '}
                        Complimentary delivery on orders above{' '}
                        {formatMoney(settings.free_delivery_threshold, currencySymbol)}.
                      </>
                    )}
                  </p>
                )}
              </div>
            </details>
          </div>
        </div>
      </div>

      {/* Related Products */}
      {related.length > 0 && (
        <section className="mt-20 pt-14 border-t border-hairline">
          <h2 className="font-display text-3xl font-medium mb-8">Related Garments</h2>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
            {related.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}

      {/* Image Lightbox Modal */}
      <ModalDialog
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        title={product.name}
        maxWidthClass="max-w-4xl"
      >
        {currentImg && (
          <img
            src={currentImg.url}
            alt={currentImg.alt_text || product.name}
            className="w-full max-h-[72dvh] object-contain mx-auto"
          />
        )}
      </ModalDialog>

      {/* Size Guide Modal */}
      <ModalDialog
        open={sizeGuideOpen}
        onClose={() => setSizeGuideOpen(false)}
        title="Size Guide"
        maxWidthClass="max-w-2xl"
      >
        {sizeGuideRows.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-hairline text-left text-[11px] uppercase tracking-editorial text-muted">
                  <th className="py-2.5 pr-4">Size</th>
                  <th className="py-2.5 px-4">Chest</th>
                  <th className="py-2.5 px-4">Waist</th>
                  <th className="py-2.5 px-4">Hips</th>
                  <th className="py-2.5 pl-4">Length</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {sizeGuideRows.map((row, i) => (
                  <tr key={i}>
                    <td className="py-2.5 pr-4 font-medium">{row.size}</td>
                    <td className="py-2.5 px-4 text-muted">{row.chest || '—'}</td>
                    <td className="py-2.5 px-4 text-muted">{row.waist || '—'}</td>
                    <td className="py-2.5 px-4 text-muted">{row.hips || '—'}</td>
                    <td className="py-2.5 pl-4 text-muted">{row.length || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted">No size chart configured yet.</p>
        )}
      </ModalDialog>
    </div>
  );
}
