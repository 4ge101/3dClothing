import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Html } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { Product } from '@/types/database';
import { formatMoney, getEffectivePrice, getPrimaryImage, getTotalStock } from '@/lib/format';
import { NormalizedGLTFModel } from '../NormalizedGLTFModel';

interface ProductDisplayPlinthProps {
  product: Product;
  position: [number, number, number];
  rotationY?: number;
  currencySymbol: string;
  isSelected?: boolean;
  darkPedestal?: boolean;
  onSelect: (product: Product, worldPos: [number, number, number]) => void;
}

function useSafeImageTexture(url: string | null) {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!url) {
      setTexture(null);
      return;
    }
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin('anonymous');
    loader.load(
      url,
      (tex) => {
        if (cancelled) {
          tex.dispose();
          return;
        }
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = 8;
        tex.needsUpdate = true;
        setTexture(tex);
      },
      undefined,
      () => {
        if (!cancelled) setTexture(null);
      }
    );
    return () => {
      cancelled = true;
      setTexture((prev) => {
        prev?.dispose();
        return null;
      });
    };
  }, [url]);

  return texture;
}

function SlowlyRotatingModel({ url }: { url: string }) {
  const ref = useRef<THREE.Group>(null);
  useFrame((_s, delta) => {
    if (ref.current) {
      ref.current.rotation.y += Math.min(delta, 0.05) * 0.22;
    }
  });
  return (
    <group ref={ref} position={[0, 0.74, 0]}>
      <NormalizedGLTFModel url={url} targetHeight={1.06} envMapIntensity={1.25} />
    </group>
  );
}

/**
 * Dynamic Database-Driven Product Display inside the 3D Virtual Fashion Boutique:
 * - Renders the genuine admin-uploaded 3D GLB (`model_3d_url`) on a sculpted honed marble pedestal.
 * - Or showcases real high-resolution product photography inside a backlit brushed-brass architectural easel.
 */
export function ProductDisplayPlinth({
  product,
  position,
  rotationY = 0,
  currencySymbol,
  isSelected = false,
  darkPedestal = false,
  onSelect,
}: ProductDisplayPlinthProps) {
  const [hovered, setHovered] = useState(false);
  const primaryImage = useMemo(() => getPrimaryImage(product), [product]);
  const photoTexture = useSafeImageTexture(product.model_3d_url ? null : primaryImage);
  const effectivePrice = getEffectivePrice(product);
  const totalStock = getTotalStock(product);

  useEffect(() => {
    if (hovered) {
      document.body.style.cursor = 'pointer';
    }
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, [hovered]);

  const { plinthGeo, brassRingGeo } = useMemo(() => {
    const r = 0.44;
    const h = 0.72;
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(r * 1.06, 0),
      new THREE.Vector2(r * 1.06, 0.042),
      new THREE.Vector2(r * 0.98, 0.072),
      new THREE.Vector2(r * 0.98, h - 0.042),
      new THREE.Vector2(r * 1.04, h - 0.016),
      new THREE.Vector2(r * 1.01, h),
      new THREE.Vector2(0.001, h),
    ];
    const pGeo = new THREE.LatheGeometry(pts, 48);
    pGeo.computeVertexNormals();
    const bGeo = new THREE.CylinderGeometry(r * 1.015, r * 1.015, 0.02, 48);
    return { plinthGeo: pGeo, brassRingGeo: bGeo };
  }, []);

  useEffect(() => {
    return () => {
      plinthGeo.dispose();
      brassRingGeo.dispose();
    };
  }, [plinthGeo, brassRingGeo]);

  const plinthColor = darkPedestal
    ? hovered || isSelected
      ? '#3A3530'
      : '#282421'
    : hovered || isSelected
    ? '#FFFDF9'
    : '#F5F0E8';

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHovered(true);
      }}
      onPointerOut={(e) => {
        e.stopPropagation();
        setHovered(false);
      }}
      onClick={(e) => {
        e.stopPropagation();
        onSelect(product, position);
      }}
    >
      {/* Sculpted Honed Marble Exhibition Plinth */}
      <mesh geometry={plinthGeo} castShadow receiveShadow>
        <meshPhysicalMaterial
          color={plinthColor}
          roughness={darkPedestal ? 0.24 : 0.32}
          clearcoat={darkPedestal ? 0.42 : 0.22}
          envMapIntensity={1.08}
        />
      </mesh>

      {/* Recessed Illuminated Brushed-Brass Reveal Ring */}
      <mesh geometry={brassRingGeo} position={[0, 0.67, 0]}>
        <meshStandardMaterial
          color={hovered || isSelected ? '#E6C992' : '#C8A974'}
          roughness={0.22}
          metalness={0.94}
          emissive={hovered || isSelected ? '#6B5125' : '#000000'}
          emissiveIntensity={hovered || isSelected ? 0.5 : 0}
        />
      </mesh>

      {/* Genuine 3D Garment OR Luxury Brushed-Brass Museum Photography Easel */}
      {product.model_3d_url ? (
        <Suspense fallback={null}>
          <SlowlyRotatingModel url={product.model_3d_url} />
        </Suspense>
      ) : (
        <group position={[0, 0.72, 0]}>
          {/* Brushed-brass weighted easel base */}
          <mesh position={[0, 0.032, 0]} castShadow>
            <boxGeometry args={[0.82, 0.045, 0.16]} />
            <meshStandardMaterial color="#C8A974" roughness={0.22} metalness={0.93} />
          </mesh>
          {/* Outer gilded architectural bezel */}
          <mesh position={[0, 0.60, 0]} castShadow receiveShadow>
            <boxGeometry args={[0.88, 1.12, 0.045]} />
            <meshStandardMaterial color="#C8A974" roughness={0.24} metalness={0.92} />
          </mesh>
          {/* Inner archival passe-partout */}
          <mesh position={[0, 0.60, 0.025]}>
            <planeGeometry args={[0.82, 1.06]} />
            <meshStandardMaterial color="#F7F3EC" roughness={0.9} />
          </mesh>
          {/* High-Resolution Real Product Photograph */}
          <mesh position={[0, 0.60, 0.029]}>
            <planeGeometry args={[0.75, 0.99]} />
            {photoTexture ? (
              <meshStandardMaterial map={photoTexture} roughness={0.4} metalness={0.0} />
            ) : (
              <meshStandardMaterial color="#E6DED2" roughness={0.85} />
            )}
          </mesh>
        </group>
      )}

      {/* Clean Architectural Hover / Selected Tag */}
      {(hovered || isSelected) && (
        <Html
          position={[0, 2.02, 0]}
          center
          distanceFactor={9}
          style={{ pointerEvents: 'none' }}
        >
          <div className="bg-ink/94 text-canvas px-4 py-2 border border-canvas/25 shadow-xl whitespace-nowrap text-center backdrop-blur-md">
            <p className="font-display text-sm leading-tight tracking-wide">{product.name}</p>
            <p className="text-[10px] uppercase tracking-editorial text-canvas/80 mt-0.5">
              {formatMoney(effectivePrice, currencySymbol)} ·{' '}
              {totalStock > 0 ? 'Inspect Piece' : 'Sold Out'}
            </p>
          </div>
        </Html>
      )}
    </group>
  );
}
