import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowRight,
  Compass,
  Eye,
  Layers,
  Pause,
  Play,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  Category,
  Collection,
  Hero3DAsset,
  HomepageSection,
  Product,
  PromotionalBanner,
  StoreSettings,
  WorldSceneConfig,
} from '@/types/database';
import { formatMoney, getEffectivePrice } from '@/lib/format';
import { NormalizedGLTFModel } from '../NormalizedGLTFModel';
import { detectWebGLSupport, isLowPowerDevice, usePrefersReducedMotion } from '../webglSupport';
import { BoutiqueArchitecture } from './BoutiqueArchitecture';
import { ProductDisplayPlinth } from './ProductDisplayPlinth';
import { CollectionWings } from './CollectionWingDisplay';
import { EditorialLookbookGallery } from './EditorialLookbookGallery';
import { ProductInspectionDrawer } from './ProductInspectionDrawer';
import {
  BOUTIQUE_WAYPOINTS,
  type BoutiqueWaypoint,
  clampProgress,
  getActiveZoneForProgress,
  getLightingAtmosphere,
  sampleWorldCamera,
} from './worldConfig';

const CHAIR_TINT = { fabric: '#4B3A32', mango: '#4B3A32', velvet: '#4B3A32', cloth: '#4B3A32' };

// Preload core entrance assets immediately; deeper wing GLBs load progressively
[
  '/models/showroom/Corset.glb',
  '/models/showroom/modern_ceiling_lamp_01.glb',
  '/models/showroom/SheenChair.glb',
  '/models/showroom/marble_bust_01.glb',
].forEach((p) => useGLTF.preload(p));

class WorldErrorBoundary extends Component<
  { fallback: React.ReactNode; children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) return this.props.fallback;
    return this.props.children;
  }
}

interface FocusOverride {
  cameraPosition: [number, number, number];
  lookAt: [number, number, number];
  label: string;
}

function ScrollCameraRig({
  scrollProgressRef,
  focusOverride,
  paused,
  reducedMotion,
}: {
  scrollProgressRef: React.MutableRefObject<number>;
  focusOverride: FocusOverride | null;
  paused: boolean;
  reducedMotion: boolean;
}) {
  const { camera } = useThree();
  const smoothedProgress = useRef(0);
  const currentLookAt = useRef(new THREE.Vector3(0, 1.2, -0.35));
  const focusPosVec = useMemo(() => new THREE.Vector3(), []);
  const focusTargetVec = useMemo(() => new THREE.Vector3(), []);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const dampSpeed = reducedMotion ? 18 : 4.2;

    if (focusOverride) {
      focusPosVec.set(...focusOverride.cameraPosition);
      focusTargetVec.set(...focusOverride.lookAt);

      camera.position.x = THREE.MathUtils.damp(camera.position.x, focusPosVec.x, dampSpeed, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, focusPosVec.y, dampSpeed, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, focusPosVec.z, dampSpeed, dt);

      currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, focusTargetVec.x, dampSpeed, dt);
      currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, focusTargetVec.y, dampSpeed, dt);
      currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, focusTargetVec.z, dampSpeed, dt);

      camera.lookAt(currentLookAt.current);
      return;
    }

    smoothedProgress.current = THREE.MathUtils.damp(
      smoothedProgress.current,
      scrollProgressRef.current,
      reducedMotion ? 20 : 5.2,
      dt
    );

    const sampled = sampleWorldCamera(smoothedProgress.current);

    let swayX = 0;
    let swayY = 0;
    if (!paused && !reducedMotion) {
      const t = state.clock.elapsedTime;
      swayX = Math.sin(t * 0.32) * 0.055 + state.pointer.x * 0.16;
      swayY = Math.cos(t * 0.25) * 0.022 + state.pointer.y * 0.07;
    }

    camera.position.x = THREE.MathUtils.damp(camera.position.x, sampled.position.x + swayX, 5.5, dt);
    camera.position.y = THREE.MathUtils.damp(camera.position.y, sampled.position.y + swayY, 5.5, dt);
    camera.position.z = THREE.MathUtils.damp(camera.position.z, sampled.position.z, 5.5, dt);

    currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, sampled.target.x, 5.5, dt);
    currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, sampled.target.y, 5.5, dt);
    currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, sampled.target.z, 5.5, dt);

    camera.lookAt(currentLookAt.current);
  });

  return null;
}

function HeroCenterpieceDisplay({
  publishedHero,
  paused,
  reducedMotion,
  position,
  baseHeight = 1.05,
}: {
  publishedHero: Hero3DAsset | null;
  paused: boolean;
  reducedMotion: boolean;
  position: [number, number, number];
  baseHeight?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const baseRotRad = ((publishedHero?.rotation_y_deg ?? 8) * Math.PI) / 180;

  useFrame((_state, delta) => {
    if (!groupRef.current || paused || reducedMotion) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.12;
  });

  const heroUrl = publishedHero?.model_url || '/models/showroom/Corset.glb';
  const targetH = baseHeight * Number(publishedHero?.scale_multiplier ?? 1);
  const elevOffset = Number(publishedHero?.elevation_offset ?? 0);

  return (
    <group
      ref={groupRef}
      position={[position[0], position[1] + elevOffset, position[2]]}
      rotation={[0, baseRotRad, 0]}
    >
      <NormalizedGLTFModel url={heroUrl} targetHeight={targetH} envMapIntensity={1.25} />
    </group>
  );
}

function WorldLoadingScreen() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-canvas/88 backdrop-blur-sm transition-opacity duration-300">
      <p className="text-[10px] uppercase tracking-widecaps text-accent mb-2">
        Entering Flagship 3D Boutique
      </p>
      <p className="font-display text-2xl text-ink mb-4">Preparing Architecture & Garments</p>
      <div className="w-56 h-[2px] bg-hairline overflow-hidden">
        <div
          className="h-full bg-ink transition-all duration-200"
          style={{ width: `${Math.min(100, Math.round(progress))}%` }}
        />
      </div>
    </div>
  );
}

export interface VirtualBoutiqueWorldProps {
  settings: StoreSettings | null;
  currencySymbol: string;
  sections: HomepageSection[];
  banners: PromotionalBanner[];
  categories: Category[];
  collections: Collection[];
  allProducts: Product[];
  featuredProducts: Product[];
  publishedHero: Hero3DAsset | null;
  worldConfig: WorldSceneConfig | null;
  onSwitchToEditorialMode: () => void;
  onSubscribeNewsletter: (email: string) => Promise<void>;
}

/**
 * Complete Connected Scroll-Driven 3D Virtual Fashion Boutique:
 * - Zone 1: Grand Flagship Entrance & Published AI 3D Hero Atrium
 * - Zone 2: Main Fashion Showroom (sculpted mannequins, racks, mirrors, travertine consoles + live DB products)
 * - Zone 3: Dynamic Collection Pavilions (adapts to admin-created collections)
 * - Zone 4: Brand Story, Fashion Campaign & Lookbook Salon
 */
export function VirtualBoutiqueWorld({
  settings,
  currencySymbol,
  sections,
  banners,
  collections,
  allProducts,
  featuredProducts,
  publishedHero,
  worldConfig,
  onSwitchToEditorialMode,
  onSubscribeNewsletter,
}: VirtualBoutiqueWorldProps) {
  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const lowPower = useMemo(() => isLowPowerDevice(), []);
  const reducedMotion = usePrefersReducedMotion();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const scrollProgressRef = useRef(0);

  const [scrollPercent, setScrollPercent] = useState(0);
  const [maxReachedProgress, setMaxReachedProgress] = useState(0.25);
  const [activeZone, setActiveZone] = useState<BoutiqueWaypoint>(BOUTIQUE_WAYPOINTS[0]);
  const [paused, setPaused] = useState(false);
  const [focusOverride, setFocusOverride] = useState<FocusOverride | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [activeCollection, setActiveCollection] = useState<Collection | null>(null);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const atmosphere = useMemo(
    () => getLightingAtmosphere(worldConfig?.ambient_lighting_preset),
    [worldConfig?.ambient_lighting_preset]
  );

  // Curated products displayed physically in Zone 2 Showroom (real DB products only!)
  const showroomProducts = useMemo(() => {
    const curatedIds = worldConfig?.featured_product_ids || [];
    const byId = new Map(allProducts.map((p) => [p.id, p]));
    const picked: Product[] = [];
    for (const id of curatedIds) {
      const found = byId.get(id);
      if (found) picked.push(found);
    }
    const fallbackPool = featuredProducts.length > 0 ? featuredProducts : allProducts;
    for (const p of fallbackPool) {
      if (picked.length >= 6) break;
      if (!picked.some((x) => x.id === p.id)) picked.push(p);
    }
    return picked.slice(0, 6);
  }, [allProducts, featuredProducts, worldConfig?.featured_product_ids]);

  // Order collections by admin-configured display order when present
  const orderedCollections = useMemo(() => {
    const orderIds = worldConfig?.collection_display_order || [];
    if (orderIds.length === 0) return collections;
    const rank = new Map(orderIds.map((id, i) => [id, i]));
    return [...collections].sort((a, b) => {
      const ra = rank.has(a.id) ? rank.get(a.id)! : 999;
      const rb = rank.has(b.id) ? rank.get(b.id)! : 999;
      return ra - rb;
    });
  }, [collections, worldConfig?.collection_display_order]);

  // Progressive preloading of deeper boutique GLB assets after mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      [
        '/models/boutique/couture_mannequin_coat.glb',
        '/models/boutique/couture_mannequin_dress.glb',
        '/models/boutique/boutique_garment_rack.glb',
        '/models/boutique/arched_atelier_mirror.glb',
        '/models/boutique/travertine_display_table.glb',
        '/models/boutique/boutique_shelving_unit.glb',
      ].forEach((p) => useGLTF.preload(p));
      setMaxReachedProgress((prev) => Math.max(prev, 0.45));
    }, 650);
    return () => window.clearTimeout(timer);
  }, []);

  // Scroll listener mapping page scroll smoothly to the 3D architectural camera path
  useEffect(() => {
    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clampProgress(-rect.top / scrollable);

      // Exit focused inspection when the user intentionally scrolls away
      if (Math.abs(raw - scrollProgressRef.current) > 0.012) {
        setFocusOverride(null);
        setActiveCollection(null);
      }

      scrollProgressRef.current = raw;
      setScrollPercent(Math.round(raw * 100));
      setActiveZone(getActiveZoneForProgress(raw));
      setMaxReachedProgress((prev) => Math.max(prev, raw + 0.35));
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const jumpToWaypoint = useCallback((waypoint: BoutiqueWaypoint) => {
    setFocusOverride(null);
    setActiveCollection(null);
    const el = containerRef.current;
    if (!el) return;
    const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
    const targetTop = el.offsetTop + waypoint.scrollProgress * scrollable;
    window.scrollTo({
      top: targetTop,
      behavior: reducedMotion ? 'auto' : 'smooth',
    });
  }, [reducedMotion]);

  const handleSelectProductIn3D = useCallback((product: Product, worldPos: [number, number, number]) => {
    const signX = worldPos[0] >= 0 ? -1 : 1;
    setFocusOverride({
      cameraPosition: [worldPos[0] + signX * 1.45, 1.48, worldPos[2] + 1.85],
      lookAt: [worldPos[0], 1.25, worldPos[2]],
      label: product.name,
    });
    setSelectedProduct(product);
  }, []);

  const handleSelectCollectionIn3D = useCallback(
    (collection: Collection, camPos: [number, number, number], target: [number, number, number]) => {
      setActiveCollection(collection);
      setFocusOverride({
        cameraPosition: camPos,
        lookAt: target,
        label: collection.name,
      });
    },
    []
  );

  // Resolve real database copy cleanly (zero fake hardcoded brand stories)
  const heroSection = sections.find((s) => s.section_type === 'hero');
  const brandStorySection = sections.find(
    (s) => s.section_type === 'brand_story' || s.section_type === 'brand_intro'
  );

  const entranceTitle =
    worldConfig?.entrance_headline?.trim() ||
    heroSection?.title?.trim() ||
    settings?.brand_name?.trim() ||
    'Virtual Fashion Flagship';
  const entranceSubtitle =
    worldConfig?.entrance_subtitle?.trim() ||
    heroSection?.subtitle?.trim() ||
    settings?.tagline?.trim() ||
    '';
  const entranceDescription =
    heroSection?.description?.trim() || settings?.brand_description?.trim() || '';
  const entranceCtaText =
    worldConfig?.entrance_cta_text?.trim() || heroSection?.cta_text?.trim() || 'Explore Catalog';
  const entranceCtaLink =
    worldConfig?.entrance_cta_link?.trim() || heroSection?.cta_link?.trim() || '/shop';

  const showroomTitle = worldConfig?.showroom_title?.trim() || 'Main Fashion Showroom';
  const showroomDescription =
    worldConfig?.showroom_description?.trim() ||
    'Explore live garments directly on boutique pedestals. Click any piece to inspect sizing, availability, and order with Cash on Delivery.';

  const editorialTitle =
    worldConfig?.editorial_title?.trim() ||
    brandStorySection?.title?.trim() ||
    (settings?.brand_name ? `The House of ${settings.brand_name}` : 'Maison & Lookbook Salon');
  const editorialSubtitle =
    worldConfig?.editorial_subtitle?.trim() || brandStorySection?.subtitle?.trim() || 'Editorial Salon';
  const editorialStory =
    worldConfig?.editorial_story?.trim() ||
    brandStorySection?.description?.trim() ||
    settings?.brand_description?.trim() ||
    '';

  const showroomSlots: Array<{ pos: [number, number, number]; rotY: number }> = [
    { pos: [-1.58, 0, -8.8], rotY: 0.36 },
    { pos: [1.58, 0, -8.8], rotY: -0.36 },
    { pos: [-1.72, 0, -13.1], rotY: 0.28 },
    { pos: [1.72, 0, -13.1], rotY: -0.28 },
    { pos: [-1.52, 0, -16.9], rotY: 0.24 },
    { pos: [1.52, 0, -16.9], rotY: -0.24 },
  ];

  const relatedToSelected = useMemo(() => {
    if (!selectedProduct) return [];
    return allProducts
      .filter(
        (p) =>
          p.id !== selectedProduct.id &&
          (p.collection_id === selectedProduct.collection_id ||
            p.category_id === selectedProduct.category_id)
      )
      .slice(0, 4);
  }, [allProducts, selectedProduct]);

  const handleNewsletter = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newsletterEmail.trim()) return;
    setSubscribing(true);
    try {
      await onSubscribeNewsletter(newsletterEmail);
      setNewsletterEmail('');
    } finally {
      setSubscribing(false);
    }
  };

  if (!webglSupported) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[11px] uppercase tracking-widecaps text-accent">Adaptive Experience</p>
        <h1 className="font-display text-4xl text-ink">{entranceTitle}</h1>
        <p className="text-sm text-muted max-w-lg mx-auto">
          Your browser does not have WebGL enabled for the interactive 3D boutique walkthrough. Switch
          to our Editorial Catalog view for full shopping and Cash on Delivery checkout.
        </p>
        <button type="button" onClick={onSwitchToEditorialMode} className="btn-primary">
          Open Editorial Storefront
        </button>
      </div>
    );
  }

  const hudSurface = atmosphere.isDarkTheme
    ? 'bg-ink/78 text-canvas border-canvas/15'
    : 'bg-canvas/84 text-ink border-hairline';
  const hudMuted = atmosphere.isDarkTheme ? 'text-canvas/70' : 'text-muted';

  const heroInEntrance = !publishedHero || publishedHero.placement_zone === 'entrance_centerpiece';
  const heroInShowroom = publishedHero?.placement_zone === 'showroom_rotunda';
  const heroInCollections = publishedHero?.placement_zone === 'collection_focal';

  return (
    <>
      {/* Continuous 440vh Scroll Track driving the sticky full-viewport 3D Virtual Boutique */}
      <div ref={containerRef} className="relative w-full h-[440vh]">
        <div className="sticky top-16 lg:top-20 h-[calc(100dvh-4rem)] lg:h-[calc(100dvh-5rem)] w-full overflow-hidden select-none">
          <WorldLoadingScreen />

          <WorldErrorBoundary
            fallback={
              <div className="w-full h-full flex flex-col items-center justify-center bg-linen px-6 text-center space-y-4">
                <p className="font-display text-3xl text-ink">3D Boutique paused</p>
                <p className="text-sm text-muted max-w-md">
                  Unable to initialize the interactive 3D graphics context on this device.
                </p>
                <button type="button" onClick={onSwitchToEditorialMode} className="btn-primary">
                  Switch to Editorial View
                </button>
              </div>
            }
          >
            <Canvas
              shadows={!lowPower ? 'percentage' : true}
              dpr={lowPower ? [1, 1.35] : [1, 2]}
              camera={{ position: [0.15, 1.56, 4.35], fov: 40, near: 0.1, far: 60 }}
              gl={{
                antialias: true,
                powerPreference: 'high-performance',
                toneMapping: THREE.ACESFilmicToneMapping,
                toneMappingExposure: atmosphere.exposure,
              }}
            >
              <color attach="background" args={[atmosphere.background]} />
              <fog attach="fog" args={[atmosphere.fogColor, atmosphere.fogNear, atmosphere.fogFar]} />

              <Suspense fallback={null}>
                <Environment
                  files="/hdri/fashion_studio_1k.hdr"
                  environmentIntensity={atmosphere.envIntensity}
                />
              </Suspense>

              {/* Master Architectural Lighting synced with Admin Atmosphere Preset */}
              <ambientLight intensity={atmosphere.ambientIntensity} color={atmosphere.ambientColor} />

              {/* Primary warm gallery skylight */}
              <directionalLight
                position={[3.2, 5.2, 4.0]}
                intensity={atmosphere.keyIntensity}
                color={atmosphere.keyColor}
                castShadow
                shadow-mapSize={lowPower ? [1024, 1024] : [2048, 2048]}
                shadow-camera-near={0.5}
                shadow-camera-far={22}
                shadow-camera-left={-6}
                shadow-camera-right={6}
                shadow-camera-top={6}
                shadow-camera-bottom={-6}
                shadow-bias={-0.0003}
                shadow-normalBias={0.025}
              />

              {/* Cool gallery rim light for garment silhouette separation */}
              <directionalLight
                position={[-4.0, 3.6, -18.0]}
                intensity={atmosphere.rimIntensity}
                color={atmosphere.rimColor}
              />

              {/* Zone-targeted Museum Spotlights */}
              <spotLight
                position={[0, 3.9, 0.4]}
                angle={0.48}
                penumbra={0.85}
                intensity={atmosphere.spotIntensity}
                distance={9}
                decay={2}
                color={atmosphere.spotColor}
              />
              <spotLight
                position={[0, 4.1, -11.5]}
                angle={0.56}
                penumbra={0.85}
                intensity={atmosphere.spotIntensity * 0.95}
                distance={14}
                decay={2}
                color={atmosphere.spotColor}
              />
              <spotLight
                position={[0, 4.1, -25.2]}
                angle={0.58}
                penumbra={0.85}
                intensity={atmosphere.spotIntensity * 0.9}
                distance={14}
                decay={2}
                color={atmosphere.spotColor}
              />
              <spotLight
                position={[0, 4.0, -37.5]}
                angle={0.62}
                penumbra={0.85}
                intensity={atmosphere.spotIntensity * 0.85}
                distance={14}
                decay={2}
                color={atmosphere.spotColor}
              />

              {/* One Continuous Connected Flagship Architectural Building */}
              <Suspense fallback={null}>
                <BoutiqueArchitecture isDarkTheme={atmosphere.isDarkTheme} />

                {/* ========================================================= */}
                {/* ZONE 1: GRAND ENTRANCE & AI 3D HERO ATRIUM (z: +4 to -4) */}
                {/* ========================================================= */}
                <HeroCenterpieceDisplay
                  publishedHero={heroInEntrance ? publishedHero : null}
                  paused={paused}
                  reducedMotion={reducedMotion}
                  position={[0, 0.76, -0.2]}
                  baseHeight={1.08}
                />

                <NormalizedGLTFModel
                  url="/models/showroom/modern_ceiling_lamp_01.glb"
                  targetHeight={0.72}
                  position={[0, 4.46, -0.2]}
                  alignTop
                  castShadow={false}
                />

                {/* Left Curated Entrance Accessories Plinth */}
                <NormalizedGLTFModel
                  url="/models/showroom/MaterialsVariantsShoe.glb"
                  targetMaxExtent={0.34}
                  position={[-1.92, 0.58, 0.42]}
                  rotation={[0, 0.55, 0]}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/SunglassesKhronos.glb"
                  targetMaxExtent={0.2}
                  position={[-1.68, 0.58, 0.54]}
                  rotation={[0, -0.4, 0]}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/marble_bust_01.glb"
                  targetHeight={0.58}
                  position={[-2.35, 0.98, -1.65]}
                  rotation={[0, 0.42, 0]}
                />

                {/* Right Entrance Velvet Salon */}
                <NormalizedGLTFModel
                  url="/models/showroom/SheenChair.glb"
                  targetHeight={0.86}
                  position={[2.05, 0, -0.25]}
                  rotation={[0, -0.68, 0]}
                  materialTintOverrides={CHAIR_TINT}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/potted_plant_02.glb"
                  targetHeight={1.24}
                  position={[2.68, 0, -1.85]}
                  rotation={[0, -0.45, 0]}
                />

                <ContactShadows
                  position={[0, 0.004, -0.3]}
                  opacity={atmosphere.isDarkTheme ? 0.55 : 0.36}
                  scale={8.5}
                  blur={2.1}
                  far={2.8}
                  resolution={lowPower ? 256 : 512}
                  color="#1E1A16"
                />

                {/* ========================================================= */}
                {/* ZONE 2: MAIN FASHION SHOWROOM (z: -6 to -18.5)           */}
                {/* ========================================================= */}
                {(worldConfig?.showroom_enabled ?? true) && maxReachedProgress >= 0.15 && (
                  <group>
                    {/* Sculpted Couture Wool Overcoat & Pleated Silk Dress Mannequins */}
                    <NormalizedGLTFModel
                      url="/models/boutique/couture_mannequin_coat.glb"
                      targetHeight={1.74}
                      position={[-2.45, 0.26, -10.8]}
                      rotation={[0, 0.34, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/couture_mannequin_dress.glb"
                      targetHeight={1.74}
                      position={[2.45, 0.26, -10.8]}
                      rotation={[0, -0.34, 0]}
                    />

                    {/* Luxury Brushed-Brass Garment Racks with Draped Atelier Garments */}
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_garment_rack.glb"
                      targetHeight={1.72}
                      position={[-4.22, 0, -9.2]}
                      rotation={[0, Math.PI / 2, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_garment_rack.glb"
                      targetHeight={1.72}
                      position={[4.22, 0, -9.2]}
                      rotation={[0, -Math.PI / 2, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_garment_rack.glb"
                      targetHeight={1.72}
                      position={[-4.22, 0, -15.8]}
                      rotation={[0, Math.PI / 2, 0]}
                    />

                    {/* Architectural Walnut & Brass Wall Shelving */}
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_shelving_unit.glb"
                      targetHeight={2.28}
                      position={[-4.65, 0, -12.6]}
                      rotation={[0, Math.PI / 2, 0]}
                    />

                    {/* Parisian Full-Length Arched Gilded Boutique Mirror */}
                    <NormalizedGLTFModel
                      url="/models/boutique/arched_atelier_mirror.glb"
                      targetHeight={2.05}
                      position={[4.15, 0, -14.8]}
                      rotation={[0, -Math.PI * 0.65, 0]}
                    />

                    {/* Center Fluted Travertine Display Console with Folded Knitwear + Footwear */}
                    <NormalizedGLTFModel
                      url="/models/boutique/travertine_display_table.glb"
                      targetHeight={1.04}
                      position={[0, 0, -14.2]}
                      rotation={[0, 0, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/MaterialsVariantsShoe.glb"
                      targetMaxExtent={0.3}
                      position={[0.42, 0.82, -14.18]}
                      rotation={[0, -0.45, 0]}
                    />

                    {/* Overhead Showroom Architectural Pendants */}
                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.72}
                      position={[0, 4.46, -10.8]}
                      alignTop
                      castShadow={false}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.72}
                      position={[0, 4.46, -14.8]}
                      alignTop
                      castShadow={false}
                    />

                    {/* If admin assigned the published 3D Hero to the Showroom Rotunda */}
                    {heroInShowroom && publishedHero && (
                      <HeroCenterpieceDisplay
                        publishedHero={publishedHero}
                        paused={paused}
                        reducedMotion={reducedMotion}
                        position={[0, 0.82, -11.4]}
                        baseHeight={1.1}
                      />
                    )}

                    {/* Dynamic Live Database Products Mounted Directly on Showroom Plinths */}
                    {showroomProducts.map((product, idx) => {
                      const slot = showroomSlots[idx];
                      if (!slot) return null;
                      return (
                        <ProductDisplayPlinth
                          key={product.id}
                          product={product}
                          position={slot.pos}
                          rotationY={slot.rotY}
                          currencySymbol={currencySymbol}
                          isSelected={selectedProduct?.id === product.id}
                          onSelect={handleSelectProductIn3D}
                        />
                      );
                    })}
                  </group>
                )}

                {/* ========================================================= */}
                {/* ZONE 3: DYNAMIC COLLECTION PAVILIONS (z: -20 to -30.5)   */}
                {/* ========================================================= */}
                {(worldConfig?.collections_wing_enabled ?? true) && maxReachedProgress >= 0.35 && (
                  <group>
                    {/* Rotunda Centerpiece (Published AI Hero if assigned here, or sculpted dress couture) */}
                    {heroInCollections && publishedHero ? (
                      <HeroCenterpieceDisplay
                        publishedHero={publishedHero}
                        paused={paused}
                        reducedMotion={reducedMotion}
                        position={[0, 0.42, -25.4]}
                        baseHeight={1.25}
                      />
                    ) : (
                      <NormalizedGLTFModel
                        url="/models/boutique/couture_mannequin_coat.glb"
                        targetHeight={1.76}
                        position={[0, 0.42, -25.4]}
                        rotation={[0, 0.2, 0]}
                      />
                    )}

                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.72}
                      position={[0, 4.46, -25.4]}
                      alignTop
                      castShadow={false}
                    />

                    {/* Live Collections Configured by Admin */}
                    <CollectionWings
                      collections={orderedCollections}
                      allProducts={allProducts}
                      currencySymbol={currencySymbol}
                      activeCollectionId={activeCollection?.id ?? null}
                      selectedProductId={selectedProduct?.id ?? null}
                      onSelectCollection={handleSelectCollectionIn3D}
                      onSelectProduct={handleSelectProductIn3D}
                    />
                  </group>
                )}

                {/* ========================================================= */}
                {/* ZONE 4: EDITORIAL & LOOKBOOK SALON (z: -32 to -42)       */}
                {/* ========================================================= */}
                {(worldConfig?.editorial_salon_enabled ?? true) && maxReachedProgress >= 0.6 && (
                  <group>
                    <EditorialLookbookGallery worldConfig={worldConfig} banners={banners} />

                    <NormalizedGLTFModel
                      url="/models/showroom/SheenChair.glb"
                      targetHeight={0.86}
                      position={[-2.2, 0, -37.6]}
                      rotation={[0, 0.58, 0]}
                      materialTintOverrides={CHAIR_TINT}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/SheenChair.glb"
                      targetHeight={0.86}
                      position={[2.2, 0, -37.6]}
                      rotation={[0, -0.58, 0]}
                      materialTintOverrides={CHAIR_TINT}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/travertine_display_table.glb"
                      targetHeight={0.86}
                      position={[0, 0, -38.4]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/potted_plant_02.glb"
                      targetHeight={1.32}
                      position={[-3.85, 0, -35.8]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/potted_plant_02.glb"
                      targetHeight={1.32}
                      position={[3.85, 0, -35.8]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.74}
                      position={[0, 4.46, -37.8]}
                      alignTop
                      castShadow={false}
                    />
                  </group>
                )}
              </Suspense>

              <ScrollCameraRig
                scrollProgressRef={scrollProgressRef}
                focusOverride={focusOverride}
                paused={paused}
                reducedMotion={reducedMotion}
              />
            </Canvas>
          </WorldErrorBoundary>

          {/* =============================================================== */}
          {/* TOP-LEFT ARCHITECTURAL COMPASS & ACTIVE ZONE INDICATOR          */}
          {/* =============================================================== */}
          <div className="pointer-events-none absolute top-4 left-4 sm:top-6 sm:left-6 z-10 flex flex-col gap-2">
            <div className={`pointer-events-auto border px-3.5 py-2 backdrop-blur-md ${hudSurface}`}>
              <div className="flex items-center gap-2">
                <Compass className="w-3.5 h-3.5 text-accent shrink-0" />
                <span className="text-[10px] uppercase tracking-widecaps text-accent font-medium">
                  {activeZone.index} · {activeZone.label}
                </span>
                <span className={`text-[10px] tabular-nums ${hudMuted}`}>({scrollPercent}%)</span>
              </div>
              <p className={`text-xs mt-0.5 ${hudMuted}`}>
                {focusOverride ? `Inspecting · ${focusOverride.label}` : activeZone.subtitle}
              </p>
            </div>

            {publishedHero && activeZone.id === 'entrance' && (
              <div
                className={`pointer-events-auto inline-flex items-center gap-1.5 border px-3 py-1.5 backdrop-blur-md text-[10px] uppercase tracking-editorial ${hudSurface}`}
              >
                <Sparkles className="w-3 h-3 text-accent" />
                <span>3D Hero · {publishedHero.title}</span>
              </div>
            )}

            {focusOverride && (
              <button
                type="button"
                onClick={() => {
                  setFocusOverride(null);
                  setActiveCollection(null);
                }}
                className="pointer-events-auto inline-flex items-center gap-1.5 bg-ink text-canvas px-3 py-1.5 text-[10px] uppercase tracking-editorial hover:bg-ink/85 transition-colors self-start"
              >
                <X className="w-3 h-3" />
                Return to Walkthrough
              </button>
            )}
          </div>

          {/* =============================================================== */}
          {/* TOP-RIGHT ACCESSIBLE VIEW & MOTION CONTROLS                     */}
          {/* =============================================================== */}
          <div className="absolute top-4 right-4 sm:top-6 sm:right-6 z-10 flex items-center gap-1.5">
            {!reducedMotion && (
              <button
                type="button"
                onClick={() => setPaused((p) => !p)}
                className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-[10px] uppercase tracking-editorial backdrop-blur-md transition-colors hover:border-ink ${hudSurface}`}
              >
                {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
                <span className="hidden sm:inline">{paused ? 'Resume' : 'Pause'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => jumpToWaypoint(BOUTIQUE_WAYPOINTS[0])}
              aria-label="Return to boutique entrance"
              className={`inline-flex items-center justify-center border p-1.5 backdrop-blur-md transition-colors hover:border-ink ${hudSurface}`}
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={onSwitchToEditorialMode}
              className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-[10px] uppercase tracking-editorial backdrop-blur-md transition-colors hover:border-ink ${hudSurface}`}
            >
              <Eye className="w-3 h-3" />
              <span>2D Editorial</span>
            </button>
          </div>

          {/* =============================================================== */}
          {/* CONTEXTUAL ZONE EDITORIAL OVERLAY (Tasteful & Non-Intrusive)    */}
          {/* =============================================================== */}
          <div className="pointer-events-none absolute inset-x-4 sm:inset-x-6 bottom-20 sm:bottom-24 z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            {/* Zone 1: Entrance Campaign Typography */}
            {activeZone.id === 'entrance' && !focusOverride && (
              <div
                className={`pointer-events-auto max-w-md border p-5 sm:p-6 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                {entranceSubtitle && (
                  <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium">
                    {entranceSubtitle}
                  </p>
                )}
                <h1 className="font-display text-3xl sm:text-4xl font-medium leading-[1.06]">
                  {entranceTitle}
                </h1>
                {entranceDescription && (
                  <p className={`text-xs sm:text-sm leading-relaxed line-clamp-3 ${hudMuted}`}>
                    {entranceDescription}
                  </p>
                )}
                <div className="flex flex-wrap items-center gap-2.5 pt-1">
                  <Link to={entranceCtaLink} className="btn-primary py-2.5 px-5">
                    {entranceCtaText}
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => jumpToWaypoint(BOUTIQUE_WAYPOINTS[1])}
                    className={`inline-flex items-center gap-1.5 border px-4 py-2.5 text-[11px] uppercase tracking-editorial transition-colors ${
                      atmosphere.isDarkTheme
                        ? 'border-canvas/40 text-canvas hover:bg-canvas hover:text-ink'
                        : 'border-ink text-ink hover:bg-ink hover:text-canvas'
                    }`}
                  >
                    Enter Showroom
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

            {/* Zone 2: Main Showroom Live Product Rail */}
            {activeZone.id === 'showroom' && !focusOverride && (
              <div
                className={`pointer-events-auto w-full max-w-2xl border p-4 sm:p-5 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-widecaps text-accent">
                      Live Showroom Inventory
                    </p>
                    <h2 className="font-display text-2xl leading-tight">{showroomTitle}</h2>
                  </div>
                  <Link
                    to="/shop"
                    className="text-[10px] uppercase tracking-editorial underline underline-offset-4 hover:opacity-75"
                  >
                    Full Catalog ({allProducts.length})
                  </Link>
                </div>

                {showroomProducts.length > 0 ? (
                  <div className="flex gap-2 overflow-x-auto pb-1">
                    {showroomProducts.map((prod, idx) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => {
                          const slot = showroomSlots[idx];
                          handleSelectProductIn3D(prod, slot ? slot.pos : [0, 0, -12]);
                        }}
                        className="shrink-0 text-left border border-hairline bg-white/95 text-ink px-3 py-2 hover:border-ink transition-colors min-w-[156px]"
                      >
                        <p className="font-display text-sm truncate">{prod.name}</p>
                        <p className="text-[10px] text-muted mt-0.5">
                          {formatMoney(getEffectivePrice(prod), currencySymbol)}
                          {prod.model_3d_url ? ' · 3D' : ''}
                        </p>
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <p className={`text-xs ${hudMuted}`}>
                      {showroomDescription} No products have been published to the database yet.
                    </p>
                    <Link to="/admin/login" className="btn-primary py-2 px-4">
                      <Layers className="w-3.5 h-3.5" />
                      Add Products in Admin
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Zone 3: Collection Pavilions Selector */}
            {activeZone.id === 'collections' && (
              <div
                className={`pointer-events-auto w-full max-w-2xl border p-4 sm:p-5 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-widecaps text-accent">
                      Collection Pavilions
                    </p>
                    <h2 className="font-display text-2xl leading-tight">
                      {activeCollection ? activeCollection.name : 'Explore Curated Collections'}
                    </h2>
                  </div>
                  {activeCollection && (
                    <Link
                      to={`/shop?collection=${encodeURIComponent(activeCollection.slug)}`}
                      className="btn-primary py-2 px-4 shrink-0"
                    >
                      Shop Wing
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>
                  )}
                </div>

                {activeCollection?.description && (
                  <p className={`text-xs leading-relaxed ${hudMuted}`}>{activeCollection.description}</p>
                )}

                {orderedCollections.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {orderedCollections.slice(0, 6).map((col, idx) => {
                      const isLeft = idx % 2 === 0;
                      const zPos = [-22.2, -22.2, -26.2, -26.2, -29.4, -29.4][idx] ?? -25;
                      const isSelected = activeCollection?.id === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() =>
                            handleSelectCollectionIn3D(
                              col,
                              [isLeft ? -0.4 : 0.4, 1.56, zPos + 1.8],
                              [isLeft ? -3.8 : 3.8, 1.45, zPos]
                            )
                          }
                          className={`px-3 py-1.5 text-[11px] uppercase tracking-editorial border transition-colors ${
                            isSelected
                              ? 'bg-ink text-canvas border-ink'
                              : 'bg-white/90 text-ink border-hairline hover:border-ink'
                          }`}
                        >
                          {col.name}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className={`text-xs ${hudMuted}`}>
                      Collection alcoves adapt automatically when you create collections in the Admin Dashboard.
                    </p>
                    <Link to="/admin/categories" className="text-[11px] uppercase tracking-editorial underline">
                      Configure Collections
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Zone 4: Brand Story, Lookbook & Private Dispatch */}
            {activeZone.id === 'editorial' && !focusOverride && (
              <div
                className={`pointer-events-auto w-full max-w-xl border p-5 sm:p-6 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium">
                  {editorialSubtitle}
                </p>
                <h2 className="font-display text-3xl leading-tight">{editorialTitle}</h2>
                {editorialStory ? (
                  <p className={`text-xs sm:text-sm leading-relaxed line-clamp-4 ${hudMuted}`}>
                    {editorialStory}
                  </p>
                ) : (
                  <p className={`text-xs leading-relaxed ${hudMuted}`}>
                    Edit your brand story, fashion campaign photography, and lookbook gallery in the
                    Admin 3D World Manager.
                  </p>
                )}

                {settings?.newsletter_enabled && (
                  <form onSubmit={handleNewsletter} className="flex flex-col sm:flex-row gap-2 pt-1">
                    <input
                      type="email"
                      required
                      value={newsletterEmail}
                      onChange={(e) => setNewsletterEmail(e.target.value)}
                      placeholder="Private dispatch email"
                      className="editorial-input flex-1 py-2 text-xs text-ink"
                    />
                    <button type="submit" disabled={subscribing} className="btn-primary py-2 px-4 shrink-0">
                      {subscribing ? 'Joining...' : 'Subscribe'}
                    </button>
                  </form>
                )}

                <div className="flex flex-wrap items-center gap-3 pt-1">
                  <Link to="/shop" className="btn-primary py-2.5 px-5">
                    Browse Full Catalog
                    <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <Link
                    to="/track-order"
                    className={`text-[11px] uppercase tracking-editorial underline underline-offset-4 ${hudMuted} hover:opacity-100`}
                  >
                    Track COD Order
                  </Link>
                </div>
              </div>
            )}

            {/* Scroll Cue on Entrance */}
            {activeZone.id === 'entrance' && !focusOverride && (
              <div
                className={`hidden lg:flex items-center gap-2.5 border px-4 py-2.5 backdrop-blur-md text-[10px] uppercase tracking-widecaps ${hudSurface}`}
              >
                <ArrowDown className="w-3.5 h-3.5 text-accent animate-bounce" />
                <span>Scroll to walk through the flagship boutique</span>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* BOTTOM ARCHITECTURAL WAYPOINT NAVIGATION BAR                    */}
          {/* =============================================================== */}
          <nav
            aria-label="3D Boutique Zones"
            className="absolute inset-x-0 bottom-0 z-10 px-4 sm:px-6 pb-4 pt-3 flex items-center justify-center"
          >
            <div
              className={`inline-flex items-center gap-1 border p-1 backdrop-blur-md shadow-sm ${hudSurface}`}
            >
              {BOUTIQUE_WAYPOINTS.map((wp) => {
                const isActive = activeZone.id === wp.id && !focusOverride;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => jumpToWaypoint(wp)}
                    className={`px-3 sm:px-4 py-1.5 text-[10px] uppercase tracking-editorial transition-colors ${
                      isActive
                        ? 'bg-ink text-canvas'
                        : atmosphere.isDarkTheme
                        ? 'text-canvas/80 hover:text-canvas hover:bg-canvas/10'
                        : 'text-ink/80 hover:text-ink hover:bg-linen'
                    }`}
                  >
                    <span className="opacity-60 mr-1 hidden sm:inline">{wp.index}</span>
                    {wp.label}
                  </button>
                );
              })}
            </div>
          </nav>
        </div>
      </div>

      {/* Dedicated 3D / Photography Product Exploration Drawer */}
      <ProductInspectionDrawer
        product={selectedProduct}
        currencySymbol={currencySymbol}
        relatedProducts={relatedToSelected}
        onClose={() => {
          setSelectedProduct(null);
          setFocusOverride(null);
        }}
        onSelectRelated={(rel) => setSelectedProduct(rel)}
      />
    </>
  );
}

export default VirtualBoutiqueWorld;
