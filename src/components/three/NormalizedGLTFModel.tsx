import { useEffect, useMemo } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';

interface NormalizedGLTFModelProps {
  url: string;
  targetHeight?: number;
  targetMaxExtent?: number;
  position?: [number, number, number];
  rotation?: [number, number, number];
  envMapIntensity?: number;
  alignTop?: boolean;
  castShadow?: boolean;
  receiveShadow?: boolean;
  /** Optional material color overrides keyed by substring match on material name (preserves all PBR maps & sheen). */
  materialTintOverrides?: Record<string, string>;
}

/**
 * Loads a real glTF/GLB asset, preserves all PBR materials & extensions (sheen, transmission,
 * normal/roughness/metallic/occlusion maps), normalizes its real-world scale via runtime Box3,
 * centers X/Z at 0, and rests its exact bottom (or top when alignTop=true) cleanly at local y = 0.
 */
export function NormalizedGLTFModel({
  url,
  targetHeight,
  targetMaxExtent,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  envMapIntensity = 1.05,
  alignTop = false,
  castShadow = true,
  receiveShadow = true,
  materialTintOverrides,
}: NormalizedGLTFModelProps) {
  const { scene } = useGLTF(url);

  const { wrapper, clonedMaterials } = useMemo(() => {
    const clone = scene.clone(true);
    const createdMats: THREE.Material[] = [];

    clone.traverse((node) => {
      if ((node as THREE.Mesh).isMesh) {
        const mesh = node as THREE.Mesh;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = receiveShadow;

        const enhanceMat = (mat: THREE.Material) => {
          const m = mat.clone();
          if ('envMapIntensity' in m) {
            (m as THREE.MeshStandardMaterial).envMapIntensity = envMapIntensity;
          }
          if (materialTintOverrides && 'color' in m) {
            const matName = (m.name || '').toLowerCase();
            for (const [matchKey, hex] of Object.entries(materialTintOverrides)) {
              if (matName.includes(matchKey.toLowerCase())) {
                const std = m as THREE.MeshPhysicalMaterial;
                std.color = new THREE.Color(hex);
                if (std.sheenColor) {
                  std.sheenColor = new THREE.Color(hex).lerp(new THREE.Color('#EFE6D8'), 0.45);
                }
              }
            }
          }
          m.needsUpdate = true;
          createdMats.push(m);
          return m;
        };

        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(enhanceMat);
        } else if (mesh.material) {
          mesh.material = enhanceMat(mesh.material);
        }
      }
    });

    clone.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    let uniformScale = 1;
    if (targetHeight && size.y > 1e-5) {
      uniformScale = targetHeight / size.y;
    } else if (targetMaxExtent) {
      const maxDim = Math.max(size.x, size.y, size.z);
      if (maxDim > 1e-5) uniformScale = targetMaxExtent / maxDim;
    }

    const container = new THREE.Group();
    clone.scale.setScalar(uniformScale);
    clone.position.set(
      -center.x * uniformScale,
      alignTop ? -box.max.y * uniformScale : -box.min.y * uniformScale,
      -center.z * uniformScale
    );
    container.add(clone);

    return { wrapper: container, clonedMaterials: createdMats };
  }, [
    scene,
    targetHeight,
    targetMaxExtent,
    envMapIntensity,
    alignTop,
    castShadow,
    receiveShadow,
    materialTintOverrides,
  ]);

  useEffect(() => {
    return () => {
      clonedMaterials.forEach((m) => m.dispose());
    };
  }, [clonedMaterials]);

  return (
    <group position={position} rotation={rotation}>
      <primitive object={wrapper} />
    </group>
  );
}
