-- =============================================================================
-- ATELIER COMMERCE — COMPLETE SUPABASE MIGRATION BUNDLE (001 through 004)
-- Paste and run this single file in Supabase Dashboard -> SQL Editor
-- Safe to re-run (idempotent).
-- =============================================================================

-- =============================================================================
-- 001_schema.sql — Core Relational Database Architecture
-- Production 3D Clothing E-Commerce Platform + Admin Dashboard (COD Checkout)
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- -----------------------------------------------------------------------------
-- Enums
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.app_role AS ENUM ('admin', 'staff', 'customer');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.product_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.inventory_movement_type AS ENUM (
    'initial',
    'adjustment',
    'order_deduction',
    'order_cancellation',
    'order_return',
    'restock'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.order_status AS ENUM (
    'pending_confirmation',
    'confirmed',
    'processing',
    'shipped',
    'out_for_delivery',
    'delivered',
    'cancelled',
    'returned'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.payment_status AS ENUM ('unpaid', 'paid', 'refunded');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.discount_type AS ENUM ('percentage', 'fixed');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.homepage_section_type AS ENUM (
    'hero',
    'brand_intro',
    'featured_collections',
    'new_arrivals',
    'best_sellers',
    'categories',
    'featured_products',
    'promo_banner',
    'brand_story',
    'newsletter',
    'custom_editorial'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.banner_placement AS ENUM (
    'hero_below',
    'mid_page',
    'catalog_top',
    'pre_footer'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- Timestamp trigger helper
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- -----------------------------------------------------------------------------
-- 1. Profiles & User Roles
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL DEFAULT '',
  email TEXT,
  phone TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.user_roles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  role public.app_role NOT NULL DEFAULT 'customer',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, role)
);

CREATE INDEX IF NOT EXISTS idx_user_roles_user_id ON public.user_roles(user_id);

-- Automatically create profile when a new auth user signs up
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', '')
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_auth_user();

-- -----------------------------------------------------------------------------
-- 2. Store Settings (Single-row source of truth for brand & store config)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.store_settings (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  brand_name TEXT NOT NULL DEFAULT '',
  tagline TEXT NOT NULL DEFAULT '',
  logo_url TEXT,
  logo_storage_path TEXT,
  favicon_url TEXT,
  brand_description TEXT NOT NULL DEFAULT '',
  primary_color TEXT NOT NULL DEFAULT '#141413',
  accent_color TEXT NOT NULL DEFAULT '#7A5C43',
  surface_color TEXT NOT NULL DEFAULT '#F7F5F0',
  font_display TEXT NOT NULL DEFAULT 'Cormorant Garamond',
  font_body TEXT NOT NULL DEFAULT 'Inter',
  contact_email TEXT NOT NULL DEFAULT '',
  contact_phone TEXT NOT NULL DEFAULT '',
  store_address TEXT NOT NULL DEFAULT '',
  social_links JSONB NOT NULL DEFAULT '{}'::jsonb,
  currency_code TEXT NOT NULL DEFAULT 'NPR',
  currency_symbol TEXT NOT NULL DEFAULT 'Rs.',
  default_delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (default_delivery_fee >= 0),
  free_delivery_threshold NUMERIC(12,2) CHECK (free_delivery_threshold IS NULL OR free_delivery_threshold >= 0),
  low_stock_threshold INTEGER NOT NULL DEFAULT 5 CHECK (low_stock_threshold >= 0),
  announcement_enabled BOOLEAN NOT NULL DEFAULT false,
  announcement_text TEXT NOT NULL DEFAULT '',
  announcement_link TEXT NOT NULL DEFAULT '',
  return_policy TEXT NOT NULL DEFAULT '',
  privacy_policy TEXT NOT NULL DEFAULT '',
  terms_and_conditions TEXT NOT NULL DEFAULT '',
  delivery_info TEXT NOT NULL DEFAULT '',
  size_guide JSONB NOT NULL DEFAULT '[]'::jsonb,
  newsletter_enabled BOOLEAN NOT NULL DEFAULT false,
  footer_links JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Initialize empty structural singleton row (contains zero hardcoded business content)
INSERT INTO public.store_settings (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. Categories & Collections
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  storage_path TEXT,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_categories_visible_sort ON public.categories(is_visible, sort_order);

CREATE TABLE IF NOT EXISTS public.collections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  storage_path TEXT,
  is_visible BOOLEAN NOT NULL DEFAULT true,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_collections_visible_featured ON public.collections(is_visible, is_featured, sort_order);

-- -----------------------------------------------------------------------------
-- 4. Products, Product Images, Product Variants, Inventory Movements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  category_id UUID REFERENCES public.categories(id) ON DELETE SET NULL,
  collection_id UUID REFERENCES public.collections(id) ON DELETE SET NULL,
  regular_price NUMERIC(12,2) NOT NULL CHECK (regular_price >= 0),
  discounted_price NUMERIC(12,2) CHECK (discounted_price IS NULL OR (discounted_price >= 0 AND discounted_price < regular_price)),
  sku TEXT UNIQUE,
  fabric_details TEXT NOT NULL DEFAULT '',
  care_instructions TEXT NOT NULL DEFAULT '',
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_best_seller BOOLEAN NOT NULL DEFAULT false,
  is_new_arrival BOOLEAN NOT NULL DEFAULT false,
  status public.product_status NOT NULL DEFAULT 'draft',
  model_3d_url TEXT,
  model_3d_storage_path TEXT,
  seo_title TEXT NOT NULL DEFAULT '',
  seo_description TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_products_status ON public.products(status);
CREATE INDEX IF NOT EXISTS idx_products_category ON public.products(category_id);
CREATE INDEX IF NOT EXISTS idx_products_collection ON public.products(collection_id);
CREATE INDEX IF NOT EXISTS idx_products_flags ON public.products(status, is_featured, is_best_seller, is_new_arrival);
CREATE INDEX IF NOT EXISTS idx_products_created_at ON public.products(created_at DESC);

CREATE TABLE IF NOT EXISTS public.product_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  storage_path TEXT,
  alt_text TEXT NOT NULL DEFAULT '',
  is_primary BOOLEAN NOT NULL DEFAULT false,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_product_images_product ON public.product_images(product_id, is_primary DESC, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.product_variants (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id UUID NOT NULL REFERENCES public.products(id) ON DELETE CASCADE,
  size TEXT NOT NULL,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#141413',
  sku TEXT UNIQUE,
  price_override NUMERIC(12,2) CHECK (price_override IS NULL OR price_override >= 0),
  stock_quantity INTEGER NOT NULL DEFAULT 0 CHECK (stock_quantity >= 0),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (product_id, size, color_name)
);

CREATE INDEX IF NOT EXISTS idx_variants_product ON public.product_variants(product_id, is_active);
CREATE INDEX IF NOT EXISTS idx_variants_stock ON public.product_variants(stock_quantity);
CREATE INDEX IF NOT EXISTS idx_variants_size_color ON public.product_variants(size, color_name);

-- -----------------------------------------------------------------------------
-- 5. Customers, Delivery Zones, Discount Codes
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.customers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  full_name TEXT NOT NULL,
  phone TEXT NOT NULL UNIQUE,
  alt_phone TEXT,
  email TEXT,
  default_province TEXT NOT NULL DEFAULT '',
  default_district TEXT NOT NULL DEFAULT '',
  default_municipality TEXT NOT NULL DEFAULT '',
  default_ward TEXT NOT NULL DEFAULT '',
  default_street TEXT NOT NULL DEFAULT '',
  total_orders INTEGER NOT NULL DEFAULT 0 CHECK (total_orders >= 0),
  total_spent NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (total_spent >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_customers_phone ON public.customers(phone);
CREATE INDEX IF NOT EXISTS idx_customers_email ON public.customers(email);

CREATE TABLE IF NOT EXISTS public.delivery_zones (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  municipality TEXT NOT NULL DEFAULT '',
  delivery_fee NUMERIC(12,2) NOT NULL CHECK (delivery_fee >= 0),
  estimated_days TEXT NOT NULL DEFAULT '',
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (province, district, municipality)
);

CREATE INDEX IF NOT EXISTS idx_delivery_zones_lookup ON public.delivery_zones(is_active, province, district);

CREATE TABLE IF NOT EXISTS public.discount_codes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code TEXT NOT NULL UNIQUE,
  description TEXT NOT NULL DEFAULT '',
  discount_type public.discount_type NOT NULL DEFAULT 'percentage',
  discount_value NUMERIC(12,2) NOT NULL CHECK (discount_value > 0),
  min_order_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (min_order_amount >= 0),
  max_discount_amount NUMERIC(12,2) CHECK (max_discount_amount IS NULL OR max_discount_amount > 0),
  usage_limit INTEGER CHECK (usage_limit IS NULL OR usage_limit > 0),
  used_count INTEGER NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (discount_type <> 'percentage' OR discount_value <= 100)
);

CREATE INDEX IF NOT EXISTS idx_discount_codes_code ON public.discount_codes(UPPER(code));

-- -----------------------------------------------------------------------------
-- 6. Orders, Order Items, Order Status History, Inventory Movements
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  idempotency_key TEXT UNIQUE,
  customer_id UUID REFERENCES public.customers(id) ON DELETE SET NULL,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  alt_phone TEXT,
  email TEXT,
  province TEXT NOT NULL,
  district TEXT NOT NULL,
  municipality TEXT NOT NULL,
  ward_number TEXT NOT NULL,
  street_address TEXT NOT NULL,
  delivery_instructions TEXT NOT NULL DEFAULT '',
  subtotal NUMERIC(12,2) NOT NULL CHECK (subtotal >= 0),
  discount_code_id UUID REFERENCES public.discount_codes(id) ON DELETE SET NULL,
  discount_code TEXT,
  discount_amount NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (discount_amount >= 0),
  delivery_fee NUMERIC(12,2) NOT NULL DEFAULT 0 CHECK (delivery_fee >= 0),
  total_amount NUMERIC(12,2) NOT NULL CHECK (total_amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'COD' CHECK (payment_method = 'COD'),
  payment_status public.payment_status NOT NULL DEFAULT 'unpaid',
  order_status public.order_status NOT NULL DEFAULT 'pending_confirmation',
  inventory_restored BOOLEAN NOT NULL DEFAULT false,
  internal_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_orders_number ON public.orders(order_number);
CREATE INDEX IF NOT EXISTS idx_orders_phone ON public.orders(phone);
CREATE INDEX IF NOT EXISTS idx_orders_status ON public.orders(order_status);
CREATE INDEX IF NOT EXISTS idx_orders_created_at ON public.orders(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON public.orders(customer_id);

CREATE TABLE IF NOT EXISTS public.order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  product_slug TEXT NOT NULL DEFAULT '',
  product_image_url TEXT,
  sku TEXT,
  size TEXT NOT NULL,
  color_name TEXT NOT NULL,
  color_hex TEXT NOT NULL DEFAULT '#141413',
  unit_price NUMERIC(12,2) NOT NULL CHECK (unit_price >= 0),
  regular_price NUMERIC(12,2) NOT NULL CHECK (regular_price >= 0),
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  line_total NUMERIC(12,2) NOT NULL CHECK (line_total >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items(order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON public.order_items(product_id);

CREATE TABLE IF NOT EXISTS public.order_status_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  previous_status public.order_status,
  new_status public.order_status NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  changed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_order_status_history_order ON public.order_status_history(order_id, created_at ASC);

CREATE TABLE IF NOT EXISTS public.inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  variant_id UUID REFERENCES public.product_variants(id) ON DELETE SET NULL,
  product_id UUID REFERENCES public.products(id) ON DELETE SET NULL,
  order_id UUID REFERENCES public.orders(id) ON DELETE SET NULL,
  quantity_change INTEGER NOT NULL,
  previous_quantity INTEGER NOT NULL CHECK (previous_quantity >= 0),
  new_quantity INTEGER NOT NULL CHECK (new_quantity >= 0),
  movement_type public.inventory_movement_type NOT NULL,
  reason TEXT NOT NULL DEFAULT '',
  performed_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_inventory_movements_variant ON public.inventory_movements(variant_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_inventory_movements_created ON public.inventory_movements(created_at DESC);

-- -----------------------------------------------------------------------------
-- 7. Dynamic Homepage Sections, Promotional Banners, Newsletter Subscribers
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.homepage_sections (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  section_type public.homepage_section_type NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  subtitle TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  storage_path TEXT,
  cta_text TEXT NOT NULL DEFAULT '',
  cta_link TEXT NOT NULL DEFAULT '',
  secondary_cta_text TEXT NOT NULL DEFAULT '',
  secondary_cta_link TEXT NOT NULL DEFAULT '',
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  sort_order INTEGER NOT NULL DEFAULT 0,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_homepage_sections_order ON public.homepage_sections(is_enabled, sort_order ASC);

CREATE TABLE IF NOT EXISTS public.promotional_banners (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  subtitle TEXT NOT NULL DEFAULT '',
  badge_text TEXT NOT NULL DEFAULT '',
  image_url TEXT,
  storage_path TEXT,
  cta_text TEXT NOT NULL DEFAULT '',
  cta_link TEXT NOT NULL DEFAULT '',
  placement public.banner_placement NOT NULL DEFAULT 'mid_page',
  starts_at TIMESTAMPTZ,
  expires_at TIMESTAMPTZ,
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_promo_banners_active ON public.promotional_banners(is_enabled, placement, sort_order);

CREATE TABLE IF NOT EXISTS public.newsletter_subscribers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE CHECK (email ~* '^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$'),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- -----------------------------------------------------------------------------
-- Updated_at triggers
-- -----------------------------------------------------------------------------
DO $$
DECLARE
  t TEXT;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'profiles', 'store_settings', 'categories', 'collections',
    'products', 'product_variants', 'customers', 'delivery_zones',
    'discount_codes', 'orders', 'homepage_sections', 'promotional_banners'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', t, t);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();',
      t, t
    );
  END LOOP;
END $$;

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

-- =============================================================================
-- 003_functions_and_rpcs.sql — Trusted Server-Side Transactional RPCs
-- All prices, discounts, delivery fees, inventory locks, and status rules
-- are enforced inside PostgreSQL, never trusted from the client.
-- =============================================================================

-- Phone normalization helper (digits only)
CREATE OR REPLACE FUNCTION public.normalize_phone(p_phone TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT regexp_replace(COALESCE(p_phone, ''), '[^0-9]', '', 'g');
$$;

-- -----------------------------------------------------------------------------
-- 1. Delivery Fee Quote (Server-side calculation)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.calculate_delivery_quote(
  p_province TEXT,
  p_district TEXT,
  p_municipality TEXT DEFAULT '',
  p_subtotal NUMERIC DEFAULT 0
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_settings public.store_settings%ROWTYPE;
  v_zone public.delivery_zones%ROWTYPE;
  v_fee NUMERIC(12,2);
  v_estimated TEXT := '';
  v_free_applied BOOLEAN := false;
BEGIN
  SELECT * INTO v_settings FROM public.store_settings WHERE id = 1;
  v_fee := COALESCE(v_settings.default_delivery_fee, 0);

  -- Exact municipality match first, then district-wide fallback
  SELECT * INTO v_zone
  FROM public.delivery_zones
  WHERE is_active = true
    AND LOWER(TRIM(province)) = LOWER(TRIM(COALESCE(p_province, '')))
    AND LOWER(TRIM(district)) = LOWER(TRIM(COALESCE(p_district, '')))
    AND (
      LOWER(TRIM(municipality)) = LOWER(TRIM(COALESCE(p_municipality, '')))
      OR municipality = ''
    )
  ORDER BY CASE WHEN municipality <> '' THEN 0 ELSE 1 END
  LIMIT 1;

  IF FOUND THEN
    v_fee := v_zone.delivery_fee;
    v_estimated := COALESCE(v_zone.estimated_days, '');
  END IF;

  IF v_settings.free_delivery_threshold IS NOT NULL
     AND p_subtotal >= v_settings.free_delivery_threshold THEN
    v_fee := 0;
    v_free_applied := true;
  END IF;

  RETURN jsonb_build_object(
    'delivery_fee', v_fee,
    'estimated_days', v_estimated,
    'free_delivery_applied', v_free_applied,
    'free_delivery_threshold', v_settings.free_delivery_threshold
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 2. Discount Code Validation (Read-only quote, does not leak table)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.validate_discount_code(
  p_code TEXT,
  p_subtotal NUMERIC
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_dc public.discount_codes%ROWTYPE;
  v_discount NUMERIC(12,2) := 0;
BEGIN
  IF TRIM(COALESCE(p_code, '')) = '' THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Please enter a discount code.');
  END IF;

  SELECT * INTO v_dc
  FROM public.discount_codes
  WHERE UPPER(code) = UPPER(TRIM(p_code))
    AND is_active = true
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN jsonb_build_object('valid', false, 'message', 'Invalid or inactive discount code.');
  END IF;

  IF v_dc.starts_at IS NOT NULL AND v_dc.starts_at > NOW() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code is not active yet.');
  END IF;

  IF v_dc.expires_at IS NOT NULL AND v_dc.expires_at < NOW() THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code has expired.');
  END IF;

  IF v_dc.usage_limit IS NOT NULL AND v_dc.used_count >= v_dc.usage_limit THEN
    RETURN jsonb_build_object('valid', false, 'message', 'This discount code has reached its usage limit.');
  END IF;

  IF p_subtotal < v_dc.min_order_amount THEN
    RETURN jsonb_build_object(
      'valid', false,
      'message', format('Minimum order amount of %s is required.', v_dc.min_order_amount)
    );
  END IF;

  IF v_dc.discount_type = 'percentage' THEN
    v_discount := ROUND((p_subtotal * v_dc.discount_value) / 100.0, 2);
    IF v_dc.max_discount_amount IS NOT NULL AND v_discount > v_dc.max_discount_amount THEN
      v_discount := v_dc.max_discount_amount;
    END IF;
  ELSE
    v_discount := LEAST(v_dc.discount_value, p_subtotal);
  END IF;

  RETURN jsonb_build_object(
    'valid', true,
    'code', v_dc.code,
    'discount_type', v_dc.discount_type,
    'discount_value', v_dc.discount_value,
    'discount_amount', v_discount,
    'description', v_dc.description
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 3. Atomic Cash on Delivery Order Creation (Concurrency & Idempotency Safe)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.create_cod_order(
  p_idempotency_key TEXT,
  p_customer JSONB,
  p_items JSONB,
  p_discount_code TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.orders%ROWTYPE;
  v_existing_items JSONB;
  v_full_name TEXT;
  v_phone TEXT;
  v_norm_phone TEXT;
  v_alt_phone TEXT;
  v_email TEXT;
  v_province TEXT;
  v_district TEXT;
  v_municipality TEXT;
  v_ward TEXT;
  v_street TEXT;
  v_instructions TEXT;
  v_item RECORD;
  v_variant public.product_variants%ROWTYPE;
  v_product public.products%ROWTYPE;
  v_primary_img TEXT;
  v_unit_price NUMERIC(12,2);
  v_subtotal NUMERIC(12,2) := 0;
  v_discount_amount NUMERIC(12,2) := 0;
  v_discount_id UUID := NULL;
  v_discount_code_applied TEXT := NULL;
  v_dc public.discount_codes%ROWTYPE;
  v_delivery_quote JSONB;
  v_delivery_fee NUMERIC(12,2) := 0;
  v_total NUMERIC(12,2) := 0;
  v_customer_id UUID;
  v_order_id UUID;
  v_order_number TEXT;
  v_user_id UUID := auth.uid();
  v_created_items JSONB := '[]'::jsonb;
  v_item_count INTEGER := 0;
BEGIN
  -- 1. Idempotency protection against duplicate submissions
  IF NULLIF(TRIM(COALESCE(p_idempotency_key, '')), '') IS NOT NULL THEN
    SELECT * INTO v_existing
    FROM public.orders
    WHERE idempotency_key = TRIM(p_idempotency_key);

    IF FOUND THEN
      SELECT COALESCE(jsonb_agg(to_jsonb(oi)), '[]'::jsonb)
      INTO v_existing_items
      FROM public.order_items oi
      WHERE oi.order_id = v_existing.id;

      RETURN jsonb_build_object(
        'idempotent_replay', true,
        'order_id', v_existing.id,
        'order_number', v_existing.order_number,
        'order_status', v_existing.order_status,
        'payment_method', v_existing.payment_method,
        'payment_status', v_existing.payment_status,
        'subtotal', v_existing.subtotal,
        'discount_amount', v_existing.discount_amount,
        'delivery_fee', v_existing.delivery_fee,
        'total_amount', v_existing.total_amount,
        'customer_name', v_existing.customer_name,
        'phone', v_existing.phone,
        'created_at', v_existing.created_at,
        'items', v_existing_items
      );
    END IF;
  END IF;

  -- 2. Validate customer payload
  v_full_name := TRIM(COALESCE(p_customer->>'full_name', ''));
  v_phone := TRIM(COALESCE(p_customer->>'phone', ''));
  v_norm_phone := public.normalize_phone(v_phone);
  v_alt_phone := NULLIF(TRIM(COALESCE(p_customer->>'alt_phone', '')), '');
  v_email := NULLIF(TRIM(COALESCE(p_customer->>'email', '')), '');
  v_province := TRIM(COALESCE(p_customer->>'province', ''));
  v_district := TRIM(COALESCE(p_customer->>'district', ''));
  v_municipality := TRIM(COALESCE(p_customer->>'municipality', ''));
  v_ward := TRIM(COALESCE(p_customer->>'ward_number', ''));
  v_street := TRIM(COALESCE(p_customer->>'street_address', ''));
  v_instructions := TRIM(COALESCE(p_customer->>'delivery_instructions', ''));

  IF LENGTH(v_full_name) < 2 THEN
    RAISE EXCEPTION 'Customer full name is required.' USING ERRCODE = 'P0001';
  END IF;
  IF LENGTH(v_norm_phone) < 7 OR LENGTH(v_norm_phone) > 15 THEN
    RAISE EXCEPTION 'A valid phone number (7-15 digits) is required.' USING ERRCODE = 'P0001';
  END IF;
  IF v_province = '' OR v_district = '' OR v_municipality = '' OR v_ward = '' OR LENGTH(v_street) < 3 THEN
    RAISE EXCEPTION 'Complete delivery address (province, district, municipality, ward, and street) is required.' USING ERRCODE = 'P0001';
  END IF;

  IF p_items IS NULL OR jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'Your cart is empty.' USING ERRCODE = 'P0001';
  END IF;

  -- 3. Lock and validate all variants in deterministic UUID order (prevents deadlocks)
  CREATE TEMP TABLE IF NOT EXISTS _order_lines_stage (
    variant_id UUID,
    product_id UUID,
    product_name TEXT,
    product_slug TEXT,
    product_image_url TEXT,
    sku TEXT,
    size TEXT,
    color_name TEXT,
    color_hex TEXT,
    unit_price NUMERIC(12,2),
    regular_price NUMERIC(12,2),
    quantity INTEGER,
    line_total NUMERIC(12,2),
    prev_stock INTEGER
  ) ON COMMIT DROP;
  TRUNCATE _order_lines_stage;

  FOR v_item IN
    SELECT
      (elem->>'variant_id')::UUID AS variant_id,
      SUM((elem->>'quantity')::INTEGER)::INTEGER AS quantity
    FROM jsonb_array_elements(p_items) AS elem
    GROUP BY (elem->>'variant_id')::UUID
    ORDER BY (elem->>'variant_id')::UUID ASC
  LOOP
    v_item_count := v_item_count + 1;
    IF v_item.quantity IS NULL OR v_item.quantity <= 0 OR v_item.quantity > 50 THEN
      RAISE EXCEPTION 'Invalid item quantity requested.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_variant
    FROM public.product_variants
    WHERE id = v_item.variant_id
    FOR UPDATE;

    IF NOT FOUND OR v_variant.is_active = false THEN
      RAISE EXCEPTION 'One of the selected product variants is no longer available.' USING ERRCODE = 'P0001';
    END IF;

    SELECT * INTO v_product
    FROM public.products
    WHERE id = v_variant.product_id;

    IF NOT FOUND OR v_product.status <> 'published' THEN
      RAISE EXCEPTION 'Product "%" is currently unavailable.', COALESCE(v_product.name, 'Unknown') USING ERRCODE = 'P0001';
    END IF;

    IF v_variant.stock_quantity < v_item.quantity THEN
      RAISE EXCEPTION 'Insufficient stock for % (% / %). Only % left.',
        v_product.name, v_variant.size, v_variant.color_name, v_variant.stock_quantity
        USING ERRCODE = 'P0001';
    END IF;

    SELECT url INTO v_primary_img
    FROM public.product_images
    WHERE product_id = v_product.id
    ORDER BY is_primary DESC, sort_order ASC
    LIMIT 1;

    -- Authoritative server-side price (never client-supplied)
    v_unit_price := COALESCE(v_variant.price_override, v_product.discounted_price, v_product.regular_price);
    v_subtotal := v_subtotal + (v_unit_price * v_item.quantity);

    INSERT INTO _order_lines_stage VALUES (
      v_variant.id,
      v_product.id,
      v_product.name,
      v_product.slug,
      v_primary_img,
      COALESCE(v_variant.sku, v_product.sku),
      v_variant.size,
      v_variant.color_name,
      v_variant.color_hex,
      v_unit_price,
      v_product.regular_price,
      v_item.quantity,
      v_unit_price * v_item.quantity,
      v_variant.stock_quantity
    );
  END LOOP;

  IF v_item_count = 0 THEN
    RAISE EXCEPTION 'No valid items found in order.' USING ERRCODE = 'P0001';
  END IF;

  -- 4. Validate and lock discount code if supplied
  IF NULLIF(TRIM(COALESCE(p_discount_code, '')), '') IS NOT NULL THEN
    SELECT * INTO v_dc
    FROM public.discount_codes
    WHERE UPPER(code) = UPPER(TRIM(p_discount_code))
      AND is_active = true
    FOR UPDATE;

    IF NOT FOUND THEN
      RAISE EXCEPTION 'Discount code "%" is invalid or inactive.', p_discount_code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.starts_at IS NOT NULL AND v_dc.starts_at > NOW() THEN
      RAISE EXCEPTION 'Discount code "%" is not active yet.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.expires_at IS NOT NULL AND v_dc.expires_at < NOW() THEN
      RAISE EXCEPTION 'Discount code "%" has expired.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_dc.usage_limit IS NOT NULL AND v_dc.used_count >= v_dc.usage_limit THEN
      RAISE EXCEPTION 'Discount code "%" has reached its usage limit.', v_dc.code USING ERRCODE = 'P0001';
    END IF;
    IF v_subtotal < v_dc.min_order_amount THEN
      RAISE EXCEPTION 'Minimum order amount of % is required for code "%".', v_dc.min_order_amount, v_dc.code USING ERRCODE = 'P0001';
    END IF;

    IF v_dc.discount_type = 'percentage' THEN
      v_discount_amount := ROUND((v_subtotal * v_dc.discount_value) / 100.0, 2);
      IF v_dc.max_discount_amount IS NOT NULL AND v_discount_amount > v_dc.max_discount_amount THEN
        v_discount_amount := v_dc.max_discount_amount;
      END IF;
    ELSE
      v_discount_amount := LEAST(v_dc.discount_value, v_subtotal);
    END IF;

    v_discount_id := v_dc.id;
    v_discount_code_applied := v_dc.code;

    UPDATE public.discount_codes
    SET used_count = used_count + 1
    WHERE id = v_dc.id;
  END IF;

  -- 5. Compute authoritative delivery fee
  v_delivery_quote := public.calculate_delivery_quote(
    v_province, v_district, v_municipality, GREATEST(0, v_subtotal - v_discount_amount)
  );
  v_delivery_fee := COALESCE((v_delivery_quote->>'delivery_fee')::NUMERIC(12,2), 0);
  v_total := GREATEST(0, v_subtotal - v_discount_amount) + v_delivery_fee;

  -- 6. Upsert customer record by normalized phone
  INSERT INTO public.customers (
    user_id, full_name, phone, alt_phone, email,
    default_province, default_district, default_municipality, default_ward, default_street,
    total_orders, total_spent
  ) VALUES (
    v_user_id, v_full_name, v_norm_phone, v_alt_phone, v_email,
    v_province, v_district, v_municipality, v_ward, v_street,
    1, v_total
  )
  ON CONFLICT (phone) DO UPDATE SET
    full_name = EXCLUDED.full_name,
    alt_phone = COALESCE(EXCLUDED.alt_phone, public.customers.alt_phone),
    email = COALESCE(EXCLUDED.email, public.customers.email),
    default_province = EXCLUDED.default_province,
    default_district = EXCLUDED.default_district,
    default_municipality = EXCLUDED.default_municipality,
    default_ward = EXCLUDED.default_ward,
    default_street = EXCLUDED.default_street,
    total_orders = public.customers.total_orders + 1,
    total_spent = public.customers.total_spent + v_total
  RETURNING id INTO v_customer_id;

  -- 7. Generate unique order number & create order
  v_order_number := 'ORD-' || to_char(NOW(), 'YYYYMMDD') || '-' || UPPER(substr(encode(gen_random_bytes(4), 'hex'), 1, 6));

  INSERT INTO public.orders (
    order_number, idempotency_key, customer_id, user_id,
    customer_name, phone, alt_phone, email,
    province, district, municipality, ward_number, street_address, delivery_instructions,
    subtotal, discount_code_id, discount_code, discount_amount, delivery_fee, total_amount,
    payment_method, payment_status, order_status
  ) VALUES (
    v_order_number, NULLIF(TRIM(COALESCE(p_idempotency_key, '')), ''), v_customer_id, v_user_id,
    v_full_name, v_norm_phone, v_alt_phone, v_email,
    v_province, v_district, v_municipality, v_ward, v_street, v_instructions,
    v_subtotal, v_discount_id, v_discount_code_applied, v_discount_amount, v_delivery_fee, v_total,
    'COD', 'unpaid', 'pending_confirmation'
  )
  RETURNING id INTO v_order_id;

  -- 8. Insert order items, deduct inventory, log inventory movements
  INSERT INTO public.order_items (
    order_id, product_id, variant_id, product_name, product_slug, product_image_url,
    sku, size, color_name, color_hex, unit_price, regular_price, quantity, line_total
  )
  SELECT
    v_order_id, product_id, variant_id, product_name, product_slug, product_image_url,
    sku, size, color_name, color_hex, unit_price, regular_price, quantity, line_total
  FROM _order_lines_stage;

  UPDATE public.product_variants pv
  SET stock_quantity = pv.stock_quantity - s.quantity
  FROM _order_lines_stage s
  WHERE pv.id = s.variant_id;

  INSERT INTO public.inventory_movements (
    variant_id, product_id, order_id, quantity_change, previous_quantity, new_quantity,
    movement_type, reason, performed_by
  )
  SELECT
    s.variant_id, s.product_id, v_order_id, -s.quantity, s.prev_stock, s.prev_stock - s.quantity,
    'order_deduction', format('Order %s placed (COD)', v_order_number), v_user_id
  FROM _order_lines_stage s;

  -- 9. Initial status history log
  INSERT INTO public.order_status_history (order_id, previous_status, new_status, note, changed_by)
  VALUES (v_order_id, NULL, 'pending_confirmation', 'Cash on Delivery order placed by customer.', v_user_id);

  SELECT COALESCE(jsonb_agg(to_jsonb(oi)), '[]'::jsonb)
  INTO v_created_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order_id;

  RETURN jsonb_build_object(
    'idempotent_replay', false,
    'order_id', v_order_id,
    'order_number', v_order_number,
    'order_status', 'pending_confirmation',
    'payment_method', 'COD',
    'payment_status', 'unpaid',
    'subtotal', v_subtotal,
    'discount_code', v_discount_code_applied,
    'discount_amount', v_discount_amount,
    'delivery_fee', v_delivery_fee,
    'total_amount', v_total,
    'customer_name', v_full_name,
    'phone', v_norm_phone,
    'province', v_province,
    'district', v_district,
    'municipality', v_municipality,
    'ward_number', v_ward,
    'street_address', v_street,
    'created_at', NOW(),
    'items', v_created_items
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 4. Protected Order Tracking (Requires BOTH Order Number + Phone Number)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.track_order(
  p_order_number TEXT,
  p_phone TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_norm_phone TEXT;
  v_items JSONB;
  v_history JSONB;
BEGIN
  v_norm_phone := public.normalize_phone(p_phone);
  IF TRIM(COALESCE(p_order_number, '')) = '' OR LENGTH(v_norm_phone) < 7 THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE UPPER(order_number) = UPPER(TRIM(p_order_number))
    AND (
      public.normalize_phone(phone) = v_norm_phone
      OR public.normalize_phone(COALESCE(alt_phone, '')) = v_norm_phone
    )
  LIMIT 1;

  IF NOT FOUND THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', oi.id,
    'product_name', oi.product_name,
    'product_slug', oi.product_slug,
    'product_image_url', oi.product_image_url,
    'size', oi.size,
    'color_name', oi.color_name,
    'color_hex', oi.color_hex,
    'unit_price', oi.unit_price,
    'quantity', oi.quantity,
    'line_total', oi.line_total
  )), '[]'::jsonb)
  INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = v_order.id;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'id', h.id,
    'previous_status', h.previous_status,
    'new_status', h.new_status,
    'note', h.note,
    'created_at', h.created_at
  ) ORDER BY h.created_at ASC), '[]'::jsonb)
  INTO v_history
  FROM public.order_status_history h
  WHERE h.order_id = v_order.id;

  RETURN jsonb_build_object(
    'order_number', v_order.order_number,
    'order_status', v_order.order_status,
    'payment_method', v_order.payment_method,
    'payment_status', v_order.payment_status,
    'customer_name', v_order.customer_name,
    'province', v_order.province,
    'district', v_order.district,
    'municipality', v_order.municipality,
    'ward_number', v_order.ward_number,
    'street_address', v_order.street_address,
    'subtotal', v_order.subtotal,
    'discount_code', v_order.discount_code,
    'discount_amount', v_order.discount_amount,
    'delivery_fee', v_order.delivery_fee,
    'total_amount', v_order.total_amount,
    'created_at', v_order.created_at,
    'updated_at', v_order.updated_at,
    'items', v_items,
    'history', v_history
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 5. Admin Update Order Status (Atomic Inventory Restoration on Cancel/Return)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_update_order_status(
  p_order_id UUID,
  p_new_status public.order_status,
  p_payment_status public.payment_status DEFAULT NULL,
  p_note TEXT DEFAULT '',
  p_internal_notes TEXT DEFAULT NULL
)
RETURNS public.orders
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_order public.orders%ROWTYPE;
  v_prev_status public.order_status;
  v_item RECORD;
  v_variant public.product_variants%ROWTYPE;
  v_movement_type public.inventory_movement_type;
  v_should_restore BOOLEAN := false;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Order not found.' USING ERRCODE = 'P0002';
  END IF;

  v_prev_status := v_order.order_status;

  IF p_new_status IN ('cancelled', 'returned') AND v_order.inventory_restored = false THEN
    v_should_restore := true;
    v_movement_type := CASE
      WHEN p_new_status = 'cancelled' THEN 'order_cancellation'::public.inventory_movement_type
      ELSE 'order_return'::public.inventory_movement_type
    END;

    FOR v_item IN
      SELECT * FROM public.order_items
      WHERE order_id = v_order.id AND variant_id IS NOT NULL
      ORDER BY variant_id ASC
    LOOP
      SELECT * INTO v_variant
      FROM public.product_variants
      WHERE id = v_item.variant_id
      FOR UPDATE;

      IF FOUND THEN
        UPDATE public.product_variants
        SET stock_quantity = stock_quantity + v_item.quantity
        WHERE id = v_variant.id;

        INSERT INTO public.inventory_movements (
          variant_id, product_id, order_id,
          quantity_change, previous_quantity, new_quantity,
          movement_type, reason, performed_by
        ) VALUES (
          v_variant.id, v_variant.product_id, v_order.id,
          v_item.quantity, v_variant.stock_quantity, v_variant.stock_quantity + v_item.quantity,
          v_movement_type,
          COALESCE(NULLIF(TRIM(p_note), ''), format('Order %s marked as %s', v_order.order_number, p_new_status)),
          auth.uid()
        );
      END IF;
    END LOOP;
  END IF;

  UPDATE public.orders
  SET
    order_status = p_new_status,
    payment_status = COALESCE(p_payment_status, payment_status),
    inventory_restored = CASE WHEN v_should_restore THEN true ELSE inventory_restored END,
    internal_notes = COALESCE(p_internal_notes, internal_notes)
  WHERE id = v_order.id
  RETURNING * INTO v_order;

  IF v_prev_status IS DISTINCT FROM p_new_status OR TRIM(COALESCE(p_note, '')) <> '' THEN
    INSERT INTO public.order_status_history (order_id, previous_status, new_status, note, changed_by)
    VALUES (
      v_order.id,
      v_prev_status,
      p_new_status,
      TRIM(COALESCE(p_note, '')),
      auth.uid()
    );
  END IF;

  IF v_order.customer_id IS NOT NULL THEN
    UPDATE public.customers c
    SET
      total_orders = (SELECT COUNT(*) FROM public.orders o WHERE o.customer_id = c.id AND o.order_status NOT IN ('cancelled')),
      total_spent = COALESCE((SELECT SUM(o.total_amount) FROM public.orders o WHERE o.customer_id = c.id AND o.order_status NOT IN ('cancelled', 'returned')), 0)
    WHERE c.id = v_order.customer_id;
  END IF;

  RETURN v_order;
END;
$$;

-- -----------------------------------------------------------------------------
-- 6. Admin Inventory Adjustment (Prevents negative stock, logs movement)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_adjust_inventory(
  p_variant_id UUID,
  p_quantity_change INTEGER,
  p_movement_type public.inventory_movement_type DEFAULT 'adjustment',
  p_reason TEXT DEFAULT ''
)
RETURNS public.product_variants
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_variant public.product_variants%ROWTYPE;
  v_new_qty INTEGER;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  IF p_quantity_change = 0 THEN
    RAISE EXCEPTION 'Quantity change must be non-zero.' USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_variant
  FROM public.product_variants
  WHERE id = p_variant_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Variant not found.' USING ERRCODE = 'P0002';
  END IF;

  v_new_qty := v_variant.stock_quantity + p_quantity_change;
  IF v_new_qty < 0 THEN
    RAISE EXCEPTION 'Stock cannot become negative. Current stock is %.', v_variant.stock_quantity USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.product_variants
  SET stock_quantity = v_new_qty
  WHERE id = v_variant.id
  RETURNING * INTO v_variant;

  INSERT INTO public.inventory_movements (
    variant_id, product_id, quantity_change, previous_quantity, new_quantity,
    movement_type, reason, performed_by
  ) VALUES (
    v_variant.id, v_variant.product_id, p_quantity_change,
    v_new_qty - p_quantity_change, v_new_qty,
    p_movement_type, COALESCE(NULLIF(TRIM(p_reason), ''), 'Manual stock adjustment'), auth.uid()
  );

  RETURN v_variant;
END;
$$;

-- -----------------------------------------------------------------------------
-- 7. Live Admin Dashboard Analytics (100% Real Aggregated DB Metrics)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.get_admin_dashboard_metrics(p_days INTEGER DEFAULT 30)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_low_threshold INTEGER;
  v_total_orders BIGINT;
  v_completed_revenue NUMERIC(12,2);
  v_pending_orders BIGINT;
  v_confirmed_orders BIGINT;
  v_delivered_orders BIGINT;
  v_cancelled_orders BIGINT;
  v_total_products BIGINT;
  v_low_stock_variants BIGINT;
  v_out_of_stock_variants BIGINT;
  v_total_customers BIGINT;
  v_sales_series JSONB;
  v_best_sellers JSONB;
  v_recent_orders JSONB;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(low_stock_threshold, 5) INTO v_low_threshold FROM public.store_settings WHERE id = 1;

  SELECT
    COUNT(*),
    COALESCE(SUM(CASE WHEN order_status = 'delivered' AND payment_status = 'paid' THEN total_amount ELSE 0 END), 0),
    COUNT(*) FILTER (WHERE order_status = 'pending_confirmation'),
    COUNT(*) FILTER (WHERE order_status = 'confirmed'),
    COUNT(*) FILTER (WHERE order_status = 'delivered'),
    COUNT(*) FILTER (WHERE order_status = 'cancelled')
  INTO
    v_total_orders,
    v_completed_revenue,
    v_pending_orders,
    v_confirmed_orders,
    v_delivered_orders,
    v_cancelled_orders
  FROM public.orders;

  SELECT COUNT(*) INTO v_total_products FROM public.products WHERE status <> 'archived';
  SELECT COUNT(*) INTO v_low_stock_variants FROM public.product_variants WHERE is_active = true AND stock_quantity > 0 AND stock_quantity <= v_low_threshold;
  SELECT COUNT(*) INTO v_out_of_stock_variants FROM public.product_variants WHERE is_active = true AND stock_quantity = 0;
  SELECT COUNT(*) INTO v_total_customers FROM public.customers;

  SELECT COALESCE(jsonb_agg(jsonb_build_object(
    'date', d.day::DATE,
    'orders', COALESCE(agg.cnt, 0),
    'revenue', COALESCE(agg.rev, 0)
  ) ORDER BY d.day ASC), '[]'::jsonb)
  INTO v_sales_series
  FROM generate_series(
    DATE_TRUNC('day', NOW()) - ((GREATEST(1, LEAST(p_days, 365)) - 1) || ' days')::INTERVAL,
    DATE_TRUNC('day', NOW()),
    '1 day'::INTERVAL
  ) AS d(day)
  LEFT JOIN (
    SELECT
      DATE_TRUNC('day', created_at) AS day,
      COUNT(*) AS cnt,
      SUM(CASE WHEN order_status NOT IN ('cancelled', 'returned') THEN total_amount ELSE 0 END) AS rev
    FROM public.orders
    WHERE created_at >= DATE_TRUNC('day', NOW()) - (GREATEST(1, LEAST(p_days, 365)) || ' days')::INTERVAL
    GROUP BY 1
  ) agg ON agg.day = d.day;

  SELECT COALESCE(jsonb_agg(row_to_json(t)), '[]'::jsonb)
  INTO v_best_sellers
  FROM (
    SELECT
      oi.product_id,
      oi.product_name,
      oi.product_slug,
      MAX(oi.product_image_url) AS image_url,
      SUM(oi.quantity)::INTEGER AS units_sold,
      SUM(oi.line_total)::NUMERIC(12,2) AS gross_revenue
    FROM public.order_items oi
    JOIN public.orders o ON o.id = oi.order_id
    WHERE o.order_status NOT IN ('cancelled', 'returned')
    GROUP BY oi.product_id, oi.product_name, oi.product_slug
    ORDER BY units_sold DESC, gross_revenue DESC
    LIMIT 6
  ) t;

  SELECT COALESCE(jsonb_agg(row_to_json(r)), '[]'::jsonb)
  INTO v_recent_orders
  FROM (
    SELECT
      id, order_number, customer_name, phone, total_amount,
      order_status, payment_status, created_at
    FROM public.orders
    ORDER BY created_at DESC
    LIMIT 8
  ) r;

  RETURN jsonb_build_object(
    'total_orders', v_total_orders,
    'completed_revenue', v_completed_revenue,
    'pending_orders', v_pending_orders,
    'confirmed_orders', v_confirmed_orders,
    'delivered_orders', v_delivered_orders,
    'cancelled_orders', v_cancelled_orders,
    'total_products', v_total_products,
    'low_stock_variants', v_low_stock_variants,
    'out_of_stock_variants', v_out_of_stock_variants,
    'low_stock_threshold', v_low_threshold,
    'total_customers', v_total_customers,
    'sales_series', v_sales_series,
    'best_sellers', v_best_sellers,
    'recent_orders', v_recent_orders
  );
END;
$$;

-- -----------------------------------------------------------------------------
-- 9. One-Time First-Admin Self-Setup (Locked Forever Once First Admin Exists)
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.has_any_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.user_roles WHERE role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION public.claim_first_admin()
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Sign in first to claim initial administrator access.' USING ERRCODE = '42501';
  END IF;

  -- Serialize concurrent first-admin claims safely
  LOCK TABLE public.user_roles IN SHARE ROW EXCLUSIVE MODE;

  IF EXISTS (SELECT 1 FROM public.user_roles WHERE role = 'admin') THEN
    RAISE EXCEPTION 'An administrator already exists for this store.' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (v_uid, 'admin')
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN true;
END;
$$;

-- Grant explicit RPC execute privileges
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.has_any_admin() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_first_admin() TO authenticated;
GRANT EXECUTE ON FUNCTION public.calculate_delivery_quote(TEXT, TEXT, TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.validate_discount_code(TEXT, NUMERIC) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_cod_order(TEXT, JSONB, JSONB, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.track_order(TEXT, TEXT) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_update_order_status(UUID, public.order_status, public.payment_status, TEXT, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_adjust_inventory(UUID, INTEGER, public.inventory_movement_type, TEXT) TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_metrics(INTEGER) TO authenticated;

-- =============================================================================
-- 004_immersive_3d_and_ai_studio.sql
-- Immersive 3D World Configurations + AI Image-to-3D Hero Studio Schema,
-- Row Level Security, Storage Expansion, and Atomic Publishing RPCs
-- =============================================================================

-- -----------------------------------------------------------------------------
-- Enums for AI Image-to-3D Hero Generation & World Configuration
-- -----------------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.hero_generation_status AS ENUM (
    'pending',
    'queued',
    'processing',
    'succeeded',
    'failed',
    'cancelled'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
  CREATE TYPE public.hero_ai_provider AS ENUM (
    'tripo',
    'meshy',
    'custom_upload'
  );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- -----------------------------------------------------------------------------
-- 1. Hero 3D Assets (AI-generated from campaign imagery or direct GLB uploads)
--    Tracks full version history, source reference angles, provider task ID,
--    real Storage GLB URL, spatial placement, approval, and atomic publication.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.hero_3d_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  prompt_notes TEXT NOT NULL DEFAULT '',
  provider public.hero_ai_provider NOT NULL DEFAULT 'tripo',
  provider_task_id TEXT,
  provider_config JSONB NOT NULL DEFAULT '{}'::jsonb,
  source_image_url TEXT NOT NULL,
  source_image_storage_path TEXT,
  reference_images JSONB NOT NULL DEFAULT '[]'::jsonb,
  model_url TEXT,
  model_storage_path TEXT,
  thumbnail_url TEXT,
  status public.hero_generation_status NOT NULL DEFAULT 'pending',
  progress INTEGER NOT NULL DEFAULT 0 CHECK (progress >= 0 AND progress <= 100),
  error_message TEXT,
  reconstruction_notes TEXT NOT NULL DEFAULT '',
  placement_zone TEXT NOT NULL DEFAULT 'entrance_centerpiece'
    CHECK (placement_zone IN ('entrance_centerpiece', 'showroom_rotunda', 'collection_focal')),
  scale_multiplier NUMERIC(6,3) NOT NULL DEFAULT 1.000
    CHECK (scale_multiplier >= 0.250 AND scale_multiplier <= 3.000),
  rotation_y_deg NUMERIC(6,2) NOT NULL DEFAULT 0.00
    CHECK (rotation_y_deg >= -180.00 AND rotation_y_deg <= 180.00),
  elevation_offset NUMERIC(6,3) NOT NULL DEFAULT 0.000
    CHECK (elevation_offset >= -0.500 AND elevation_offset <= 1.000),
  is_approved BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT false,
  published_at TIMESTAMPTZ,
  version_number INTEGER NOT NULL DEFAULT 1 CHECK (version_number >= 1),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_hero_3d_assets_created ON public.hero_3d_assets(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_hero_3d_assets_status ON public.hero_3d_assets(status);
-- Guarantee at most ONE live published hero model at any instant
CREATE UNIQUE INDEX IF NOT EXISTS idx_hero_3d_single_published
  ON public.hero_3d_assets(is_published)
  WHERE is_published = true;

-- -----------------------------------------------------------------------------
-- 2. World Scene Configurations (Singleton row controlling the connected 3D world)
--    Zero hardcoded business content — all headlines, stories, featured items,
--    zone visibility, lighting atmosphere, and lookbook slides are admin-managed.
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.world_scene_configs (
  id INTEGER PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  entrance_enabled BOOLEAN NOT NULL DEFAULT true,
  showroom_enabled BOOLEAN NOT NULL DEFAULT true,
  collections_wing_enabled BOOLEAN NOT NULL DEFAULT true,
  editorial_salon_enabled BOOLEAN NOT NULL DEFAULT true,
  lookbook_gallery_enabled BOOLEAN NOT NULL DEFAULT true,
  ambient_lighting_preset TEXT NOT NULL DEFAULT 'parisian_daylight'
    CHECK (ambient_lighting_preset IN ('parisian_daylight', 'golden_hour', 'evening_runway', 'gallery_minimal')),
  camera_scroll_speed NUMERIC(4,2) NOT NULL DEFAULT 1.00
    CHECK (camera_scroll_speed >= 0.40 AND camera_scroll_speed <= 2.50),
  entrance_headline TEXT NOT NULL DEFAULT '',
  entrance_subtitle TEXT NOT NULL DEFAULT '',
  entrance_cta_text TEXT NOT NULL DEFAULT '',
  entrance_cta_link TEXT NOT NULL DEFAULT '/shop',
  showroom_title TEXT NOT NULL DEFAULT '',
  showroom_description TEXT NOT NULL DEFAULT '',
  editorial_title TEXT NOT NULL DEFAULT '',
  editorial_subtitle TEXT NOT NULL DEFAULT '',
  editorial_story TEXT NOT NULL DEFAULT '',
  editorial_campaign_image_url TEXT,
  editorial_campaign_storage_path TEXT,
  featured_product_ids UUID[] NOT NULL DEFAULT '{}'::uuid[],
  collection_display_order UUID[] NOT NULL DEFAULT '{}'::uuid[],
  lookbook_slides JSONB NOT NULL DEFAULT '[]'::jsonb,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Initialize empty structural singleton row (no fake brand copy)
INSERT INTO public.world_scene_configs (id) VALUES (1) ON CONFLICT (id) DO NOTHING;

-- -----------------------------------------------------------------------------
-- 3. AI Generation Rate Limiting Ledger (Enforced by Edge Function)
-- -----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ai_generation_rate_limits (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider public.hero_ai_provider NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ai_rate_limits_user_time
  ON public.ai_generation_rate_limits(user_id, created_at DESC);

-- -----------------------------------------------------------------------------
-- 4. Updated_at triggers
-- -----------------------------------------------------------------------------
DROP TRIGGER IF EXISTS trg_hero_3d_assets_updated_at ON public.hero_3d_assets;
CREATE TRIGGER trg_hero_3d_assets_updated_at
  BEFORE UPDATE ON public.hero_3d_assets
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_world_scene_configs_updated_at ON public.world_scene_configs;
CREATE TRIGGER trg_world_scene_configs_updated_at
  BEFORE UPDATE ON public.world_scene_configs
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- -----------------------------------------------------------------------------
-- 5. Row Level Security Policies
-- -----------------------------------------------------------------------------
ALTER TABLE public.hero_3d_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.world_scene_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_generation_rate_limits ENABLE ROW LEVEL SECURITY;

-- Storefront visitors can only read the currently published 3D hero asset;
-- verified admins can inspect all versions and drafts.
DROP POLICY IF EXISTS "hero_3d_assets_public_published" ON public.hero_3d_assets;
CREATE POLICY "hero_3d_assets_public_published" ON public.hero_3d_assets
  FOR SELECT USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "hero_3d_assets_admin_manage" ON public.hero_3d_assets;
CREATE POLICY "hero_3d_assets_admin_manage" ON public.hero_3d_assets
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- World scene config: public read, admin-only write
DROP POLICY IF EXISTS "world_scene_configs_public_read" ON public.world_scene_configs;
CREATE POLICY "world_scene_configs_public_read" ON public.world_scene_configs
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "world_scene_configs_admin_manage" ON public.world_scene_configs;
CREATE POLICY "world_scene_configs_admin_manage" ON public.world_scene_configs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Rate limits ledger: admin-only read (Edge Function writes via service role)
DROP POLICY IF EXISTS "ai_rate_limits_admin_only" ON public.ai_generation_rate_limits;
CREATE POLICY "ai_rate_limits_admin_only" ON public.ai_generation_rate_limits
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- -----------------------------------------------------------------------------
-- 6. Storage Bucket Expansion (50 MB limit for textured AI GLB assets)
-- -----------------------------------------------------------------------------
UPDATE storage.buckets
SET
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'image/jpeg',
    'image/png',
    'image/webp',
    'image/avif',
    'image/svg+xml',
    'model/gltf-binary',
    'model/gltf+json',
    'application/octet-stream'
  ]
WHERE id = 'store-media';

-- -----------------------------------------------------------------------------
-- 7. Atomic Publishing & Version Rollback RPCs for 3D Hero Assets
-- -----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.admin_publish_hero_3d_asset(
  p_asset_id UUID,
  p_placement_zone TEXT DEFAULT NULL,
  p_scale_multiplier NUMERIC DEFAULT NULL,
  p_rotation_y_deg NUMERIC DEFAULT NULL,
  p_elevation_offset NUMERIC DEFAULT NULL
)
RETURNS public.hero_3d_assets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset public.hero_3d_assets%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_asset
  FROM public.hero_3d_assets
  WHERE id = p_asset_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION '3D hero asset not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_asset.status <> 'succeeded' OR NULLIF(TRIM(COALESCE(v_asset.model_url, '')), '') IS NULL THEN
    RAISE EXCEPTION 'Cannot publish a 3D hero asset until a verified GLB/GLTF model is ready.' USING ERRCODE = 'P0001';
  END IF;

  -- Atomically unpublish any currently active hero model
  UPDATE public.hero_3d_assets
  SET is_published = false
  WHERE is_published = true AND id <> p_asset_id;

  -- Approve and publish the chosen version (supports initial publish & version restore)
  UPDATE public.hero_3d_assets
  SET
    is_approved = true,
    is_published = true,
    published_at = NOW(),
    placement_zone = COALESCE(p_placement_zone, placement_zone),
    scale_multiplier = COALESCE(p_scale_multiplier, scale_multiplier),
    rotation_y_deg = COALESCE(p_rotation_y_deg, rotation_y_deg),
    elevation_offset = COALESCE(p_elevation_offset, elevation_offset)
  WHERE id = p_asset_id
  RETURNING * INTO v_asset;

  RETURN v_asset;
END;
$$;

CREATE OR REPLACE FUNCTION public.admin_unpublish_hero_3d_asset(
  p_asset_id UUID
)
RETURNS public.hero_3d_assets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_asset public.hero_3d_assets%ROWTYPE;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Unauthorized: Administrator role required.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.hero_3d_assets
  SET is_published = false
  WHERE id = p_asset_id
  RETURNING * INTO v_asset;

  IF NOT FOUND THEN
    RAISE EXCEPTION '3D hero asset not found.' USING ERRCODE = 'P0002';
  END IF;

  RETURN v_asset;
END;
$$;

-- Reload PostgREST schema cache immediately
NOTIFY pgrst, 'reload schema';
