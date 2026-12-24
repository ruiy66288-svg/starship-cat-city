#!/usr/bin/env python3
"""
extract_props.py — Clean NB3 Muted-Color Pixel Art Extractor for Starship Cat City v5 Art Kit.

Extracts 7 modular architectural shells + 11 independent movable props from 2K NB3 sheets
generated on solid flat bright magenta (#FF00FF) backgrounds:
  - Full-resolution exterior flood-fill + optional enclosed-hole magenta chroma-keying
  - Exact magenta edge despilling (guarantees 0 magenta spill pixels in every output PNG)
  - Preserves native NB3 muted-color pixel art shading and crisp #262430 outlines
    (NO heavy pixel-washer / quantization)
  - Gentle glass translucency pass for wall_glass, pod_sphere_shell, pod_dome_shell
  - Exact edge-to-edge flush alignment for room shells, spine segments, and left-docked exotic pods
  - Writes v5_art_kit/assets/props_manifest.json + runs pixel hygiene audit + builds visual QA sheet

Usage:
  python v5_art_kit/scripts/extract_props.py --raw-dir <dir_with_4_sheets> --qa-out <qa_png_path>
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

V5_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = V5_DIR / "assets"
SHELL_DIR = ASSETS_DIR / "shell"
PROPS_DIR = ASSETS_DIR / "props"
MANIFEST_PATH = ASSETS_DIR / "props_manifest.json"


def estimate_magenta_bg(arr: np.ndarray) -> Tuple[float, float, float]:
    """Estimate exact magenta background RGB from image border strips."""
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
    r, g, b = border[:, 0], border[:, 1], border[:, 2]
    m_score = np.minimum(r, b) - g
    mag_px = border[m_score > 80.0]
    if len(mag_px) < 20:
        return (255.0, 0.0, 255.0)
    med = np.median(mag_px, axis=0)
    return (float(med[0]), float(med[1]), float(med[2]))


def flood_fill_exterior(is_bg: np.ndarray) -> np.ndarray:
    """4-connected exterior flood fill from all 4 borders of the crop."""
    labeled, _ = ndimage.label(is_bg)
    border_labels = np.unique(
        np.concatenate([labeled[0, :], labeled[-1, :], labeled[:, 0], labeled[:, -1]])
    )
    border_labels = border_labels[border_labels > 0]
    return np.isin(labeled, border_labels)


def chroma_key_magenta(
    crop_img: Image.Image,
    bg_rgb: Tuple[float, float, float],
    key_interior_magenta: bool = True,
) -> Image.Image:
    """
    Remove flat solid #FF00FF magenta background while preserving full muted-color RGB pixel art.
    Handles JPEG edge blending cleanly and despills any residual magenta cast on outline pixels.
    """
    arr = np.array(crop_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    r_bg, g_bg, b_bg = bg_rgb
    rb_bg = 0.5 * (r_bg + b_bg)
    m_bg = max(rb_bg - g_bg, 120.0)

    min_rb = np.minimum(r, b)
    avg_rb = 0.5 * (r + b)
    m_excess = min_rb - g  # positive only when BOTH R and B exceed G (magenta/purple)
    m_diff = avg_rb - g

    # Definite magenta background pixels (including JPEG compression bleed near #FF00FF)
    is_bg_cand = (m_excess > 30.0) & (m_diff > 45.0) & (min_rb > 95.0)
    exterior_bg = flood_fill_exterior(is_bg_cand)

    interior_bg = np.zeros_like(exterior_bg)
    if key_interior_magenta:
        strong_mag = (m_excess > 45.0) & (m_diff > 58.0) & (min_rb > 110.0)
        interior_bg = strong_mag & (~exterior_bg)

    bg_region = exterior_bg | interior_bg

    # 3px edge band around keyed-out magenta gets clean alpha ramp & spill removal
    struct = np.ones((3, 3), dtype=bool)
    edge_band = ndimage.binary_dilation(bg_region, structure=struct, iterations=3) & (~bg_region)

    alpha = np.ones_like(r, dtype=np.float32)
    alpha[bg_region] = 0.0

    # Any fringe pixel in edge_band with magenta bias gets smooth alpha & outline recovery
    edge_mag = edge_band & (m_excess > 6.0)
    bg_frac = np.clip(m_diff / m_bg, 0.0, 1.0)
    # Crisp pixel-art edge curve: drop soft magenta halos quickly so outlines stay sharp
    soft_a = np.clip(1.0 - bg_frac * 1.45, 0.0, 1.0)
    alpha[edge_mag] = soft_a[edge_mag]

    # Un-premultiply RGB on edge_mag pixels to strip out background #FF00FF contribution
    out_r = r.copy()
    out_g = g.copy()
    out_b = b.copy()

    safe_a = np.maximum(alpha, 0.12)
    un_r = np.clip((r - (1.0 - alpha) * r_bg) / safe_a, 0.0, 255.0)
    un_g = np.clip((g - (1.0 - alpha) * g_bg) / safe_a, 0.0, 255.0)
    un_b = np.clip((b - (1.0 - alpha) * b_bg) / safe_a, 0.0, 255.0)

    out_r = np.where(edge_mag, un_r, out_r)
    out_g = np.where(edge_mag, un_g, out_g)
    out_b = np.where(edge_mag, un_b, out_b)

    # Global strict magenta despill across all surviving foreground pixels:
    # None of our muted palette colors have both R and B strongly above G.
    # For any pixel where min(R, B) > G + 10, pull the excess magenta channel down cleanly
    # toward charcoal-indigo outline (#262430) or neutral luminance.
    fg_mag = (np.minimum(out_r, out_b) - out_g) > 10.0
    if np.any(fg_mag):
        # On boundary pixels with magenta spill, blend cleanly toward dark outline #262430
        spill_amt = np.clip((np.minimum(out_r, out_b) - out_g - 8.0) / 40.0, 0.0, 1.0)
        cap_r = out_g + 8.0
        cap_b = out_g + 12.0  # slight cool indigo allowance (#262430 has B=G+12)
        out_r = np.where(fg_mag, np.minimum(out_r, cap_r), out_r)
        out_b = np.where(fg_mag, np.minimum(out_b, cap_b), out_b)
        # Darken fringe outlines slightly where spill was heavy so outlines stay crisp
        edge_heavy = edge_band & fg_mag & (spill_amt > 0.25)
        out_r = np.where(edge_heavy, out_r * 0.65 + 38.0 * 0.35, out_r)
        out_g = np.where(edge_heavy, out_g * 0.65 + 36.0 * 0.35, out_g)
        out_b = np.where(edge_heavy, out_b * 0.65 + 48.0 * 0.35, out_b)

    # Clean semi-transparent very low alpha specks
    out_a = np.clip(alpha * 255.0, 0.0, 255.0)
    trans = out_a < 24.0
    out_r[trans] = 0.0
    out_g[trans] = 0.0
    out_b[trans] = 0.0
    out_a[trans] = 0.0

    rgba = np.stack([out_r, out_g, out_b, out_a], axis=-1).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def remove_small_specks(img: Image.Image, min_pixels: int = 24, keep_upper_steam: bool = False) -> Image.Image:
    """Remove tiny stray noise specks while preserving intentional small details (e.g. ramen steam)."""
    arr = np.array(img)
    h, w, _ = arr.shape
    fg = arr[:, :, 3] > 32
    labeled, ncomp = ndimage.label(fg)
    if ncomp <= 1:
        return img
    sizes = ndimage.sum(fg, labeled, range(1, ncomp + 1))
    max_sz = int(max(sizes))
    thresh = min(min_pixels, max(6, max_sz // 250))
    for i, sz in enumerate(sizes, start=1):
        if sz < thresh:
            if keep_upper_steam:
                ys, _ = np.where(labeled == i)
                # Keep crisp cream steam wisps in upper 38% of ramen_bar
                if len(ys) >= 10 and ys.mean() < h * 0.38:
                    continue
            arr[labeled == i] = (0, 0, 0, 0)
    return Image.fromarray(arr, mode="RGBA")


def trim_alpha(img: Image.Image, alpha_thresh: int = 24) -> Image.Image:
    """Tightly crop to non-transparent bounding box."""
    arr = np.array(img)
    ys, xs = np.where(arr[:, :, 3] >= alpha_thresh)
    if len(xs) == 0:
        return img
    return img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def apply_glass_translucency(img: Image.Image, mode: str) -> Image.Image:
    """
    Give interior glass panes of glass shells subtle translucency so starry space & cats look alive,
    while keeping steel frames, ribs, rivets, and floor decks 100% opaque.
    """
    arr = np.array(img, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    h, w = a.shape
    yy, xx = np.indices((h, w))

    if mode == "pod_sphere":
        # Inside the circular bubble (right of left docking collar x > 0.24*w):
        # Pale-teal glass pixels are relatively bright & cool-cyan (G >= R and B >= R - 6, luma > 135)
        # while steel rim/collar/outline is darker or more neutral slate.
        luma = 0.299 * r + 0.587 * g + 0.114 * b
        # Identify bright pale-teal glass interior (excluding dark outlines and mid-dark steel rim)
        is_pale_glass = (
            (a > 200)
            & (xx > w * 0.22)
            & (luma > 142.0)
            & ((g - r) > -4.0)
            & ((b - r) > -4.0)
        )
        # Keep crisp specular highlight spots slightly more visible (~210 alpha), rest ~128 translucent!
        is_spec = is_pale_glass & (luma > 218.0)
        new_a = a.copy()
        new_a[is_pale_glass] = 132.0
        new_a[is_spec] = 208.0
        # Shift glass tint gently toward calm muted pale-teal (#79A2AB) so cats pop clearly over it
        arr[:, :, 0] = np.where(is_pale_glass & (~is_spec), r * 0.72 + 100.0 * 0.28, r)
        arr[:, :, 1] = np.where(is_pale_glass & (~is_spec), g * 0.78 + 146.0 * 0.22, g)
        arr[:, :, 2] = np.where(is_pale_glass & (~is_spec), b * 0.80 + 156.0 * 0.20, b)
        arr[:, :, 3] = new_a

    elif mode == "wall_glass":
        # Arched glass conservatory panes above the floor deck (y < 0.74*h):
        # Muted dark-teal glass pixels have G > R and B > R, mid-dark luma (45..115),
        # distinct from steel ribs (more neutral gray/slate where B-G is larger or R~G~B) and outlines (<44).
        luma = 0.299 * r + 0.587 * g + 0.114 * b
        is_glass_pane = (
            (a > 200)
            & (yy < h * 0.73)
            & (xx > w * 0.06)
            & (xx < w * 0.94)
            & (luma > 42.0)
            & (luma < 118.0)
            & ((g - r) > 7.0)
            & ((b - r) > 9.0)
        )
        # Slight smooth translucency (alpha ~192) so deep starry space peeks subtly behind glass!
        arr[:, :, 3] = np.where(is_glass_pane, 192.0, a)

    elif mode == "pod_dome":
        # Hemispherical observatory dome glass panes above floor deck (y < 0.70*h, x > 0.20*w)
        luma = 0.299 * r + 0.587 * g + 0.114 * b
        is_dome_glass = (
            (a > 200)
            & (yy < h * 0.69)
            & (xx > w * 0.22)
            & (xx < w * 0.94)
            & (luma > 34.0)
            & (luma < 92.0)
            & ((b - r) > 8.0)
            & ((g - r) > 1.0)
        )
        arr[:, :, 3] = np.where(is_dome_glass, 188.0, a)

    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8), mode="RGBA")


def post_downsample_hygiene(img: Image.Image, preserve_translucent: bool = False) -> Image.Image:
    """
    Clean up any faint anti-aliased halo or residual magenta after LANCZOS downsampling.
    Guarantees 0 magenta spill pixels and razor-clean pixel edges.
    """
    arr = np.array(img, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]

    # Drop whisper-faint exterior fringe (< 28 alpha)
    drop = a < 28.0
    a[drop] = 0.0
    r[drop] = 0.0
    g[drop] = 0.0
    b[drop] = 0.0

    # Snap nearly-opaque pixels to crisp 255 (unless inside translucent glass)
    if not preserve_translucent:
        a = np.where(a >= 190.0, 255.0, a)
        # Crisp pixel-art edge curve on remaining semi-transparent perimeter pixels
        mid = (a >= 28.0) & (a < 190.0)
        a = np.where(mid, np.where(a >= 112.0, 255.0, 0.0), a)
        zeroed = a == 0.0
        r[zeroed] = 0.0
        g[zeroed] = 0.0
        b[zeroed] = 0.0
    else:
        # Keep intentional translucent glass (110..225), only crisp up exterior border fringe (<95)
        fringe = (a >= 28.0) & (a < 95.0)
        a = np.where(fringe, 0.0, a)
        r = np.where(a == 0.0, 0.0, r)
        g = np.where(a == 0.0, 0.0, g)
        b = np.where(a == 0.0, 0.0, b)

    # Final mathematical magenta-spill clamp on ALL visible pixels
    vis = a > 0.0
    mag_spill = vis & ((np.minimum(r, b) - g) > 12.0)
    if np.any(mag_spill):
        r = np.where(mag_spill, np.minimum(r, g + 8.0), r)
        b = np.where(mag_spill, np.minimum(b, g + 12.0), b)

    return Image.fromarray(np.stack([r, g, b, a], axis=-1).astype(np.uint8), mode="RGBA")


def place_in_canvas(
    img: Image.Image,
    target_w: int,
    target_h: int,
    fit_mode: str = "contain",
    align_x: str = "center",
    align_y: str = "bottom",
    pad_x: int = 0,
    pad_y: int = 0,
    preserve_translucent: bool = False,
) -> Image.Image:
    """Resize cleanly with LANCZOS and place into exact target_w x target_h RGBA canvas."""
    w, h = img.size
    avail_w = max(1, target_w - pad_x * 2)
    avail_h = max(1, target_h - pad_y * 2)

    if fit_mode == "stretch":
        nw, nh = avail_w, avail_h
    else:
        scale = min(avail_w / float(w), avail_h / float(h))
        nw = max(1, int(round(w * scale)))
        nh = max(1, int(round(h * scale)))

    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    resized = post_downsample_hygiene(resized, preserve_translucent=preserve_translucent)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    if align_x == "left":
        ox = pad_x
    elif align_x == "right":
        ox = target_w - pad_x - nw
    else:
        ox = (target_w - nw) // 2

    if align_y == "top":
        oy = pad_y
    elif align_y == "bottom":
        oy = target_h - pad_y - nh
    else:
        oy = (target_h - nh) // 2

    canvas.alpha_composite(resized, (ox, oy))
    return canvas


def audit_png_hygiene(img: Image.Image) -> Dict[str, float]:
    """Verify 0 magenta spill pixels and check saturation/alpha hygiene."""
    arr = np.array(img, dtype=np.float32)
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    vis = a > 0
    vis_count = int(vis.sum())
    if vis_count == 0:
        return {"visible_px": 0, "magenta_spill_px": 0, "mean_sat": 0.0}

    # Strict magenta spill check: both R and B strongly higher than G
    mag = vis & ((r - g) > 22.0) & ((b - g) > 22.0) & (np.minimum(r, b) > 75.0)
    mag_count = int(mag.sum())

    # HSV saturation check on visible pixels (ensure low-saturation muted palette)
    cmax = np.maximum(np.maximum(r, g), b)
    cmin = np.minimum(np.minimum(r, g), b)
    sat = np.where(cmax > 1.0, (cmax - cmin) / np.maximum(cmax, 1.0), 0.0)
    mean_sat = float(sat[vis].mean())
    return {
        "visible_px": vis_count,
        "magenta_spill_px": mag_count,
        "mean_sat": round(mean_sat, 3),
    }


def make_checker(w: int, h: int, cell: int = 8) -> Image.Image:
    yy, xx = np.indices((h, w))
    chk = ((xx // cell) + (yy // cell)) % 2 == 0
    arr = np.zeros((h, w, 3), dtype=np.uint8)
    arr[chk] = (52, 56, 68)
    arr[~chk] = (38, 42, 52)
    return Image.fromarray(arr, mode="RGB")


def build_qa_contact_sheet(
    shells: Dict[str, Image.Image],
    props: Dict[str, Image.Image],
    audit_log: Dict[str, Dict[str, float]],
    qa_path: Path,
) -> None:
    """
    Build a high-clarity composite QA sheet showing:
      - Row 1 & 2: All 7 empty modular architectural shells on deep space #141622 + checkerboard
      - Row 3 & 4: All 11 independent movable props on alternating dark/light/checker tiles
      - Row 5: Live modular composition mockup (shells + props assembled together, proving scale & alignment!)
    """
    qa_w, qa_h = 1280, 1280
    qa = Image.new("RGBA", (qa_w, qa_h), (20, 22, 34, 255))
    draw = ImageDraw.Draw(qa)

    def draw_card(im: Image.Image, x: int, y: int, bw: int, bh: int, title: str, sub: str, bg_mode: str = "space"):
        if bg_mode == "checker":
            qa.alpha_composite(make_checker(bw, bh - 28, 10).convert("RGBA"), (x, y))
        elif bg_mode == "cream":
            draw.rectangle([x, y, x + bw, y + bh - 28], fill=(232, 223, 206, 255))
        else:
            draw.rectangle([x, y, x + bw, y + bh - 28], fill=(20, 22, 34, 255))
        draw.rectangle([x, y, x + bw, y + bh], outline=(88, 99, 117, 255))
        draw.rectangle([x, y + bh - 28, x + bw, y + bh], fill=(28, 31, 44, 255))

        iw, ih = im.size
        avail_w, avail_h = bw - 12, bh - 38
        scale = min(avail_w / max(1, iw), avail_h / max(1, ih))
        # Use integer/nearest scaling when upscaling to keep pixel crispness
        if scale >= 1.5:
            scale = float(int(scale))
            im_r = im.resize((int(iw * scale), int(ih * scale)), Image.Resampling.NEAREST)
        elif scale < 1.0:
            im_r = im.resize((max(1, int(iw * scale)), max(1, int(ih * scale))), Image.Resampling.NEAREST)
        else:
            im_r = im
        ox = x + (bw - im_r.width) // 2
        oy = y + (bh - 28 - im_r.height) // 2
        qa.alpha_composite(im_r, (ox, oy))
        draw.text((x + 6, y + bh - 25), title, fill=(232, 223, 206, 255))
        draw.text((x + 6, y + bh - 13), sub, fill=(140, 166, 130, 255))

    draw.text((16, 10), "V5 ART KIT — 7 EMPTY ARCHITECTURAL SHELLS (NO BAKED FURNITURE)", fill=(226, 185, 111, 255))
    shell_order = [
        "wall_bright", "wall_glass", "wall_dark", "spine_segment",
        "elevator_cab", "pod_sphere_shell", "pod_dome_shell",
    ]
    for idx, key in enumerate(shell_order):
        im = shells[key]
        row = idx // 4
        col = idx % 4
        bx = 16 + col * 312
        by = 32 + row * 204
        aud = audit_log[f"shell/{key}"]
        bg_m = "checker" if key in ("wall_glass", "pod_sphere_shell", "pod_dome_shell") else "space"
        draw_card(
            im, bx, by, 300, 194,
            f"shell/{key} ({im.width}x{im.height})",
            f"mag={aud['magenta_spill_px']} sat={aud['mean_sat']}",
            bg_mode=bg_m,
        )

    draw.text((16, 448), "V5 ART KIT — 11 INDEPENDENT MODULAR PROPS (TRANSPARENT RGBA, 0 MAGENTA SPILL)", fill=(226, 185, 111, 255))
    prop_order = [
        "reactor", "ramen_bar", "planter", "hanging_pots", "cardboard", "workbench",
        "window", "fish_sign", "telescope", "top_crane", "blindbox",
    ]
    for idx, key in enumerate(prop_order):
        im = props[key]
        row = idx // 6
        col = idx % 6
        bx = 16 + col * 208
        by = 470 + row * 184
        aud = audit_log[f"props/{key}"]
        bg_m = "cream" if idx % 3 == 1 else ("checker" if idx % 3 == 2 else "space")
        draw_card(
            im, bx, by, 198, 174,
            f"{key} ({im.width}x{im.height})",
            f"mag={aud['magenta_spill_px']} sat={aud['mean_sat']}",
            bg_mode=bg_m,
        )

    # Bottom Mockup: Live Modular Station Assembly (at 1x native 2x-retina pixels = 216x148 rooms!)
    draw.text((16, 846), "LIVE MODULAR ASSEMBLY VERIFICATION (1:1 NATIVE 2X PIXELS — SHELLS + INDEPENDENT PROPS)", fill=(226, 185, 111, 255))
    mock_x, mock_y, mock_w, mock_h = 16, 868, 1248, 396
    draw.rectangle([mock_x, mock_y, mock_x + mock_w, mock_y + mock_h], fill=(20, 22, 34, 255), outline=(88, 99, 117, 255))

    # Draw subtle starry space in mockup
    rng = np.random.default_rng(42)
    for _ in range(90):
        sx = int(rng.integers(mock_x + 8, mock_x + mock_w - 8))
        sy = int(rng.integers(mock_y + 8, mock_y + mock_h - 8))
        sc = (232, 223, 206, 180) if rng.random() > 0.35 else (226, 185, 111, 160)
        draw.rectangle([sx, sy, sx + 1, sy + 1], fill=sc)

    # Assemble a 2-deck modular station on the LEFT half of the mockup
    spine_x = mock_x + 250
    deck0_y = mock_y + 100
    deck1_y = deck0_y + 148

    # Spine segments + top crane + elevator cab
    qa.alpha_composite(shells["spine_segment"], (spine_x, deck0_y))
    qa.alpha_composite(shells["spine_segment"], (spine_x, deck1_y))
    qa.alpha_composite(shells["elevator_cab"], (spine_x + (104 - 76) // 2, deck0_y + 38))
    crane = props["top_crane"]
    qa.alpha_composite(crane, (spine_x + (104 - crane.width) // 2 + 18, deck0_y - crane.height + 6))
    qa.alpha_composite(props["blindbox"], (spine_x - 190, mock_y + 20))

    # Deck 0 Left: wall_glass + planter + hanging_pots + window
    d0l_x = spine_x - 216
    qa.alpha_composite(shells["wall_glass"], (d0l_x, deck0_y))
    qa.alpha_composite(props["hanging_pots"], (d0l_x + 24, deck0_y + 18))
    qa.alpha_composite(props["planter"], (d0l_x + 20, deck0_y + 128 - props["planter"].height))
    qa.alpha_composite(props["planter"], (d0l_x + 114, deck0_y + 128 - props["planter"].height))

    # Deck 0 Right: wall_bright + ramen_bar + fish_sign + window
    d0r_x = spine_x + 104
    qa.alpha_composite(shells["wall_bright"], (d0r_x, deck0_y))
    qa.alpha_composite(props["window"], (d0r_x + 144, deck0_y + 26))
    qa.alpha_composite(props["fish_sign"], (d0r_x + 40, deck0_y + 20))
    qa.alpha_composite(props["ramen_bar"], (d0r_x + 24, deck0_y + 128 - props["ramen_bar"].height))

    # Deck 1 Left: wall_bright + reactor + workbench
    qa.alpha_composite(shells["wall_bright"], (d0l_x, deck1_y))
    qa.alpha_composite(props["reactor"], (d0l_x + 18, deck1_y + 128 - props["reactor"].height))
    qa.alpha_composite(props["workbench"], (d0l_x + 108, deck1_y + 128 - props["workbench"].height))

    # Deck 1 Right: pod_sphere_shell welded flush at x = spine_x + 104
    qa.alpha_composite(shells["pod_sphere_shell"], (d0r_x, deck1_y - 10))

    # Right side of mockup: Deck 2 combos (wall_bright + cardboard + planter, pod_dome_shell + telescope, wall_dark)
    rx = mock_x + 630
    qa.alpha_composite(shells["wall_bright"], (rx, deck0_y))
    qa.alpha_composite(props["window"], (rx + 146, deck0_y + 26))
    qa.alpha_composite(props["cardboard"], (rx + 20, deck0_y + 128 - props["cardboard"].height))
    qa.alpha_composite(props["planter"], (rx + 112, deck0_y + 128 - props["planter"].height))

    qa.alpha_composite(shells["spine_segment"], (rx + 216, deck0_y))
    qa.alpha_composite(shells["spine_segment"], (rx + 216, deck1_y))

    qa.alpha_composite(shells["pod_dome_shell"], (rx + 320, deck0_y - 10))
    qa.alpha_composite(props["telescope"], (rx + 320 + 74, deck0_y - 10 + 130 - props["telescope"].height))

    qa.alpha_composite(shells["wall_dark"], (rx, deck1_y))
    qa.alpha_composite(shells["wall_dark"], (rx + 320, deck1_y))

    qa_path.parent.mkdir(parents=True, exist_ok=True)
    qa.save(qa_path)
    print(f"[qa] Saved visual contact sheet -> {qa_path}")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--raw-dir",
        required=True,
        help="Directory containing sheet1_shells_rooms.jpg .. sheet4_props_small.jpg",
    )
    parser.add_argument(
        "--qa-out",
        default=str(V5_DIR / "qa_props_contact_sheet.png"),
        help="Output path for visual QA contact sheet PNG",
    )
    args = parser.parse_args()

    raw_dir = Path(args.raw_dir)
    SHELL_DIR.mkdir(parents=True, exist_ok=True)
    PROPS_DIR.mkdir(parents=True, exist_ok=True)

    # Load all 4 sheets & estimate exact magenta background RGB
    sheets: Dict[str, Tuple[Image.Image, Tuple[float, float, float]]] = {}
    for sname in ("sheet1_shells_rooms", "sheet2_shells_pods", "sheet3_props_floor", "sheet4_props_small"):
        p = raw_dir / f"{sname}.jpg"
        if not p.exists():
            p = raw_dir / f"{sname}.png"
        im = Image.open(p).convert("RGB")
        bg = estimate_magenta_bg(np.array(im))
        sheets[sname] = (im, bg)
        print(f"[sheet] {sname}: {im.size[0]}x{im.size[1]}, bg_rgb=({bg[0]:.1f},{bg[1]:.1f},{bg[2]:.1f})")

    # Extraction specs: (sheet, [x0, y0, x1, y1], target_w, target_h, fit_mode, align_x, align_y, options)
    shell_specs = {
        "wall_bright": {
            "sheet": "sheet1_shells_rooms",
            "box": (0.01, 0.02, 0.49, 0.48),
            "size": (216, 148),
            "fit": "stretch",
            "align_x": "center",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": None,
            "name": "标准亮舱",
            "floorY": 128,
            "ceilY": 18,
        },
        "wall_glass": {
            "sheet": "sheet1_shells_rooms",
            "box": (0.51, 0.02, 0.99, 0.48),
            "size": (216, 148),
            "fit": "stretch",
            "align_x": "center",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": "wall_glass",
            "name": "玻璃温室",
            "floorY": 128,
            "ceilY": 20,
        },
        "wall_dark": {
            "sheet": "sheet1_shells_rooms",
            "box": (0.01, 0.51, 0.49, 0.98),
            "size": (216, 148),
            "fit": "stretch",
            "align_x": "center",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": None,
            "name": "停电暗舱",
            "floorY": 128,
            "ceilY": 18,
        },
        "spine_segment": {
            "sheet": "sheet1_shells_rooms",
            "box": (0.55, 0.51, 0.95, 0.98),
            "size": (104, 148),
            "fit": "stretch",
            "align_x": "center",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": None,
            "name": "中央电梯井",
        },
        "elevator_cab": {
            "sheet": "sheet2_shells_pods",
            "box": (0.12, 0.50, 0.48, 0.99),
            "size": (76, 92),
            "fit": "contain",
            "align_x": "center",
            "align_y": "bottom",
            "key_interior": True,
            "glass_mode": None,
            "name": "玻璃电梯厢",
        },
        "pod_sphere_shell": {
            "sheet": "sheet2_shells_pods",
            "box": (0.08, 0.02, 0.48, 0.49),
            "size": (216, 168),
            "fit": "contain",
            "align_x": "left",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": "pod_sphere",
            "name": "零重力球舱",
            "centerX": 122,
            "centerY": 84,
            "radius": 68,
        },
        "pod_dome_shell": {
            "sheet": "sheet2_shells_pods",
            "box": (0.50, 0.04, 0.92, 0.49),
            "size": (216, 168),
            "fit": "contain",
            "align_x": "left",
            "align_y": "center",
            "key_interior": False,
            "glass_mode": "pod_dome",
            "name": "天文穹顶舱",
            "floorY": 130,
        },
    }

    prop_specs = {
        "reactor": {
            "sheet": "sheet3_props_floor",
            "box": (0.02, 0.03, 0.32, 0.49),
            "size": (84, 96),
            "align_y": "bottom",
            "slot": "floor",
            "name": "等离子反应堆",
            "key_interior": True,
        },
        "ramen_bar": {
            "sheet": "sheet3_props_floor",
            "box": (0.34, 0.05, 0.66, 0.49),
            "size": (120, 78),
            "align_y": "bottom",
            "slot": "floor",
            "name": "猫鱼拉面吧",
            "key_interior": True,
            "keep_upper_steam": True,
        },
        "planter": {
            "sheet": "sheet3_props_floor",
            "box": (0.68, 0.06, 0.98, 0.49),
            "size": (88, 66),
            "align_y": "bottom",
            "slot": "floor",
            "name": "猫薄荷花箱",
            "key_interior": True,
        },
        "hanging_pots": {
            "sheet": "sheet4_props_small",
            "box": (0.14, 0.02, 0.50, 0.52),
            "size": (60, 56),
            "align_y": "top",
            "slot": "ceiling",
            "name": "悬吊陶盆",
            "key_interior": True,
        },
        "cardboard": {
            "sheet": "sheet3_props_floor",
            "box": (0.02, 0.52, 0.33, 0.98),
            "size": (88, 72),
            "align_y": "bottom",
            "slot": "floor",
            "name": "纸箱猫窝",
            "key_interior": True,
        },
        "workbench": {
            "sheet": "sheet3_props_floor",
            "box": (0.34, 0.52, 0.66, 0.98),
            "size": (92, 86),
            "align_y": "bottom",
            "slot": "floor",
            "name": "维修工作台",
            "key_interior": True,
        },
        "window": {
            "sheet": "sheet4_props_small",
            "box": (0.52, 0.04, 0.84, 0.50),
            "size": (52, 52),
            "align_y": "center",
            "slot": "wall",
            "name": "圆舷窗",
            "key_interior": False,
        },
        "fish_sign": {
            "sheet": "sheet4_props_small",
            "box": (0.16, 0.54, 0.50, 0.94),
            "size": (62, 46),
            "align_y": "top",
            "slot": "wall",
            "name": "小鱼招牌",
            "key_interior": True,
        },
        "telescope": {
            "sheet": "sheet3_props_floor",
            "box": (0.68, 0.52, 0.98, 0.98),
            "size": (96, 84),
            "align_y": "bottom",
            "slot": "floor",
            "name": "天文望远镜",
            "key_interior": True,
        },
        "top_crane": {
            "sheet": "sheet2_shells_pods",
            "box": (0.50, 0.50, 0.92, 0.98),
            "size": (148, 112),
            "align_y": "bottom",
            "slot": "roof",
            "name": "电磁抓斗吊机",
            "key_interior": True,
        },
        "blindbox": {
            "sheet": "sheet4_props_small",
            "box": (0.52, 0.54, 0.84, 0.94),
            "size": (64, 64),
            "align_y": "center",
            "slot": "space",
            "name": "星际补给盲盒",
            "key_interior": False,
        },
    }

    extracted_shells: Dict[str, Image.Image] = {}
    extracted_props: Dict[str, Image.Image] = {}
    audit_log: Dict[str, Dict[str, float]] = {}

    manifest_shell: Dict[str, Dict] = {}
    manifest_props: Dict[str, Dict] = {}

    total_magenta_spill = 0

    for key, spec in shell_specs.items():
        sh, bg = sheets[spec["sheet"]]
        sw, sh_h = sh.size
        x0, y0, x1, y1 = spec["box"]
        crop = sh.crop((int(x0 * sw), int(y0 * sh_h), int(x1 * sw), int(y1 * sh_h)))
        keyed = chroma_key_magenta(crop, bg, key_interior_magenta=spec["key_interior"])
        cleaned = remove_small_specks(keyed, min_pixels=28)
        trimmed = trim_alpha(cleaned)
        if spec["glass_mode"]:
            trimmed = apply_glass_translucency(trimmed, spec["glass_mode"])
        tw, th = spec["size"]
        final = place_in_canvas(
            trimmed, tw, th,
            fit_mode=spec["fit"],
            align_x=spec["align_x"],
            align_y=spec["align_y"],
            preserve_translucent=(spec["glass_mode"] is not None),
        )
        out_path = SHELL_DIR / f"{key}.png"
        final.save(out_path, optimize=True)
        extracted_shells[key] = final
        aud = audit_png_hygiene(final)
        audit_log[f"shell/{key}"] = aud
        total_magenta_spill += int(aud["magenta_spill_px"])
        entry = {
            "path": f"assets/shell/{key}.png",
            "w": tw,
            "h": th,
            "name": spec["name"],
        }
        for extra_k in ("floorY", "ceilY", "centerX", "centerY", "radius"):
            if extra_k in spec:
                entry[extra_k] = spec[extra_k]
        manifest_shell[key] = entry
        print(f"  [shell] {key:18s} src={trimmed.size[0]:4d}x{trimmed.size[1]:<4d} -> {tw}x{th} | mag={aud['magenta_spill_px']} sat={aud['mean_sat']}")

    for key, spec in prop_specs.items():
        sh, bg = sheets[spec["sheet"]]
        sw, sh_h = sh.size
        x0, y0, x1, y1 = spec["box"]
        crop = sh.crop((int(x0 * sw), int(y0 * sh_h), int(x1 * sw), int(y1 * sh_h)))
        keyed = chroma_key_magenta(crop, bg, key_interior_magenta=spec["key_interior"])
        cleaned = remove_small_specks(
            keyed, min_pixels=24, keep_upper_steam=spec.get("keep_upper_steam", False)
        )
        trimmed = trim_alpha(cleaned)
        tw, th = spec["size"]
        final = place_in_canvas(
            trimmed, tw, th,
            fit_mode="contain",
            align_x="center",
            align_y=spec["align_y"],
            preserve_translucent=False,
        )
        out_path = PROPS_DIR / f"prop_{key}.png"
        final.save(out_path, optimize=True)
        extracted_props[key] = final
        aud = audit_png_hygiene(final)
        audit_log[f"props/{key}"] = aud
        total_magenta_spill += int(aud["magenta_spill_px"])
        manifest_props[key] = {
            "path": f"assets/props/prop_{key}.png",
            "w": tw,
            "h": th,
            "slot": spec["slot"],
            "name": spec["name"],
        }
        print(f"  [prop ] {key:18s} src={trimmed.size[0]:4d}x{trimmed.size[1]:<4d} -> {tw}x{th} | slot={spec['slot']:7s} | mag={aud['magenta_spill_px']} sat={aud['mean_sat']}")

    manifest = {
        "version": "v5-pixel-props-1",
        "scale": 2,
        "roomInner": {
            "floorY": 128,
            "ceilY": 18,
            "leftX": 16,
            "rightX": 200,
        },
        "shell": manifest_shell,
        "props": manifest_props,
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[manifest] Wrote {MANIFEST_PATH}")
    print(f"[audit] TOTAL magenta spill pixels across all 18 PNGs = {total_magenta_spill}")
    if total_magenta_spill > 0:
        raise SystemExit(f"ERROR: Found {total_magenta_spill} magenta spill pixels!")

    build_qa_contact_sheet(extracted_shells, extracted_props, audit_log, Path(args.qa_out))


if __name__ == "__main__":
    main()
