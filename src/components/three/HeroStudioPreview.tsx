import React, { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { Camera, Grid, Pause, Play, RotateCcw, Sun } from 'lucide-react';
import type { AmbientLightingPreset } from '@/types/database';
import { NormalizedGLTFModel } from './NormalizedGLTFModel';
import { getLightingAtmosphere, LIGHTING_ATMOSPHERES } from './world/worldConfig';
import { detectWebGLSupport, isLowPowerDevice, usePrefersReducedMotion } from './webglSupport';

interface HeroStudioPreviewProps {
  modelUrl: string;
  title?: string;
  scaleMultiplier?: number;
  rotationYDeg?: number;
  elevationOffset?: number;
  initialLighting?: AmbientLightingPreset;
}

type StudioCameraPresetId = 'campaign_wide' | 'editorial_34' | 'fabric_closeup' | 'back_seam';

const STUDIO_CAMERA_PRESETS: Array<{
  id: StudioCameraPresetId;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}> = [
  { id: 'campaign_wide', label: 'Campaign', position: [0.22, 1.38, 3.85], target: [0, 1.05, 0] },
  { id: 'editorial_34', label: '3/4 Look', position: [2.25, 1.42, 2.55], target: [0, 1.12, 0] },
  { id: 'fabric_closeup', label: 'Detail', position: [0.45, 1.48, 1.65], target: [0, 1.32, 0] },
  { id: 'back_seam', label: 'Back View', position: [-0.35, 1.38, -3.45], target: [0, 1.05, 0] },
];

class StudioBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };
  static getDerivedStateFromError() {
    return { hasError: true };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="w-full h-full min-h-[420px] flex items-center justify-center bg-linen text-xs uppercase tracking-editorial text-muted p-6 text-center">
          Unable to load 3D model preview. Verify the GLB/GLTF file is accessible and valid.
        </div>
      );
    }
    return this.props.children;
  }
}

/**
 * Automatically stages a full luxury fashion campaign architectural set around the
 * generated 3D hero model — never displaying the model on an empty blank void.
 */
function CampaignArchitecturalStage({ isDark }: { isDark: boolean }) {
  const { plinthBaseGeo, plinthTopGeo, apseGeo, haloGeo } = useMemo(() => {
    const mkLathe = (r: number, h: number) => {
      const pts = [
        new THREE.Vector2(0.001, 0),
        new THREE.Vector2(r * 1.06, 0),
        new THREE.Vector2(r * 1.06, 0.035),
        new THREE.Vector2(r, 0.055),
        new THREE.Vector2(r, h - 0.035),
        new THREE.Vector2(r * 1.03, h - 0.015),
        new THREE.Vector2(r * 1.005, h),
        new THREE.Vector2(0.001, h),
      ];
      const g = new THREE.LatheGeometry(pts, 64);
      g.computeVertexNormals();
      return g;
    };
    return {
      plinthBaseGeo: mkLathe(1.18, 0.12),
      plinthTopGeo: mkLathe(0.62, 0.36),
      apseGeo: new THREE.CylinderGeometry(5.6, 5.6, 5.2, 64, 1, true),
      haloGeo: new THREE.TorusGeometry(1.68, 0.024, 16, 72, Math.PI),
    };
  }, []);

  useEffect(() => {
    return () => {
      plinthBaseGeo.dispose();
      plinthTopGeo.dispose();
      apseGeo.dispose();
      haloGeo.dispose();
    };
  }, [plinthBaseGeo, plinthTopGeo, apseGeo, haloGeo]);

  return (
    <group>
      {/* Honed Marble Floor + Nero Marquina Medallion & Brass Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[5.7, 64]} />
        <meshPhysicalMaterial
          color={isDark ? '#211E1B' : '#EFEAE0'}
          roughness={0.26}
          clearcoat={0.32}
          envMapIntensity={1.0}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.004, 0]} receiveShadow>
        <circleGeometry args={[2.15, 64]} />
        <meshPhysicalMaterial
          color={isDark ? '#161412' : '#262320'}
          roughness={0.22}
          clearcoat={0.44}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.006, 0]}>
        <ringGeometry args={[2.13, 2.19, 64]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
      </mesh>

      {/* Curved Venetian Plaster Studio Rotunda Enclosure */}
      <mesh geometry={apseGeo} position={[0, 2.6, 0]} receiveShadow>
        <meshStandardMaterial
          color={isDark ? '#272320' : '#EAE3D7'}
          roughness={0.86}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Brushed-Brass Architectural Portal Halo behind the Hero */}
      <group position={[0, 0, -1.65]}>
        <mesh geometry={haloGeo} position={[0, 1.48, 0]}>
          <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
        </mesh>
        {[-1.68, 1.68].map((x) => (
          <mesh key={x} position={[x, 0.74, 0]}>
            <cylinderGeometry args={[0.024, 0.024, 1.48, 16]} />
            <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
          </mesh>
        ))}
      </group>

      {/* Two-Tier Honed Marble Hero Plinth (top surface y = 0.48m) */}
      <mesh geometry={plinthBaseGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={isDark ? '#3B3530' : '#F8F4ED'}
          roughness={0.30}
          clearcoat={0.22}
        />
      </mesh>
      <mesh geometry={plinthTopGeo} position={[0, 0.12, 0]} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={isDark ? '#423C36' : '#FAF7F1'}
          roughness={0.30}
          clearcoat={0.24}
        />
      </mesh>
      <mesh position={[0, 0.44, 0]}>
        <cylinderGeometry args={[0.635, 0.635, 0.016, 64]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
      </mesh>

      {/* Flanking Editorial Mirror & Overhead Sculptural Chandelier */}
      <Suspense fallback={null}>
        <NormalizedGLTFModel
          url="/models/boutique/arched_atelier_mirror.glb"
          targetHeight={2.25}
          position={[-2.55, 0, -1.45]}
          rotation={[0, 0.52, 0]}
        />
        <NormalizedGLTFModel
          url="/models/boutique/sculptural_chandelier.glb"
          targetHeight={1.15}
          position={[0, 4.95, 0]}
          alignTop
          castShadow={false}
        />
      </Suspense>
    </group>
  );
}

function HeroStageSubject({
  modelUrl,
  scaleMultiplier,
  rotationYDeg,
  elevationOffset,
  paused,
  reducedMotion,
  wireframe,
}: {
  modelUrl: string;
  scaleMultiplier: number;
  rotationYDeg: number;
  elevationOffset: number;
  paused: boolean;
  reducedMotion: boolean;
  wireframe: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const baseRad = (rotationYDeg * Math.PI) / 180;

  useEffect(() => {
    const root = groupRef.current;
    if (!root) return;
    root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mat = (obj as THREE.Mesh).material;
        const apply = (m: THREE.Material) => {
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframe;
          }
        };
        if (Array.isArray(mat)) mat.forEach(apply);
        else if (mat) apply(mat);
      }
    });
  }, [wireframe, modelUrl]);

  useFrame((_s, delta) => {
    if (!groupRef.current || paused || reducedMotion) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.22;
  });

  return (
    <group
      ref={groupRef}
      position={[0, 0.48 + elevationOffset, 0]}
      rotation={[0, baseRad, 0]}
    >
      <NormalizedGLTFModel
        url={modelUrl}
        targetHeight={1.58 * scaleMultiplier}
        envMapIntensity={1.25}
      />
    </group>
  );
}

function StudioCameraAnimator({
  preset,
  controlsRef,
}: {
  preset: (typeof STUDIO_CAMERA_PRESETS)[number];
  controlsRef: React.RefObject<React.ElementRef<typeof OrbitControls>>;
}) {
  const { camera } = useThree();
  const desiredPos = useMemo(() => new THREE.Vector3(), []);
  const desiredTarget = useMemo(() => new THREE.Vector3(), []);
  const animating = useRef(false);

  useEffect(() => {
    desiredPos.set(...preset.position);
    desiredTarget.set(...preset.target);
    animating.current = true;
  }, [preset, desiredPos, desiredTarget]);

  useFrame((_s, delta) => {
    if (!animating.current) return;
    const dt = Math.min(delta, 0.05);
    camera.position.lerp(desiredPos, 1 - Math.exp(-6 * dt));
    if (controlsRef.current) {
      controlsRef.current.target.lerp(desiredTarget, 1 - Math.exp(-6 * dt));
      controlsRef.current.update();
    }
    if (camera.position.distanceTo(desiredPos) < 0.02) {
      animating.current = false;
    }
  });

  return null;
}

function StudioLoader() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-canvas/85">
      <p className="text-[10px] uppercase tracking-editorial text-muted mb-2">
        Staging 3D Hero Campaign ({Math.round(progress)}%)
      </p>
      <div className="w-44 h-[2px] bg-hairline overflow-hidden">
        <div className="h-full bg-ink" style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
    </div>
  );
}

/**
 * Interactive Admin 3D Hero Studio Campaign Staging Viewport:
 * Automatically builds a full luxury architectural campaign environment around the generated
 * or uploaded GLB, with camera angle presets, PBR/wireframe topology inspection, and live lighting.
 */
export default function HeroStudioPreview({
  modelUrl,
  title,
  scaleMultiplier = 1,
  rotationYDeg = 0,
  elevationOffset = 0,
  initialLighting = 'parisian_daylight',
}: HeroStudioPreviewProps) {
  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const lowPower = useMemo(() => isLowPowerDevice(), []);
  const reducedMotion = usePrefersReducedMotion();
  const controlsRef = useRef<React.ElementRef<typeof OrbitControls>>(null);

  const [paused, setPaused] = useState(false);
  const [wireframe, setWireframe] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [lightingKey, setLightingKey] = useState<AmbientLightingPreset>(initialLighting);
  const [cameraPresetId, setCameraPresetId] = useState<StudioCameraPresetId>('campaign_wide');

  const atmosphere = getLightingAtmosphere(lightingKey);
  const activeCameraPreset =
    STUDIO_CAMERA_PRESETS.find((p) => p.id === cameraPresetId) || STUDIO_CAMERA_PRESETS[0];

  if (!webglSupported) {
    return (
      <div className="w-full min-h-[420px] flex items-center justify-center bg-linen border border-hairline text-xs uppercase tracking-editorial text-muted p-6 text-center">
        WebGL is required to inspect 3D models in the studio viewport.
      </div>
    );
  }

  return (
    <div className="relative w-full h-[460px] sm:h-[520px] border border-hairline overflow-hidden select-none">
      <StudioLoader />

      <StudioBoundary>
        <Canvas
          key={`${resetKey}-${modelUrl}`}
          shadows={!lowPower}
          dpr={lowPower ? [1, 1.35] : [1, 2]}
          camera={{ position: [0.22, 1.38, 3.85], fov: 38 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: atmosphere.exposure,
          }}
          className="cursor-grab active:cursor-grabbing"
        >
          <color attach="background" args={[atmosphere.background]} />

          <Suspense fallback={null}>
            <Environment
              files="/hdri/fashion_studio_1k.hdr"
              environmentIntensity={atmosphere.envIntensity}
            />
          </Suspense>

          <ambientLight intensity={atmosphere.ambientIntensity} color={atmosphere.ambientColor} />
          <directionalLight
            position={[2.8, 4.8, 3.4]}
            intensity={atmosphere.keyIntensity}
            color={atmosphere.keyColor}
            castShadow={!lowPower}
            shadow-mapSize={[1024, 1024]}
          />
          <spotLight
            position={[0, 4.6, 1.2]}
            angle={0.48}
            penumbra={0.85}
            intensity={atmosphere.spotIntensity * 1.1}
            distance={10}
            color={atmosphere.spotColor}
          />
          <directionalLight
            position={[-3.2, 2.6, -2.5]}
            intensity={atmosphere.rimIntensity}
            color={atmosphere.rimColor}
          />

          <Suspense fallback={null}>
            <CampaignArchitecturalStage isDark={atmosphere.isDarkTheme} />
            <HeroStageSubject
              modelUrl={modelUrl}
              scaleMultiplier={scaleMultiplier}
              rotationYDeg={rotationYDeg}
              elevationOffset={elevationOffset}
              paused={paused}
              reducedMotion={reducedMotion}
              wireframe={wireframe}
            />
            <ContactShadows
              position={[0, 0.008, 0]}
              opacity={0.44}
              scale={5.4}
              blur={2.0}
              far={2.8}
              color="#1A1612"
            />
          </Suspense>

          <OrbitControls
            ref={controlsRef}
            enableZoom
            minDistance={1.35}
            maxDistance={5.2}
            maxPolarAngle={Math.PI * 0.49}
            enablePan={false}
            enableDamping
            dampingFactor={0.06}
            target={[0, 1.05, 0]}
          />
          <StudioCameraAnimator preset={activeCameraPreset} controlsRef={controlsRef} />
        </Canvas>
      </StudioBoundary>

      {/* Top Lighting & Campaign Stage Bar */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-canvas/92 backdrop-blur-sm border border-hairline px-3 py-1.5">
          <p className="text-[10px] uppercase tracking-editorial text-accent">
            3D Campaign Environment Preview
          </p>
          {title && <p className="text-xs font-medium text-ink truncate max-w-[220px]">{title}</p>}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 bg-canvas/92 backdrop-blur-sm border border-hairline p-1">
          <Sun className="w-3.5 h-3.5 text-muted mx-1" />
          {(Object.keys(LIGHTING_ATMOSPHERES) as AmbientLightingPreset[]).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setLightingKey(key)}
              className={`px-2 py-1 text-[10px] uppercase tracking-editorial transition-colors ${
                lightingKey === key ? 'bg-ink text-canvas' : 'text-ink hover:bg-linen'
              }`}
            >
              {LIGHTING_ATMOSPHERES[key].label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {/* Bottom Camera Presets + Mesh / PBR Inspection Controls */}
      <div className="absolute inset-x-0 bottom-0 p-3 flex flex-wrap items-center justify-between gap-2 bg-gradient-to-t from-ink/35 to-transparent">
        <div className="flex flex-wrap items-center gap-1 bg-canvas/92 border border-hairline p-1">
          <Camera className="w-3.5 h-3.5 text-muted mx-1" />
          {STUDIO_CAMERA_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setCameraPresetId(preset.id)}
              className={`px-2 py-1 text-[10px] uppercase tracking-editorial transition-colors ${
                cameraPresetId === preset.id ? 'bg-ink text-canvas' : 'text-ink hover:bg-linen'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setWireframe((w) => !w)}
            className={`inline-flex items-center gap-1 border px-2.5 py-1 text-[10px] uppercase tracking-editorial transition-colors ${
              wireframe
                ? 'bg-ink text-canvas border-ink'
                : 'bg-canvas/92 text-ink border-hairline hover:border-ink'
            }`}
          >
            <Grid className="w-3 h-3" />
            {wireframe ? 'PBR Textures' : 'Topology'}
          </button>
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1 bg-canvas/92 border border-hairline px-2.5 py-1 text-[10px] uppercase tracking-editorial text-ink hover:border-ink"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              {paused ? 'Rotate' : 'Pause'}
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setCameraPresetId('campaign_wide');
              setResetKey((k) => k + 1);
            }}
            aria-label="Reset studio camera"
            className="bg-canvas/92 border border-hairline p-1.5 text-ink hover:border-ink"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
