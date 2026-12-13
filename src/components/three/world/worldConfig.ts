import * as THREE from 'three';
import type { AmbientLightingPreset } from '@/types/database';

export type BoutiqueZoneId =
  | 'entrance'
  | 'showroom'
  | 'new_arrivals'
  | 'collections'
  | 'editorial';

export interface BoutiqueWaypoint {
  id: BoutiqueZoneId;
  index: string;
  label: string;
  subtitle: string;
  route: string;
  scrollProgress: number;
  cameraPosition: [number, number, number];
  lookAt: [number, number, number];
}

export interface LightingAtmosphere {
  id: AmbientLightingPreset;
  label: string;
  description: string;
  background: string;
  fogColor: string;
  fogNear: number;
  fogFar: number;
  envIntensity: number;
  ambientColor: string;
  ambientIntensity: number;
  keyColor: string;
  keyIntensity: number;
  spotColor: string;
  spotIntensity: number;
  rimColor: string;
  rimIntensity: number;
  exposure: number;
  isDarkTheme: boolean;
}

export const LIGHTING_ATMOSPHERES: Record<AmbientLightingPreset, LightingAtmosphere> = {
  parisian_daylight: {
    id: 'parisian_daylight',
    label: 'Parisian Daylight',
    description: 'Luminous limestone flagship light with warm museum gallery spots',
    background: '#EAE4DA',
    fogColor: '#EAE4DA',
    fogNear: 20,
    fogFar: 52,
    envIntensity: 0.9,
    ambientColor: '#FFFBF5',
    ambientIntensity: 0.34,
    keyColor: '#FFF5E8',
    keyIntensity: 1.6,
    spotColor: '#FFEAD2',
    spotIntensity: 4.0,
    rimColor: '#DCE6F6',
    rimIntensity: 0.62,
    exposure: 1.05,
    isDarkTheme: false,
  },
  golden_hour: {
    id: 'golden_hour',
    label: 'Golden Hour Atelier',
    description: 'Warm amber Mediterranean sunlight across travertine and brushed brass',
    background: '#E2D5C3',
    fogColor: '#E2D5C3',
    fogNear: 18,
    fogFar: 48,
    envIntensity: 0.82,
    ambientColor: '#FFECD6',
    ambientIntensity: 0.28,
    keyColor: '#FFD6A2',
    keyIntensity: 1.9,
    spotColor: '#FFD8A4',
    spotIntensity: 4.5,
    rimColor: '#C8B8DA',
    rimIntensity: 0.5,
    exposure: 1.03,
    isDarkTheme: false,
  },
  evening_runway: {
    id: 'evening_runway',
    label: 'Evening Runway',
    description: 'High-contrast chiaroscuro gallery spotlights on dark honed marble',
    background: '#171513',
    fogColor: '#171513',
    fogNear: 16,
    fogFar: 44,
    envIntensity: 0.48,
    ambientColor: '#DFD6C9',
    ambientIntensity: 0.16,
    keyColor: '#FFF1DE',
    keyIntensity: 1.35,
    spotColor: '#FFE2B8',
    spotIntensity: 6.2,
    rimColor: '#A8B8DC',
    rimIntensity: 0.8,
    exposure: 1.1,
    isDarkTheme: true,
  },
  gallery_minimal: {
    id: 'gallery_minimal',
    label: 'Gallery Minimal',
    description: 'Crisp museum daylight engineered for faithful garment color clarity',
    background: '#F2EFE9',
    fogColor: '#F2EFE9',
    fogNear: 22,
    fogFar: 56,
    envIntensity: 0.98,
    ambientColor: '#FFFFFF',
    ambientIntensity: 0.38,
    keyColor: '#FFFFFF',
    keyIntensity: 1.5,
    spotColor: '#FFFDF8',
    spotIntensity: 3.4,
    rimColor: '#E4EBF7',
    rimIntensity: 0.55,
    exposure: 1.02,
    isDarkTheme: false,
  },
};

/**
 * Spatial coordinates of the dedicated Private Product Presentation Atelier chamber
 * inside the same persistent WebGL world (instant seamless camera transition, zero reload).
 */
export const PRODUCT_ATELIER_ORIGIN: [number, number, number] = [26.0, 0.0, -15.0];
export const PRODUCT_ATELIER_CAMERA: {
  position: [number, number, number];
  lookAt: [number, number, number];
} = {
  position: [24.85, 1.54, -10.85],
  lookAt: [26.0, 1.18, -15.0],
};

/**
 * Continuous architectural walkthrough spine through all 5 connected flagship spaces
 * (from Grand Entrance z = +6.45 through Editorial Apse Salon z = -56.4).
 */
export const BOUTIQUE_WAYPOINTS: BoutiqueWaypoint[] = [
  {
    id: 'entrance',
    index: '01',
    label: 'Grand Entrance',
    subtitle: 'Flagship Atrium & 3D Hero Stage',
    route: '/',
    scrollProgress: 0.0,
    cameraPosition: [0.0, 1.72, 6.45],
    lookAt: [0.0, 1.32, -0.4],
  },
  {
    id: 'showroom',
    index: '02',
    label: 'Showroom',
    subtitle: 'Main Boutique & Curated Garments',
    route: '/shop',
    scrollProgress: 0.26,
    cameraPosition: [-0.45, 1.76, -9.2],
    lookAt: [0.0, 1.24, -16.8],
  },
  {
    id: 'new_arrivals',
    index: '03',
    label: 'New Arrivals',
    subtitle: 'Sunlit Rotunda & Latest Releases',
    route: '/new-arrivals',
    scrollProgress: 0.52,
    cameraPosition: [0.32, 1.78, -24.6],
    lookAt: [0.0, 1.24, -30.5],
  },
  {
    id: 'collections',
    index: '04',
    label: 'Collections',
    subtitle: 'Curated Collection Galleries',
    route: '/collections',
    scrollProgress: 0.76,
    cameraPosition: [-0.35, 1.76, -38.6],
    lookAt: [0.0, 1.26, -45.6],
  },
  {
    id: 'editorial',
    index: '05',
    label: 'Campaigns',
    subtitle: 'Editorial Apse & Maison Salon',
    route: '/campaigns',
    scrollProgress: 1.0,
    cameraPosition: [0.0, 1.72, -55.8],
    lookAt: [0.0, 1.62, -64.5],
  },
];

/**
 * Carefully authored environment-aware Catmull-Rom cinematic camera path:
 * Glides smoothly around every central plinth, console, and fashion model with generous
 * clearance and threads cleanly through every monumental portal archway (zero clipping).
 */
const CAMERA_POS_CONTROL_POINTS = [
  new THREE.Vector3(0.0, 1.72, 6.45),    // 0.00 Grand Entrance hero framing
  new THREE.Vector3(2.05, 1.74, -0.4),   // 0.09 Sweeping cinema arc cleanly around Hero Rotunda
  new THREE.Vector3(0.55, 1.80, -6.5),   // 0.17 Threading Grand Portal Arch I
  new THREE.Vector3(-1.35, 1.74, -10.8), // 0.25 Entering Main Flagship Showroom promenade
  new THREE.Vector3(-1.75, 1.72, -14.8), // 0.34 Gliding cleanly past left of Travertine Island Console
  new THREE.Vector3(1.55, 1.76, -20.4),  // 0.42 Sweeping right of Showroom Couture Podium
  new THREE.Vector3(0.35, 1.80, -23.6),  // 0.48 Threading New Arrivals Arch II
  new THREE.Vector3(-0.35, 1.76, -25.6), // 0.54 Grand framing of Space 03 Virtual Fashion Show Cast
  new THREE.Vector3(3.75, 1.76, -29.8),  // 0.63 Sweeping cleanly around Rotunda Dais inside Colonnade
  new THREE.Vector3(0.35, 1.80, -35.8),  // 0.70 Threading Collection Concourse Arch III
  new THREE.Vector3(-1.65, 1.74, -40.2), // 0.77 Entering Dynamic Collection Galleries
  new THREE.Vector3(-2.15, 1.74, -45.4), // 0.85 Gliding cleanly past left of Collection Centerpiece
  new THREE.Vector3(-0.25, 1.78, -53.2), // 0.93 Threading Editorial Salon Arch IV
  new THREE.Vector3(0.0, 1.74, -56.4),   // 1.00 Settling in Editorial Campaign & Maison Salon
];

const CAMERA_TARGET_CONTROL_POINTS = [
  new THREE.Vector3(0.0, 1.32, -0.4),    // Centerpiece Hero Sculpture / AI Model
  new THREE.Vector3(0.0, 1.32, -0.4),    // Hold hero during sweeping orbit
  new THREE.Vector3(0.0, 1.42, -13.5),   // Reveal Flagship Showroom through Arch I
  new THREE.Vector3(0.0, 1.24, -16.8),   // Main Showroom mannequins, racks & plinths
  new THREE.Vector3(0.0, 1.22, -20.4),   // Look across Travertine Console toward Showroom Podium
  new THREE.Vector3(0.0, 1.34, -27.5),   // Look toward New Arrivals Arch II
  new THREE.Vector3(0.0, 1.32, -29.5),   // Reveal Virtual Fashion Show Rotunda
  new THREE.Vector3(0.0, 1.28, -29.8),   // Showcase 3-model Fashion Show cast
  new THREE.Vector3(0.0, 1.32, -33.5),   // Sweep around rotunda looking toward Arch III
  new THREE.Vector3(0.0, 1.38, -44.0),   // Reveal Collection Galleries through Arch III
  new THREE.Vector3(0.0, 1.28, -45.2),   // Collection Pavilions rotunda & centerpiece
  new THREE.Vector3(0.0, 1.32, -51.5),   // Deeper collection pavilions
  new THREE.Vector3(0.0, 1.56, -61.5),   // Reveal Editorial Campaign Apse through Arch IV
  new THREE.Vector3(0.0, 1.82, -66.0),   // Grand Campaign Triptych & Salon Banquettes
];

const positionCurve = new THREE.CatmullRomCurve3(CAMERA_POS_CONTROL_POINTS, false, 'catmullrom', 0.45);
const targetCurve = new THREE.CatmullRomCurve3(CAMERA_TARGET_CONTROL_POINTS, false, 'catmullrom', 0.45);

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

export function sampleWorldCamera(progress: number): {
  position: THREE.Vector3;
  target: THREE.Vector3;
} {
  const t = clampProgress(progress);
  return {
    position: positionCurve.getPointAt(t),
    target: targetCurve.getPointAt(t),
  };
}

export function getActiveZoneForProgress(progress: number): BoutiqueWaypoint {
  const t = clampProgress(progress);
  if (t < 0.16) return BOUTIQUE_WAYPOINTS[0];
  if (t < 0.41) return BOUTIQUE_WAYPOINTS[1];
  if (t < 0.65) return BOUTIQUE_WAYPOINTS[2];
  if (t < 0.88) return BOUTIQUE_WAYPOINTS[3];
  return BOUTIQUE_WAYPOINTS[4];
}

export function getWaypointById(id: BoutiqueZoneId): BoutiqueWaypoint {
  return BOUTIQUE_WAYPOINTS.find((w) => w.id === id) || BOUTIQUE_WAYPOINTS[0];
}

export function getLightingAtmosphere(preset?: string | null): LightingAtmosphere {
  if (preset && preset in LIGHTING_ATMOSPHERES) {
    return LIGHTING_ATMOSPHERES[preset as AmbientLightingPreset];
  }
  return LIGHTING_ATMOSPHERES.parisian_daylight;
}
