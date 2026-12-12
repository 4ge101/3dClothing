import React, { Component, Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { Pause, Play, RotateCcw, Sun } from 'lucide-react';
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
        <div className="w-full h-full min-h-[380px] flex items-center justify-center bg-linen text-xs uppercase tracking-editorial text-muted p-6 text-center">
          Unable to load 3D model preview. Verify the GLB/GLTF file is accessible and valid.
        </div>
      );
    }
    return this.props.children;
  }
}

function PreviewPlinth({ isDark }: { isDark: boolean }) {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.56, 0),
      new THREE.Vector2(0.56, 0.045),
      new THREE.Vector2(0.52, 0.07),
      new THREE.Vector2(0.52, 0.56),
      new THREE.Vector2(0.55, 0.585),
      new THREE.Vector2(0.53, 0.6),
      new THREE.Vector2(0.001, 0.6),
    ];
    const g = new THREE.LatheGeometry(pts, 56);
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <group position={[0, -0.82, 0]}>
      <mesh geometry={geo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={isDark ? '#423C36' : '#F6F2EA'}
          roughness={0.34}
          clearcoat={0.18}
        />
      </mesh>
      <mesh position={[0, 0.555, 0]}>
        <cylinderGeometry args={[0.535, 0.535, 0.016, 56]} />
        <meshStandardMaterial color="#C5A674" roughness={0.24} metalness={0.92} />
      </mesh>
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
}: {
  modelUrl: string;
  scaleMultiplier: number;
  rotationYDeg: number;
  elevationOffset: number;
  paused: boolean;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const baseRad = (rotationYDeg * Math.PI) / 180;

  useFrame((_s, delta) => {
    if (!groupRef.current || paused || reducedMotion) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.25;
  });

  return (
    <group
      ref={groupRef}
      position={[0, -0.22 + elevationOffset, 0]}
      rotation={[0, baseRad, 0]}
    >
      <NormalizedGLTFModel
        url={modelUrl}
        targetHeight={1.08 * scaleMultiplier}
        envMapIntensity={1.2}
      />
    </group>
  );
}

function StudioLoader() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-canvas/85">
      <p className="text-[10px] uppercase tracking-editorial text-muted mb-2">
        Loading 3D Hero Asset ({Math.round(progress)}%)
      </p>
      <div className="w-40 h-[2px] bg-hairline overflow-hidden">
        <div className="h-full bg-ink" style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
    </div>
  );
}

/**
 * Interactive Admin 3D Hero Studio Inspection Stage:
 * Renders the generated or uploaded GLB atop a replica flagship Carrara marble plinth
 * with selectable boutique lighting presets, live transform controls, and 360° orbit inspection.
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

  const [paused, setPaused] = useState(false);
  const [resetKey, setResetKey] = useState(0);
  const [lightingKey, setLightingKey] = useState<AmbientLightingPreset>(initialLighting);

  const atmosphere = getLightingAtmosphere(lightingKey);

  if (!webglSupported) {
    return (
      <div className="w-full min-h-[380px] flex items-center justify-center bg-linen border border-hairline text-xs uppercase tracking-editorial text-muted p-6 text-center">
        WebGL is required to inspect 3D models in the studio viewport.
      </div>
    );
  }

  return (
    <div className="relative w-full h-[420px] sm:h-[480px] border border-hairline overflow-hidden select-none">
      <StudioLoader />

      <StudioBoundary>
        <Canvas
          key={`${resetKey}-${modelUrl}`}
          shadows={!lowPower}
          dpr={lowPower ? [1, 1.35] : [1, 2]}
          camera={{ position: [0.15, 0.55, 2.85], fov: 36 }}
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
            position={[2.8, 4.5, 3.2]}
            intensity={atmosphere.keyIntensity}
            color={atmosphere.keyColor}
            castShadow={!lowPower}
            shadow-mapSize={[1024, 1024]}
          />
          <spotLight
            position={[0, 3.4, 0.6]}
            angle={0.45}
            penumbra={0.85}
            intensity={atmosphere.spotIntensity}
            distance={8}
            color={atmosphere.spotColor}
          />
          <directionalLight
            position={[-3.0, 2.2, -2.2]}
            intensity={atmosphere.rimIntensity}
            color={atmosphere.rimColor}
          />

          <Suspense fallback={null}>
            <PreviewPlinth isDark={atmosphere.isDarkTheme} />
            <HeroStageSubject
              modelUrl={modelUrl}
              scaleMultiplier={scaleMultiplier}
              rotationYDeg={rotationYDeg}
              elevationOffset={elevationOffset}
              paused={paused}
              reducedMotion={reducedMotion}
            />
            <ContactShadows
              position={[0, -0.818, 0]}
              opacity={0.42}
              scale={4.2}
              blur={2.1}
              far={2.4}
              color="#1E1A16"
            />
          </Suspense>

          <OrbitControls
            enableZoom
            minDistance={1.3}
            maxDistance={5.2}
            enablePan={false}
            enableDamping
            dampingFactor={0.06}
            target={[0, 0.25, 0]}
          />
        </Canvas>
      </StudioBoundary>

      {/* Top Lighting Preset Bar */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        <div className="pointer-events-auto bg-canvas/90 backdrop-blur-sm border border-hairline px-3 py-1.5">
          <p className="text-[10px] uppercase tracking-editorial text-accent">
            3D Hero Studio Inspection
          </p>
          {title && <p className="text-xs font-medium text-ink truncate max-w-[220px]">{title}</p>}
        </div>

        <div className="pointer-events-auto flex items-center gap-1 bg-canvas/90 backdrop-blur-sm border border-hairline p-1">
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

      {/* Bottom Controls */}
      <div className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between bg-gradient-to-t from-ink/25 to-transparent">
        <span className="text-[10px] uppercase tracking-editorial text-canvas bg-ink/75 px-2.5 py-1">
          Drag to orbit · Scroll to zoom · Inspect all sides before publishing
        </span>
        <div className="flex items-center gap-1.5">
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
            onClick={() => setResetKey((k) => k + 1)}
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
