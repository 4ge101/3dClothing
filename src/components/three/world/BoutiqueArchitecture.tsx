import { useEffect, useMemo } from 'react';
import { Text, useTexture } from '@react-three/drei';
import * as THREE from 'three';

function configureRepeat(tex: THREE.Texture, rx: number, ry: number, isColor = false) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = 8;
  tex.needsUpdate = true;
}

/**
 * Rescales ExtrudeGeometry world-space UVs so tileable PBR plaster/stone textures
 * render at true architectural scale without muddy stretching.
 */
function normalizeWorldUVs(geo: THREE.BufferGeometry, tileMeters = 3.2) {
  const uv = geo.attributes.uv;
  if (!uv) return;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) / tileMeters, uv.getY(i) / tileMeters);
  }
  uv.needsUpdate = true;
}

export interface MarblePlinthProps {
  position: [number, number, number];
  radius?: number;
  height?: number;
  marbleMaterial: THREE.Material;
  brassMaterial: THREE.Material;
}

/**
 * Lathe-turned honed marble exhibition plinth with beveled crown & recessed brass reveal rings.
 */
export function MarblePlinth({
  position,
  radius = 0.42,
  height = 0.72,
  marbleMaterial,
  brassMaterial,
}: MarblePlinthProps) {
  const { bodyGeo, baseBrassGeo, topBrassGeo } = useMemo(() => {
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(radius * 1.07, 0),
      new THREE.Vector2(radius * 1.07, 0.045),
      new THREE.Vector2(radius * 1.015, 0.068),
      new THREE.Vector2(radius * 0.99, 0.088),
      new THREE.Vector2(radius * 0.99, height - 0.045),
      new THREE.Vector2(radius * 1.035, height - 0.024),
      new THREE.Vector2(radius * 1.035, height - 0.005),
      new THREE.Vector2(radius * 1.005, height),
      new THREE.Vector2(0.001, height),
    ];
    const body = new THREE.LatheGeometry(pts, 64);
    body.computeVertexNormals();
    const baseBrass = new THREE.CylinderGeometry(radius * 1.035, radius * 1.045, 0.022, 64);
    const topBrass = new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, 0.014, 64);
    return { bodyGeo: body, baseBrassGeo: baseBrass, topBrassGeo: topBrass };
  }, [radius, height]);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      baseBrassGeo.dispose();
      topBrassGeo.dispose();
    };
  }, [bodyGeo, baseBrassGeo, topBrassGeo]);

  return (
    <group position={position}>
      <mesh geometry={bodyGeo} material={marbleMaterial} castShadow receiveShadow />
      <mesh geometry={baseBrassGeo} material={brassMaterial} position={[0, 0.056, 0]} receiveShadow />
      <mesh
        geometry={topBrassGeo}
        material={brassMaterial}
        position={[0, height - 0.048, 0]}
        receiveShadow
      />
    </group>
  );
}

/**
 * Monumental Architectural Portal Archway connecting visually distinct flagship wings.
 * Features normalized plaster UVs (never stretched/muddy), sculpted fluted marble jamb piers,
 * recessed brushed-brass archivolt molding, and integrated 3D architectural frieze typography.
 */
function MonumentalPortalArch({
  z,
  wallWidth = 15.2,
  wallHeight = 5.6,
  archRadius = 2.85,
  springHeight = 1.68,
  wallMat,
  brassMat,
  marbleMat,
  darkMarbleMat,
  friezeTitle,
  friezeSubtitle,
  isDarkTheme,
}: {
  z: number;
  wallWidth?: number;
  wallHeight?: number;
  archRadius?: number;
  springHeight?: number;
  wallMat: THREE.Material;
  brassMat: THREE.Material;
  marbleMat: THREE.Material;
  darkMarbleMat: THREE.Material;
  friezeTitle?: string;
  friezeSubtitle?: string;
  isDarkTheme: boolean;
}) {
  const { spandrelGeo, archRingGeo, outerRingGeo } = useMemo(() => {
    const hw = wallWidth * 0.5;
    const shape = new THREE.Shape();
    shape.moveTo(-hw, 0);
    shape.lineTo(hw, 0);
    shape.lineTo(hw, wallHeight);
    shape.lineTo(-hw, wallHeight);
    shape.closePath();

    const hole = new THREE.Path();
    hole.moveTo(-archRadius, 0);
    hole.lineTo(-archRadius, springHeight);
    hole.absarc(0, springHeight, archRadius, Math.PI, 0, true);
    hole.lineTo(archRadius, 0);
    hole.closePath();
    shape.holes.push(hole);

    const extrude = new THREE.ExtrudeGeometry(shape, {
      depth: 0.56,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 3,
      curveSegments: 48,
    });
    extrude.translate(0, 0, -0.28);
    normalizeWorldUVs(extrude, 3.4);
    extrude.computeVertexNormals();

    const innerRing = new THREE.TorusGeometry(archRadius, 0.052, 20, 72, Math.PI);
    const outerRing = new THREE.TorusGeometry(archRadius + 0.14, 0.02, 16, 72, Math.PI);

    return { spandrelGeo: extrude, archRingGeo: innerRing, outerRingGeo: outerRing };
  }, [wallWidth, wallHeight, archRadius, springHeight]);

  useEffect(() => {
    return () => {
      spandrelGeo.dispose();
      archRingGeo.dispose();
      outerRingGeo.dispose();
    };
  }, [spandrelGeo, archRingGeo, outerRingGeo]);

  const titleColor = isDarkTheme ? '#F2EAE0' : '#231F1B';
  const subtitleColor = isDarkTheme ? '#C9AD7E' : '#7A5C43';

  return (
    <group position={[0, 0, z]}>
      {/* Honed Limestone Partition with Monumental Semicircular Portal */}
      <mesh geometry={spandrelGeo} material={wallMat} receiveShadow castShadow />

      {/* Double Brushed-Brass Archivolt Halos (Front & Rear) */}
      <mesh geometry={archRingGeo} material={brassMat} position={[0, springHeight, 0.305]} />
      <mesh geometry={outerRingGeo} material={brassMat} position={[0, springHeight, 0.312]} />
      <mesh geometry={archRingGeo} material={brassMat} position={[0, springHeight, -0.305]} />

      {/* Architectural Horizontal Brass Cornice Molding across Entablature */}
      <mesh position={[0, wallHeight - 0.18, 0.31]} material={brassMat}>
        <boxGeometry args={[wallWidth - 0.2, 0.045, 0.05]} />
      </mesh>

      {/* Sculpted Door Jamb Piers with Nero Marquina Base & Brass Collar */}
      {[-archRadius, archRadius].map((x) => (
        <group key={x} position={[x, 0, 0]}>
          <mesh position={[0, springHeight * 0.5, 0]} material={marbleMat} castShadow receiveShadow>
            <cylinderGeometry args={[0.17, 0.19, springHeight, 32]} />
          </mesh>
          <mesh position={[0, 0.08, 0]} material={darkMarbleMat}>
            <cylinderGeometry args={[0.23, 0.24, 0.16, 32]} />
          </mesh>
          <mesh position={[0, springHeight - 0.03, 0]} material={brassMat}>
            <cylinderGeometry args={[0.21, 0.18, 0.08, 32]} />
          </mesh>
        </group>
      ))}

      {/* Integrated Architectural Brand / Wing Typography Sculpted on Entablature Frieze */}
      {friezeTitle && (
        <group position={[0, springHeight + archRadius + 0.44, 0.32]}>
          <Text
            fontSize={0.34}
            letterSpacing={0.22}
            color={titleColor}
            anchorX="center"
            anchorY="middle"
            maxWidth={9.5}
          >
            {friezeTitle.toUpperCase()}
          </Text>
          {friezeSubtitle && (
            <Text
              position={[0, -0.28, 0]}
              fontSize={0.11}
              letterSpacing={0.26}
              color={subtitleColor}
              anchorX="center"
              anchorY="middle"
              maxWidth={8.5}
            >
              {friezeSubtitle.toUpperCase()}
            </Text>
          )}
        </group>
      )}
    </group>
  );
}

/**
 * Illuminated Architectural Wall Bay with Recessed Cove Glow & Brass Trim.
 */
function RecessedWallAlcove({
  position,
  rotationY,
  width = 2.6,
  height = 3.4,
  frameMat,
  backMat,
  glowMat,
}: {
  position: [number, number, number];
  rotationY: number;
  width?: number;
  height?: number;
  frameMat: THREE.Material;
  backMat: THREE.Material;
  glowMat: THREE.Material;
}) {
  return (
    <group position={position} rotation={[0, rotationY, 0]}>
      {/* Recessed Niche Backing */}
      <mesh position={[0, height * 0.5, -0.02]} material={backMat} receiveShadow>
        <planeGeometry args={[width, height]} />
      </mesh>
      {/* Warm Concealed Architectural LED Cove Light Strip at Top */}
      <mesh position={[0, height - 0.04, 0.02]} material={glowMat}>
        <boxGeometry args={[width - 0.12, 0.045, 0.06]} />
      </mesh>
      {/* Brushed-Brass Perimeter Architrave Frame */}
      <mesh position={[-width * 0.5, height * 0.5, 0.02]} material={frameMat}>
        <boxGeometry args={[0.04, height, 0.06]} />
      </mesh>
      <mesh position={[width * 0.5, height * 0.5, 0.02]} material={frameMat}>
        <boxGeometry args={[0.04, height, 0.06]} />
      </mesh>
      <mesh position={[0, height, 0.02]} material={frameMat}>
        <boxGeometry args={[width + 0.04, 0.045, 0.06]} />
      </mesh>
    </group>
  );
}

/**
 * Circular Glowing Architectural Skylight Oculus set into the Vaulted Gallery Ceiling.
 */
function SkylightOculus({
  position,
  radius = 2.5,
  brassMat,
  glowMat,
}: {
  position: [number, number, number];
  radius?: number;
  brassMat: THREE.Material;
  glowMat: THREE.Material;
}) {
  return (
    <group position={position}>
      {/* Illuminated Diffused Daylight/Warm Skylight Disc */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.04, 0]} material={glowMat}>
        <circleGeometry args={[radius, 64]} />
      </mesh>
      {/* Stepped Brushed-Brass Coffer Ring */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0, 0]} material={brassMat}>
        <torusGeometry args={[radius, 0.06, 16, 64]} />
      </mesh>
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.04, 0]} material={brassMat}>
        <torusGeometry args={[radius + 0.18, 0.022, 12, 64]} />
      </mesh>
    </group>
  );
}

interface BoutiqueArchitectureProps {
  isDarkTheme?: boolean;
  brandName?: string;
  entranceSubtitle?: string;
}

/**
 * Complete Multi-Space Luxury Flagship Fashion Destination Architecture (z: +9 to -68):
 *   Space 01: Grand Entrance Atrium (z +8.5..-6.5) — Skylight Oculus, Nero Marquina Inlay, Brand Frieze
 *   Space 02: Main Flagship Showroom (z -6.5..-23.5) — Longitudinal Skylight Gallery, Recessed Walnut Bays
 *   Space 03: Sunlit New Arrivals Rotunda (z -23.5..-35.5) — Circular Dark Marble Medallion & Oculus
 *   Space 04: Dynamic Collection Galleries (z -35.5..-53.5) — Wide Architectural Concourse for Themed Pavilions
 *   Space 05: Editorial Campaign & Maison Salon (z -53.5..-67.5) — Monumental Curved Venetian Plaster Apse
 */
export function BoutiqueArchitecture({
  isDarkTheme = false,
  brandName = 'ATELIER',
  entranceSubtitle = 'VIRTUAL FLAGSHIP',
}: BoutiqueArchitectureProps) {
  const [
    marbleDiffuse,
    marbleNormal,
    marbleRough,
    plasterDiffuse,
    plasterNormal,
    plasterRough,
  ] = useTexture([
    '/textures/pbr/marble_01_diffuse.jpg',
    '/textures/pbr/marble_01_nor_gl.jpg',
    '/textures/pbr/marble_01_rough.jpg',
    '/textures/pbr/clay_plaster_diffuse.jpg',
    '/textures/pbr/clay_plaster_nor_gl.jpg',
    '/textures/pbr/clay_plaster_rough.jpg',
  ]);

  const {
    floorMat,
    darkMarbleMat,
    plinthMat,
    wallMat,
    archWallMat,
    walnutPanelMat,
    ceilingMat,
    brassMat,
    skylightGlowMat,
    coveGlowMat,
    apseGeo,
    apseSkirtGeo,
    entranceHaloGeo,
    rotundaFloorRingGeo,
  } = useMemo(() => {
    const fDiff = marbleDiffuse.clone();
    const fNorm = marbleNormal.clone();
    const fRough = marbleRough.clone();
    configureRepeat(fDiff, 7.5, 36.0, true);
    configureRepeat(fNorm, 7.5, 36.0, false);
    configureRepeat(fRough, 7.5, 36.0, false);

    const pDiff = marbleDiffuse.clone();
    const pNorm = marbleNormal.clone();
    const pRough = marbleRough.clone();
    configureRepeat(pDiff, 2.2, 1.6, true);
    configureRepeat(pNorm, 2.2, 1.6, false);
    configureRepeat(pRough, 2.2, 1.6, false);

    const wDiff = plasterDiffuse.clone();
    const wNorm = plasterNormal.clone();
    const wRough = plasterRough.clone();
    configureRepeat(wDiff, 22.0, 2.4, true);
    configureRepeat(wNorm, 22.0, 2.4, false);
    configureRepeat(wRough, 22.0, 2.4, false);

    // 1x1 world-unit plaster texture specifically for normalized ExtrudeGeometry portal arches!
    const aDiff = plasterDiffuse.clone();
    const aNorm = plasterNormal.clone();
    const aRough = plasterRough.clone();
    configureRepeat(aDiff, 1.0, 1.0, true);
    configureRepeat(aNorm, 1.0, 1.0, false);
    configureRepeat(aRough, 1.0, 1.0, false);

    const floorMaterial = new THREE.MeshPhysicalMaterial({
      map: fDiff,
      normalMap: fNorm,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: fRough,
      color: new THREE.Color(isDarkTheme ? '#2C2824' : '#F4EFE7'),
      roughness: isDarkTheme ? 0.22 : 0.28,
      metalness: 0.0,
      clearcoat: isDarkTheme ? 0.45 : 0.28,
      clearcoatRoughness: 0.22,
      envMapIntensity: 1.05,
    });

    const darkMarbleMaterial = new THREE.MeshPhysicalMaterial({
      map: pDiff,
      normalMap: pNorm,
      normalScale: new THREE.Vector2(0.18, 0.18),
      roughnessMap: pRough,
      color: new THREE.Color(isDarkTheme ? '#181614' : '#262320'),
      roughness: 0.20,
      metalness: 0.02,
      clearcoat: 0.45,
      clearcoatRoughness: 0.18,
      envMapIntensity: 1.15,
    });

    const plinthMaterial = new THREE.MeshPhysicalMaterial({
      map: pDiff,
      normalMap: pNorm,
      normalScale: new THREE.Vector2(0.24, 0.24),
      roughnessMap: pRough,
      color: new THREE.Color(isDarkTheme ? '#423C36' : '#FAF7F2'),
      roughness: 0.34,
      metalness: 0.0,
      clearcoat: 0.2,
      clearcoatRoughness: 0.28,
      envMapIntensity: 0.98,
    });

    const wallColor = isDarkTheme ? '#272320' : '#EFEAE1';
    const wallMaterial = new THREE.MeshStandardMaterial({
      map: wDiff,
      normalMap: wNorm,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: wRough,
      color: new THREE.Color(wallColor),
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.6,
    });

    const archWallMaterial = new THREE.MeshStandardMaterial({
      map: aDiff,
      normalMap: aNorm,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: aRough,
      color: new THREE.Color(isDarkTheme ? '#2E2A26' : '#ECE6DC'),
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.65,
    });

    const walnutPanelMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(isDarkTheme ? '#2B201A' : '#4E3B2E'),
      roughness: 0.46,
      metalness: 0.02,
      envMapIntensity: 0.75,
    });

    const ceilingMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color(isDarkTheme ? '#1D1A18' : '#F6F2EB'),
      roughness: 0.90,
      metalness: 0.0,
      envMapIntensity: 0.45,
    });

    const brassMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#CBAE7C'),
      roughness: 0.22,
      metalness: 0.93,
      envMapIntensity: 1.35,
    });

    const skylightGlowMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFFBF2'),
      emissive: new THREE.Color(isDarkTheme ? '#FFE3B5' : '#FFF6E8'),
      emissiveIntensity: isDarkTheme ? 0.55 : 0.95,
      roughness: 0.4,
    });

    const coveGlowMaterial = new THREE.MeshStandardMaterial({
      color: new THREE.Color('#FFF6E3'),
      emissive: new THREE.Color('#FFE2B3'),
      emissiveIntensity: isDarkTheme ? 1.45 : 0.85,
      roughness: 0.3,
    });

    // Monumental curved Venetian plaster apse enclosing Space 05 Editorial Salon (cleanly behind Arch IV at z=-53.6)
    const apse = new THREE.CylinderGeometry(6.45, 6.45, 5.6, 72, 1, true, Math.PI * 0.5, Math.PI);
    const apseSkirt = new THREE.CylinderGeometry(6.38, 6.38, 0.14, 72, 1, true, Math.PI * 0.5, Math.PI);
    const halo = new THREE.TorusGeometry(2.05, 0.028, 20, 72, Math.PI);
    const rotundaRing = new THREE.RingGeometry(4.35, 4.44, 72);

    return {
      floorMat: floorMaterial,
      darkMarbleMat: darkMarbleMaterial,
      plinthMat: plinthMaterial,
      wallMat: wallMaterial,
      archWallMat: archWallMaterial,
      walnutPanelMat: walnutPanelMaterial,
      ceilingMat: ceilingMaterial,
      brassMat: brassMaterial,
      skylightGlowMat: skylightGlowMaterial,
      coveGlowMat: coveGlowMaterial,
      apseGeo: apse,
      apseSkirtGeo: apseSkirt,
      entranceHaloGeo: halo,
      rotundaFloorRingGeo: rotundaRing,
    };
  }, [marbleDiffuse, marbleNormal, marbleRough, plasterDiffuse, plasterNormal, plasterRough, isDarkTheme]);

  useEffect(() => {
    return () => {
      floorMat.dispose();
      darkMarbleMat.dispose();
      plinthMat.dispose();
      wallMat.dispose();
      archWallMat.dispose();
      walnutPanelMat.dispose();
      ceilingMat.dispose();
      brassMat.dispose();
      skylightGlowMat.dispose();
      coveGlowMat.dispose();
      apseGeo.dispose();
      apseSkirtGeo.dispose();
      entranceHaloGeo.dispose();
      rotundaFloorRingGeo.dispose();
    };
  }, [
    floorMat,
    darkMarbleMat,
    plinthMat,
    wallMat,
    archWallMat,
    walnutPanelMat,
    ceilingMat,
    brassMat,
    skylightGlowMat,
    coveGlowMat,
    apseGeo,
    apseSkirtGeo,
    entranceHaloGeo,
    rotundaFloorRingGeo,
  ]);

  // Architectural colonnade pilasters spanning the full flagship depth
  const pilasterZs = useMemo(() => {
    const zs: number[] = [];
    for (let z = 6; z >= -58; z -= 4.5) {
      zs.push(z);
    }
    return zs;
  }, []);

  return (
    <group>
      {/* ================================================================= */}
      {/* CONTINUOUS HONED MARBLE FLOOR & ARCHITECTURAL BRASS INLAYS        */}
      {/* ================================================================= */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, -29]} receiveShadow material={floorMat}>
        <planeGeometry args={[16.8, 82.0]} />
      </mesh>

      {/* Recessed Brushed-Brass Architectural Runway Sightlines */}
      {[-1.95, 1.95].map((x) => (
        <mesh key={x} rotation={[-Math.PI / 2, 0, 0]} position={[x, 0.004, -29]} material={brassMat}>
          <planeGeometry args={[0.032, 66.0]} />
        </mesh>
      ))}

      {/* Space 01 Entrance Nero Marquina Carpet Medallion & Brass Ring */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, -0.4]} receiveShadow material={darkMarbleMat}>
        <circleGeometry args={[3.45, 72]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -0.4]} material={brassMat}>
        <ringGeometry args={[3.42, 3.50, 72]} />
      </mesh>

      {/* Space 03 New Arrivals Rotunda Circular Dark-Marble Medallion */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, -29.5]} receiveShadow material={darkMarbleMat}>
        <circleGeometry args={[4.4, 72]} />
      </mesh>
      <mesh
        geometry={rotundaFloorRingGeo}
        rotation={[-Math.PI / 2, 0, 0]}
        position={[0, 0.005, -29.5]}
        material={brassMat}
      />

      {/* Space 05 Editorial Apse Salon Dark Marble Medallion */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.003, -60.2]} receiveShadow material={darkMarbleMat}>
        <circleGeometry args={[4.8, 72]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.005, -60.2]} material={brassMat}>
        <ringGeometry args={[4.76, 4.86, 72]} />
      </mesh>

      {/* ================================================================= */}
      {/* CONTINUOUS OUTER LIMESTONE GALLERY WALLS & CROWN MOLDINGS         */}
      {/* ================================================================= */}
      <mesh position={[-7.45, 2.8, -26.5]} rotation={[0, Math.PI / 2, 0]} material={wallMat} receiveShadow>
        <planeGeometry args={[76.0, 5.6]} />
      </mesh>
      <mesh position={[7.45, 2.8, -26.5]} rotation={[0, -Math.PI / 2, 0]} material={wallMat} receiveShadow>
        <planeGeometry args={[76.0, 5.6]} />
      </mesh>

      {/* Rear Entrance Wall behind camera */}
      <mesh position={[0, 2.8, 10.5]} rotation={[0, Math.PI, 0]} material={wallMat}>
        <planeGeometry args={[15.4, 5.6]} />
      </mesh>

      {/* Skirting Baseboards & Crown Brass Cornices */}
      {[-7.39, 7.39].map((x) => (
        <group key={x}>
          <mesh position={[x, 0.075, -26.5]} material={darkMarbleMat}>
            <boxGeometry args={[0.05, 0.15, 76.0]} />
          </mesh>
          <mesh position={[x, 0.16, -26.5]} material={brassMat}>
            <boxGeometry args={[0.06, 0.025, 76.0]} />
          </mesh>
          <mesh position={[x, 5.44, -26.5]} material={brassMat}>
            <boxGeometry args={[0.08, 0.065, 76.0]} />
          </mesh>
        </group>
      ))}

      {/* Sculpted Classical Pilasters & Coffered Overhead Ceiling Ribs */}
      {pilasterZs.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {[-7.18, 7.18].map((x) => (
            <group key={x} position={[x, 0, 0]}>
              <mesh position={[0, 2.75, 0]} material={plinthMat} castShadow receiveShadow>
                <cylinderGeometry args={[0.19, 0.21, 5.5, 28]} />
              </mesh>
              <mesh position={[0, 0.11, 0]} material={darkMarbleMat}>
                <cylinderGeometry args={[0.25, 0.27, 0.22, 28]} />
              </mesh>
              <mesh position={[0, 5.38, 0]} material={brassMat}>
                <cylinderGeometry args={[0.25, 0.20, 0.14, 28]} />
              </mesh>
            </group>
          ))}
          {/* Coffered overhead structural ceiling beam */}
          <mesh position={[0, 5.46, 0]} material={ceilingMat}>
            <boxGeometry args={[15.0, 0.26, 0.32]} />
          </mesh>
        </group>
      ))}

      {/* Continuous Vaulted Ceiling Slab */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 5.58, -28.0]} material={ceilingMat}>
        <planeGeometry args={[15.6, 80.0]} />
      </mesh>

      {/* Architectural Skylights across Spaces 01, 02, 03 & 05 */}
      <SkylightOculus position={[0, 5.52, -0.4]} radius={2.5} brassMat={brassMat} glowMat={skylightGlowMat} />
      {/* Longitudinal Showroom Skylight Strip */}
      <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 5.53, -15.0]} material={skylightGlowMat}>
        <planeGeometry args={[3.2, 12.6]} />
      </mesh>
      <SkylightOculus position={[0, 5.52, -29.5]} radius={2.8} brassMat={brassMat} glowMat={skylightGlowMat} />
      <SkylightOculus position={[0, 5.52, -45.2]} radius={2.3} brassMat={brassMat} glowMat={skylightGlowMat} />
      <SkylightOculus position={[0, 5.52, -60.2]} radius={2.7} brassMat={brassMat} glowMat={skylightGlowMat} />

      {/* ================================================================= */}
      {/* RECESSED ILLUMINATED WALL BAYS (Entrance & Showroom Styling)      */}
      {/* ================================================================= */}
      {/* Entrance Flanking Illuminated Alcoves */}
      <RecessedWallAlcove
        position={[-7.36, 0.18, -1.6]}
        rotationY={Math.PI / 2}
        width={3.6}
        height={3.9}
        frameMat={brassMat}
        backMat={walnutPanelMat}
        glowMat={coveGlowMat}
      />
      <RecessedWallAlcove
        position={[7.36, 0.18, -1.6]}
        rotationY={-Math.PI / 2}
        width={3.6}
        height={3.9}
        frameMat={brassMat}
        backMat={walnutPanelMat}
        glowMat={coveGlowMat}
      />

      {/* Showroom Flanking Illuminated Display Bays */}
      {[-10.5, -14.8, -19.2].map((bz) => (
        <group key={bz}>
          <RecessedWallAlcove
            position={[-7.36, 0.18, bz]}
            rotationY={Math.PI / 2}
            width={3.2}
            height={3.6}
            frameMat={brassMat}
            backMat={bz === -14.8 ? walnutPanelMat : archWallMat}
            glowMat={coveGlowMat}
          />
          <RecessedWallAlcove
            position={[7.36, 0.18, bz]}
            rotationY={-Math.PI / 2}
            width={3.2}
            height={3.6}
            frameMat={brassMat}
            backMat={bz === -14.8 ? walnutPanelMat : archWallMat}
            glowMat={coveGlowMat}
          />
        </group>
      ))}

      {/* ================================================================= */}
      {/* CURVED VENETIAN PLASTER APSE ENCLOSING SPACE 05 EDITORIAL SALON   */}
      {/* ================================================================= */}
      <mesh
        geometry={apseGeo}
        material={wallMat}
        position={[0, 2.8, -60.2]}
        rotation={[0, Math.PI, 0]}
        receiveShadow
      />
      <mesh
        geometry={apseSkirtGeo}
        material={brassMat}
        position={[0, 0.08, -60.2]}
        rotation={[0, Math.PI, 0]}
      />

      {/* ================================================================= */}
      {/* FOUR MONUMENTAL PORTAL ARCHWAYS LINKING ALL 5 SPINE SPACES        */}
      {/* ================================================================= */}
      <MonumentalPortalArch
        z={-6.5}
        wallMat={archWallMat}
        brassMat={brassMat}
        marbleMat={plinthMat}
        darkMarbleMat={darkMarbleMat}
        friezeTitle={brandName}
        friezeSubtitle={entranceSubtitle}
        isDarkTheme={isDarkTheme}
      />
      <MonumentalPortalArch
        z={-23.5}
        wallMat={archWallMat}
        brassMat={brassMat}
        marbleMat={plinthMat}
        darkMarbleMat={darkMarbleMat}
        friezeTitle="NEW ARRIVALS"
        friezeSubtitle="SEASONAL ROTUNDA"
        isDarkTheme={isDarkTheme}
      />
      <MonumentalPortalArch
        z={-35.8}
        wallMat={archWallMat}
        brassMat={brassMat}
        marbleMat={plinthMat}
        darkMarbleMat={darkMarbleMat}
        friezeTitle="COLLECTIONS"
        friezeSubtitle="CURATED GALLERIES"
        isDarkTheme={isDarkTheme}
      />
      <MonumentalPortalArch
        z={-53.6}
        wallMat={archWallMat}
        brassMat={brassMat}
        marbleMat={plinthMat}
        darkMarbleMat={darkMarbleMat}
        friezeTitle="MAISON CAMPAIGNS"
        friezeSubtitle="LOOKBOOK & EDITORIAL SALON"
        isDarkTheme={isDarkTheme}
      />

      {/* ================================================================= */}
      {/* SPACE 01 GRAND ENTRANCE HERO STAGE & SCULPTED PODIUMS             */}
      {/* ================================================================= */}
      {/* Architectural Brushed-Brass Halo Portal framing the Hero Centerpiece */}
      <mesh geometry={entranceHaloGeo} material={brassMat} position={[0, 1.56, -2.35]} />
      <mesh position={[-2.05, 0.78, -2.35]} material={brassMat}>
        <cylinderGeometry args={[0.026, 0.026, 1.56, 16]} />
      </mesh>
      <mesh position={[2.05, 0.78, -2.35]} material={brassMat}>
        <cylinderGeometry args={[0.026, 0.026, 1.56, 16]} />
      </mesh>

      {/* Two-Tier Honed Marble & Brass Hero Rotunda Stage (top y = 0.62m) */}
      <MarblePlinth
        position={[0, 0, -0.4]}
        radius={1.48}
        height={0.14}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />
      <MarblePlinth
        position={[0, 0.14, -0.4]}
        radius={0.68}
        height={0.48}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />

      {/* Entrance Flanking Mannequin Podiums & Classical Bust Pedestal */}
      <MarblePlinth
        position={[-3.75, 0, -1.9]}
        radius={0.54}
        height={0.24}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />
      <MarblePlinth
        position={[3.75, 0, -1.9]}
        radius={0.54}
        height={0.24}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />
      <MarblePlinth
        position={[-5.65, 0, -4.25]}
        radius={0.34}
        height={0.94}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />

      {/* Space 02 Main Showroom Overhead Architectural Walnut & Brass Skylight Louvers */}
      {[-9.8, -11.4, -13.0, -14.6, -16.2, -17.8, -19.4, -21.0].map((lz) => (
        <group key={`louver-${lz}`} position={[0, 5.42, lz]}>
          <mesh material={walnutPanelMat} castShadow>
            <boxGeometry args={[3.45, 0.14, 0.08]} />
          </mesh>
          <mesh position={[0, -0.075, 0]} material={brassMat}>
            <boxGeometry args={[3.48, 0.018, 0.09]} />
          </mesh>
        </group>
      ))}

      {/* Space 02 Showroom Honed Travertine Central Runway Carpet Inlay */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0025, -14.8]} receiveShadow material={plinthMat}>
        <planeGeometry args={[3.8, 13.8]} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.0045, -14.8]} material={brassMat}>
        <ringGeometry args={[1.65, 1.71, 64]} />
      </mesh>

      {/* Space 02 Main Showroom Sculptural Couture Podiums */}
      <MarblePlinth
        position={[-3.85, 0, -14.8]}
        radius={0.50}
        height={0.22}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />
      <MarblePlinth
        position={[3.85, 0, -14.8]}
        radius={0.50}
        height={0.22}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />
      <MarblePlinth
        position={[0, 0, -20.4]}
        radius={0.56}
        height={0.24}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />

      {/* ================================================================= */}
      {/* SPACE 03: VIRTUAL FASHION SHOW & NEW ARRIVALS ROTUNDA AMPHITHEATER */}
      {/* Curved colonnade screen + stepped marble exhibition dais + halo    */}
      {/* ================================================================= */}
      <group position={[0, 0, -29.5]}>
        {/* Curved Semicircular Fluted Colonnade Defining a True Rotunda Chamber */}
        {[-1.18, -0.82, -0.46, 0.46, 0.82, 1.18].map((ang) => {
          const r = 5.85;
          const cxL = -Math.cos(ang) * r;
          const czL = Math.sin(ang) * r * 0.82;
          const cxR = Math.cos(ang) * r;
          const czR = Math.sin(ang) * r * 0.82;
          return (
            <group key={`rotunda-col-${ang}`}>
              {[
                [cxL, czL],
                [cxR, czR],
              ].map(([cx, cz], idx) => (
                <group key={idx} position={[cx, 0, cz]}>
                  <mesh position={[0, 2.74, 0]} material={plinthMat} castShadow receiveShadow>
                    <cylinderGeometry args={[0.16, 0.19, 5.48, 28]} />
                  </mesh>
                  <mesh position={[0, 0.09, 0]} material={darkMarbleMat}>
                    <cylinderGeometry args={[0.24, 0.26, 0.18, 28]} />
                  </mesh>
                  <mesh position={[0, 5.36, 0]} material={brassMat}>
                    <cylinderGeometry args={[0.23, 0.18, 0.12, 28]} />
                  </mesh>
                </group>
              ))}
            </group>
          );
        })}

        {/* Raised Stepped Exhibition Dais for the Virtual Fashion Show Cast */}
        <MarblePlinth
          position={[0, 0, 0]}
          radius={2.35}
          height={0.14}
          marbleMaterial={darkMarbleMat}
          brassMaterial={brassMat}
        />
        <MarblePlinth
          position={[0, 0.14, 0]}
          radius={1.08}
          height={0.22}
          marbleMaterial={plinthMat}
          brassMaterial={brassMat}
        />
        {/* Flanking Elevated Campaign Model Podiums on the Rotunda Crescent */}
        <MarblePlinth
          position={[-2.55, 0, -1.15]}
          radius={0.58}
          height={0.22}
          marbleMaterial={darkMarbleMat}
          brassMaterial={brassMat}
        />
        <MarblePlinth
          position={[2.55, 0, -1.15]}
          radius={0.58}
          height={0.22}
          marbleMaterial={darkMarbleMat}
          brassMaterial={brassMat}
        />

        {/* Suspended Architectural Runway Halo Ring with Concealed Warm Glow */}
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 4.15, 0]} material={brassMat}>
          <torusGeometry args={[2.55, 0.045, 16, 72]} />
        </mesh>
        <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 4.11, 0]} material={coveGlowMat}>
          <torusGeometry args={[2.55, 0.022, 12, 72]} />
        </mesh>
      </group>

      {/* ================================================================= */}
      {/* SPACE 04: COLLECTION CONCOURSE CENTER ROTUNDA & OVERHEAD TRUSSES  */}
      {/* ================================================================= */}
      {[-39.6, -45.2, -50.6].map((cz) => (
        <mesh key={`col-truss-${cz}`} position={[0, 5.26, cz]} material={brassMat}>
          <boxGeometry args={[12.8, 0.055, 0.075]} />
        </mesh>
      ))}
      <MarblePlinth
        position={[0, 0, -45.2]}
        radius={0.82}
        height={0.36}
        marbleMaterial={plinthMat}
        brassMaterial={brassMat}
      />

      {/* ================================================================= */}
      {/* SPACE 05: EDITORIAL APSE BRASS WALL SCONCES & SALON HEARTH        */}
      {/* ================================================================= */}
      {[-6.2, 6.2].map((sx) => (
        <group key={`sconce-${sx}`} position={[sx, 2.35, -58.4]}>
          <mesh material={brassMat}>
            <cylinderGeometry args={[0.028, 0.028, 1.35, 16]} />
          </mesh>
          <mesh position={[0, 0, 0.05]} material={coveGlowMat}>
            <cylinderGeometry args={[0.042, 0.042, 0.95, 16]} />
          </mesh>
        </group>
      ))}
    </group>
  );
}
