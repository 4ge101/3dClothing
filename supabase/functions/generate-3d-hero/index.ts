// Supabase Edge Function: generate-3d-hero
// Secure server-side AI Image-to-3D generation orchestrator supporting:
//   - Tripo AI v2 (single-image & multi-view image_to_model / multiview_to_model)
//   - Meshy AI v1 (image-to-3d & multi-image-to-3d)
//
// Deploy with:
//   supabase functions deploy generate-3d-hero
// Configure at least one AI provider secret (strictly server-side):
//   supabase secrets set TRIPO_API_KEY="tsk_..."
//   supabase secrets set MESHY_API_KEY="msy_..."

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const MAX_GENERATIONS_PER_HOUR = 12;
const GLB_MAGIC = [0x67, 0x6c, 0x54, 0x46]; // ASCII 'glTF'

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  });
}

function isValidHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

function verifyGlbMagicHeader(bytes: Uint8Array): boolean {
  if (bytes.byteLength < 12) return false;
  return (
    bytes[0] === GLB_MAGIC[0] &&
    bytes[1] === GLB_MAGIC[1] &&
    bytes[2] === GLB_MAGIC[2] &&
    bytes[3] === GLB_MAGIC[3]
  );
}

async function uploadImageToTripo(imageUrl: string, apiKey: string): Promise<{ token: string; ext: string }> {
  const imgResp = await fetch(imageUrl);
  if (!imgResp.ok) {
    throw new Error(`Unable to fetch source image for Tripo upload (HTTP ${imgResp.status}).`);
  }
  const contentType = imgResp.headers.get('content-type') || 'image/png';
  const ext = contentType.includes('webp')
    ? 'webp'
    : contentType.includes('jpeg') || contentType.includes('jpg')
    ? 'jpg'
    : 'png';
  const blob = await imgResp.blob();

  const form = new FormData();
  form.append('file', blob, `reference.${ext}`);

  const uploadResp = await fetch('https://api.tripo3d.ai/v2/openapi/upload', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: form,
  });

  const data = await uploadResp.json();
  if (!uploadResp.ok || data.code !== 0 || !data.data?.image_token) {
    throw new Error(data.message || `Tripo image upload failed (HTTP ${uploadResp.status}).`);
  }
  return { token: String(data.data.image_token), ext };
}

async function startTripoTask(params: {
  apiKey: string;
  sourceImageUrl: string;
  referenceImages: Array<{ angle: string; url: string }>;
  config: Record<string, unknown>;
}): Promise<{ taskId: string; mode: 'single' | 'multiview' }> {
  const { apiKey, sourceImageUrl, referenceImages, config } = params;
  const modelVersion = String(config.model_version || 'v2.5-20250123');
  const enablePbr = config.enable_pbr !== false;
  const textureQuality = String(config.texture_quality || 'detailed') === 'standard' ? 'standard' : 'detailed';
  const faceLimit = Number(config.target_polycount) > 0 ? Math.min(100000, Math.max(5000, Number(config.target_polycount))) : undefined;

  const primaryUpload = await uploadImageToTripo(sourceImageUrl, apiKey);

  // Use Tripo multiview_to_model when additional angles are supplied (front, left, back, right slots)
  if (referenceImages.length > 0) {
    const byAngle = new Map<string, string>();
    for (const ref of referenceImages) {
      if (ref.url && isValidHttpsUrl(ref.url)) {
        byAngle.set(ref.angle.toLowerCase(), ref.url);
      }
    }

    const leftUrl = byAngle.get('left');
    const backUrl = byAngle.get('back');
    const rightUrl = byAngle.get('right');

    const files: Array<Record<string, string>> = [
      { type: primaryUpload.ext, file_token: primaryUpload.token },
    ];
    for (const slotUrl of [leftUrl, backUrl, rightUrl]) {
      if (slotUrl) {
        const uploaded = await uploadImageToTripo(slotUrl, apiKey);
        files.push({ type: uploaded.ext, file_token: uploaded.token });
      } else {
        files.push({});
      }
    }

    const body: Record<string, unknown> = {
      type: 'multiview_to_model',
      model_version: modelVersion,
      files,
      texture: true,
      pbr: enablePbr,
      texture_quality: textureQuality,
    };
    if (faceLimit) body.face_limit = faceLimit;

    const resp = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    });
    const data = await resp.json();
    if (!resp.ok || data.code !== 0 || !data.data?.task_id) {
      throw new Error(data.message || `Tripo multiview generation failed (HTTP ${resp.status}).`);
    }
    return { taskId: String(data.data.task_id), mode: 'multiview' };
  }

  const body: Record<string, unknown> = {
    type: 'image_to_model',
    model_version: modelVersion,
    file: { type: primaryUpload.ext, file_token: primaryUpload.token },
    texture: true,
    pbr: enablePbr,
    texture_quality: textureQuality,
  };
  if (faceLimit) body.face_limit = faceLimit;

  const resp = await fetch('https://api.tripo3d.ai/v2/openapi/task', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await resp.json();
  if (!resp.ok || data.code !== 0 || !data.data?.task_id) {
    throw new Error(data.message || `Tripo generation request failed (HTTP ${resp.status}).`);
  }
  return { taskId: String(data.data.task_id), mode: 'single' };
}

async function pollTripoTask(taskId: string, apiKey: string): Promise<{
  status: 'queued' | 'processing' | 'succeeded' | 'failed';
  progress: number;
  glbUrl?: string;
  thumbnailUrl?: string;
  errorMessage?: string;
}> {
  const resp = await fetch(`https://api.tripo3d.ai/v2/openapi/task/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await resp.json();
  if (!resp.ok || data.code !== 0 || !data.data) {
    throw new Error(data.message || `Tripo status check failed (HTTP ${resp.status}).`);
  }

  const rawStatus = String(data.data.status || '').toLowerCase();
  const progress = Math.max(0, Math.min(100, Number(data.data.progress ?? 0)));
  const output = data.data.output || {};

  if (rawStatus === 'success') {
    const glbUrl = output.pbr_model || output.model || output.base_model;
    if (!glbUrl) {
      return { status: 'failed', progress: 0, errorMessage: 'Tripo completed without returning a GLB model URL.' };
    }
    return {
      status: 'succeeded',
      progress: 100,
      glbUrl: String(glbUrl),
      thumbnailUrl: output.rendered_image ? String(output.rendered_image) : undefined,
    };
  }

  if (rawStatus === 'failed' || rawStatus === 'cancelled' || rawStatus === 'banned' || rawStatus === 'expired') {
    return {
      status: 'failed',
      progress,
      errorMessage: data.data.message || `Tripo task ended with status: ${rawStatus}.`,
    };
  }

  return {
    status: rawStatus === 'queued' ? 'queued' : 'processing',
    progress,
  };
}

async function startMeshyTask(params: {
  apiKey: string;
  sourceImageUrl: string;
  referenceImages: Array<{ angle: string; url: string }>;
  promptNotes: string;
  config: Record<string, unknown>;
}): Promise<{ taskId: string; mode: 'single' | 'multiview' }> {
  const { apiKey, sourceImageUrl, referenceImages, promptNotes, config } = params;
  const aiModel = String(config.ai_model || 'meshy-5');
  const topology = String(config.topology || 'triangle') === 'quad' ? 'quad' : 'triangle';
  const targetPolycount = Math.min(100000, Math.max(5000, Number(config.target_polycount) || 30000));
  const enablePbr = config.enable_pbr !== false;

  const extraUrls = referenceImages
    .map((r) => r.url)
    .filter((u) => Boolean(u) && isValidHttpsUrl(u))
    .slice(0, 3);

  const isMulti = extraUrls.length > 0;
  const endpoint = isMulti
    ? 'https://api.meshy.ai/openapi/v1/multi-image-to-3d'
    : 'https://api.meshy.ai/openapi/v1/image-to-3d';

  const body: Record<string, unknown> = {
    ai_model: aiModel,
    topology,
    target_polycount: targetPolycount,
    should_texture: true,
    enable_pbr: enablePbr,
    ...(isMulti
      ? { image_urls: [sourceImageUrl, ...extraUrls] }
      : { image_url: sourceImageUrl }),
  };
  if (promptNotes.trim()) {
    body.texture_prompt = promptNotes.trim().slice(0, 600);
  }

  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const data = await resp.json();
  if (!resp.ok || !data.result) {
    throw new Error(data.message || `Meshy generation request failed (HTTP ${resp.status}).`);
  }
  return { taskId: String(data.result), mode: isMulti ? 'multiview' : 'single' };
}

async function pollMeshyTask(taskId: string, isMulti: boolean, apiKey: string): Promise<{
  status: 'queued' | 'processing' | 'succeeded' | 'failed';
  progress: number;
  glbUrl?: string;
  thumbnailUrl?: string;
  errorMessage?: string;
}> {
  const path = isMulti ? 'multi-image-to-3d' : 'image-to-3d';
  const resp = await fetch(`https://api.meshy.ai/openapi/v1/${path}/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  const data = await resp.json();
  if (!resp.ok) {
    throw new Error(data.message || `Meshy status check failed (HTTP ${resp.status}).`);
  }

  const rawStatus = String(data.status || '').toUpperCase();
  const progress = Math.max(0, Math.min(100, Number(data.progress ?? 0)));

  if (rawStatus === 'SUCCEEDED') {
    const glbUrl = data.model_urls?.glb;
    if (!glbUrl) {
      return { status: 'failed', progress: 0, errorMessage: 'Meshy succeeded without providing a GLB URL.' };
    }
    return {
      status: 'succeeded',
      progress: 100,
      glbUrl: String(glbUrl),
      thumbnailUrl: data.thumbnail_url ? String(data.thumbnail_url) : undefined,
    };
  }

  if (rawStatus === 'FAILED' || rawStatus === 'EXPIRED' || rawStatus === 'CANCELED') {
    return {
      status: 'failed',
      progress,
      errorMessage: data.task_error?.message || `Meshy task ended with status: ${rawStatus}.`,
    };
  }

  return {
    status: rawStatus === 'PENDING' ? 'queued' : 'processing',
    progress,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS });
  }
  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Method not allowed.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!supabaseUrl || !serviceRoleKey) {
    return jsonResponse({ error: 'Server configuration incomplete.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  if (!token) {
    return jsonResponse({ error: 'Authentication required.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  // 1. Verify caller identity & administrator role
  const { data: userRes, error: userErr } = await adminClient.auth.getUser(token);
  if (userErr || !userRes?.user) {
    return jsonResponse({ error: 'Invalid or expired session.' }, 401);
  }
  const caller = userRes.user;

  const { data: roleRow } = await adminClient
    .from('user_roles')
    .select('id')
    .eq('user_id', caller.id)
    .eq('role', 'admin')
    .maybeSingle();

  if (!roleRow) {
    return jsonResponse({ error: 'Forbidden: Administrator role required.' }, 403);
  }

  const tripoApiKey = Deno.env.get('TRIPO_API_KEY')?.trim() || '';
  const meshyApiKey = Deno.env.get('MESHY_API_KEY')?.trim() || '';

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Invalid JSON request body.' }, 400);
  }

  const action = String(body.action || '');

  // ---------------------------------------------------------------------------
  // Action: status_check — Reports server-side provider availability honestly
  // ---------------------------------------------------------------------------
  if (action === 'status_check') {
    return jsonResponse({
      providers: {
        tripo: Boolean(tripoApiKey),
        meshy: Boolean(meshyApiKey),
      },
      rate_limit_per_hour: MAX_GENERATIONS_PER_HOUR,
    });
  }

  // ---------------------------------------------------------------------------
  // Action: start — Launches a genuine Image-to-3D AI task on Tripo or Meshy
  // ---------------------------------------------------------------------------
  if (action === 'start') {
    const provider = String(body.provider || 'tripo');
    if (provider !== 'tripo' && provider !== 'meshy') {
      return jsonResponse({ error: 'Unsupported AI provider. Choose "tripo" or "meshy".' }, 400);
    }

    const title = String(body.title || '').trim();
    const promptNotes = String(body.prompt_notes || '').trim();
    const sourceImageUrl = String(body.source_image_url || '').trim();
    const sourceImageStoragePath = body.source_image_storage_path
      ? String(body.source_image_storage_path)
      : null;
    const referenceImages = Array.isArray(body.reference_images)
      ? (body.reference_images as Array<{ angle: string; url: string; storage_path?: string }>)
      : [];
    const config = (body.config && typeof body.config === 'object'
      ? (body.config as Record<string, unknown>)
      : {});
    const placementZone = ['entrance_centerpiece', 'showroom_rotunda', 'collection_focal'].includes(
      String(body.placement_zone || '')
    )
      ? String(body.placement_zone)
      : 'entrance_centerpiece';

    if (title.length < 2) {
      return jsonResponse({ error: 'Please provide a descriptive title (at least 2 characters).' }, 400);
    }
    if (!isValidHttpsUrl(sourceImageUrl)) {
      return jsonResponse({ error: 'A valid primary campaign image URL is required.' }, 400);
    }

    // Enforce server-side provider API key requirement — NEVER simulate or fake generation
    if (provider === 'tripo' && !tripoApiKey) {
      return jsonResponse(
        {
          error:
            'Tripo AI is not configured on the server. Set TRIPO_API_KEY using `supabase secrets set TRIPO_API_KEY="your-key"` and redeploy the generate-3d-hero function.',
          code: 'PROVIDER_NOT_CONFIGURED',
          provider: 'tripo',
        },
        503
      );
    }
    if (provider === 'meshy' && !meshyApiKey) {
      return jsonResponse(
        {
          error:
            'Meshy AI is not configured on the server. Set MESHY_API_KEY using `supabase secrets set MESHY_API_KEY="your-key"` and redeploy the generate-3d-hero function.',
          code: 'PROVIDER_NOT_CONFIGURED',
          provider: 'meshy',
        },
        503
      );
    }

    // Server-side rate limiting
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count: recentCount } = await adminClient
      .from('ai_generation_rate_limits')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', caller.id)
      .gte('created_at', oneHourAgo);

    if ((recentCount ?? 0) >= MAX_GENERATIONS_PER_HOUR) {
      return jsonResponse(
        { error: `Rate limit reached (${MAX_GENERATIONS_PER_HOUR} AI 3D generations per hour). Please wait before starting another generation.` },
        429
      );
    }

    try {
      const started =
        provider === 'tripo'
          ? await startTripoTask({
              apiKey: tripoApiKey,
              sourceImageUrl,
              referenceImages,
              config,
            })
          : await startMeshyTask({
              apiKey: meshyApiKey,
              sourceImageUrl,
              referenceImages,
              promptNotes,
              config,
            });

      // Compute monotonic version number
      const { data: latestRow } = await adminClient
        .from('hero_3d_assets')
        .select('version_number')
        .order('version_number', { ascending: false })
        .limit(1)
        .maybeSingle();
      const nextVersion = Number(latestRow?.version_number || 0) + 1;

      const reconstructionNotes =
        started.mode === 'multiview'
          ? `Multi-view reconstruction initiated with ${referenceImages.length + 1} reference angles.`
          : 'Single-image reconstruction initiated. Back and side geometry is inferred by the AI model; upload back/side angles to improve rear garment accuracy.';

      const { data: inserted, error: insertErr } = await adminClient
        .from('hero_3d_assets')
        .insert({
          title,
          prompt_notes: promptNotes,
          provider,
          provider_task_id: started.taskId,
          provider_config: { ...config, mode: started.mode },
          source_image_url: sourceImageUrl,
          source_image_storage_path: sourceImageStoragePath,
          reference_images: referenceImages,
          status: 'queued',
          progress: 5,
          reconstruction_notes: reconstructionNotes,
          placement_zone: placementZone,
          version_number: nextVersion,
          created_by: caller.id,
        })
        .select('*')
        .single();

      if (insertErr || !inserted) {
        return jsonResponse({ error: insertErr?.message || 'Failed to persist generation record.' }, 500);
      }

      await adminClient.from('ai_generation_rate_limits').insert({
        user_id: caller.id,
        provider,
      });

      return jsonResponse({ asset: inserted }, 201);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'AI generation provider request failed.';
      return jsonResponse({ error: msg }, 502);
    }
  }

  // ---------------------------------------------------------------------------
  // Action: poll — Queries real AI provider progress & persists verified GLB
  // ---------------------------------------------------------------------------
  if (action === 'poll') {
    const assetId = String(body.asset_id || '').trim();
    if (!assetId) {
      return jsonResponse({ error: 'asset_id is required.' }, 400);
    }

    const { data: asset, error: fetchErr } = await adminClient
      .from('hero_3d_assets')
      .select('*')
      .eq('id', assetId)
      .maybeSingle();

    if (fetchErr || !asset) {
      return jsonResponse({ error: '3D hero asset record not found.' }, 404);
    }

    if (asset.status === 'succeeded' || asset.status === 'failed' || asset.status === 'cancelled') {
      return jsonResponse({ asset });
    }

    if (!asset.provider_task_id) {
      return jsonResponse({ error: 'Asset does not have a provider task ID.' }, 400);
    }

    try {
      let polled;
      if (asset.provider === 'tripo') {
        if (!tripoApiKey) return jsonResponse({ error: 'TRIPO_API_KEY is not configured.' }, 503);
        polled = await pollTripoTask(asset.provider_task_id, tripoApiKey);
      } else if (asset.provider === 'meshy') {
        if (!meshyApiKey) return jsonResponse({ error: 'MESHY_API_KEY is not configured.' }, 503);
        const isMulti = asset.provider_config?.mode === 'multiview';
        polled = await pollMeshyTask(asset.provider_task_id, isMulti, meshyApiKey);
      } else {
        return jsonResponse({ asset });
      }

      if (polled.status === 'succeeded' && polled.glbUrl) {
        // Download genuine binary GLB from provider and validate its header before persisting
        const glbResp = await fetch(polled.glbUrl);
        if (!glbResp.ok) {
          throw new Error(`Provider GLB download failed (HTTP ${glbResp.status}).`);
        }
        const glbBuffer = new Uint8Array(await glbResp.arrayBuffer());
        if (!verifyGlbMagicHeader(glbBuffer)) {
          const { data: failedRow } = await adminClient
            .from('hero_3d_assets')
            .update({
              status: 'failed',
              error_message: 'Provider returned a file that failed binary glTF (.glb) header verification.',
            })
            .eq('id', asset.id)
            .select('*')
            .single();
          return jsonResponse({ asset: failedRow }, 200);
        }

        const storagePath = `hero-3d/${asset.id}.glb`;
        const { error: uploadErr } = await adminClient.storage
          .from('store-media')
          .upload(storagePath, glbBuffer, {
            contentType: 'model/gltf-binary',
            cacheControl: '31536000',
            upsert: true,
          });

        if (uploadErr) {
          throw new Error(`Failed to store generated GLB in Supabase Storage: ${uploadErr.message}`);
        }

        const { data: publicUrlData } = adminClient.storage
          .from('store-media')
          .getPublicUrl(storagePath);

        const { data: updated, error: updErr } = await adminClient
          .from('hero_3d_assets')
          .update({
            status: 'succeeded',
            progress: 100,
            model_url: publicUrlData.publicUrl,
            model_storage_path: storagePath,
            thumbnail_url: polled.thumbnailUrl || asset.thumbnail_url,
            error_message: null,
          })
          .eq('id', asset.id)
          .select('*')
          .single();

        if (updErr) throw new Error(updErr.message);
        return jsonResponse({ asset: updated });
      }

      const { data: updated, error: updErr } = await adminClient
        .from('hero_3d_assets')
        .update({
          status: polled.status,
          progress: polled.progress,
          error_message: polled.errorMessage || null,
        })
        .eq('id', asset.id)
        .select('*')
        .single();

      if (updErr) throw new Error(updErr.message);
      return jsonResponse({ asset: updated });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Polling AI provider failed.';
      return jsonResponse({ error: msg }, 502);
    }
  }

  // ---------------------------------------------------------------------------
  // Action: cancel — Marks a pending/processing job as cancelled
  // ---------------------------------------------------------------------------
  if (action === 'cancel') {
    const assetId = String(body.asset_id || '').trim();
    if (!assetId) return jsonResponse({ error: 'asset_id is required.' }, 400);

    const { data: updated, error } = await adminClient
      .from('hero_3d_assets')
      .update({ status: 'cancelled', error_message: 'Cancelled by administrator.' })
      .eq('id', assetId)
      .in('status', ['pending', 'queued', 'processing'])
      .select('*')
      .maybeSingle();

    if (error) return jsonResponse({ error: error.message }, 500);
    return jsonResponse({ asset: updated });
  }

  return jsonResponse({ error: `Unknown action "${action}".` }, 400);
});
