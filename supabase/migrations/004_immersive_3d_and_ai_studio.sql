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
