import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Edit, Eye, Plus, Search, Trash2 } from 'lucide-react';
import {
  adminDeleteProduct,
  adminFetchCategories,
  adminFetchProducts,
  adminUpdateProduct,
} from '@/services/adminService';
import type { Category, Product, ProductStatus } from '@/types/database';
import { formatMoney, getPrimaryImage, getTotalStock } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ModalDialog } from '@/components/ui/ModalDialog';
import { EmptyState } from '@/components/ui/EmptyState';

export function AdminProductsPage() {
  const { currencySymbol } = useStore();
  const { notify } = useToast();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [prods, cats] = await Promise.all([
        adminFetchProducts({ search, status: statusFilter, categoryId: categoryFilter }),
        adminFetchCategories(),
      ]);
      setProducts(prods);
      setCategories(cats);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load products.', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, categoryFilter, notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleQuickStatus = async (product: Product, nextStatus: ProductStatus) => {
    try {
      await adminUpdateProduct(product.id, { status: nextStatus });
      notify(`"${product.name}" marked as ${nextStatus}.`, 'success');
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Status update failed.', 'error');
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminDeleteProduct(deleteTarget);
      notify(`Deleted "${deleteTarget.name}".`, 'success');
      setDeleteTarget(null);
      void load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Catalog</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">Products</h1>
        </div>
        <Link to="/admin/products/new" className="btn-primary">
          <Plus className="w-4 h-4" />
          Add Product
        </Link>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 bg-white border border-hairline p-4">
        <div className="sm:col-span-5 relative">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by name, slug, or SKU..."
            className="editorial-input pl-9 text-xs py-2"
          />
        </div>
        <div className="sm:col-span-3">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter by status"
            className="editorial-input text-xs py-2"
          >
            <option value="all">All Statuses</option>
            <option value="published">Published</option>
            <option value="draft">Draft</option>
            <option value="archived">Archived</option>
          </select>
        </div>
        <div className="sm:col-span-4">
          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
            className="editorial-input text-xs py-2"
          >
            <option value="all">All Categories</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <EmptyState
          title="No products found"
          description="Create your first garment with sizes, colors, imagery, and variant stock quantities."
          actionLabel="Create First Product"
          actionTo="/admin/products/new"
        />
      ) : (
        <div className="border border-hairline bg-white overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                <th className="py-3 px-5">Product</th>
                <th className="py-3 px-4">Category</th>
                <th className="py-3 px-4">Price</th>
                <th className="py-3 px-4">Variants / Stock</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-hairline">
              {products.map((product) => {
                const img = getPrimaryImage(product);
                const stock = getTotalStock(product);
                const variantCount = (product.variants || []).length;
                return (
                  <tr key={product.id} className="hover:bg-linen/30">
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3.5">
                        <div className="w-12 h-14 bg-linen border border-hairline shrink-0 overflow-hidden">
                          {img && (
                            <img src={img} alt={product.name} className="w-full h-full object-cover" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link
                            to={`/admin/products/${product.id}`}
                            className="font-medium text-ink hover:underline block truncate max-w-[240px]"
                          >
                            {product.name}
                          </Link>
                          <p className="text-[11px] text-muted font-mono">
                            {product.sku || product.slug}
                          </p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {product.is_featured && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-linen border border-hairline">
                                Featured
                              </span>
                            )}
                            {product.is_best_seller && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-linen border border-hairline">
                                Best Seller
                              </span>
                            )}
                            {product.is_new_arrival && (
                              <span className="text-[10px] px-1.5 py-0.5 bg-linen border border-hairline">
                                New
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-muted">
                      {product.category?.name || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs tabular-nums">
                      {product.discounted_price != null ? (
                        <div>
                          <span className="font-semibold text-ink">
                            {formatMoney(product.discounted_price, currencySymbol)}
                          </span>
                          <span className="block text-muted line-through text-[11px]">
                            {formatMoney(product.regular_price, currencySymbol)}
                          </span>
                        </div>
                      ) : (
                        <span className="font-medium">
                          {formatMoney(product.regular_price, currencySymbol)}
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-xs">
                      <span className={stock === 0 ? 'text-red-700 font-medium' : 'text-ink'}>
                        {stock} in stock
                      </span>
                      <span className="block text-[11px] text-muted">{variantCount} variant(s)</span>
                    </td>
                    <td className="py-3.5 px-4">
                      <select
                        value={product.status}
                        onChange={(e) =>
                          handleQuickStatus(product, e.target.value as ProductStatus)
                        }
                        aria-label={`Change status for ${product.name}`}
                        className="border border-hairline bg-white px-2.5 py-1 text-xs"
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="archived">Archived</option>
                      </select>
                    </td>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center justify-end gap-1.5">
                        {product.status === 'published' && (
                          <Link
                            to={`/product/${product.slug}`}
                            target="_blank"
                            title="View on storefront"
                            className="p-1.5 text-muted hover:text-ink"
                          >
                            <Eye className="w-4 h-4" />
                          </Link>
                        )}
                        <Link
                          to={`/admin/products/${product.id}`}
                          title="Edit product"
                          className="p-1.5 text-muted hover:text-ink"
                        >
                          <Edit className="w-4 h-4" />
                        </Link>
                        {product.status !== 'archived' && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatus(product, 'archived')}
                            title="Archive product"
                            className="p-1.5 text-muted hover:text-ink"
                          >
                            <Archive className="w-4 h-4" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(product)}
                          title="Delete product"
                          className="p-1.5 text-muted hover:text-red-700"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete Product"
        maxWidthClass="max-w-md"
      >
        <p className="text-sm text-muted">
          Permanently delete <strong className="text-ink">{deleteTarget?.name}</strong> and its
          uploaded images? Existing order snapshots will remain intact.
        </p>
        <div className="flex justify-end gap-3 mt-6">
          <button type="button" onClick={() => setDeleteTarget(null)} className="btn-secondary">
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleDeleteConfirm}
            className="bg-red-700 text-white px-5 py-2.5 text-xs uppercase tracking-editorial hover:bg-red-800 disabled:opacity-50"
          >
            {deleting ? 'Deleting...' : 'Delete Permanently'}
          </button>
        </div>
      </ModalDialog>
    </div>
  );
}
