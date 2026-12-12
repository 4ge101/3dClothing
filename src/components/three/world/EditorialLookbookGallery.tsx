import { useEffect, useState } from 'react';
import { Text } from '@react-three/drei';
import * as THREE from 'three';
import type { LookbookSlide, PromotionalBanner, WorldSceneConfig } from '@/types/database';

function useSafeImage(url: string | null | undefined) {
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

function FramedCampaignPanel({
  position,
  rotationY,
  width,
  height,
  imageUrl,
  title,
  onSelectFrame,
}: {
  position: [number, number, number];
  rotationY: number;
  width: number;
  height: number;
  imageUrl: string | null | undefined;
  title?: string;
  onSelectFrame?: (
    label: string,
    camPos: [number, number, number],
    target: [number, number, number]
  ) => void;
}) {
  const [hovered, setHovered] = useState(false);
  const tex = useSafeImage(imageUrl);

  const handleClick = () => {
    if (!onSelectFrame) return;
    const forwardX = Math.sin(rotationY);
    const forwardZ = Math.cos(rotationY);
    onSelectFrame(
      title || 'Campaign Lookbook',
      [position[0] + forwardX * 3.2, 2.05, position[2] + forwardZ * 3.2],
      [position[0], position[1], position[2]]
    );
  };

  return (
    <group
      position={position}
      rotation={[0, rotationY, 0]}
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
        handleClick();
      }}
    >
      {/* Backlit Warm Halo Behind Campaign Lightbox */}
      <mesh position={[0, 0, -0.02]}>
        <planeGeometry args={[width + 0.34, height + 0.34]} />
        <meshStandardMaterial
          color="#FFF5E2"
          emissive="#FFE1B0"
          emissiveIntensity={hovered ? 1.1 : 0.6}
        />
      </mesh>
      {/* Brushed-Brass Architectural Gallery Frame */}
      <mesh castShadow>
        <boxGeometry args={[width + 0.18, height + 0.18, 0.09]} />
        <meshStandardMaterial
          color={hovered ? '#E6C892' : '#CBAE7C'}
          roughness={0.22}
          metalness={0.93}
        />
      </mesh>
      {/* Archival Linen Passe-Partout */}
      <mesh position={[0, 0, 0.048]}>
        <planeGeometry args={[width + 0.06, height + 0.06]} />
        <meshStandardMaterial color="#F6F2EA" roughness={0.9} />
      </mesh>
      {/* Campaign Photography Surface */}
      <mesh position={[0, 0, 0.053]}>
        <planeGeometry args={[width, height]} />
        {tex ? (
          <meshStandardMaterial map={tex} roughness={0.38} metalness={0.0} />
        ) : (
          <meshStandardMaterial color="#DDD4C6" roughness={0.86} />
        )}
      </mesh>
      {/* Subtle Brass Title Plate beneath Frame */}
      {title && (
        <Text
          position={[0, -height * 0.5 - 0.24, 0.05]}
          fontSize={0.11}
          letterSpacing={0.18}
          color="#D2B686"
          anchorX="center"
          anchorY="middle"
          maxWidth={width}
        >
          {title.toUpperCase()}
        </Text>
      )}
    </group>
  );
}

interface EditorialLookbookGalleryProps {
  worldConfig: WorldSceneConfig | null;
  banners: PromotionalBanner[];
  onFocusCampaign?: (
    label: string,
    camPos: [number, number, number],
    target: [number, number, number]
  ) => void;
}

/**
 * Space 05 (z = -54 to -67.5): Monumental Curved Apse Brand Story & Fashion Campaign Cinema Salon.
 * Displays real admin-uploaded editorial campaign photography, lookbook slides, and active banners.
 */
export function EditorialLookbookGallery({
  worldConfig,
  banners,
  onFocusCampaign,
}: EditorialLookbookGalleryProps) {
  const slides: LookbookSlide[] = Array.isArray(worldConfig?.lookbook_slides)
    ? worldConfig.lookbook_slides
    : [];

  const leftImage = slides[0]?.image_url || banners[0]?.image_url || null;
  const leftTitle = slides[0]?.title || banners[0]?.title || 'LOOKBOOK I';

  const centerImage =
    worldConfig?.editorial_campaign_image_url ||
    slides[1]?.image_url ||
    banners[1]?.image_url ||
    null;
  const centerTitle =
    worldConfig?.editorial_title || slides[1]?.title || banners[1]?.title || 'SEASONAL CAMPAIGN';

  const rightImage = slides[2]?.image_url || slides[1]?.image_url || banners[2]?.image_url || null;
  const rightTitle = slides[2]?.title || banners[2]?.title || 'LOOKBOOK II';

  return (
    <group>
      {/* Center Monumental Campaign Lightbox in Curved Venetian Plaster Apse */}
      <FramedCampaignPanel
        position={[0, 2.38, -66.45]}
        rotationY={0}
        width={3.35}
        height={2.65}
        imageUrl={centerImage}
        title={centerTitle}
        onSelectFrame={onFocusCampaign}
      />

      {/* Left Curved Apse Lookbook Installation */}
      <FramedCampaignPanel
        position={[-4.55, 2.28, -64.1]}
        rotationY={0.56}
        width={2.45}
        height={2.45}
        imageUrl={leftImage}
        title={leftTitle}
        onSelectFrame={onFocusCampaign}
      />

      {/* Right Curved Apse Lookbook Installation */}
      <FramedCampaignPanel
        position={[4.55, 2.28, -64.1]}
        rotationY={-0.56}
        width={2.45}
        height={2.45}
        imageUrl={rightImage}
        title={rightTitle}
        onSelectFrame={onFocusCampaign}
      />
    </group>
  );
}
