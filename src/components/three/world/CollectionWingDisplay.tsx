import { Suspense, useEffect, useState } from 'react';
import { Html, Text } from '@react-three/drei';
import * as THREE from 'three';
import type { Collection, Product } from '@/types/database';
import { NormalizedGLTFModel } from '../NormalizedGLTFModel';
import { ProductDisplayPlinth } from './ProductDisplayPlinth';

function useSafeTexture(url: string | null) {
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

interface PavilionTheme {
  backdropColor: string;
  floorColor: string;
  frameColor: string;
  accentColor: string;
  titleColor: string;
  darkPedestal: boolean;
  mannequinUrl: string;
}

/**
 * Curated architectural pavilion themes assigned dynamically by index to whatever
 * collections exist in the live database (zero hardcoded collection names!).
 */
const PAVILION_THEMES: PavilionTheme[] = [
  {
    backdropColor: '#24211E', // Monolith Obsidian & Champagne Brass
    floorColor: '#1E1B18',
    frameColor: '#CBAE7C',
    accentColor: '#FFE1B2',
    titleColor: '#F6F0E6',
    darkPedestal: true,
    mannequinUrl: '/models/boutique/couture_mannequin_street.glb',
  },
  {
    backdropColor: '#EAE3D7', // Limestone & Pleated Silk
    floorColor: '#E2D9C9',
    frameColor: '#C5A674',
    accentColor: '#FFF3DF',
    titleColor: '#231F1B',
    darkPedestal: false,
    mannequinUrl: '/models/boutique/couture_mannequin_dress.glb',
  },
  {
    backdropColor: '#3D2F26', // Smoked Walnut & Heritage Cashmere
    floorColor: '#30251E',
    frameColor: '#D2B582',
    accentColor: '#FFE0AE',
    titleColor: '#F5EDE1',
    darkPedestal: true,
    mannequinUrl: '/models/boutique/couture_mannequin_coat.glb',
  },
  {
    backdropColor: '#F3EFE8', // Alabaster Gallery Minimal
    floorColor: '#E9E3D9',
    frameColor: '#9C8D7C',
    accentColor: '#FFFBF2',
    titleColor: '#1C1917',
    darkPedestal: false,
    mannequinUrl: '/models/boutique/couture_mannequin_street.glb',
  },
  {
    backdropColor: '#2D2824', // Espresso Bronze Runway
    floorColor: '#231F1C',
    frameColor: '#CFAF7A',
    accentColor: '#FFE4BA',
    titleColor: '#F4EDE3',
    darkPedestal: true,
    mannequinUrl: '/models/boutique/couture_mannequin_dress.glb',
  },
  {
    backdropColor: '#DED4C5', // Sandstone Atelier
    floorColor: '#D4C8B6',
    frameColor: '#B89660',
    accentColor: '#FFF0D6',
    titleColor: '#211D19',
    darkPedestal: false,
    mannequinUrl: '/models/boutique/couture_mannequin_coat.glb',
  },
];

interface CollectionPavilionProps {
  collection: Collection;
  themeIndex: number;
  products: Product[];
  side: 'left' | 'right';
  z: number;
  currencySymbol: string;
  activeCollectionId: string | null;
  selectedProductId: string | null;
  onSelectCollection: (
    collection: Collection,
    cameraPos: [number, number, number],
    target: [number, number, number]
  ) => void;
  onSelectProduct: (product: Product, worldPos: [number, number, number]) => void;
}

function CollectionPavilion({
  collection,
  themeIndex,
  products,
  side,
  z,
  currencySymbol,
  activeCollectionId,
  selectedProductId,
  onSelectCollection,
  onSelectProduct,
}: CollectionPavilionProps) {
  const [hovered, setHovered] = useState(false);
  const campaignTex = useSafeTexture(collection.image_url);
  const theme = PAVILION_THEMES[themeIndex % PAVILION_THEMES.length];

  const isLeft = side === 'left';
  const wallX = isLeft ? -7.25 : 7.25;
  const dir = isLeft ? 1 : -1;
  const rotY = isLeft ? Math.PI / 2 : -Math.PI / 2;
  const isActive = activeCollectionId === collection.id;

  const focusCameraPos: [number, number, number] = [isLeft ? -0.95 : 0.95, 1.72, z + 2.35];
  const focusTarget: [number, number, number] = [isLeft ? -5.2 : 5.2, 1.48, z];

  return (
    <group>
      {/* Distinct Architecturally Themed Floor Carpet & Brass Border for this Collection Bay */}
      <mesh
        rotation={[-Math.PI / 2, 0, 0]}
        position={[wallX + dir * 2.1, 0.004, z]}
        receiveShadow
      >
        <planeGeometry args={[4.2, 4.9]} />
        <meshPhysicalMaterial
          color={theme.floorColor}
          roughness={0.3}
          clearcoat={0.22}
          envMapIntensity={0.9}
        />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[wallX + dir * 4.22, 0.006, z]}>
        <planeGeometry args={[0.04, 4.9]} />
        <meshStandardMaterial color={theme.frameColor} roughness={0.22} metalness={0.92} />
      </mesh>

      {/* Architectural Pavilion Wall Feature Panel & Illuminated Header Portal */}
      <group
        position={[wallX, 0, z]}
        rotation={[0, rotY, 0]}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
          document.body.style.cursor = 'pointer';
        }}
        onPointerOut={(e) => {
          e.stopPropagation();
          setHovered(false);
          document.body.style.cursor = 'auto';
        }}
        onClick={(e) => {
          e.stopPropagation();
          onSelectCollection(collection, focusCameraPos, focusTarget);
        }}
      >
        {/* Full-Height Themed Architectural Feature Wall */}
        <mesh position={[0, 2.35, 0.04]} receiveShadow>
          <boxGeometry args={[4.75, 4.7, 0.08]} />
          <meshStandardMaterial color={theme.backdropColor} roughness={0.82} />
        </mesh>

        {/* Brushed-Brass Portal Framing Columns & Top Architrave */}
        <mesh position={[-2.35, 2.35, 0.1]}>
          <boxGeometry args={[0.09, 4.7, 0.14]} />
          <meshStandardMaterial
            color={hovered || isActive ? '#E8CA93' : theme.frameColor}
            roughness={0.22}
            metalness={0.92}
          />
        </mesh>
        <mesh position={[2.35, 2.35, 0.1]}>
          <boxGeometry args={[0.09, 4.7, 0.14]} />
          <meshStandardMaterial
            color={hovered || isActive ? '#E8CA93' : theme.frameColor}
            roughness={0.22}
            metalness={0.92}
          />
        </mesh>
        <mesh position={[0, 4.68, 0.12]}>
          <boxGeometry args={[4.82, 0.12, 0.18]} />
          <meshStandardMaterial color={theme.frameColor} roughness={0.22} metalness={0.92} />
        </mesh>

        {/* Concealed Architectural Cove Glow Strip */}
        <mesh position={[0, 4.58, 0.11]}>
          <boxGeometry args={[4.5, 0.04, 0.06]} />
          <meshStandardMaterial
            color="#FFFBF0"
            emissive={theme.accentColor}
            emissiveIntensity={isActive || hovered ? 1.5 : 0.95}
          />
        </mesh>

        {/* Sculpted 3D Architectural Typography for the Real DB Collection Name */}
        <Text
          position={[0, 4.18, 0.12]}
          fontSize={0.24}
          letterSpacing={0.18}
          color={theme.titleColor}
          anchorX="center"
          anchorY="middle"
          maxWidth={4.1}
        >
          {collection.name.toUpperCase()}
        </Text>

        {/* Large-Format Backlit Collection Campaign Lightbox */}
        <group position={[0, 2.25, 0.11]}>
          <mesh castShadow>
            <boxGeometry args={[2.54, 2.52, 0.08]} />
            <meshStandardMaterial
              color={hovered || isActive ? '#E8CA93' : theme.frameColor}
              roughness={0.24}
              metalness={0.92}
            />
          </mesh>
          <mesh position={[0, 0, 0.048]}>
            <planeGeometry args={[2.38, 2.36]} />
            {campaignTex ? (
              <meshStandardMaterial map={campaignTex} roughness={0.42} metalness={0.0} />
            ) : (
              <meshStandardMaterial color="#D9D0C2" roughness={0.86} />
            )}
          </mesh>
        </group>

        {/* Interactive Gallery Plaque */}
        <Html position={[0, 0.62, 0.16]} center distanceFactor={10} style={{ pointerEvents: 'auto' }}>
          <button
            type="button"
            onClick={() => onSelectCollection(collection, focusCameraPos, focusTarget)}
            className={`px-4 py-1.5 border text-center transition-colors whitespace-nowrap shadow-md ${
              isActive
                ? 'bg-ink text-canvas border-canvas/40'
                : 'bg-canvas/94 text-ink border-hairline hover:border-ink'
            }`}
          >
            <span className="block font-display text-sm leading-tight">{collection.name}</span>
            <span className="block text-[9px] uppercase tracking-editorial opacity-75">
              {products.length} {products.length === 1 ? 'Garment' : 'Garments'} · Enter Pavilion
            </span>
          </button>
        </Html>
      </group>

      {/* Themed Couture Mannequin Framing the Pavilion Entrance */}
      <Suspense fallback={null}>
        <NormalizedGLTFModel
          url={theme.mannequinUrl}
          targetHeight={1.74}
          position={[wallX + dir * 1.45, 0, z - 1.65]}
          rotation={[0, isLeft ? Math.PI * 0.4 : -Math.PI * 0.4, 0]}
        />
      </Suspense>

      {/* Up to 2 Real Database Products belonging to this Collection inside the Pavilion */}
      {products.slice(0, 2).map((prod, idx) => {
        const px = wallX + dir * 2.55;
        const pz = z + (idx === 0 ? -0.75 : 0.88);
        return (
          <ProductDisplayPlinth
            key={prod.id}
            product={prod}
            position={[px, 0, pz]}
            rotationY={isLeft ? Math.PI * 0.36 : -Math.PI * 0.36}
            currencySymbol={currencySymbol}
            isSelected={selectedProductId === prod.id}
            darkPedestal={theme.darkPedestal}
            onSelect={onSelectProduct}
          />
        );
      })}
    </group>
  );
}

interface CollectionWingsProps {
  collections: Collection[];
  allProducts: Product[];
  currencySymbol: string;
  activeCollectionId: string | null;
  selectedProductId: string | null;
  onSelectCollection: (
    collection: Collection,
    cameraPos: [number, number, number],
    target: [number, number, number]
  ) => void;
  onSelectProduct: (product: Product, worldPos: [number, number, number]) => void;
}

/**
 * Space 04 (z = -37 to -52.5): Dynamically generates distinct architectural Collection
 * Pavilions strictly from the live Collections configured in Supabase (zero hardcoding).
 */
export function CollectionWings({
  collections,
  allProducts,
  currencySymbol,
  activeCollectionId,
  selectedProductId,
  onSelectCollection,
  onSelectProduct,
}: CollectionWingsProps) {
  const slots: Array<{ side: 'left' | 'right'; z: number }> = [
    { side: 'left', z: -39.6 },
    { side: 'right', z: -39.6 },
    { side: 'left', z: -45.2 },
    { side: 'right', z: -45.2 },
    { side: 'left', z: -50.6 },
    { side: 'right', z: -50.6 },
  ];

  // When no collections exist yet in DB, still display refined empty gallery styling
  // (racks + mannequins, zero fake collection names!) so the architecture feels genuinely furnished.
  if (collections.length === 0) {
    return (
      <group>
        <Suspense fallback={null}>
          <NormalizedGLTFModel
            url="/models/boutique/boutique_garment_rack.glb"
            targetHeight={1.74}
            position={[-5.9, 0, -42.5]}
            rotation={[0, Math.PI / 2, 0]}
          />
          <NormalizedGLTFModel
            url="/models/boutique/boutique_garment_rack.glb"
            targetHeight={1.74}
            position={[5.9, 0, -42.5]}
            rotation={[0, -Math.PI / 2, 0]}
          />
          <NormalizedGLTFModel
            url="/models/boutique/couture_mannequin_street.glb"
            targetHeight={1.76}
            position={[-4.4, 0, -47.8]}
            rotation={[0, 0.52, 0]}
          />
          <NormalizedGLTFModel
            url="/models/boutique/couture_mannequin_dress.glb"
            targetHeight={1.76}
            position={[4.4, 0, -47.8]}
            rotation={[0, -0.52, 0]}
          />
        </Suspense>
      </group>
    );
  }

  return (
    <group>
      {collections.slice(0, slots.length).map((col, idx) => {
        const slot = slots[idx];
        const colProducts = allProducts.filter((p) => p.collection_id === col.id);
        return (
          <CollectionPavilion
            key={col.id}
            collection={col}
            themeIndex={idx}
            products={colProducts}
            side={slot.side}
            z={slot.z}
            currencySymbol={currencySymbol}
            activeCollectionId={activeCollectionId}
            selectedProductId={selectedProductId}
            onSelectCollection={onSelectCollection}
            onSelectProduct={onSelectProduct}
          />
        );
      })}
    </group>
  );
}
