import { Link } from 'react-router-dom';
import type { Product } from '@/types/database';
import { formatMoney, getEffectivePrice, getTotalStock } from '@/lib/format';
import { useStore } from '@/context/StoreContext';

interface ProductCardProps {
  product: Product;
}

export function ProductCard({ product }: ProductCardProps) {
  const { currencySymbol } = useStore();
  const sortedImages = [...(product.images || [])].sort((a, b) => {
    if (a.is_primary !== b.is_primary) return a.is_primary ? -1 : 1;
    return a.sort_order - b.sort_order;
  });
  const primaryImg = sortedImages[0]?.url || null;
  const secondaryImg = sortedImages[1]?.url || null;

  const totalStock = getTotalStock(product);
  const isOutOfStock = totalStock <= 0;
  const effectivePrice = getEffectivePrice(product);
  const hasDiscount =
    product.discounted_price != null && Number(product.discounted_price) < Number(product.regular_price);

  const uniqueColors = Array.from(
    new Map(
      (product.variants || [])
        .filter((v) => v.is_active)
        .map((v) => [v.color_name.toLowerCase(), { name: v.color_name, hex: v.color_hex }])
    ).values()
  ).slice(0, 5);

  return (
    <article className="group flex flex-col">
      <Link
        to={`/product/${product.slug}`}
        className="relative aspect-[3/4] bg-linen border border-hairline overflow-hidden block"
      >
        {primaryImg ? (
          <>
            <img
              src={primaryImg}
              alt={sortedImages[0]?.alt_text || product.name}
              loading="lazy"
              className={`w-full h-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] ${
                secondaryImg ? 'group-hover:opacity-0 transition-opacity' : ''
              }`}
            />
            {secondaryImg && (
              <img
                src={secondaryImg}
                alt={sortedImages[1]?.alt_text || product.name}
                loading="lazy"
                className="absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-500 group-hover:opacity-100"
              />
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[11px] uppercase tracking-editorial text-muted">
            No image uploaded
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-col gap-1.5">
          {isOutOfStock && (
            <span className="bg-ink text-canvas px-2.5 py-1 text-[10px] uppercase tracking-editorial">
              Out of Stock
            </span>
          )}
          {!isOutOfStock && hasDiscount && (
            <span className="bg-accent text-canvas px-2.5 py-1 text-[10px] uppercase tracking-editorial">
              Sale
            </span>
          )}
          {!isOutOfStock && product.is_new_arrival && !hasDiscount && (
            <span className="bg-canvas/95 text-ink border border-hairline px-2.5 py-1 text-[10px] uppercase tracking-editorial">
              New
            </span>
          )}
        </div>
      </Link>

      <div className="pt-3.5 flex-1 flex flex-col">
        {product.category?.name && (
          <p className="text-[10px] uppercase tracking-editorial text-muted mb-1">
            {product.category.name}
          </p>
        )}
        <Link
          to={`/product/${product.slug}`}
          className="text-sm font-medium text-ink group-hover:underline underline-offset-4 leading-snug"
        >
          {product.name}
        </Link>

        <div className="mt-1.5 flex items-baseline gap-2 text-sm">
          <span className="font-medium text-ink">{formatMoney(effectivePrice, currencySymbol)}</span>
          {hasDiscount && (
            <span className="text-xs text-muted line-through">
              {formatMoney(product.regular_price, currencySymbol)}
            </span>
          )}
        </div>

        {uniqueColors.length > 0 && (
          <div className="flex items-center gap-1.5 mt-2.5" aria-label="Available colors">
            {uniqueColors.map((c) => (
              <span
                key={c.name}
                title={c.name}
                className="w-3 h-3 rounded-full border border-hairline"
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
