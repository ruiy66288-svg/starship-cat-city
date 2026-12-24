#!/usr/bin/env python3
"""
extract_nb3_cutouts.py — Crisp Monochrome Manga NB3 Cutout Extractor for Starship Cat City v4.

Extracts clean high-resolution RGBA PNG cutouts from NB3 sprite sheets generated on
flat solid bright neon-green (#00FF00) backgrounds:
  - Closed-form monochrome chroma-key alpha matting (exact green removal + zero green halo)
  - Preserves crisp pure black ink outlines (#111114) and fine screentone halftone dots
  - NO chunky pixel-washer / pixel quantization
  - Clean LANCZOS downscaling to 2x-3x target display dimensions
  - Auto-generates v4/assets/manifest.json and visual QA contact sheets (including 5x6 cat-hat matrix)

Usage:
  python v4/scripts/extract_nb3_cutouts.py --config <raw_map.json>
"""

from __future__ import annotations

import argparse
import json
import math
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw

V4_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = V4_DIR / "assets"
ROOMS_DIR = ASSETS_DIR / "rooms"
PODS_DIR = ASSETS_DIR / "pods"
PROPS_DIR = ASSETS_DIR / "props"
CATS_DIR = ASSETS_DIR / "cats"
MANIFEST_PATH = ASSETS_DIR / "manifest.json"


def estimate_bg_rgb(arr: np.ndarray) -> Tuple[float, float, float]:
    """Estimate exact neon-green background RGB from the 4 border strips."""
    h, w, _ = arr.shape
    border = np.concatenate(
        [
            arr[: max(4, h // 40), :, :].reshape(-1, 3),
            arr[-max(4, h // 40) :, :, :].reshape(-1, 3),
            arr[:, : max(4, w // 40), :].reshape(-1, 3),
            arr[:, -max(4, w // 40) :, :].reshape(-1, 3),
        ],
        axis=0,
    ).astype(np.float32)
    g_diff = border[:, 1] - 0.5 * (border[:, 0] + border[:, 2])
    green_px = border[g_diff > 45.0]
    if len(green_px) < 20:
        return (0.0, 255.0, 0.0)
    med = np.median(green_px, axis=0)
    return (float(med[0]), float(med[1]), float(med[2]))


def flood_fill_exterior(is_bg: np.ndarray) -> np.ndarray:
    """4-connected exterior flood fill from all image borders (fast C-accelerated via scipy if available)."""
    try:
        from scipy import ndimage
        labeled, _ = ndimage.label(is_bg)
        border_labels = np.unique(
            np.concatenate([labeled[0, :], labeled[-1, :], labeled[:, 0], labeled[:, -1]])
        )
        border_labels = border_labels[border_labels > 0]
        return np.isin(labeled, border_labels)
    except Exception:
        pass
    h, w = is_bg.shape
    visited = np.zeros((h, w), dtype=bool)
    q = deque()
    for x in range(w):
        if is_bg[0, x] and not visited[0, x]:
            visited[0, x] = True
            q.append((0, x))
        if is_bg[h - 1, x] and not visited[h - 1, x]:
            visited[h - 1, x] = True
            q.append((h - 1, x))
    for y in range(h):
        if is_bg[y, 0] and not visited[y, 0]:
            visited[y, 0] = True
            q.append((y, 0))
        if is_bg[y, w - 1] and not visited[y, w - 1]:
            visited[y, w - 1] = True
            q.append((y, w - 1))

    while q:
        cy, cx = q.popleft()
        if cy > 0 and is_bg[cy - 1, cx] and not visited[cy - 1, cx]:
            visited[cy - 1, cx] = True
            q.append((cy - 1, cx))
        if cy + 1 < h and is_bg[cy + 1, cx] and not visited[cy + 1, cx]:
            visited[cy + 1, cx] = True
            q.append((cy + 1, cx))
        if cx > 0 and is_bg[cy, cx - 1] and not visited[cy, cx - 1]:
            visited[cy, cx - 1] = True
            q.append((cy, cx - 1))
        if cx + 1 < w and is_bg[cy, cx + 1] and not visited[cy, cx + 1]:
            visited[cy, cx + 1] = True
            q.append((cy, cx + 1))
    return visited


def dilate_mask(mask: np.ndarray, radius: int = 2) -> np.ndarray:
    """Fast binary dilation using shifted numpy slices (no scipy dependency)."""
    out = mask.copy()
    for _ in range(radius):
        p = np.pad(out, 1, mode="constant", constant_values=False)
        out = (
            out
            | p[:-2, 1:-1]
            | p[2:, 1:-1]
            | p[1:-1, :-2]
            | p[1:-1, 2:]
            | p[:-2, :-2]
            | p[:-2, 2:]
            | p[2:, :-2]
            | p[2:, 2:]
        )
    return out


def chroma_key_monochrome(
    crop_img: Image.Image,
    bg_rgb: Tuple[float, float, float],
    key_interior_green: bool = False,
    glass_interior_tint: int = 0,
    ink_dark_boost: bool = True,
) -> Image.Image:
    """
    Exact closed-form monochrome manga chroma-key extraction on neon green.
    Removes exterior green (and optional enclosed green holes for cranes/tubes/helmets),
    recovers clean anti-aliased edge alpha, and despills all foreground pixels to pure
    crisp neutral monochrome so ZERO green halo can ever survive.
    """
    arr = np.array(crop_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    r_bg, g_bg, b_bg = bg_rgb
    rb_bg = 0.5 * (r_bg + b_bg)
    g_diff_bg = max(g_bg - rb_bg, 80.0)

    rb = 0.5 * (r + b)
    g_diff = g - rb
    g_excess = g - np.maximum(r, b)

    # Definite background candidate: strongly green compared to R and B
    is_bg_cand = (g_excess > 24.0) & (g_diff > 28.0) & (g > 70.0)
    exterior_bg = flood_fill_exterior(is_bg_cand)

    # Enclosed green pockets (for hollow trusses, pneumatic tube loops, glass helmet interior)
    interior_green = np.zeros_like(exterior_bg)
    if key_interior_green:
        strong_green = (g_excess > 42.0) & (g_diff > 48.0) & (g > 110.0)
        interior_green = strong_green & (~exterior_bg)

    bg_region = exterior_bg | interior_green

    # 3-pixel transition band around keyed-out green regions gets exact sub-pixel alpha matting
    edge_band = dilate_mask(bg_region, radius=3) & (~bg_region)

    # Also treat any residual strong-green fringe right next to bg_region as soft alpha
    bg_frac = np.clip(g_diff / g_diff_bg, 0.0, 1.0)
    alpha = np.ones_like(r, dtype=np.float32)
    alpha[bg_region] = 0.0

    # Smooth exact matting on edge_band where green spill exists
    edge_green = edge_band & (g_excess > 8.0)
    # Slightly sharpen edge alpha curve to keep crisp manga ink outlines without fuzzy haloes
    soft_a = np.clip(1.0 - bg_frac * 1.12, 0.0, 1.0)
    alpha[edge_green] = soft_a[edge_green]

    # Recover true unpremultiplied monochrome luminance V from R, B and exact alpha
    safe_a = np.maximum(alpha, 0.06)
    v_unpremult = np.clip((rb - (1.0 - alpha) * rb_bg) / safe_a, 0.0, 255.0)

    # For interior pixels away from edge_band, use despilled luminance (guaranteed zero green!)
    g_despilled = np.minimum(g, np.maximum(r, b))
    v_interior = np.clip(0.30 * r + 0.59 * g_despilled + 0.11 * b, 0.0, 255.0)

    v = np.where(edge_green, v_unpremult, v_interior)

    # Gentle crisp contrast polish: keep pure black ink crisp (#111114) and white bright (#FAF9F7)
    if ink_dark_boost:
        v = np.where(v < 42.0, np.maximum(16.0, v * 0.72), v)
        v = np.where(v > 234.0, np.minimum(252.0, 234.0 + (v - 234.0) * 1.15), v)

    # Warm-neutral monochrome manga ink tint (pure neutral with crisp ink blacks)
    out_r = np.clip(v, 0, 255)
    out_g = np.clip(v, 0, 255)
    out_b = np.clip(np.where(v < 45.0, v + 3.0, v), 0, 255)
    out_a = np.clip(alpha * 255.0, 0, 255)

    # Optional subtle semi-transparent white glass tint for enclosed helmet bubble interior
    if glass_interior_tint > 0 and interior_green.any():
        # Erode slightly so the black rim stays sharp
        inner_glass = interior_green & (~dilate_mask(~interior_green, radius=1))
        out_r[inner_glass] = 248.0
        out_g[inner_glass] = 250.0
        out_b[inner_glass] = 255.0
        out_a[inner_glass] = float(glass_interior_tint)

    # Zero out completely transparent pixels' RGB for clean premult/PNG compression
    trans = out_a < 4.0
    out_r[trans] = 0.0
    out_g[trans] = 0.0
    out_b[trans] = 0.0
    out_a[trans] = 0.0

    rgba = np.stack([out_r, out_g, out_b, out_a], axis=-1).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def remove_small_specks(img: Image.Image, min_pixels: int = 18) -> Image.Image:
    """Remove tiny stray floating specks outside the main silhouette."""
    arr = np.array(img)
    alpha = arr[:, :, 3]
    fg = alpha > 28
    try:
        from scipy import ndimage
        labeled, ncomp = ndimage.label(fg)
        if ncomp <= 1:
            return img
        sizes = ndimage.sum(fg, labeled, range(1, ncomp + 1))
        max_sz = int(max(sizes))
        thresh = min(min_pixels, max(4, max_sz // 120))
        drop = [i for i, sz in enumerate(sizes, start=1) if sz < thresh]
        if drop:
            arr[np.isin(labeled, drop)] = (0, 0, 0, 0)
        return Image.fromarray(arr, mode="RGBA")
    except Exception:
        pass
    h, w = fg.shape
    visited = np.zeros((h, w), dtype=bool)
    comps: List[List[Tuple[int, int]]] = []
    for y in range(h):
        for x in range(w):
            if fg[y, x] and not visited[y, x]:
                q = deque([(y, x)])
                visited[y, x] = True
                pts = []
                while q:
                    cy, cx = q.popleft()
                    pts.append((cy, cx))
                    for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                        if 0 <= ny < h and 0 <= nx < w and fg[ny, nx] and not visited[ny, nx]:
                            visited[ny, nx] = True
                            q.append((ny, nx))
                comps.append(pts)
    if not comps:
        return img
    max_sz = max(len(c) for c in comps)
    thresh = min(min_pixels, max(4, max_sz // 120))
    for c in comps:
        if len(c) < thresh:
            for cy, cx in c:
                arr[cy, cx] = (0, 0, 0, 0)
    return Image.fromarray(arr, mode="RGBA")


def trim_alpha(img: Image.Image, alpha_thresh: int = 16) -> Image.Image:
    """Crop tightly around non-transparent pixels."""
    arr = np.array(img)
    mask = arr[:, :, 3] >= alpha_thresh
    ys, xs = np.where(mask)
    if len(xs) == 0:
        return img
    x0, x1 = int(xs.min()), int(xs.max()) + 1
    y0, y1 = int(ys.min()), int(ys.max()) + 1
    return img.crop((x0, y0, x1, y1))


def place_in_canvas(
    img: Image.Image,
    target_w: int,
    target_h: int,
    pad_x: int = 4,
    pad_y: int = 4,
    align_y: str = "center",
    fill_mode: str = "contain",
    target_draw_h: Optional[int] = None,
    target_draw_w: Optional[int] = None,
    bottom_y: Optional[int] = None,
    align_head_cx: bool = False,
    shift_x: int = 0,
) -> Tuple[Image.Image, Dict[str, int]]:
    """
    Resize cleanly with LANCZOS and place into exact target_w x target_h transparent RGBA canvas.
    Returns (final_img, placement_metrics).
    """
    w, h = img.size
    if w == 0 or h == 0:
        return Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0)), {"x": 0, "y": 0, "w": 0, "h": 0}

    avail_w = max(1, target_w - pad_x * 2)
    avail_h = max(1, target_h - pad_y * 2)

    if fill_mode == "stretch_room":
        nw, nh = avail_w, avail_h
    elif fill_mode == "stretch_soft":
        # Used for standard rooms if aspect is already very close to 324:222 (~1.46)
        # Allow gentle aspect match up to 24% stretch so all 5 base rooms align flush on spine
        cur_ratio = w / float(h)
        tgt_ratio = avail_w / float(avail_h)
        if 0.76 <= (cur_ratio / tgt_ratio) <= 1.24:
            nw, nh = avail_w, avail_h
        else:
            scale = min(avail_w / w, avail_h / h)
            nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    elif target_draw_h is not None:
        scale = min(target_draw_h / float(h), avail_w / float(w))
        nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    elif target_draw_w is not None:
        scale = min(target_draw_w / float(w), avail_h / float(h))
        nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))
    else:
        scale = min(avail_w / float(w), avail_h / float(h))
        nw, nh = max(1, int(round(w * scale))), max(1, int(round(h * scale)))

    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))

    if align_head_cx:
        # Center the cat's HEAD (upper 15%..48% band, excluding side tail) at exact target_w // 2
        ra = np.array(resized)[:, :, 3]
        hy0, hy1 = int(nh * 0.14), int(nh * 0.48)
        band = ra[hy0:hy1, :] > 40
        _, xs = np.where(band)
        if len(xs) > 10:
            head_mid = 0.5 * (float(xs.min()) + float(xs.max()))
            ox = int(round(target_w * 0.5 - head_mid)) + shift_x
        else:
            ox = (target_w - nw) // 2 + shift_x
    else:
        ox = (target_w - nw) // 2 + shift_x

    ox = max(0, min(target_w - nw, ox))

    if bottom_y is not None:
        oy = bottom_y - nh
    elif align_y == "bottom":
        oy = target_h - pad_y - nh
    elif align_y == "top":
        oy = pad_y
    else:
        oy = (target_h - nh) // 2

    actual_oy = max(0, min(target_h - nh, oy))
    canvas.alpha_composite(resized, (ox, actual_oy))
    return canvas, {"x": ox, "y": actual_oy, "w": nw, "h": nh}


def extract_item_from_cell(
    sheet: Image.Image,
    bg_rgb: Tuple[float, float, float],
    box_norm: Tuple[float, float, float, float],
    key_interior_green: bool = False,
    glass_interior_tint: int = 0,
) -> Image.Image:
    """Crop a normalized [x0, y0, x1, y1] cell from sheet, chroma-key, clean specks, and trim."""
    sw, sh = sheet.size
    x0 = int(round(box_norm[0] * sw))
    y0 = int(round(box_norm[1] * sh))
    x1 = int(round(box_norm[2] * sw))
    y1 = int(round(box_norm[3] * sh))
    crop = sheet.crop((x0, y0, x1, y1))
    keyed = chroma_key_monochrome(
        crop,
        bg_rgb=bg_rgb,
        key_interior_green=key_interior_green,
        glass_interior_tint=glass_interior_tint,
    )
    cleaned = remove_small_specks(keyed, min_pixels=20)
    return trim_alpha(cleaned)


def make_checkerboard(w: int, h: int, cell: int = 12) -> Image.Image:
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    yy, xx = np.indices((h, w))
    chk = ((xx // cell) + (yy // cell)) % 2 == 0
    arr[chk] = (68, 72, 82)
    arr[~chk] = (50, 54, 62)
    return Image.fromarray(arr, mode="RGB")


def build_qa_sheets(
    extracted: Dict[str, Dict[str, Image.Image]],
    hat_offsets: Dict[str, Dict[str, float]],
    out_dir: Path,
) -> Tuple[Path, Path]:
    """
    Build two high-clarity visual inspection PNGs:
      1) v4_assets_cutout_qa.png — every room, pod, prop, cat body & hat shown on dark space + checker
      2) v4_cat_combinatorial_qa.png — 5x6 matrix of every body x every hat using exact manifest anchors
    """
    out_dir.mkdir(parents=True, exist_ok=True)

    # 1. Full Cutout QA Sheet
    qa_w, qa_h = 1140, 1220
    qa = Image.new("RGBA", (qa_w, qa_h), (12, 13, 18, 255))
    # Right half checkerboard backing on lower rows so both dark & mid contrast are visible
    draw = ImageDraw.Draw(qa)

    def paste_tile(img: Image.Image, x: int, y: int, box_w: int, box_h: int, label: str, checker: bool = False):
        if checker:
            cb = make_checkerboard(box_w, box_h, 10).convert("RGBA")
            qa.alpha_composite(cb, (x, y))
        else:
            draw.rectangle([x, y, x + box_w, y + box_h], fill=(16, 18, 26, 255), outline=(65, 70, 84, 255))
        # Fit img cleanly inside box_w x (box_h - 18)
        iw, ih = img.size
        s = min((box_w - 8) / max(1, iw), (box_h - 22) / max(1, ih))
        rw, rh = max(1, int(round(iw * s))), max(1, int(round(ih * s)))
        im_r = img.resize((rw, rh), Image.Resampling.LANCZOS)
        qa.alpha_composite(im_r, (x + (box_w - rw) // 2, y + 4 + (box_h - 22 - rh) // 2))
        draw.text((x + 6, y + box_h - 16), label, fill=(235, 235, 240, 255))

    # Row 1: 5 Rooms
    draw.text((16, 10), "ROOMS (324x222) — on Dark Space #10121A", fill=(255, 255, 255, 255))
    for i, (k, im) in enumerate(extracted["rooms"].items()):
        paste_tile(im, 16 + i * 222, 30, 214, 170, f"room_{k} ({im.width}x{im.height})", checker=(i % 2 == 1))

    # Row 2: 3 Exotic Pods + 2 Props
    draw.text((16, 214), "EXOTIC PODS (324x222) & TOP PROPS (160x160)", fill=(255, 255, 255, 255))
    x_cur = 16
    for i, (k, im) in enumerate(extracted["pods"].items()):
        paste_tile(im, x_cur, 234, 236, 184, f"pod_{k} ({im.width}x{im.height})", checker=(i == 1))
        x_cur += 246
    for i, (k, im) in enumerate(extracted["props"].items()):
        paste_tile(im, x_cur, 234, 176, 184, f"prop_{k} ({im.width}x{im.height})", checker=(i == 0))
        x_cur += 186

    # Row 3: 5 Cat Bodies (128x128)
    draw.text((16, 434), "CAT BODIES (128x128) — feet aligned, bare head tops", fill=(255, 255, 255, 255))
    for i, (k, im) in enumerate(extracted["cat_bodies"].items()):
        paste_tile(im, 16 + i * 168, 454, 158, 166, f"body_{k}", checker=(i % 2 == 1))

    # Row 4: 6 Cat Hats (128x128)
    draw.text((16, 636), "CAT HATS (128x128) — floating transparent modular headgear", fill=(255, 255, 255, 255))
    for i, (k, im) in enumerate(extracted["cat_hats"].items()):
        paste_tile(im, 16 + i * 168, 656, 158, 166, f"hat_{k}", checker=(i % 2 == 0))

    # Row 5: Sample composite strip on bright white manga room wall (tests white-on-white outline clarity!)
    draw.text((16, 840), "BRIGHT ROOM WALL CONTRAST CHECK (cats + hats on light manga room interior)", fill=(255, 255, 255, 255))
    bg_room = extracted["rooms"]["ramen"].resize((486, 333), Image.Resampling.LANCZOS)
    qa.alpha_composite(bg_room, (16, 864))
    bg_pod = extracted["pods"]["sphere"].resize((486, 333), Image.Resampling.LANCZOS)
    qa.alpha_composite(bg_pod, (524, 864))

    sample_pairs = [
        ("white", "chef", 80, 1085),
        ("cow", "beanie", 170, 1085),
        ("tabby", "hardhat", 260, 1085),
        ("siamese", "goggles", 350, 1085),
        ("eva", "helmet", 680, 990),
        ("white", "captain", 800, 1050),
    ]
    for bkey, hkey, cx, cy in sample_pairs:
        body_im = extracted["cat_bodies"][bkey].resize((96, 96), Image.Resampling.LANCZOS)
        hat_im = extracted["cat_hats"][hkey].resize((96, 96), Image.Resampling.LANCZOS)
        dy = int(round(hat_offsets[hkey]["offsetY"] * (96.0 / 128.0)))
        dx = int(round(hat_offsets[hkey].get("offsetX", 0.0) * (96.0 / 128.0)))
        qa.alpha_composite(body_im, (cx - 48, cy - 92))
        qa.alpha_composite(hat_im, (cx - 48 + dx, cy - 92 + dy))

    qa_path = out_dir / "v4_assets_cutout_qa.png"
    qa.save(qa_path)

    # 2. Full 5x6 Cat x Hat Combinatorial Matrix
    body_keys = list(extracted["cat_bodies"].keys())
    hat_keys = list(extracted["cat_hats"].keys())
    cell_s = 148
    mat_w = 100 + len(hat_keys) * cell_s
    mat_h = 56 + len(body_keys) * cell_s
    mat = Image.new("RGBA", (mat_w, mat_h), (235, 236, 238, 255))
    mdraw = ImageDraw.Draw(mat)

    for j, hk in enumerate(hat_keys):
        mdraw.text((100 + j * cell_s + 36, 18), f"hat:{hk}", fill=(20, 20, 24, 255))
    for i, bk in enumerate(body_keys):
        y0 = 44 + i * cell_s
        mdraw.text((14, y0 + 62), f"body:{bk}", fill=(20, 20, 24, 255))
        for j, hk in enumerate(hat_keys):
            x0 = 100 + j * cell_s
            bg_col = (242, 242, 240, 255) if (i + j) % 2 == 0 else (30, 32, 42, 255)
            mdraw.rectangle([x0 + 4, y0 + 4, x0 + cell_s - 4, y0 + cell_s - 4], fill=bg_col, outline=(120, 120, 128, 255))
            bim = extracted["cat_bodies"][bk]
            him = extracted["cat_hats"][hk]
            dx = int(round(hat_offsets[hk].get("offsetX", 0.0)))
            dy = int(round(hat_offsets[hk]["offsetY"]))
            ox = x0 + (cell_s - 128) // 2
            oy = y0 + (cell_s - 128) // 2 + 6
            mat.alpha_composite(bim, (ox, oy))
            mat.alpha_composite(him, (ox + dx, oy + dy))

    mat_path = out_dir / "v4_cat_combinatorial_qa.png"
    mat.save(mat_path)
    return qa_path, mat_path


def run_extraction(cfg: Dict) -> None:
    for d in (ROOMS_DIR, PODS_DIR, PROPS_DIR, CATS_DIR):
        d.mkdir(parents=True, exist_ok=True)

    loaded_sheets: Dict[str, Tuple[Image.Image, Tuple[float, float, float]]] = {}
    for sname, spath in cfg["sheets"].items():
        im = Image.open(spath).convert("RGB")
        bg = estimate_bg_rgb(np.array(im))
        loaded_sheets[sname] = (im, bg)
        print(f"[sheet] {sname}: {im.size[0]}x{im.size[1]}, bg_rgb=({bg[0]:.1f},{bg[1]:.1f},{bg[2]:.1f})")

    extracted = {
        "rooms": {},
        "pods": {},
        "props": {},
        "cat_bodies": {},
        "cat_hats": {},
    }
    metrics_out: Dict[str, Dict] = {}

    # 1. Rooms (324x222)
    for rkey, spec in cfg["rooms"].items():
        sh, bg = loaded_sheets[spec["sheet"]]
        raw = extract_item_from_cell(
            sh, bg, tuple(spec["box"]),
            key_interior_green=spec.get("key_interior_green", False),
        )
        final_im, met = place_in_canvas(
            raw, 324, 222, pad_x=2, pad_y=2,
            align_y="center", fill_mode=spec.get("fill_mode", "stretch_soft"),
        )
        out_path = ROOMS_DIR / f"room_{rkey}.png"
        final_im.save(out_path, optimize=True)
        extracted["rooms"][rkey] = final_im
        metrics_out[f"room_{rkey}"] = met
        print(f"  -> {out_path.name}: src={raw.size} -> 324x222 placed={met}")

    # 2. Exotic Pods (324x222)
    pod_filenames = {
        "sphere": "pod_sphere.png",
        "dome": "pod_dome.png",
        "tube_pod": "pod_tube.png",
    }
    for pkey, spec in cfg["pods"].items():
        sh, bg = loaded_sheets[spec["sheet"]]
        raw = extract_item_from_cell(
            sh, bg, tuple(spec["box"]),
            key_interior_green=spec.get("key_interior_green", True),
        )
        final_im, met = place_in_canvas(
            raw, 324, 222, pad_x=4, pad_y=4,
            align_y=spec.get("align_y", "center"), fill_mode="contain",
        )
        out_path = PODS_DIR / pod_filenames.get(pkey, f"pod_{pkey}.png")
        final_im.save(out_path, optimize=True)
        extracted["pods"][pkey] = final_im
        metrics_out[f"pod_{pkey}"] = met
        print(f"  -> {out_path.name}: src={raw.size} -> 324x222 placed={met}")

    # 3. Props (160x160)
    for prkey, spec in cfg["props"].items():
        sh, bg = loaded_sheets[spec["sheet"]]
        raw = extract_item_from_cell(
            sh, bg, tuple(spec["box"]),
            key_interior_green=spec.get("key_interior_green", True),
        )
        final_im, met = place_in_canvas(
            raw, 160, 160, pad_x=6, pad_y=6,
            align_y="center", fill_mode="contain",
        )
        fname = "top_crane.png" if prkey == "crane" else "loot_blindbox.png"
        out_path = PROPS_DIR / fname
        final_im.save(out_path, optimize=True)
        extracted["props"][prkey] = final_im
        metrics_out[f"prop_{prkey}"] = met
        print(f"  -> {out_path.name}: src={raw.size} -> 160x160 placed={met}")

    # 4. Cat Bodies (128x128, consistent height, head centered at x=64, feet anchor at y=122)
    body_head_tops = []
    for bkey, spec in cfg["cat_bodies"].items():
        sh, bg = loaded_sheets[spec["sheet"]]
        raw = extract_item_from_cell(
            sh, bg, tuple(spec["box"]),
            key_interior_green=spec.get("key_interior_green", False),
        )
        draw_h = int(spec.get("draw_h", 86))
        final_im, met = place_in_canvas(
            raw, 128, 128, pad_x=4, pad_y=4,
            target_draw_h=draw_h, bottom_y=122,
            align_head_cx=True,
            shift_x=int(spec.get("shift_x", 0)),
        )
        out_path = CATS_DIR / f"body_{bkey}.png"
        final_im.save(out_path, optimize=True)
        extracted["cat_bodies"][bkey] = final_im
        metrics_out[f"body_{bkey}"] = met
        body_head_tops.append(met["y"])
        print(f"  -> {out_path.name}: src={raw.size} -> 128x128 placed={met}")

    # 5. Cat Hats (128x128, pre-aligned so drawing hat at exact same rect as body sits cleanly on head!)
    hat_offsets_meta: Dict[str, Dict[str, float]] = {}
    for hkey, spec in cfg["cat_hats"].items():
        sh, bg = loaded_sheets[spec["sheet"]]
        is_helmet = hkey == "helmet"
        raw = extract_item_from_cell(
            sh, bg, tuple(spec["box"]),
            key_interior_green=spec.get("key_interior_green", is_helmet),
            glass_interior_tint=spec.get("glass_interior_tint", 28 if is_helmet else 0),
        )
        draw_w = int(spec.get("draw_w", 92 if is_helmet else 58))
        bottom_y = int(spec.get("bottom_y", 94 if is_helmet else 52))
        final_im, met = place_in_canvas(
            raw, 128, 128, pad_x=4, pad_y=2,
            target_draw_w=draw_w, bottom_y=bottom_y,
            shift_x=int(spec.get("shift_x", 0)),
        )
        out_path = CATS_DIR / f"hat_{hkey}.png"
        final_im.save(out_path, optimize=True)
        extracted["cat_hats"][hkey] = final_im
        metrics_out[f"hat_{hkey}"] = met
        hat_offsets_meta[hkey] = {
            "offsetX": float(spec.get("offsetX", 0.0)),
            "offsetY": float(spec.get("offsetY", 0.0)),
        }
        print(f"  -> {out_path.name}: src={raw.size} -> 128x128 placed={met}")

    # Write manifest.json matching EXACT contract
    manifest = {
        "version": "v4-nb3-manga-1",
        "rooms": {
            "reactor": "assets/rooms/room_reactor.png",
            "ramen": "assets/rooms/room_ramen.png",
            "greenhouse": "assets/rooms/room_greenhouse.png",
            "bunk": "assets/rooms/room_bunk.png",
            "workshop": "assets/rooms/room_workshop.png",
        },
        "pods": {
            "sphere": "assets/pods/pod_sphere.png",
            "dome": "assets/pods/pod_dome.png",
            "tube_pod": "assets/pods/pod_tube.png",
        },
        "props": {
            "crane": "assets/props/top_crane.png",
            "blindbox": "assets/props/loot_blindbox.png",
        },
        "cats": {
            "bodies": {
                "white": "assets/cats/body_white.png",
                "cow": "assets/cats/body_cow.png",
                "tabby": "assets/cats/body_tabby.png",
                "siamese": "assets/cats/body_siamese.png",
                "eva": "assets/cats/body_eva.png",
            },
            "hats": {
                "beanie": "assets/cats/hat_beanie.png",
                "chef": "assets/cats/hat_chef.png",
                "hardhat": "assets/cats/hat_hardhat.png",
                "goggles": "assets/cats/hat_goggles.png",
                "captain": "assets/cats/hat_captain.png",
                "helmet": "assets/cats/hat_helmet.png",
            },
        },
        "meta": {
            "roomSize": [324, 222],
            "podSize": [324, 222],
            "propSize": [160, 160],
            "catSize": [128, 128],
            "catFootAnchor": [0.5, 122 / 128.0],
            "catHeadTopY": float(np.median(body_head_tops)) / 128.0 if body_head_tops else 0.24,
            "hatOffsetY": 0,
            "hatOffsets": hat_offsets_meta,
        },
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[manifest] Wrote {MANIFEST_PATH}")

    qa_out = Path(cfg["qa_dir"])
    qa_path, mat_path = build_qa_sheets(extracted, hat_offsets_meta, qa_out)
    print(f"[qa] Wrote {qa_path}")
    print(f"[qa] Wrote {mat_path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, help="JSON config mapping raw sheets & crop boxes")
    args = parser.parse_args()
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8"))
    run_extraction(cfg)


if __name__ == "__main__":
    main()
