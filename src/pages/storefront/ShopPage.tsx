import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Filter, Search, SlidersHorizontal, X } from 'lucide-react';
import {
  fetchCatalogProducts,
  fetchVisibleCategoriesAndCollections,
} from '@/services/storefrontService';
import type { Category, Collection, Product } from '@/types/database';
import { ProductCard } from '@/components/storefront/ProductCard';
import { EmptyState } from '@/components/ui/EmptyState';

const PAGE_SIZE = 12;

export function ShopPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [total, setTotal] = useState(0);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [availableSizes, setAvailableSizes] = useState<string[]>([]);
  const [availableColors, setAvailableColors] = useState<Array<{ name: string; hex: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  const search = searchParams.get('q') || '';
  const categorySlug = searchParams.get('category') || '';
  const collectionSlug = searchParams.get('collection') || '';
  const size = searchParams.get('size') || '';
  const color = searchParams.get('color') || '';
  const minPrice = searchParams.get('minPrice') || '';
  const maxPrice = searchParams.get('maxPrice') || '';
  const sort = (searchParams.get('sort') as 'newest' | 'price_asc' | 'price_desc' | 'featured') || 'newest';
  const inStockOnly = searchParams.get('inStock') === '1';
  const page = Math.max(1, Number(searchParams.get('page') || 1));

  const [searchInput, setSearchInput] = useState(search);

  useEffect(() => {
    setSearchInput(search);
  }, [search]);

  useEffect(() => {
    fetchVisibleCategoriesAndCollections()
      .then((res) => {
        setCategories(res.categories);
        setCollections(res.collections);
      })
      .catch(() => {
        // Non-fatal
      });
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(null);

    fetchCatalogProducts({
      search,
      categorySlug: categorySlug || undefined,
      collectionSlug: collectionSlug || undefined,
      size: size || undefined,
      color: color || undefined,
      minPrice: minPrice !== '' ? Number(minPrice) : undefined,
      maxPrice: maxPrice !== '' ? Number(maxPrice) : undefined,
      sort,
      inStockOnly,
      page,
      pageSize: PAGE_SIZE,
    })
      .then((res) => {
        if (!active) return;
        setProducts(res.products);
        setTotal(res.total);
        setAvailableSizes(res.availableSizes);
        setAvailableColors(res.availableColors);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load products.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [search, categorySlug, collectionSlug, size, color, minPrice, maxPrice, sort, inStockOnly, page]);

  const updateParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value) next.delete(key);
    else next.set(key, value);
    if (key !== 'page') next.delete('page');
    setSearchParams(next);
  };

  const clearAllFilters = () => {
    setSearchParams({});
  };

  const hasFilters = Boolean(
    search || categorySlug || collectionSlug || size || color || minPrice || maxPrice || inStockOnly
  );
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const filterPanel = (
    <div className="space-y-7">
      {categories.length > 0 && (
        <div>
          <h3 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-3">
            Category
          </h3>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => updateParam('category', '')}
              className={`block w-full text-left text-xs py-1 ${
                !categorySlug ? 'text-ink font-semibold underline underline-offset-4' : 'text-muted hover:text-ink'
              }`}
            >
              All Categories
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => updateParam('category', cat.slug)}
                className={`block w-full text-left text-xs py-1 ${
                  categorySlug === cat.slug
                    ? 'text-ink font-semibold underline underline-offset-4'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {cat.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {collections.length > 0 && (
        <div className="border-t border-hairline pt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-3">
            Collection
          </h3>
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => updateParam('collection', '')}
              className={`block w-full text-left text-xs py-1 ${
                !collectionSlug ? 'text-ink font-semibold underline underline-offset-4' : 'text-muted hover:text-ink'
              }`}
            >
              All Collections
            </button>
            {collections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => updateParam('collection', col.slug)}
                className={`block w-full text-left text-xs py-1 ${
                  collectionSlug === col.slug
                    ? 'text-ink font-semibold underline underline-offset-4'
                    : 'text-muted hover:text-ink'
                }`}
              >
                {col.name}
              </button>
            ))}
          </div>
        </div>
      )}

      {availableSizes.length > 0 && (
        <div className="border-t border-hairline pt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-3">
            Size
          </h3>
          <div className="flex flex-wrap gap-2">
            {availableSizes.map((s) => {
              const active = size === s;
              return (
                <button
                  key={s}
                  type="button"
                  onClick={() => updateParam('size', active ? '' : s)}
                  className={`px-3 py-1.5 text-xs border transition-colors ${
                    active
                      ? 'bg-ink text-canvas border-ink'
                      : 'bg-white text-ink border-hairline hover:border-ink'
                  }`}
                >
                  {s}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {availableColors.length > 0 && (
        <div className="border-t border-hairline pt-6">
          <h3 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-3">
            Color
          </h3>
          <div className="flex flex-wrap gap-2.5">
            {availableColors.map((c) => {
              const active = color.toLowerCase() === c.name.toLowerCase();
              return (
                <button
                  key={c.name}
                  type="button"
                  title={c.name}
                  onClick={() => updateParam('color', active ? '' : c.name)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs border transition-colors ${
                    active ? 'border-ink bg-linen font-medium' : 'border-hairline bg-white hover:border-ink'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-full border border-hairline"
                    style={{ backgroundColor: c.hex }}
                  />
                  <span>{c.name}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="border-t border-hairline pt-6">
        <h3 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-3">
          Price Range
        </h3>
        <div className="grid grid-cols-2 gap-2">
          <input
            type="number"
            min={0}
            placeholder="Min"
            value={minPrice}
            onChange={(e) => updateParam('minPrice', e.target.value)}
            aria-label="Minimum price"
            className="editorial-input text-xs py-2"
          />
          <input
            type="number"
            min={0}
            placeholder="Max"
            value={maxPrice}
            onChange={(e) => updateParam('maxPrice', e.target.value)}
            aria-label="Maximum price"
            className="editorial-input text-xs py-2"
          />
        </div>
      </div>

      <div className="border-t border-hairline pt-6">
        <label className="flex items-center gap-2.5 text-xs text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => updateParam('inStock', e.target.checked ? '1' : '')}
            className="accent-ink w-4 h-4"
          />
          <span>In stock only</span>
        </label>
      </div>

      {hasFilters && (
        <button type="button" onClick={clearAllFilters} className="btn-secondary w-full text-xs">
          Clear All Filters
        </button>
      )}
    </div>
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
      <div className="border-b border-hairline pb-6 mb-8 flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Catalog</p>
          <h1 className="font-display text-4xl font-medium">
            {categorySlug
              ? categories.find((c) => c.slug === categorySlug)?.name || 'Shop'
              : collectionSlug
              ? collections.find((c) => c.slug === collectionSlug)?.name || 'Shop'
              : 'All Garments'}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              updateParam('q', searchInput.trim());
            }}
            className="relative flex-1 sm:w-64"
          >
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search garments or SKU..."
              aria-label="Search garments"
              className="editorial-input pr-9 py-2 text-xs"
            />
            <button
              type="submit"
              aria-label="Run search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted hover:text-ink"
            >
              <Search className="w-4 h-4" />
            </button>
          </form>

          <select
            value={sort}
            onChange={(e) => updateParam('sort', e.target.value)}
            aria-label="Sort products"
            className="editorial-input w-auto py-2 text-xs"
          >
            <option value="newest">Newest</option>
            <option value="featured">Featured</option>
            <option value="price_asc">Price: Low to High</option>
            <option value="price_desc">Price: High to Low</option>
          </select>

          <button
            type="button"
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="lg:hidden btn-secondary py-2 px-3 text-xs"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            Filters
          </button>
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="lg:hidden mb-8 border border-hairline bg-white p-5">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs font-semibold uppercase tracking-editorial">Filters</span>
            <button type="button" onClick={() => setMobileFiltersOpen(false)} aria-label="Close filters">
              <X className="w-4 h-4" />
            </button>
          </div>
          {filterPanel}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        <aside className="hidden lg:block lg:col-span-3">{filterPanel}</aside>

        <div className="lg:col-span-9">
          <div className="flex items-center justify-between mb-6 text-xs text-muted">
            <span>
              {loading ? 'Loading catalog...' : `${total} garment${total === 1 ? '' : 's'}`}
            </span>
          </div>

          {error && (
            <div className="border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900 mb-6">
              {error}
            </div>
          )}

          {loading ? (
            <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-10">
              {Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="space-y-3">
                  <div className="aspect-[3/4] bg-linen border border-hairline animate-pulse" />
                  <div className="h-4 w-3/4 bg-linen animate-pulse" />
                  <div className="h-3 w-1/3 bg-linen animate-pulse" />
                </div>
              ))}
            </div>
          ) : products.length === 0 ? (
            <EmptyState
              icon={<Filter className="w-7 h-7" />}
              title={hasFilters ? 'No matching garments found.' : 'No products have been added yet.'}
              description={
                hasFilters
                  ? 'Try adjusting or clearing your search and filter criteria.'
                  : 'Products published in the Admin Dashboard will appear here automatically.'
              }
              actionLabel={hasFilters ? 'Clear Filters' : undefined}
              onAction={hasFilters ? clearAllFilters : undefined}
            />
          ) : (
            <>
              <div className="grid grid-cols-2 md:grid-cols-3 gap-x-5 gap-y-10">
                {products.map((p) => (
                  <ProductCard key={p.id} product={p} />
                ))}
              </div>

              {totalPages > 1 && (
                <nav
                  aria-label="Pagination"
                  className="mt-12 pt-6 border-t border-hairline flex items-center justify-center gap-2"
                >
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => updateParam('page', String(page - 1))}
                    className="btn-secondary py-2 px-4 text-xs"
                  >
                    Previous
                  </button>
                  <span className="px-4 text-xs text-muted">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => updateParam('page', String(page + 1))}
                    className="btn-secondary py-2 px-4 text-xs"
                  >
                    Next
                  </button>
                </nav>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
