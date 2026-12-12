-- =============================================================================
-- 002_rls_and_storage.sql — Row Level Security Policies & Storage Buckets
-- =============================================================================

-- Role verification helper (SECURITY DEFINER to avoid recursive RLS checks)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.user_roles
    WHERE user_id = auth.uid()
      AND role = 'admin'
  );
$$;

-- Enable RLS on EVERY table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.store_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.collections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.product_variants ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inventory_movements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.delivery_zones ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.discount_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.order_status_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.homepage_sections ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promotional_banners ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.newsletter_subscribers ENABLE ROW LEVEL SECURITY;

-- -----------------------------------------------------------------------------
-- Profiles & User Roles
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "profiles_select_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_select_own_or_admin" ON public.profiles
  FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "profiles_update_own_or_admin" ON public.profiles;
CREATE POLICY "profiles_update_own_or_admin" ON public.profiles
  FOR UPDATE USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "user_roles_select_own_or_admin" ON public.user_roles;
CREATE POLICY "user_roles_select_own_or_admin" ON public.user_roles
  FOR SELECT USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "user_roles_admin_manage" ON public.user_roles;
CREATE POLICY "user_roles_admin_manage" ON public.user_roles
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Store Settings (Public read, Admin-only write)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "store_settings_public_read" ON public.store_settings;
CREATE POLICY "store_settings_public_read" ON public.store_settings
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "store_settings_admin_write" ON public.store_settings;
CREATE POLICY "store_settings_admin_write" ON public.store_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Categories & Collections
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "categories_public_visible" ON public.categories;
CREATE POLICY "categories_public_visible" ON public.categories
  FOR SELECT USING (is_visible = true OR public.is_admin());

DROP POLICY IF EXISTS "categories_admin_manage" ON public.categories;
CREATE POLICY "categories_admin_manage" ON public.categories
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "collections_public_visible" ON public.collections;
CREATE POLICY "collections_public_visible" ON public.collections
  FOR SELECT USING (is_visible = true OR public.is_admin());

DROP POLICY IF EXISTS "collections_admin_manage" ON public.collections;
CREATE POLICY "collections_admin_manage" ON public.collections
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Products, Images, Variants
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "products_public_published" ON public.products;
CREATE POLICY "products_public_published" ON public.products
  FOR SELECT USING (status = 'published' OR public.is_admin());

DROP POLICY IF EXISTS "products_admin_manage" ON public.products;
CREATE POLICY "products_admin_manage" ON public.products
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "product_images_public_published" ON public.product_images;
CREATE POLICY "product_images_public_published" ON public.product_images
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.products p
      WHERE p.id = product_images.product_id AND p.status = 'published'
    )
  );

DROP POLICY IF EXISTS "product_images_admin_manage" ON public.product_images;
CREATE POLICY "product_images_admin_manage" ON public.product_images
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "product_variants_public_active" ON public.product_variants;
CREATE POLICY "product_variants_public_active" ON public.product_variants
  FOR SELECT USING (
    public.is_admin()
    OR (
      is_active = true
      AND EXISTS (
        SELECT 1 FROM public.products p
        WHERE p.id = product_variants.product_id AND p.status = 'published'
      )
    )
  );

DROP POLICY IF EXISTS "product_variants_admin_manage" ON public.product_variants;
CREATE POLICY "product_variants_admin_manage" ON public.product_variants
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Inventory Movements (Admin-only)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "inventory_movements_admin_only" ON public.inventory_movements;
CREATE POLICY "inventory_movements_admin_only" ON public.inventory_movements
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Customers (Admin-only; customers never browse other customer records)
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "customers_admin_or_self_read" ON public.customers;
CREATE POLICY "customers_admin_or_self_read" ON public.customers
  FOR SELECT USING (public.is_admin() OR (auth.uid() IS NOT NULL AND user_id = auth.uid()));

DROP POLICY IF EXISTS "customers_admin_manage" ON public.customers;
CREATE POLICY "customers_admin_manage" ON public.customers
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Delivery Zones & Discount Codes
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "delivery_zones_public_active" ON public.delivery_zones;
CREATE POLICY "delivery_zones_public_active" ON public.delivery_zones
  FOR SELECT USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "delivery_zones_admin_manage" ON public.delivery_zones;
CREATE POLICY "delivery_zones_admin_manage" ON public.delivery_zones
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Discount codes are NOT publicly listable (validated via RPC only)
DROP POLICY IF EXISTS "discount_codes_admin_only" ON public.discount_codes;
CREATE POLICY "discount_codes_admin_only" ON public.discount_codes
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Orders, Order Items, Order Status History
-- Guest orders are created via create_cod_order() and tracked via track_order()
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "orders_admin_or_owner_select" ON public.orders;
CREATE POLICY "orders_admin_or_owner_select" ON public.orders
  FOR SELECT USING (public.is_admin() OR (auth.uid() IS NOT NULL AND user_id = auth.uid()));

DROP POLICY IF EXISTS "orders_admin_manage" ON public.orders;
CREATE POLICY "orders_admin_manage" ON public.orders
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_items_admin_or_owner_select" ON public.order_items;
CREATE POLICY "order_items_admin_or_owner_select" ON public.order_items
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_items.order_id AND auth.uid() IS NOT NULL AND o.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_items_admin_manage" ON public.order_items;
CREATE POLICY "order_items_admin_manage" ON public.order_items
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "order_status_history_admin_or_owner_select" ON public.order_status_history;
CREATE POLICY "order_status_history_admin_or_owner_select" ON public.order_status_history
  FOR SELECT USING (
    public.is_admin()
    OR EXISTS (
      SELECT 1 FROM public.orders o
      WHERE o.id = order_status_history.order_id AND auth.uid() IS NOT NULL AND o.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "order_status_history_admin_manage" ON public.order_status_history;
CREATE POLICY "order_status_history_admin_manage" ON public.order_status_history
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- Homepage Sections, Promotional Banners, Newsletter Subscribers
-- -----------------------------------------------------------------------------
DROP POLICY IF EXISTS "homepage_sections_public_enabled" ON public.homepage_sections;
CREATE POLICY "homepage_sections_public_enabled" ON public.homepage_sections
  FOR SELECT USING (is_enabled = true OR public.is_admin());

DROP POLICY IF EXISTS "homepage_sections_admin_manage" ON public.homepage_sections;
CREATE POLICY "homepage_sections_admin_manage" ON public.homepage_sections
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "promotional_banners_public_enabled" ON public.promotional_banners;
CREATE POLICY "promotional_banners_public_enabled" ON public.promotional_banners
  FOR SELECT USING (
    public.is_admin()
    OR (
      is_enabled = true
      AND (starts_at IS NULL OR starts_at <= NOW())
      AND (expires_at IS NULL OR expires_at >= NOW())
    )
  );

DROP POLICY IF EXISTS "promotional_banners_admin_manage" ON public.promotional_banners;
CREATE POLICY "promotional_banners_admin_manage" ON public.promotional_banners
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "newsletter_public_insert" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_public_insert" ON public.newsletter_subscribers
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "newsletter_admin_read_delete" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_admin_read_delete" ON public.newsletter_subscribers
  FOR SELECT USING (public.is_admin());

DROP POLICY IF EXISTS "newsletter_admin_delete" ON public.newsletter_subscribers;
CREATE POLICY "newsletter_admin_delete" ON public.newsletter_subscribers
  FOR DELETE USING (public.is_admin());

-- -----------------------------------------------------------------------------
-- Storage Bucket: store-media (Public read, Admin-only upload/modify/delete)
-- -----------------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'store-media',
  'store-media',
  true,
  10485760,
  ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/svg+xml',
    'model/gltf-binary',
    'application/octet-stream'
  ]
)
ON CONFLICT (id) DO UPDATE SET
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "store_media_public_read" ON storage.objects;
CREATE POLICY "store_media_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'store-media');

DROP POLICY IF EXISTS "store_media_admin_insert" ON storage.objects;
CREATE POLICY "store_media_admin_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'store-media' AND public.is_admin());

DROP POLICY IF EXISTS "store_media_admin_update" ON storage.objects;
CREATE POLICY "store_media_admin_update" ON storage.objects
  FOR UPDATE USING (bucket_id = 'store-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'store-media' AND public.is_admin());

DROP POLICY IF EXISTS "store_media_admin_delete" ON storage.objects;
CREATE POLICY "store_media_admin_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'store-media' AND public.is_admin());
