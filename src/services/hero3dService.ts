import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  AiProviderAvailability,
  Hero3DAsset,
  HeroPlacementZone,
  HeroReferenceImage,
  WorldSceneConfig,
} from '@/types/database';
import { deleteStoreMedia } from './storageService';

function assertConfigured() {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Connect your Supabase project in .env first.');
  }
}

async function invokeHeroEdgeFunction<T>(payload: Record<string, unknown>): Promise<T> {
  assertConfigured();
  const { data, error } = await supabase.functions.invoke('generate-3d-hero', {
    body: payload,
  });

  if (error) {
    // Extract structured JSON message from Edge Function error response when present
    let detail = error.message;
    try {
      const ctx = (error as { context?: Response }).context;
      if (ctx) {
        const parsed = await ctx.json();
        if (parsed?.error) detail = String(parsed.error);
      }
    } catch {
      // fall back to generic error message
    }
    throw new Error(detail);
  }

  if (data && typeof data === 'object' && 'error' in data && data.error) {
    throw new Error(String((data as { error: unknown }).error));
  }

  return data as T;
}

// -----------------------------------------------------------------------------
// Public Storefront Queries (Published 3D Hero + World Scene Config)
// -----------------------------------------------------------------------------
export async function fetchPublishedHero3DAsset(): Promise<Hero3DAsset | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('hero_3d_assets')
    .select('*')
    .eq('is_published', true)
    .eq('status', 'succeeded')
    .maybeSingle();

  // Gracefully degrade if migration 004 has not been applied yet
  if (error) return null;
  return data as Hero3DAsset | null;
}

export async function fetchWorldSceneConfig(): Promise<WorldSceneConfig | null> {
  if (!isSupabaseConfigured) return null;
  const { data, error } = await supabase
    .from('world_scene_configs')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) return null;
  return data as WorldSceneConfig | null;
}

// -----------------------------------------------------------------------------
// Admin 3D Hero Studio — Real AI Provider Operations
// -----------------------------------------------------------------------------
export async function checkAiProviderStatus(): Promise<AiProviderAvailability> {
  return invokeHeroEdgeFunction<AiProviderAvailability>({ action: 'status_check' });
}

export interface StartAiHeroInput {
  provider: 'tripo' | 'meshy';
  title: string;
  prompt_notes: string;
  source_image_url: string;
  source_image_storage_path?: string | null;
  reference_images?: HeroReferenceImage[];
  placement_zone?: HeroPlacementZone;
  config?: {
    model_version?: string;
    ai_model?: string;
    topology?: 'triangle' | 'quad';
    target_polycount?: number;
    enable_pbr?: boolean;
    remove_background?: boolean;
    subject_mode?: 'full_body' | 'garment_only';
    texture_quality?: 'standard' | 'detailed';
  };
}

export async function startAiHeroGeneration(input: StartAiHeroInput): Promise<Hero3DAsset> {
  const res = await invokeHeroEdgeFunction<{ asset: Hero3DAsset }>({
    action: 'start',
    ...input,
  });
  return res.asset;
}

export async function pollAiHeroGeneration(assetId: string): Promise<Hero3DAsset> {
  const res = await invokeHeroEdgeFunction<{ asset: Hero3DAsset }>({
    action: 'poll',
    asset_id: assetId,
  });
  return res.asset;
}

export async function cancelAiHeroGeneration(assetId: string): Promise<Hero3DAsset | null> {
  const res = await invokeHeroEdgeFunction<{ asset: Hero3DAsset | null }>({
    action: 'cancel',
    asset_id: assetId,
  });
  return res.asset;
}

// -----------------------------------------------------------------------------
// Admin 3D Hero Studio — Direct CRUD, Direct GLB Upload, Publish & Rollback
// -----------------------------------------------------------------------------
export async function adminFetchHero3DAssets(): Promise<Hero3DAsset[]> {
  assertConfigured();
  const { data, error } = await supabase
    .from('hero_3d_assets')
    .select('*')
    .order('version_number', { ascending: false })
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return (data || []) as Hero3DAsset[];
}

export async function adminCreateUploadedHeroAsset(input: {
  title: string;
  prompt_notes?: string;
  source_image_url: string;
  source_image_storage_path?: string | null;
  reference_images?: HeroReferenceImage[];
  model_url: string;
  model_storage_path: string;
  placement_zone?: HeroPlacementZone;
}): Promise<Hero3DAsset> {
  assertConfigured();
  const { data: latest } = await supabase
    .from('hero_3d_assets')
    .select('version_number')
    .order('version_number', { ascending: false })
    .limit(1)
    .maybeSingle();

  const nextVersion = Number(latest?.version_number || 0) + 1;

  const { data, error } = await supabase
    .from('hero_3d_assets')
    .insert({
      title: input.title.trim(),
      prompt_notes: input.prompt_notes?.trim() || '',
      provider: 'custom_upload',
      source_image_url: input.source_image_url,
      source_image_storage_path: input.source_image_storage_path || null,
      reference_images: input.reference_images || [],
      model_url: input.model_url,
      model_storage_path: input.model_storage_path,
      status: 'succeeded',
      progress: 100,
      reconstruction_notes: 'Artist-authored GLB/GLTF asset uploaded directly to Supabase Storage.',
      placement_zone: input.placement_zone || 'entrance_centerpiece',
      version_number: nextVersion,
    })
    .select('*')
    .single();

  if (error) throw new Error(error.message);
  return data as Hero3DAsset;
}

export async function adminUpdateHeroAssetPlacement(
  assetId: string,
  updates: Partial<
    Pick<
      Hero3DAsset,
      'title' | 'prompt_notes' | 'placement_zone' | 'scale_multiplier' | 'rotation_y_deg' | 'elevation_offset'
    >
  >
): Promise<Hero3DAsset> {
  assertConfigured();
  const { data, error } = await supabase
    .from('hero_3d_assets')
    .update(updates)
    .eq('id', assetId)
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as Hero3DAsset;
}

export async function adminPublishHeroAsset(params: {
  assetId: string;
  placementZone?: HeroPlacementZone;
  scaleMultiplier?: number;
  rotationYDeg?: number;
  elevationOffset?: number;
}): Promise<Hero3DAsset> {
  assertConfigured();
  const { data, error } = await supabase.rpc('admin_publish_hero_3d_asset', {
    p_asset_id: params.assetId,
    p_placement_zone: params.placementZone ?? null,
    p_scale_multiplier: params.scaleMultiplier ?? null,
    p_rotation_y_deg: params.rotationYDeg ?? null,
    p_elevation_offset: params.elevationOffset ?? null,
  });
  if (error) throw new Error(error.message);
  return data as Hero3DAsset;
}

export async function adminUnpublishHeroAsset(assetId: string): Promise<Hero3DAsset> {
  assertConfigured();
  const { data, error } = await supabase.rpc('admin_unpublish_hero_3d_asset', {
    p_asset_id: assetId,
  });
  if (error) throw new Error(error.message);
  return data as Hero3DAsset;
}

export async function adminDeleteHeroAsset(asset: Hero3DAsset): Promise<void> {
  assertConfigured();
  const paths: string[] = [];
  if (asset.source_image_storage_path) paths.push(asset.source_image_storage_path);
  if (asset.model_storage_path) paths.push(asset.model_storage_path);
  for (const ref of asset.reference_images || []) {
    if (ref.storage_path) paths.push(ref.storage_path);
  }

  const { error } = await supabase.from('hero_3d_assets').delete().eq('id', asset.id);
  if (error) throw new Error(error.message);

  await Promise.all(paths.map((p) => deleteStoreMedia(p)));
}

// -----------------------------------------------------------------------------
// Admin 3D World Scene Configuration
// -----------------------------------------------------------------------------
export async function adminUpdateWorldSceneConfig(
  payload: Partial<Omit<WorldSceneConfig, 'id' | 'updated_at'>>
): Promise<WorldSceneConfig> {
  assertConfigured();
  const { data, error } = await supabase
    .from('world_scene_configs')
    .upsert({ id: 1, ...payload }, { onConflict: 'id' })
    .select('*')
    .single();
  if (error) throw new Error(error.message);
  return data as WorldSceneConfig;
}
