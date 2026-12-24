#!/usr/bin/env python3
"""
extract_cats.py — Starship Cat City v5 Art Kit: Chibi Pixel Cat Bodies & Hats Pipeline.

Supports:
  --gen-bodies   Generate Sheet 1 (6 bare chibi pixel cat bodies, 3x2 grid) via Gemini NB3
  --gen-hats     Generate Sheet 2 (6 modular chibi pixel hats, 3x2 grid) via Gemini NB3
  --extract      Extract, chroma-key (zero magenta spill), align to 128x128 zero-offset canvas,
                 write v5_art_kit/assets/cats_manifest.json, and render 6x6 QA matrix
"""

from __future__ import annotations

import argparse
import base64
import json
import os
from collections import deque
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import numpy as np
import requests
from PIL import Image, ImageDraw

V5_DIR = Path(__file__).resolve().parent.parent
ASSETS_DIR = V5_DIR / "assets"
CATS_DIR = ASSETS_DIR / "cats"
MANIFEST_PATH = ASSETS_DIR / "cats_manifest.json"

BRAIN_DIR = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\93af709f-2d56-4f24-9c54-0d1351ad7cad"
)
SCRATCH_DIR = BRAIN_DIR / "scratch"
REF_IMAGE_PATH = Path(
    r"C:\Users\Administrator\.gemini\antigravity\brain\36ff07d2-ed68-46a5-abf1-b8b0b1921f3b\.user_uploaded\media_1797923182025_419c5d29.png"
)

NB3_MODEL = "gemini-nano-banana-3"

BODY_SPECS = [
    ("cream", "奶油白猫"),
    ("ginger", "暖橘斑猫"),
    ("calico", "三花猫"),
    ("tuxedo", "奶牛黑猫"),
    ("tabby", "灰虎斑猫"),
    ("eva", "宇航员猫"),
]

HAT_SPECS = [
    ("beanie", "砖红毛线帽"),
    ("chef", "主厨高帽"),
    ("hardhat", "工程安全帽"),
    ("goggles", "飞行员护目镜"),
    ("captain", "舰长帽"),
    ("helmet", "太空玻璃头盔"),
]


def call_nb3_generate(
    prompt: str,
    ref_images: List[Path],
    out_path: Path,
    aspect_ratio: str = "4:3",
    image_size: str = "2K",
) -> Path:
    api_key = os.environ.get("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError("GEMINI_API_KEY environment variable is not set")

    parts: List[Dict] = []
    for rp in ref_images:
        if rp.exists():
            b64 = base64.b64encode(rp.read_bytes()).decode("ascii")
            mime = "image/png" if rp.suffix.lower() == ".png" else "image/jpeg"
            parts.append({"inlineData": {"mimeType": mime, "data": b64}})
    parts.append({"text": prompt})

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{NB3_MODEL}:generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseModalities": ["IMAGE", "TEXT"],
            "imageConfig": {
                "aspectRatio": aspect_ratio,
                "imageSize": image_size,
            },
        },
    }

    print(f"[NB3] Calling {NB3_MODEL} ({aspect_ratio}, {image_size}) -> {out_path.name} ...")
    resp = requests.post(url, json=payload, timeout=180)
    if resp.status_code != 200:
        raise RuntimeError(f"NB3 HTTP {resp.status_code}: {resp.text[:800]}")

    data = resp.json()
    img_bytes = None
    text_notes = []
    for cand in data.get("candidates", []):
        for p in cand.get("content", {}).get("parts", []):
            if "inlineData" in p and p["inlineData"].get("data"):
                img_bytes = base64.b64decode(p["inlineData"]["data"])
            elif "text" in p:
                text_notes.append(p["text"])
    if text_notes:
        print("[NB3 note]", " ".join(text_notes)[:300])
    if not img_bytes:
        raise RuntimeError(f"No image returned by NB3: {json.dumps(data)[:600]}")

    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_bytes(img_bytes)
    im = Image.open(out_path)
    print(f"[NB3] Saved {out_path} ({im.size[0]}x{im.size[1]}, {im.mode})")
    return out_path


def generate_bodies_sheet(out_path: Path) -> Path:
    prompt = (
        "Using the attached pixel art character image strictly as the PROPORTION, OUTLINE, AND COLOR PALETTE ANCHOR, "
        "create a clean 2D retro pixel art sprite sheet of 6 distinct super-cute ultra-compact 2-head-tall chibi pixel cats "
        "arranged in a spacious 3 columns by 2 rows grid on a SOLID FLAT BRIGHT MAGENTA (#FF00FF) chroma-key background.\n\n"
        "STRICT STYLE & PROPORTION RULES (match the attached reference!):\n"
        "- Ultra-compact 2-head-tall chibi pixel proportion: HUGE round wide cat head (~65% of total height) with two small cute triangular cat ears on top, "
        "and a TINY stubby body with two tiny stubby feet (~35% of total height), just like the tiny chibi proportions in the reference image.\n"
        "- Minimalist cute dark vertical dot/pill eyes on a clean warm face, tiny subtle nose/blush, crisp closed 1px dark charcoal-indigo outline (#262430).\n"
        "- Warm MUTED LOW-SATURATION retro 16-bit indie pixel art palette (earthy desaturated cream, terracotta, dusty slate, charcoal — NO neon, NO high saturation, NO gradients, NO blurry painting).\n"
        "- ALL 6 cats MUST have COMPLETELY BARE HEADS (NO hats, NO beanies, NO helmets, NO accessories on their heads!) so modular hats can be placed on top later.\n"
        "- ALL 6 cats stand in the EXACT SAME flat front-3/4 standing idle pose, facing slightly right, SAME head size, SAME height, SAME ear height, SAME pixel scale, evenly centered in their 3x2 grid slots with generous solid #FF00FF magenta empty space between them.\n"
        "- ZERO ground shadows, ZERO grid lines, ZERO boxes, ZERO text, ZERO labels, ZERO magenta glow or reflection on any cat.\n\n"
        "EXACT 3x2 LAYOUT:\n"
        "Top Row (left to right):\n"
        "1. [Top-Left] CREAM CAT: warm cream-white fur (#EFE6D5, soft warm beige shading #D8CBB5), tiny muted peach inner ears & subtle cheek blush, tiny stubby paws & curled tail behind.\n"
        "2. [Top-Center] GINGER CAT: muted warm terracotta-orange tabby fur (#C97852 with darker rust forehead/back stripes #964E32) and soft cream muzzle, chest & paws (#EFE4D2).\n"
        "3. [Top-Right] CALICO CAT: soft warm cream base (#EDE5D4) with cozy muted rust-orange (#C4714A) and dusty charcoal-slate (#464857) calico patches on ears, cheek and body.\n"
        "Bottom Row (left to right):\n"
        "4. [Bottom-Left] TUXEDO CAT: dusty slate-charcoal fur (#3F4354, muted highlight #585D72) with crisp warm cream lower face/muzzle, cream bib chest and tiny cream mittens.\n"
        "5. [Bottom-Center] TABBY CAT: muted cool stone-gray striped tabby fur (#8B91A0 with darker slate stripes #5B6170) and soft cream muzzle & tummy.\n"
        "6. [Bottom-Right] EVA SPACESUIT CAT: same exact cute bare round warm-cream cat head & little ears (NO helmet!), wearing a chunky retro muted-cream (#E6DEC9) and terracotta-rust (#C7744E) padded spacesuit body with dusty-slate (#586375) collar ring, tiny chest control buttons and chunky space boots.\n"
    )
    return call_nb3_generate(prompt, [REF_IMAGE_PATH], out_path, aspect_ratio="4:3", image_size="2K")


def generate_hats_sheet(bodies_sheet: Path, out_path: Path) -> Path:
    prompt = (
        "Using Image 1 (the cozy pixel character wearing a rust-red knit beanie) and Image 2 (our 6 bare chunky 19-pixel-tall chibi pixel cats) "
        "strictly as the EXACT PIXEL GRID SIZE, 1-PIXEL DARK OUTLINE (#262430), AND MUTED COLOR PALETTE ANCHOR, "
        "create a clean 2D true chunky pixel art sprite sheet of 6 STANDALONE MODULAR PIXEL HATS / HEADGEAR cutouts "
        "arranged in a spacious 3 columns by 2 rows grid on a SOLID FLAT BRIGHT MAGENTA (#FF00FF) chroma-key background.\n\n"
        "STRICT RULES:\n"
        "- Match the EXACT chunky low-res pixel block size of Image 2 (where each cat head is ~14 logical pixels wide with crisp 1-logical-pixel #262430 dark outlines, NO tiny micro-pixels, NO anti-aliasing, NO gradients!).\n"
        "- EVERY item is a FLOATING STANDALONE HAT/HEADGEAR CUTOUT ONLY — NO cat heads, NO cat ears, NO faces, NO mannequins inside or under the hats!\n"
        "- Muted low-saturation cozy retro palette matching Image 1 & Image 2. Generous pure solid #FF00FF magenta empty space around each of the 6 items. ZERO shadows, ZERO grid lines, ZERO text, ZERO labels, ZERO magenta tint on any hat.\n\n"
        "EXACT 3x2 LAYOUT:\n"
        "Top Row (left to right):\n"
        "1. [Top-Left] RUST KNIT BEANIE: cozy muted rust-red knit beanie (#B44B32 with darker rust horizontal/ribbed knit pixel stripes #853422 and snug folded bottom cuff) directly matching the iconic beanie in Image 1!\n"
        "2. [Top-Center] CHEF TOQUE: warm muted cream-white puffed pixel chef hat (#EFE8D8 with soft warm beige shading #CFC4B0) and neat straight headband base.\n"
        "3. [Top-Right] ENGINEER HARDHAT: muted mustard-ochre construction safety helmet (#CFA24E with darker ochre shading #9C732E), top ridge and neat horizontal front brim.\n"
        "Bottom Row (left to right):\n"
        "4. [Bottom-Left] AVIATOR GOGGLES: retro muted brass-rim aviator goggles (#B89458 rectangular/rounded pixel frames, dusty slate strap ends #566072, soft pale muted teal-blue lenses #8FA9AE with 1-pixel white shine) shaped to sit across a cat's forehead.\n"
        "5. [Bottom-Center] CAPTAIN CAP: dusty navy-slate starship captain peaked cap (#445168 with darker visor brim #2D3546, muted cream band) featuring a tiny muted gold pixel star emblem (#D9B664) centered in front.\n"
        "6. [Bottom-Right] SPACE HELMET BUBBLE: round retro chunky-pixel glass bubble space helmet dome (~20 logical pixels wide) with crisp 1-logical-pixel #262430 circular outline, small pale white-blue pixel glare arc on upper-left, "
        "COMPLETELY HOLLOW PURE #FF00FF MAGENTA INTERIOR inside the glass circle (so a cat head fits visibly inside!), and a sturdy riveted dusty-slate (#586375) and terracotta-rust (#C7744E) metallic neck collar ring at the bottom matching the spacesuit cat in Image 2.\n"
    )
    return call_nb3_generate(
        prompt, [REF_IMAGE_PATH, bodies_sheet], out_path, aspect_ratio="4:3", image_size="2K"
    )


# ---------------------------------------------------------------------------
# Chroma-key (SOLID FLAT MAGENTA #FF00FF) with ZERO magenta spill guarantee
# ---------------------------------------------------------------------------

def estimate_magenta_bg(arr: np.ndarray) -> Tuple[float, float, float]:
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
    m_score = np.minimum(border[:, 0], border[:, 2]) - border[:, 1]
    mag_px = border[m_score > 60.0]
    if len(mag_px) < 20:
        return (255.0, 0.0, 255.0)
    med = np.median(mag_px, axis=0)
    return (float(med[0]), float(med[1]), float(med[2]))


def flood_fill_exterior(is_bg: np.ndarray) -> np.ndarray:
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
        for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
            if 0 <= ny < h and 0 <= nx < w and is_bg[ny, nx] and not visited[ny, nx]:
                visited[ny, nx] = True
                q.append((ny, nx))
    return visited


def dilate_mask(mask: np.ndarray, radius: int = 2) -> np.ndarray:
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


def chroma_key_magenta(
    crop_img: Image.Image,
    bg_rgb: Tuple[float, float, float],
    key_interior_magenta: bool = False,
    glass_interior_alpha: int = 0,
    crisp_outline_rgb: Tuple[float, float, float] = (38.0, 36.0, 48.0),
) -> Image.Image:
    """
    Clean magenta (#FF00FF) chroma-key removal for muted-color pixel art.
    - Removes exterior magenta via flood fill (and enclosed magenta pockets when requested,
      e.g. hollow space helmet bubble or space between legs/tail).
    - Removes magenta edge fringe & despills all surviving edge pixels so ZERO magenta
      spill pixels survive.
    - Optional translucent glass tint for hollow helmet interior (alpha ~ 36).
    """
    arr = np.array(crop_img.convert("RGB"), dtype=np.float32)
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]

    rb_min = np.minimum(r, b)
    rb_avg = 0.5 * (r + b)
    # Magenta signature: both R and B are strongly higher than G, and R ≈ B
    mag_excess = rb_min - g
    mag_diff = rb_avg - g
    rb_bal = np.abs(r - b)

    # Definite magenta background pixel
    is_bg_cand = (mag_excess > 28.0) & (mag_diff > 38.0) & (rb_bal < 85.0)
    exterior_bg = flood_fill_exterior(is_bg_cand)

    # Also catch enclosed magenta pockets (helmet interior, gaps between legs/tail/straps)
    interior_mag = np.zeros_like(exterior_bg)
    if key_interior_magenta:
        strong_mag = (mag_excess > 45.0) & (mag_diff > 55.0) & (rb_bal < 70.0)
        interior_mag = strong_mag & (~exterior_bg)

    bg_region = exterior_bg | interior_mag

    # Transition band around background (magenta AA fringe on dark #262430 outlines)
    edge_band = dilate_mask(bg_region, radius=3) & (~bg_region)

    out_r = r.copy()
    out_g = g.copy()
    out_b = b.copy()
    out_a = np.full_like(r, 255.0)
    out_a[bg_region] = 0.0

    # Any pixel in edge_band with noticeable magenta excess is background/outline blend:
    # For pixel art with crisp dark #262430 outline, strong magenta-blended fringe becomes
    # transparent, while weak magenta tint right on the dark outline is cleanly despilled
    # back toward crisp dark charcoal outline!
    r_bg, g_bg, b_bg = bg_rgb
    bg_mag_ref = max(0.5 * (r_bg + b_bg) - g_bg, 160.0)
    mag_frac = np.clip(mag_diff / bg_mag_ref, 0.0, 1.0)

    # Remove strong magenta fringe completely
    fringe_drop = edge_band & (mag_frac > 0.36)
    out_a[fringe_drop] = 0.0

    # Partial fringe: clean alpha + unpremultiply / clamp magenta out
    fringe_soft = edge_band & (~fringe_drop) & (mag_excess > 6.0)
    if np.any(fringe_soft):
        a_est = np.clip(1.0 - mag_frac * 1.45, 0.0, 1.0)
        safe_a = np.maximum(a_est, 0.12)
        ur = np.clip((r - (1.0 - a_est) * r_bg) / safe_a, 0.0, 255.0)
        ug = np.clip((g - (1.0 - a_est) * g_bg) / safe_a, 0.0, 255.0)
        ub = np.clip((b - (1.0 - a_est) * b_bg) / safe_a, 0.0, 255.0)
        # Keep crisp dark outline where unpremultiplied pixel is dark
        lum = 0.3 * ur + 0.59 * ug + 0.11 * ub
        is_dark = lum < 75.0
        ur = np.where(is_dark, crisp_outline_rgb[0], ur)
        ug = np.where(is_dark, crisp_outline_rgb[1], ug)
        ub = np.where(is_dark, crisp_outline_rgb[2], ub)
        out_r[fringe_soft] = ur[fringe_soft]
        out_g[fringe_soft] = ug[fringe_soft]
        out_b[fringe_soft] = ub[fringe_soft]
        # Pixel art crispness: threshold very faint alpha cleanly
        out_a[fringe_soft] = np.where(a_est[fringe_soft] < 0.35, 0.0, 255.0)

    # Global despill safety pass on ALL surviving opaque pixels (catches any subtle purple/magenta cast)
    alive = out_a > 0
    # Any pixel where both R and B significantly exceed G (not warm peach/terracotta where R >> B):
    # Note: peach/rust/blush has R > G >= B or R much larger than B. True magenta has BOTH R > G and B > G!
    spill = alive & (out_r > out_g + 12.0) & (out_b > out_g + 12.0)
    if np.any(spill):
        # Neutralize magenta excess by pulling B down (or raising G slightly) while preserving luminance
        excess = np.minimum(out_r - out_g, out_b - out_g)
        # If dark (likely outline), snap smoothly toward dark charcoal #262430
        lum_s = 0.3 * out_r + 0.59 * out_g + 0.11 * out_b
        dark_spill = spill & (lum_s < 80.0)
        light_spill = spill & (~dark_spill)
        out_r[dark_spill] = np.minimum(out_r[dark_spill], out_g[dark_spill] + 6.0)
        out_b[dark_spill] = np.minimum(out_b[dark_spill], out_g[dark_spill] + 12.0)
        out_r[light_spill] = np.clip(out_r[light_spill] - excess[light_spill] * 0.55, 0, 255)
        out_b[light_spill] = np.clip(out_b[light_spill] - excess[light_spill] * 0.85, 0, 255)
        out_g[light_spill] = np.clip(out_g[light_spill] + excess[light_spill] * 0.25, 0, 255)

    # Optional translucent glass bubble fill for enclosed helmet interior
    if glass_interior_alpha > 0 and np.any(interior_mag):
        # Find the largest connected component of interior_mag (the glass bubble cavity)
        try:
            from scipy import ndimage

            lbl, n_comp = ndimage.label(interior_mag)
            if n_comp > 0:
                sizes = ndimage.sum(interior_mag, lbl, range(1, n_comp + 1))
                main_id = int(np.argmax(sizes)) + 1
                bubble = lbl == main_id
                # Erode by 1px so rim stays crisp
                inner_glass = bubble & (~dilate_mask(~bubble, radius=1))
                out_r[inner_glass] = 212.0
                out_g[inner_glass] = 232.0
                out_b[inner_glass] = 246.0
                out_a[inner_glass] = float(glass_interior_alpha)
        except Exception:
            inner_glass = interior_mag & (~dilate_mask(~interior_mag, radius=1))
            out_r[inner_glass] = 212.0
            out_g[inner_glass] = 232.0
            out_b[inner_glass] = 246.0
            out_a[inner_glass] = float(glass_interior_alpha)

    # Clean zero-alpha pixels
    trans = out_a < 4.0
    out_r[trans] = 0.0
    out_g[trans] = 0.0
    out_b[trans] = 0.0
    out_a[trans] = 0.0

    rgba = np.stack([out_r, out_g, out_b, out_a], axis=-1).astype(np.uint8)
    return Image.fromarray(rgba, mode="RGBA")


def remove_small_specks(img: Image.Image, min_pixels: int = 24) -> Image.Image:
    arr = np.array(img)
    fg = arr[:, :, 3] > 20
    try:
        from scipy import ndimage

        labeled, ncomp = ndimage.label(fg)
        if ncomp <= 1:
            return img
        sizes = ndimage.sum(fg, labeled, range(1, ncomp + 1))
        max_sz = int(max(sizes))
        thresh = min(min_pixels, max(8, max_sz // 150))
        drop = [i for i, sz in enumerate(sizes, start=1) if sz < thresh]
        if drop:
            arr[np.isin(labeled, drop)] = (0, 0, 0, 0)
        return Image.fromarray(arr, mode="RGBA")
    except Exception:
        return img


def trim_alpha(img: Image.Image, alpha_thresh: int = 16) -> Image.Image:
    arr = np.array(img)
    ys, xs = np.where(arr[:, :, 3] >= alpha_thresh)
    if len(xs) == 0:
        return img
    return img.crop((int(xs.min()), int(ys.min()), int(xs.max()) + 1, int(ys.max()) + 1))


def crisp_resize_pixel_art(
    img: Image.Image,
    nw: int,
    nh: int,
    preserve_translucent: bool = False,
) -> Image.Image:
    """
    Downscale NB3 pixel-art cutout cleanly to target sprite pixel dimensions without
    heavy pixel-washer quantization and without fuzzy alpha edges or magenta halos.
    Uses BOX/LANCZOS on premultiplied RGBA to avoid color bleeding, then snaps edge alpha
    cleanly (while keeping translucent glass bubble pixels at their intended alpha!).
    """
    arr = np.array(img, dtype=np.float32)
    a = arr[:, :, 3:4] / 255.0
    # Premultiply RGB before resize so transparent pixels never bleed dark/magenta fringes
    premult = np.concatenate([arr[:, :, :3] * a, arr[:, :, 3:4]], axis=-1)
    pm_img = Image.fromarray(np.clip(premult, 0, 255).astype(np.uint8), mode="RGBA")
    # BOX filter averages cleanly across pixel blocks, preserving crisp retro pixel edges
    res_pm = pm_img.resize((nw, nh), Image.Resampling.BOX)
    rarr = np.array(res_pm, dtype=np.float32)
    ra = rarr[:, :, 3]

    if preserve_translucent:
        # Preserve low-alpha glass interior (~25..65) while sharpening outer edges
        out_a = np.where(ra < 14.0, 0.0, np.where(ra > 140.0, 255.0, ra))
    else:
        # Crisp opaque pixel art silhouette (no muddy semi-transparent halo!)
        out_a = np.where(ra >= 115.0, 255.0, 0.0)

    safe_a = np.maximum(ra / 255.0, 1e-4)
    out_rgb = np.clip(rarr[:, :, :3] / safe_a[:, :, None], 0.0, 255.0)
    trans = out_a < 4.0
    out_rgb[trans] = 0.0
    out_a[trans] = 0.0

    # Final magenta spill guard post-downscale
    alive = out_a >= 128.0
    r_c, g_c, b_c = out_rgb[:, :, 0], out_rgb[:, :, 1], out_rgb[:, :, 2]
    spill = alive & (r_c > g_c + 15.0) & (b_c > g_c + 15.0)
    if np.any(spill):
        ex = np.minimum(r_c - g_c, b_c - g_c)
        r_c[spill] = np.clip(r_c[spill] - ex[spill] * 0.6, 0, 255)
        b_c[spill] = np.clip(b_c[spill] - ex[spill] * 0.85, 0, 255)

    out = np.concatenate([out_rgb, out_a[:, :, None]], axis=-1).astype(np.uint8)
    return Image.fromarray(out, mode="RGBA")


def count_magenta_spill(img: Image.Image) -> int:
    """Count any visible pixel with magenta spike (R & B both far above G)."""
    arr = np.array(img, dtype=np.int32)
    a = arr[:, :, 3]
    r, g, b = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2]
    # Strong magenta spike detector
    spill = (a > 20) & ((np.minimum(r, b) - g) > 35) & (np.abs(r - b) < 90)
    return int(np.sum(spill))


def find_grid_cells(sheet: Image.Image, bg_rgb: Tuple[float, float, float], rows: int = 2, cols: int = 3) -> List[Tuple[int, int, int, int]]:
    """Return normalized-safe crop boxes for a 3x2 grid by projecting foreground density or fixed margins."""
    w, h = sheet.size
    cw = w / cols
    ch = h / rows
    boxes = []
    for r in range(rows):
        for c in range(cols):
            x0 = int(round(c * cw))
            y0 = int(round(r * ch))
            x1 = int(round((c + 1) * cw))
            y1 = int(round((r + 1) * ch))
            boxes.append((x0, y0, x1, y1))
    return boxes


def snap_logical_pixel_art(
    img: Image.Image,
    cell_px: float = 36.36,
    scale_mult: int = 4,
    preserve_translucent: bool = False,
) -> Image.Image:
    """
    Preserve NB3's exact native chunky pixel-art grid with ZERO mixels:
    - Infers integer logical pixel dimensions (lw, lh) from the 2K raw cutout (~36.36 raw px/block)
    - Samples each logical pixel cleanly via premultiplied BOX downscale
    - Upscales by exact integer `scale_mult` (4x) with NEAREST so every body and hat shares
      the EXACT same crisp 4x4 pixel block density (zero heavy pixel-washer quantization!).
    """
    w, h = img.size
    lw = max(1, int(round(w / cell_px)))
    lh = max(1, int(round(h / cell_px)))
    base = crisp_resize_pixel_art(img, lw, lh, preserve_translucent=preserve_translucent)
    return base.resize((lw * scale_mult, lh * scale_mult), Image.Resampling.NEAREST)


def place_cat_body(
    raw: Image.Image,
    foot_y: int = 118,
    center_x: int = 64,
    shift_x: int = 0,
    shift_y: int = 0,
) -> Tuple[Image.Image, Dict[str, int]]:
    """
    Place bare chibi cat body into 128x128 canvas on exact 4x pixel grid:
    - Feet touch exact y = 118 (footAnchor = [0.5, 0.92])
    - Bare cat head top at uniform y = 42 (19 logical px * 4 = 76px -> 118 - 76 = 42)
    - Head horizontally centered by its symmetrical ears at exact x = 64 (ignoring side tail!)
    """
    resized = snap_logical_pixel_art(raw, cell_px=36.36, scale_mult=4, preserve_translucent=False)
    resized = trim_alpha(resized, alpha_thresh=128)
    rw, rh = resized.size

    # Measure symmetrical ear center in top 12px (pure ears, zero whiskers or side tail)
    ra = np.array(resized)[:, :, 3]
    _, xs = np.where(ra[: min(12, rh), :] > 128)
    if len(xs) > 4:
        ear_cx = 0.5 * (float(xs.min()) + float(xs.max()))
    else:
        ear_cx = rw * 0.5

    ox = int(round(center_x - ear_cx)) + shift_x
    oy = foot_y - rh + shift_y
    ox = max(0, min(128 - rw, ox))
    oy = max(0, min(128 - rh, oy))

    canvas = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    canvas.alpha_composite(resized, (ox, oy))
    return canvas, {"x": ox, "y": oy, "w": rw, "h": rh, "bottom": oy + rh}


def place_cat_hat(
    raw: Image.Image,
    bottom_y: int,
    center_x: int = 64,
    shift_x: int = 0,
    target_w: Optional[int] = None,
    target_h: Optional[int] = None,
    preserve_translucent: bool = False,
) -> Tuple[Image.Image, Dict[str, int]]:
    """
    Place modular hat into the EXACT SAME 128x128 canvas so compositing at (0, 0)
    aligns pixel-perfectly onto bare cat heads at top y = 42, center x = 64!
    Uses exact 4x logical pixel grid when target_w/target_h are omitted.
    """
    if target_w is None and target_h is None:
        resized = snap_logical_pixel_art(
            raw, cell_px=36.36, scale_mult=4, preserve_translucent=preserve_translucent
        )
    else:
        w, h = raw.size
        nw = target_w if target_w is not None else max(1, int(round(w * (target_h / float(h)))))
        nh = target_h if target_h is not None else max(1, int(round(h * (target_w / float(w)))))
        resized = crisp_resize_pixel_art(raw, nw, nh, preserve_translucent=preserve_translucent)

    resized = trim_alpha(resized, alpha_thresh=16)
    rw, rh = resized.size

    ox = int(round(center_x - rw * 0.5)) + shift_x
    oy = bottom_y - rh
    ox = max(0, min(128 - rw, ox))
    oy = max(0, min(128 - rh, oy))

    canvas = Image.new("RGBA", (128, 128), (0, 0, 0, 0))
    canvas.alpha_composite(resized, (ox, oy))
    return canvas, {"x": ox, "y": oy, "w": rw, "h": rh, "bottom": oy + rh}


def build_qa_matrix(
    bodies: Dict[str, Image.Image],
    hats: Dict[str, Image.Image],
    out_matrix: Path,
    out_parts: Path,
) -> None:
    """
    Build two high-clarity QA images in brain folder:
    1) 6x6 combinatorial alignment matrix on alternating dark space (#141622) & warm room wall (#E8DFCE)
       with subtle guide tick at y=42 and y=118 on left header.
    2) Individual transparent cutout inspection sheet (6 bodies + 6 hats on checker + dark).
    """
    body_keys = [k for k, _ in BODY_SPECS]
    hat_keys = [k for k, _ in HAT_SPECS]

    # 1. 6x6 Matrix (each cell 144x144, plus bare row/col)
    cell = 144
    left_m = 104
    top_m = 48
    # Columns: BARE + 6 hats = 7 cols so we can inspect bare heads AND all 6x6 combinations!
    cols = ["bare"] + hat_keys
    mat_w = left_m + len(cols) * cell + 16
    mat_h = top_m + len(body_keys) * cell + 16
    mat = Image.new("RGBA", (mat_w, mat_h), (24, 26, 36, 255))
    draw = ImageDraw.Draw(mat)

    draw.text((12, 14), "v5 6x6 CAT x HAT MATRIX (hatOffsetY=0, footY=118, headTopY=42)", fill=(232, 223, 206, 255))
    for j, col_k in enumerate(cols):
        cx = left_m + j * cell + 28
        draw.text((cx, 30), f"hat:{col_k}" if col_k != "bare" else "BARE BODY", fill=(226, 185, 111, 255))

    for i, bk in enumerate(body_keys):
        y0 = top_m + i * cell
        draw.text((12, y0 + 64), f"body:{bk}", fill=(232, 223, 206, 255))
        for j, col_k in enumerate(cols):
            x0 = left_m + j * cell
            # Alternate deep midnight space (#141622) and warm cream room wall (#E8DFCE)
            is_dark = (i + j) % 2 == 0
            bg_col = (20, 22, 34, 255) if is_dark else (232, 223, 206, 255)
            border_col = (68, 76, 94, 255) if is_dark else (164, 152, 134, 255)
            draw.rectangle([x0 + 3, y0 + 3, x0 + cell - 3, y0 + cell - 3], fill=bg_col, outline=border_col)

            ox = x0 + (cell - 128) // 2
            oy = y0 + (cell - 128) // 2
            # Subtle floor line at y=118
            floor_col = (56, 63, 82, 255) if is_dark else (190, 178, 160, 255)
            draw.line([(x0 + 8, oy + 118), (x0 + cell - 8, oy + 118)], fill=floor_col, width=1)

            mat.alpha_composite(bodies[bk], (ox, oy))
            if col_k != "bare":
                mat.alpha_composite(hats[col_k], (ox, oy))

    out_matrix.parent.mkdir(parents=True, exist_ok=True)
    mat.save(out_matrix)
    print(f"[QA] Saved 6x6 matrix -> {out_matrix}")

    # 2. Individual parts sheet on checkerboard & dark
    pw = 16 + 6 * 144
    ph = 340
    parts = Image.new("RGBA", (pw, ph), (20, 22, 34, 255))
    pdraw = ImageDraw.Draw(parts)
    pdraw.text((12, 8), "6 BODIES (128x128) & 6 HATS (128x128) — Zero Magenta Spill Audit", fill=(232, 223, 206, 255))

    def make_checker(w: int, h: int, sz: int = 8) -> Image.Image:
        arr = np.zeros((h, w, 4), dtype=np.uint8)
        yy, xx = np.indices((h, w))
        chk = ((xx // sz) + (yy // sz)) % 2 == 0
        arr[chk] = (62, 66, 78, 255)
        arr[~chk] = (46, 50, 60, 255)
        return Image.fromarray(arr, mode="RGBA")

    chk_tile = make_checker(136, 136, 8)
    for i, bk in enumerate(body_keys):
        x0 = 12 + i * 144
        y0 = 30
        parts.alpha_composite(chk_tile, (x0, y0))
        parts.alpha_composite(bodies[bk], (x0 + 4, y0 + 4))
        pdraw.text((x0 + 6, y0 + 138), f"body_{bk}", fill=(232, 223, 206, 255))

    for i, hk in enumerate(hat_keys):
        x0 = 12 + i * 144
        y0 = 186
        parts.alpha_composite(chk_tile, (x0, y0))
        parts.alpha_composite(hats[hk], (x0 + 4, y0 + 4))
        pdraw.text((x0 + 6, y0 + 138), f"hat_{hk}", fill=(226, 185, 111, 255))

    parts.save(out_parts)
    print(f"[QA] Saved parts audit -> {out_parts}")


def run_extract(
    bodies_sheet_path: Path,
    hats_sheet_path: Path,
    tuning_path: Optional[Path] = None,
) -> None:
    CATS_DIR.mkdir(parents=True, exist_ok=True)
    tuning: Dict = {}
    if tuning_path and tuning_path.exists():
        tuning = json.loads(tuning_path.read_text(encoding="utf-8"))

    b_sheet = Image.open(bodies_sheet_path).convert("RGB")
    b_bg = estimate_magenta_bg(np.array(b_sheet))
    print(f"[bodies sheet] {b_sheet.size}, bg_rgb=({b_bg[0]:.1f},{b_bg[1]:.1f},{b_bg[2]:.1f})")

    h_sheet = Image.open(hats_sheet_path).convert("RGB")
    h_bg = estimate_magenta_bg(np.array(h_sheet))
    print(f"[hats sheet]   {h_sheet.size}, bg_rgb=({h_bg[0]:.1f},{h_bg[1]:.1f},{h_bg[2]:.1f})")

    b_cells = find_grid_cells(b_sheet, b_bg, rows=2, cols=3)
    h_cells = find_grid_cells(h_sheet, h_bg, rows=2, cols=3)

    body_cfg = tuning.get("bodies", {})
    hat_cfg = tuning.get("hats", {})

    extracted_bodies: Dict[str, Image.Image] = {}
    extracted_hats: Dict[str, Image.Image] = {}
    total_spill = 0

    for idx, (bkey, bname) in enumerate(BODY_SPECS):
        cfg = body_cfg.get(bkey, {})
        box = tuple(cfg["box"]) if "box" in cfg else b_cells[idx]
        crop = b_sheet.crop(box)
        keyed = chroma_key_magenta(
            crop,
            bg_rgb=b_bg,
            key_interior_magenta=cfg.get("key_interior", True),
        )
        cleaned = remove_small_specks(keyed, min_pixels=24)
        trimmed = trim_alpha(cleaned)
        final_im, met = place_cat_body(
            trimmed,
            foot_y=int(cfg.get("foot_y", 118)),
            shift_x=int(cfg.get("shift_x", 0)),
            shift_y=int(cfg.get("shift_y", 0)),
        )
        spill = count_magenta_spill(final_im)
        total_spill += spill
        out_p = CATS_DIR / f"body_{bkey}.png"
        final_im.save(out_p, optimize=True)
        extracted_bodies[bkey] = final_im
        print(f"  -> {out_p.name}: raw={trimmed.size} placed={met} magenta_spill={spill}")

    # Per-hat sizing/anchor calibrated to exact 4x logical pixel grid (head top y=42, eyes y=66..74, eva collar y=90..94)
    default_hat_params = {
        "beanie":  {"target_w": None, "target_h": None, "bottom_y": 68, "shift_x": 0,  "key_interior": False, "glass_alpha": 0},
        "chef":    {"target_w": None, "target_h": None, "bottom_y": 62, "shift_x": 0,  "key_interior": False, "glass_alpha": 0},
        "hardhat": {"target_w": None, "target_h": None, "bottom_y": 62, "shift_x": 4,  "key_interior": False, "glass_alpha": 0},
        "goggles": {"target_w": 60,   "target_h": 24,   "bottom_y": 64, "shift_x": -2, "key_interior": False, "glass_alpha": 0},
        "captain": {"target_w": None, "target_h": None, "bottom_y": 61, "shift_x": 2,  "key_interior": False, "glass_alpha": 0},
        "helmet":  {"target_w": 76,   "target_h": 72,   "bottom_y": 95, "shift_x": 0,  "key_interior": True,  "glass_alpha": 36},
    }

    for idx, (hkey, hname) in enumerate(HAT_SPECS):
        dpar = default_hat_params[hkey]
        cfg = hat_cfg.get(hkey, {})
        box = tuple(cfg["box"]) if "box" in cfg else h_cells[idx]
        crop = h_sheet.crop(box)
        glass_a = int(cfg.get("glass_alpha", dpar["glass_alpha"]))
        keyed = chroma_key_magenta(
            crop,
            bg_rgb=h_bg,
            key_interior_magenta=bool(cfg.get("key_interior", dpar["key_interior"])),
            glass_interior_alpha=glass_a,
        )
        cleaned = remove_small_specks(keyed, min_pixels=20)
        trimmed = trim_alpha(cleaned)
        final_im, met = place_cat_hat(
            trimmed,
            bottom_y=int(cfg.get("bottom_y", dpar["bottom_y"])),
            shift_x=int(cfg.get("shift_x", dpar["shift_x"])),
            target_w=cfg.get("target_w", dpar["target_w"]),
            target_h=cfg.get("target_h", dpar["target_h"]),
            preserve_translucent=(glass_a > 0),
        )
        spill = count_magenta_spill(final_im)
        total_spill += spill
        out_p = CATS_DIR / f"hat_{hkey}.png"
        final_im.save(out_p, optimize=True)
        extracted_hats[hkey] = final_im
        print(f"  -> {out_p.name}: raw={trimmed.size} placed={met} magenta_spill={spill}")

    # Write cats_manifest.json
    manifest = {
        "version": "v5-nb3-pixel-cats-1",
        "size": [128, 128],
        "footAnchor": [0.5, 0.92],
        "headTopY": 42,
        "hatOffsetY": 0,
        "bodies": {
            bkey: {
                "path": f"assets/cats/body_{bkey}.png",
                "name": bname,
                "w": 128,
                "h": 128,
            }
            for bkey, bname in BODY_SPECS
        },
        "hats": {
            hkey: {
                "path": f"assets/cats/hat_{hkey}.png",
                "name": hname,
                "w": 128,
                "h": 128,
                "hatOffsetY": 0,
            }
            for hkey, hname in HAT_SPECS
        },
    }
    MANIFEST_PATH.write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"[manifest] Wrote {MANIFEST_PATH}")
    print(f"[audit] Total magenta spill pixels across 12 PNGs: {total_spill}")

    build_qa_matrix(
        extracted_bodies,
        extracted_hats,
        BRAIN_DIR / "v5_cats_6x6_matrix_qa.png",
        BRAIN_DIR / "v5_cats_parts_audit.png",
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--gen-bodies", action="store_true")
    parser.add_argument("--gen-hats", action="store_true")
    parser.add_argument("--extract", action="store_true")
    parser.add_argument("--bodies-sheet", type=Path, default=SCRATCH_DIR / "sheet_bodies_raw.png")
    parser.add_argument("--hats-sheet", type=Path, default=SCRATCH_DIR / "sheet_hats_raw.png")
    parser.add_argument("--tuning", type=Path, default=SCRATCH_DIR / "cats_tuning.json")
    args = parser.parse_args()

    if args.gen_bodies:
        generate_bodies_sheet(args.bodies_sheet)
    if args.gen_hats:
        generate_hats_sheet(args.bodies_sheet, args.hats_sheet)
    if args.extract or (not args.gen_bodies and not args.gen_hats):
        run_extract(args.bodies_sheet, args.hats_sheet, args.tuning)


if __name__ == "__main__":
    main()
