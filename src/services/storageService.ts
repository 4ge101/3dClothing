import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { validateUploadFile } from '@/lib/format';

const BUCKET = 'store-media';

export interface UploadResult {
  url: string;
  storagePath: string;
}

export async function uploadStoreMedia(
  file: File,
  folder:
    | 'products'
    | 'categories'
    | 'collections'
    | 'homepage'
    | 'banners'
    | 'brand'
    | 'models'
    | 'hero-source'
    | 'hero-3d'
    | 'lookbook'
    | 'world',
  allow3DModel = false
): Promise<UploadResult> {
  if (!isSupabaseConfigured) {
    throw new Error('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.');
  }

  const validationError = validateUploadFile(file, allow3DModel);
  if (validationError) {
    throw new Error(validationError);
  }

  const ext = file.name.split('.').pop()?.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  const uniqueName = `${Date.now()}-${crypto.randomUUID().slice(0, 8)}.${ext}`;
  const storagePath = `${folder}/${uniqueName}`;

  const { error } = await supabase.storage.from(BUCKET).upload(storagePath, file, {
    cacheControl: '3600',
    upsert: false,
    contentType: file.type || (ext === 'glb' ? 'model/gltf-binary' : undefined),
  });

  if (error) {
    throw new Error(`Upload failed: ${error.message}`);
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath);
  return { url: data.publicUrl, storagePath };
}

export async function deleteStoreMedia(storagePath: string | null | undefined): Promise<void> {
  if (!storagePath || !isSupabaseConfigured) return;
  const { error } = await supabase.storage.from(BUCKET).remove([storagePath]);
  if (error) {
    console.warn('Could not delete media object:', error.message);
  }
}
