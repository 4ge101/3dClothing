#!/usr/bin/env python3
"""
High-precision sculptural 3D fashion flagship GLB asset pipeline.
Generates smooth-shaded, UV-mapped, PBR-textured glTF 2.0 (.glb) assets
with realistic human anatomical fashion proportions, tailored garment drapery,
and procedural micro-woven / travertine / walnut / bouclé PBR maps.

Assets generated in public/models/boutique/:
  1. flagship_couture_figure.glb   — Full-height sculptural editorial fashion figure in tailored architectural cape-trench & pleated skirt
  2. couture_mannequin_coat.glb    — Anatomically proportioned atelier mannequin in double-breasted wool trench coat with lapels & belt
  3. couture_mannequin_dress.glb   — Sculpted couture mannequin in bias-cut draped silk evening column gown with sash
  4. couture_mannequin_street.glb  — Contemporary tailored oversized blazer & structured wide-leg trousers on obsidian brass stand
  5. boutique_garment_rack.glb     — Curved champagne-brass gallery rail on fluted travertine base with 7 draped garments on walnut hangers
  6. arched_atelier_mirror.glb     — Tall 2.35m Parisian double-beveled arched brass standing mirror with reflective silvered glass
  7. travertine_display_table.glb  — Fluted travertine & smoked-walnut flagship island console with folded cashmere, structured handbag & ceramic vessel
  8. boutique_shelving_unit.glb    — Architectural walnut & brass gallery vitrine with folded knitwear, sculpted leather tote bags & hatboxes
  9. atelier_lounge_sofa.glb       — Curved sculptural ivory bouclé Parisian gallery banquette on smoked-walnut plinth
 10. sculptural_chandelier.glb     — Architectural brushed-brass double-ring & warm alabaster diffuser suspension chandelier
"""

import io
import json
import math
import os
import struct
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image


OUTPUT_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    "public",
    "models",
    "boutique",
)


# ---------------------------------------------------------------------------
# Procedural PBR Texture Generators (Albedo, Tangent Normal, MetallicRoughness)
# ---------------------------------------------------------------------------

def _jpg_bytes(arr: np.ndarray, quality: int = 86) -> bytes:
    img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGB")
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=quality, optimize=True)
    return buf.getvalue()


def _height_to_normal(height: np.ndarray, strength: float = 2.0) -> np.ndarray:
    gx = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    gy = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    nz = np.ones_like(height)
    nx = -gx
    ny = -gy
    norm = np.sqrt(nx * nx + ny * ny + nz * nz) + 1e-8
    return np.stack([
        (nx / norm * 0.5 + 0.5) * 255.0,
        (ny / norm * 0.5 + 0.5) * 255.0,
        (nz / norm * 0.5 + 0.5) * 255.0,
    ], axis=-1)


def make_woven_fabric_textures(
    base_rgb: Tuple[int, int, int],
    weave_scale: int = 36,
    roughness_base: float = 0.85,
    size: int = 256,
    seed: int = 7,
) -> Dict[str, bytes]:
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    warp = np.sin(2.0 * math.pi * x / (size / weave_scale))
    weft = np.sin(2.0 * math.pi * (y + x * 0.35) / (size / weave_scale))
    weave = 0.5 * (warp * 0.55 + weft * 0.45)
    micro_noise = rng.normal(0.0, 0.065, (size, size)).astype(np.float32)
    height = 0.5 + 0.22 * weave + micro_noise

    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.93 + 0.14 * height)

    normal = _height_to_normal(height, strength=1.7)
    rough = np.clip((roughness_base - 0.05 * weave + micro_noise * 0.18), 0.22, 0.98) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)

    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_boucle_textures(
    base_rgb: Tuple[int, int, int] = (232, 224, 212),
    size: int = 256,
    seed: int = 99,
) -> Dict[str, bytes]:
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    loops = (
        0.5
        + 0.22 * np.sin(2.0 * math.pi * (u * 28.0 + 0.3 * np.sin(2.0 * math.pi * v * 14.0)))
        * np.cos(2.0 * math.pi * (v * 28.0 + 0.3 * np.cos(2.0 * math.pi * u * 14.0)))
        + rng.normal(0.0, 0.12, (size, size)).astype(np.float32)
    )
    loops = np.clip(loops, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.90 + 0.18 * loops)
    normal = _height_to_normal(loops, strength=2.6)
    rough = np.clip(0.95 - 0.08 * loops, 0.78, 0.99) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_travertine_textures(size: int = 256, seed: int = 19) -> Dict[str, bytes]:
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    bands = (
        0.5
        + 0.22 * np.sin(2.0 * math.pi * (v * 6.0 + 0.12 * np.sin(2.0 * math.pi * u * 2.0)))
        + 0.12 * np.sin(2.0 * math.pi * (v * 15.0 + 0.08 * np.cos(2.0 * math.pi * u * 3.0)))
        + 0.055 * rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
    )
    bands = np.clip(bands, 0.0, 1.0)
    c_light = np.array([236.0, 229.0, 217.0])
    c_vein = np.array([198.0, 187.0, 171.0])
    albedo = c_vein[None, None, :] + bands[:, :, None] * (c_light - c_vein)[None, None, :]
    normal = _height_to_normal(bands, strength=1.45)
    rough = np.clip(0.56 - 0.15 * bands, 0.28, 0.82) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_walnut_textures(size: int = 256, seed: int = 31) -> Dict[str, bytes]:
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    grain = (
        0.5
        + 0.28 * np.sin(2.0 * math.pi * (u * 10.0 + 0.18 * np.sin(2.0 * math.pi * v * 2.0)))
        + 0.12 * np.sin(2.0 * math.pi * (u * 26.0 + 0.07 * np.cos(2.0 * math.pi * v * 4.0)))
        + 0.04 * rng.normal(0.0, 1.0, (size, size)).astype(np.float32)
    )
    grain = np.clip(grain, 0.0, 1.0)
    c_dark = np.array([58.0, 41.0, 30.0])
    c_light = np.array([106.0, 76.0, 54.0])
    albedo = c_dark[None, None, :] + grain[:, :, None] * (c_light - c_dark)[None, None, :]
    normal = _height_to_normal(grain, strength=1.15)
    rough = np.clip(0.44 - 0.12 * grain, 0.24, 0.64) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_leather_textures(
    base_rgb: Tuple[int, int, int] = (34, 29, 27),
    size: int = 256,
    seed: int = 53,
) -> Dict[str, bytes]:
    """Supple Italian full-grain calfskin leather with fine micro-grain and refined satin sheen."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    pebble = (
        0.5
        + 0.11 * np.sin(2.0 * math.pi * (u * 58.0 + 0.25 * np.sin(2.0 * math.pi * v * 19.0)))
        * np.cos(2.0 * math.pi * (v * 54.0 + 0.22 * np.cos(2.0 * math.pi * u * 23.0)))
        + 0.06 * np.sin(2.0 * math.pi * (u * 92.0 - v * 84.0))
        + rng.normal(0.0, 0.045, (size, size)).astype(np.float32)
    )
    pebble = np.clip(pebble, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.91 + 0.18 * pebble)
    normal = _height_to_normal(pebble, strength=0.85)
    rough = np.clip(0.52 - 0.10 * pebble, 0.36, 0.62) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_denim_textures(
    base_rgb: Tuple[int, int, int] = (41, 56, 82),
    size: int = 256,
    seed: int = 67,
) -> Dict[str, bytes]:
    """Raw indigo selvedge 3x1 diagonal twill denim with white weft slub variation."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    twill = 0.5 + 0.32 * np.sin(2.0 * math.pi * (u * 44.0 + v * 44.0))
    warp_slub = 0.14 * np.sin(2.0 * math.pi * u * 19.0 + 0.4 * np.sin(2.0 * math.pi * v * 5.0))
    weft_fleck = rng.normal(0.0, 0.09, (size, size)).astype(np.float32)
    height = np.clip(twill + warp_slub + weft_fleck, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    weft_white = np.clip((height - 0.62) * 1.4, 0.0, 0.35)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.84 + 0.28 * height) + weft_white * (225.0 - base_rgb[c])
    normal = _height_to_normal(height, strength=2.1)
    rough = np.clip(0.92 - 0.07 * height, 0.80, 0.98) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_silk_textures(
    base_rgb: Tuple[int, int, int] = (232, 220, 202),
    size: int = 256,
    seed: int = 79,
) -> Dict[str, bytes]:
    """Bias-cut liquid charmeuse silk with luminous directional micro-sheen."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    sheen = (
        0.5
        + 0.16 * np.sin(2.0 * math.pi * (u * 60.0))
        + 0.08 * np.sin(2.0 * math.pi * (v * 14.0 + 0.3 * np.sin(2.0 * math.pi * u * 3.0)))
        + rng.normal(0.0, 0.025, (size, size)).astype(np.float32)
    )
    sheen = np.clip(sheen, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.94 + 0.12 * sheen)
    normal = _height_to_normal(sheen, strength=0.75)
    rough = np.clip(0.32 - 0.09 * sheen, 0.18, 0.42) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_skin_textures(
    base_rgb: Tuple[int, int, int] = (205, 165, 138),
    size: int = 256,
    seed: int = 89,
) -> Dict[str, bytes]:
    """Natural human skin micro-texture with warm tonal subtlety and soft satin roughness."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    mottle = (
        0.5
        + 0.06 * np.sin(2.0 * math.pi * u * 5.0) * np.cos(2.0 * math.pi * v * 4.0)
        + rng.normal(0.0, 0.032, (size, size)).astype(np.float32)
    )
    mottle = np.clip(mottle, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    albedo[:, :, 0] = base_rgb[0] * (0.96 + 0.09 * mottle)
    albedo[:, :, 1] = base_rgb[1] * (0.94 + 0.10 * mottle)
    albedo[:, :, 2] = base_rgb[2] * (0.93 + 0.10 * mottle)
    normal = _height_to_normal(mottle, strength=0.55)
    rough = np.clip(0.62 - 0.08 * mottle, 0.48, 0.72) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


def make_hair_textures(
    base_rgb: Tuple[int, int, int] = (40, 29, 23),
    size: int = 256,
    seed: int = 101,
) -> Dict[str, bytes]:
    """Longitudinal anisotropic hair strands with realistic satin highlight."""
    rng = np.random.default_rng(seed)
    y, x = np.mgrid[0:size, 0:size].astype(np.float32)
    u = x / size
    v = y / size
    strands = (
        0.5
        + 0.30 * np.sin(2.0 * math.pi * (u * 52.0 + 0.15 * np.sin(2.0 * math.pi * v * 3.0)))
        + 0.14 * np.sin(2.0 * math.pi * u * 96.0)
        + rng.normal(0.0, 0.05, (size, size)).astype(np.float32)
    )
    strands = np.clip(strands, 0.0, 1.0)
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for c in range(3):
        albedo[:, :, c] = base_rgb[c] * (0.78 + 0.45 * strands)
    normal = _height_to_normal(strands, strength=2.2)
    rough = np.clip(0.46 - 0.14 * strands, 0.28, 0.62) * 255.0
    mr = np.stack([np.zeros_like(rough), rough, np.zeros_like(rough)], axis=-1)
    return {
        "baseColor": _jpg_bytes(albedo),
        "normal": _jpg_bytes(normal),
        "metallicRoughness": _jpg_bytes(mr),
    }


# ---------------------------------------------------------------------------
# Mesh Primitives & Parametric Sculpting Helpers (Smooth Normals + UVs)
# ---------------------------------------------------------------------------

class MeshPart:
    def __init__(
        self,
        positions: np.ndarray,
        indices: np.ndarray,
        uvs: np.ndarray,
        material_name: str,
        normals: Optional[np.ndarray] = None,
    ):
        self.positions = np.asarray(positions, dtype=np.float32)
        self.indices = np.asarray(indices, dtype=np.uint32)
        self.uvs = np.asarray(uvs, dtype=np.float32)
        self.material_name = material_name
        self.normals = (
            np.asarray(normals, dtype=np.float32)
            if normals is not None
            else compute_smooth_normals(self.positions, self.indices)
        )


def compute_smooth_normals(positions: np.ndarray, indices: np.ndarray) -> np.ndarray:
    normals = np.zeros_like(positions, dtype=np.float64)
    tris = indices.reshape(-1, 3)
    v0 = positions[tris[:, 0]].astype(np.float64)
    v1 = positions[tris[:, 1]].astype(np.float64)
    v2 = positions[tris[:, 2]].astype(np.float64)
    fn = np.cross(v1 - v0, v2 - v0)
    np.add.at(normals, tris[:, 0], fn)
    np.add.at(normals, tris[:, 1], fn)
    np.add.at(normals, tris[:, 2], fn)
    lengths = np.linalg.norm(normals, axis=1, keepdims=True)
    lengths = np.where(lengths < 1e-8, 1.0, lengths)
    return (normals / lengths).astype(np.float32)


def transform_mesh(
    part: MeshPart,
    translate=(0.0, 0.0, 0.0),
    rotate_xyz=(0.0, 0.0, 0.0),
    scale=(1.0, 1.0, 1.0),
) -> MeshPart:
    pos = part.positions.copy()
    pos[:, 0] *= scale[0]
    pos[:, 1] *= scale[1]
    pos[:, 2] *= scale[2]

    rx, ry, rz = rotate_xyz
    cx, sx = math.cos(rx), math.sin(rx)
    cy, sy = math.cos(ry), math.sin(ry)
    cz, sz = math.cos(rz), math.sin(rz)

    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]], dtype=np.float32)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]], dtype=np.float32)
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]], dtype=np.float32)
    R = Rz @ Ry @ Rx

    pos = pos @ R.T
    pos[:, 0] += translate[0]
    pos[:, 1] += translate[1]
    pos[:, 2] += translate[2]

    norms = part.normals @ R.T
    nlen = np.linalg.norm(norms, axis=1, keepdims=True)
    norms = norms / np.where(nlen < 1e-8, 1.0, nlen)

    return MeshPart(pos, part.indices.copy(), part.uvs.copy(), part.material_name, norms)


def make_grid_surface(
    X: np.ndarray,
    Y: np.ndarray,
    Z: np.ndarray,
    material_name: str,
    u_repeat: float = 2.0,
    v_repeat: float = 2.0,
    flip_winding: bool = False,
) -> MeshPart:
    ny, nx = X.shape
    positions = np.stack([X, Y, Z], axis=-1).reshape(-1, 3).astype(np.float32)
    u = np.linspace(0.0, u_repeat, nx, dtype=np.float32)
    v = np.linspace(0.0, v_repeat, ny, dtype=np.float32)
    U, V = np.meshgrid(u, v)
    uvs = np.stack([U, V], axis=-1).reshape(-1, 2).astype(np.float32)

    idx = []
    for j in range(ny - 1):
        row0 = j * nx
        row1 = (j + 1) * nx
        for i in range(nx - 1):
            a = row0 + i
            b = row0 + i + 1
            c = row1 + i
            d = row1 + i + 1
            if flip_winding:
                idx.extend([a, b, c, b, d, c])
            else:
                idx.extend([a, c, b, b, c, d])
    return MeshPart(positions, np.array(idx, dtype=np.uint32), uvs, material_name)


def make_lathe(
    profile_ry: List[Tuple[float, float]],
    material_name: str,
    segments: int = 48,
    rx_scale: float = 1.0,
    rz_scale: float = 1.0,
    u_repeat: float = 2.0,
    v_repeat: float = 2.0,
) -> MeshPart:
    thetas = np.linspace(0.0, 2.0 * math.pi, segments + 1)
    rs = np.array([p[0] for p in profile_ry], dtype=np.float32)[:, None]
    ys = np.array([p[1] for p in profile_ry], dtype=np.float32)[:, None]
    X = rs * np.cos(thetas)[None, :] * rx_scale
    Z = rs * np.sin(thetas)[None, :] * rz_scale
    Y = np.repeat(ys, segments + 1, axis=1)
    return make_grid_surface(X, Y, Z, material_name, u_repeat=u_repeat, v_repeat=v_repeat)


def make_tube_along_curve(
    points: np.ndarray,
    radius: float,
    material_name: str,
    radial_segments: int = 20,
    radius_profile: Optional[np.ndarray] = None,
) -> MeshPart:
    pts = np.asarray(points, dtype=np.float64)
    n = len(pts)
    tangents = np.zeros_like(pts)
    tangents[0] = pts[1] - pts[0]
    tangents[-1] = pts[-1] - pts[-2]
    if n > 2:
        tangents[1:-1] = pts[2:] - pts[:-2]
    tangents /= np.linalg.norm(tangents, axis=1, keepdims=True) + 1e-8

    up = np.array([0.0, 1.0, 0.0])
    if abs(np.dot(tangents[0], up)) > 0.9:
        up = np.array([1.0, 0.0, 0.0])
    normal = np.cross(tangents[0], up)
    normal /= np.linalg.norm(normal) + 1e-8
    binormal = np.cross(tangents[0], normal)

    normals_frame = [normal]
    binormals_frame = [binormal]
    for i in range(1, n):
        t_prev = tangents[i - 1]
        t_curr = tangents[i]
        v_axis = np.cross(t_prev, t_curr)
        v_len = np.linalg.norm(v_axis)
        n_prev = normals_frame[-1]
        if v_len > 1e-6:
            axis = v_axis / v_len
            angle = math.acos(max(-1.0, min(1.0, float(np.dot(t_prev, t_curr)))))
            c, s = math.cos(angle), math.sin(angle)
            n_curr = n_prev * c + np.cross(axis, n_prev) * s + axis * np.dot(axis, n_prev) * (1 - c)
        else:
            n_curr = n_prev
        n_curr = n_curr - t_curr * np.dot(n_curr, t_curr)
        n_curr /= np.linalg.norm(n_curr) + 1e-8
        b_curr = np.cross(t_curr, n_curr)
        normals_frame.append(n_curr)
        binormals_frame.append(b_curr)

    thetas = np.linspace(0.0, 2.0 * math.pi, radial_segments + 1)
    X = np.zeros((n, radial_segments + 1), dtype=np.float32)
    Y = np.zeros((n, radial_segments + 1), dtype=np.float32)
    Z = np.zeros((n, radial_segments + 1), dtype=np.float32)
    for i in range(n):
        rad = float(radius_profile[i]) if radius_profile is not None else radius
        for j, th in enumerate(thetas):
            offset = rad * (math.cos(th) * normals_frame[i] + math.sin(th) * binormals_frame[i])
            p = pts[i] + offset
            X[i, j], Y[i, j], Z[i, j] = p[0], p[1], p[2]

    return make_grid_surface(X, Y, Z, material_name, u_repeat=1.0, v_repeat=4.0)


def make_beveled_slab(
    width: float,
    height: float,
    depth: float,
    bevel: float,
    material_name: str,
    corner_segs: int = 8,
) -> MeshPart:
    hw = width * 0.5 - bevel
    hd = depth * 0.5 - bevel
    perimeter = []
    corners = [
        (hw, hd, 0.0, math.pi * 0.5),
        (-hw, hd, math.pi * 0.5, math.pi),
        (-hw, -hd, math.pi, math.pi * 1.5),
        (hw, -hd, math.pi * 1.5, math.pi * 2.0),
    ]
    for cx, cz, a0, a1 in corners:
        for k in range(corner_segs):
            a = a0 + (a1 - a0) * (k / corner_segs)
            perimeter.append((cx + math.cos(a) * bevel, cz + math.sin(a) * bevel))
    perimeter.append(perimeter[0])
    per = np.array(perimeter, dtype=np.float32)

    b = min(bevel * 0.65, height * 0.25)
    v_profile = [
        (0.001, 0.0),
        (0.95, 0.0),
        (0.99, b * 0.4),
        (1.00, b),
        (1.00, height - b),
        (0.99, height - b * 0.4),
        (0.95, height),
        (0.001, height),
    ]
    ny = len(v_profile)
    nx = len(per)
    X = np.zeros((ny, nx), dtype=np.float32)
    Y = np.zeros((ny, nx), dtype=np.float32)
    Z = np.zeros((ny, nx), dtype=np.float32)
    for j, (sf, yval) in enumerate(v_profile):
        X[j, :] = per[:, 0] * sf
        Z[j, :] = per[:, 1] * sf
        Y[j, :] = yval
    return make_grid_surface(X, Y, Z, material_name, u_repeat=2.0, v_repeat=1.5)


def _interp_profile(v: np.ndarray, knots: List[Tuple[float, float]]) -> np.ndarray:
    xs = np.array([k[0] for k in knots], dtype=np.float32)
    ys = np.array([k[1] for k in knots], dtype=np.float32)
    return np.interp(v, xs, ys)


def build_mannequin_stand(stand_height: float = 0.88, metal_mat: str = "brass") -> List[MeshPart]:
    """Turned luxury brushed-brass tripod base + slender column."""
    parts: List[MeshPart] = []
    col_profile = [
        (0.001, 0.0),
        (0.185, 0.0),
        (0.185, 0.018),
        (0.162, 0.032),
        (0.070, 0.055),
        (0.036, 0.09),
        (0.022, 0.14),
        (0.017, stand_height - 0.04),
        (0.034, stand_height - 0.015),
        (0.030, stand_height + 0.02),
        (0.001, stand_height + 0.02),
    ]
    parts.append(make_lathe(col_profile, metal_mat, segments=48))

    for i in range(3):
        angle = i * (2.0 * math.pi / 3.0) + 0.3
        t = np.linspace(0.0, 1.0, 16)
        r = 0.035 + 0.205 * t
        y = 0.10 * (1.0 - t) ** 1.7 + 0.012
        pts = np.stack([r * math.cos(angle), y, r * math.sin(angle)], axis=-1)
        parts.append(make_tube_along_curve(pts, 0.010, metal_mat, radial_segments=14))

    return parts


def build_sculpted_gallery_head(neck_base_y: float, mat_name: str = "sculpt_stone") -> List[MeshPart]:
    """Poised abstract museum-atelier fashion mannequin neck & sculpted ovoid head."""
    parts: List[MeshPart] = []
    # Slender elongated neck
    neck_pts = [
        (0.056, neck_base_y),
        (0.050, neck_base_y + 0.04),
        (0.046, neck_base_y + 0.09),
        (0.049, neck_base_y + 0.13),
        (0.040, neck_base_y + 0.15),
    ]
    parts.append(make_lathe(neck_pts, mat_name, segments=40, rx_scale=0.96, rz_scale=1.02))

    # Graceful sculpted editorial ovoid head (slightly tilted & poised)
    ny, nx = 36, 48
    u = np.linspace(0.0, math.pi, ny)
    t = np.linspace(0.0, 2.0 * math.pi, nx)
    U, T = np.meshgrid(u, t, indexing="ij")
    sin_u = np.sin(U)
    cos_u = np.cos(U)

    # Taper chin at bottom (cos_u < 0), fuller cranium at top
    chin_taper = np.where(cos_u < 0, 1.0 + 0.24 * cos_u, 1.0 + 0.06 * cos_u)
    rx = 0.072 * sin_u * chin_taper
    rz = 0.086 * sin_u * (1.0 + 0.10 * np.sin(T) * np.clip(1.0 - np.abs(cos_u), 0, 1))
    ry = 0.112 * cos_u

    X = rx * np.cos(T)
    Y = ry
    Z = rz * np.sin(T) + 0.008 * sin_u
    head = make_grid_surface(X, Y, Z, mat_name, u_repeat=1.0, v_repeat=1.0)
    parts.append(
        transform_mesh(
            head,
            translate=(0.0, neck_base_y + 0.225, 0.012),
            rotate_xyz=(-0.06, 0.08, 0.03),
        )
    )
    return parts


def build_tailored_sleeves(
    shoulder_x: float,
    shoulder_y: float,
    length: float,
    r_top: float,
    r_cuff: float,
    material_name: str,
    pose_flare: float = 0.045,
) -> List[MeshPart]:
    """Natural anatomically draped tailored sleeves curving cleanly from shoulder cap to wrist cuff."""
    parts: List[MeshPart] = []
    for side in (-1.0, 1.0):
        ns = 32
        t = np.linspace(0.0, 1.0, ns)
        # Smooth natural arm drape with gentle elbow contour
        cx = side * (shoulder_x + pose_flare * np.sin(t * math.pi * 0.72) + 0.032 * t)
        cy = shoulder_y - length * t - 0.025 * (1.0 - np.cos(t * math.pi * 0.5))
        cz = -0.015 + 0.048 * np.sin(t * math.pi * 0.85) + 0.022 * t

        pts = np.stack([cx, cy, cz], axis=-1)
        rads = r_top * (1.0 - t) + r_cuff * t + 0.006 * np.sin(t * math.pi)
        sleeve = make_tube_along_curve(pts, r_top, material_name, radial_segments=26, radius_profile=rads)
        parts.append(sleeve)
    return parts


def build_sculpted_handbag(mat_leather: str, mat_brass: str) -> List[MeshPart]:
    """Structured architectural luxury leather tote with curved top handles and brass clasp."""
    parts: List[MeshPart] = []
    # Tapered trapezoidal structured body
    ny, nx = 20, 44
    v = np.linspace(0.0, 1.0, ny)
    t = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, t, indexing="ij")

    # Rounded superellipse cross-section
    cos_t = np.cos(T)
    sin_t = np.sin(T)
    sx = np.sign(cos_t) * (np.abs(cos_t) ** 0.45)
    sz = np.sign(sin_t) * (np.abs(sin_t) ** 0.45)

    hw = 0.145 * (1.0 - 0.12 * V)
    hd = 0.058 * (1.0 - 0.25 * V)
    X = sx * hw
    Z = sz * hd
    Y = V * 0.22
    parts.append(make_grid_surface(X, Y, Z, mat_leather, u_repeat=2.0, v_repeat=1.5))

    # Top flap bar & brass signature clasp
    flap = make_beveled_slab(0.24, 0.024, 0.088, 0.008, mat_leather, corner_segs=6)
    parts.append(transform_mesh(flap, translate=(0.0, 0.20, 0.0)))
    clasp = make_beveled_slab(0.042, 0.026, 0.012, 0.003, mat_brass, corner_segs=5)
    parts.append(transform_mesh(clasp, translate=(0.0, 0.165, 0.054)))

    # Dual arched leather handles
    for sz_off in (-0.032, 0.032):
        ang = np.linspace(0.0, math.pi, 18)
        h_pts = np.stack([
            0.068 * np.cos(ang),
            0.215 + 0.092 * np.sin(ang),
            np.full_like(ang, sz_off),
        ], axis=-1)
        parts.append(make_tube_along_curve(h_pts, 0.008, mat_leather, radial_segments=10))

    return parts


# ---------------------------------------------------------------------------
# 1. FLAGSHIP COUTURE FIGURE (Default Entrance Centerpiece when no AI Hero)
# ---------------------------------------------------------------------------

def build_flagship_couture_figure() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """
    Museum-grade 1.84m sculptural haute-couture fashion silhouette:
    Poised alabaster-plaster editorial figure wearing an architectural
    double-breasted obsidian-charcoal cashmere trench-cape over a draped
    champagne-silk pleated column skirt with sculpted leather sash & brass buckle.
    """
    parts: List[MeshPart] = []

    # Low beveled bronze-and-travertine architectural anchor disc
    disc_profile = [
        (0.001, 0.0),
        (0.26, 0.0),
        (0.26, 0.028),
        (0.24, 0.04),
        (0.001, 0.04),
    ]
    parts.append(make_lathe(disc_profile, "brass", segments=56))

    # Poised abstract sculpted legs/boots emerging beneath long hem (y = 0.04 .. 0.36)
    for side, z_off in [(-0.065, 0.025), (0.065, -0.025)]:
        leg_prof = [
            (0.001, 0.04),
            (0.042, 0.04),
            (0.038, 0.09),
            (0.034, 0.18),
            (0.046, 0.34),
            (0.052, 0.44),
        ]
        leg = make_lathe(leg_prof, "obsidian_leather", segments=28, rx_scale=0.88, rz_scale=1.18)
        parts.append(transform_mesh(leg, translate=(side, 0.0, z_off)))

    # Inner floor-grazing champagne silk pleated column skirt (y = 0.16 .. 1.06)
    ny, nx = 56, 84
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.16 + V * 0.90
    rx_s = _interp_profile(v, [(0.0, 0.255), (0.35, 0.215), (0.72, 0.175), (1.0, 0.120)])[:, None]
    rz_s = _interp_profile(v, [(0.0, 0.215), (0.35, 0.172), (0.72, 0.132), (1.0, 0.092)])[:, None]
    pleat_env = (1.0 - V) ** 1.05
    pleats = (0.018 * np.sin(12.0 * T + 0.3 * V) + 0.009 * np.cos(18.0 * T - 0.6 * V)) * pleat_env
    X = (rx_s + pleats) * np.cos(T)
    Z = (rz_s + pleats * 0.85) * np.sin(T)
    Y = Y + 0.012 * np.sin(10.0 * T) * (1.0 - V) ** 2.2
    parts.append(make_grid_surface(X, Y, Z, "champagne_silk", u_repeat=4.0, v_repeat=3.0))

    # Sculpted Architectural Tailored Overcoat (y = 0.46 .. 1.48) — realistic human proportions!
    ny, nx = 68, 88
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.46 + V * 1.02

    # Realistic fashion silhouette knots (hem -> hip -> cinched waist -> bust -> tailored shoulder -> collar)
    rx_c = _interp_profile(v, [
        (0.00, 0.275),
        (0.28, 0.225),
        (0.48, 0.180),
        (0.60, 0.128),  # cinched waist
        (0.78, 0.178),  # chest/bust
        (0.90, 0.205),  # sculpted tailored shoulders (41cm total!)
        (0.96, 0.145),  # natural shoulder slope
        (1.00, 0.068),  # collar base
    ])[:, None]
    rz_c = _interp_profile(v, [
        (0.00, 0.225),
        (0.28, 0.175),
        (0.48, 0.138),
        (0.60, 0.098),
        (0.78, 0.132),
        (0.90, 0.110),
        (0.96, 0.088),
        (1.00, 0.064),
    ])[:, None]

    # Bust contour only on front (+Z, sin(T) > 0)
    front_mask = np.maximum(0.0, np.sin(T)) ** 1.4
    bust_lift = 0.022 * np.exp(-((V - 0.77) / 0.085) ** 2) * front_mask

    # Organic draped vertical wool folds below the cinched waist
    fold_env = np.clip((0.58 - V) / 0.58, 0.0, 1.0) ** 1.3
    folds = (
        0.019 * np.sin(7.0 * T + 0.4 * V)
        + 0.011 * np.sin(11.0 * T - 0.8 * V + 0.9)
        + 0.006 * np.cos(16.0 * T)
    ) * fold_env

    # Dramatic asymmetrical front V-opening revealing champagne silk column below waist
    front_angle = np.abs(((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi)
    slit_groove = -0.016 * np.exp(-(front_angle / 0.09) ** 2) * np.clip(1.0 - 0.35 * V, 0.0, 1.0)

    X = (rx_c + folds) * np.cos(T)
    Z = (rz_c + bust_lift + folds * 0.85 + slit_groove) * np.sin(T)
    # Shoulder slope down at outer edges
    Y = Y - 0.024 * (np.cos(T) ** 2) * np.clip((V - 0.86) / 0.14, 0.0, 1.0)
    Y = Y + 0.014 * np.sin(7.0 * T) * (1.0 - V) ** 2.2
    parts.append(make_grid_surface(X, Y, Z, "atelier_cashmere", u_repeat=3.0, v_repeat=3.0))

    # Sculpted Architectural Storm-Flap / Capelet Collar across upper shoulders
    for side in (-1.0, 1.0):
        s_u = np.linspace(0.0, 1.0, 28)
        s_w = np.linspace(0.0, 1.0, 10)
        SU, SW = np.meshgrid(s_u, s_w, indexing="ij")
        ang = math.pi * (0.5 - side * (0.94 - 0.84 * SU))
        rad_base = 0.078 + 0.068 * np.sin(SU * math.pi * 0.85)
        lapel_w = (0.042 + 0.036 * np.sin(SU * math.pi)) * SW
        lx = (rad_base + lapel_w * 0.7) * np.cos(ang) + side * 0.015 * SU
        lz = (rad_base * 0.72 + lapel_w * 0.55) * np.sin(ang) + 0.036 * SU + 0.015 * SW
        ly = 1.48 - 0.33 * (SU ** 1.3) + 0.022 * np.sin(SW * math.pi) * (1.0 - SU * 0.5)
        parts.append(make_grid_surface(lx, ly, lz, "cashmere_lapel", u_repeat=1.5, v_repeat=1.5))

    # Tailored Sleeves
    parts.extend(
        build_tailored_sleeves(
            shoulder_x=0.188,
            shoulder_y=1.41,
            length=0.53,
            r_top=0.056,
            r_cuff=0.040,
            material_name="atelier_cashmere",
            pose_flare=0.042,
        )
    )

    # Sculpted Cinched Leather Waist Belt + Flowing Tie Tail + Brushed Gold Buckle
    bv = np.linspace(0.0, 1.0, 12)
    bt = np.linspace(0.0, 2.0 * math.pi, 64)
    BV, BT = np.meshgrid(bv, bt, indexing="ij")
    parts.append(
        make_grid_surface(
            0.136 * np.cos(BT),
            1.072 + (BV - 0.5) * 0.048,
            0.106 * np.sin(BT),
            "obsidian_leather",
            u_repeat=4.0,
            v_repeat=1.0,
        )
    )
    buckle = make_beveled_slab(0.056, 0.058, 0.014, 0.005, "brass", corner_segs=6)
    parts.append(transform_mesh(buckle, translate=(0.0, 1.044, 0.108)))

    # Sculpted Editorial Head & Neck
    parts.extend(build_sculpted_gallery_head(neck_base_y=1.46, mat_name="sculpt_stone"))

    materials = {
        "atelier_cashmere": {
            "textures": make_woven_fabric_textures((42, 38, 36), weave_scale=38, roughness_base=0.86, seed=101),
            "roughness": 0.86,
            "metallic": 0.0,
        },
        "cashmere_lapel": {
            "textures": make_woven_fabric_textures((32, 29, 27), weave_scale=42, roughness_base=0.82, seed=102),
            "roughness": 0.82,
            "metallic": 0.0,
        },
        "champagne_silk": {
            "textures": make_woven_fabric_textures((214, 196, 172), weave_scale=54, roughness_base=0.36, seed=103),
            "roughness": 0.36,
            "metallic": 0.05,
        },
        "obsidian_leather": {
            "color": [0.11, 0.10, 0.10, 1.0],
            "roughness": 0.36,
            "metallic": 0.06,
        },
        "sculpt_stone": {
            "textures": make_travertine_textures(seed=104),
            "roughness": 0.46,
            "metallic": 0.0,
        },
        "brass": {
            "color": [0.80, 0.67, 0.45, 1.0],
            "roughness": 0.22,
            "metallic": 0.94,
        },
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 2. COUTURE MANNEQUIN COAT (Re-sculpted with true tailored proportions!)
# ---------------------------------------------------------------------------

def build_couture_mannequin_coat() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """
    Anatomically accurate tailored camel-wool atelier trench overcoat on a linen dressmaker form.
    Fixes shoulder proportions, smooth collar drape, belted waist, and tailored sleeves.
    """
    parts = build_mannequin_stand(stand_height=0.80)

    # Sculpted Linen Neck + Turned Brass Finial
    neck_profile = [
        (0.056, 1.46),
        (0.050, 1.52),
        (0.052, 1.58),
        (0.044, 1.60),
        (0.001, 1.605),
    ]
    parts.append(make_lathe(neck_profile, "linen_form", segments=40))
    finial_profile = [
        (0.001, 1.60),
        (0.038, 1.605),
        (0.026, 1.63),
        (0.036, 1.66),
        (0.020, 1.69),
        (0.001, 1.70),
    ]
    parts.append(make_lathe(finial_profile, "brass", segments=36))

    # Tailored Wool Overcoat Body (y = 0.46 .. 1.49)
    ny, nx = 64, 84
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.46 + V * 1.03

    rx = _interp_profile(v, [
        (0.00, 0.255),
        (0.30, 0.210),
        (0.48, 0.175),
        (0.60, 0.130),
        (0.78, 0.176),
        (0.89, 0.198),  # crisp tailored 39.6cm shoulder span!
        (0.96, 0.140),
        (1.00, 0.066),
    ])[:, None]
    rz = _interp_profile(v, [
        (0.00, 0.205),
        (0.30, 0.165),
        (0.48, 0.134),
        (0.60, 0.098),
        (0.78, 0.128),
        (0.89, 0.106),
        (0.96, 0.084),
        (1.00, 0.062),
    ])[:, None]

    fold_env = np.clip((0.58 - V) / 0.58, 0.0, 1.0) ** 1.35
    folds = (
        0.018 * np.sin(7.0 * T + 0.35 * V)
        + 0.011 * np.sin(11.0 * T - 0.8 * V + 1.0)
        + 0.006 * np.cos(15.0 * T)
    ) * fold_env
    front_dist = np.abs(((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi)
    front_part = -0.013 * np.exp(-(front_dist / 0.08) ** 2) * (1.0 - 0.45 * V)

    X = (rx + folds) * np.cos(T)
    Z = (rz + folds * 0.85 + front_part) * np.sin(T)
    Y = Y - 0.022 * (np.cos(T) ** 2) * np.clip((V - 0.86) / 0.14, 0.0, 1.0)
    Y = Y + 0.012 * np.sin(6.0 * T) * (1.0 - V) ** 2.2
    parts.append(make_grid_surface(X, Y, Z, "wool_coat", u_repeat=3.0, v_repeat=3.0))

    # Notched Folded Lapels
    for side in (-1.0, 1.0):
        s_u = np.linspace(0.0, 1.0, 26)
        s_w = np.linspace(0.0, 1.0, 10)
        SU, SW = np.meshgrid(s_u, s_w, indexing="ij")
        ang = math.pi * (0.5 - side * (0.94 - 0.84 * SU))
        rad_base = 0.075 + 0.065 * np.sin(SU * math.pi * 0.85)
        lapel_w = (0.038 + 0.028 * np.sin(SU * math.pi)) * SW
        lx = (rad_base + lapel_w * 0.65) * np.cos(ang) + side * 0.014 * SU
        lz = (rad_base * 0.72 + lapel_w * 0.52) * np.sin(ang) + 0.034 * SU + 0.012 * SW
        ly = 1.49 - 0.32 * (SU ** 1.3) + 0.02 * np.sin(SW * math.pi) * (1.0 - SU * 0.5)
        parts.append(make_grid_surface(lx, ly, lz, "wool_lapel", u_repeat=1.5, v_repeat=1.5))

    # Natural Tailored Sleeves
    parts.extend(
        build_tailored_sleeves(
            shoulder_x=0.184,
            shoulder_y=1.40,
            length=0.52,
            r_top=0.054,
            r_cuff=0.038,
            material_name="wool_coat",
            pose_flare=0.036,
        )
    )

    # Waist Belt & Double-Breasted Horn Buttons
    bv = np.linspace(0.0, 1.0, 12)
    bt = np.linspace(0.0, 2.0 * math.pi, 64)
    BV, BT = np.meshgrid(bv, bt, indexing="ij")
    parts.append(
        make_grid_surface(
            0.136 * np.cos(BT),
            1.078 + (BV - 0.5) * 0.048,
            0.104 * np.sin(BT),
            "belt_leather",
            u_repeat=4.0,
            v_repeat=1.0,
        )
    )
    buckle = make_beveled_slab(0.054, 0.056, 0.014, 0.005, "brass", corner_segs=6)
    parts.append(transform_mesh(buckle, translate=(0.0, 1.050, 0.106)))

    for side_x in (-0.034, 0.034):
        for idx_b in range(3):
            btn = make_lathe(
                [(0.001, 0.0), (0.011, 0.0), (0.011, 0.004), (0.008, 0.006), (0.001, 0.006)],
                "brass",
                segments=18,
            )
            parts.append(
                transform_mesh(
                    btn,
                    translate=(side_x, 1.24 - idx_b * 0.11, 0.122 - idx_b * 0.006),
                    rotate_xyz=(math.pi * 0.48, 0.0, 0.0),
                )
            )

    materials = {
        "wool_coat": {
            "textures": make_woven_fabric_textures((176, 145, 114), weave_scale=36, roughness_base=0.86, seed=11),
            "roughness": 0.88,
            "metallic": 0.0,
        },
        "wool_lapel": {
            "textures": make_woven_fabric_textures((156, 126, 98), weave_scale=38, roughness_base=0.84, seed=12),
            "roughness": 0.85,
            "metallic": 0.0,
        },
        "belt_leather": {"color": [0.22, 0.15, 0.11, 1.0], "roughness": 0.40, "metallic": 0.04},
        "linen_form": {
            "textures": make_woven_fabric_textures((226, 218, 204), weave_scale=42, roughness_base=0.92, seed=15),
            "roughness": 0.92,
            "metallic": 0.0,
        },
        "brass": {"color": [0.78, 0.65, 0.44, 1.0], "roughness": 0.24, "metallic": 0.92},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 3. COUTURE MANNEQUIN DRESS (Sculpted Draped Silk Evening Gown)
# ---------------------------------------------------------------------------

def build_couture_mannequin_dress() -> Tuple[List[MeshPart], Dict[str, dict]]:
    parts = build_mannequin_stand(stand_height=0.76)

    # Sculpted Collarbone & Neck Linen Bust Form
    bust_profile = [
        (0.140, 1.34),
        (0.150, 1.40),
        (0.112, 1.46),
        (0.056, 1.49),
        (0.049, 1.55),
        (0.052, 1.60),
        (0.001, 1.61),
    ]
    parts.append(make_lathe(bust_profile, "linen_form", segments=44, rx_scale=1.04, rz_scale=0.72))
    finial = make_lathe(
        [(0.001, 1.61), (0.036, 1.615), (0.024, 1.645), (0.032, 1.675), (0.001, 1.695)],
        "brass",
        segments=32,
    )
    parts.append(finial)

    # Bias-Cut Draped Silk Evening Gown (y = 0.24 .. 1.42)
    ny, nx = 76, 96
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.24 + V * 1.18

    rx = _interp_profile(v, [
        (0.00, 0.34),
        (0.25, 0.25),
        (0.50, 0.185),
        (0.68, 0.118),  # sculpted waist
        (0.86, 0.168),  # fitted bustier
        (1.00, 0.148),
    ])[:, None]
    rz = _interp_profile(v, [
        (0.00, 0.30),
        (0.25, 0.22),
        (0.50, 0.155),
        (0.68, 0.092),
        (0.86, 0.132),
        (1.00, 0.110),
    ])[:, None]

    pleat_env = np.clip((0.66 - V) / 0.66, 0.0, 1.0) ** 1.15
    pleats = (
        0.026 * np.sin(10.0 * T + 0.35 * np.sin(V * math.pi))
        + 0.013 * np.cos(16.0 * T - 0.7 * V)
        + 0.006 * np.sin(24.0 * T)
    ) * pleat_env

    # Sculpted sweetheart bustier neckline dip
    front_bump = np.exp(-(((T - math.pi * 0.5 + math.pi) % (2 * math.pi) - math.pi) / 0.52) ** 2)
    Y = Y - 0.048 * front_bump * np.clip((V - 0.88) / 0.12, 0.0, 1.0)
    Y = Y + 0.018 * np.sin(10.0 * T) * (1.0 - V) ** 2.4

    X = (rx + pleats) * np.cos(T)
    Z = (rz + pleats * 0.92) * np.sin(T)
    parts.append(make_grid_surface(X, Y, Z, "silk_dress", u_repeat=4.0, v_repeat=3.0))

    # Silk Waist Sash Ribbon
    sv = np.linspace(0.0, 1.0, 10)
    st = np.linspace(0.0, 2.0 * math.pi, 64)
    SV, ST = np.meshgrid(sv, st, indexing="ij")
    parts.append(
        make_grid_surface(
            0.124 * np.cos(ST),
            1.04 + (SV - 0.5) * 0.048,
            0.098 * np.sin(ST),
            "silk_sash",
            u_repeat=3.0,
            v_repeat=1.0,
        )
    )

    materials = {
        "silk_dress": {
            "textures": make_woven_fabric_textures((218, 206, 190), weave_scale=54, roughness_base=0.38, seed=21),
            "roughness": 0.40,
            "metallic": 0.05,
        },
        "silk_sash": {
            "textures": make_woven_fabric_textures((146, 110, 82), weave_scale=54, roughness_base=0.34, seed=22),
            "roughness": 0.35,
            "metallic": 0.06,
        },
        "linen_form": {
            "textures": make_woven_fabric_textures((228, 220, 208), weave_scale=44, roughness_base=0.90, seed=15),
            "roughness": 0.90,
            "metallic": 0.0,
        },
        "brass": {"color": [0.79, 0.66, 0.45, 1.0], "roughness": 0.24, "metallic": 0.92},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 4. CONTEMPORARY TAILORED BLAZER & TROUSER SILHOUETTE (New Collection Look)
# ---------------------------------------------------------------------------

def build_couture_mannequin_street() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """Contemporary structured boxy obsidian wool blazer over ivory knit & wide-leg trousers."""
    parts = build_mannequin_stand(stand_height=0.78, metal_mat="smoked_bronze")
    parts.extend(build_sculpted_gallery_head(neck_base_y=1.46, mat_name="matte_obsidian"))

    # Structured wide-leg tailored trousers (2 draped trouser legs)
    for side in (-1.0, 1.0):
        ny, nx = 32, 36
        v = np.linspace(0.0, 1.0, ny)
        t = np.linspace(0.0, 2.0 * math.pi, nx)
        V, T = np.meshgrid(v, t, indexing="ij")
        Y = 0.26 + V * 0.72
        r_leg = 0.095 - 0.015 * V + 0.008 * np.sin(5.0 * T) * (1.0 - V)
        cx = side * (0.088 - 0.012 * V)
        X = cx + r_leg * np.cos(T) * 0.92
        Z = r_leg * np.sin(T) * 1.04
        parts.append(make_grid_surface(X, Y, Z, "trouser_slate", u_repeat=2.0, v_repeat=2.5))

    # Structured Boxy Oversized Architectural Blazer (y = 0.78 .. 1.48)
    ny, nx = 48, 72
    v = np.linspace(0.0, 1.0, ny)
    t = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, t, indexing="ij")
    Y = 0.78 + V * 0.70

    rx = _interp_profile(v, [
        (0.00, 0.205),
        (0.35, 0.190),
        (0.65, 0.195),
        (0.88, 0.218),  # crisp architectural structured blazer shoulders
        (0.96, 0.152),
        (1.00, 0.072),
    ])[:, None]
    rz = _interp_profile(v, [
        (0.00, 0.145),
        (0.35, 0.132),
        (0.65, 0.138),
        (0.88, 0.118),
        (0.96, 0.090),
        (1.00, 0.068),
    ])[:, None]

    fold = 0.009 * np.sin(6.0 * T + 0.4 * V) * (1.0 - V)
    front_dist = np.abs(((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi)
    slit = -0.015 * np.exp(-(front_dist / 0.09) ** 2)

    X = (rx + fold) * np.cos(T)
    Z = (rz + fold * 0.8 + slit) * np.sin(T)
    Y = Y - 0.018 * (np.cos(T) ** 2) * np.clip((V - 0.86) / 0.14, 0.0, 1.0)
    parts.append(make_grid_surface(X, Y, Z, "blazer_charcoal", u_repeat=3.0, v_repeat=2.5))

    # Inner ivory turtleneck peek at chest V
    turtle = make_lathe(
        [(0.068, 1.30), (0.072, 1.42), (0.058, 1.49), (0.055, 1.54)],
        "ivory_knit",
        segments=32,
    )
    parts.append(turtle)

    parts.extend(
        build_tailored_sleeves(
            shoulder_x=0.202,
            shoulder_y=1.41,
            length=0.54,
            r_top=0.060,
            r_cuff=0.046,
            material_name="blazer_charcoal",
            pose_flare=0.038,
        )
    )

    materials = {
        "blazer_charcoal": {
            "textures": make_woven_fabric_textures((46, 45, 44), weave_scale=36, roughness_base=0.84, seed=131),
            "roughness": 0.84,
            "metallic": 0.0,
        },
        "trouser_slate": {
            "textures": make_woven_fabric_textures((72, 68, 64), weave_scale=40, roughness_base=0.82, seed=132),
            "roughness": 0.82,
            "metallic": 0.0,
        },
        "ivory_knit": {
            "textures": make_woven_fabric_textures((232, 226, 214), weave_scale=32, roughness_base=0.92, seed=133),
            "roughness": 0.92,
            "metallic": 0.0,
        },
        "matte_obsidian": {"color": [0.16, 0.15, 0.15, 1.0], "roughness": 0.55, "metallic": 0.04},
        "smoked_bronze": {"color": [0.46, 0.39, 0.31, 1.0], "roughness": 0.28, "metallic": 0.90},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 5. LUXURY BOUTIQUE GARMENT RACK (7 Sculpted Hanging Garments)
# ---------------------------------------------------------------------------

def build_hanging_garment(
    x_pos: float,
    rail_y: float,
    length: float,
    width: float,
    material_name: str,
    seed: int,
) -> List[MeshPart]:
    parts: List[MeshPart] = []

    t_hook = np.linspace(0.0, 1.0, 12)
    ang = t_hook * math.pi * 1.45 - math.pi * 0.2
    hook_pts = np.stack([
        np.full_like(t_hook, x_pos),
        rail_y + 0.022 * np.sin(ang),
        0.022 * np.cos(ang),
    ], axis=-1)
    parts.append(make_tube_along_curve(hook_pts, 0.004, "brass", radial_segments=8))

    t_h = np.linspace(-1.0, 1.0, 18)
    hanger_pts = np.stack([
        np.full_like(t_h, x_pos),
        rail_y - 0.055 - 0.048 * (t_h ** 2),
        t_h * (width * 0.5),
    ], axis=-1)
    parts.append(make_tube_along_curve(hanger_pts, 0.009, "walnut", radial_segments=10))

    ny, nx = 28, 36
    v = np.linspace(0.0, 1.0, ny)
    u = np.linspace(0.0, 2.0 * math.pi, nx)
    V, U = np.meshgrid(v, u, indexing="ij")

    shoulder_y = rail_y - 0.068
    Y = shoulder_y - (1.0 - V) * length

    half_z = (width * 0.5) * (0.98 + 0.13 * (1.0 - V))
    half_x = 0.042 * (0.72 + 0.42 * (1.0 - V))
    fold = (0.011 * np.sin(5.0 * U + seed) + 0.006 * np.cos(8.0 * U - V * 2.0)) * (1.0 - V) ** 1.1

    X = x_pos + (half_x + fold) * np.cos(U)
    Z = (half_z + fold * 0.6) * np.sin(U)
    Y = Y - 0.042 * (np.sin(U) ** 2) * (V ** 1.8)
    parts.append(make_grid_surface(X, Y, Z, material_name, u_repeat=2.0, v_repeat=2.5))
    return parts


def build_boutique_garment_rack() -> Tuple[List[MeshPart], Dict[str, dict]]:
    parts: List[MeshPart] = []
    base = make_beveled_slab(2.10, 0.095, 0.56, 0.04, "travertine", corner_segs=8)
    parts.append(base)

    # Recessed brass perimeter trim on plinth
    trim = make_beveled_slab(2.04, 0.018, 0.50, 0.03, "brass", corner_segs=8)
    parts.append(transform_mesh(trim, translate=(0.0, 0.092, 0.0)))

    frame_pts = []
    for y in np.linspace(0.095, 1.56, 10):
        frame_pts.append([-0.92, y, 0.0])
    for a in np.linspace(math.pi, math.pi * 0.5, 10):
        frame_pts.append([-0.78 + 0.14 * math.cos(a), 1.56 + 0.14 * math.sin(a), 0.0])
    for x in np.linspace(-0.78, 0.78, 12):
        frame_pts.append([x, 1.70, 0.0])
    for a in np.linspace(math.pi * 0.5, 0.0, 10):
        frame_pts.append([0.78 + 0.14 * math.cos(a), 1.56 + 0.14 * math.sin(a), 0.0])
    for y in np.linspace(1.56, 0.095, 10):
        frame_pts.append([0.92, y, 0.0])
    parts.append(make_tube_along_curve(np.array(frame_pts), 0.016, "brass", radial_segments=18))

    for sx in (-0.92, 0.92):
        collar = make_lathe(
            [(0.016, 0.095), (0.038, 0.095), (0.036, 0.122), (0.022, 0.138), (0.016, 0.138)],
            "brass",
            segments=24,
        )
        parts.append(transform_mesh(collar, translate=(sx, 0.0, 0.0)))

    garments_spec = [
        (-0.66, 0.98, 0.44, "garment_obsidian", 1),
        (-0.44, 0.80, 0.42, "garment_ivory", 2),
        (-0.22, 1.06, 0.45, "garment_camel", 3),
        (0.00, 0.86, 0.42, "garment_espresso", 4),
        (0.22, 0.96, 0.44, "garment_stone", 5),
        (0.44, 0.82, 0.42, "garment_ivory", 6),
        (0.66, 1.02, 0.45, "garment_obsidian", 7),
    ]
    for gx, glen, gwid, gmat, gseed in garments_spec:
        parts.extend(build_hanging_garment(gx, 1.70, glen, gwid, gmat, gseed))

    materials = {
        "travertine": {"textures": make_travertine_textures(seed=41), "roughness": 0.52, "metallic": 0.0},
        "walnut": {"textures": make_walnut_textures(seed=42), "roughness": 0.42, "metallic": 0.0},
        "brass": {"color": [0.79, 0.66, 0.45, 1.0], "roughness": 0.22, "metallic": 0.93},
        "garment_obsidian": {
            "textures": make_woven_fabric_textures((34, 33, 32), weave_scale=32, roughness_base=0.88, seed=51),
            "roughness": 0.88,
            "metallic": 0.0,
        },
        "garment_ivory": {
            "textures": make_woven_fabric_textures((234, 226, 212), weave_scale=38, roughness_base=0.76, seed=52),
            "roughness": 0.76,
            "metallic": 0.0,
        },
        "garment_camel": {
            "textures": make_woven_fabric_textures((178, 146, 112), weave_scale=34, roughness_base=0.86, seed=53),
            "roughness": 0.86,
            "metallic": 0.0,
        },
        "garment_espresso": {
            "textures": make_woven_fabric_textures((78, 58, 46), weave_scale=36, roughness_base=0.84, seed=54),
            "roughness": 0.84,
            "metallic": 0.0,
        },
        "garment_stone": {
            "textures": make_woven_fabric_textures((168, 160, 150), weave_scale=34, roughness_base=0.85, seed=55),
            "roughness": 0.85,
            "metallic": 0.0,
        },
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 6. ARCHED ATELIER MIRROR
# ---------------------------------------------------------------------------

def build_arched_atelier_mirror() -> Tuple[List[MeshPart], Dict[str, dict]]:
    parts: List[MeshPart] = []
    half_w = 0.52
    straight_h = 1.78
    arch_r = half_w

    pts = []
    for x in np.linspace(-half_w, half_w, 8):
        pts.append([x, 0.025, 0.0])
    for y in np.linspace(0.025, straight_h, 14):
        pts.append([half_w, y, 0.0])
    for a in np.linspace(0.0, math.pi, 28):
        pts.append([arch_r * math.cos(a), straight_h + arch_r * math.sin(a), 0.0])
    for y in np.linspace(straight_h, 0.025, 14):
        pts.append([-half_w, y, 0.0])
    pts.append([-half_w, 0.025, 0.0])
    parts.append(make_tube_along_curve(np.array(pts), 0.030, "brass", radial_segments=18))

    # Inner mirror glass
    ny, nx = 24, 24
    v = np.linspace(0.0, 1.0, ny)
    u = np.linspace(-1.0, 1.0, nx)
    V, U = np.meshgrid(v, u, indexing="ij")
    max_y = straight_h + np.sqrt(np.clip(1.0 - U * U, 0.0, 1.0)) * (arch_r - 0.016)
    X = U * (half_w - 0.016)
    Y = 0.035 + V * (max_y - 0.035)
    parts.append(make_grid_surface(X, Y, np.full_like(X, 0.014), "mirror_glass", 1.0, 1.0, flip_winding=True))
    parts.append(make_grid_surface(X, Y, np.full_like(X, -0.014), "walnut", 1.0, 2.0, flip_winding=False))

    easel_pts = np.array([
        [-0.26, 0.02, -0.36],
        [-0.20, 1.02, -0.02],
        [0.20, 1.02, -0.02],
        [0.26, 0.02, -0.36],
    ])
    parts.append(make_tube_along_curve(easel_pts, 0.013, "brass", radial_segments=12))
    parts = [transform_mesh(p, rotate_xyz=(-0.08, 0.0, 0.0)) for p in parts]

    materials = {
        "brass": {"color": [0.80, 0.67, 0.45, 1.0], "roughness": 0.20, "metallic": 0.94},
        "mirror_glass": {"color": [0.92, 0.93, 0.96, 1.0], "roughness": 0.035, "metallic": 0.97},
        "walnut": {"textures": make_walnut_textures(seed=61), "roughness": 0.46, "metallic": 0.0},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 7. FLUTED TRAVERTINE DISPLAY TABLE (with Folded Cashmere & Structured Tote)
# ---------------------------------------------------------------------------

def build_travertine_display_table() -> Tuple[List[MeshPart], Dict[str, dict]]:
    parts: List[MeshPart] = []
    for sx in (-0.60, 0.60):
        ny, nx = 24, 72
        y_vals = np.linspace(0.0, 0.74, ny)
        thetas = np.linspace(0.0, 2.0 * math.pi, nx)
        Y, T = np.meshgrid(y_vals, thetas, indexing="ij")
        flute_env = np.clip(np.sin(np.pi * (Y / 0.74)), 0.0, 1.0) ** 0.35
        r = 0.175 + 0.012 * np.cos(18.0 * T) * flute_env
        parts.append(make_grid_surface(sx + r * np.cos(T), Y, r * np.sin(T), "travertine", 3.0, 2.0))

        ring = make_lathe([(0.175, 0.0), (0.192, 0.0), (0.192, 0.028), (0.175, 0.028)], "brass", segments=48)
        parts.append(transform_mesh(ring, translate=(sx, 0.0, 0.0)))

    top = make_beveled_slab(1.88, 0.08, 0.80, 0.055, "travertine", corner_segs=10)
    parts.append(transform_mesh(top, translate=(0.0, 0.74, 0.0)))

    # Folded cashmere stack
    stack_specs = [
        (-0.50, 0.820, 0.02, 0.36, 0.048, 0.28, 0.04, "knit_cream"),
        (-0.49, 0.867, 0.01, 0.34, 0.046, 0.27, -0.05, "knit_taupe"),
        (-0.50, 0.912, 0.02, 0.32, 0.044, 0.26, 0.03, "knit_charcoal"),
    ]
    for fx, fy, fz, fw, fh, fd, rot_y, fmat in stack_specs:
        folded = make_beveled_slab(fw, fh, fd, 0.018, fmat, corner_segs=6)
        parts.append(transform_mesh(folded, translate=(fx, fy, fz), rotate_xyz=(0.0, rot_y, 0.0)))

    # Sculpted luxury leather handbag on right display tray
    tray = make_beveled_slab(0.48, 0.022, 0.36, 0.015, "walnut", corner_segs=8)
    parts.append(transform_mesh(tray, translate=(0.48, 0.820, 0.02), rotate_xyz=(0.0, -0.10, 0.0)))
    bag = build_sculpted_handbag("leather_espresso", "brass")
    parts.extend([transform_mesh(b, translate=(0.48, 0.842, 0.02), rotate_xyz=(0.0, -0.22, 0.0)) for b in bag])

    # Sculptural matte ceramic atelier vessel center-rear
    vessel_profile = [
        (0.001, 0.0), (0.072, 0.0), (0.114, 0.06), (0.122, 0.125),
        (0.088, 0.19), (0.056, 0.235), (0.064, 0.255), (0.054, 0.258),
        (0.044, 0.21), (0.001, 0.175),
    ]
    vessel = make_lathe(vessel_profile, "ceramic", segments=48)
    parts.append(transform_mesh(vessel, translate=(0.02, 0.820, -0.14)))

    materials = {
        "travertine": {"textures": make_travertine_textures(seed=71), "roughness": 0.52, "metallic": 0.0},
        "walnut": {"textures": make_walnut_textures(seed=72), "roughness": 0.40, "metallic": 0.0},
        "brass": {"color": [0.79, 0.66, 0.45, 1.0], "roughness": 0.23, "metallic": 0.92},
        "ceramic": {"color": [0.89, 0.86, 0.81, 1.0], "roughness": 0.58, "metallic": 0.0},
        "leather_espresso": {"color": [0.19, 0.13, 0.10, 1.0], "roughness": 0.38, "metallic": 0.05},
        "knit_cream": {
            "textures": make_woven_fabric_textures((232, 224, 210), weave_scale=28, roughness_base=0.92, seed=73),
            "roughness": 0.92, "metallic": 0.0,
        },
        "knit_taupe": {
            "textures": make_woven_fabric_textures((172, 156, 138), weave_scale=28, roughness_base=0.92, seed=74),
            "roughness": 0.92, "metallic": 0.0,
        },
        "knit_charcoal": {
            "textures": make_woven_fabric_textures((54, 52, 50), weave_scale=28, roughness_base=0.92, seed=75),
            "roughness": 0.92, "metallic": 0.0,
        },
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 8. BOUTIQUE WALNUT & BRASS VITRINE SHELVING UNIT (with Handbags & Knitwear)
# ---------------------------------------------------------------------------

def build_boutique_shelving_unit() -> Tuple[List[MeshPart], Dict[str, dict]]:
    parts: List[MeshPart] = []
    for sx in (-0.88, 0.88):
        for sz in (-0.20, 0.20):
            pts = np.array([[sx, 0.0, sz], [sx, 2.38, sz]])
            parts.append(make_tube_along_curve(pts, 0.014, "brass", radial_segments=14))

    base = make_beveled_slab(1.86, 0.09, 0.46, 0.025, "travertine", corner_segs=6)
    parts.append(base)

    shelf_ys = [0.60, 1.16, 1.72, 2.28]
    for sy in shelf_ys:
        shelf = make_beveled_slab(1.84, 0.038, 0.44, 0.014, "walnut", corner_segs=6)
        parts.append(transform_mesh(shelf, translate=(0.0, sy, 0.0)))

    # Shelf 1 & 3: folded garments + hatboxes
    for idx_s, sy in enumerate([0.638, 1.758]):
        for k in range(2):
            parcel = make_beveled_slab(0.34, 0.048, 0.24, 0.016, "linen_parcel" if (idx_s + k) % 2 == 0 else "camel_parcel", corner_segs=6)
            parts.append(
                transform_mesh(parcel, translate=(-0.48 + idx_s * 0.08, sy + k * 0.047, 0.0), rotate_xyz=(0.0, 0.04 * (k - 0.5), 0.0))
            )
        hb_profile = [
            (0.001, 0.0), (0.145, 0.0), (0.145, 0.15), (0.153, 0.153),
            (0.153, 0.195), (0.146, 0.199), (0.001, 0.199),
        ]
        hatbox = make_lathe(hb_profile, "hatbox_leather", segments=36)
        parts.append(transform_mesh(hatbox, translate=(0.46 - idx_s * 0.12, sy, 0.0)))

    # Shelf 2 (eye level): 2 sculpted luxury handbags
    for bx, rot_y, bmat in [(-0.36, 0.14, "hatbox_leather"), (0.36, -0.18, "camel_leather")]:
        bag = build_sculpted_handbag(bmat, "brass")
        parts.extend([transform_mesh(b, translate=(bx, 1.198, 0.0), rotate_xyz=(0.0, rot_y, 0.0)) for b in bag])

    materials = {
        "travertine": {"textures": make_travertine_textures(seed=81), "roughness": 0.52, "metallic": 0.0},
        "walnut": {"textures": make_walnut_textures(seed=82), "roughness": 0.40, "metallic": 0.0},
        "brass": {"color": [0.79, 0.66, 0.45, 1.0], "roughness": 0.23, "metallic": 0.92},
        "linen_parcel": {
            "textures": make_woven_fabric_textures((228, 220, 208), weave_scale=30, roughness_base=0.90, seed=83),
            "roughness": 0.90, "metallic": 0.0,
        },
        "camel_parcel": {
            "textures": make_woven_fabric_textures((172, 140, 108), weave_scale=30, roughness_base=0.90, seed=84),
            "roughness": 0.90, "metallic": 0.0,
        },
        "hatbox_leather": {"color": [0.18, 0.14, 0.12, 1.0], "roughness": 0.42, "metallic": 0.04},
        "camel_leather": {"color": [0.58, 0.42, 0.28, 1.0], "roughness": 0.42, "metallic": 0.04},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 9. CURVED BOUCLÉ ATELIER LOUNGE SOFA (Parisian Flagship Salon Banquette)
# ---------------------------------------------------------------------------

def build_atelier_lounge_sofa() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """Curved sculptural ivory bouclé gallery banquette on a smoked-walnut plinth."""
    parts: List[MeshPart] = []

    # Curved seat & plinth along a gentle 50-degree arc (radius = 2.6m)
    arc_r = 2.6
    angles = np.linspace(-0.42, 0.42, 36)

    def make_curved_cushion(r_inner: float, r_outer: float, y0: float, y1: float, mat: str, bevel_r: float = 0.07) -> MeshPart:
        # Cross-section loop around rounded rectangle in (dr, dy)
        prof_pts = []
        hw = (r_outer - r_inner) * 0.5
        hh = (y1 - y0) * 0.5
        rc = (r_inner + r_outer) * 0.5
        yc = (y0 + y1) * 0.5
        bv = min(bevel_r, hw * 0.45, hh * 0.45)
        corners = [
            (hw - bv, hh - bv, 0.0, math.pi * 0.5),
            (-hw + bv, hh - bv, math.pi * 0.5, math.pi),
            (-hw + bv, -hh + bv, math.pi, math.pi * 1.5),
            (hw - bv, -hh + bv, math.pi * 1.5, math.pi * 2.0),
        ]
        for cr, cy, a0, a1 in corners:
            for k in range(5):
                a = a0 + (a1 - a0) * (k / 5.0)
                prof_pts.append((rc + cr + math.cos(a) * bv, yc + cy + math.sin(a) * bv))
        prof_pts.append(prof_pts[0])

        ny = len(angles)
        nx = len(prof_pts)
        X = np.zeros((ny, nx), dtype=np.float32)
        Y = np.zeros((ny, nx), dtype=np.float32)
        Z = np.zeros((ny, nx), dtype=np.float32)
        for j, a in enumerate(angles):
            # Taper endpoints softly into rounded bolster caps
            end_s = math.sin(math.pi * (j / (ny - 1))) ** 0.16 if 0 < j < ny - 1 else 0.05
            for i, (rr, yy) in enumerate(prof_pts):
                r_adj = rc + (rr - rc) * end_s
                y_adj = yc + (yy - yc) * end_s
                X[j, i] = r_adj * math.sin(a)
                Z[j, i] = r_adj * math.cos(a) - arc_r
                Y[j, i] = y_adj
        return make_grid_surface(X, Y, Z, mat, u_repeat=3.0, v_repeat=5.0)

    # Smoked walnut recessed base plinth
    parts.append(make_curved_cushion(arc_r - 0.36, arc_r + 0.36, 0.0, 0.11, "walnut", bevel_r=0.02))
    # Plush ivory bouclé seat cushion
    parts.append(make_curved_cushion(arc_r - 0.42, arc_r + 0.42, 0.10, 0.42, "boucle_ivory", bevel_r=0.09))
    # Curved wrap-around sculptural backrest
    parts.append(make_curved_cushion(arc_r - 0.44, arc_r - 0.16, 0.34, 0.78, "boucle_ivory", bevel_r=0.10))

    materials = {
        "boucle_ivory": {"textures": make_boucle_textures((235, 228, 217), seed=91), "roughness": 0.94, "metallic": 0.0},
        "walnut": {"textures": make_walnut_textures(seed=92), "roughness": 0.42, "metallic": 0.0},
    }
    return parts, materials


# ---------------------------------------------------------------------------
# 10. SCULPTURAL ARCHITECTURAL BRASS & ALABASTER CHANDELIER
# ---------------------------------------------------------------------------

def build_sculptural_chandelier() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """Minimalist luxury brushed-brass double-ring & warm alabaster diffuser suspension chandelier."""
    parts: List[MeshPart] = []

    # Ceiling canopy rose & vertical brass stem
    canopy = make_lathe([(0.001, 1.38), (0.14, 1.38), (0.14, 1.34), (0.04, 1.32), (0.015, 1.30), (0.015, 0.50)], "brass", segments=36)
    parts.append(canopy)

    # Lower primary sculptural ring (radius = 0.88m at y = 0.14m) + upper secondary ring (radius = 0.56m at y = 0.46m)
    for r_ring, y_ring in [(0.88, 0.14), (0.56, 0.46)]:
        thetas = np.linspace(0.0, 2.0 * math.pi, 72)
        ring_pts = np.stack([r_ring * np.cos(thetas), np.full_like(thetas, y_ring), r_ring * np.sin(thetas)], axis=-1)
        parts.append(make_tube_along_curve(ring_pts, 0.018, "brass", radial_segments=14))

        # Inner glowing warm alabaster diffuser band
        diff_pts = np.stack([(r_ring - 0.016) * np.cos(thetas), np.full_like(thetas, y_ring - 0.014), (r_ring - 0.016) * np.sin(thetas)], axis=-1)
        parts.append(make_tube_along_curve(diff_pts, 0.014, "alabaster_glow", radial_segments=12))

        # 3 slender suspension cables from canopy to ring
        for i in range(3):
            a = i * (2.0 * math.pi / 3.0) + (0.4 if r_ring < 0.7 else 0.0)
            c_pts = np.array([
                [0.06 * math.cos(a), 1.33, 0.06 * math.sin(a)],
                [r_ring * math.cos(a), y_ring + 0.01, r_ring * math.sin(a)],
            ])
            parts.append(make_tube_along_curve(c_pts, 0.0035, "brass", radial_segments=8))

    materials = {
        "brass": {"color": [0.82, 0.69, 0.46, 1.0], "roughness": 0.22, "metallic": 0.94},
        "alabaster_glow": {
            "color": [1.0, 0.96, 0.88, 1.0],
            "emissive": [0.95, 0.86, 0.72],
            "roughness": 0.35,
            "metallic": 0.0,
        },
    }
    return parts, materials


# ---------------------------------------------------------------------------
# Standards-Compliant Binary glTF 2.0 (.glb) Writer
# ---------------------------------------------------------------------------

def export_glb(filepath: str, parts: List[MeshPart], materials_spec: Dict[str, dict]) -> None:
    bin_chunks = bytearray()

    def append_bin(data: bytes, align: int = 4) -> Tuple[int, int]:
        while len(bin_chunks) % align != 0:
            bin_chunks.append(0)
        offset = len(bin_chunks)
        bin_chunks.extend(data)
        return offset, len(data)

    buffer_views = []
    accessors = []
    images = []
    textures = []
    samplers = [{"magFilter": 9729, "minFilter": 9987, "wrapS": 10497, "wrapT": 10497}]
    materials = []
    mat_name_to_idx: Dict[str, int] = {}

    def add_image_texture(img_data: bytes) -> int:
        offset, length = append_bin(img_data, align=4)
        bv_idx = len(buffer_views)
        buffer_views.append({"buffer": 0, "byteOffset": offset, "byteLength": length})
        img_idx = len(images)
        images.append({"bufferView": bv_idx, "mimeType": "image/jpeg"})
        tex_idx = len(textures)
        textures.append({"sampler": 0, "source": img_idx})
        return tex_idx

    for mat_name, spec in materials_spec.items():
        pbr: dict = {
            "metallicFactor": float(spec.get("metallic", 0.0)),
            "roughnessFactor": float(spec.get("roughness", 0.7)),
        }
        mat_obj: dict = {
            "name": mat_name,
            "pbrMetallicRoughness": pbr,
            "doubleSided": True,
        }
        if "color" in spec:
            pbr["baseColorFactor"] = spec["color"]
        if "emissive" in spec:
            mat_obj["emissiveFactor"] = spec["emissive"]
        if "textures" in spec:
            texs = spec["textures"]
            if "baseColor" in texs:
                pbr["baseColorTexture"] = {"index": add_image_texture(texs["baseColor"])}
            if "metallicRoughness" in texs:
                pbr["metallicRoughnessTexture"] = {"index": add_image_texture(texs["metallicRoughness"])}
            if "normal" in texs:
                mat_obj["normalTexture"] = {"index": add_image_texture(texs["normal"]), "scale": 0.85}

        mat_name_to_idx[mat_name] = len(materials)
        materials.append(mat_obj)

    grouped: Dict[str, List[MeshPart]] = {}
    for p in parts:
        grouped.setdefault(p.material_name, []).append(p)

    primitives = []
    for mat_name, plist in grouped.items():
        pos_list, norm_list, uv_list, idx_list = [], [], [], []
        v_offset = 0
        for p in plist:
            pos_list.append(p.positions)
            norm_list.append(p.normals)
            uv_list.append(p.uvs)
            idx_list.append(p.indices + v_offset)
            v_offset += len(p.positions)

        pos_arr = np.concatenate(pos_list, axis=0).astype("<f4")
        norm_arr = np.concatenate(norm_list, axis=0).astype("<f4")
        uv_arr = np.concatenate(uv_list, axis=0).astype("<f4")
        idx_arr = np.concatenate(idx_list, axis=0).astype("<u4")

        def add_accessor(arr: np.ndarray, comp_type: int, acc_type: str, target: int, compute_minmax: bool = False) -> int:
            raw = arr.tobytes()
            offset, length = append_bin(raw, align=4)
            bv_idx = len(buffer_views)
            buffer_views.append({
                "buffer": 0,
                "byteOffset": offset,
                "byteLength": length,
                "target": target,
            })
            acc: dict = {
                "bufferView": bv_idx,
                "componentType": comp_type,
                "count": int(arr.shape[0]),
                "type": acc_type,
            }
            if compute_minmax:
                acc["min"] = [float(v) for v in arr.min(axis=0)]
                acc["max"] = [float(v) for v in arr.max(axis=0)]
            acc_idx = len(accessors)
            accessors.append(acc)
            return acc_idx

        pos_acc = add_accessor(pos_arr, 5126, "VEC3", 34962, compute_minmax=True)
        norm_acc = add_accessor(norm_arr, 5126, "VEC3", 34962)
        uv_acc = add_accessor(uv_arr, 5126, "VEC2", 34962)
        idx_acc = add_accessor(idx_arr, 5125, "SCALAR", 34963)

        primitives.append({
            "attributes": {
                "POSITION": pos_acc,
                "NORMAL": norm_acc,
                "TEXCOORD_0": uv_acc,
            },
            "indices": idx_acc,
            "material": mat_name_to_idx[mat_name],
        })

    while len(bin_chunks) % 4 != 0:
        bin_chunks.append(0)

    gltf: dict = {
        "asset": {"version": "2.0", "generator": "Atelier 3D Sculptural Asset Pipeline v2"},
        "scene": 0,
        "scenes": [{"nodes": [0]}],
        "nodes": [{"mesh": 0, "name": os.path.splitext(os.path.basename(filepath))[0]}],
        "meshes": [{"primitives": primitives}],
        "materials": materials,
        "accessors": accessors,
        "bufferViews": buffer_views,
        "buffers": [{"byteLength": len(bin_chunks)}],
    }
    if images:
        gltf["images"] = images
        gltf["textures"] = textures
        gltf["samplers"] = samplers

    json_bytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
    while len(json_bytes) % 4 != 0:
        json_bytes += b" "

    total_length = 12 + 8 + len(json_bytes) + 8 + len(bin_chunks)
    header = struct.pack("<III", 0x46546C67, 2, total_length)
    json_header = struct.pack("<II", len(json_bytes), 0x4E4F534A)
    bin_header = struct.pack("<II", len(bin_chunks), 0x004E4942)

    os.makedirs(os.path.dirname(filepath), exist_ok=True)
    with open(filepath, "wb") as f:
        f.write(header)
        f.write(json_header)
        f.write(json_bytes)
        f.write(bin_header)
        f.write(bin_chunks)

    size_kb = os.path.getsize(filepath) / 1024.0
    print(f"Generated {os.path.basename(filepath)} ({size_kb:.1f} KB, {len(primitives)} material groups)")


# ---------------------------------------------------------------------------
# REALISTIC ANATOMICAL HUMAN FASHION MODEL BUILDERS (Campaign & Fashion Show)
# ---------------------------------------------------------------------------

def build_realistic_human_head(
    neck_base_y: float,
    skin_mat: str,
    hair_mat: str,
    hairstyle: str = "chignon",
    head_rot: Tuple[float, float, float] = (-0.04, 0.12, 0.02),
) -> List[MeshPart]:
    """
    Anatomically sculpted human fashion model neck, collarbone transition, facial planes
    (brow ridge, nose bridge, cheekbones, lips, chin, ears), and layered couture hairstyle.
    """
    parts: List[MeshPart] = []

    # Natural anatomical human neck + trapezius collarbone base (realistic ~9.5cm neck)
    neck_pts = [
        (0.095, neck_base_y - 0.03),
        (0.064, neck_base_y + 0.005),
        (0.050, neck_base_y + 0.038),
        (0.048, neck_base_y + 0.076),
        (0.052, neck_base_y + 0.102),
        (0.042, neck_base_y + 0.118),
    ]
    parts.append(make_lathe(neck_pts, skin_mat, segments=44, rx_scale=0.98, rz_scale=1.02))

    # High-resolution sculpted head mesh with realistic human proportions (+Z is forward face)
    ny, nx = 54, 68
    u = np.linspace(0.0, math.pi, ny)
    t = np.linspace(0.0, 2.0 * math.pi, nx)
    U, T = np.meshgrid(u, t, indexing="ij")
    sin_u = np.sin(U)
    cos_u = np.cos(U)

    # Angular distance from front centerline (T = pi/2 is +Z face)
    ang_front = ((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi

    # Realistic human cranium + tapered jawline & chin
    jaw_taper = np.where(cos_u < 0.0, 1.0 + 0.30 * cos_u + 0.07 * (cos_u ** 2), 1.0 + 0.09 * cos_u)
    rx = 0.079 * sin_u * jaw_taper
    rz = 0.093 * sin_u * (1.0 + 0.06 * np.cos(2.0 * ang_front))
    ry = 0.106 * cos_u

    # Facial feature sculpting on +Z surface
    front_gate = np.exp(-(ang_front / 0.95) ** 2)
    # Brow ridge
    brow = 0.0075 * np.exp(-((cos_u - 0.18) / 0.11) ** 2) * np.exp(-(ang_front / 0.52) ** 2)
    # Eye sockets (subtle anatomical orbital recession)
    eye_l = -0.009 * np.exp(-((cos_u - 0.05) / 0.085) ** 2) * np.exp(-((ang_front - 0.28) / 0.14) ** 2)
    eye_r = -0.009 * np.exp(-((cos_u - 0.05) / 0.085) ** 2) * np.exp(-((ang_front + 0.28) / 0.14) ** 2)
    # Nose bridge & tip
    nose = (
        0.0175
        * np.exp(-((cos_u + 0.08) / 0.15) ** 2)
        * np.exp(-(ang_front / 0.105) ** 2)
        * (0.65 + 0.55 * np.clip((-cos_u + 0.15) / 0.35, 0.0, 1.0))
    )
    # Sculpted cheekbones
    cheek_l = 0.007 * np.exp(-((cos_u + 0.10) / 0.14) ** 2) * np.exp(-((ang_front - 0.44) / 0.20) ** 2)
    cheek_r = 0.007 * np.exp(-((cos_u + 0.10) / 0.14) ** 2) * np.exp(-((ang_front + 0.44) / 0.20) ** 2)
    # Upper & lower lips
    lips = (
        0.009
        * np.exp(-((cos_u + 0.34) / 0.065) ** 2)
        * np.exp(-(ang_front / 0.22) ** 2)
        - 0.003 * np.exp(-((cos_u + 0.345) / 0.018) ** 2) * np.exp(-(ang_front / 0.20) ** 2)
    )
    # Chin projection
    chin = 0.009 * np.exp(-((cos_u + 0.62) / 0.14) ** 2) * np.exp(-(ang_front / 0.22) ** 2)

    radial_sculpt = (brow + eye_l + eye_r + nose + cheek_l + cheek_r + lips + chin) * front_gate

    X = (rx + radial_sculpt * 0.25) * np.cos(T)
    Y = ry
    Z = (rz + radial_sculpt) * np.sin(T) + 0.006 * sin_u

    head_parts: List[MeshPart] = [make_grid_surface(X, Y, Z, skin_mat, u_repeat=1.5, v_repeat=1.5)]

    # Sculpted ears on left/right sides
    for side in (-1.0, 1.0):
        ear_prof = [(0.001, -0.026), (0.012, -0.022), (0.016, 0.0), (0.015, 0.022), (0.001, 0.028)]
        ear = make_lathe(ear_prof, skin_mat, segments=16, rx_scale=0.45, rz_scale=1.0)
        head_parts.append(transform_mesh(ear, translate=(side * 0.073, -0.008, -0.006), rotate_xyz=(0.0, 0.0, side * -0.15)))

    # Layered couture hairstyle shell (full natural crown & temple framing)
    if hairstyle == "chignon":
        hy, hx = 38, 56
        hu = np.linspace(0.0, math.pi * 0.78, hy)
        ht = np.linspace(0.0, 2.0 * math.pi, hx)
        HU, HT = np.meshgrid(hu, ht, indexing="ij")
        h_ang = ((HT - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi
        forehead_cut = np.where((np.abs(h_ang) < 0.78) & (HU > 0.78), 0.78, HU)
        sin_h = np.sin(forehead_cut)
        cos_h = np.cos(forehead_cut)
        strands_wave = 0.0025 * np.sin(18.0 * HT)
        HX = (0.088 + strands_wave) * sin_h * np.cos(HT)
        HY = 0.116 * cos_h + 0.006
        HZ = (0.102 + strands_wave) * sin_h * np.sin(HT) - 0.006
        head_parts.append(make_grid_surface(HX, HY, HZ, hair_mat, u_repeat=3.0, v_repeat=2.0))
        bun_prof = [(0.001, -0.040), (0.048, -0.030), (0.060, 0.0), (0.048, 0.032), (0.001, 0.042)]
        bun = make_lathe(bun_prof, hair_mat, segments=32, rx_scale=1.10, rz_scale=0.88)
        head_parts.append(transform_mesh(bun, translate=(0.0, 0.012, -0.106)))
    elif hairstyle == "editorial_bob":
        hy, hx = 44, 58
        hu = np.linspace(0.0, math.pi * 0.92, hy)
        ht = np.linspace(0.0, 2.0 * math.pi, hx)
        HU, HT = np.meshgrid(hu, ht, indexing="ij")
        h_ang = ((HT - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi
        face_open = np.exp(-(h_ang / 0.56) ** 2) * np.clip((HU - 0.68) / 0.35, 0.0, 1.0)
        rad_expand = 1.0 + 0.22 * np.clip((HU - 0.85) / 1.4, 0.0, 1.0)
        wave = 0.004 * np.sin(14.0 * HT + 1.8 * HU)
        HX = (0.092 * rad_expand + wave) * np.sin(HU) * np.cos(HT)
        HY = 0.118 * np.cos(HU) - 0.048 * np.clip((HU - 1.25) / 1.5, 0.0, 1.0)
        HZ = (0.104 * rad_expand + wave) * np.sin(HU) * np.sin(HT) - 0.012 - 0.055 * face_open
        head_parts.append(make_grid_surface(HX, HY, HZ, hair_mat, u_repeat=3.0, v_repeat=2.0))
    else:
        hy, hx = 36, 52
        hu = np.linspace(0.0, math.pi * 0.68, hy)
        ht = np.linspace(0.0, 2.0 * math.pi, hx)
        HU, HT = np.meshgrid(hu, ht, indexing="ij")
        h_ang = ((HT - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi
        vol_top = 0.018 * np.exp(-(HU / 0.90) ** 2) * (1.0 + 0.25 * np.cos(h_ang))
        ridge = 0.004 * np.sin(16.0 * HT + 2.0 * HU)
        HX = (0.088 + vol_top * 0.5 + ridge) * np.sin(HU) * np.cos(HT)
        HY = (0.114 + vol_top) * np.cos(HU) + 0.008
        HZ = (0.102 + vol_top * 0.6 + ridge) * np.sin(HU) * np.sin(HT) - 0.004
        head_parts.append(make_grid_surface(HX, HY, HZ, hair_mat, u_repeat=3.0, v_repeat=2.0))

    for hp in head_parts:
        parts.append(
            transform_mesh(hp, translate=(0.0, neck_base_y + 0.168, 0.008), rotate_xyz=head_rot)
        )
    return parts


def build_posed_arm_and_hand(
    points: np.ndarray,
    radii: np.ndarray,
    arm_mat: str,
    skin_mat: str,
    sleeve_ratio: float = 0.92,
) -> List[MeshPart]:
    """
    Builds a naturally curved posed arm with a sculpted rounded deltoid/shoulder cap
    blending seamlessly into the torso (zero square shoulder gaps), transitioning cleanly
    into bare wrist, sculpted palm, thumb, and tapered fingers.
    """
    parts: List[MeshPart] = []
    pts = np.asarray(points, dtype=np.float64)
    rads = np.asarray(radii, dtype=np.float64)

    # Sculpted rounded deltoid / shoulder cap sealing the shoulder seam cleanly
    cap_mat = arm_mat if sleeve_ratio > 0.05 else skin_mat
    cap_r = float(rads[0]) * 1.04
    cap_u = np.linspace(0.0, math.pi, 18)
    cap_prof = [(max(0.001, cap_r * math.sin(a)), cap_r * math.cos(a)) for a in cap_u]
    shoulder_cap = make_lathe(cap_prof, cap_mat, segments=26, rx_scale=1.08, rz_scale=0.96)
    parts.append(transform_mesh(shoulder_cap, translate=(float(pts[0][0]), float(pts[0][1]), float(pts[0][2]))))

    # Smooth spline interpolation along the arm so elbows & sleeves curve naturally
    t_in = np.linspace(0.0, 1.0, len(pts))
    t_out = np.linspace(0.0, 1.0, 24)
    smooth_pts = np.stack([np.interp(t_out, t_in, pts[:, c]) for c in range(3)], axis=-1)
    # Apply gentle Gaussian-like smoothing on interior control points for organic elbow bend
    for _ in range(3):
        smooth_pts[1:-1] = 0.25 * smooth_pts[:-2] + 0.5 * smooth_pts[1:-1] + 0.25 * smooth_pts[2:]
    smooth_rads = np.interp(t_out, t_in, rads)

    split_idx = max(2, min(len(smooth_pts) - 2, int(len(smooth_pts) * sleeve_ratio)))

    if sleeve_ratio > 0.05:
        parts.append(
            make_tube_along_curve(
                smooth_pts[: split_idx + 1],
                float(smooth_rads[0]),
                arm_mat,
                radial_segments=26,
                radius_profile=smooth_rads[: split_idx + 1],
            )
        )
        parts.append(
            make_tube_along_curve(
                smooth_pts[split_idx:],
                float(smooth_rads[split_idx]),
                skin_mat,
                radial_segments=22,
                radius_profile=smooth_rads[split_idx:] * 0.78,
            )
        )
    else:
        parts.append(
            make_tube_along_curve(
                smooth_pts, float(smooth_rads[0]), skin_mat, radial_segments=26, radius_profile=smooth_rads
            )
        )

    # Sculpted palm & poised fingers extending smoothly along wrist tangent
    wrist = pts[-1]
    tangent = pts[-1] - pts[-2]
    tangent = tangent / (np.linalg.norm(tangent) + 1e-8)
    side_vec = np.cross(tangent, np.array([0.0, 0.0, 1.0]))
    if np.linalg.norm(side_vec) < 0.2:
        side_vec = np.cross(tangent, np.array([1.0, 0.0, 0.0]))
    side_vec /= np.linalg.norm(side_vec) + 1e-8
    normal_vec = np.cross(side_vec, tangent)

    palm_pts = np.array([wrist, wrist + tangent * 0.045, wrist + tangent * 0.088])
    parts.append(
        make_tube_along_curve(
            palm_pts, 0.028, skin_mat, radial_segments=16, radius_profile=np.array([0.024, 0.030, 0.024])
        )
    )

    # 4 natural slightly curved fingers + opposable thumb
    for fi, offset in enumerate([-0.022, -0.007, 0.008, 0.022]):
        flen = [0.068, 0.078, 0.074, 0.058][fi]
        f0 = wrist + tangent * 0.082 + side_vec * offset
        f1 = f0 + tangent * (flen * 0.55) + normal_vec * 0.008
        f2 = f0 + tangent * flen + normal_vec * 0.022
        parts.append(
            make_tube_along_curve(
                np.array([f0, f1, f2]), 0.0068, skin_mat, radial_segments=10, radius_profile=np.array([0.0072, 0.0064, 0.0045])
            )
        )

    t0 = wrist + tangent * 0.032 - side_vec * 0.025 + normal_vec * 0.010
    t1 = t0 + tangent * 0.032 - side_vec * 0.018 + normal_vec * 0.016
    t2 = t1 + tangent * 0.028 + normal_vec * 0.010
    parts.append(
        make_tube_along_curve(
            np.array([t0, t1, t2]), 0.0078, skin_mat, radial_segments=10, radius_profile=np.array([0.0085, 0.0075, 0.0055])
        )
    )
    return parts


def build_fashion_model_runway_leather() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """
    1.82m Editorial Fashion Model in poised contrapposto campaign stance:
    Full-grain obsidian calfskin belted trench coat with wide structured lapels,
    brass hardware & pockets over crisp cotton poplin shirt, slim wool trousers & boots.
    """
    parts: List[MeshPart] = []

    # Low sculpted bronze anchor baseplate (0..0.032)
    parts.append(make_lathe([(0.001, 0), (0.23, 0), (0.23, 0.024), (0.21, 0.034), (0.001, 0.034)], "brass", segments=48))

    # Contrapposto legs + sculpted leather boots + slim wool trousers (y = 0.034 .. 0.94)
    for side, z_off, x_shift in [(-0.082, 0.035, -0.012), (0.076, -0.028, 0.014)]:
        boot_pts = np.array([
            [side, 0.034, z_off + 0.032],
            [side, 0.11, z_off + 0.008],
            [side + x_shift * 0.3, 0.28, z_off],
            [side + x_shift * 0.6, 0.42, z_off],
        ])
        parts.append(
            make_tube_along_curve(boot_pts, 0.044, "boot_leather", radial_segments=26, radius_profile=np.array([0.048, 0.038, 0.045, 0.052]))
        )
        # Sculpted shoe toebox
        toe = make_beveled_slab(0.078, 0.046, 0.16, 0.020, "boot_leather", corner_segs=6)
        parts.append(transform_mesh(toe, translate=(side, 0.034, z_off + 0.058)))

        trouser_pts = np.array([
            [side + x_shift * 0.5, 0.36, z_off],
            [side + x_shift * 0.8, 0.58, z_off * 0.6],
            [side * 0.92, 0.88, z_off * 0.2],
        ])
        parts.append(
            make_tube_along_curve(trouser_pts, 0.068, "charcoal_wool", radial_segments=28, radius_profile=np.array([0.058, 0.068, 0.082]))
        )

    # Inner crisp white cotton poplin shirt chest V visible beneath leather lapels
    shirt_prof = [(0.060, 1.46), (0.118, 1.38), (0.140, 1.24), (0.116, 1.04)]
    parts.append(make_lathe(shirt_prof, "cotton_poplin", segments=36, rx_scale=1.0, rz_scale=0.72))

    # Full-grain calfskin belted leather trench coat (y = 0.44 .. 1.47)
    ny, nx = 68, 88
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.44 + V * 1.03

    rx_c = _interp_profile(v, [
        (0.00, 0.255), (0.28, 0.212), (0.48, 0.175), (0.60, 0.136),
        (0.78, 0.184), (0.91, 0.212), (0.97, 0.142), (1.00, 0.070),
    ])[:, None]
    rz_c = _interp_profile(v, [
        (0.00, 0.195), (0.28, 0.160), (0.48, 0.132), (0.60, 0.104),
        (0.78, 0.134), (0.91, 0.114), (0.97, 0.088), (1.00, 0.066),
    ])[:, None]

    # Heavy supple leather creases below belt & subtle contrapposto hip shift
    hip_shift = 0.020 * np.exp(-((V - 0.45) / 0.22) ** 2)
    fold_env = np.clip((0.58 - V) / 0.58, 0.0, 1.0) ** 1.15
    folds = (0.015 * np.sin(6.0 * T + 0.5 * V) + 0.008 * np.cos(10.0 * T - 0.7 * V)) * fold_env
    front_angle = np.abs(((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi)
    front_placket = -0.014 * np.exp(-(front_angle / 0.11) ** 2) * np.clip((V - 0.55) / 0.45, 0.0, 1.0)
    X = (rx_c + folds) * np.cos(T) + hip_shift
    Z = (rz_c + folds * 0.8 + front_placket) * np.sin(T)
    Y = Y - 0.022 * (np.cos(T) ** 2) * np.clip((V - 0.87) / 0.13, 0.0, 1.0)
    parts.append(make_grid_surface(X, Y, Z, "calfskin_leather", u_repeat=3.0, v_repeat=3.0))

    # Wide tailored leather lapels & standing collar
    for side in (-1.0, 1.0):
        lu = np.linspace(0.0, 1.0, 24)
        lw = np.linspace(0.0, 1.0, 8)
        LU, LW = np.meshgrid(lu, lw, indexing="ij")
        ang = math.pi * (0.5 - side * (0.90 - 0.78 * LU))
        rb = 0.075 + 0.070 * np.sin(LU * math.pi * 0.85)
        w = (0.044 + 0.032 * np.sin(LU * math.pi)) * LW
        lx = (rb + w * 0.7) * np.cos(ang) + side * 0.012 * LU
        lz = (rb * 0.74 + w * 0.55) * np.sin(ang) + 0.038 * LU + 0.016 * LW
        ly = 1.47 - 0.34 * (LU ** 1.25) + 0.016 * np.sin(LW * math.pi)
        parts.append(make_grid_surface(lx, ly, lz, "calfskin_leather", u_repeat=1.5, v_repeat=1.5))

    # Sculpted leather waist belt + brass buckle + double-breasted buttons + patch pockets
    belt_prof = [(0.142, 1.035), (0.148, 1.045), (0.148, 1.088), (0.142, 1.098)]
    parts.append(make_lathe(belt_prof, "calfskin_leather", segments=56, rx_scale=1.0, rz_scale=0.77))
    buckle = make_beveled_slab(0.056, 0.058, 0.018, 0.005, "brass", corner_segs=5)
    parts.append(transform_mesh(buckle, translate=(0.015, 1.066, 0.118)))
    for by in (1.14, 1.24, 1.33):
        for bx in (-0.048, 0.048):
            btn = make_lathe([(0.001, 0), (0.011, 0), (0.011, 0.007), (0.001, 0.008)], "brass", segments=16)
            parts.append(transform_mesh(btn, translate=(bx, by, 0.132), rotate_xyz=(math.pi * 0.5, 0.0, 0.0)))
    for px in (-0.115, 0.125):
        pocket = make_beveled_slab(0.092, 0.026, 0.018, 0.004, "calfskin_leather", corner_segs=4)
        parts.append(transform_mesh(pocket, translate=(px, 0.90, 0.138), rotate_xyz=(0.0, px * 2.2, 0.0)))

    # Left arm relaxed with hand near pocket; Right arm editorial bent elbow pose (nested inside shoulder socket)
    left_arm = np.array([
        [-0.175, 1.39, -0.005], [-0.218, 1.24, 0.008], [-0.228, 1.07, 0.036], [-0.198, 0.90, 0.088],
    ])
    parts.extend(build_posed_arm_and_hand(left_arm, np.array([0.058, 0.050, 0.044, 0.038]), "calfskin_leather", "human_skin", 0.88))

    right_arm = np.array([
        [0.175, 1.39, -0.005], [0.232, 1.24, -0.012], [0.252, 1.11, 0.025], [0.168, 1.05, 0.118],
    ])
    parts.extend(build_posed_arm_and_hand(right_arm, np.array([0.058, 0.050, 0.044, 0.038]), "calfskin_leather", "human_skin", 0.86))

    # Realistic sculpted human head & swept-back hair
    parts.extend(build_realistic_human_head(1.46, "human_skin", "hair_raven", hairstyle="swept", head_rot=(-0.03, 0.14, 0.02)))

    materials = {
        "calfskin_leather": {"textures": make_leather_textures((34, 29, 27), seed=53), "metallic": 0.04, "roughness": 0.42},
        "boot_leather": {"textures": make_leather_textures((24, 21, 20), seed=57), "metallic": 0.05, "roughness": 0.34},
        "charcoal_wool": {"textures": make_woven_fabric_textures((46, 44, 43), 42, 0.88, seed=61), "metallic": 0.0, "roughness": 0.90},
        "cotton_poplin": {"textures": make_woven_fabric_textures((242, 239, 233), 56, 0.80, seed=63), "metallic": 0.0, "roughness": 0.82},
        "human_skin": {"textures": make_skin_textures((198, 156, 128), seed=89), "metallic": 0.0, "roughness": 0.60},
        "hair_raven": {"textures": make_hair_textures((26, 21, 19), seed=101), "metallic": 0.0, "roughness": 0.40},
        "brass": {"baseColorFactor": [0.80, 0.67, 0.45, 1.0], "metallic": 0.94, "roughness": 0.22},
    }
    return parts, materials


def build_fashion_model_denim_tailored() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """
    1.80m Editorial Fashion Model in confident stride:
    Raw indigo selvedge twill denim architectural jacket (structured collar, chest flap pockets,
    metal shank buttons, folded cuffs) over ivory cotton shirt & wide-leg pleated camel wool trousers.
    """
    parts: List[MeshPart] = []

    parts.append(make_lathe([(0.001, 0), (0.23, 0), (0.23, 0.024), (0.21, 0.034), (0.001, 0.034)], "brass", segments=48))

    # Wide-leg tailored camel wool trousers in natural forward stride (y = 0.07 .. 1.04)
    for side, z_foot, z_hip in [(-0.088, 0.085, 0.015), (0.088, -0.075, -0.015)]:
        shoe = make_beveled_slab(0.082, 0.048, 0.165, 0.020, "espresso_leather", corner_segs=6)
        parts.append(transform_mesh(shoe, translate=(side, 0.032, z_foot + 0.04)))

        ny, nx = 34, 44
        v = np.linspace(0.0, 1.0, ny)
        t = np.linspace(0.0, 2.0 * math.pi, nx)
        V, T = np.meshgrid(v, t, indexing="ij")
        Y = 0.08 + V * 0.96
        rx = (0.095 - 0.014 * V + 0.008 * np.sin(4.0 * T) * (1.0 - V))
        rz = (0.098 - 0.012 * V + 0.008 * np.cos(4.0 * T) * (1.0 - V))
        cz = z_foot * (1.0 - V) + z_hip * V
        X = side + rx * np.cos(T)
        Z = cz + rz * np.sin(T)
        parts.append(make_grid_surface(X, Y, Z, "camel_wool", u_repeat=2.0, v_repeat=3.0))

    # Pelvis / trouser waistband + espresso leather belt (seamless hip block)
    waist_prof = [(0.146, 0.84), (0.156, 0.94), (0.144, 1.04), (0.134, 1.08)]
    parts.append(make_lathe(waist_prof, "camel_wool", segments=48, rx_scale=1.18, rz_scale=0.80))
    parts.append(make_lathe([(0.137, 1.02), (0.141, 1.03), (0.141, 1.062), (0.137, 1.07)], "espresso_leather", segments=48, rx_scale=1.18, rz_scale=0.80))

    # Crisp cotton inner tee/shirt
    parts.append(make_lathe([(0.130, 1.06), (0.155, 1.24), (0.168, 1.38), (0.068, 1.46)], "cotton_ivory", segments=40, rx_scale=1.02, rz_scale=0.72))

    # Raw Selvedge Indigo Denim Architectural Jacket (y = 0.94 .. 1.47)
    ny, nx = 52, 76
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.94 + V * 0.53
    rx_j = _interp_profile(v, [(0.0, 0.168), (0.25, 0.164), (0.65, 0.184), (0.88, 0.194), (0.96, 0.138), (1.0, 0.070)])[:, None]
    rz_j = _interp_profile(v, [(0.0, 0.128), (0.25, 0.124), (0.65, 0.140), (0.88, 0.114), (0.96, 0.088), (1.0, 0.066)])[:, None]
    front_angle = np.abs(((T - math.pi * 0.5 + math.pi) % (2.0 * math.pi)) - math.pi)
    placket_seam = -0.008 * np.exp(-(front_angle / 0.07) ** 2)
    creases = 0.006 * np.sin(9.0 * T + 2.0 * V) * (1.0 - 0.5 * V)
    X = (rx_j + creases) * np.cos(T)
    Z = (rz_j + creases * 0.7 + placket_seam) * np.sin(T)
    Y = Y - 0.020 * (np.cos(T) ** 2) * np.clip((V - 0.85) / 0.15, 0.0, 1.0)
    parts.append(make_grid_surface(X, Y, Z, "selvedge_denim", u_repeat=3.0, v_repeat=2.2))

    # Structured denim shirt collar + dual chest flap pockets + brass shank buttons
    collar_prof = [(0.074, 1.44), (0.088, 1.49), (0.096, 1.520), (0.078, 1.520), (0.068, 1.47)]
    parts.append(make_lathe(collar_prof, "selvedge_denim", segments=44, rx_scale=1.06, rz_scale=0.96))
    for px in (-0.086, 0.086):
        pkt = make_beveled_slab(0.082, 0.092, 0.016, 0.004, "selvedge_denim", corner_segs=4)
        parts.append(transform_mesh(pkt, translate=(px, 1.27, 0.140), rotate_xyz=(0.0, px * 2.0, 0.0)))
        flap = make_beveled_slab(0.086, 0.026, 0.020, 0.004, "selvedge_denim", corner_segs=4)
        parts.append(transform_mesh(flap, translate=(px, 1.315, 0.143), rotate_xyz=(0.0, px * 2.0, 0.0)))
        btn = make_lathe([(0.001, 0), (0.009, 0), (0.009, 0.006), (0.001, 0.007)], "brass", segments=14)
        parts.append(transform_mesh(btn, translate=(px, 1.305, 0.154), rotate_xyz=(math.pi * 0.5, 0.0, 0.0)))

    # Posed denim sleeves & natural hands (nested inside tailored shoulder seam)
    left_arm = np.array([
        [-0.174, 1.39, 0.0], [-0.218, 1.23, -0.015], [-0.228, 1.06, 0.015], [-0.208, 0.89, 0.065],
    ])
    parts.extend(build_posed_arm_and_hand(left_arm, np.array([0.056, 0.050, 0.044, 0.038]), "selvedge_denim", "human_skin", 0.88))
    right_arm = np.array([
        [0.174, 1.39, 0.0], [0.216, 1.22, 0.015], [0.218, 1.05, 0.055], [0.198, 0.90, 0.098],
    ])
    parts.extend(build_posed_arm_and_hand(right_arm, np.array([0.056, 0.050, 0.044, 0.038]), "selvedge_denim", "human_skin", 0.88))

    # Realistic sculpted head with architectural editorial bob hairstyle
    parts.extend(build_realistic_human_head(1.46, "human_skin", "hair_chestnut", hairstyle="editorial_bob", head_rot=(-0.02, -0.11, -0.02)))

    materials = {
        "selvedge_denim": {"textures": make_denim_textures((42, 59, 88), seed=67), "metallic": 0.0, "roughness": 0.90},
        "camel_wool": {"textures": make_woven_fabric_textures((176, 152, 124), 38, 0.88, seed=71), "metallic": 0.0, "roughness": 0.88},
        "cotton_ivory": {"textures": make_woven_fabric_textures((244, 240, 232), 54, 0.82, seed=73), "metallic": 0.0, "roughness": 0.84},
        "espresso_leather": {"textures": make_leather_textures((54, 37, 28), seed=75), "metallic": 0.04, "roughness": 0.38},
        "human_skin": {"textures": make_skin_textures((166, 120, 92), seed=93), "metallic": 0.0, "roughness": 0.58},
        "hair_chestnut": {"textures": make_hair_textures((58, 38, 28), seed=107), "metallic": 0.0, "roughness": 0.42},
        "brass": {"baseColorFactor": [0.81, 0.68, 0.46, 1.0], "metallic": 0.94, "roughness": 0.22},
    }
    return parts, materials


def build_fashion_model_silk_evening() -> Tuple[List[MeshPart], Dict[str, dict]]:
    """
    1.83m Haute-Couture Evening Model in graceful runway turn:
    Liquid bias-cut champagne-pearl silk gown with draped cowl neckline, sculptural waist sash,
    fluid floor-grazing vertical bias pleats, sculpted exposed shoulders/arms/collarbone & Parisian chignon.
    """
    parts: List[MeshPart] = []

    parts.append(make_lathe([(0.001, 0), (0.24, 0), (0.24, 0.024), (0.22, 0.034), (0.001, 0.034)], "brass", segments=52))

    # Sculpted exposed upper chest, collarbones & sloping anatomical shoulders (y = 1.24 .. 1.47)
    torso_prof = [
        (0.125, 1.24), (0.148, 1.32), (0.164, 1.38), (0.166, 1.415), (0.115, 1.45), (0.058, 1.47),
    ]
    parts.append(make_lathe(torso_prof, "human_skin", segments=48, rx_scale=1.06, rz_scale=0.68))

    # Liquid bias-cut champagne silk evening gown (y = 0.04 .. 1.38)
    ny, nx = 84, 96
    v = np.linspace(0.0, 1.0, ny)
    theta = np.linspace(0.0, 2.0 * math.pi, nx)
    V, T = np.meshgrid(v, theta, indexing="ij")
    Y = 0.04 + V * 1.34

    rx_g = _interp_profile(v, [
        (0.00, 0.345), (0.18, 0.268), (0.42, 0.212), (0.62, 0.194),
        (0.74, 0.124), (0.88, 0.164), (0.96, 0.158), (1.00, 0.142),
    ])[:, None]
    rz_g = _interp_profile(v, [
        (0.00, 0.305), (0.18, 0.232), (0.42, 0.175), (0.62, 0.158),
        (0.74, 0.102), (0.88, 0.130), (0.96, 0.118), (1.00, 0.102),
    ])[:, None]

    # Bust contour & graceful cowl drape at upper front
    front_mask = np.maximum(0.0, np.sin(T)) ** 1.3
    bust_lift = 0.024 * np.exp(-((V - 0.89) / 0.075) ** 2) * front_mask
    cowl_ripple = 0.008 * np.sin(24.0 * V) * np.exp(-((V - 0.94) / 0.06) ** 2) * front_mask

    # Deep liquid cascading bias folds flaring toward floor train
    fold_env = np.clip((0.74 - V) / 0.74, 0.0, 1.0) ** 1.1
    folds = (
        0.022 * np.sin(9.0 * T + 0.7 * V)
        + 0.013 * np.sin(15.0 * T - 0.9 * V + 0.5)
        + 0.007 * np.cos(21.0 * T)
    ) * fold_env
    # Subtle rear couture train sweep
    train_z = -0.095 * np.maximum(0.0, -np.sin(T)) * ((1.0 - V) ** 2.2)

    X = (rx_g + folds) * np.cos(T)
    Z = (rz_g + bust_lift + cowl_ripple + folds * 0.85) * np.sin(T) + train_z
    Y = Y + 0.012 * np.sin(9.0 * T) * ((1.0 - V) ** 2.0)
    parts.append(make_grid_surface(X, Y, Z, "liquid_silk", u_repeat=4.0, v_repeat=4.0))

    # Sculpted silk draped shoulder strap & diagonal waist obi sash
    sash_prof = [(0.128, 0.99), (0.138, 1.015), (0.138, 1.068), (0.128, 1.095)]
    parts.append(make_lathe(sash_prof, "gold_silk_sash", segments=56, rx_scale=1.02, rz_scale=0.82))

    # Graceful exposed anatomical arms & poised hands (blending seamlessly into shoulder sockets)
    left_arm = np.array([
        [-0.162, 1.39, -0.005], [-0.205, 1.23, -0.012], [-0.214, 1.06, 0.025], [-0.185, 0.92, 0.095],
    ])
    parts.extend(build_posed_arm_and_hand(left_arm, np.array([0.044, 0.037, 0.032, 0.026]), "human_skin", "human_skin", 0.0))

    right_arm = np.array([
        [0.162, 1.39, -0.005], [0.218, 1.24, -0.015], [0.236, 1.11, 0.020], [0.155, 1.03, 0.118],
    ])
    parts.extend(build_posed_arm_and_hand(right_arm, np.array([0.044, 0.037, 0.032, 0.026]), "human_skin", "human_skin", 0.0))

    # Sculpted head with classic Parisian chignon bun
    parts.extend(build_realistic_human_head(1.47, "human_skin", "hair_espresso", hairstyle="chignon", head_rot=(-0.05, 0.16, 0.03)))

    materials = {
        "liquid_silk": {"textures": make_silk_textures((235, 221, 199), seed=79), "metallic": 0.08, "roughness": 0.28},
        "gold_silk_sash": {"textures": make_silk_textures((208, 178, 128), seed=83), "metallic": 0.18, "roughness": 0.26},
        "human_skin": {"textures": make_skin_textures((218, 182, 158), seed=97), "metallic": 0.0, "roughness": 0.56},
        "hair_espresso": {"textures": make_hair_textures((38, 27, 21), seed=113), "metallic": 0.0, "roughness": 0.38},
        "brass": {"baseColorFactor": [0.81, 0.68, 0.46, 1.0], "metallic": 0.94, "roughness": 0.22},
    }
    return parts, materials


def main() -> None:
    os.makedirs(OUTPUT_DIR, exist_ok=True)
    builders = [
        ("flagship_couture_figure.glb", build_flagship_couture_figure),
        ("couture_mannequin_coat.glb", build_couture_mannequin_coat),
        ("couture_mannequin_dress.glb", build_couture_mannequin_dress),
        ("couture_mannequin_street.glb", build_couture_mannequin_street),
        ("fashion_model_runway_leather.glb", build_fashion_model_runway_leather),
        ("fashion_model_denim_tailored.glb", build_fashion_model_denim_tailored),
        ("fashion_model_silk_evening.glb", build_fashion_model_silk_evening),
        ("boutique_garment_rack.glb", build_boutique_garment_rack),
        ("arched_atelier_mirror.glb", build_arched_atelier_mirror),
        ("travertine_display_table.glb", build_travertine_display_table),
        ("boutique_shelving_unit.glb", build_boutique_shelving_unit),
        ("atelier_lounge_sofa.glb", build_atelier_lounge_sofa),
        ("sculptural_chandelier.glb", build_sculptural_chandelier),
    ]
    for filename, builder in builders:
        parts, mats = builder()
        export_glb(os.path.join(OUTPUT_DIR, filename), parts, mats)


if __name__ == "__main__":
    main()
