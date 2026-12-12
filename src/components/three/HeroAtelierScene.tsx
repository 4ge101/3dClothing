import React, { Component, Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useGLTF, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib';
import { Camera, Pause, Play, RotateCcw } from 'lucide-react';
import { NormalizedGLTFModel } from './NormalizedGLTFModel';
import { ShowroomArchitecture } from './ShowroomArchitecture';
import { detectWebGLSupport, isLowPowerDevice, usePrefersReducedMotion } from './webglSupport';

interface HeroAtelierSceneProps {
  accentColor?: string;
  primaryColor?: string;
}

interface CameraPreset {
  id: string;
  label: string;
  caption: string;
  position: [number, number, number];
  target: [number, number, number];
}

const CAMERA_PRESETS: CameraPreset[] = [
  {
    id: 'campaign',
    label: 'Overview',
    caption: 'Flagship Atelier Showroom',
    position: [0.18, 1.48, 4.15],
    target: [0.02, 1.08, -0.15],
  },
  {
    id: 'couture',
    label: 'Couture',
    caption: 'Brocade Lace & Tailored Seams',
    position: [0.22, 1.38, 1.55],
    target: [0, 1.24, 0],
  },
  {
    id: 'accessories',
    label: 'Accessories',
    caption: 'Stitched Footwear & Optical Glass',
    position: [-0.72, 0.98, 1.48],
    target: [-1.08, 0.68, 0.22],
  },
  {
    id: 'salon',
    label: 'Salon',
    caption: 'Velvet Sheen & Sculpted Marble',
    position: [2.1, 1.32, 2.35],
    target: [0.35, 0.78, -0.2],
  },
];

const CHAIR_TINT = { fabric: '#4B3A32', mango: '#4B3A32', velvet: '#4B3A32', cloth: '#4B3A32' };

// Preload showroom GLBs for crisp camera transitions
[
  '/models/showroom/Corset.glb',
  '/models/showroom/MaterialsVariantsShoe.glb',
  '/models/showroom/SunglassesKhronos.glb',
  '/models/showroom/SheenChair.glb',
  '/models/showroom/marble_bust_01.glb',
  '/models/showroom/potted_plant_02.glb',
  '/models/showroom/modern_ceiling_lamp_01.glb',
].forEach((p) => useGLTF.preload(p));

class SceneErrorBoundary extends Component<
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

function EditorialFallback() {
  return (
    <div className="w-full h-full min-h-[460px] flex flex-col items-center justify-center bg-linen border border-hairline px-8 py-16 text-center">
      <p className="text-[10px] uppercase tracking-widecaps text-accent mb-3">
        Atelier Showroom
      </p>
      <p className="font-display text-3xl text-ink max-w-md leading-snug">
        Interactive 3D showroom requires a WebGL-capable browser.
      </p>
      <p className="text-xs text-muted mt-3 max-w-sm">
        Browse the full garment catalog and high-resolution editorial photography below.
      </p>
    </div>
  );
}

interface ChoreographedCameraProps {
  preset: CameraPreset;
  presetVersion: number;
  paused: boolean;
  reducedMotion: boolean;
  controlsRef: React.MutableRefObject<OrbitControlsImpl | null>;
}

/**
 * Choreographed Steadicam camera controller:
 * - Smoothly eases camera & target whenever the user chooses a curated viewpoint.
 * - Immediately hands off control cleanly when the user drags to inspect manually.
 * - Applies restrained, filmic parallax drift (no random spinning or floating).
 */
function ChoreographedCamera({
  preset,
  presetVersion,
  paused,
  reducedMotion,
  controlsRef,
}: ChoreographedCameraProps) {
  const { camera } = useThree();
  const isTransitioningRef = useRef(true);
  const lastVersionRef = useRef(presetVersion);
  const userInteractingRef = useRef(false);

  const desiredPos = useMemo(() => new THREE.Vector3(...preset.position), [preset]);
  const desiredTarget = useMemo(() => new THREE.Vector3(...preset.target), [preset]);

  if (lastVersionRef.current !== presetVersion) {
    lastVersionRef.current = presetVersion;
    isTransitioningRef.current = true;
  }

  useFrame((state, delta) => {
    const controls = controlsRef.current;
    if (!controls) return;

    const dt = Math.min(delta, 0.05);

    if (isTransitioningRef.current && !userInteractingRef.current) {
      const speed = reducedMotion ? 18 : 3.2;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, desiredPos.x, speed, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, desiredPos.y, speed, dt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, desiredPos.z, speed, dt);

      controls.target.x = THREE.MathUtils.damp(controls.target.x, desiredTarget.x, speed, dt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, desiredTarget.y, speed, dt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, desiredTarget.z, speed, dt);

      if (
        camera.position.distanceTo(desiredPos) < 0.015 &&
        controls.target.distanceTo(desiredTarget) < 0.015
      ) {
        isTransitioningRef.current = false;
      }
      controls.update();
      return;
    }

    // Subtle cinema Steadicam breathing + pointer parallax when resting on a preset
    if (!paused && !reducedMotion && !userInteractingRef.current) {
      const t = state.clock.elapsedTime;
      const swayX = Math.sin(t * 0.28) * 0.06 + state.pointer.x * 0.12;
      const swayY = Math.cos(t * 0.22) * 0.025 + state.pointer.y * 0.05;

      const targetCamX = desiredPos.x + swayX;
      const targetCamY = desiredPos.y + swayY;

      camera.position.x = THREE.MathUtils.damp(camera.position.x, targetCamX, 1.8, dt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, targetCamY, 1.8, dt);
      controls.update();
    }
  });

  return (
    <OrbitControls
      ref={(instance) => {
        controlsRef.current = instance;
      }}
      target={CAMERA_PRESETS[0].target}
      enableZoom={false}
      enablePan={false}
      enableDamping
      dampingFactor={0.055}
      minPolarAngle={Math.PI * 0.28}
      maxPolarAngle={Math.PI * 0.49}
      minAzimuthAngle={-Math.PI * 0.42}
      maxAzimuthAngle={Math.PI * 0.45}
      onStart={() => {
        userInteractingRef.current = true;
        isTransitioningRef.current = false;
      }}
      onEnd={() => {
        userInteractingRef.current = false;
      }}
    />
  );
}

function LoadingOverlay() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-canvas/85 backdrop-blur-[2px] transition-opacity duration-300">
      <p className="text-[10px] uppercase tracking-widecaps text-muted mb-2">
        Preparing 3D Atelier Showroom
      </p>
      <div className="w-44 h-[2px] bg-hairline overflow-hidden">
        <div
          className="h-full bg-ink transition-all duration-200"
          style={{ width: `${Math.min(100, Math.round(progress))}%` }}
        />
      </div>
    </div>
  );
}

export default function HeroAtelierScene(_props: HeroAtelierSceneProps) {
  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const lowPower = useMemo(() => isLowPowerDevice(), []);
  const reducedMotion = usePrefersReducedMotion();

  const [activePreset, setActivePreset] = useState<CameraPreset>(CAMERA_PRESETS[0]);
  const [presetVersion, setPresetVersion] = useState(0);
  const [paused, setPaused] = useState(false);
  const controlsRef = useRef<OrbitControlsImpl | null>(null);

  if (!webglSupported) {
    return <EditorialFallback />;
  }

  const selectPreset = (preset: CameraPreset) => {
    setActivePreset(preset);
    setPresetVersion((v) => v + 1);
  };

  return (
    <div className="relative w-full h-full min-h-[460px] lg:min-h-[620px] bg-[#E8E2D7] border border-hairline overflow-hidden select-none">
      <LoadingOverlay />

      <SceneErrorBoundary fallback={<EditorialFallback />}>
        <Canvas
          shadows={!lowPower ? 'percentage' : true}
          dpr={lowPower ? [1, 1.35] : [1, 2]}
          camera={{ position: CAMERA_PRESETS[0].position, fov: 38, near: 0.1, far: 30 }}
          gl={{
            antialias: true,
            powerPreference: 'high-performance',
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.04,
          }}
          className="touch-pan-y cursor-grab active:cursor-grabbing"
        >
          <color attach="background" args={['#E7E1D6']} />
          <fog attach="fog" args={['#E7E1D6', 6.5, 13.5]} />

          {/* Real Poly Haven CC0 1K Fashion Photo Studio HDRI (bundled locally) */}
          <Suspense fallback={null}>
            <Environment files="/hdri/fashion_studio_1k.hdr" environmentIntensity={0.82} />
          </Suspense>

          {/* Museum-grade 3-point fashion showroom lighting */}
          <ambientLight intensity={0.22} color="#FFF8F0" />

          {/* Primary warm gallery key light */}
          <directionalLight
            position={[2.8, 4.6, 3.2]}
            intensity={1.65}
            color="#FFF4E6"
            castShadow
            shadow-mapSize={lowPower ? [1024, 1024] : [2048, 2048]}
            shadow-camera-near={0.5}
            shadow-camera-far={12}
            shadow-camera-left={-3.5}
            shadow-camera-right={3.5}
            shadow-camera-top={3.5}
            shadow-camera-bottom={-2.5}
            shadow-bias={-0.0003}
            shadow-normalBias={0.02}
          />

          {/* Overhead pendant warm pool spotlight onto the couture centerpiece */}
          <spotLight
            position={[0, 3.1, 0.25]}
            angle={0.44}
            penumbra={0.85}
            intensity={3.2}
            distance={7}
            decay={2}
            color="#FFEBD2"
          />

          {/* Subtle cool architectural rim/fill light for garment silhouette separation */}
          <directionalLight position={[-3.4, 2.8, -1.8]} intensity={0.58} color="#DCE6F5" />

          {/* Physical Architectural Showroom + Professionally Modeled 3D Fashion Ensemble */}
          <Suspense fallback={null}>
            <ShowroomArchitecture />

            {/* 1. Centerpiece Haute Couture Garment (Khronos CC0 Corset — stitched lace, brocade, eyelets) */}
            <NormalizedGLTFModel
              url="/models/showroom/Corset.glb"
              targetHeight={0.96}
              position={[0, 0.78, 0]}
              rotation={[0, 0.14, 0]}
              envMapIntensity={1.2}
            />

            {/* 2. Architectural Ceiling Pendant Fixture over Centerpiece */}
            <NormalizedGLTFModel
              url="/models/showroom/modern_ceiling_lamp_01.glb"
              targetHeight={0.64}
              position={[0, 2.74, 0]}
              alignTop
              castShadow={false}
              envMapIntensity={1.1}
            />

            {/* 3. Left Plinth: Designer Stitched Footwear + Optical Glass Eyewear */}
            <NormalizedGLTFModel
              url="/models/showroom/MaterialsVariantsShoe.glb"
              targetMaxExtent={0.33}
              position={[-1.13, 0.56, 0.2]}
              rotation={[0, 0.62, 0]}
              envMapIntensity={1.15}
            />
            <NormalizedGLTFModel
              url="/models/showroom/SunglassesKhronos.glb"
              targetMaxExtent={0.18}
              position={[-0.9, 0.56, 0.34]}
              rotation={[0, -0.42, 0]}
              envMapIntensity={1.3}
            />

            {/* 4. Right Salon: Velvet Sheen Lounge Chair (harmonized warm espresso velvet) + Showroom Botanical */}
            <NormalizedGLTFModel
              url="/models/showroom/SheenChair.glb"
              targetHeight={0.84}
              position={[1.18, 0, -0.05]}
              rotation={[0, -0.62, 0]}
              envMapIntensity={1.08}
              materialTintOverrides={CHAIR_TINT}
            />
            <NormalizedGLTFModel
              url="/models/showroom/potted_plant_02.glb"
              targetHeight={1.12}
              position={[1.56, 0, -1.12]}
              rotation={[0, -0.4, 0]}
              envMapIntensity={0.95}
            />

            {/* 5. Left-Rear Classical Gallery Pedestal: Photogrammetry Sculpted Marble Bust */}
            <NormalizedGLTFModel
              url="/models/showroom/marble_bust_01.glb"
              targetHeight={0.56}
              position={[-1.46, 0.96, -1.08]}
              rotation={[0, 0.42, 0]}
              envMapIntensity={1.02}
            />

            {/* Soft grounded contact shadows across marble floor */}
            <ContactShadows
              position={[0, 0.002, -0.15]}
              opacity={0.42}
              scale={7.2}
              blur={2.1}
              far={2.6}
              resolution={lowPower ? 256 : 512}
              color="#221E1A"
            />
          </Suspense>

          <ChoreographedCamera
            preset={activePreset}
            presetVersion={presetVersion}
            paused={paused}
            reducedMotion={reducedMotion}
            controlsRef={controlsRef}
          />
        </Canvas>
      </SceneErrorBoundary>

      {/* Top-Left Subtle Editorial Scene Label */}
      <div className="pointer-events-none absolute top-4 left-4 bg-canvas/85 backdrop-blur-sm border border-hairline px-3.5 py-2">
        <p className="text-[10px] uppercase tracking-widecaps text-accent font-medium">
          {activePreset.label}
        </p>
        <p className="text-xs text-ink mt-0.5">{activePreset.caption}</p>
      </div>

      {/* Bottom Choreographed Camera Bar & Motion Controls */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 flex flex-wrap items-center justify-between gap-3 bg-gradient-to-t from-ink/20 via-transparent to-transparent">
        <div
          className="pointer-events-auto flex flex-wrap items-center gap-1.5"
          role="group"
          aria-label="Showroom camera angles"
        >
          {CAMERA_PRESETS.map((preset) => {
            const active = activePreset.id === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => selectPreset(preset)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-[10px] uppercase tracking-editorial border transition-colors ${
                  active
                    ? 'bg-ink text-canvas border-ink'
                    : 'bg-canvas/90 text-ink border-hairline hover:border-ink'
                }`}
              >
                <Camera className="w-3 h-3 opacity-75" />
                <span>{preset.label}</span>
              </button>
            );
          })}
        </div>

        <div className="pointer-events-auto flex items-center gap-1.5">
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1.5 bg-canvas/90 border border-hairline px-2.5 py-1.5 text-[10px] uppercase tracking-editorial text-ink hover:border-ink transition-colors"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{paused ? 'Play' : 'Pause'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => selectPreset(CAMERA_PRESETS[0])}
            aria-label="Reset camera view"
            className="inline-flex items-center justify-center bg-canvas/90 border border-hairline p-1.5 text-ink hover:border-ink transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
