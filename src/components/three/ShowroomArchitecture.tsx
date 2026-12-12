import { useEffect, useMemo } from 'react';
import { useTexture } from '@react-three/drei';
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

interface GalleryPlinthProps {
  position: [number, number, number];
  radius: number;
  height: number;
  marbleMaterial: THREE.MeshPhysicalMaterial;
  brassMaterial: THREE.MeshStandardMaterial;
  withMannequinCollar?: boolean;
}

/**
 * Architectural Carrara marble exhibition plinth with lathe-turned beveled cap,
 * recessed shadow reveal, and brushed-brass gallery collar inlay.
 */
function GalleryPlinth({
  position,
  radius,
  height,
  marbleMaterial,
  brassMaterial,
  withMannequinCollar = false,
}: GalleryPlinthProps) {
  const { bodyGeo, baseBrassGeo, topBrassGeo, collarGeo } = useMemo(() => {
    // Smooth architectural beveled plinth column profile
    const pts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(radius * 1.06, 0),
      new THREE.Vector2(radius * 1.06, 0.045),
      new THREE.Vector2(radius * 1.02, 0.065),
      new THREE.Vector2(radius * 0.99, 0.085),
      new THREE.Vector2(radius * 0.99, height - 0.045),
      new THREE.Vector2(radius * 1.03, height - 0.025),
      new THREE.Vector2(radius * 1.03, height - 0.005),
      new THREE.Vector2(radius * 1.01, height),
      new THREE.Vector2(0.001, height),
    ];
    const body = new THREE.LatheGeometry(pts, 72);
    body.computeVertexNormals();

    // Recessed brushed-brass floor reveal ring
    const baseBrass = new THREE.CylinderGeometry(radius * 1.035, radius * 1.045, 0.022, 72);
    // Subtle brushed-brass inlay band near plinth crown
    const topBrass = new THREE.CylinderGeometry(radius * 1.005, radius * 1.005, 0.014, 72);

    // Optional atelier bust/corset brass stand mount at top of centerpiece plinth
    const collarPts = [
      new THREE.Vector2(0.001, 0),
      new THREE.Vector2(0.115, 0),
      new THREE.Vector2(0.115, 0.014),
      new THREE.Vector2(0.065, 0.024),
      new THREE.Vector2(0.022, 0.032),
      new THREE.Vector2(0.022, 0.14),
      new THREE.Vector2(0.075, 0.155),
      new THREE.Vector2(0.001, 0.16),
    ];
    const collar = new THREE.LatheGeometry(collarPts, 48);
    collar.computeVertexNormals();

    return { bodyGeo: body, baseBrassGeo: baseBrass, topBrassGeo: topBrass, collarGeo: collar };
  }, [radius, height]);

  useEffect(() => {
    return () => {
      bodyGeo.dispose();
      baseBrassGeo.dispose();
      topBrassGeo.dispose();
      collarGeo.dispose();
    };
  }, [bodyGeo, baseBrassGeo, topBrassGeo, collarGeo]);

  return (
    <group position={position}>
      <mesh geometry={bodyGeo} material={marbleMaterial} castShadow receiveShadow />
      <mesh
        geometry={baseBrassGeo}
        material={brassMaterial}
        position={[0, 0.056, 0]}
        receiveShadow
      />
      <mesh
        geometry={topBrassGeo}
        material={brassMaterial}
        position={[0, height - 0.048, 0]}
        receiveShadow
      />
      {withMannequinCollar && (
        <mesh
          geometry={collarGeo}
          material={brassMaterial}
          position={[0, height, 0]}
          castShadow
          receiveShadow
        />
      )}
    </group>
  );
}

/**
 * Physical Parisian/Milan luxury fashion showroom environment:
 * - Real Poly Haven CC0 scanned Carrara marble gallery floor with soft specular reflection.
 * - Real Poly Haven CC0 scanned Venetian clay plaster curved architectural wall cyclorama.
 * - Sculpted marble & brushed-brass gallery pedestals with architectural moulding.
 */
export function ShowroomArchitecture() {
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

  const { floorMat, plinthMarbleMat, wallMat, brassMat, cycloramaGeo, baseboardGeo, archTrimGeo } =
    useMemo(() => {
      const fDiff = marbleDiffuse.clone();
      const fNorm = marbleNormal.clone();
      const fRough = marbleRough.clone();
      configureRepeat(fDiff, 4.5, 4.5, true);
      configureRepeat(fNorm, 4.5, 4.5, false);
      configureRepeat(fRough, 4.5, 4.5, false);

      const pDiff = marbleDiffuse.clone();
      const pNorm = marbleNormal.clone();
      const pRough = marbleRough.clone();
      configureRepeat(pDiff, 2.0, 1.4, true);
      configureRepeat(pNorm, 2.0, 1.4, false);
      configureRepeat(pRough, 2.0, 1.4, false);

      const wDiff = plasterDiffuse.clone();
      const wNorm = plasterNormal.clone();
      const wRough = plasterRough.clone();
      configureRepeat(wDiff, 5.5, 2.2, true);
      configureRepeat(wNorm, 5.5, 2.2, false);
      configureRepeat(wRough, 5.5, 2.2, false);

      const floorMaterial = new THREE.MeshPhysicalMaterial({
        map: fDiff,
        normalMap: fNorm,
        normalScale: new THREE.Vector2(0.28, 0.28),
        roughnessMap: fRough,
        color: new THREE.Color('#F3EFE8'),
        roughness: 0.34,
        metalness: 0.0,
        clearcoat: 0.22,
        clearcoatRoughness: 0.28,
        envMapIntensity: 0.9,
      });

      const plinthMaterial = new THREE.MeshPhysicalMaterial({
        map: pDiff,
        normalMap: pNorm,
        normalScale: new THREE.Vector2(0.32, 0.32),
        roughnessMap: pRough,
        color: new THREE.Color('#FAF7F2'),
        roughness: 0.38,
        metalness: 0.0,
        clearcoat: 0.14,
        clearcoatRoughness: 0.35,
        envMapIntensity: 0.95,
      });

      const wallMaterial = new THREE.MeshStandardMaterial({
        map: wDiff,
        normalMap: wNorm,
        normalScale: new THREE.Vector2(0.42, 0.42),
        roughnessMap: wRough,
        color: new THREE.Color('#EBE4D8'),
        roughness: 0.9,
        metalness: 0.0,
        side: THREE.BackSide,
        envMapIntensity: 0.55,
      });

      const brassMaterial = new THREE.MeshStandardMaterial({
        color: new THREE.Color('#C2A373'),
        roughness: 0.26,
        metalness: 0.92,
        envMapIntensity: 1.25,
      });

      // Curved architectural atelier gallery surround (smooth cylindrical alcove, never blocky)
      const cyc = new THREE.CylinderGeometry(5.6, 5.6, 4.8, 80, 1, true, Math.PI * 0.55, Math.PI * 1.9);
      // Curved brushed-brass architectural skirting baseboard along the gallery wall
      const base = new THREE.CylinderGeometry(5.54, 5.54, 0.09, 80, 1, true, Math.PI * 0.55, Math.PI * 1.9);
      // Curved brushed-brass gallery dado/picture rail at eye-level backdrop
      const archTrim = new THREE.TorusGeometry(1.55, 0.016, 20, 72, Math.PI);

      return {
        floorMat: floorMaterial,
        plinthMarbleMat: plinthMaterial,
        wallMat: wallMaterial,
        brassMat: brassMaterial,
        cycloramaGeo: cyc,
        baseboardGeo: base,
        archTrimGeo: archTrim,
      };
    }, [marbleDiffuse, marbleNormal, marbleRough, plasterDiffuse, plasterNormal, plasterRough]);

  useEffect(() => {
    return () => {
      floorMat.dispose();
      plinthMarbleMat.dispose();
      wallMat.dispose();
      brassMat.dispose();
      cycloramaGeo.dispose();
      baseboardGeo.dispose();
      archTrimGeo.dispose();
    };
  }, [floorMat, plinthMarbleMat, wallMat, brassMat, cycloramaGeo, baseboardGeo, archTrimGeo]);

  return (
    <group>
      {/* Veined Carrara Marble Showroom Floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow material={floorMat}>
        <circleGeometry args={[6.2, 80]} />
      </mesh>

      {/* Curved Venetian Clay Plaster Gallery Surround */}
      <mesh geometry={cycloramaGeo} material={wallMat} position={[0, 2.38, -0.4]} receiveShadow />

      {/* Architectural Brushed-Brass Wall Skirting */}
      <mesh geometry={baseboardGeo} position={[0, 0.045, -0.4]}>
        <meshStandardMaterial
          color="#BCA073"
          roughness={0.3}
          metalness={0.88}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* Subtle Brushed-Brass Gallery Arch Halo Framing the Centerpiece */}
      <mesh
        geometry={archTrimGeo}
        material={brassMat}
        position={[0, 1.25, -2.55]}
        rotation={[0, 0, 0]}
      />
      <mesh position={[-1.55, 0.625, -2.55]} material={brassMat}>
        <cylinderGeometry args={[0.016, 0.016, 1.25, 16]} />
      </mesh>
      <mesh position={[1.55, 0.625, -2.55]} material={brassMat}>
        <cylinderGeometry args={[0.016, 0.016, 1.25, 16]} />
      </mesh>

      {/* Centerpiece Couture Marble Plinth (sleek museum proportions: radius 0.34m, height 0.78m) */}
      <GalleryPlinth
        position={[0, 0, 0]}
        radius={0.34}
        height={0.78}
        marbleMaterial={plinthMarbleMat}
        brassMaterial={brassMat}
      />

      {/* Left Curated Accessories Marble Plinth (radius 0.33m, height 0.56m) */}
      <GalleryPlinth
        position={[-1.08, 0, 0.22]}
        radius={0.33}
        height={0.56}
        marbleMaterial={plinthMarbleMat}
        brassMaterial={brassMat}
      />

      {/* Left-Rear Classical Sculpture Column (radius 0.21m, height 0.96m) */}
      <GalleryPlinth
        position={[-1.46, 0, -1.08]}
        radius={0.21}
        height={0.96}
        marbleMaterial={plinthMarbleMat}
        brassMaterial={brassMat}
      />
    </group>
  );
}
