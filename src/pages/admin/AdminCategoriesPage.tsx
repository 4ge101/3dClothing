import React, { useCallback, useEffect, useState } from 'react';
import { Edit, Plus, Trash2, Upload } from 'lucide-react';
import {
  adminDeleteCategory,
  adminDeleteCollection,
  adminFetchCategories,
  adminFetchCollections,
  adminSaveCategory,
  adminSaveCollection,
} from '@/services/adminService';
import { uploadStoreMedia } from '@/services/storageService';
import type { Category, Collection } from '@/types/database';
import { slugify } from '@/lib/format';
import { useToast } from '@/context/ToastContext';
import { ModalDialog } from '@/components/ui/ModalDialog';

export function AdminCategoriesPage() {
  const { notify } = useToast();
  const [tab, setTab] = useState<'categories' | 'collections'>('categories');
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [loading, setLoading] = useState(true);

  // Editor modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [slug, setSlug] = useState('');
  const [description, setDescription] = useState('');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [storagePath, setStoragePath] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(true);
  const [isFeatured, setIsFeatured] = useState(false);
  const [sortOrder, setSortOrder] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [cats, cols] = await Promise.all([adminFetchCategories(), adminFetchCollections()]);
      setCategories(cats);
      setCollections(cols);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load taxonomy.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const openNew = () => {
    setEditId(null);
    setName('');
    setSlug('');
    setDescription('');
    setImageUrl(null);
    setStoragePath(null);
    setIsVisible(true);
    setIsFeatured(false);
    setSortOrder(tab === 'categories' ? categories.length : collections.length);
    setModalOpen(true);
  };

  const openEditCategory = (cat: Category) => {
    setEditId(cat.id);
    setName(cat.name);
    setSlug(cat.slug);
    setDescription(cat.description || '');
    setImageUrl(cat.image_url);
    setStoragePath(cat.storage_path);
    setIsVisible(cat.is_visible);
    setSortOrder(cat.sort_order);
    setModalOpen(true);
  };

  const openEditCollection = (col: Collection) => {
    setEditId(col.id);
    setName(col.name);
    setSlug(col.slug);
    setDescription(col.description || '');
    setImageUrl(col.image_url);
    setStoragePath(col.storage_path);
    setIsVisible(col.is_visible);
    setIsFeatured(col.is_featured);
    setSortOrder(col.sort_order);
    setModalOpen(true);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadStoreMedia(file, tab);
      setImageUrl(uploaded.url);
      setStoragePath(uploaded.storagePath);
      notify('Image uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const finalSlug = slug.trim() || slugify(name);
      if (tab === 'categories') {
        await adminSaveCategory({
          id: editId ?? undefined,
          name,
          slug: finalSlug,
          description,
          image_url: imageUrl,
          storage_path: storagePath,
          is_visible: isVisible,
          sort_order: Number(sortOrder) || 0,
        });
      } else {
        await adminSaveCollection({
          id: editId ?? undefined,
          name,
          slug: finalSlug,
          description,
          image_url: imageUrl,
          storage_path: storagePath,
          is_visible: isVisible,
          is_featured: isFeatured,
          sort_order: Number(sortOrder) || 0,
        });
      }
      notify(`${tab === 'categories' ? 'Category' : 'Collection'} saved.`, 'success');
      setModalOpen(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const list = tab === 'categories' ? categories : collections;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Catalog Taxonomy</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">
            Categories &amp; Collections
          </h1>
        </div>
        <button type="button" onClick={openNew} className="btn-primary">
          <Plus className="w-4 h-4" />
          New {tab === 'categories' ? 'Category' : 'Collection'}
        </button>
      </div>

      <div className="flex gap-2 border-b border-hairline pb-3">
        <button
          type="button"
          onClick={() => setTab('categories')}
          className={`px-4 py-2 text-xs uppercase tracking-editorial border ${
            tab === 'categories' ? 'bg-ink text-canvas border-ink' : 'bg-white text-muted border-hairline'
          }`}
        >
          Categories ({categories.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('collections')}
          className={`px-4 py-2 text-xs uppercase tracking-editorial border ${
            tab === 'collections' ? 'bg-ink text-canvas border-ink' : 'bg-white text-muted border-hairline'
          }`}
        >
          Collections ({collections.length})
        </button>
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading...
        </div>
      ) : list.length === 0 ? (
        <div className="border border-hairline bg-white p-12 text-center text-xs text-muted">
          No {tab} created yet. Click &ldquo;New {tab === 'categories' ? 'Category' : 'Collection'}
          &rdquo; to create your first one.
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {list.map((item) => (
            <div key={item.id} className="border border-hairline bg-white flex flex-col">
              <div className="aspect-[16/10] bg-linen border-b border-hairline overflow-hidden">
                {item.image_url ? (
                  <img src={item.image_url} alt={item.name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[11px] uppercase tracking-editorial text-muted">
                    No cover image
                  </div>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-2xl font-medium">{item.name}</h2>
                    <span
                      className={`text-[10px] uppercase tracking-editorial px-2 py-0.5 border ${
                        item.is_visible
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-neutral-100 text-muted border-hairline'
                      }`}
                    >
                      {item.is_visible ? 'Visible' : 'Hidden'}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-muted mt-0.5">/{item.slug}</p>
                  {item.description && (
                    <p className="text-xs text-muted mt-2 line-clamp-2">{item.description}</p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-hairline">
                  <span className="text-[11px] text-muted">
                    Order: {item.sort_order}
                    {'is_featured' in item && item.is_featured ? ' · Featured' : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        tab === 'categories'
                          ? openEditCategory(item as Category)
                          : openEditCollection(item as Collection)
                      }
                      className="p-1.5 text-muted hover:text-ink"
                      aria-label={`Edit ${item.name}`}
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          if (tab === 'categories') await adminDeleteCategory(item as Category);
                          else await adminDeleteCollection(item as Collection);
                          notify(`Deleted "${item.name}".`, 'success');
                          await load();
                        } catch (err) {
                          notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
                        }
                      }}
                      className="p-1.5 text-muted hover:text-red-700"
                      aria-label={`Delete ${item.name}`}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <ModalDialog
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={`${editId ? 'Edit' : 'New'} ${tab === 'categories' ? 'Category' : 'Collection'}`}
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="editorial-label">Name *</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (!editId) setSlug(slugify(e.target.value));
              }}
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">URL Slug *</label>
            <input
              type="text"
              required
              value={slug}
              onChange={(e) => setSlug(slugify(e.target.value))}
              className="editorial-input font-mono text-xs"
            />
          </div>
          <div>
            <label className="editorial-label">Description</label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="editorial-label">Sort Order</label>
              <input
                type="number"
                value={sortOrder}
                onChange={(e) => setSortOrder(Number(e.target.value))}
                className="editorial-input text-xs"
              />
            </div>
            <div className="flex flex-col justify-end gap-2 text-xs pb-1">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isVisible}
                  onChange={(e) => setIsVisible(e.target.checked)}
                  className="accent-ink w-4 h-4"
                />
                Visible on storefront
              </label>
              {tab === 'collections' && (
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isFeatured}
                    onChange={(e) => setIsFeatured(e.target.checked)}
                    className="accent-ink w-4 h-4"
                  />
                  Featured collection
                </label>
              )}
            </div>
          </div>

          <div>
            <label className="editorial-label">Cover Image</label>
            <div className="flex items-center gap-4">
              {imageUrl && (
                <img
                  src={imageUrl}
                  alt={name}
                  className="w-20 h-20 object-cover border border-hairline"
                />
              )}
              <label className="btn-secondary cursor-pointer text-xs py-2">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : imageUrl ? 'Replace Image' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={handleImageUpload}
                  disabled={uploading}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <button type="button" onClick={() => setModalOpen(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
