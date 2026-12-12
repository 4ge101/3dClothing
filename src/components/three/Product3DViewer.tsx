import React, { Component, Suspense, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { ContactShadows, Environment, OrbitControls, useProgress } from '@react-three/drei';
import * as THREE from 'three';
import { Pause, Play, RotateCcw } from 'lucide-react';
import { NormalizedGLTFModel } from './NormalizedGLTFModel';
import { detectWebGLSupport, isLowPowerDevice, usePrefersReducedMotion } from './webglSupport';

interface Product3DViewerProps {
  modelUrl: string;
  productName?: string;
}

class ViewerBoundary extends Component<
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
        <div className="w-full h-full flex items-center justify-center bg-linen text-xs uppercase tracking-editorial text-muted p-6 text-center">
          3D asset could not be loaded. Switch to Gallery View to inspect product photography.
        </div>
      );
    }
    return this.props.children;
  }
}

function StudioMarblePlinth() {
  const geo = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.55, 0),
      new THREE.Vector2(0.55, 0.04),
      new THREE.Vector2(0.51, 0.065),
      new THREE.Vector2(0.51, 0.14),
      new THREE.Vector2(0.53, 0.16),
      new THREE.Vector2(0.001, 0.16),
    ];
    const g = new THREE.LatheGeometry(pts, 56);
    g.computeVertexNormals();
    return g;
  }, []);

  return (
    <group position={[0, -0.74, 0]}>
      <mesh geometry={geo} receiveShadow castShadow>
        <meshPhysicalMaterial color="#F5F0E8" roughness={0.34} clearcoat={0.18} />
      </mesh>
      <mesh position={[0, 0.125, 0]}>
        <cylinderGeometry args={[0.525, 0.525, 0.014, 56]} />
        <meshStandardMaterial color="#C5A674" roughness={0.24} metalness={0.92} />
      </mesh>
    </group>
  );
}

function TurntableStage({
  modelUrl,
  paused,
  reducedMotion,
}: {
  modelUrl: string;
  paused: boolean;
  reducedMotion: boolean;
}) {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((_state, delta) => {
    if (!groupRef.current || paused || reducedMotion) return;
    groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.25;
  });

  return (
    <group>
      <StudioMarblePlinth />
      <group ref={groupRef} position={[0, -0.58, 0]}>
        <NormalizedGLTFModel url={modelUrl} targetMaxExtent={1.25} envMapIntensity={1.2} />
      </group>
    </group>
  );
}

function ViewerLoader() {
  const { active, progress } = useProgress();
  if (!active) return null;
  return (
    <div className="pointer-events-none absolute inset-0 z-10 flex flex-col items-center justify-center bg-canvas/85">
      <p className="text-[10px] uppercase tracking-editorial text-muted mb-2">
        Loading 3D Garment ({Math.round(progress)}%)
      </p>
      <div className="w-36 h-[2px] bg-hairline overflow-hidden">
        <div className="h-full bg-ink" style={{ width: `${Math.min(100, progress)}%` }} />
      </div>
    </div>
  );
}

/**
 * Cinema-lit interactive 3D garment inspector — rendered ONLY when a product has a real
 * admin-uploaded .glb asset (never generates fake 3D placeholders).
 */
export default function Product3DViewer({ modelUrl, productName }: Product3DViewerProps) {
  const webglSupported = useMemo(() => detectWebGLSupport(), []);
  const lowPower = useMemo(() => isLowPowerDevice(), []);
  const reducedMotion = usePrefersReducedMotion();
  const [paused, setPaused] = useState(true);
  const [resetKey, setResetKey] = useState(0);

  if (!webglSupported) {
    return (
      <div className="w-full aspect-[4/5] flex items-center justify-center bg-linen border border-hairline text-xs uppercase tracking-editorial text-muted p-6 text-center">
        WebGL is not supported on this device. Use Gallery View to inspect product photography.
      </div>
    );
  }

  return (
    <div className="relative w-full aspect-[4/5] bg-[#EAE5DC] border border-hairline overflow-hidden select-none">
      <ViewerLoader />

      <ViewerBoundary>
        <Canvas
          key={`${resetKey}-${modelUrl}`}
          shadows={!lowPower}
          dpr={lowPower ? [1, 1.35] : [1, 2]}
          camera={{ position: [0, 0.22, 2.35], fov: 34 }}
          gl={{
            antialias: true,
            toneMapping: THREE.ACESFilmicToneMapping,
            toneMappingExposure: 1.02,
          }}
          className="cursor-grab active:cursor-grabbing"
        >
          <color attach="background" args={['#EAE5DC']} />

          <Suspense fallback={null}>
            <Environment files="/hdri/fashion_studio_1k.hdr" environmentIntensity={0.95} />
          </Suspense>

          <ambientLight intensity={0.25} />
          <directionalLight
            position={[2.5, 4.2, 3.2]}
            intensity={1.5}
            color="#FFF6EA"
            castShadow={!lowPower}
            shadow-mapSize={[1024, 1024]}
          />
          <directionalLight position={[-3.0, 2.0, -2.2]} intensity={0.6} color="#DDE6F4" />

          <Suspense fallback={null}>
            <TurntableStage modelUrl={modelUrl} paused={paused} reducedMotion={reducedMotion} />
            <ContactShadows
              position={[0, -0.58, 0]}
              opacity={0.38}
              scale={3.6}
              blur={2.2}
              far={2.2}
              color="#221E1A"
            />
          </Suspense>

          <OrbitControls
            enableZoom
            minDistance={1.15}
            maxDistance={4.2}
            enablePan={false}
            enableDamping
            dampingFactor={0.06}
            target={[0, 0.02, 0]}
          />
        </Canvas>
      </ViewerBoundary>

      <div className="absolute inset-x-0 bottom-0 p-3 flex items-center justify-between bg-gradient-to-t from-canvas/85 to-transparent">
        <span className="text-[10px] uppercase tracking-editorial text-muted truncate pr-3">
          {productName ? `3D Inspection · ${productName}` : '3D Garment Inspection · Drag & Scroll to Zoom'}
        </span>

        <div className="flex items-center gap-1.5 shrink-0">
          {!reducedMotion && (
            <button
              type="button"
              onClick={() => setPaused((p) => !p)}
              className="inline-flex items-center gap-1 bg-canvas/90 border border-hairline px-2 py-1 text-[10px] uppercase tracking-editorial text-ink hover:border-ink"
            >
              {paused ? <Play className="w-3 h-3" /> : <Pause className="w-3 h-3" />}
              <span>{paused ? 'Rotate' : 'Pause'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setResetKey((k) => k + 1)}
            aria-label="Reset 3D view"
            className="bg-canvas/90 border border-hairline p-1 text-ink hover:border-ink"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );
}
