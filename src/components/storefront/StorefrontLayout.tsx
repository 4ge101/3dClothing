import { useState } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { Menu, PackageSearch, Search, ShoppingBag, X } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { useCart } from '@/context/CartContext';
import { SetupBanner } from '@/components/ui/SetupBanner';
import { CartDrawer } from './CartDrawer';

export function StorefrontLayout() {
  const { settings } = useStore();
  const { totalItems, setDrawerOpen } = useCart();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();

  const brandName = settings?.brand_name?.trim() || 'STOREFRONT';
  const socialEntries = Object.entries(settings?.social_links || {}).filter(
    ([, url]) => typeof url === 'string' && url.trim().length > 0
  );
  const footerLinks = Array.isArray(settings?.footer_links) ? settings.footer_links : [];

  const navItems = [
    { label: '3D Boutique', to: '/' },
    { label: 'Shop', to: '/shop' },
    { label: 'Track Order', to: '/track-order' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-canvas text-ink">
      <SetupBanner />

      {/* Dynamic Announcement Bar */}
      {settings?.announcement_enabled && settings.announcement_text?.trim() && (
        <div className="bg-ink text-canvas px-4 py-2 text-center text-[11px] uppercase tracking-editorial">
          {settings.announcement_link ? (
            <Link to={settings.announcement_link} className="hover:underline">
              {settings.announcement_text}
            </Link>
          ) : (
            <span>{settings.announcement_text}</span>
          )}
        </div>
      )}

      {/* Editorial Sticky Header */}
      <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-sm border-b border-hairline">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 lg:h-20 flex items-center justify-between gap-4">
          {/* Left: Mobile Menu + Nav */}
          <div className="flex items-center gap-6">
            <button
              type="button"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              className="lg:hidden p-1.5 text-ink"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-7">
              {navItems.map((item) => {
                const active = location.pathname === item.to;
                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`text-[11px] uppercase tracking-editorial transition-colors ${
                      active ? 'text-ink font-semibold underline underline-offset-8' : 'text-muted hover:text-ink'
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Center: Dynamic Brand Logo or Wordmark */}
          <Link to="/" className="flex items-center gap-2.5 shrink-0">
            {settings?.logo_url ? (
              <img
                src={settings.logo_url}
                alt={brandName}
                className="h-8 lg:h-10 w-auto object-contain"
              />
            ) : (
              <span className="font-display text-xl lg:text-2xl tracking-widecaps uppercase font-medium">
                {brandName}
              </span>
            )}
          </Link>

          {/* Right: Search, Track, Bag */}
          <div className="flex items-center gap-3 sm:gap-5">
            <Link
              to="/shop"
              aria-label="Search catalog"
              className="p-1.5 text-ink hover:text-muted transition-colors"
            >
              <Search className="w-[18px] h-[18px]" />
            </Link>
            <Link
              to="/track-order"
              aria-label="Track order"
              className="hidden sm:inline-flex p-1.5 text-ink hover:text-muted transition-colors"
            >
              <PackageSearch className="w-[18px] h-[18px]" />
            </Link>
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label={`Open shopping bag, ${totalItems} items`}
              className="relative inline-flex items-center gap-1.5 p-1.5 text-ink hover:text-muted transition-colors"
            >
              <ShoppingBag className="w-[18px] h-[18px]" />
              <span className="text-[11px] font-medium tabular-nums">{totalItems}</span>
            </button>
          </div>
        </div>

        {/* Mobile Dropdown Navigation */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-hairline bg-canvas px-6 py-4 space-y-3"
          >
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenuOpen(false)}
                className="block py-1.5 text-xs uppercase tracking-editorial text-ink"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Dynamic Footer */}
      <footer className={`border-t border-hairline bg-linen/70 ${location.pathname === '/' ? 'mt-0' : 'mt-20'}`}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          <div className="space-y-3">
            {settings?.logo_url ? (
              <img src={settings.logo_url} alt={brandName} className="h-8 w-auto object-contain" />
            ) : (
              <p className="font-display text-xl tracking-widecaps uppercase">{brandName}</p>
            )}
            {settings?.brand_description && (
              <p className="text-xs text-muted leading-relaxed">{settings.brand_description}</p>
            )}
            <p className="text-[11px] uppercase tracking-editorial text-muted pt-1">
              Cash on Delivery Available
            </p>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-4">
              Navigation
            </h2>
            <ul className="space-y-2.5 text-xs text-muted">
              <li>
                <Link to="/shop" className="hover:text-ink transition-colors">
                  Shop All
                </Link>
              </li>
              <li>
                <Link to="/track-order" className="hover:text-ink transition-colors">
                  Track Your Order
                </Link>
              </li>
              <li>
                <Link to="/cart" className="hover:text-ink transition-colors">
                  Shopping Bag
                </Link>
              </li>
              {footerLinks.map((link, idx) => (
                <li key={`${link.label}-${idx}`}>
                  {link.url.startsWith('http') ? (
                    <a
                      href={link.url}
                      target="_blank"
                      rel="noreferrer"
                      className="hover:text-ink transition-colors"
                    >
                      {link.label}
                    </a>
                  ) : (
                    <Link to={link.url} className="hover:text-ink transition-colors">
                      {link.label}
                    </Link>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-4">
              Client Care &amp; Policies
            </h2>
            <ul className="space-y-2.5 text-xs text-muted">
              <li>
                <Link to="/policies/return" className="hover:text-ink transition-colors">
                  Returns &amp; Exchanges
                </Link>
              </li>
              <li>
                <Link to="/policies/privacy" className="hover:text-ink transition-colors">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link to="/policies/terms" className="hover:text-ink transition-colors">
                  Terms &amp; Conditions
                </Link>
              </li>
            </ul>
          </div>

          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-editorial text-ink mb-4">
              Contact
            </h2>
            <div className="space-y-2 text-xs text-muted">
              {settings?.contact_email && (
                <p>
                  <a href={`mailto:${settings.contact_email}`} className="hover:text-ink">
                    {settings.contact_email}
                  </a>
                </p>
              )}
              {settings?.contact_phone && (
                <p>
                  <a href={`tel:${settings.contact_phone}`} className="hover:text-ink">
                    {settings.contact_phone}
                  </a>
                </p>
              )}
              {settings?.store_address && <p className="leading-relaxed">{settings.store_address}</p>}
              {!settings?.contact_email && !settings?.contact_phone && !settings?.store_address && (
                <p className="italic">Configure store contact information in Admin Settings.</p>
              )}
            </div>

            {socialEntries.length > 0 && (
              <div className="flex flex-wrap gap-3 mt-4">
                {socialEntries.map(([platform, url]) => (
                  <a
                    key={platform}
                    href={url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[11px] uppercase tracking-editorial text-ink hover:text-muted underline underline-offset-4"
                  >
                    {platform}
                  </a>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-hairline">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 flex flex-wrap items-center justify-between gap-3 text-[11px] text-muted">
            <p>
              &copy; {new Date().getFullYear()} {settings?.brand_name || 'Storefront'}. All rights
              reserved.
            </p>
            <Link to="/admin/login" className="hover:text-ink transition-colors">
              Admin Portal
            </Link>
          </div>
        </div>
      </footer>

      <CartDrawer />
    </div>
  );
}
