import React, { useEffect, useState } from 'react';
import { Plus, Save, Trash2, Upload } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { adminUpdateStoreSettings } from '@/services/adminService';
import { uploadStoreMedia } from '@/services/storageService';
import type { FooterLinkItem, SizeGuideRow, SocialLinks } from '@/types/database';

export function AdminSettingsPage() {
  const { settings, refreshSettings } = useStore();
  const { notify } = useToast();

  const [brandName, setBrandName] = useState('');
  const [tagline, setTagline] = useState('');
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoPath, setLogoPath] = useState<string | null>(null);
  const [faviconUrl, setFaviconUrl] = useState<string | null>(null);
  const [brandDescription, setBrandDescription] = useState('');

  const [primaryColor, setPrimaryColor] = useState('#141413');
  const [accentColor, setAccentColor] = useState('#7A5C43');
  const [surfaceColor, setSurfaceColor] = useState('#F7F5F0');
  const [fontDisplay, setFontDisplay] = useState('Cormorant Garamond');
  const [fontBody, setFontBody] = useState('Inter');

  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [storeAddress, setStoreAddress] = useState('');
  const [socialLinks, setSocialLinks] = useState<SocialLinks>({});

  const [currencyCode, setCurrencyCode] = useState('NPR');
  const [currencySymbol, setCurrencySymbol] = useState('Rs.');
  const [defaultDeliveryFee, setDefaultDeliveryFee] = useState('0');
  const [freeDeliveryThreshold, setFreeDeliveryThreshold] = useState('');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');

  const [announcementEnabled, setAnnouncementEnabled] = useState(false);
  const [announcementText, setAnnouncementText] = useState('');
  const [announcementLink, setAnnouncementLink] = useState('');
  const [newsletterEnabled, setNewsletterEnabled] = useState(false);

  const [deliveryInfo, setDeliveryInfo] = useState('');
  const [returnPolicy, setReturnPolicy] = useState('');
  const [privacyPolicy, setPrivacyPolicy] = useState('');
  const [terms, setTerms] = useState('');

  const [footerLinks, setFooterLinks] = useState<FooterLinkItem[]>([]);
  const [sizeGuide, setSizeGuide] = useState<SizeGuideRow[]>([]);

  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!settings) return;
    setBrandName(settings.brand_name || '');
    setTagline(settings.tagline || '');
    setLogoUrl(settings.logo_url);
    setLogoPath(settings.logo_storage_path);
    setFaviconUrl(settings.favicon_url);
    setBrandDescription(settings.brand_description || '');
    setPrimaryColor(settings.primary_color || '#141413');
    setAccentColor(settings.accent_color || '#7A5C43');
    setSurfaceColor(settings.surface_color || '#F7F5F0');
    setFontDisplay(settings.font_display || 'Cormorant Garamond');
    setFontBody(settings.font_body || 'Inter');
    setContactEmail(settings.contact_email || '');
    setContactPhone(settings.contact_phone || '');
    setStoreAddress(settings.store_address || '');
    setSocialLinks(settings.social_links || {});
    setCurrencyCode(settings.currency_code || 'NPR');
    setCurrencySymbol(settings.currency_symbol || 'Rs.');
    setDefaultDeliveryFee(String(settings.default_delivery_fee ?? 0));
    setFreeDeliveryThreshold(
      settings.free_delivery_threshold != null ? String(settings.free_delivery_threshold) : ''
    );
    setLowStockThreshold(String(settings.low_stock_threshold ?? 5));
    setAnnouncementEnabled(Boolean(settings.announcement_enabled));
    setAnnouncementText(settings.announcement_text || '');
    setAnnouncementLink(settings.announcement_link || '');
    setNewsletterEnabled(Boolean(settings.newsletter_enabled));
    setDeliveryInfo(settings.delivery_info || '');
    setReturnPolicy(settings.return_policy || '');
    setPrivacyPolicy(settings.privacy_policy || '');
    setTerms(settings.terms_and_conditions || '');
    setFooterLinks(Array.isArray(settings.footer_links) ? settings.footer_links : []);
    setSizeGuide(Array.isArray(settings.size_guide) ? settings.size_guide : []);
  }, [settings]);

  const handleUploadBrandAsset = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'logo' | 'favicon'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const up = await uploadStoreMedia(file, 'brand');
      if (target === 'logo') {
        setLogoUrl(up.url);
        setLogoPath(up.storagePath);
      } else {
        setFaviconUrl(up.url);
      }
      notify(`${target === 'logo' ? 'Logo' : 'Favicon'} uploaded. Save settings to apply.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await adminUpdateStoreSettings({
        brand_name: brandName.trim(),
        tagline: tagline.trim(),
        logo_url: logoUrl,
        logo_storage_path: logoPath,
        favicon_url: faviconUrl,
        brand_description: brandDescription.trim(),
        primary_color: primaryColor,
        accent_color: accentColor,
        surface_color: surfaceColor,
        font_display: fontDisplay,
        font_body: fontBody,
        contact_email: contactEmail.trim(),
        contact_phone: contactPhone.trim(),
        store_address: storeAddress.trim(),
        social_links: socialLinks,
        currency_code: currencyCode.trim().toUpperCase() || 'NPR',
        currency_symbol: currencySymbol.trim() || 'Rs.',
        default_delivery_fee: Math.max(0, Number(defaultDeliveryFee) || 0),
        free_delivery_threshold:
          freeDeliveryThreshold.trim() === '' ? null : Math.max(0, Number(freeDeliveryThreshold)),
        low_stock_threshold: Math.max(0, Math.floor(Number(lowStockThreshold) || 0)),
        announcement_enabled: announcementEnabled,
        announcement_text: announcementText.trim(),
        announcement_link: announcementLink.trim(),
        newsletter_enabled: newsletterEnabled,
        delivery_info: deliveryInfo.trim(),
        return_policy: returnPolicy.trim(),
        privacy_policy: privacyPolicy.trim(),
        terms_and_conditions: terms.trim(),
        footer_links: footerLinks.filter((f) => f.label.trim() && f.url.trim()),
        size_guide: sizeGuide.filter((r) => r.size.trim()),
      });
      await refreshSettings();
      notify('Store settings saved and published to storefront.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to save settings.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">Configuration</p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">Store Settings</h1>
        </div>
        <button type="submit" disabled={saving} className="btn-primary">
          <Save className="w-4 h-4" />
          {saving ? 'Saving...' : 'Save All Settings'}
        </button>
      </div>

      {/* Brand Identity */}
      <section className="border border-hairline bg-white p-6 space-y-5">
        <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
          Brand Identity &amp; Visual Theme
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="editorial-label">Brand Name</label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => setBrandName(e.target.value)}
              className="editorial-input"
              placeholder="Your fashion brand name"
            />
          </div>
          <div>
            <label className="editorial-label">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              className="editorial-input"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="editorial-label">Brand Description</label>
            <textarea
              rows={2}
              value={brandDescription}
              onChange={(e) => setBrandDescription(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>

          <div>
            <label className="editorial-label">Logo</label>
            <div className="flex items-center gap-3">
              {logoUrl && <img src={logoUrl} alt="Logo" className="h-10 border border-hairline p-1" />}
              <label className="btn-secondary cursor-pointer text-xs py-2">
                <Upload className="w-3.5 h-3.5" />
                {uploading ? 'Uploading...' : 'Upload Logo'}
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadBrandAsset(e, 'logo')}
                  className="hidden"
                />
              </label>
            </div>
          </div>

          <div>
            <label className="editorial-label">Favicon</label>
            <div className="flex items-center gap-3">
              {faviconUrl && (
                <img src={faviconUrl} alt="Favicon" className="w-8 h-8 border border-hairline p-0.5" />
              )}
              <label className="btn-secondary cursor-pointer text-xs py-2">
                <Upload className="w-3.5 h-3.5" />
                Upload Favicon
                <input
                  type="file"
                  accept="image/*"
                  onChange={(e) => handleUploadBrandAsset(e, 'favicon')}
                  className="hidden"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 pt-2 border-t border-hairline">
          <div>
            <label className="editorial-label">Primary Ink</label>
            <input
              type="color"
              value={primaryColor}
              onChange={(e) => setPrimaryColor(e.target.value)}
              className="w-full h-10 border border-hairline p-0.5 bg-white cursor-pointer"
            />
          </div>
          <div>
            <label className="editorial-label">Accent Tone</label>
            <input
              type="color"
              value={accentColor}
              onChange={(e) => setAccentColor(e.target.value)}
              className="w-full h-10 border border-hairline p-0.5 bg-white cursor-pointer"
            />
          </div>
          <div>
            <label className="editorial-label">Canvas Surface</label>
            <input
              type="color"
              value={surfaceColor}
              onChange={(e) => setSurfaceColor(e.target.value)}
              className="w-full h-10 border border-hairline p-0.5 bg-white cursor-pointer"
            />
          </div>
          <div>
            <label className="editorial-label">Display Font</label>
            <select
              value={fontDisplay}
              onChange={(e) => setFontDisplay(e.target.value)}
              className="editorial-input text-xs"
            >
              <option value="Cormorant Garamond">Cormorant Garamond</option>
              <option value="Playfair Display">Playfair Display</option>
              <option value="Georgia">Classic Serif (Georgia)</option>
            </select>
          </div>
          <div>
            <label className="editorial-label">Body Font</label>
            <select
              value={fontBody}
              onChange={(e) => setFontBody(e.target.value)}
              className="editorial-input text-xs"
            >
              <option value="Inter">Inter</option>
              <option value="system-ui">System Grotesque</option>
            </select>
          </div>
        </div>
      </section>

      {/* Currency, Delivery & Stock Thresholds */}
      <section className="border border-hairline bg-white p-6 space-y-4">
        <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
          Currency, Delivery &amp; Inventory Rules
        </h2>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-4">
          <div>
            <label className="editorial-label">Currency Code</label>
            <input
              type="text"
              value={currencyCode}
              onChange={(e) => setCurrencyCode(e.target.value)}
              className="editorial-input"
              placeholder="NPR"
            />
          </div>
          <div>
            <label className="editorial-label">Currency Symbol</label>
            <input
              type="text"
              value={currencySymbol}
              onChange={(e) => setCurrencySymbol(e.target.value)}
              className="editorial-input"
              placeholder="Rs."
            />
          </div>
          <div>
            <label className="editorial-label">Default Delivery Fee</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={defaultDeliveryFee}
              onChange={(e) => setDefaultDeliveryFee(e.target.value)}
              className="editorial-input"
            />
          </div>
          <div>
            <label className="editorial-label">Free Delivery Above</label>
            <input
              type="number"
              min="0"
              step="0.01"
              value={freeDeliveryThreshold}
              onChange={(e) => setFreeDeliveryThreshold(e.target.value)}
              className="editorial-input"
              placeholder="Optional"
            />
          </div>
          <div>
            <label className="editorial-label">Low-Stock Alert Threshold</label>
            <input
              type="number"
              min="0"
              value={lowStockThreshold}
              onChange={(e) => setLowStockThreshold(e.target.value)}
              className="editorial-input"
            />
          </div>
        </div>
        <div>
          <label className="editorial-label">Storefront Delivery Information Note</label>
          <textarea
            rows={2}
            value={deliveryInfo}
            onChange={(e) => setDeliveryInfo(e.target.value)}
            className="editorial-input text-xs"
            placeholder="Displayed on product detail pages (e.g. Same-day delivery inside valley...)"
          />
        </div>
      </section>

      {/* Contact, Social & Announcement */}
      <section className="border border-hairline bg-white p-6 space-y-5">
        <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
          Contact, Social &amp; Announcement Bar
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="editorial-label">Contact Email</label>
            <input
              type="email"
              value={contactEmail}
              onChange={(e) => setContactEmail(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
          <div>
            <label className="editorial-label">Contact Phone</label>
            <input
              type="tel"
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
          <div>
            <label className="editorial-label">Store Address</label>
            <input
              type="text"
              value={storeAddress}
              onChange={(e) => setStoreAddress(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          {(['instagram', 'facebook', 'tiktok', 'pinterest'] as const).map((net) => (
            <div key={net}>
              <label className="editorial-label">{net} URL</label>
              <input
                type="url"
                value={socialLinks[net] || ''}
                onChange={(e) => setSocialLinks({ ...socialLinks, [net]: e.target.value })}
                className="editorial-input text-xs"
                placeholder="https://..."
              />
            </div>
          ))}
        </div>

        <div className="border-t border-hairline pt-4 space-y-3">
          <div className="flex flex-wrap gap-6 text-xs">
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={announcementEnabled}
                onChange={(e) => setAnnouncementEnabled(e.target.checked)}
                className="accent-ink w-4 h-4"
              />
              Enable Top Announcement Bar
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={newsletterEnabled}
                onChange={(e) => setNewsletterEnabled(e.target.checked)}
                className="accent-ink w-4 h-4"
              />
              Enable Newsletter Signup Section
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="editorial-label">Announcement Text</label>
              <input
                type="text"
                value={announcementText}
                onChange={(e) => setAnnouncementText(e.target.value)}
                className="editorial-input text-xs"
              />
            </div>
            <div>
              <label className="editorial-label">Announcement Link (Optional)</label>
              <input
                type="text"
                value={announcementLink}
                onChange={(e) => setAnnouncementLink(e.target.value)}
                className="editorial-input text-xs"
                placeholder="/shop"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Size Guide & Footer Links */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="border border-hairline bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <h2 className="font-display text-2xl font-medium">Size Guide Chart</h2>
            <button
              type="button"
              onClick={() =>
                setSizeGuide([...sizeGuide, { size: '', chest: '', waist: '', hips: '', length: '' }])
              }
              className="btn-secondary py-1.5 px-3 text-[11px]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Row
            </button>
          </div>
          <div className="space-y-2">
            {sizeGuide.map((row, idx) => (
              <div key={idx} className="grid grid-cols-6 gap-2 items-center">
                <input
                  placeholder="Size"
                  value={row.size}
                  onChange={(e) => {
                    const copy = [...sizeGuide];
                    copy[idx] = { ...row, size: e.target.value };
                    setSizeGuide(copy);
                  }}
                  className="editorial-input py-1.5 px-2 text-xs"
                />
                <input
                  placeholder="Chest"
                  value={row.chest || ''}
                  onChange={(e) => {
                    const copy = [...sizeGuide];
                    copy[idx] = { ...row, chest: e.target.value };
                    setSizeGuide(copy);
                  }}
                  className="editorial-input py-1.5 px-2 text-xs"
                />
                <input
                  placeholder="Waist"
                  value={row.waist || ''}
                  onChange={(e) => {
                    const copy = [...sizeGuide];
                    copy[idx] = { ...row, waist: e.target.value };
                    setSizeGuide(copy);
                  }}
                  className="editorial-input py-1.5 px-2 text-xs"
                />
                <input
                  placeholder="Hips"
                  value={row.hips || ''}
                  onChange={(e) => {
                    const copy = [...sizeGuide];
                    copy[idx] = { ...row, hips: e.target.value };
                    setSizeGuide(copy);
                  }}
                  className="editorial-input py-1.5 px-2 text-xs"
                />
                <input
                  placeholder="Length"
                  value={row.length || ''}
                  onChange={(e) => {
                    const copy = [...sizeGuide];
                    copy[idx] = { ...row, length: e.target.value };
                    setSizeGuide(copy);
                  }}
                  className="editorial-input py-1.5 px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setSizeGuide(sizeGuide.filter((_, i) => i !== idx))}
                  className="p-1.5 text-muted hover:text-red-700 justify-self-end"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>

        <section className="border border-hairline bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-hairline pb-3">
            <h2 className="font-display text-2xl font-medium">Custom Footer Links</h2>
            <button
              type="button"
              onClick={() => setFooterLinks([...footerLinks, { label: '', url: '' }])}
              className="btn-secondary py-1.5 px-3 text-[11px]"
            >
              <Plus className="w-3.5 h-3.5" /> Add Link
            </button>
          </div>
          <div className="space-y-2">
            {footerLinks.map((link, idx) => (
              <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                <input
                  placeholder="Label"
                  value={link.label}
                  onChange={(e) => {
                    const copy = [...footerLinks];
                    copy[idx] = { ...link, label: e.target.value };
                    setFooterLinks(copy);
                  }}
                  className="col-span-5 editorial-input py-1.5 px-2 text-xs"
                />
                <input
                  placeholder="/shop or https://..."
                  value={link.url}
                  onChange={(e) => {
                    const copy = [...footerLinks];
                    copy[idx] = { ...link, url: e.target.value };
                    setFooterLinks(copy);
                  }}
                  className="col-span-6 editorial-input py-1.5 px-2 text-xs"
                />
                <button
                  type="button"
                  onClick={() => setFooterLinks(footerLinks.filter((_, i) => i !== idx))}
                  className="col-span-1 p-1.5 text-muted hover:text-red-700 justify-self-end"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Policies */}
      <section className="border border-hairline bg-white p-6 space-y-4">
        <h2 className="font-display text-2xl font-medium border-b border-hairline pb-3">
          Store Policies
        </h2>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <div>
            <label className="editorial-label">Return &amp; Exchange Policy</label>
            <textarea
              rows={5}
              value={returnPolicy}
              onChange={(e) => setReturnPolicy(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
          <div>
            <label className="editorial-label">Privacy Policy</label>
            <textarea
              rows={5}
              value={privacyPolicy}
              onChange={(e) => setPrivacyPolicy(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
          <div>
            <label className="editorial-label">Terms &amp; Conditions</label>
            <textarea
              rows={5}
              value={terms}
              onChange={(e) => setTerms(e.target.value)}
              className="editorial-input text-xs"
            />
          </div>
        </div>
      </section>

      <div className="flex justify-end">
        <button type="submit" disabled={saving} className="btn-primary py-3.5 px-8">
          <Save className="w-4 h-4" />
          {saving ? 'Saving Settings...' : 'Save All Settings'}
        </button>
      </div>
    </form>
  );
}
