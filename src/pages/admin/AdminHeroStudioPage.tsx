import React, { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  ExternalLink,
  History,
  Info,
  Loader2,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  XCircle,
} from 'lucide-react';
import { useToast } from '@/context/ToastContext';
import type {
  AiProviderAvailability,
  Hero3DAsset,
  HeroAiProvider,
  HeroPlacementZone,
  HeroReferenceImage,
} from '@/types/database';
import {
  adminCreateUploadedHeroAsset,
  adminDeleteHeroAsset,
  adminFetchHero3DAssets,
  adminPublishHeroAsset,
  adminUnpublishHeroAsset,
  adminUpdateHeroAssetPlacement,
  cancelAiHeroGeneration,
  checkAiProviderStatus,
  pollAiHeroGeneration,
  startAiHeroGeneration,
} from '@/services/hero3dService';
import { uploadStoreMedia } from '@/services/storageService';
import { formatDateTime } from '@/lib/format';
import { EmptyState } from '@/components/ui/EmptyState';

const HeroStudioPreview = lazy(() => import('@/components/three/HeroStudioPreview'));

const PLACEMENT_OPTIONS: Array<{ value: HeroPlacementZone; label: string; desc: string }> = [
  {
    value: 'entrance_centerpiece',
    label: 'Flagship Entrance Centerpiece',
    desc: 'Primary plinth welcoming visitors in Zone 01',
  },
  {
    value: 'showroom_rotunda',
    label: 'Main Showroom Center',
    desc: 'Featured focal point inside Zone 02 Showroom',
  },
  {
    value: 'collection_focal',
    label: 'Collection Pavilion Rotunda',
    desc: 'Central sculpture of Zone 03 Collection Wings',
  },
];

const EXTRA_ANGLES: Array<{ key: HeroReferenceImage['angle']; label: string }> = [
  { key: 'back', label: 'Back View' },
  { key: 'left', label: 'Left Profile' },
  { key: 'right', label: 'Right Profile' },
];

export function AdminHeroStudioPage() {
  const { notify } = useToast();

  const [assets, setAssets] = useState<Hero3DAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [providerStatus, setProviderStatus] = useState<AiProviderAvailability | null>(null);
  const [providerCheckError, setProviderCheckError] = useState<string | null>(null);

  // Selected asset for 3D Studio Inspection & Transform Tuning
  const [selectedAssetId, setSelectedAssetId] = useState<string | null>(null);
  const [editScale, setEditScale] = useState(1.0);
  const [editRotation, setEditRotation] = useState(0);
  const [editElevation, setEditElevation] = useState(0);
  const [editPlacement, setEditPlacement] = useState<HeroPlacementZone>('entrance_centerpiece');
  const [savingTransform, setSavingTransform] = useState(false);
  const [publishingId, setPublishingId] = useState<string | null>(null);

  // Generation / Upload Studio Form
  const [provider, setProvider] = useState<HeroAiProvider>('tripo');
  const [title, setTitle] = useState('');
  const [promptNotes, setPromptNotes] = useState('');
  const [placementZone, setPlacementZone] = useState<HeroPlacementZone>('entrance_centerpiece');
  const [enablePbr, setEnablePbr] = useState(true);
  const [removeBackground, setRemoveBackground] = useState(true);
  const [subjectMode, setSubjectMode] = useState<'full_body' | 'garment_only'>('full_body');
  const [textureQuality, setTextureQuality] = useState<'detailed' | 'standard'>('detailed');
  const [topology, setTopology] = useState<'triangle' | 'quad'>('triangle');
  const [targetPolycount, setTargetPolycount] = useState(35000);

  // Source Campaign Image & Optional Multi-View Reference Angles
  const [sourceImageUrl, setSourceImageUrl] = useState('');
  const [sourceImagePath, setSourceImagePath] = useState<string | null>(null);
  const [referenceImages, setReferenceImages] = useState<HeroReferenceImage[]>([]);
  const [directGlbUrl, setDirectGlbUrl] = useState('');
  const [directGlbPath, setDirectGlbPath] = useState<string | null>(null);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [uploadingGlb, setUploadingGlb] = useState(false);
  const [startingJob, setStartingJob] = useState(false);

  const pollingRef = useRef<number | null>(null);

  const loadStudioData = useCallback(async () => {
    setLoading(true);
    try {
      const list = await adminFetchHero3DAssets();
      setAssets(list);
      if (list.length > 0) {
        setSelectedAssetId((prev) => {
          if (prev && list.some((a) => a.id === prev)) return prev;
          const published = list.find((a) => a.is_published);
          return published?.id || list[0].id;
        });
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to load 3D Hero assets.', 'error');
    } finally {
      setLoading(false);
    }

    try {
      const status = await checkAiProviderStatus();
      setProviderStatus(status);
      setProviderCheckError(null);
    } catch (err) {
      setProviderCheckError(
        err instanceof Error
          ? err.message
          : 'Deploy the generate-3d-hero Edge Function to enable AI Image-to-3D generation.'
      );
    }
  }, [notify]);

  useEffect(() => {
    void loadStudioData();
  }, [loadStudioData]);

  const selectedAsset = assets.find((a) => a.id === selectedAssetId) || null;

  useEffect(() => {
    if (!selectedAsset) return;
    setEditScale(Number(selectedAsset.scale_multiplier ?? 1));
    setEditRotation(Number(selectedAsset.rotation_y_deg ?? 0));
    setEditElevation(Number(selectedAsset.elevation_offset ?? 0));
    setEditPlacement(selectedAsset.placement_zone);
  }, [selectedAsset]);

  // Automatic real polling for any queued/processing AI generation tasks
  useEffect(() => {
    const activeJobs = assets.filter(
      (a) => (a.status === 'queued' || a.status === 'processing') && a.provider !== 'custom_upload'
    );
    if (activeJobs.length === 0) {
      if (pollingRef.current) window.clearInterval(pollingRef.current);
      pollingRef.current = null;
      return;
    }

    const pollOnce = async () => {
      for (const job of activeJobs) {
        try {
          const updated = await pollAiHeroGeneration(job.id);
          setAssets((prev) => prev.map((row) => (row.id === updated.id ? updated : row)));
          if (updated.status === 'succeeded') {
            notify(`3D Hero "${updated.title}" generated and saved to Storage.`, 'success');
            setSelectedAssetId(updated.id);
          } else if (updated.status === 'failed') {
            notify(updated.error_message || `Generation failed for "${updated.title}".`, 'error');
          }
        } catch (err) {
          console.warn('AI poll error:', err);
        }
      }
    };

    pollingRef.current = window.setInterval(() => {
      void pollOnce();
    }, 4500);

    return () => {
      if (pollingRef.current) window.clearInterval(pollingRef.current);
    };
  }, [assets, notify]);

  const handlePrimaryImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'hero-source', false);
      setSourceImageUrl(uploaded.url);
      setSourceImagePath(uploaded.storagePath);
      if (!title.trim()) {
        setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' '));
      }
      notify('Campaign reference image uploaded.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Image upload failed.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleReferenceAngleUpload = async (
    angle: HeroReferenceImage['angle'],
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingImage(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'hero-source', false);
      setReferenceImages((prev) => [
        ...prev.filter((r) => r.angle !== angle),
        { angle, url: uploaded.url, storage_path: uploaded.storagePath },
      ]);
      notify(`${angle.toUpperCase()} reference view added.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Reference upload failed.', 'error');
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleDirectGlbUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingGlb(true);
    try {
      const uploaded = await uploadStoreMedia(file, 'hero-3d', true);
      setDirectGlbUrl(uploaded.url);
      setDirectGlbPath(uploaded.storagePath);
      notify('Verified 3D GLB model uploaded to Storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : '3D model upload failed.', 'error');
    } finally {
      setUploadingGlb(false);
      e.target.value = '';
    }
  };

  const handleStartGenerationOrUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      notify('Enter a title for this 3D Hero campaign asset.', 'error');
      return;
    }
    if (!sourceImageUrl) {
      notify('Upload a primary fashion campaign reference image first.', 'error');
      return;
    }

    setStartingJob(true);
    try {
      if (provider === 'custom_upload') {
        if (!directGlbUrl || !directGlbPath) {
          notify('Upload a .glb or .gltf 3D model file.', 'error');
          setStartingJob(false);
          return;
        }
        const created = await adminCreateUploadedHeroAsset({
          title,
          prompt_notes: promptNotes,
          source_image_url: sourceImageUrl,
          source_image_storage_path: sourceImagePath,
          reference_images: referenceImages,
          model_url: directGlbUrl,
          model_storage_path: directGlbPath,
          placement_zone: placementZone,
        });
        setAssets((prev) => [created, ...prev]);
        setSelectedAssetId(created.id);
        setDirectGlbUrl('');
        setDirectGlbPath(null);
        notify('3D Hero asset added to studio. Inspect and approve before publishing.', 'success');
        return;
      }

      const created = await startAiHeroGeneration({
        provider,
        title: title.trim(),
        prompt_notes: promptNotes.trim(),
        source_image_url: sourceImageUrl,
        source_image_storage_path: sourceImagePath,
        reference_images: referenceImages,
        placement_zone: placementZone,
        config: {
          model_version: provider === 'tripo' ? 'v2.5-20250123' : undefined,
          ai_model: provider === 'meshy' ? 'meshy-5' : undefined,
          enable_pbr: enablePbr,
          remove_background: removeBackground,
          subject_mode: subjectMode,
          texture_quality: textureQuality,
          topology,
          target_polycount: targetPolycount,
        },
      });

      setAssets((prev) => [created, ...prev]);
      setSelectedAssetId(created.id);
      notify(
        `Real AI Image-to-3D generation queued on ${provider.toUpperCase()}. Progress will update automatically.`,
        'success'
      );
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to start 3D generation.', 'error');
    } finally {
      setStartingJob(false);
    }
  };

  const handleRegenerate = (asset: Hero3DAsset) => {
    setTitle(`${asset.title} (Take ${assets.length + 1})`);
    setPromptNotes(asset.prompt_notes || '');
    setSourceImageUrl(asset.source_image_url);
    setSourceImagePath(asset.source_image_storage_path);
    setReferenceImages(asset.reference_images || []);
    setPlacementZone(asset.placement_zone);
    if (asset.provider !== 'custom_upload') {
      setProvider(asset.provider);
    }
    notify('Loaded reference images into the generator form — adjust settings and generate a new version.', 'info');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSaveTransform = async () => {
    if (!selectedAsset) return;
    setSavingTransform(true);
    try {
      const updated = await adminUpdateHeroAssetPlacement(selectedAsset.id, {
        placement_zone: editPlacement,
        scale_multiplier: editScale,
        rotation_y_deg: editRotation,
        elevation_offset: editElevation,
      });
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      notify('3D placement and scale updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save placement.', 'error');
    } finally {
      setSavingTransform(false);
    }
  };

  const handlePublish = async (asset: Hero3DAsset, useEditorValues = false) => {
    setPublishingId(asset.id);
    try {
      const published = await adminPublishHeroAsset({
        assetId: asset.id,
        placementZone: useEditorValues ? editPlacement : asset.placement_zone,
        scaleMultiplier: useEditorValues ? editScale : asset.scale_multiplier,
        rotationYDeg: useEditorValues ? editRotation : asset.rotation_y_deg,
        elevationOffset: useEditorValues ? editElevation : asset.elevation_offset,
      });
      setAssets((prev) =>
        prev.map((a) =>
          a.id === published.id ? published : { ...a, is_published: false }
        )
      );
      setSelectedAssetId(published.id);
      notify(`"${published.title}" (v${published.version_number}) is now LIVE on the 3D storefront.`, 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to publish 3D hero.', 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleUnpublish = async (asset: Hero3DAsset) => {
    setPublishingId(asset.id);
    try {
      const updated = await adminUnpublishHeroAsset(asset.id);
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      notify('Unpublished custom 3D hero. Storefront reverted to default couture staging.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Unable to unpublish.', 'error');
    } finally {
      setPublishingId(null);
    }
  };

  const handleCancelJob = async (assetId: string) => {
    try {
      const updated = await cancelAiHeroGeneration(assetId);
      if (updated) {
        setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)));
      }
      notify('Generation job cancelled.', 'info');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Cancel failed.', 'error');
    }
  };

  const handleDeleteAsset = async (asset: Hero3DAsset) => {
    if (asset.is_published) {
      notify('Unpublish this hero asset before deleting it.', 'error');
      return;
    }
    try {
      await adminDeleteHeroAsset(asset);
      setAssets((prev) => prev.filter((a) => a.id !== asset.id));
      if (selectedAssetId === asset.id) setSelectedAssetId(null);
      notify('3D hero asset deleted from database and storage.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    }
  };

  const publishedHero = assets.find((a) => a.is_published) || null;

  return (
    <div className="space-y-8 animate-editorial-in">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-hairline pb-5">
        <div>
          <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium mb-1">
            AI Image-to-3D Pipeline
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-medium">3D Hero Studio</h1>
          <p className="text-xs text-muted mt-1 max-w-2xl">
            Transform fashion campaign photography into genuine PBR 3D GLB assets via Tripo AI or
            Meshy AI, inspect every angle inside the flagship lighting environment, approve, and
            publish directly to the live 3D virtual boutique.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void loadStudioData()}
            className="btn-secondary py-2 px-4"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Refresh
          </button>
          <Link to="/" target="_blank" className="btn-primary py-2 px-4">
            Inspect Live 3D Boutique
            <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        </div>
      </div>

      {/* Real Server-Side AI Provider Status Banner */}
      <div className="border border-hairline bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-accent" />
            <h2 className="text-xs font-semibold uppercase tracking-editorial">
              Server-Side AI Image-to-3D Provider Status
            </h2>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border ${
                providerStatus?.providers.tripo
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {providerStatus?.providers.tripo ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              Tripo AI: {providerStatus?.providers.tripo ? 'Configured' : 'API Key Required'}
            </span>
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 border ${
                providerStatus?.providers.meshy
                  ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200'
              }`}
            >
              {providerStatus?.providers.meshy ? (
                <CheckCircle2 className="w-3.5 h-3.5" />
              ) : (
                <AlertTriangle className="w-3.5 h-3.5" />
              )}
              Meshy AI: {providerStatus?.providers.meshy ? 'Configured' : 'API Key Required'}
            </span>
          </div>
        </div>

        {(providerCheckError ||
          (providerStatus && !providerStatus.providers.tripo && !providerStatus.providers.meshy)) && (
          <div className="bg-linen/80 border border-hairline p-3.5 text-xs text-muted space-y-1.5">
            <p className="text-ink font-medium">
              {providerCheckError
                ? `Edge Function status: ${providerCheckError}`
                : 'No external AI Image-to-3D provider key is configured yet.'}
            </p>
            <p>
              AI API keys are strictly server-side and never simulated. Deploy{' '}
              <code className="bg-white px-1.5 py-0.5 border border-hairline">
                supabase functions deploy generate-3d-hero
              </code>{' '}
              and set at least one secret:{' '}
              <code className="bg-white px-1.5 py-0.5 border border-hairline">
                supabase secrets set TRIPO_API_KEY=&quot;...&quot;
              </code>{' '}
              or{' '}
              <code className="bg-white px-1.5 py-0.5 border border-hairline">
                supabase secrets set MESHY_API_KEY=&quot;...&quot;
              </code>
              . You can also upload Blender/CLO3D <code className="bg-white px-1">.glb</code> files
              immediately via <strong>Direct GLB Upload</strong> below.
            </p>
          </div>
        )}
      </div>

      {/* Main Split Workspace: Left = Upload & Generate Form, Right = 3D Inspection & Publish */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
        {/* LEFT COLUMN: Campaign Upload & AI Generation Config */}
        <form
          onSubmit={handleStartGenerationOrUpload}
          className="xl:col-span-5 border border-hairline bg-white p-6 space-y-5"
        >
          <div className="border-b border-hairline pb-3">
            <h2 className="font-display text-2xl">Generate or Upload 3D Hero</h2>
            <p className="text-xs text-muted mt-0.5">
              Upload your fashion campaign image and convert it into a genuine 3D GLB asset.
            </p>
          </div>

          {/* Mode / Provider Switcher */}
          <div>
            <label className="editorial-label">Generation Engine</label>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  { id: 'tripo', label: 'Tripo AI' },
                  { id: 'meshy', label: 'Meshy AI' },
                  { id: 'custom_upload', label: 'Direct GLB' },
                ] as Array<{ id: HeroAiProvider; label: string }>
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setProvider(opt.id)}
                  className={`py-2 px-2 text-[11px] uppercase tracking-editorial border transition-colors ${
                    provider === opt.id
                      ? 'bg-ink text-canvas border-ink'
                      : 'bg-canvas text-ink border-hairline hover:border-ink'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Asset Title */}
          <div>
            <label htmlFor="hero-title" className="editorial-label">
              Hero Campaign Title *
            </label>
            <input
              id="hero-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Autumn Sculpted Overcoat Look 01"
              className="editorial-input"
            />
          </div>

          {/* Primary Campaign Reference Image Upload */}
          <div>
            <label className="editorial-label">Primary Campaign Image (Front View) *</label>
            <div className="border border-dashed border-hairline bg-linen/50 p-4 space-y-3">
              {sourceImageUrl ? (
                <div className="flex items-start gap-4">
                  <img
                    src={sourceImageUrl}
                    alt="Primary campaign reference"
                    className="w-24 h-28 object-cover border border-hairline bg-white shrink-0"
                  />
                  <div className="flex-1 min-w-0 space-y-2">
                    <p className="text-xs font-medium text-ink">Primary Reference Uploaded</p>
                    <p className="text-[11px] text-muted truncate">{sourceImageUrl}</p>
                    <label className="inline-flex items-center gap-1.5 text-[11px] uppercase tracking-editorial text-ink underline cursor-pointer">
                      Replace Image
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handlePrimaryImageUpload}
                        className="sr-only"
                      />
                    </label>
                  </div>
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center py-6 cursor-pointer text-center">
                  {uploadingImage ? (
                    <Loader2 className="w-6 h-6 animate-spin text-muted mb-2" />
                  ) : (
                    <Upload className="w-6 h-6 text-muted mb-2" />
                  )}
                  <span className="text-xs font-medium text-ink">
                    Upload PNG, JPG, or WebP Campaign Image
                  </span>
                  <span className="text-[11px] text-muted mt-0.5">
                    Clean full-garment silhouette on neutral studio lighting yields best 3D geometry
                  </span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handlePrimaryImageUpload}
                    disabled={uploadingImage}
                    className="sr-only"
                  />
                </label>
              )}
            </div>
          </div>

          {/* Optional Additional Multi-View Reference Angles + Honest Reconstruction Guidance */}
          <div className="space-y-2.5">
            <label className="editorial-label">
              Additional Reference Angles (Optional · Multi-View Reconstruction)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {EXTRA_ANGLES.map(({ key, label }) => {
                const existing = referenceImages.find((r) => r.angle === key);
                return (
                  <div
                    key={key}
                    className="border border-hairline bg-linen/40 p-2 text-center space-y-1.5"
                  >
                    <p className="text-[10px] uppercase tracking-editorial text-muted">{label}</p>
                    {existing ? (
                      <div className="relative">
                        <img
                          src={existing.url}
                          alt={label}
                          className="w-full h-16 object-cover border border-hairline"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setReferenceImages((prev) => prev.filter((r) => r.angle !== key))
                          }
                          aria-label={`Remove ${label}`}
                          className="absolute top-1 right-1 bg-ink/80 text-canvas p-0.5"
                        >
                          <XCircle className="w-3 h-3" />
                        </button>
                      </div>
                    ) : (
                      <label className="block py-3 text-[10px] uppercase tracking-editorial text-ink border border-dashed border-hairline hover:border-ink cursor-pointer">
                        + Add
                        <input
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={(e) => handleReferenceAngleUpload(key, e)}
                          disabled={uploadingImage}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="flex items-start gap-2 bg-linen/70 border border-hairline p-3 text-[11px] text-muted">
              <Info className="w-3.5 h-3.5 text-accent shrink-0 mt-0.5" />
              <p>
                <strong>Honest 3D Reconstruction Note:</strong> A single front photograph does not
                show the back or side seams, so the AI infers hidden surfaces. Uploading Back and
                Profile angles enables multi-view reconstruction with markedly higher accuracy.
              </p>
            </div>
          </div>

          {/* Direct GLB Upload Field when provider === 'custom_upload' */}
          {provider === 'custom_upload' ? (
            <div>
              <label className="editorial-label">3D Model File (.glb or .gltf, max 50 MB) *</label>
              <div className="border border-dashed border-hairline bg-linen/50 p-4">
                {directGlbUrl ? (
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-2 text-emerald-900 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      GLB uploaded & ready for inspection
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setDirectGlbUrl('');
                        setDirectGlbPath(null);
                      }}
                      className="text-red-800 underline text-[11px]"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <label className="flex flex-col items-center justify-center py-4 cursor-pointer text-center">
                    {uploadingGlb ? (
                      <Loader2 className="w-5 h-5 animate-spin text-muted mb-1.5" />
                    ) : (
                      <Box className="w-5 h-5 text-muted mb-1.5" />
                    )}
                    <span className="text-xs font-medium text-ink">
                      Upload Sculpted .GLB / .GLTF Garment
                    </span>
                    <input
                      type="file"
                      accept=".glb,.gltf,model/gltf-binary,model/gltf+json"
                      onChange={handleDirectGlbUpload}
                      disabled={uploadingGlb}
                      className="sr-only"
                    />
                  </label>
                )}
              </div>
            </div>
          ) : (
            /* AI Generation Parameters & Subject Preparation */
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="editorial-label">Subject Preparation</label>
                  <select
                    value={subjectMode}
                    onChange={(e) => setSubjectMode(e.target.value as 'full_body' | 'garment_only')}
                    className="editorial-input"
                  >
                    <option value="full_body">Full-Body Fashion Look</option>
                    <option value="garment_only">Garment-Focused Silhouette</option>
                  </select>
                </div>
                <div>
                  <label className="editorial-label">Texture Quality</label>
                  <select
                    value={textureQuality}
                    onChange={(e) => setTextureQuality(e.target.value as 'detailed' | 'standard')}
                    className="editorial-input"
                  >
                    <option value="detailed">Detailed PBR (Recommended)</option>
                    <option value="standard">Standard (Faster)</option>
                  </select>
                </div>
                <div>
                  <label className="editorial-label">Target Polycount</label>
                  <select
                    value={targetPolycount}
                    onChange={(e) => setTargetPolycount(Number(e.target.value))}
                    className="editorial-input"
                  >
                    <option value={20000}>20,000 (Mobile Optimized)</option>
                    <option value={35000}>35,000 (Balanced Studio)</option>
                    <option value={60000}>60,000 (High Detail)</option>
                  </select>
                </div>
                {provider === 'meshy' ? (
                  <div>
                    <label className="editorial-label">Mesh Topology</label>
                    <select
                      value={topology}
                      onChange={(e) => setTopology(e.target.value as 'triangle' | 'quad')}
                      className="editorial-input"
                    >
                      <option value="triangle">Triangle Mesh</option>
                      <option value="quad">Quad Mesh</option>
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end pb-2">
                    <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                      <input
                        type="checkbox"
                        checked={removeBackground}
                        onChange={(e) => setRemoveBackground(e.target.checked)}
                        className="accent-ink"
                      />
                      <span>Auto Background Removal</span>
                    </label>
                  </div>
                )}
              </div>
              <div className="flex flex-wrap gap-4">
                <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                  <input
                    type="checkbox"
                    checked={enablePbr}
                    onChange={(e) => setEnablePbr(e.target.checked)}
                    className="accent-ink"
                  />
                  <span>Generate PBR Maps (Roughness/Metallic)</span>
                </label>
                {provider === 'meshy' && (
                  <label className="inline-flex items-center gap-2 text-xs text-ink cursor-pointer">
                    <input
                      type="checkbox"
                      checked={removeBackground}
                      onChange={(e) => setRemoveBackground(e.target.checked)}
                      className="accent-ink"
                    />
                    <span>Auto Background Removal</span>
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Optional Creative Description */}
          <div>
            <label htmlFor="hero-notes" className="editorial-label">
              Optional Material & Generation Notes
            </label>
            <textarea
              id="hero-notes"
              rows={2}
              value={promptNotes}
              onChange={(e) => setPromptNotes(e.target.value)}
              placeholder="e.g. Heavy brushed wool overcoat with structured lapels, matte finish, natural draping..."
              className="editorial-input"
            />
          </div>

          {/* Target Placement Zone */}
          <div>
            <label className="editorial-label">Boutique Placement Zone</label>
            <select
              value={placementZone}
              onChange={(e) => setPlacementZone(e.target.value as HeroPlacementZone)}
              className="editorial-input"
            >
              {PLACEMENT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            disabled={startingJob || uploadingImage || uploadingGlb}
            className="btn-primary w-full"
          >
            {startingJob ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                {provider === 'custom_upload' ? 'Saving Asset...' : 'Submitting to AI Engine...'}
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                {provider === 'custom_upload'
                  ? 'Add 3D Hero Asset to Studio'
                  : `Generate 3D Hero with ${provider === 'tripo' ? 'Tripo AI' : 'Meshy AI'}`}
              </>
            )}
          </button>
        </form>

        {/* RIGHT COLUMN: Interactive 3D Inspection Viewport + Placement Tuner + Publish Controls */}
        <div className="xl:col-span-7 space-y-5">
          <div className="border border-hairline bg-white p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
              <div>
                <p className="text-[10px] uppercase tracking-widecaps text-muted">
                  Interactive Studio Stage
                </p>
                <h2 className="font-display text-2xl">
                  {selectedAsset
                    ? `${selectedAsset.title} (v${selectedAsset.version_number})`
                    : 'No Hero Asset Selected'}
                </h2>
              </div>
              {selectedAsset?.is_published && (
                <span className="inline-flex items-center gap-1.5 bg-emerald-50 text-emerald-900 border border-emerald-200 px-3 py-1 text-[10px] uppercase tracking-editorial font-medium">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Live on Storefront
                </span>
              )}
            </div>

            {selectedAsset ? (
              <>
                {selectedAsset.status === 'succeeded' && selectedAsset.model_url ? (
                  <Suspense
                    fallback={
                      <div className="h-[440px] bg-linen border border-hairline flex items-center justify-center text-xs uppercase tracking-editorial text-muted">
                        Initializing 3D Studio Viewport...
                      </div>
                    }
                  >
                    <HeroStudioPreview
                      modelUrl={selectedAsset.model_url}
                      title={selectedAsset.title}
                      scaleMultiplier={editScale}
                      rotationYDeg={editRotation}
                      elevationOffset={editElevation}
                    />
                  </Suspense>
                ) : selectedAsset.status === 'queued' || selectedAsset.status === 'processing' ? (
                  <div className="h-[360px] bg-linen/70 border border-hairline flex flex-col items-center justify-center p-8 text-center space-y-4">
                    <Loader2 className="w-8 h-8 animate-spin text-accent" />
                    <div>
                      <p className="text-[10px] uppercase tracking-widecaps text-accent">
                        {selectedAsset.provider.toUpperCase()} · {selectedAsset.status}
                      </p>
                      <h3 className="font-display text-2xl mt-1">
                        Reconstructing 3D Geometry & PBR Textures ({selectedAsset.progress}%)
                      </h3>
                      <p className="text-xs text-muted mt-1 max-w-md mx-auto">
                        {selectedAsset.reconstruction_notes}
                      </p>
                    </div>
                    <div className="w-64 h-1.5 bg-hairline overflow-hidden">
                      <div
                        className="h-full bg-ink transition-all duration-300"
                        style={{ width: `${Math.max(6, selectedAsset.progress)}%` }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCancelJob(selectedAsset.id)}
                      className="btn-secondary py-1.5 px-4 text-[10px]"
                    >
                      Cancel Generation
                    </button>
                  </div>
                ) : (
                  <div className="h-[260px] bg-red-50/70 border border-red-200 flex flex-col items-center justify-center p-6 text-center space-y-3">
                    <XCircle className="w-7 h-7 text-red-700" />
                    <p className="font-medium text-sm text-red-900">
                      Status: {selectedAsset.status.toUpperCase()}
                    </p>
                    {selectedAsset.error_message && (
                      <p className="text-xs text-red-800 max-w-md">{selectedAsset.error_message}</p>
                    )}
                    <button
                      type="button"
                      onClick={() => handleRegenerate(selectedAsset)}
                      className="btn-secondary py-2 px-4"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Regenerate from Reference Image
                    </button>
                  </div>
                )}

                {/* Transform & Placement Controls when model succeeded */}
                {selectedAsset.status === 'succeeded' && selectedAsset.model_url && (
                  <div className="space-y-4 pt-2">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 bg-linen/50 border border-hairline p-4">
                      <div>
                        <label className="editorial-label">
                          Scale Multiplier ({editScale.toFixed(2)}×)
                        </label>
                        <input
                          type="range"
                          min={0.5}
                          max={1.8}
                          step={0.05}
                          value={editScale}
                          onChange={(e) => setEditScale(Number(e.target.value))}
                          className="w-full accent-ink"
                        />
                      </div>
                      <div>
                        <label className="editorial-label">Rotation Y ({editRotation}°)</label>
                        <input
                          type="range"
                          min={-180}
                          max={180}
                          step={5}
                          value={editRotation}
                          onChange={(e) => setEditRotation(Number(e.target.value))}
                          className="w-full accent-ink"
                        />
                      </div>
                      <div>
                        <label className="editorial-label">
                          Elevation Offset ({editElevation.toFixed(2)}m)
                        </label>
                        <input
                          type="range"
                          min={-0.3}
                          max={0.45}
                          step={0.02}
                          value={editElevation}
                          onChange={(e) => setEditElevation(Number(e.target.value))}
                          className="w-full accent-ink"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                      <div>
                        <label className="editorial-label">3D World Placement</label>
                        <select
                          value={editPlacement}
                          onChange={(e) => setEditPlacement(e.target.value as HeroPlacementZone)}
                          className="editorial-input"
                        >
                          {PLACEMENT_OPTIONS.map((opt) => (
                            <option key={opt.value} value={opt.value}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="flex flex-wrap gap-2 justify-end">
                        <button
                          type="button"
                          onClick={handleSaveTransform}
                          disabled={savingTransform}
                          className="btn-secondary py-2.5 px-4"
                        >
                          <Save className="w-3.5 h-3.5" />
                          {savingTransform ? 'Saving...' : 'Save Transform'}
                        </button>
                        {selectedAsset.is_published ? (
                          <button
                            type="button"
                            onClick={() => handleUnpublish(selectedAsset)}
                            disabled={publishingId === selectedAsset.id}
                            className="btn-secondary py-2.5 px-4 border-red-300 text-red-900 hover:bg-red-900 hover:text-white"
                          >
                            Unpublish Hero
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handlePublish(selectedAsset, true)}
                            disabled={publishingId === selectedAsset.id}
                            className="btn-primary py-2.5 px-5"
                          >
                            <CheckCircle2 className="w-4 h-4" />
                            {publishingId === selectedAsset.id
                              ? 'Publishing...'
                              : 'Approve & Publish Live'}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <EmptyState
                icon={<Box className="w-8 h-8" />}
                title="No 3D Hero assets yet"
                description="Upload a fashion campaign photograph on the left to generate your first genuine 3D Hero model or upload an artist-crafted GLB."
              />
            )}
          </div>
        </div>
      </div>

      {/* Version History & Rollback Library */}
      <div className="border border-hairline bg-white">
        <div className="px-6 py-4 border-b border-hairline flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-muted" />
            <h2 className="font-display text-2xl">Hero Asset Library & Version Rollback</h2>
          </div>
          <span className="text-xs text-muted">
            {publishedHero
              ? `Active Live Hero: ${publishedHero.title} (v${publishedHero.version_number})`
              : 'No custom 3D hero published yet'}
          </span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs uppercase tracking-editorial text-muted">
            Loading 3D Hero asset history...
          </div>
        ) : assets.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            Generated and uploaded 3D hero models will appear here with full version rollback support.
          </div>
        ) : (
          <div className="divide-y divide-hairline">
            {assets.map((asset) => {
              const isSelected = asset.id === selectedAssetId;
              return (
                <div
                  key={asset.id}
                  className={`p-4 sm:px-6 flex flex-col md:flex-row md:items-center justify-between gap-4 transition-colors ${
                    isSelected ? 'bg-linen/60' : 'hover:bg-linen/30'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <img
                      src={asset.source_image_url}
                      alt={asset.title}
                      className="w-14 h-16 object-cover border border-hairline bg-linen shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[10px] uppercase tracking-editorial px-1.5 py-0.5 bg-stone text-ink">
                          v{asset.version_number}
                        </span>
                        <h3 className="font-medium text-sm text-ink truncate">{asset.title}</h3>
                        {asset.is_published && (
                          <span className="text-[10px] uppercase tracking-editorial px-2 py-0.5 bg-emerald-100 text-emerald-950 border border-emerald-300 font-medium">
                            Live Published
                          </span>
                        )}
                        <span className="text-[10px] uppercase tracking-editorial px-2 py-0.5 border border-hairline text-muted">
                          {asset.provider}
                        </span>
                        <span className="text-[10px] uppercase tracking-editorial text-muted">
                          · {asset.status}
                          {asset.status === 'processing' ? ` (${asset.progress}%)` : ''}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted mt-1">
                        Created {formatDateTime(asset.created_at)} · Zone: {asset.placement_zone}
                        {asset.reference_images?.length
                          ? ` · ${asset.reference_images.length + 1} angles`
                          : ' · Single view'}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedAssetId(asset.id)}
                      className="btn-secondary py-1.5 px-3 text-[10px]"
                    >
                      Inspect in 3D
                    </button>
                    <button
                      type="button"
                      onClick={() => handleRegenerate(asset)}
                      className="btn-ghost py-1.5 px-2.5 text-[10px]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Regenerate
                    </button>
                    {asset.status === 'succeeded' && asset.model_url && !asset.is_published && (
                      <button
                        type="button"
                        onClick={() => handlePublish(asset, false)}
                        disabled={publishingId === asset.id}
                        className="btn-primary py-1.5 px-3 text-[10px]"
                      >
                        {asset.is_approved ? 'Restore & Publish' : 'Publish Live'}
                      </button>
                    )}
                    {!asset.is_published && (
                      <button
                        type="button"
                        onClick={() => handleDeleteAsset(asset)}
                        aria-label={`Delete ${asset.title}`}
                        className="p-2 text-red-800 hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
