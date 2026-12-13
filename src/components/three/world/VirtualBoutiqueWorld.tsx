import React, { Component, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import {
  ArrowDown,
  ArrowRight,
  Camera,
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
import { formatMoney, getEffectivePrice, getPrimaryImage } from '@/lib/format';
import { NormalizedGLTFModel } from '../NormalizedGLTFModel';
import { detectWebGLSupport, isLowPowerDevice, usePrefersReducedMotion } from '../webglSupport';
import { BoutiqueArchitecture } from './BoutiqueArchitecture';
import { ProductDisplayPlinth } from './ProductDisplayPlinth';
import { CollectionWings } from './CollectionWingDisplay';
import { EditorialLookbookGallery } from './EditorialLookbookGallery';
import { ProductPresentationStage } from './ProductPresentationStage';
import { ProductInspectionDrawer } from './ProductInspectionDrawer';
import {
  BOUTIQUE_WAYPOINTS,
  type BoutiqueWaypoint,
  clampProgress,
  getActiveZoneForProgress,
  getLightingAtmosphere,
  PRODUCT_ATELIER_CAMERA,
  sampleWorldCamera,
} from './worldConfig';

const CHAIR_TINT = { fabric: '#4B3A32', mango: '#4B3A32', velvet: '#4B3A32', cloth: '#4B3A32' };

interface FashionShowLook {
  id: string;
  index: string;
  title: string;
  fabricNote: string;
  modelUrl: string;
  position: [number, number, number];
  rotationY: number;
  height: number;
  cameraPosition: [number, number, number];
  lookAt: [number, number, number];
  detailCameraPosition: [number, number, number];
  detailLookAt: [number, number, number];
}

const VIRTUAL_FASHION_SHOW_LOOKS: FashionShowLook[] = [
  {
    id: 'look-silk',
    index: 'LOOK 01',
    title: 'Liquid Champagne Bias Silk',
    fabricNote: 'Fluid charmeuse silk · Cowl drape & sculptural gold obi sash',
    modelUrl: '/models/boutique/fashion_model_silk_evening.glb',
    position: [0, 0.36, -29.5],
    rotationY: 0.08,
    height: 1.83,
    cameraPosition: [0.35, 1.62, -25.8],
    lookAt: [0, 1.38, -29.5],
    detailCameraPosition: [-0.42, 1.66, -27.55],
    detailLookAt: [0, 1.48, -29.5],
  },
  {
    id: 'look-leather',
    index: 'LOOK 02',
    title: 'Belted Calfskin Atelier Trench',
    fabricNote: 'Full-grain pebbled calfskin · Crisp cotton poplin & brushed brass hardware',
    modelUrl: '/models/boutique/fashion_model_runway_leather.glb',
    position: [-2.55, 0.22, -30.65],
    rotationY: 0.44,
    height: 1.82,
    cameraPosition: [-0.85, 1.56, -27.35],
    lookAt: [-2.55, 1.24, -30.65],
    detailCameraPosition: [-1.62, 1.52, -28.95],
    detailLookAt: [-2.55, 1.36, -30.65],
  },
  {
    id: 'look-denim',
    index: 'LOOK 03',
    title: 'Raw Selvedge Tailored Ensemble',
    fabricNote: '3x1 indigo selvedge twill denim · Pleated camel merino wool trousers',
    modelUrl: '/models/boutique/fashion_model_denim_tailored.glb',
    position: [2.55, 0.22, -30.65],
    rotationY: -0.44,
    height: 1.80,
    cameraPosition: [0.85, 1.56, -27.35],
    lookAt: [2.55, 1.24, -30.65],
    detailCameraPosition: [1.62, 1.52, -28.95],
    detailLookAt: [2.55, 1.36, -30.65],
  },
];

// Preload core Grand Entrance assets immediately; deeper wing GLBs load progressively
[
  '/models/boutique/flagship_couture_figure.glb',
  '/models/boutique/sculptural_chandelier.glb',
  '/models/boutique/fashion_model_runway_leather.glb',
  '/models/boutique/fashion_model_silk_evening.glb',
  '/models/showroom/SheenChair.glb',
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
  isAtelier?: boolean;
}

/**
 * Adds ultra-subtle organic breathing and poised editorial weight-shift
 * to human fashion models so characters feel alive without robotic motion.
 */
function LivingFashionFigure({
  url,
  targetHeight,
  position,
  rotationY = 0,
  phase = 0,
  paused,
  reducedMotion,
  onClick,
  envMapIntensity = 1.2,
}: {
  url: string;
  targetHeight: number;
  position: [number, number, number];
  rotationY?: number;
  phase?: number;
  paused: boolean;
  reducedMotion: boolean;
  onClick?: () => void;
  envMapIntensity?: number;
}) {
  const ref = useRef<THREE.Group>(null);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (hovered && onClick) {
      document.body.style.cursor = 'pointer';
      return () => {
        document.body.style.cursor = 'auto';
      };
    }
  }, [hovered, onClick]);

  useFrame((state) => {
    if (!ref.current) return;
    if (paused || reducedMotion) {
      ref.current.rotation.y = rotationY;
      ref.current.rotation.z = 0;
      ref.current.scale.set(1, 1, 1);
      return;
    }
    const t = state.clock.elapsedTime + phase;
    // Natural calm human breathing cycle (~4.2s) & poised weight shift
    const breath = Math.sin(t * 1.48);
    ref.current.scale.set(1 + breath * 0.0025, 1 + breath * 0.0038, 1 + breath * 0.0025);
    ref.current.rotation.y = rotationY + Math.sin(t * 0.42) * 0.018;
    ref.current.rotation.z = Math.cos(t * 0.55) * 0.0045;
  });

  return (
    <group
      ref={ref}
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={
        onClick
          ? (e) => {
              e.stopPropagation();
              setHovered(true);
            }
          : undefined
      }
      onPointerOut={
        onClick
          ? (e) => {
              e.stopPropagation();
              setHovered(false);
            }
          : undefined
      }
      onClick={
        onClick
          ? (e) => {
              e.stopPropagation();
              onClick();
            }
          : undefined
      }
    >
      <NormalizedGLTFModel
        url={url}
        targetHeight={targetHeight}
        envMapIntensity={hovered ? envMapIntensity + 0.18 : envMapIntensity}
      />
    </group>
  );
}

/**
 * Adds subtle architectural gallery air-current shimmer to hanging garments on brass racks.
 */
function LivingGarmentRack({
  position,
  rotationY,
  phase,
  paused,
  reducedMotion,
}: {
  position: [number, number, number];
  rotationY: number;
  phase: number;
  paused: boolean;
  reducedMotion: boolean;
}) {
  const ref = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!ref.current || paused || reducedMotion) return;
    const t = state.clock.elapsedTime + phase;
    ref.current.rotation.z = Math.sin(t * 0.72) * 0.0022;
  });
  return (
    <group ref={ref} position={position} rotation={[0, rotationY, 0]}>
      <NormalizedGLTFModel url="/models/boutique/boutique_garment_rack.glb" targetHeight={1.74} />
    </group>
  );
}

/**
 * Animated gallery lighting rig: gently modulates showroom warmth and tracks
 * the active Virtual Fashion Show spotlight smoothly toward the selected look.
 */
function DynamicGalleryLights({
  atmosphere,
  activeShowLook,
  paused,
  reducedMotion,
  lowPower,
}: {
  atmosphere: ReturnType<typeof getLightingAtmosphere>;
  activeShowLook: FashionShowLook | null;
  paused: boolean;
  reducedMotion: boolean;
  lowPower: boolean;
}) {
  const showSpotRef = useRef<THREE.SpotLight>(null);
  const showTarget = useMemo(() => new THREE.Object3D(), []);
  const entranceSpotRef = useRef<THREE.SpotLight>(null);

  useEffect(() => {
    showTarget.position.set(0, 1.35, -29.5);
  }, [showTarget]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    if (showSpotRef.current) {
      const tx = activeShowLook ? activeShowLook.position[0] : 0;
      const tz = activeShowLook ? activeShowLook.position[2] : -29.5;
      showTarget.position.x = THREE.MathUtils.damp(showTarget.position.x, tx, 4.5, dt);
      showTarget.position.y = THREE.MathUtils.damp(showTarget.position.y, 1.35, 4.5, dt);
      showTarget.position.z = THREE.MathUtils.damp(showTarget.position.z, tz, 4.5, dt);
      showSpotRef.current.target = showTarget;
      showSpotRef.current.target.updateMatrixWorld();

      if (!paused && !reducedMotion) {
        showSpotRef.current.intensity =
          atmosphere.spotIntensity * 1.15 * (0.96 + 0.04 * Math.sin(t * 0.9));
      }
    }

    if (entranceSpotRef.current && !paused && !reducedMotion) {
      entranceSpotRef.current.intensity =
        atmosphere.spotIntensity * 1.05 * (0.97 + 0.03 * Math.cos(t * 0.65));
    }
  });

  return (
    <>
      <primitive object={showTarget} />
      <ambientLight intensity={atmosphere.ambientIntensity} color={atmosphere.ambientColor} />

      {/* Primary architectural skylight key */}
      <directionalLight
        position={[3.6, 6.2, 4.2]}
        intensity={atmosphere.keyIntensity}
        color={atmosphere.keyColor}
        castShadow
        shadow-mapSize={lowPower ? [1024, 1024] : [2048, 2048]}
        shadow-camera-near={0.5}
        shadow-camera-far={28}
        shadow-camera-left={-8}
        shadow-camera-right={8}
        shadow-camera-top={8}
        shadow-camera-bottom={-8}
        shadow-bias={-0.0003}
        shadow-normalBias={0.025}
      />

      {/* Cool gallery rim light for crisp fabric & silhouette separation */}
      <directionalLight
        position={[-4.5, 4.2, -32.0]}
        intensity={atmosphere.rimIntensity}
        color={atmosphere.rimColor}
      />

      {/* Space 01 Grand Entrance Hero Museum Spotlight */}
      <spotLight
        ref={entranceSpotRef}
        position={[0, 4.9, 1.1]}
        angle={0.48}
        penumbra={0.88}
        intensity={atmosphere.spotIntensity * 1.05}
        distance={12}
        decay={2}
        color={atmosphere.spotColor}
      />

      {/* Space 02 Main Flagship Showroom Gallery Spots */}
      <spotLight
        position={[0, 5.1, -14.8]}
        angle={0.62}
        penumbra={0.86}
        intensity={atmosphere.spotIntensity * 0.95}
        distance={18}
        decay={2}
        color={atmosphere.spotColor}
      />

      {/* Space 03 Virtual Fashion Show Dynamic Tracking Spotlight */}
      <spotLight
        ref={showSpotRef}
        position={[0, 5.15, -26.8]}
        angle={0.52}
        penumbra={0.82}
        intensity={atmosphere.spotIntensity * 1.15}
        distance={16}
        decay={2}
        color={atmosphere.spotColor}
      />

      {/* Space 04 Collection Galleries Concourse Key */}
      <spotLight
        position={[0, 5.1, -45.2]}
        angle={0.64}
        penumbra={0.85}
        intensity={atmosphere.spotIntensity * 0.92}
        distance={18}
        decay={2}
        color={atmosphere.spotColor}
      />

      {/* Space 05 Editorial Campaign Apse Warm Wash */}
      <spotLight
        position={[0, 5.0, -59.5]}
        angle={0.66}
        penumbra={0.88}
        intensity={atmosphere.spotIntensity * 0.96}
        distance={18}
        decay={2}
        color={atmosphere.spotColor}
      />
    </>
  );
}

/**
 * Environment-aware cinematic camera rig:
 * - Smooth damped Catmull-Rom walkthrough along the 5 connected rooms
 * - Bounded pointer parallax (clamped cleanly inside corridor clearance so it never clips walls)
 * - Instant cinematic transition to Fashion Show looks, Collection Pavilions, Campaign Panels,
 *   or Space 06 Private Product Presentation Atelier!
 */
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
  const currentLookAt = useRef(new THREE.Vector3(0, 1.32, -0.4));
  const focusPosVec = useMemo(() => new THREE.Vector3(), []);
  const focusTargetVec = useMemo(() => new THREE.Vector3(), []);
  const wasAtelierRef = useRef(false);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const dampSpeed = reducedMotion ? 20 : 4.4;

    if (focusOverride) {
      focusPosVec.set(...focusOverride.cameraPosition);
      focusTargetVec.set(...focusOverride.lookAt);

      // Gentle pointer framing parallax inside focus views without clipping
      let px = 0;
      let py = 0;
      if (!paused && !reducedMotion) {
        px = THREE.MathUtils.clamp(state.pointer.x * 0.14, -0.18, 0.18);
        py = THREE.MathUtils.clamp(state.pointer.y * 0.06, -0.08, 0.08);
      }

      // When teleporting into/out of the isolated Space 06 Private Atelier (x = 26), snap cleanly so
      // camera never slices through the showroom outer wall!
      const isAtelier = Boolean(focusOverride.isAtelier);
      if (isAtelier && !wasAtelierRef.current) {
        camera.position.set(focusPosVec.x + px, focusPosVec.y + py, focusPosVec.z);
        currentLookAt.current.copy(focusTargetVec);
      } else {
        camera.position.x = THREE.MathUtils.damp(camera.position.x, focusPosVec.x + px, dampSpeed, dt);
        camera.position.y = THREE.MathUtils.damp(camera.position.y, focusPosVec.y + py, dampSpeed, dt);
        camera.position.z = THREE.MathUtils.damp(camera.position.z, focusPosVec.z, dampSpeed, dt);

        currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, focusTargetVec.x, dampSpeed, dt);
        currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, focusTargetVec.y, dampSpeed, dt);
        currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, focusTargetVec.z, dampSpeed, dt);
      }
      wasAtelierRef.current = isAtelier;
      camera.lookAt(currentLookAt.current);
      return;
    }

    smoothedProgress.current = THREE.MathUtils.damp(
      smoothedProgress.current,
      scrollProgressRef.current,
      reducedMotion ? 20 : 4.8,
      dt
    );

    const sampled = sampleWorldCamera(smoothedProgress.current);

    let swayX = 0;
    let swayY = 0;
    if (!paused && !reducedMotion) {
      const t = state.clock.elapsedTime;
      swayX = Math.sin(t * 0.28) * 0.05 + state.pointer.x * 0.22;
      swayY = Math.cos(t * 0.22) * 0.02 + state.pointer.y * 0.08;
    }

    // Environment-aware corridor bounds: never clip outer walls (±7.45), arches (r=2.85), or ceiling (y=5.5)
    const targetX = THREE.MathUtils.clamp(sampled.position.x + swayX, -4.3, 4.3);
    const targetY = THREE.MathUtils.clamp(sampled.position.y + swayY, 1.35, 2.35);

    if (wasAtelierRef.current) {
      // Returning from Space 06 Private Atelier -> snap cleanly back into gallery spine
      camera.position.set(targetX, targetY, sampled.position.z);
      currentLookAt.current.copy(sampled.target);
      wasAtelierRef.current = false;
    } else {
      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetX, 5.2, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetY, 5.2, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, sampled.position.z, 5.2, dt);

      currentLookAt.current.x = THREE.MathUtils.damp(currentLookAt.current.x, sampled.target.x, 5.2, dt);
      currentLookAt.current.y = THREE.MathUtils.damp(currentLookAt.current.y, sampled.target.y, 5.2, dt);
      currentLookAt.current.z = THREE.MathUtils.damp(currentLookAt.current.z, sampled.target.z, 5.2, dt);
    }

    camera.lookAt(currentLookAt.current);
  });

  return null;
}

function HeroCenterpieceDisplay({
  publishedHero,
  paused,
  reducedMotion,
  position,
  baseHeight = 1.84,
}: {
  publishedHero: Hero3DAsset | null;
  paused: boolean;
  reducedMotion: boolean;
  position: [number, number, number];
  baseHeight?: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const baseRotRad = ((publishedHero?.rotation_y_deg ?? 6) * Math.PI) / 180;

  useFrame((_state, delta) => {
    if (!groupRef.current || paused || reducedMotion) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.1;
  });

  // High-detail sculpted flagship couture figure as default; seamlessly replaced by published AI 3D Hero!
  const heroUrl = publishedHero?.model_url || '/models/boutique/flagship_couture_figure.glb';
  const targetH = baseHeight * Number(publishedHero?.scale_multiplier ?? 1);
  const elevOffset = Number(publishedHero?.elevation_offset ?? 0);

  return (
    <group
      ref={groupRef}
      position={[position[0], position[1] + elevOffset, position[2]]}
      rotation={[0, baseRotRad, 0]}
    >
      <NormalizedGLTFModel url={heroUrl} targetHeight={targetH} envMapIntensity={1.28} />
    </group>
  );
}

function WorldLoadingScreen() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center bg-canvas/90 backdrop-blur-sm transition-opacity duration-300">
      <p className="text-[10px] uppercase tracking-widecaps text-accent mb-2">
        Entering Flagship 3D Boutique
      </p>
      <p className="font-display text-2xl text-ink mb-4">Preparing Architecture &amp; Couture</p>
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
 * Next-Generation Connected 3D Luxury Fashion Destination:
 *   Space 01: Grand Entrance Atrium & Published AI 3D Hero Stage (z: +8.5 to -6.5)
 *   Space 02: Main Flagship Showroom with Live Database Products & Couture Displays (z: -6.5 to -23.5)
 *   Space 03: Sunlit New Arrivals Rotunda & Interactive Virtual Fashion Show (z: -23.5 to -35.8)
 *   Space 04: Dynamic Art-Directed Collection Galleries (z: -35.8 to -53.6)
 *   Space 05: Editorial Campaign Apse & Maison Salon (z: -53.6 to -67.5)
 *   Space 06: Private Product Presentation Atelier (x: 26, z: -15 — seamless camera entry)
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
  const [maxReachedProgress, setMaxReachedProgress] = useState(0.32);
  const [activeZone, setActiveZone] = useState<BoutiqueWaypoint>(BOUTIQUE_WAYPOINTS[0]);
  const [paused, setPaused] = useState(false);
  const [focusOverride, setFocusOverride] = useState<FocusOverride | null>(null);
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [atelierYaw, setAtelierYaw] = useState(0);
  const [activeCollection, setActiveCollection] = useState<Collection | null>(null);
  const [activeShowLook, setActiveShowLook] = useState<FashionShowLook | null>(null);
  const [showDetailAngle, setShowDetailAngle] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState('');
  const [subscribing, setSubscribing] = useState(false);

  const atmosphere = useMemo(
    () => getLightingAtmosphere(worldConfig?.ambient_lighting_preset),
    [worldConfig?.ambient_lighting_preset]
  );

  // Curated live DB products displayed physically in Space 02 Showroom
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

  // Live DB New Arrivals displayed around Space 03 Rotunda Crescent
  const rotundaNewArrivals = useMemo(() => {
    const tagged = allProducts.filter((p) => p.is_new_arrival);
    return (tagged.length > 0 ? tagged : allProducts).slice(0, 4);
  }, [allProducts]);

  // Order collections by admin-configured display order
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

  // Progressive preloading of deeper flagship GLBs after initial Entrance renders
  useEffect(() => {
    const timer = window.setTimeout(() => {
      [
        '/models/boutique/couture_mannequin_coat.glb',
        '/models/boutique/couture_mannequin_dress.glb',
        '/models/boutique/couture_mannequin_street.glb',
        '/models/boutique/fashion_model_denim_tailored.glb',
        '/models/boutique/boutique_garment_rack.glb',
        '/models/boutique/arched_atelier_mirror.glb',
        '/models/boutique/travertine_display_table.glb',
        '/models/boutique/boutique_shelving_unit.glb',
        '/models/boutique/atelier_lounge_sofa.glb',
      ].forEach((p) => useGLTF.preload(p));
      setMaxReachedProgress((prev) => Math.max(prev, 0.58));
    }, 550);
    return () => window.clearTimeout(timer);
  }, []);

  const clearFocus = useCallback(() => {
    setFocusOverride(null);
    setActiveCollection(null);
    setActiveShowLook(null);
    setShowDetailAngle(false);
  }, []);

  // Scroll listener mapping scroll position smoothly onto the 5-space architectural camera spine
  useEffect(() => {
    const handleScroll = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const raw = clampProgress(-rect.top / scrollable);

      if (Math.abs(raw - scrollProgressRef.current) > 0.012 && !selectedProduct) {
        clearFocus();
      }

      scrollProgressRef.current = raw;
      setScrollPercent(Math.round(raw * 100));
      setActiveZone(getActiveZoneForProgress(raw));
      setMaxReachedProgress((prev) => Math.max(prev, raw + 0.35));
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [clearFocus, selectedProduct]);

  const jumpToWaypoint = useCallback(
    (waypoint: BoutiqueWaypoint) => {
      clearFocus();
      setSelectedProduct(null);
      const el = containerRef.current;
      if (!el) return;
      const scrollable = Math.max(1, el.offsetHeight - window.innerHeight);
      const docTop = window.scrollY + el.getBoundingClientRect().top;
      const targetTop = Math.max(0, docTop + waypoint.scrollProgress * scrollable);
      window.scrollTo({
        top: targetTop,
        behavior: reducedMotion ? 'auto' : 'smooth',
      });
    },
    [clearFocus, reducedMotion]
  );

  // Keyboard navigation across spaces (1-5 keys, ArrowUp/Down, Escape)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      if (e.key === 'Escape') {
        setSelectedProduct(null);
        clearFocus();
        return;
      }
      const num = Number(e.key);
      if (num >= 1 && num <= BOUTIQUE_WAYPOINTS.length) {
        jumpToWaypoint(BOUTIQUE_WAYPOINTS[num - 1]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [clearFocus, jumpToWaypoint]);

  // Select any live product in 3D -> enter Space 06 Private Product Presentation Atelier + open shopping drawer
  const handleSelectProductIn3D = useCallback((product: Product) => {
    setActiveCollection(null);
    setActiveShowLook(null);
    setAtelierYaw(0);
    setSelectedProduct(product);
    setFocusOverride({
      cameraPosition: PRODUCT_ATELIER_CAMERA.position,
      lookAt: PRODUCT_ATELIER_CAMERA.lookAt,
      label: product.name,
      isAtelier: true,
    });
  }, []);

  const handleSelectCollectionIn3D = useCallback(
    (collection: Collection, camPos: [number, number, number], target: [number, number, number]) => {
      setActiveShowLook(null);
      setActiveCollection(collection);
      setFocusOverride({
        cameraPosition: camPos,
        lookAt: target,
        label: collection.name,
      });
    },
    []
  );

  const handleSelectFashionLook = useCallback((look: FashionShowLook, detailMode = false) => {
    setActiveCollection(null);
    setActiveShowLook(look);
    setShowDetailAngle(detailMode);
    setFocusOverride({
      cameraPosition: detailMode ? look.detailCameraPosition : look.cameraPosition,
      lookAt: detailMode ? look.detailLookAt : look.lookAt,
      label: `${look.index} · ${look.title}`,
    });
  }, []);

  const handleFocusCampaign = useCallback(
    (label: string, camPos: [number, number, number], target: [number, number, number]) => {
      setActiveCollection(null);
      setActiveShowLook(null);
      setFocusOverride({ cameraPosition: camPos, lookAt: target, label });
    },
    []
  );

  // Resolve real database copy cleanly (zero hardcoded fake business info)
  const heroSection = sections.find((s) => s.section_type === 'hero');
  const brandStorySection = sections.find(
    (s) => s.section_type === 'brand_story' || s.section_type === 'brand_intro'
  );

  const brandName = settings?.brand_name?.trim() || 'ATELIER';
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

  const showroomTitle = worldConfig?.showroom_title?.trim() || 'Main Flagship Showroom';
  const showroomDescription =
    worldConfig?.showroom_description?.trim() ||
    'Explore live garments on honed marble pedestals. Click any piece to enter the Private Atelier for 3D inspection, sizing, and Cash on Delivery checkout.';

  const editorialTitle =
    worldConfig?.editorial_title?.trim() ||
    brandStorySection?.title?.trim() ||
    (settings?.brand_name ? `The House of ${settings.brand_name}` : 'Maison & Campaign Salon');
  const editorialSubtitle =
    worldConfig?.editorial_subtitle?.trim() || brandStorySection?.subtitle?.trim() || 'Editorial Apse';
  const editorialStory =
    worldConfig?.editorial_story?.trim() ||
    brandStorySection?.description?.trim() ||
    settings?.brand_description?.trim() ||
    '';

  // Space 02 Showroom live product pedestal coordinates (cleanly framing central walkway)
  const showroomSlots: Array<{ pos: [number, number, number]; rotY: number }> = [
    { pos: [-2.18, 0, -10.8], rotY: 0.34 },
    { pos: [2.18, 0, -10.8], rotY: -0.34 },
    { pos: [-2.25, 0, -14.8], rotY: 0.28 },
    { pos: [2.25, 0, -14.8], rotY: -0.28 },
    { pos: [-2.18, 0, -18.8], rotY: 0.25 },
    { pos: [2.18, 0, -18.8], rotY: -0.25 },
  ];

  // Space 03 New Arrivals Rotunda perimeter pedestal slots
  const rotundaProductSlots: Array<{ pos: [number, number, number]; rotY: number }> = [
    { pos: [-3.45, 0, -26.8], rotY: 0.52 },
    { pos: [3.45, 0, -26.8], rotY: -0.52 },
    { pos: [-3.65, 0, -32.6], rotY: 0.42 },
    { pos: [3.65, 0, -32.6], rotY: -0.42 },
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
    ? 'bg-ink/86 text-canvas border-canvas/15'
    : 'bg-canvas/90 text-ink border-hairline';
  const hudMuted = atmosphere.isDarkTheme ? 'text-canvas/70' : 'text-muted';

  const heroInEntrance = !publishedHero || publishedHero.placement_zone === 'entrance_centerpiece';
  const heroInShowroom = publishedHero?.placement_zone === 'showroom_rotunda';
  const heroInCollections = publishedHero?.placement_zone === 'collection_focal';

  const selectedProductPrimaryImg = selectedProduct ? getPrimaryImage(selectedProduct) : null;

  return (
    <>
      {/* Continuous 520vh Scroll Track driving the full-viewport 5-Space Connected 3D Fashion World */}
      <div ref={containerRef} className="relative w-full h-[520vh]">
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
              camera={{ position: [0.0, 1.72, 6.45], fov: 40, near: 0.1, far: 95 }}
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

              <DynamicGalleryLights
                atmosphere={atmosphere}
                activeShowLook={activeShowLook}
                paused={paused}
                reducedMotion={reducedMotion}
                lowPower={lowPower}
              />

              {/* Continuous 5-Space Flagship Luxury Architecture (z: +10 to -68) */}
              <Suspense fallback={null}>
                <BoutiqueArchitecture
                  isDarkTheme={atmosphere.isDarkTheme}
                  brandName={brandName}
                  entranceSubtitle={entranceSubtitle || 'VIRTUAL FLAGSHIP'}
                />

                {/* ========================================================= */}
                {/* SPACE 01: GRAND ENTRANCE ATRIUM & AI 3D HERO STAGE        */}
                {/* ========================================================= */}
                <HeroCenterpieceDisplay
                  publishedHero={heroInEntrance ? publishedHero : null}
                  paused={paused}
                  reducedMotion={reducedMotion}
                  position={[0, 0.62, -0.4]}
                  baseHeight={1.84}
                />

                <NormalizedGLTFModel
                  url="/models/boutique/sculptural_chandelier.glb"
                  targetHeight={1.38}
                  position={[0, 5.5, -0.4]}
                  alignTop
                  castShadow={false}
                />

                {/* Entrance Flanking Living Campaign Models on Sculpted Marble Podiums */}
                <LivingFashionFigure
                  url="/models/boutique/fashion_model_runway_leather.glb"
                  targetHeight={1.80}
                  position={[-3.75, 0.24, -1.9]}
                  rotationY={0.42}
                  phase={0.5}
                  paused={paused}
                  reducedMotion={reducedMotion}
                />
                <LivingFashionFigure
                  url="/models/boutique/fashion_model_silk_evening.glb"
                  targetHeight={1.80}
                  position={[3.75, 0.24, -1.9]}
                  rotationY={-0.42}
                  phase={2.1}
                  paused={paused}
                  reducedMotion={reducedMotion}
                />

                {/* Entrance Sculptural Salon Accents */}
                <NormalizedGLTFModel
                  url="/models/showroom/SheenChair.glb"
                  targetHeight={0.86}
                  position={[4.65, 0, 1.35]}
                  rotation={[0, -0.85, 0]}
                  materialTintOverrides={CHAIR_TINT}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/potted_plant_02.glb"
                  targetHeight={1.48}
                  position={[-5.35, 0, 1.55]}
                  rotation={[0, 0.45, 0]}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/potted_plant_02.glb"
                  targetHeight={1.48}
                  position={[5.35, 0, -4.45]}
                  rotation={[0, -0.55, 0]}
                />
                <NormalizedGLTFModel
                  url="/models/showroom/marble_bust_01.glb"
                  targetHeight={0.62}
                  position={[-5.65, 0.94, -4.25]}
                  rotation={[0, 0.55, 0]}
                />

                <ContactShadows
                  position={[0, 0.006, -0.4]}
                  opacity={atmosphere.isDarkTheme ? 0.55 : 0.36}
                  scale={11.0}
                  blur={2.1}
                  far={2.8}
                  resolution={lowPower ? 256 : 512}
                  color="#1A1612"
                />

                {/* ========================================================= */}
                {/* SPACE 02: MAIN FLAGSHIP SHOWROOM (z: -6.5 to -23.5)       */}
                {/* ========================================================= */}
                {(worldConfig?.showroom_enabled ?? true) && maxReachedProgress >= 0.12 && (
                  <group>
                    {/* Tailored Couture Figures on Showroom Side Podiums */}
                    <LivingFashionFigure
                      url="/models/boutique/couture_mannequin_coat.glb"
                      targetHeight={1.76}
                      position={[-3.85, 0.22, -14.8]}
                      rotationY={0.42}
                      phase={1.0}
                      paused={paused}
                      reducedMotion={reducedMotion}
                    />
                    <LivingFashionFigure
                      url="/models/boutique/couture_mannequin_dress.glb"
                      targetHeight={1.76}
                      position={[3.85, 0.22, -14.8]}
                      rotationY={-0.42}
                      phase={2.6}
                      paused={paused}
                      reducedMotion={reducedMotion}
                    />
                    {heroInShowroom && publishedHero ? (
                      <HeroCenterpieceDisplay
                        publishedHero={publishedHero}
                        paused={paused}
                        reducedMotion={reducedMotion}
                        position={[0, 0.24, -20.4]}
                        baseHeight={1.75}
                      />
                    ) : (
                      <LivingFashionFigure
                        url="/models/boutique/couture_mannequin_street.glb"
                        targetHeight={1.76}
                        position={[0, 0.24, -20.4]}
                        rotationY={0.12}
                        phase={3.8}
                        paused={paused}
                        reducedMotion={reducedMotion}
                      />
                    )}

                    {/* Brushed-Brass Garment Racks with Gently Swaying Draped Atelier Garments */}
                    <LivingGarmentRack
                      position={[-6.05, 0, -10.5]}
                      rotationY={Math.PI / 2}
                      phase={0.2}
                      paused={paused}
                      reducedMotion={reducedMotion}
                    />
                    <LivingGarmentRack
                      position={[6.05, 0, -10.5]}
                      rotationY={-Math.PI / 2}
                      phase={1.4}
                      paused={paused}
                      reducedMotion={reducedMotion}
                    />
                    <LivingGarmentRack
                      position={[-6.05, 0, -19.2]}
                      rotationY={Math.PI / 2}
                      phase={2.5}
                      paused={paused}
                      reducedMotion={reducedMotion}
                    />

                    {/* Architectural Walnut & Brass Wall Shelving Vitrines */}
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_shelving_unit.glb"
                      targetHeight={2.38}
                      position={[-6.55, 0, -14.8]}
                      rotation={[0, Math.PI / 2, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/boutique_shelving_unit.glb"
                      targetHeight={2.38}
                      position={[6.55, 0, -14.8]}
                      rotation={[0, -Math.PI / 2, 0]}
                    />

                    {/* Parisian Full-Length Arched Gilded Standing Mirror */}
                    <NormalizedGLTFModel
                      url="/models/boutique/arched_atelier_mirror.glb"
                      targetHeight={2.32}
                      position={[5.85, 0, -19.2]}
                      rotation={[0, -Math.PI * 0.65, 0]}
                    />

                    {/* Central Fluted Travertine Flagship Island Console + Curated Accessories */}
                    <NormalizedGLTFModel
                      url="/models/boutique/travertine_display_table.glb"
                      targetHeight={1.06}
                      position={[0, 0, -14.8]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/MaterialsVariantsShoe.glb"
                      targetMaxExtent={0.32}
                      position={[0.48, 0.84, -14.78]}
                      rotation={[0, -0.45, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/SunglassesKhronos.glb"
                      targetMaxExtent={0.22}
                      position={[-0.46, 0.84, -14.66]}
                      rotation={[0, 0.35, 0]}
                    />

                    {/* Overhead Sculptural Pendants */}
                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.78}
                      position={[0, 5.45, -11.4]}
                      alignTop
                      castShadow={false}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/modern_ceiling_lamp_01.glb"
                      targetHeight={0.78}
                      position={[0, 5.45, -18.2]}
                      alignTop
                      castShadow={false}
                    />

                    {/* Live Database Products Mounted Directly on Showroom Marble Pedestals */}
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
                {/* SPACE 03: VIRTUAL FASHION SHOW & NEW ARRIVALS ROTUNDA     */}
                {/* ========================================================= */}
                {maxReachedProgress >= 0.3 && (
                  <group>
                    {/* Interactive 3-Model Luxury Virtual Fashion Show Cast on Stepped Exhibition Dais */}
                    {VIRTUAL_FASHION_SHOW_LOOKS.map((look, idx) => (
                      <LivingFashionFigure
                        key={look.id}
                        url={look.modelUrl}
                        targetHeight={look.height}
                        position={look.position}
                        rotationY={look.rotationY}
                        phase={idx * 1.65}
                        paused={paused}
                        reducedMotion={reducedMotion}
                        envMapIntensity={activeShowLook?.id === look.id ? 1.42 : 1.24}
                        onClick={() => handleSelectFashionLook(look, false)}
                      />
                    ))}

                    {/* Live Database New Arrivals Framing the Sunlit Rotunda Crescent */}
                    {rotundaNewArrivals.map((product, idx) => {
                      const slot = rotundaProductSlots[idx];
                      if (!slot) return null;
                      return (
                        <ProductDisplayPlinth
                          key={`rotunda-${product.id}`}
                          product={product}
                          position={slot.pos}
                          rotationY={slot.rotY}
                          currencySymbol={currencySymbol}
                          isSelected={selectedProduct?.id === product.id}
                          darkPedestal
                          onSelect={handleSelectProductIn3D}
                        />
                      );
                    })}
                  </group>
                )}

                {/* ========================================================= */}
                {/* SPACE 04: DYNAMIC COLLECTION GALLERIES (z: -35.8..-53.6)  */}
                {/* ========================================================= */}
                {(worldConfig?.collections_wing_enabled ?? true) && maxReachedProgress >= 0.52 && (
                  <group>
                    {heroInCollections && publishedHero ? (
                      <HeroCenterpieceDisplay
                        publishedHero={publishedHero}
                        paused={paused}
                        reducedMotion={reducedMotion}
                        position={[0, 0.36, -45.2]}
                        baseHeight={1.82}
                      />
                    ) : (
                      <LivingFashionFigure
                        url="/models/boutique/flagship_couture_figure.glb"
                        targetHeight={1.84}
                        position={[0, 0.36, -45.2]}
                        rotationY={0.18}
                        phase={0.9}
                        paused={paused}
                        reducedMotion={reducedMotion}
                      />
                    )}

                    <NormalizedGLTFModel
                      url="/models/boutique/sculptural_chandelier.glb"
                      targetHeight={1.26}
                      position={[0, 5.48, -45.2]}
                      alignTop
                      castShadow={false}
                    />

                    {/* Live Database Collections Rendered as Distinct Architectural Pavilions */}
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
                {/* SPACE 05: EDITORIAL CAMPAIGN APSE & MAISON SALON          */}
                {/* ========================================================= */}
                {(worldConfig?.editorial_salon_enabled ?? true) && maxReachedProgress >= 0.72 && (
                  <group>
                    <EditorialLookbookGallery
                      worldConfig={worldConfig}
                      banners={banners}
                      onFocusCampaign={handleFocusCampaign}
                    />

                    {/* Parisian Ivory Bouclé Gallery Banquettes & Travertine Art Table */}
                    <NormalizedGLTFModel
                      url="/models/boutique/atelier_lounge_sofa.glb"
                      targetHeight={0.86}
                      position={[-2.95, 0, -59.8]}
                      rotation={[0, 0.68, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/atelier_lounge_sofa.glb"
                      targetHeight={0.86}
                      position={[2.95, 0, -59.8]}
                      rotation={[0, -0.68, 0]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/travertine_display_table.glb"
                      targetHeight={0.84}
                      position={[0, 0, -60.2]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/potted_plant_02.glb"
                      targetHeight={1.45}
                      position={[-5.45, 0, -57.2]}
                    />
                    <NormalizedGLTFModel
                      url="/models/showroom/potted_plant_02.glb"
                      targetHeight={1.45}
                      position={[5.45, 0, -57.2]}
                    />
                    <NormalizedGLTFModel
                      url="/models/boutique/sculptural_chandelier.glb"
                      targetHeight={1.32}
                      position={[0, 5.48, -60.2]}
                      alignTop
                      castShadow={false}
                    />
                  </group>
                )}

                {/* ========================================================= */}
                {/* SPACE 06: PRIVATE PRODUCT PRESENTATION ATELIER (x: 26)    */}
                {/* ========================================================= */}
                <ProductPresentationStage
                  product={selectedProduct}
                  activeImageUrl={selectedProductPrimaryImg}
                  isDarkTheme={atmosphere.isDarkTheme}
                  paused={paused}
                  manualYaw={atelierYaw}
                />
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
          {/* RESPONSIVE TOP HUD BAR (Zero overlap on 390px mobile & desktop) */}
          {/* =============================================================== */}
          <div className="pointer-events-none absolute top-3 inset-x-3 sm:top-6 sm:inset-x-6 z-10 flex items-start justify-between gap-2">
            {/* Top-Left Architectural Compass */}
            <div className="flex flex-col gap-2 min-w-0 max-w-[60%] sm:max-w-xs">
              <div className={`pointer-events-auto border px-3 py-1.5 sm:px-3.5 sm:py-2 backdrop-blur-md ${hudSurface}`}>
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                  <Compass className="w-3.5 h-3.5 text-accent shrink-0" />
                  <span className="text-[10px] uppercase tracking-widecaps text-accent font-medium truncate">
                    {focusOverride?.isAtelier
                      ? '06 · Private Atelier'
                      : `${activeZone.index} · ${activeZone.label}`}
                  </span>
                  {!focusOverride?.isAtelier && (
                    <span className={`hidden sm:inline text-[10px] tabular-nums ${hudMuted}`}>
                      ({scrollPercent}%)
                    </span>
                  )}
                </div>
                <p className={`hidden sm:block text-xs mt-0.5 truncate ${hudMuted}`}>
                  {focusOverride ? `Inspecting · ${focusOverride.label}` : activeZone.subtitle}
                </p>
              </div>

              {publishedHero && activeZone.id === 'entrance' && !focusOverride && (
                <div
                  className={`pointer-events-auto hidden sm:inline-flex items-center gap-1.5 border px-3 py-1.5 backdrop-blur-md text-[10px] uppercase tracking-editorial ${hudSurface}`}
                >
                  <Sparkles className="w-3 h-3 text-accent" />
                  <span>3D Hero · {publishedHero.title}</span>
                </div>
              )}

              {focusOverride && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedProduct(null);
                    clearFocus();
                  }}
                  className="pointer-events-auto inline-flex items-center gap-1.5 bg-ink text-canvas px-3 py-1.5 text-[10px] uppercase tracking-editorial hover:bg-ink/85 transition-colors self-start"
                >
                  <X className="w-3 h-3" />
                  Return to Walkthrough
                </button>
              )}
            </div>

            {/* Top-Right View & Motion Controls */}
            <div className="pointer-events-auto flex items-center gap-1.5 shrink-0">
              {!reducedMotion && (
                <button
                  type="button"
                  onClick={() => setPaused((p) => !p)}
                  aria-label={paused ? 'Resume subtle motion' : 'Pause subtle motion'}
                  className={`inline-flex items-center gap-1.5 border px-2 sm:px-2.5 py-1.5 text-[10px] uppercase tracking-editorial backdrop-blur-md transition-colors hover:border-ink ${hudSurface}`}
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
                className={`inline-flex items-center gap-1.5 border px-2.5 sm:px-3 py-1.5 text-[10px] uppercase tracking-editorial backdrop-blur-md transition-colors hover:border-ink ${hudSurface}`}
              >
                <Eye className="w-3 h-3" />
                <span className="sm:hidden">2D</span>
                <span className="hidden sm:inline">2D Editorial</span>
              </button>
            </div>
          </div>

          {/* =============================================================== */}
          {/* CONTEXTUAL SPACE EDITORIAL OVERLAY                              */}
          {/* =============================================================== */}
          <div className="pointer-events-none absolute inset-x-4 sm:inset-x-6 bottom-20 sm:bottom-24 z-10 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
            {/* Space 01: Grand Entrance Campaign Typography */}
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

            {/* Space 02: Main Flagship Showroom Live Product Rail */}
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
                    {showroomProducts.map((prod) => (
                      <button
                        key={prod.id}
                        type="button"
                        onClick={() => handleSelectProductIn3D(prod)}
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

            {/* Space 03: Virtual Fashion Show & New Arrivals Rotunda Controls */}
            {activeZone.id === 'new_arrivals' && (!focusOverride || activeShowLook) && (
              <div
                className={`pointer-events-auto w-full max-w-2xl border p-4 sm:p-5 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[10px] uppercase tracking-widecaps text-accent">
                      Virtual Fashion Exhibition · New Arrivals Rotunda
                    </p>
                    <h2 className="font-display text-2xl leading-tight">
                      {activeShowLook ? activeShowLook.title : 'Seasonal Silhouette Showcase'}
                    </h2>
                  </div>
                  {activeShowLook && (
                    <button
                      type="button"
                      onClick={() => handleSelectFashionLook(activeShowLook, !showDetailAngle)}
                      className="inline-flex items-center gap-1.5 border border-hairline bg-white/90 text-ink px-3 py-1.5 text-[10px] uppercase tracking-editorial hover:border-ink transition-colors"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      {showDetailAngle ? 'Full Silhouette' : 'Fabric Close-Up'}
                    </button>
                  )}
                </div>

                {activeShowLook && (
                  <p className={`text-xs ${hudMuted}`}>{activeShowLook.fabricNote}</p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {VIRTUAL_FASHION_SHOW_LOOKS.map((look) => {
                    const active = activeShowLook?.id === look.id;
                    return (
                      <button
                        key={look.id}
                        type="button"
                        onClick={() => handleSelectFashionLook(look, false)}
                        className={`px-3 py-1.5 text-[10px] uppercase tracking-editorial border ${
                          active
                            ? 'bg-[#141413] text-[#F7F5F0] border-[#141413]'
                            : 'bg-white/95 text-[#141413] border-hairline hover:border-ink'
                        }`}
                      >
                        {look.index} · {look.title.split(' ')[0]}
                      </button>
                    );
                  })}
                  {rotundaNewArrivals.slice(0, 2).map((prod) => (
                    <button
                      key={`arr-${prod.id}`}
                      type="button"
                      onClick={() => handleSelectProductIn3D(prod)}
                      className="px-3 py-1.5 text-[10px] uppercase tracking-editorial border border-accent/40 bg-linen/90 text-ink hover:border-ink transition-colors"
                    >
                      Shop: {prod.name}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Space 04: Dynamic Collection Pavilions Selector */}
            {activeZone.id === 'collections' && !focusOverride?.isAtelier && (
              <div
                className={`pointer-events-auto w-full max-w-2xl border p-4 sm:p-5 backdrop-blur-md space-y-3 ${hudSurface}`}
              >
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-widecaps text-accent">
                      Collection Galleries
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
                      Shop Pavilion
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
                      const zPos = [-39.6, -39.6, -45.2, -45.2, -50.6, -50.6][idx] ?? -45.2;
                      const isSelected = activeCollection?.id === col.id;
                      return (
                        <button
                          key={col.id}
                          type="button"
                          onClick={() =>
                            handleSelectCollectionIn3D(
                              col,
                              [isLeft ? -0.95 : 0.95, 1.72, zPos + 2.35],
                              [isLeft ? -5.2 : 5.2, 1.48, zPos]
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
                      Collection pavilions adapt automatically when you publish collections in the Admin Dashboard.
                    </p>
                    <Link to="/admin/categories" className="text-[11px] uppercase tracking-editorial underline">
                      Configure Collections
                    </Link>
                  </div>
                )}
              </div>
            )}

            {/* Space 05: Editorial Campaign Apse & Maison Salon */}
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
                    Configure your brand story, campaign photography, and lookbook gallery in the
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

            {/* Scroll & Keyboard Cue on Entrance */}
            {activeZone.id === 'entrance' && !focusOverride && (
              <div
                className={`hidden lg:flex items-center gap-2.5 border px-4 py-2.5 backdrop-blur-md text-[10px] uppercase tracking-widecaps ${hudSurface}`}
              >
                <ArrowDown className="w-3.5 h-3.5 text-accent animate-bounce" />
                <span>Scroll or press 1–5 to explore the flagship</span>
              </div>
            )}
          </div>

          {/* =============================================================== */}
          {/* BOTTOM ARCHITECTURAL WAYPOINT NAVIGATION BAR (ALL 5 SPACES)     */}
          {/* =============================================================== */}
          <nav
            aria-label="3D Boutique Zones"
            className="absolute inset-x-0 bottom-0 z-10 px-3 sm:px-6 pb-4 pt-3 flex items-center justify-center"
          >
            <div
              className={`inline-flex items-center gap-1 border p-1 backdrop-blur-md shadow-sm overflow-x-auto max-w-full ${hudSurface}`}
            >
              {BOUTIQUE_WAYPOINTS.map((wp) => {
                const isActive = activeZone.id === wp.id && !focusOverride?.isAtelier;
                return (
                  <button
                    key={wp.id}
                    type="button"
                    onClick={() => jumpToWaypoint(wp)}
                    className={`shrink-0 px-2.5 sm:px-4 py-1.5 text-[10px] uppercase tracking-editorial ${
                      isActive
                        ? 'bg-[#141413] text-[#F7F5F0]'
                        : atmosphere.isDarkTheme
                        ? 'text-canvas/85 hover:text-canvas hover:bg-canvas/10'
                        : 'text-ink/85 hover:text-ink hover:bg-linen'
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

      {/* Synchronized Private Atelier Product Presentation Drawer (Live Stock, Variants, COD) */}
      <ProductInspectionDrawer
        product={selectedProduct}
        currencySymbol={currencySymbol}
        relatedProducts={relatedToSelected}
        onClose={() => {
          setSelectedProduct(null);
          clearFocus();
        }}
        onSelectRelated={(rel) => handleSelectProductIn3D(rel)}
      />
    </>
  );
}

export default VirtualBoutiqueWorld;
