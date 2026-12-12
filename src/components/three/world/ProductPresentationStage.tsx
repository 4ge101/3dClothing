import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { ContactShadows, Text } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Product } from '@/types/database';
import { NormalizedGLTFModel } from '../NormalizedGLTFModel';
import { PRODUCT_ATELIER_ORIGIN } from './worldConfig';

function useSafePhotoTexture(url: string | null | undefined) {
  const [tex, setTex] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) {
      setTex(null);
      return;
    }
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (t) => {
        if (cancelled) {
          t.dispose();
          return;
        }
        t.colorSpace = THREE.SRGBColorSpace;
        t.anisotropy = 8;
        t.needsUpdate = true;
        setTex(t);
      },
      undefined,
      () => {
        if (!cancelled) setTex(null);
      }
    );
    return () => {
      cancelled = true;
      setTex((prev) => {
        prev?.dispose();
        return null;
      });
    };
  }, [url]);
  return tex;
}

function StudioTurntableSubject({
  product,
  activeImageUrl,
  paused,
  manualYaw,
}: {
  product: Product;
  activeImageUrl: string | null;
  paused: boolean;
  manualYaw: number;
}) {
  const groupRef = useRef<THREE.Group>(null);
  const photoTex = useSafePhotoTexture(product.model_3d_url ? null : activeImageUrl);

  useFrame((_s, delta) => {
    if (!groupRef.current) return;
    if (product.model_3d_url) {
      if (!paused) {
        groupRef.current.rotation.y += Math.min(delta, 0.05) * 0.28;
      }
      groupRef.current.rotation.y = THREE.MathUtils.damp(
        groupRef.current.rotation.y,
        paused ? manualYaw : groupRef.current.rotation.y,
        6,
        Math.min(delta, 0.05)
      );
    } else {
      groupRef.current.rotation.y = THREE.MathUtils.damp(
        groupRef.current.rotation.y,
        manualYaw * 0.25,
        6,
        Math.min(delta, 0.05)
      );
    }
  });

  if (product.model_3d_url) {
    return (
      <group ref={groupRef} position={[0, 0.42, 0]}>
        <Suspense fallback={null}>
          <NormalizedGLTFModel url={product.model_3d_url} targetHeight={1.48} envMapIntensity={1.3} />
        </Suspense>
      </group>
    );
  }

  // Truthful Museum-Framed High-Resolution Photography Presentation inside the 3D Atelier
  return (
    <group ref={groupRef} position={[0, 0.42, 0]}>
      {/* Sculpted Brass Easel Pedestal */}
      <mesh position={[0, 0.035, 0]} castShadow>
        <boxGeometry args={[1.18, 0.06, 0.22]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.93} />
      </mesh>
      {/* Monumental Gallery Frame */}
      <mesh position={[0, 0.88, 0]} castShadow receiveShadow>
        <boxGeometry args={[1.26, 1.62, 0.06]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.92} />
      </mesh>
      {/* Archival Linen Mat */}
      <mesh position={[0, 0.88, 0.033]}>
        <planeGeometry args={[1.18, 1.54]} />
        <meshStandardMaterial color="#F7F4ED" roughness={0.9} />
      </mesh>
      {/* Active Product Photograph */}
      <mesh position={[0, 0.88, 0.038]}>
        <planeGeometry args={[1.08, 1.44]} />
        {photoTex ? (
          <meshStandardMaterial map={photoTex} roughness={0.36} metalness={0.0} />
        ) : (
          <meshStandardMaterial color="#E4DCD0" roughness={0.86} />
        )}
      </mesh>
    </group>
  );
}

interface ProductPresentationStageProps {
  product: Product | null;
  activeImageUrl: string | null;
  isDarkTheme: boolean;
  paused: boolean;
  manualYaw: number;
}

/**
 * Space 06: Private Product Presentation Atelier inside the persistent 3D WebGL world.
 * Located in its own sunlit circular limestone rotunda chamber so inspecting any garment
 * feels like stepping into a VIP Parisian fitting salon without ever reloading WebGL.
 */
export function ProductPresentationStage({
  product,
  activeImageUrl,
  isDarkTheme,
  paused,
  manualYaw,
}: ProductPresentationStageProps) {
  const { plinthGeo, backdropGeo } = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(1.02, 0),
      new THREE.Vector2(1.02, 0.06),
      new THREE.Vector2(0.95, 0.09),
      new THREE.Vector2(0.95, 0.36),
      new THREE.Vector2(0.99, 0.39),
      new THREE.Vector2(0.96, 0.42),
      new THREE.Vector2(0.001, 0.42),
    ];
    const p = new THREE.LatheGeometry(pts, 64);
    p.computeVertexNormals();
    const b = new THREE.CylinderGeometry(5.6, 5.6, 5.4, 64, 1, true);
    return { plinthGeo: p, backdropGeo: b };
  }, []);

  useEffect(() => {
    return () => {
      plinthGeo.dispose();
      backdropGeo.dispose();
    };
  }, [plinthGeo, backdropGeo]);

  if (!product) return null;

  return (
    <group position={PRODUCT_ATELIER_ORIGIN}>
      {/* Circular Honed Marble Salon Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <circleGeometry args={[5.7, 64]} />
        <meshPhysicalMaterial
          color={isDarkTheme ? '#221F1C' : '#EFEAE0'}
          roughness={0.26}
          clearcoat={0.32}
          envMapIntensity={1.0}
        />
      </mesh>

      {/* Recessed Brass Floor Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, 0]}>
        <ringGeometry args={[1.65, 1.71, 64]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
      </mesh>

      {/* Circular Venetian Plaster Rotunda Enclosure */}
      <mesh geometry={backdropGeo} position={[0, 2.7, 0]} receiveShadow>
        <meshStandardMaterial
          color={isDarkTheme ? '#282420' : '#EBE4D8'}
          roughness={0.86}
          side={THREE.BackSide}
        />
      </mesh>

      {/* Ceiling & Luminous Studio Ring Light */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 5.38, 0]}>
        <circleGeometry args={[5.7, 64]} />
        <meshStandardMaterial color={isDarkTheme ? '#1B1816' : '#F4F0E8'} roughness={0.9} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 5.32, 0]}>
        <torusGeometry args={[2.1, 0.05, 16, 64]} />
        <meshStandardMaterial color="#FFFBF0" emissive="#FFE8C2" emissiveIntensity={1.2} />
      </mesh>

      {/* Architectural Brass Halo behind Turntable */}
      <mesh position={[0, 1.48, -1.75]}>
        <torusGeometry args={[1.55, 0.025, 16, 64, Math.PI]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
      </mesh>

      {/* Architectural Wall Typography */}
      <Text
        position={[0, 3.38, -2.6]}
        fontSize={0.22}
        letterSpacing={0.2}
        color={isDarkTheme ? '#EDE4D8' : '#26211D'}
        anchorX="center"
        anchorY="middle"
        maxWidth={5.2}
      >
        {(product.collection?.name || product.category?.name || 'PRIVATE ATELIER').toUpperCase()}
      </Text>

      {/* Dedicated Studio 3-Point Key + Rim Lighting */}
      <spotLight
        position={[1.8, 4.6, 3.2]}
        angle={0.5}
        penumbra={0.85}
        intensity={5.5}
        distance={11}
        decay={2}
        color="#FFF3E0"
        castShadow
      />
      <pointLight position={[-2.4, 2.5, -1.8]} intensity={1.8} distance={8} color="#DCE8FA" />

      {/* Sculpted Honed Marble Turntable Stage */}
      <mesh geometry={plinthGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={isDarkTheme ? '#3D3731' : '#FAF7F1'}
          roughness={0.30}
          clearcoat={0.25}
        />
      </mesh>
      <mesh position={[0, 0.37, 0]}>
        <cylinderGeometry args={[0.975, 0.975, 0.018, 64]} />
        <meshStandardMaterial color="#CBAE7C" roughness={0.22} metalness={0.94} />
      </mesh>

      {/* Flanking Atelier Mirror & Velvet Chair for Boutique Scale */}
      <Suspense fallback={null}>
        <NormalizedGLTFModel
          url="/models/boutique/arched_atelier_mirror.glb"
          targetHeight={2.25}
          position={[-2.95, 0, -1.6]}
          rotation={[0, 0.55, 0]}
        />
        <NormalizedGLTFModel
          url="/models/boutique/sculptural_chandelier.glb"
          targetHeight={1.25}
          position={[0, 5.34, 0]}
          alignTop
          castShadow={false}
        />
      </Suspense>

      {/* Active Garment (Real 3D GLB or Museum Photography Easel) */}
      <StudioTurntableSubject
        product={product}
        activeImageUrl={activeImageUrl}
        paused={paused}
        manualYaw={manualYaw}
      />

      <ContactShadows
        position={[0, 0.006, 0]}
        opacity={0.42}
        scale={6.0}
        blur={2.0}
        far={2.6}
        resolution={256}
        color="#1A1612"
      />
    </group>
  );
}
