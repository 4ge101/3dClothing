import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Compass,
  ExternalLink,
  Image as ImageIcon,
  Loader2,
  Plus,
  Save,
  Sparkles,
  Sun,
  Trash2,
  Upload,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import type {
  AmbientLightingPreset,
  Collection,
  LookbookSlide,
  Product,
  WorldSceneConfig,
} from '@/types/database';
import { adminFetchCollections, adminFetchProducts } from '@/services/adminService';
import { adminUpdateWorldSceneConfig, fetchWorldSceneConfig } from '@/services/hero3dService';
import { uploadStoreMedia } from '@/services/storageService';
import { LIGHTING_ATMOSPHERES } from '@/components/three/world/worldConfig';

const DEFAULT_CONFIG: Omit<WorldSceneConfig, 'id' | 'updated_at'> = {
  entrance_enabled: true,
  showroom_enabled: true,
  collections_wing_enabled: true,
  editorial_salon_enabled: true,
  lookbook_gallery_enabled: true,
  ambient_lighting_preset: 'parisian_daylight',
  camera_scroll_speed: 1.0,
  entrance_headline: '',
  entrance_subtitle: '',
  entrance_cta_text: '',
  entrance_cta_link: '/shop',
  showroom_title: '',
  showroom_description: '',
  editorial_title: '',
  editorial_subtitle: '',
  editorial_story: '',
  editorial_campaign_image_url: null,
  editorial_campaign_storage_path: null,
  featured_product_ids: [],
  collection_display_order: [],
  lookbook_slides: [],
};

export function AdminWorldManagerPage() {
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  const [config, setConfig] = useState<Omit<WorldSceneConfig, 'id' | 'updated_at'>>(DEFAULT_CONFIG);
  const [products, setProducts] = useState<Product[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);

  useEffect(() => {
    let active = true;
    Promise.all([
      fetchWorldSceneConfig(),
      adminFetchProducts({ status: 'published' }).catch(() => [] as Product[]),
      adminFetchCollections().catch(() => [] as Collection[]),
    ])
      .then(([worldCfg, prods, cols]) => {
        if (!active) return;
        if (worldCfg) {
          const { id: _id, updated_at: _u, ...rest } = worldCfg;
          setConfig({
            ...DEFAULT_CONFIG,
            ...rest,
            featured_product_ids: Array.isArray(rest.featured_product_ids)
              ? rest.featured_product_ids
              : [],
            collection_display_order: Array.isArray(rest.collection_display_order)
              ? rest.collection_display_order
              : [],
            lookbook_slides: Array.isArray(rest.lookbook_slides) ? rest.lookbook_slides : [],
          });
        }
        setProducts(prods);
        setCollections(cols);
      })
      .catch((err) => {
        if (active) notify(err instanceof Error ? err.message : 'Unable to load 3D World settings.', 'error');
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [notify]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminUpdateWorldSceneConfig(config);
      notify('3D Boutique World configuration saved and live.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save 3D World config.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleEditorialImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'world', false);
      setConfig((prev) => ({
        ...prev,
        editorial_campaign_image_url: uploaded.url,
        editorial_campaign_storage_path: uploaded.storagePath,
      }));
      notify('Editorial campaign image uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleAddLookbookSlide = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'lookbook', false);
      const slide: LookbookSlide = {
        id: crypto.randomUUID(),
        title: file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '),
        caption: '',
        image_url: uploaded.url,
        storage_path: uploaded.storagePath,
        cta_link: '/shop',
      };
      setConfig((prev) => ({
        ...prev,
        lookbook_slides: [...prev.lookbook_slides, slide],
      }));
      notify('Lookbook slide added to gallery wall.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const toggleFeaturedProduct = (productId: string) => {
    setConfig((prev) => {
      const exists = prev.featured_product_ids.includes(productId);
      if (exists) {
        return {
          ...prev,
          featured_product_ids: prev.featured_product_ids.filter((id) => id !== productId),
        };
      }
      if (prev.featured_product_ids.length >= 6) {
        notify('Main Showroom displays up to 6 curated pedestal pieces.', 'info');
        return prev;
      }
      return {
        ...prev,
        featured_product_ids: [...prev.featured_product_ids, productId],
      };
    });
  };

  const toggleCollectionOrder = (collectionId: string) => {
    setConfig((prev) => {
      const exists = prev.collection_display_order.includes(collectionId);
      return {
        ...prev,
        collection_display_order: exists
          ? prev.collection_display_order.filter((id) => id !== collectionId)
          : [...prev.collection_display_order, collectionId],
      };
    });
  };

  if (loading) {
    return (
      <div className="py-16 text-center text-xs uppercase tracking-editorial text-muted">
        Loading 3D World Manager...
      </div>
    );
  }

  return (
    <form onSubmit={handleSave} className="space-y-8 animate-editorial-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium mb-1">
            Virtual Flagship Architecture
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">3D World Manager</h1>
          <p className="text-xs text-muted mt-1 max-w-2xl">
            Control scene visibility, gallery lighting atmosphere, showroom garment curation,
            collection pavilion order, brand story copy, and lookbook gallery displays without
            touching code.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/admin/hero-studio" className="btn-secondary py-2 px-4">
            <Sparkles className="w-3.5 h-3.5" />
            Open 3D Hero Studio
          </Link>
          <Link to="/" target="_blank" className="btn-secondary py-2 px-4">
            Preview 3D World
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
          <button type="submit" disabled={saving} className="btn-primary py-2 px-5">
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {saving ? 'Saving...' : 'Save World Config'}
          </button>
        </div>
      </div>

      {/* 1. Architectural Lighting Atmosphere */}
      <section className="border border-hairline bg-white p-6 space-y-4">
        <div className="flex items-center gap-2">
          <Sun className="w-4 h-4 text-accent" />
          <h2 className="font-display text-2xl">Lighting & Architectural Atmosphere</h2>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {(Object.keys(LIGHTING_ATMOSPHERES) as AmbientLightingPreset[]).map((key) => {
            const preset = LIGHTING_ATMOSPHERES[key];
            const active = config.ambient_lighting_preset === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setConfig((prev) => ({ ...prev, ambient_lighting_preset: key }))}
                className={`text-left p-4 border transition-colors ${
                  active ? 'border-ink bg-linen' : 'border-hairline bg-white hover:border-ink'
                }`}
              >
                <div className="flex items-center gap-2 mb-2">
                  <span
                    className="w-4 h-4 rounded-full border border-ink/20"
                    style={{ backgroundColor: preset.background }}
                  />
                  <span className="text-xs font-semibold uppercase tracking-editorial">
                    {preset.label}
                  </span>
                </div>
                <p className="text-[11px] text-muted leading-relaxed">{preset.description}</p>
              </button>
            );
          })}
        </div>

        {/* Connected Zone Visibility Toggles */}
        <div className="pt-4 border-t border-hairline">
          <p className="editorial-label mb-3">Connected 3D Boutique Wings Visibility</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {(
              [
                { key: 'showroom_enabled', label: '02 · Main Showroom' },
                { key: 'collections_wing_enabled', label: '03 · Collection Wings' },
                { key: 'editorial_salon_enabled', label: '04 · Editorial Salon' },
                { key: 'lookbook_gallery_enabled', label: 'Lookbook Lightboxes' },
              ] as const
            ).map(({ key, label }) => (
              <label
                key={key}
                className="flex items-center gap-2.5 border border-hairline px-3.5 py-2.5 text-xs cursor-pointer hover:border-ink"
              >
                <input
                  type="checkbox"
                  checked={config[key]}
                  onChange={(e) => setConfig((prev) => ({ ...prev, [key]: e.target.checked }))}
                  className="accent-ink"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Entrance & Showroom Editorial Content */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-hairline bg-white p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Compass className="w-4 h-4 text-accent" />
            <h2 className="font-display text-2xl">Zone 01 · Flagship Entrance</h2>
          </div>
          <div>
            <label className="editorial-label">Entrance Subtitle / Season Kicker</label>
            <input
              type="text"
              value={config.entrance_subtitle}
              onChange={(e) => setConfig((prev) => ({ ...prev, entrance_subtitle: e.target.value }))}
              placeholder="e.g. Autumn / Winter Flagship"
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">Brand Headline</label>
            <input
              type="text"
              value={config.entrance_headline}
              onChange={(e) => setConfig((prev) => ({ ...prev, entrance_headline: e.target.value }))}
              placeholder="Leave blank to use Store Settings brand name"
              className="editorial-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">Primary CTA Text</label>
              <input
                type="text"
                value={config.entrance_cta_text}
                onChange={(e) => setConfig((prev) => ({ ...prev, entrance_cta_text: e.target.value }))}
                placeholder="Explore Catalog"
                className="editorial-input"
              />
            </div>
            <div>
              <label className="editorial-label">Primary CTA Link</label>
              <input
                type="text"
                value={config.entrance_cta_link}
                onChange={(e) => setConfig((prev) => ({ ...prev, entrance_cta_link: e.target.value }))}
                placeholder="/shop"
                className="editorial-input"
              />
            </div>
          </div>
        </div>

        <div className="border border-hairline bg-white p-6 space-y-4">
          <h2 className="font-display text-2xl">Zone 02 · Showroom Presentation</h2>
          <div>
            <label className="editorial-label">Showroom Heading</label>
            <input
              type="text"
              value={config.showroom_title}
              onChange={(e) => setConfig((prev) => ({ ...prev, showroom_title: e.target.value }))}
              placeholder="Main Fashion Showroom"
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">Showroom Description</label>
            <textarea
              rows={4}
              value={config.showroom_description}
              onChange={(e) =>
                setConfig((prev) => ({ ...prev, showroom_description: e.target.value }))
              }
              placeholder="Describe the boutique experience and garment craftsmanship..."
              className="editorial-input"
            />
          </div>
        </div>
      </section>

      {/* 3. Curate Featured Products on 3D Showroom Plinths + Collection Wings Order */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="border border-hairline bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Featured 3D Showroom Products</h2>
            <span className="text-[11px] uppercase tracking-editorial text-muted">
              {config.featured_product_ids.length} / 6 Selected
            </span>
          </div>
          <p className="text-xs text-muted">
            Select up to 6 published products to place prominently on the marble pedestals in the
            Main Showroom. If none are selected, featured catalog products populate automatically.
          </p>
          {products.length === 0 ? (
            <p className="text-xs italic text-muted border border-hairline bg-linen/50 p-4">
              No published products found yet. Create and publish garments under Products first.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-hairline border border-hairline">
              {products.map((prod) => {
                const checked = config.featured_product_ids.includes(prod.id);
                return (
                  <label
                    key={prod.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-linen/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleFeaturedProduct(prod.id)}
                        className="accent-ink"
                      />
                      <span className="truncate font-medium text-ink">{prod.name}</span>
                    </div>
                    <span className="text-[10px] uppercase tracking-editorial text-muted shrink-0">
                      {prod.model_3d_url ? '3D GLB' : 'Photo'}
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </div>

        <div className="border border-hairline bg-white p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl">Zone 03 · Collection Wings Order</h2>
            <Link to="/admin/categories" className="text-[11px] uppercase tracking-editorial underline">
              Manage Collections
            </Link>
          </div>
          <p className="text-xs text-muted">
            Choose which visible collections appear first in the 3D Collection Pavilions.
          </p>
          {collections.length === 0 ? (
            <p className="text-xs italic text-muted border border-hairline bg-linen/50 p-4">
              No collections exist yet. Add collections under Categories &amp; Collections.
            </p>
          ) : (
            <div className="max-h-64 overflow-y-auto divide-y divide-hairline border border-hairline">
              {collections.map((col) => {
                const idx = config.collection_display_order.indexOf(col.id);
                return (
                  <label
                    key={col.id}
                    className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs cursor-pointer hover:bg-linen/50"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={idx !== -1}
                        onChange={() => toggleCollectionOrder(col.id)}
                        className="accent-ink"
                      />
                      <span className="truncate font-medium text-ink">{col.name}</span>
                    </div>
                    {idx !== -1 && (
                      <span className="text-[10px] uppercase tracking-editorial px-2 py-0.5 bg-ink text-canvas">
                        Wing #{idx + 1}
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 4. Zone 04: Brand Story, Editorial Campaign & Lookbook Gallery */}
      <section className="border border-hairline bg-white p-6 space-y-6">
        <div className="flex items-center gap-2">
          <ImageIcon className="w-4 h-4 text-accent" />
          <h2 className="font-display text-2xl">Zone 04 · Editorial Story & Lookbook Gallery</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="editorial-label">Editorial Kicker</label>
                <input
                  type="text"
                  value={config.editorial_subtitle}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, editorial_subtitle: e.target.value }))
                  }
                  placeholder="Maison & Craft"
                  className="editorial-input"
                />
              </div>
              <div>
                <label className="editorial-label">Brand Story Title</label>
                <input
                  type="text"
                  value={config.editorial_title}
                  onChange={(e) =>
                    setConfig((prev) => ({ ...prev, editorial_title: e.target.value }))
                  }
                  placeholder="Our Atelier Philosophy"
                  className="editorial-input"
                />
              </div>
            </div>
            <div>
              <label className="editorial-label">Brand Story & Campaign Copy</label>
              <textarea
                rows={4}
                value={config.editorial_story}
                onChange={(e) =>
                  setConfig((prev) => ({ ...prev, editorial_story: e.target.value }))
                }
                placeholder="Share your brand heritage, textile sourcing, and design philosophy..."
                className="editorial-input"
              />
            </div>
          </div>

          <div className="lg:col-span-5 space-y-3">
            <label className="editorial-label">Center Apse Campaign Photograph</label>
            <div className="border border-dashed border-hairline bg-linen/40 p-4 space-y-3">
              {config.editorial_campaign_image_url ? (
                <div className="space-y-2">
                  <img
                    src={config.editorial_campaign_image_url}
                    alt="Editorial Campaign"
                    className="w-full h-44 object-cover border border-hairline"
                  />
                  <div className="flex items-center justify-between text-xs">
                    <label className="underline cursor-pointer">
                      Replace Photo
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleEditorialImageUpload}
                        className="sr-only"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        setConfig((prev) => ({
                          ...prev,
                          editorial_campaign_image_url: null,
                          editorial_campaign_storage_path: null,
                        }))
                      }
                      className="text-red-800 underline"
                    >
                      Remove
                    </button>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center py-8 cursor-pointer text-center">
                  {uploading ? (
                    <Loader2 className="w-5 h-5 animate-spin text-muted mb-2" />
                  ) : (
                    <Upload className="w-5 h-5 text-muted mb-2" />
                  )}
                  <span className="text-xs font-medium text-ink">Upload Campaign Lightbox Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleEditorialImageUpload}
                    disabled={uploading}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>
        </div>

        {/* Lookbook Gallery Slides */}
        <div className="pt-5 border-t border-hairline space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-editorial">
                3D Apse Lookbook Wall Slides ({config.lookbook_slides.length})
              </h3>
              <p className="text-[11px] text-muted">
                Mounted inside brushed-brass frames along the curved Editorial Salon wall.
              </p>
            </div>
            <label className="btn-secondary py-2 px-4 cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              Add Lookbook Image
              <input
                type="file"
                accept="image/*"
                onChange={handleAddLookbookSlide}
                disabled={uploading}
                className="sr-only"
              />
            </label>
          </div>

          {config.lookbook_slides.length > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {config.lookbook_slides.map((slide, idx) => (
                <div key={slide.id} className="border border-hairline bg-linen/30 overflow-hidden">
                  <img
                    src={slide.image_url}
                    alt={slide.title}
                    className="w-full h-40 object-cover border-b border-hairline"
                  />
                  <div className="p-3 space-y-2">
                    <input
                      type="text"
                      value={slide.title}
                      onChange={(e) =>
                        setConfig((prev) => ({
                          ...prev,
                          lookbook_slides: prev.lookbook_slides.map((s, i) =>
                            i === idx ? { ...s, title: e.target.value } : s
                          ),
                        }))
                      }
                      placeholder="Lookbook title"
                      className="editorial-input py-1.5 text-xs"
                    />
                    <div className="flex items-center justify-between pt-1">
                      <span className="text-[10px] uppercase tracking-editorial text-muted">
                        Frame #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setConfig((prev) => ({
                            ...prev,
                            lookbook_slides: prev.lookbook_slides.filter((s) => s.id !== slide.id),
                          }))
                        }
                        className="inline-flex items-center gap-1 text-[11px] text-red-800 hover:underline"
                      >
                        <Trash2 className="w-3 h-3" />
                        Remove
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </form>
  );
}
