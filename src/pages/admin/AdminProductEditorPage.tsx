import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Box, Plus, Star, Trash2, Upload } from 'lucide-react';
import {
  adminAddProductImage,
  adminCreateProduct,
  adminDeleteProductImage,
  adminDeleteProductVariant,
  adminFetchCategories,
  adminFetchCollections,
  adminFetchProductById,
  adminSetPrimaryProductImage,
  adminUpdateProduct,
  adminUpsertProductVariant,
} from '@/services/adminService';
import { uploadStoreMedia } from '@/services/storageService';
import type {
  Category,
  Collection,
  ProductImage,
  ProductStatus,
  ProductVariant,
} from '@/types/database';
import { slugify } from '@/lib/format';
import { productFormSchema } from '@/lib/validation';
import { useToast } from '@/context/ToastContext';

interface VariantDraft {
  id?: string;
  size: string;
  color_name: string;
  color_hex: string;
  sku: string;
  price_override: string;
  stock_quantity: string;
  is_active: boolean;
}

export function AdminProductEditorPage() {
  const { id } = useParams<{ id: string }>();
  const isEditing = Boolean(id && id !== 'new');
  const navigate = useNavigate();
  const { notify } = useToast();

  const [loading, setLoading] = useState(isEditing);
  const [saving, setSaving] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [uploading3D, setUploading3D] = useState(false);

  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);

  const [productId, setProductId] = useState<string | null>(isEditing ? id! : null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(isEditing);
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [collectionId, setCollectionId] = useState<string>('');
  const [regularPrice, setRegularPrice] = useState('');
  const [discountedPrice, setDiscountedPrice] = useState('');
  const [sku, setSku] = useState('');
  const [fabricDetails, setFabricDetails] = useState('');
  const [careInstructions, setCareInstructions] = useState('');
  const [isFeatured, setIsFeatured] = useState(false);
  const [isBestSeller, setIsBestSeller] = useState(false);
  const [isNewArrival, setIsNewArrival] = useState(true);
  const [status, setStatus] = useState<ProductStatus>('draft');
  const [model3dUrl, setModel3dUrl] = useState<string | null>(null);
  const [model3dPath, setModel3dPath] = useState<string | null>(null);
  const [seoTitle, setSeoTitle] = useState('');
  const [seoDescription, setSeoDescription] = useState('');

  const [images, setImages] = useState<ProductImage[]>([]);
  const [variants, setVariants] = useState<ProductVariant[]>([]);

  // Quick new variant row & batch matrix builder
  const [newVariant, setNewVariant] = useState<VariantDraft>({
    size: 'M',
    color_name: 'Black',
    color_hex: '#141413',
    sku: '',
    price_override: '',
    stock_quantity: '10',
    is_active: true,
  });
  const [batchSizes, setBatchSizes] = useState('S, M, L, XL');
  const [batchColors, setBatchColors] = useState('Black:#141413, Ivory:#EAE5DC');
  const [batchStock, setBatchStock] = useState('10');

  useEffect(() => {
    Promise.all([adminFetchCategories(), adminFetchCollections()])
      .then(([cats, cols]) => {
        setCategories(cats);
        setCollections(cols);
      })
      .catch(() => {});
  }, []);

  const refreshProduct = async (pid: string) => {
    const prod = await adminFetchProductById(pid);
    if (!prod) return;
    setProductId(prod.id);
    setName(prod.name);
    setSlug(prod.slug);
    setSlugTouched(true);
    setDescription(prod.description || '');
    setCategoryId(prod.category_id || '');
    setCollectionId(prod.collection_id || '');
    setRegularPrice(String(prod.regular_price));
    setDiscountedPrice(prod.discounted_price != null ? String(prod.discounted_price) : '');
    setSku(prod.sku || '');
    setFabricDetails(prod.fabric_details || '');
    setCareInstructions(prod.care_instructions || '');
    setIsFeatured(prod.is_featured);
    setIsBestSeller(prod.is_best_seller);
    setIsNewArrival(prod.is_new_arrival);
    setStatus(prod.status);
    setModel3dUrl(prod.model_3d_url);
    setModel3dPath(prod.model_3d_storage_path);
    setSeoTitle(prod.seo_title || '');
    setSeoDescription(prod.seo_description || '');
    setImages(
      [...(prod.images || [])].sort((a, b) =>
        a.is_primary !== b.is_primary ? (a.is_primary ? -1 : 1) : a.sort_order - b.sort_order
      )
    );
    setVariants(prod.variants || []);
  };

  useEffect(() => {
    if (!isEditing || !id) return;
    setLoading(true);
    refreshProduct(id)
      .catch((err) => notify(err instanceof Error ? err.message : 'Unable to load product.', 'error'))
      .finally(() => setLoading(false));
  }, [id, isEditing, notify]);

  const handleSaveCore = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = productFormSchema.safeParse({
      name,
      slug,
      description,
      category_id: categoryId || null,
      collection_id: collectionId || null,
      regular_price: regularPrice,
      discounted_price: discountedPrice,
      sku,
      fabric_details: fabricDetails,
      care_instructions: careInstructions,
      is_featured: isFeatured,
      is_best_seller: isBestSeller,
      is_new_arrival: isNewArrival,
      status,
      seo_title: seoTitle,
      seo_description: seoDescription,
    });

    if (!parsed.success) {
      notify(parsed.error.issues[0]?.message || 'Check product fields.', 'error');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        ...parsed.data,
        model_3d_url: model3dUrl,
        model_3d_storage_path: model3dPath,
      };
      if (productId) {
        await adminUpdateProduct(productId, payload);
        notify('Product saved successfully.', 'success');
      } else {
        const created = await adminCreateProduct(payload);
        setProductId(created.id);
        notify('Product created. You can now upload images and configure variants below.', 'success');
        navigate(`/admin/products/${created.id}`, { replace: true });
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save product.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0 || !productId) return;
    setUploadingMedia(true);
    try {
      let currentCount = images.length;
      for (const file of Array.from(files)) {
        const uploaded = await uploadStoreMedia(file, 'products', false);
        await adminAddProductImage({
          product_id: productId,
          url: uploaded.url,
          storage_path: uploaded.storagePath,
          alt_text: name,
          is_primary: currentCount === 0,
          sort_order: currentCount,
        });
        currentCount += 1;
      }
      await refreshProduct(productId);
      notify('Product image(s) uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploadingMedia(false);
      e.target.value = '';
    }
  };

  const handle3DModelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !productId) return;
    setUploading3D(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'models', true);
      await adminUpdateProduct(productId, {
        model_3d_url: uploaded.url,
        model_3d_storage_path: uploaded.storagePath,
      });
      setModel3dUrl(uploaded.url);
      setModel3dPath(uploaded.storagePath);
      notify('Custom 3D GLB model uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '3D model upload failed.', 'error');
    } finally {
      setUploading3D(false);
      e.target.value = '';
    }
  };

  const handleAddSingleVariant = async () => {
    if (!productId) return;
    if (!newVariant.size.trim() || !newVariant.color_name.trim()) {
      notify('Enter both size and color name.', 'error');
      return;
    }
    try {
      await adminUpsertProductVariant({
        product_id: productId,
        size: newVariant.size,
        color_name: newVariant.color_name,
        color_hex: newVariant.color_hex,
        sku: newVariant.sku || null,
        price_override: newVariant.price_override ? Number(newVariant.price_override) : null,
        stock_quantity: Number(newVariant.stock_quantity) || 0,
        is_active: true,
      });
      await refreshProduct(productId);
      setNewVariant((prev) => ({ ...prev, sku: '' }));
      notify('Variant added.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to add variant.', 'error');
    }
  };

  const handleGenerateMatrix = async () => {
    if (!productId) return;
    const sizes = batchSizes
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const colors = batchColors
      .split(',')
      .map((c) => {
        const [cname, chex] = c.split(':').map((x) => x.trim());
        return cname ? { name: cname, hex: chex || '#141413' } : null;
      })
      .filter(Boolean) as Array<{ name: string; hex: string }>;

    if (sizes.length === 0 || colors.length === 0) {
      notify('Provide at least one size and one color.', 'error');
      return;
    }

    const qty = Math.max(0, Math.floor(Number(batchStock) || 0));
    let createdCount = 0;
    for (const c of colors) {
      for (const s of sizes) {
        const exists = variants.some(
          (v) => v.size.toLowerCase() === s.toLowerCase() && v.color_name.toLowerCase() === c.name.toLowerCase()
        );
        if (exists) continue;
        try {
          await adminUpsertProductVariant({
            product_id: productId,
            size: s,
            color_name: c.name,
            color_hex: c.hex,
            sku: sku ? `${sku}-${c.name.slice(0, 3).toUpperCase()}-${s.toUpperCase()}` : null,
            stock_quantity: qty,
            is_active: true,
          });
          createdCount += 1;
        } catch {
          // Continue on duplicate SKU collision
        }
      }
    }
    await refreshProduct(productId);
    notify(`Generated ${createdCount} new variant(s).`, 'success');
  };

  const handleUpdateVariantInline = async (v: ProductVariant, patch: Partial<ProductVariant>) => {
    if (!productId) return;
    try {
      await adminUpsertProductVariant({
        id: v.id,
        product_id: productId,
        size: patch.size ?? v.size,
        color_name: patch.color_name ?? v.color_name,
        color_hex: patch.color_hex ?? v.color_hex,
        sku: patch.sku !== undefined ? patch.sku : v.sku,
        price_override: patch.price_override !== undefined ? patch.price_override : v.price_override,
        stock_quantity: patch.stock_quantity !== undefined ? patch.stock_quantity : v.stock_quantity,
        is_active: patch.is_active !== undefined ? patch.is_active : v.is_active,
      });
      await refreshProduct(productId);
      notify('Variant updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Variant update failed.', 'error');
    }
  };

  if (loading) {
    return <div className="p-10 text-center text-xs text-muted">Loading product editor...</div>;
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <Link
            to="/admin/products"
            className="inline-flex items-center gap-1.5 text-xs text-muted hover:text-ink mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Products
          </Link>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">
            {productId ? `Edit Product` : 'New Product'}
          </h1>
        </div>
      </div>

      {/* Section 1: Core Details Form */}
      <form onSubmit={handleSaveCore} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-8 space-y-6">
          <div className="border border-hairline bg-white p-6 space-y-4">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              General Information
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2">
                <label htmlFor="prod-name" className="editorial-label">
                  Product Name *
                </label>
                <input
                  id="prod-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (!slugTouched) setSlug(slugify(e.target.value));
                  }}
                  className="editorial-input"
                  placeholder="e.g. Tailored Double-Breasted Wool Coat"
                />
              </div>

              <div>
                <label htmlFor="prod-slug" className="editorial-label">
                  Unique URL Slug *
                </label>
                <input
                  id="prod-slug"
                  type="text"
                  required
                  value={slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setSlug(slugify(e.target.value));
                  }}
                  className="editorial-input font-mono text-xs"
                  placeholder="tailored-wool-coat"
                />
              </div>

              <div>
                <label htmlFor="prod-sku" className="editorial-label">
                  Base SKU (Optional)
                </label>
                <input
                  id="prod-sku"
                  type="text"
                  value={sku}
                  onChange={(e) => setSku(e.target.value)}
                  className="editorial-input font-mono text-xs"
                  placeholder="COAT-001"
                />
              </div>

              <div>
                <label htmlFor="prod-category" className="editorial-label">
                  Category
                </label>
                <select
                  id="prod-category"
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="editorial-input"
                >
                  <option value="">Uncategorized</option>
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="prod-collection" className="editorial-label">
                  Collection
                </label>
                <select
                  id="prod-collection"
                  value={collectionId}
                  onChange={(e) => setCollectionId(e.target.value)}
                  className="editorial-input"
                >
                  <option value="">None</option>
                  {collections.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="prod-desc" className="editorial-label">
                  Description
                </label>
                <textarea
                  id="prod-desc"
                  rows={4}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="editorial-input"
                  placeholder="Editorial garment description, fit notes, and styling details..."
                />
              </div>

              <div>
                <label htmlFor="prod-fabric" className="editorial-label">
                  Fabric &amp; Composition
                </label>
                <textarea
                  id="prod-fabric"
                  rows={2}
                  value={fabricDetails}
                  onChange={(e) => setFabricDetails(e.target.value)}
                  className="editorial-input text-xs"
                />
              </div>

              <div>
                <label htmlFor="prod-care" className="editorial-label">
                  Care Instructions
                </label>
                <textarea
                  id="prod-care"
                  rows={2}
                  value={careInstructions}
                  onChange={(e) => setCareInstructions(e.target.value)}
                  className="editorial-input text-xs"
                />
              </div>
            </div>
          </div>

          {/* SEO Metadata */}
          <div className="border border-hairline bg-white p-6 space-y-4">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              SEO Metadata
            </h2>
            <div>
              <label htmlFor="seo-title" className="editorial-label">
                SEO Title
              </label>
              <input
                id="seo-title"
                type="text"
                value={seoTitle}
                onChange={(e) => setSeoTitle(e.target.value)}
                className="editorial-input text-xs"
              />
            </div>
            <div>
              <label htmlFor="seo-desc" className="editorial-label">
                SEO Description
              </label>
              <textarea
                id="seo-desc"
                rows={2}
                value={seoDescription}
                onChange={(e) => setSeoDescription(e.target.value)}
                className="editorial-input text-xs"
              />
            </div>
          </div>
        </div>

        {/* Right Column: Pricing, Status & Flags */}
        <div className="lg:col-span-4 space-y-6">
          <div className="border border-hairline bg-white p-6 space-y-4">
            <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
              Pricing &amp; Publication
            </h2>

            <div>
              <label htmlFor="prod-regular-price" className="editorial-label">
                Regular Price *
              </label>
              <input
                id="prod-regular-price"
                type="number"
                step="0.01"
                min="0"
                required
                value={regularPrice}
                onChange={(e) => setRegularPrice(e.target.value)}
                className="editorial-input"
              />
            </div>

            <div>
              <label htmlFor="prod-discount-price" className="editorial-label">
                Discounted Sale Price (Optional)
              </label>
              <input
                id="prod-discount-price"
                type="number"
                step="0.01"
                min="0"
                value={discountedPrice}
                onChange={(e) => setDiscountedPrice(e.target.value)}
                className="editorial-input"
                placeholder="Leave blank if not on sale"
              />
            </div>

            <div>
              <label htmlFor="prod-status" className="editorial-label">
                Publication Status
              </label>
              <select
                id="prod-status"
                value={status}
                onChange={(e) => setStatus(e.target.value as ProductStatus)}
                className="editorial-input"
              >
                <option value="draft">Draft (Hidden from Storefront)</option>
                <option value="published">Published (Live on Storefront)</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="pt-2 space-y-2.5 text-xs">
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="accent-ink w-4 h-4"
                />
                <span>Featured Product</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isBestSeller}
                  onChange={(e) => setIsBestSeller(e.target.checked)}
                  className="accent-ink w-4 h-4"
                />
                <span>Best Seller</span>
              </label>
              <label className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isNewArrival}
                  onChange={(e) => setIsNewArrival(e.target.checked)}
                  className="accent-ink w-4 h-4"
                />
                <span>New Arrival</span>
              </label>
            </div>

            <button type="submit" disabled={saving} className="btn-primary w-full mt-4">
              {saving ? 'Saving...' : productId ? 'Save Product Changes' : 'Create Product'}
            </button>
          </div>
        </div>
      </form>

      {/* Section 2: Media & 3D Model (Available once product record exists) */}
      {productId && (
        <section className="border border-hairline bg-white p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-hairline pb-4">
            <div>
              <h2 className="font-display text-2xl font-medium">Product Gallery &amp; 3D Asset</h2>
              <p className="text-xs text-muted">
                Upload high-resolution product images (JPEG, PNG, WebP, AVIF up to 10 MB) and an
                optional custom <code>.glb</code> 3D garment model.
              </p>
            </div>
            <div className="flex flex-wrap gap-2.5">
              <label className="btn-primary cursor-pointer text-xs">
                <Upload className="w-3.5 h-3.5" />
                {uploadingMedia ? 'Uploading...' : 'Upload Images'}
                <input
                  type="file"
                  multiple
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleImageUpload}
                  disabled={uploadingMedia}
                  className="hidden"
                />
              </label>
              <label className="btn-secondary cursor-pointer text-xs">
                <Box className="w-3.5 h-3.5" />
                {uploading3D ? 'Uploading 3D...' : model3dUrl ? 'Replace .GLB Model' : 'Upload .GLB 3D'}
                <input
                  type="file"
                  accept=".glb,model/gltf-binary"
                  onChange={handle3DModelUpload}
                  disabled={uploading3D}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          {model3dUrl && (
            <div className="bg-linen/70 border border-hairline px-4 py-3 text-xs flex items-center justify-between">
              <span>Custom 3D model attached: {model3dPath || model3dUrl}</span>
              <button
                type="button"
                onClick={async () => {
                  await adminUpdateProduct(productId, {
                    model_3d_url: null,
                    model_3d_storage_path: null,
                  });
                  setModel3dUrl(null);
                  setModel3dPath(null);
                  notify('Removed custom 3D model.', 'info');
                }}
                className="text-red-700 hover:underline"
              >
                Remove 3D Model
              </button>
            </div>
          )}

          {images.length === 0 ? (
            <p className="text-xs text-muted py-6 text-center border border-dashed border-hairline">
              No product images uploaded yet.
            </p>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-4">
              {images.map((img) => (
                <div key={img.id} className="border border-hairline bg-linen/40 flex flex-col">
                  <div className="aspect-[3/4] overflow-hidden relative">
                    <img src={img.url} alt={img.alt_text || name} className="w-full h-full object-cover" />
                    {img.is_primary && (
                      <span className="absolute top-2 left-2 bg-ink text-canvas text-[10px] uppercase tracking-editorial px-2 py-0.5">
                        Primary
                      </span>
                    )}
                  </div>
                  <div className="p-2 flex items-center justify-between bg-white border-t border-hairline">
                    <button
                      type="button"
                      disabled={img.is_primary}
                      onClick={async () => {
                        await adminSetPrimaryProductImage(productId, img.id);
                        await refreshProduct(productId);
                        notify('Primary image updated.', 'success');
                      }}
                      title="Set as primary image"
                      className="text-xs text-muted hover:text-ink disabled:opacity-40 inline-flex items-center gap-1"
                    >
                      <Star className="w-3.5 h-3.5" />
                      Primary
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        await adminDeleteProductImage(img);
                        await refreshProduct(productId);
                        notify('Image deleted.', 'success');
                      }}
                      aria-label="Delete image"
                      className="text-muted hover:text-red-700 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Section 3: Independent Size × Color Variants & Stock */}
      {productId && (
        <section className="border border-hairline bg-white p-6 space-y-6">
          <div className="border-b border-hairline pb-4">
            <h2 className="font-display text-2xl font-medium">
              Sizes, Colors &amp; Variant Inventory
            </h2>
            <p className="text-xs text-muted mt-1">
              Each size and color combination maintains independent stock quantity, SKU, and optional
              price override.
            </p>
          </div>

          {/* Quick Batch Matrix Generator */}
          <div className="bg-linen/60 border border-hairline p-4 space-y-3">
            <p className="text-[11px] font-semibold uppercase tracking-editorial">
              Quick Variant Matrix Generator
            </p>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-4">
                <label className="editorial-label">Sizes (comma separated)</label>
                <input
                  type="text"
                  value={batchSizes}
                  onChange={(e) => setBatchSizes(e.target.value)}
                  className="editorial-input text-xs py-2"
                />
              </div>
              <div className="md:col-span-4">
                <label className="editorial-label">Colors (Name:#Hex, comma separated)</label>
                <input
                  type="text"
                  value={batchColors}
                  onChange={(e) => setBatchColors(e.target.value)}
                  className="editorial-input text-xs py-2"
                />
              </div>
              <div className="md:col-span-2">
                <label className="editorial-label">Initial Stock</label>
                <input
                  type="number"
                  min={0}
                  value={batchStock}
                  onChange={(e) => setBatchStock(e.target.value)}
                  className="editorial-input text-xs py-2"
                />
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleGenerateMatrix}
                  className="btn-secondary w-full py-2 text-xs"
                >
                  Generate
                </button>
              </div>
            </div>
          </div>

          {/* Single Variant Add Row */}
          <div className="grid grid-cols-2 md:grid-cols-12 gap-3 items-end border border-hairline p-4">
            <div className="md:col-span-2">
              <label className="editorial-label">Size</label>
              <input
                type="text"
                value={newVariant.size}
                onChange={(e) => setNewVariant({ ...newVariant, size: e.target.value })}
                className="editorial-input text-xs py-2"
                placeholder="S / M / L"
              />
            </div>
            <div className="md:col-span-2">
              <label className="editorial-label">Color Name</label>
              <input
                type="text"
                value={newVariant.color_name}
                onChange={(e) => setNewVariant({ ...newVariant, color_name: e.target.value })}
                className="editorial-input text-xs py-2"
                placeholder="Obsidian"
              />
            </div>
            <div className="md:col-span-1">
              <label className="editorial-label">Hex</label>
              <input
                type="color"
                value={newVariant.color_hex}
                onChange={(e) => setNewVariant({ ...newVariant, color_hex: e.target.value })}
                className="w-full h-[36px] border border-hairline bg-white p-0.5 cursor-pointer"
              />
            </div>
            <div className="md:col-span-2">
              <label className="editorial-label">SKU</label>
              <input
                type="text"
                value={newVariant.sku}
                onChange={(e) => setNewVariant({ ...newVariant, sku: e.target.value })}
                className="editorial-input text-xs py-2 font-mono"
                placeholder="Optional"
              />
            </div>
            <div className="md:col-span-2">
              <label className="editorial-label">Price Override</label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={newVariant.price_override}
                onChange={(e) => setNewVariant({ ...newVariant, price_override: e.target.value })}
                className="editorial-input text-xs py-2"
                placeholder="Optional"
              />
            </div>
            <div className="md:col-span-1">
              <label className="editorial-label">Stock</label>
              <input
                type="number"
                min={0}
                value={newVariant.stock_quantity}
                onChange={(e) => setNewVariant({ ...newVariant, stock_quantity: e.target.value })}
                className="editorial-input text-xs py-2"
              />
            </div>
            <div className="md:col-span-2">
              <button
                type="button"
                onClick={handleAddSingleVariant}
                className="btn-primary w-full py-2 text-xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Variant
              </button>
            </div>
          </div>

          {/* Existing Variants Table */}
          {variants.length === 0 ? (
            <p className="text-xs text-muted text-center py-6">
              Add at least one size and color variant so customers can purchase this product.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                    <th className="py-2.5 px-3">Color</th>
                    <th className="py-2.5 px-3">Size</th>
                    <th className="py-2.5 px-3">SKU</th>
                    <th className="py-2.5 px-3">Stock Qty</th>
                    <th className="py-2.5 px-3">Active</th>
                    <th className="py-2.5 px-3 text-right">Remove</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-hairline">
                  {variants.map((v) => (
                    <tr key={v.id}>
                      <td className="py-2.5 px-3">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-3.5 h-3.5 rounded-full border border-hairline"
                            style={{ backgroundColor: v.color_hex }}
                          />
                          {v.color_name}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium">{v.size}</td>
                      <td className="py-2.5 px-3 font-mono text-muted">{v.sku || '—'}</td>
                      <td className="py-2.5 px-3">
                        <input
                          type="number"
                          min={0}
                          defaultValue={v.stock_quantity}
                          onBlur={(e) => {
                            const val = Math.max(0, Math.floor(Number(e.target.value) || 0));
                            if (val !== v.stock_quantity) {
                              void handleUpdateVariantInline(v, { stock_quantity: val });
                            }
                          }}
                          className="w-20 border border-hairline px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="checkbox"
                          checked={v.is_active}
                          onChange={(e) =>
                            void handleUpdateVariantInline(v, { is_active: e.target.checked })
                          }
                          className="accent-ink w-4 h-4"
                        />
                      </td>
                      <td className="py-2.5 px-3 text-right">
                        <button
                          type="button"
                          onClick={async () => {
                            await adminDeleteProductVariant(v.id);
                            await refreshProduct(productId);
                            notify('Variant removed.', 'info');
                          }}
                          aria-label={`Remove ${v.color_name} ${v.size}`}
                          className="text-muted hover:text-red-700 p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
