import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Compass, Layers, Sparkles } from 'lucide-react';
import { useStore } from '@/context/StoreContext';
import { useToast } from '@/context/ToastContext';
import { fetchHomepageBundle, subscribeNewsletter } from '@/services/storefrontService';
import type {
  Category,
  Collection,
  Hero3DAsset,
  HomepageSection,
  Product,
  PromotionalBanner,
  WorldSceneConfig,
} from '@/types/database';
import { ProductCard } from '@/components/storefront/ProductCard';
import { EmptyState } from '@/components/ui/EmptyState';

const VirtualBoutiqueWorld = lazy(
  () => import('@/components/three/world/VirtualBoutiqueWorld')
);

function PromoBannerStrip({ banner }: { banner: PromotionalBanner }) {
  return (
    <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-14">
      <div className="relative border border-hairline bg-linen overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        <div className="lg:col-span-7 p-8 sm:p-12 lg:p-16 flex flex-col justify-center">
          {banner.badge_text && (
            <span className="text-[10px] uppercase tracking-widecaps text-accent font-medium mb-3">
              {banner.badge_text}
            </span>
          )}
          <h2 className="font-display text-3xl sm:text-4xl font-medium text-ink leading-tight">
            {banner.title}
          </h2>
          {banner.subtitle && (
            <p className="text-sm text-muted mt-3 max-w-xl leading-relaxed">{banner.subtitle}</p>
          )}
          {banner.cta_text && banner.cta_link && (
            <div className="mt-7">
              <Link to={banner.cta_link} className="btn-primary">
                {banner.cta_text}
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>
          )}
        </div>
        {banner.image_url && (
          <div className="lg:col-span-5 min-h-[260px] lg:min-h-[340px]">
            <img
              src={banner.image_url}
              alt={banner.title}
              loading="lazy"
              className="w-full h-full object-cover"
            />
          </div>
        )}
      </div>
    </section>
  );
}

export function HomePage() {
  const { settings, currencySymbol } = useStore();
  const { notify } = useToast();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editorialMode, setEditorialMode] = useState(false);

  const [sections, setSections] = useState<HomepageSection[]>([]);
  const [banners, setBanners] = useState<PromotionalBanner[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [collections, setCollections] = useState<Collection[]>([]);
  const [allProducts, setAllProducts] = useState<Product[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [newArrivals, setNewArrivals] = useState<Product[]>([]);
  const [bestSellers, setBestSellers] = useState<Product[]>([]);
  const [publishedHero, setPublishedHero] = useState<Hero3DAsset | null>(null);
  const [worldConfig, setWorldConfig] = useState<WorldSceneConfig | null>(null);

  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  useEffect(() => {
    let active = true;
    fetchHomepageBundle()
      .then((bundle) => {
        if (!active) return;
        setSections(bundle.sections);
        setBanners(bundle.banners);
        setCategories(bundle.categories);
        setCollections(bundle.collections);
        setAllProducts(bundle.allProducts);
        setFeaturedProducts(bundle.featuredProducts);
        setNewArrivals(bundle.newArrivals);
        setBestSellers(bundle.bestSellers);
        setPublishedHero(bundle.publishedHero);
        setWorldConfig(bundle.worldConfig);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load storefront.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubscribeNewsletter = async (email: string) => {
    try {
      await subscribeNewsletter(email);
      notify('Subscribed to private dispatch updates.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Subscription failed.', 'error');
      throw err;
    }
  };

  const handleEditorialNewsletterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      await handleSubscribeNewsletter(newsletterEmail);
      setNewsletterEmail('');
    } finally {
      setSubscribing(false);
    }
  };

  const heroSection = sections.find((s) => s.section_type === 'hero');
  const nonHeroSections = sections.filter((s) => s.section_type !== 'hero');
  const heroBelowBanners = banners.filter((b) => b.placement === 'hero_below');
  const midPageBanners = banners.filter((b) => b.placement === 'mid_page');
  const preFooterBanners = banners.filter((b) => b.placement === 'pre_footer');

  const hasAnyCatalogData =
    allProducts.length > 0 ||
    featuredProducts.length > 0 ||
    newArrivals.length > 0 ||
    bestSellers.length > 0 ||
    categories.length > 0 ||
    collections.length > 0;

  const renderSection = (section: HomepageSection) => {
    switch (section.section_type) {
      case 'brand_intro':
        if (!section.title && !section.description) return null;
        return (
          <section key={section.id} className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-20 text-center">
            {section.subtitle && (
              <p className="text-[11px] uppercase tracking-widecaps text-muted mb-3">
                {section.subtitle}
              </p>
            )}
            {section.title && (
              <h2 className="font-display text-3xl sm:text-5xl font-medium text-ink leading-tight">
                {section.title}
              </h2>
            )}
            {section.description && (
              <p className="text-sm sm:text-base text-muted mt-5 leading-relaxed max-w-2xl mx-auto">
                {section.description}
              </p>
            )}
            {section.cta_text && section.cta_link && (
              <div className="mt-8">
                <Link to={section.cta_link} className="btn-secondary">
                  {section.cta_text}
                </Link>
              </div>
            )}
          </section>
        );

      case 'featured_collections': {
        const list =
          collections.filter((c) => c.is_featured).length > 0
            ? collections.filter((c) => c.is_featured)
            : collections;
        if (list.length === 0) return null;
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10 border-b border-hairline pb-4">
              <div>
                {section.subtitle && (
                  <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
                    {section.subtitle}
                  </p>
                )}
                <h2 className="font-display text-3xl sm:text-4xl font-medium">
                  {section.title || 'Featured Collections'}
                </h2>
              </div>
              <Link
                to={section.cta_link || '/shop'}
                className="text-[11px] uppercase tracking-editorial text-ink hover:text-muted inline-flex items-center gap-1.5"
              >
                {section.cta_text || 'View All'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {list.slice(0, 3).map((col) => (
                <Link
                  key={col.id}
                  to={`/shop?collection=${encodeURIComponent(col.slug)}`}
                  className="group block border border-hairline bg-white overflow-hidden"
                >
                  <div className="aspect-[4/5] bg-linen overflow-hidden">
                    {col.image_url ? (
                      <img
                        src={col.image_url}
                        alt={col.name}
                        loading="lazy"
                        className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                        {col.name}
                      </div>
                    )}
                  </div>
                  <div className="p-5 flex items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-2xl font-medium">{col.name}</h3>
                      {col.description && (
                        <p className="text-xs text-muted mt-1 line-clamp-2">{col.description}</p>
                      )}
                    </div>
                    <ArrowRight className="w-4 h-4 shrink-0 text-muted group-hover:translate-x-1 transition-transform" />
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      }

      case 'categories': {
        if (categories.length === 0) return null;
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10 border-b border-hairline pb-4">
              <div>
                {section.subtitle && (
                  <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
                    {section.subtitle}
                  </p>
                )}
                <h2 className="font-display text-3xl sm:text-4xl font-medium">
                  {section.title || 'Categories'}
                </h2>
              </div>
              <Link
                to="/shop"
                className="text-[11px] uppercase tracking-editorial text-ink hover:text-muted inline-flex items-center gap-1.5"
              >
                Browse Catalog
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-5">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/shop?category=${encodeURIComponent(cat.slug)}`}
                  className="group relative aspect-[3/4] border border-hairline bg-linen overflow-hidden block"
                >
                  {cat.image_url ? (
                    <img
                      src={cat.image_url}
                      alt={cat.name}
                      loading="lazy"
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="w-full h-full bg-stone/50" />
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-ink/70 via-ink/10 to-transparent" />
                  <div className="absolute inset-x-0 bottom-0 p-5 text-canvas">
                    <h3 className="font-display text-2xl font-medium">{cat.name}</h3>
                    <span className="text-[10px] uppercase tracking-editorial opacity-85 inline-flex items-center gap-1 mt-1">
                      Explore <ArrowRight className="w-3 h-3" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          </section>
        );
      }

      case 'new_arrivals':
      case 'best_sellers':
      case 'featured_products': {
        const list =
          section.section_type === 'new_arrivals'
            ? newArrivals
            : section.section_type === 'best_sellers'
            ? bestSellers
            : featuredProducts;
        if (list.length === 0) return null;
        const defaultTitle =
          section.section_type === 'new_arrivals'
            ? 'New Arrivals'
            : section.section_type === 'best_sellers'
            ? 'Best Sellers'
            : 'Featured Pieces';

        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="flex flex-wrap items-end justify-between gap-4 mb-10 border-b border-hairline pb-4">
              <div>
                {section.subtitle && (
                  <p className="text-[10px] uppercase tracking-widecaps text-muted mb-1">
                    {section.subtitle}
                  </p>
                )}
                <h2 className="font-display text-3xl sm:text-4xl font-medium">
                  {section.title || defaultTitle}
                </h2>
              </div>
              <Link
                to={section.cta_link || '/shop'}
                className="text-[11px] uppercase tracking-editorial text-ink hover:text-muted inline-flex items-center gap-1.5"
              >
                {section.cta_text || 'Shop All'}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            </div>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
              {list.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </section>
        );
      }

      case 'promo_banner':
      case 'brand_story':
      case 'custom_editorial': {
        if (!section.title && !section.description && !section.image_url) return null;
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="grid grid-cols-1 lg:grid-cols-12 border border-hairline bg-white">
              {section.image_url && (
                <div className="lg:col-span-6 min-h-[320px] lg:min-h-[460px] bg-linen">
                  <img
                    src={section.image_url}
                    alt={section.title || 'Editorial'}
                    loading="lazy"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div
                className={`${
                  section.image_url ? 'lg:col-span-6' : 'lg:col-span-12'
                } p-8 sm:p-12 lg:p-16 flex flex-col justify-center`}
              >
                {section.subtitle && (
                  <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium mb-3">
                    {section.subtitle}
                  </p>
                )}
                {section.title && (
                  <h2 className="font-display text-3xl sm:text-4xl font-medium leading-tight">
                    {section.title}
                  </h2>
                )}
                {section.description && (
                  <p className="text-sm text-muted mt-4 leading-relaxed whitespace-pre-line">
                    {section.description}
                  </p>
                )}
                {section.cta_text && section.cta_link && (
                  <div className="mt-8 flex flex-wrap gap-3">
                    <Link to={section.cta_link} className="btn-primary">
                      {section.cta_text}
                    </Link>
                    {section.secondary_cta_text && section.secondary_cta_link && (
                      <Link to={section.secondary_cta_link} className="btn-secondary">
                        {section.secondary_cta_text}
                      </Link>
                    )}
                  </div>
                )}
              </div>
            </div>
          </section>
        );
      }

      case 'newsletter': {
        if (!settings?.newsletter_enabled && !section.is_enabled) return null;
        return (
          <section key={section.id} className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
            <div className="border border-hairline bg-linen/80 px-6 py-14 sm:px-12 text-center max-w-3xl mx-auto">
              {section.subtitle && (
                <p className="text-[10px] uppercase tracking-widecaps text-muted mb-2">
                  {section.subtitle}
                </p>
              )}
              <h2 className="font-display text-3xl font-medium">
                {section.title || 'Private Dispatch'}
              </h2>
              {section.description && (
                <p className="text-sm text-muted mt-2 max-w-md mx-auto">{section.description}</p>
              )}
              <form
                onSubmit={handleEditorialNewsletterSubmit}
                className="mt-7 flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto"
              >
                <input
                  type="email"
                  required
                  value={newsletterEmail}
                  onChange={(e) => setNewsletterEmail(e.target.value)}
                  placeholder="Enter your email address"
                  aria-label="Email address for newsletter"
                  className="editorial-input flex-1"
                />
                <button type="submit" disabled={subscribing} className="btn-primary shrink-0">
                  {subscribing ? 'Joining...' : section.cta_text || 'Subscribe'}
                </button>
              </form>
            </div>
          </section>
        );
      }

      default:
        return null;
    }
  };

  return (
    <div className="animate-editorial-in">
      {/* PRIMARY EXPERIENCE: Full-Viewport Connected Scroll-Driven 3D Virtual Fashion Boutique */}
      {!editorialMode ? (
        <Suspense
          fallback={
            <div className="w-full h-[calc(100dvh-5rem)] bg-linen flex flex-col items-center justify-center px-6 text-center">
              <p className="text-[10px] uppercase tracking-widecaps text-accent mb-2">
                Virtual Flagship Boutique
              </p>
              <p className="font-display text-3xl text-ink">Opening 3D Fashion World...</p>
            </div>
          }
        >
          <VirtualBoutiqueWorld
            settings={settings}
            currencySymbol={currencySymbol}
            sections={sections}
            banners={banners}
            categories={categories}
            collections={collections}
            allProducts={allProducts}
            featuredProducts={featuredProducts}
            publishedHero={publishedHero}
            worldConfig={worldConfig}
            onSwitchToEditorialMode={() => setEditorialMode(true)}
            onSubscribeNewsletter={handleSubscribeNewsletter}
          />
        </Suspense>
      ) : (
        /* ADAPTIVE ACCESSIBLE 2D EDITORIAL MODE (One-click switch back to 3D Boutique) */
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-8">
          <div className="border border-hairline bg-linen/70 p-8 sm:p-12 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium">
                {worldConfig?.entrance_subtitle || heroSection?.subtitle || 'Adaptive Editorial View'}
              </p>
              <h1 className="font-display text-4xl sm:text-5xl font-medium text-ink leading-tight">
                {worldConfig?.entrance_headline ||
                  heroSection?.title ||
                  settings?.brand_name ||
                  'Flagship Fashion Storefront'}
              </h1>
              {(heroSection?.description || settings?.brand_description) && (
                <p className="text-sm text-muted leading-relaxed">
                  {heroSection?.description || settings?.brand_description}
                </p>
              )}
            </div>
            <div className="flex flex-wrap gap-3 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setEditorialMode(false);
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="btn-primary"
              >
                <Compass className="w-4 h-4" />
                Enter 3D Virtual Boutique
              </button>
              <Link to="/shop" className="btn-secondary">
                Browse Catalog
              </Link>
            </div>
          </div>
        </section>
      )}

      {error && (
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 my-6">
          <div className="border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-900">
            {error}
          </div>
        </div>
      )}

      {/* Seamless Catalog & Editorial Directory below the 3D Journey (100% Real DB Data) */}
      <div className="bg-canvas border-t border-hairline">
        {heroBelowBanners.map((b) => (
          <PromoBannerStrip key={b.id} banner={b} />
        ))}

        {nonHeroSections.length > 0 ? (
          nonHeroSections.map((section, idx) => (
            <React.Fragment key={section.id}>
              {renderSection(section)}
              {idx === 1 && midPageBanners.map((b) => <PromoBannerStrip key={b.id} banner={b} />)}
            </React.Fragment>
          ))
        ) : (
          <>
            {collections.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="flex items-end justify-between mb-8 border-b border-hairline pb-4">
                  <h2 className="font-display text-3xl font-medium">Collections</h2>
                  <Link to="/shop" className="text-[11px] uppercase tracking-editorial hover:underline">
                    View All
                  </Link>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  {collections.slice(0, 3).map((col) => (
                    <Link
                      key={col.id}
                      to={`/shop?collection=${encodeURIComponent(col.slug)}`}
                      className="border border-hairline bg-white p-6 hover:border-ink transition-colors"
                    >
                      <h3 className="font-display text-2xl">{col.name}</h3>
                      {col.description && <p className="text-xs text-muted mt-2">{col.description}</p>}
                    </Link>
                  ))}
                </div>
              </section>
            )}

            {featuredProducts.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="flex items-end justify-between mb-8 border-b border-hairline pb-4">
                  <h2 className="font-display text-3xl font-medium">Featured Pieces</h2>
                  <Link to="/shop" className="text-[11px] uppercase tracking-editorial hover:underline">
                    Shop All
                  </Link>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
                  {featuredProducts.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            )}

            {newArrivals.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="flex items-end justify-between mb-8 border-b border-hairline pb-4">
                  <h2 className="font-display text-3xl font-medium">New Arrivals</h2>
                  <Link to="/shop" className="text-[11px] uppercase tracking-editorial hover:underline">
                    Shop All
                  </Link>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
                  {newArrivals.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            )}

            {bestSellers.length > 0 && (
              <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
                <div className="flex items-end justify-between mb-8 border-b border-hairline pb-4">
                  <h2 className="font-display text-3xl font-medium">Best Sellers</h2>
                  <Link to="/shop" className="text-[11px] uppercase tracking-editorial hover:underline">
                    Shop All
                  </Link>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-x-5 gap-y-10">
                  {bestSellers.map((p) => (
                    <ProductCard key={p.id} product={p} />
                  ))}
                </div>
              </section>
            )}

            {midPageBanners.map((b) => (
              <PromoBannerStrip key={b.id} banner={b} />
            ))}
          </>
        )}

        {preFooterBanners.map((b) => (
          <PromoBannerStrip key={b.id} banner={b} />
        ))}

        {/* Honest First-Run Empty State (Zero Hardcoded Fake Products) */}
        {!loading && !hasAnyCatalogData && nonHeroSections.length === 0 && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
            <EmptyState
              icon={<Layers className="w-8 h-8" />}
              title="No products have been added yet."
              description="Your 3D virtual fashion boutique is live and ready. Sign in to the Admin Dashboard to publish your first garments, configure collections, generate an AI 3D Hero from your campaign photography, and customize your 3D world."
              actionLabel="Open Admin Dashboard"
              actionTo="/admin/login"
            />
          </section>
        )}

        {settings?.newsletter_enabled &&
          !nonHeroSections.some((s) => s.section_type === 'newsletter') && (
            <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
              <div className="border border-hairline bg-linen/80 px-6 py-12 text-center max-w-2xl mx-auto">
                <Sparkles className="w-5 h-5 mx-auto text-muted mb-3" />
                <h2 className="font-display text-3xl font-medium">Newsletter</h2>
                <p className="text-xs text-muted mt-2">
                  Receive updates on new collections and seasonal releases.
                </p>
                <form
                  onSubmit={handleEditorialNewsletterSubmit}
                  className="mt-6 flex flex-col sm:flex-row gap-2.5 max-w-md mx-auto"
                >
                  <input
                    type="email"
                    required
                    value={newsletterEmail}
                    onChange={(e) => setNewsletterEmail(e.target.value)}
                    placeholder="Email address"
                    className="editorial-input flex-1"
                  />
                  <button type="submit" disabled={subscribing} className="btn-primary shrink-0">
                    {subscribing ? 'Joining...' : 'Subscribe'}
                  </button>
                </form>
              </div>
            </section>
          )}
      </div>
    </div>
  );
}
