import React, { useCallback, useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Edit, Plus, Trash2, Upload } from 'lucide-react';
import {
  adminDeleteDeliveryZone,
  adminDeleteDiscountCode,
  adminDeleteHomepageSection,
  adminDeletePromoBanner,
  adminFetchDeliveryZones,
  adminFetchDiscountCodes,
  adminFetchHomepageSections,
  adminFetchPromoBanners,
  adminReorderHomepageSections,
  adminSaveDeliveryZone,
  adminSaveDiscountCode,
  adminSaveHomepageSection,
  adminSavePromoBanner,
} from '@/services/adminService';
import { uploadStoreMedia } from '@/services/storageService';
import type {
  BannerPlacement,
  DeliveryZone,
  DiscountCode,
  DiscountType,
  HomepageSection,
  HomepageSectionType,
  PromotionalBanner,
} from '@/types/database';
import { formatMoney } from '@/lib/format';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { ModalDialog } from '@/components/ui/ModalDialog';

const SECTION_TYPES: Array<{ value: HomepageSectionType; label: string }> = [
  { value: 'hero', label: '3D Hero Editorial Copy' },
  { value: 'brand_intro', label: 'Brand Introduction' },
  { value: 'featured_collections', label: 'Featured Collections' },
  { value: 'new_arrivals', label: 'New Arrivals Grid' },
  { value: 'best_sellers', label: 'Best Sellers Grid' },
  { value: 'categories', label: 'Product Categories Grid' },
  { value: 'featured_products', label: 'Featured Products Grid' },
  { value: 'promo_banner', label: 'Editorial Promotional Banner' },
  { value: 'brand_story', label: 'Brand Story Split Block' },
  { value: 'newsletter', label: 'Newsletter Signup' },
  { value: 'custom_editorial', label: 'Custom Editorial Block' },
];

export function AdminHomepagePage() {
  const { currencySymbol } = useStore();
  const { notify } = useToast();

  const [tab, setTab] = useState<'sections' | 'banners' | 'discounts' | 'zones'>('sections');
  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [discounts, setDiscounts] = useState<DiscountCode[]>([]);
  const [zones, setZones] = useState<DeliveryZone[]>([]);
  const [loading, setLoading] = useState(true);

  // Section Modal State
  const [sectionModal, setSectionModal] = useState(false);
  const [secForm, setSecForm] = useState<Partial<HomepageSection>>({
    section_type: 'brand_intro',
    is_enabled: true,
  });
  const [uploadingImg, setUploadingImg] = useState(false);

  // Banner Modal State
  const [bannerModal, setBannerModal] = useState(false);
  const [bannerForm, setBannerForm] = useState<Partial<PromotionalBanner>>({
    placement: 'mid_page',
    is_enabled: true,
  });

  // Discount Modal State
  const [discountModal, setDiscountModal] = useState(false);
  const [discountForm, setDiscountForm] = useState<Partial<DiscountCode>>({
    discount_type: 'percentage',
    is_active: true,
    min_order_amount: 0,
  });

  // Delivery Zone Modal State
  const [zoneModal, setZoneModal] = useState(false);
  const [zoneForm, setZoneForm] = useState<Partial<DeliveryZone>>({
    is_active: true,
    delivery_fee: 0,
  });

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [s, b, d, z] = await Promise.all([
        adminFetchHomepageSections(),
        adminFetchPromoBanners(),
        adminFetchDiscountCodes(),
        adminFetchDeliveryZones(),
      ]);
      setSections(s);
      setBanners(b);
      setDiscounts(d);
      setZones(z);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load storefront configuration.', 'error');
    } finally {
      setLoading(false);
    }
  }, [notify]);

  useEffect(() => {
    void load();
  }, [load]);

  const moveSection = async (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= sections.length) return;
    const copy = [...sections];
    const [moved] = copy.splice(index, 1);
    copy.splice(target, 0, moved);
    setSections(copy);
    try {
      await adminReorderHomepageSections(copy.map((s) => s.id));
      notify('Section order updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reorder failed.', 'error');
      void load();
    }
  };

  const handleSaveSection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!secForm.section_type) return;
    try {
      await adminSaveHomepageSection({
        ...secForm,
        section_type: secForm.section_type,
        sort_order: secForm.id ? secForm.sort_order : sections.length,
      });
      notify('Homepage section saved.', 'success');
      setSectionModal(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleSaveBanner = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!bannerForm.title?.trim()) return;
    try {
      await adminSavePromoBanner({
        ...bannerForm,
        title: bannerForm.title,
      });
      notify('Promotional banner saved.', 'success');
      setBannerModal(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleSaveDiscount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!discountForm.code?.trim() || !discountForm.discount_value) return;
    try {
      await adminSaveDiscountCode({
        ...discountForm,
        code: discountForm.code,
        discount_value: Number(discountForm.discount_value),
      });
      notify('Discount code saved.', 'success');
      setDiscountModal(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const handleSaveZone = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!zoneForm.province?.trim() || !zoneForm.district?.trim()) return;
    try {
      await adminSaveDeliveryZone({
        ...zoneForm,
        province: zoneForm.province,
        district: zoneForm.district,
        delivery_fee: Number(zoneForm.delivery_fee || 0),
      });
      notify('Delivery zone saved.', 'success');
      setZoneModal(false);
      await load();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Storefront CMS</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">
            Homepage, Banners, Discounts &amp; Delivery Zones
          </h1>
        </div>
        {tab === 'sections' && (
          <button
            type="button"
            onClick={() => {
              setSecForm({ section_type: 'brand_intro', is_enabled: true });
              setSectionModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add Homepage Section
          </button>
        )}
        {tab === 'banners' && (
          <button
            type="button"
            onClick={() => {
              setBannerForm({ placement: 'mid_page', is_enabled: true });
              setBannerModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add Promo Banner
          </button>
        )}
        {tab === 'discounts' && (
          <button
            type="button"
            onClick={() => {
              setDiscountForm({ discount_type: 'percentage', is_active: true, min_order_amount: 0 });
              setDiscountModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add Discount Code
          </button>
        )}
        {tab === 'zones' && (
          <button
            type="button"
            onClick={() => {
              setZoneForm({ is_active: true, delivery_fee: 0 });
              setZoneModal(true);
            }}
            className="btn-primary"
          >
            <Plus className="w-4 h-4" />
            Add Delivery Zone
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-hairline pb-3">
        {[
          { id: 'sections', label: `Homepage Sections (${sections.length})` },
          { id: 'banners', label: `Promotional Banners (${banners.length})` },
          { id: 'discounts', label: `Discount Codes (${discounts.length})` },
          { id: 'zones', label: `Delivery Zones (${zones.length})` },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id as typeof tab)}
            className={`px-4 py-2 text-xs uppercase tracking-editorial border ${
              tab === item.id ? 'bg-ink text-canvas border-ink' : 'bg-white text-muted border-hairline'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="border border-hairline bg-white p-10 text-center text-xs text-muted">
          Loading...
        </div>
      ) : tab === 'sections' ? (
        <div className="space-y-3">
          {sections.length === 0 ? (
            <div className="border border-hairline bg-white p-12 text-center text-xs text-muted">
              No homepage sections configured yet. Add sections to control layout, order, headings,
              and imagery on your live storefront.
            </div>
          ) : (
            sections.map((sec, idx) => (
              <div
                key={sec.id}
                className="border border-hairline bg-white p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4 min-w-0">
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveSection(idx, -1)}
                      aria-label="Move section up"
                      className="p-1 border border-hairline text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === sections.length - 1}
                      onClick={() => moveSection(idx, 1)}
                      aria-label="Move section down"
                      className="p-1 border border-hairline text-muted hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {sec.image_url && (
                    <img
                      src={sec.image_url}
                      alt={sec.title}
                      className="w-16 h-12 object-cover border border-hairline shrink-0"
                    />
                  )}
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] uppercase tracking-editorial bg-linen border border-hairline px-2 py-0.5">
                        {SECTION_TYPES.find((t) => t.value === sec.section_type)?.label ||
                          sec.section_type}
                      </span>
                      <span
                        className={`text-[10px] uppercase tracking-editorial px-2 py-0.5 border ${
                          sec.is_enabled
                            ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                            : 'bg-neutral-100 text-muted border-hairline'
                        }`}
                      >
                        {sec.is_enabled ? 'Enabled' : 'Disabled'}
                      </span>
                    </div>
                    <p className="font-medium text-sm mt-1 truncate">
                      {sec.title || '(Uses default heading)'}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      await adminSaveHomepageSection({ ...sec, is_enabled: !sec.is_enabled });
                      await load();
                    }}
                    className="btn-secondary py-1.5 px-3 text-[11px]"
                  >
                    {sec.is_enabled ? 'Disable' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSecForm(sec);
                      setSectionModal(true);
                    }}
                    className="p-2 text-muted hover:text-ink"
                    aria-label="Edit section"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeleteHomepageSection(sec);
                      notify('Section deleted.', 'info');
                      await load();
                    }}
                    className="p-2 text-muted hover:text-red-700"
                    aria-label="Delete section"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'banners' ? (
        <div className="space-y-3">
          {banners.length === 0 ? (
            <div className="border border-hairline bg-white p-12 text-center text-xs text-muted">
              No promotional banners created yet.
            </div>
          ) : (
            banners.map((b) => (
              <div
                key={b.id}
                className="border border-hairline bg-white p-4 flex flex-wrap items-center justify-between gap-4"
              >
                <div className="flex items-center gap-4">
                  {b.image_url && (
                    <img src={b.image_url} alt={b.title} className="w-20 h-14 object-cover border border-hairline" />
                  )}
                  <div>
                    <span className="text-[10px] uppercase tracking-editorial bg-linen border border-hairline px-2 py-0.5 mr-2">
                      {b.placement.replace('_', ' ')}
                    </span>
                    <span
                      className={`text-[10px] uppercase tracking-editorial px-2 py-0.5 border ${
                        b.is_enabled
                          ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                          : 'bg-neutral-100 text-muted border-hairline'
                      }`}
                    >
                      {b.is_enabled ? 'Enabled' : 'Disabled'}
                    </span>
                    <p className="font-medium text-sm mt-1">{b.title}</p>
                    {b.subtitle && <p className="text-xs text-muted">{b.subtitle}</p>}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setBannerForm(b);
                      setBannerModal(true);
                    }}
                    className="p-2 text-muted hover:text-ink"
                  >
                    <Edit className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      await adminDeletePromoBanner(b);
                      notify('Banner deleted.', 'info');
                      await load();
                    }}
                    className="p-2 text-muted hover:text-red-700"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      ) : tab === 'discounts' ? (
        <div className="border border-hairline bg-white overflow-x-auto">
          {discounts.length === 0 ? (
            <p className="p-10 text-center text-xs text-muted">No discount codes created yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                  <th className="py-3 px-5">Code</th>
                  <th className="py-3 px-4">Value</th>
                  <th className="py-3 px-4">Min Order</th>
                  <th className="py-3 px-4">Usage</th>
                  <th className="py-3 px-4">Status</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {discounts.map((d) => (
                  <tr key={d.id}>
                    <td className="py-3 px-5 font-mono font-semibold">{d.code}</td>
                    <td className="py-3 px-4 text-xs">
                      {d.discount_type === 'percentage'
                        ? `${d.discount_value}%`
                        : formatMoney(d.discount_value, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {formatMoney(d.min_order_amount, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {d.used_count} / {d.usage_limit ?? '∞'}
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {d.is_active ? 'Active' : 'Inactive'}
                    </td>
                    <td className="py-3 px-5 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setDiscountForm(d);
                          setDiscountModal(true);
                        }}
                        className="p-1.5 text-muted hover:text-ink"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteDiscountCode(d.id);
                          notify('Discount code deleted.', 'info');
                          await load();
                        }}
                        className="p-1.5 text-muted hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      ) : (
        <div className="border border-hairline bg-white overflow-x-auto">
          {zones.length === 0 ? (
            <p className="p-10 text-center text-xs text-muted">
              No custom delivery zones configured yet. Checkout will use the Default Delivery Fee
              from Store Settings.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline text-left text-[10px] uppercase tracking-editorial text-muted bg-linen/50">
                  <th className="py-3 px-5">Province</th>
                  <th className="py-3 px-4">District</th>
                  <th className="py-3 px-4">Municipality</th>
                  <th className="py-3 px-4">Delivery Fee</th>
                  <th className="py-3 px-4">Est. Days</th>
                  <th className="py-3 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-hairline">
                {zones.map((z) => (
                  <tr key={z.id}>
                    <td className="py-3 px-5 font-medium">{z.province}</td>
                    <td className="py-3 px-4">{z.district}</td>
                    <td className="py-3 px-4 text-xs text-muted">{z.municipality || 'All'}</td>
                    <td className="py-3 px-4 font-medium">
                      {formatMoney(z.delivery_fee, currencySymbol)}
                    </td>
                    <td className="py-3 px-4 text-xs text-muted">{z.estimated_days || '—'}</td>
                    <td className="py-3 px-5 text-right space-x-1">
                      <button
                        type="button"
                        onClick={() => {
                          setZoneForm(z);
                          setZoneModal(true);
                        }}
                        className="p-1.5 text-muted hover:text-ink"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await adminDeleteDeliveryZone(z.id);
                          notify('Delivery zone deleted.', 'info');
                          await load();
                        }}
                        className="p-1.5 text-muted hover:text-red-700"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {/* Homepage Section Modal */}
      <ModalDialog
        open={sectionModal}
        onClose={() => setSectionModal(false)}
        title={secForm.id ? 'Edit Homepage Section' : 'Add Homepage Section'}
      >
        <form onSubmit={handleSaveSection} className="space-y-4">
          <div>
            <label className="editorial-label">Section Type *</label>
            <select
              value={secForm.section_type || 'brand_intro'}
              onChange={(e) =>
                setSecForm({ ...secForm, section_type: e.target.value as HomepageSectionType })
              }
              className="editorial-input"
            >
              {SECTION_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="editorial-label">Heading</label>
            <input
              type="text"
              value={secForm.title || ''}
              onChange={(e) => setSecForm({ ...secForm, title: e.target.value })}
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">Subtitle / Eyebrow</label>
            <input
              type="text"
              value={secForm.subtitle || ''}
              onChange={(e) => setSecForm({ ...secForm, subtitle: e.target.value })}
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">Description</label>
            <textarea
              rows={3}
              value={secForm.description || ''}
              onChange={(e) => setSecForm({ ...secForm, description: e.target.value })}
              className="editorial-input text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">CTA Button Text</label>
              <input
                type="text"
                value={secForm.cta_text || ''}
                onChange={(e) => setSecForm({ ...secForm, cta_text: e.target.value })}
                className="editorial-input text-xs"
              />
            </div>
            <div>
              <label className="editorial-label">CTA Link</label>
              <input
                type="text"
                value={secForm.cta_link || ''}
                onChange={(e) => setSecForm({ ...secForm, cta_link: e.target.value })}
                className="editorial-input text-xs"
                placeholder="/shop"
              />
            </div>
          </div>

          <div>
            <label className="editorial-label">Section Image (Optional)</label>
            <div className="flex items-center gap-3">
              {secForm.image_url && (
                <img
                  src={secForm.image_url}
                  alt="Section preview"
                  className="w-20 h-14 object-cover border border-hairline"
                />
              )}
              <label className="btn-secondary cursor-pointer text-xs py-2">
                <Upload className="w-3.5 h-3.5" />
                {uploadingImg ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    setUploadingImg(true);
                    try {
                      const up = await uploadStoreMedia(file, 'homepage');
                      setSecForm({ ...secForm, image_url: up.url, storage_path: up.storagePath });
                    } catch (err) {
                      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
                    } finally {
                      setUploadingImg(false);
                    }
                  }}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={secForm.is_enabled ?? true}
              onChange={(e) => setSecForm({ ...secForm, is_enabled: e.target.checked })}
              className="accent-ink w-4 h-4"
            />
            Section Enabled
          </label>

          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <button type="button" onClick={() => setSectionModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Section
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Banner Modal */}
      <ModalDialog
        open={bannerModal}
        onClose={() => setBannerModal(false)}
        title={bannerForm.id ? 'Edit Promotional Banner' : 'Add Promotional Banner'}
      >
        <form onSubmit={handleSaveBanner} className="space-y-4">
          <div>
            <label className="editorial-label">Banner Title *</label>
            <input
              type="text"
              required
              value={bannerForm.title || ''}
              onChange={(e) => setBannerForm({ ...bannerForm, title: e.target.value })}
              className="editorial-input"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">Badge Text</label>
              <input
                type="text"
                value={bannerForm.badge_text || ''}
                onChange={(e) => setBannerForm({ ...bannerForm, badge_text: e.target.value })}
                className="editorial-input text-xs"
              />
            </div>
            <div>
              <label className="editorial-label">Placement</label>
              <select
                value={bannerForm.placement || 'mid_page'}
                onChange={(e) =>
                  setBannerForm({ ...bannerForm, placement: e.target.value as BannerPlacement })
                }
                className="editorial-input text-xs"
              >
                <option value="hero_below">Below Hero</option>
                <option value="mid_page">Mid Homepage</option>
                <option value="catalog_top">Catalog Top</option>
                <option value="pre_footer">Pre-Footer</option>
              </select>
            </div>
          </div>
          <div>
            <label className="editorial-label">Subtitle</label>
            <textarea
              rows={2}
              value={bannerForm.subtitle || ''}
              onChange={(e) => setBannerForm({ ...bannerForm, subtitle: e.target.value })}
              className="editorial-input text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">Button Text</label>
              <input
                type="text"
                value={bannerForm.cta_text || ''}
                onChange={(e) => setBannerForm({ ...bannerForm, cta_text: e.target.value })}
                className="editorial-input text-xs"
              />
            </div>
            <div>
              <label className="editorial-label">Button Link</label>
              <input
                type="text"
                value={bannerForm.cta_link || ''}
                onChange={(e) => setBannerForm({ ...bannerForm, cta_link: e.target.value })}
                className="editorial-input text-xs"
                placeholder="/shop"
              />
            </div>
          </div>
          <div>
            <label className="editorial-label">Banner Image</label>
            <label className="btn-secondary cursor-pointer text-xs py-2">
              <Upload className="w-3.5 h-3.5" />
              {uploadingImg ? 'Uploading...' : 'Upload Banner Image'}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  setUploadingImg(true);
                  try {
                    const up = await uploadStoreMedia(file, 'banners');
                    setBannerForm({ ...bannerForm, image_url: up.url, storage_path: up.storagePath });
                  } catch (err) {
                    notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
                  } finally {
                    setUploadingImg(false);
                  }
                }}
                className="hidden"
              />
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={bannerForm.is_enabled ?? true}
              onChange={(e) => setBannerForm({ ...bannerForm, is_enabled: e.target.checked })}
              className="accent-ink w-4 h-4"
            />
            Banner Enabled
          </label>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <button type="button" onClick={() => setBannerModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Banner
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Discount Code Modal */}
      <ModalDialog
        open={discountModal}
        onClose={() => setDiscountModal(false)}
        title={discountForm.id ? 'Edit Discount Code' : 'Add Discount Code'}
      >
        <form onSubmit={handleSaveDiscount} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">Code *</label>
              <input
                type="text"
                required
                value={discountForm.code || ''}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, code: e.target.value.toUpperCase() })
                }
                className="editorial-input font-mono uppercase"
                placeholder="SEASON15"
              />
            </div>
            <div>
              <label className="editorial-label">Type</label>
              <select
                value={discountForm.discount_type || 'percentage'}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, discount_type: e.target.value as DiscountType })
                }
                className="editorial-input"
              >
                <option value="percentage">Percentage (%)</option>
                <option value="fixed">Fixed Amount</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="editorial-label">Value *</label>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                value={discountForm.discount_value ?? ''}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, discount_value: Number(e.target.value) })
                }
                className="editorial-input"
              />
            </div>
            <div>
              <label className="editorial-label">Min Order</label>
              <input
                type="number"
                min="0"
                value={discountForm.min_order_amount ?? 0}
                onChange={(e) =>
                  setDiscountForm({ ...discountForm, min_order_amount: Number(e.target.value) })
                }
                className="editorial-input"
              />
            </div>
            <div>
              <label className="editorial-label">Usage Limit</label>
              <input
                type="number"
                min="1"
                value={discountForm.usage_limit ?? ''}
                onChange={(e) =>
                  setDiscountForm({
                    ...discountForm,
                    usage_limit: e.target.value ? Number(e.target.value) : null,
                  })
                }
                className="editorial-input"
                placeholder="Unlimited"
              />
            </div>
          </div>
          <label className="flex items-center gap-2 text-xs cursor-pointer">
            <input
              type="checkbox"
              checked={discountForm.is_active ?? true}
              onChange={(e) => setDiscountForm({ ...discountForm, is_active: e.target.checked })}
              className="accent-ink w-4 h-4"
            />
            Active
          </label>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <button type="button" onClick={() => setDiscountModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Code
            </button>
          </div>
        </form>
      </ModalDialog>

      {/* Delivery Zone Modal */}
      <ModalDialog
        open={zoneModal}
        onClose={() => setZoneModal(false)}
        title={zoneForm.id ? 'Edit Delivery Zone' : 'Add Delivery Zone'}
      >
        <form onSubmit={handleSaveZone} className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="editorial-label">Province *</label>
              <input
                type="text"
                required
                value={zoneForm.province || ''}
                onChange={(e) => setZoneForm({ ...zoneForm, province: e.target.value })}
                className="editorial-input"
                placeholder="e.g. Bagmati"
              />
            </div>
            <div>
              <label className="editorial-label">District *</label>
              <input
                type="text"
                required
                value={zoneForm.district || ''}
                onChange={(e) => setZoneForm({ ...zoneForm, district: e.target.value })}
                className="editorial-input"
                placeholder="e.g. Kathmandu"
              />
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="editorial-label">Municipality (Optional)</label>
              <input
                type="text"
                value={zoneForm.municipality || ''}
                onChange={(e) => setZoneForm({ ...zoneForm, municipality: e.target.value })}
                className="editorial-input text-xs"
                placeholder="All in district"
              />
            </div>
            <div>
              <label className="editorial-label">Delivery Fee *</label>
              <input
                type="number"
                min="0"
                step="0.01"
                required
                value={zoneForm.delivery_fee ?? 0}
                onChange={(e) =>
                  setZoneForm({ ...zoneForm, delivery_fee: Number(e.target.value) })
                }
                className="editorial-input"
              />
            </div>
            <div>
              <label className="editorial-label">Est. Days</label>
              <input
                type="text"
                value={zoneForm.estimated_days || ''}
                onChange={(e) => setZoneForm({ ...zoneForm, estimated_days: e.target.value })}
                className="editorial-input text-xs"
                placeholder="1-2 business days"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2.5 pt-3 border-t border-hairline">
            <button type="button" onClick={() => setZoneModal(false)} className="btn-secondary">
              Cancel
            </button>
            <button type="submit" className="btn-primary">
              Save Delivery Zone
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
