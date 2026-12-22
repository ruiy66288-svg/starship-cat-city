// @ts-check
// Plan A v2.5 WebGL2 Monochrome Renderer
// Architecture:
//   - Layer 0 ('space'): baked deep-space starfield + crisp monochrome ringed planet (bg_planet) on Z.SKY
//   - Layer 1 ('ship'):  live PixelBuf play layer stamped from full-bleed NB3 architectural plates
//                        (room_*, grand_room_*, empty_bay, ship_prow, hull_left, hull_right, floor_slab,
//                         center_wall, ship_thrusters, clutter & synergy conduits) with TRUE per-pixel
//                         Sobel relief normals (OCT_NX/OCT_NY), exact occ=255 solid structure, and curated emis!
//   - Dynamic r.batch / r.fx: 60fps moving NB3 chibi cats, elevator carriage, thruster plumes, space loot,
//                             raider, gold wreck, grapple tethers, swipe trail, and <=12 culled point lights.

import { bakeScene, PixelBuf, Z, clamp, makeRng } from '../../engine/pixelcore.js';
import { V2_ASSETS, MONO_TONES, OCT_NX, OCT_NY, compileSprite } from '../assets/v2_assets.js';
import {
  W, H, SHIP_X, SHIP_RIGHT, ELEV_X, COL_X, COL_W, MERGED_W, DECK0_Y, DECK_H,
  deckFloorY, ROOM_TYPES, getExpandSlotRect, getShipBottomY, getExpandDeckCost,
} from './world.js';
import { drawCat } from './cats.js';

export const THRUSTER_H = 46;
export const SHIP_CX = Math.floor((SHIP_X + SHIP_RIGHT) / 2); // 184

// Lazy-compiled RLE sprite cache [x, y, len, toneIdx, emis, normOct] for instant zero-jank boot!
/** @type {Record<string, { w: number, h: number, spans: Array<[number, number, number, number, number, number]> }>} */
const SPRITES = Object.create(null);

export function getSpriteInfo(name) {
  if (!name) return null;
  if (SPRITES[name]) return SPRITES[name];
  const raw = V2_ASSETS && V2_ASSETS.sprites && V2_ASSETS.sprites[name];
  if (!raw) return null;
  try {
    SPRITES[name] = compileSprite(raw);
    return SPRITES[name];
  } catch (err) {
    console.warn(`[render] failed to compile sprite "${name}":`, err);
    return null;
  }
}

/**
 * Draw a pre-compiled V2 monochrome sprite into pixelcore's dynamic G-buffer batch (for moving entities).
 * Coordinates are WORLD px (pixelcore subtracts scene.camera on GPU).
 */
export function drawV2Sprite(batch, name, cx, bottomY, opts = {}) {
  const spr = getSpriteInfo(name);
  if (!spr || !spr.spans) return;
  const flip = !!opts.flip;
  const z = opts.z ?? Z.PROP;
  const occ = opts.occ ?? 0;
  const emisBoost = opts.emisBoost ?? 0;
  const shade = opts.shade ?? 'round';
  const ox = Math.round(cx - spr.w / 2);
  const oy = Math.round(bottomY - spr.h);

  let lastEmis = -1;
  const spans = spr.spans;
  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    const sx = sp[0];
    const sy = sp[1];
    const len = sp[2];
    const toneIdx = sp[3];
    const rawEmis = sp.length >= 5 ? sp[4] : 0;
    const color = MONO_TONES[toneIdx] || 0xc8c8c8;
    const emis = rawEmis > 0
      ? clamp(rawEmis + emisBoost, 0, 255)
      : (emisBoost > 0 ? clamp(emisBoost, 0, 255) : 0);
    if (emis !== lastEmis) {
      batch.style({ z, occ: emis > 0 ? 0 : occ, emis, shade });
      lastEmis = emis;
    }
    const rx = flip ? ox + (spr.w - sx - len) : ox + sx;
    batch.rect(rx, oy + sy, len, 1, color);
  }
}

/**
 * Stamp a compiled V2 sprite directly into a PixelBuf with TRUE per-pixel Sobel relief normals (OCT_NX/OCT_NY)!
 * @param {PixelBuf} buf
 * @param {string} name
 * @param {number} ox         top-left world X
 * @param {number} oy         top-left world Y
 * @param {{
 *   z?: number, occ?: number, normScale?: number, emisZ?: number, emisScale?: number,
 *   clipH?: number, clipY0?: number, ztest?: boolean,
 *   occFn?: (sx: number, sy: number, toneIdx: number, rawEmis: number) => number,
 *   zFn?: (sx: number, sy: number, occ: number, emis: number) => number,
 *   toneShift?: number
 * }} [opts]
 */
function stampSpriteToBuf(buf, name, ox, oy, opts = {}) {
  const spr = getSpriteInfo(name);
  if (!spr || !spr.spans) return;
  const baseZ = opts.z ?? Z.WALL;
  const baseOcc = opts.occ ?? 0;
  const normScale = opts.normScale ?? 0.72;
  const emisZ = opts.emisZ ?? Z.PROP;
  const emisScale = opts.emisScale ?? 1.0;
  const clipY0 = opts.clipY0 ?? 0;
  const clipY1 = opts.clipH != null ? clipY0 + opts.clipH : spr.h;
  const ztest = opts.ztest ?? false;
  const occFn = opts.occFn || null;
  const zFn = opts.zFn || null;
  const toneShift = opts.toneShift ?? 0;

  const bw = buf.w;
  const bh = buf.h;
  const spans = spr.spans;

  for (let i = 0; i < spans.length; i++) {
    const sp = spans[i];
    const sx = sp[0];
    const sy = sp[1];
    if (sy < clipY0 || sy >= clipY1) continue;
    const wy = oy + (sy - clipY0);
    if (wy < 0 || wy >= bh) continue;

    const len = sp[2];
    let toneIdx = sp[3];
    if (toneShift !== 0) toneIdx = clamp(toneIdx + toneShift, 1, MONO_TONES.length - 1);
    const color = MONO_TONES[toneIdx] || 0x6e6e6e;
    const rawEmis = sp.length >= 5 ? sp[4] : 0;
    const emis = rawEmis > 0 ? clamp(Math.round(rawEmis * emisScale), 0, 255) : 0;
    const nm = sp.length >= 6 ? sp[5] : 0;
    const nx = OCT_NX[nm] * normScale;
    const ny = OCT_NY[nm] * normScale;

    if (!occFn && !zFn) {
      const occ = emis > 0 ? 0 : baseOcc;
      const z = emis > 0 ? Math.min(baseZ, emisZ) : baseZ;
      buf.brush({ z, occ, emis, nx, ny, ztest });
      const wx0 = Math.max(0, ox + sx);
      const wx1 = Math.min(bw, ox + sx + len);
      if (wx1 > wx0) buf.rect(wx0, wy, wx1 - wx0, 1, color);
    } else {
      for (let k = 0; k < len; k++) {
        const lx = sx + k;
        const wx = ox + lx;
        if (wx < 0 || wx >= bw) continue;
        const occ = occFn ? occFn(lx, sy, toneIdx, rawEmis) : (emis > 0 ? 0 : baseOcc);
        const z = zFn ? zFn(lx, sy, occ, emis) : (emis > 0 ? Math.min(baseZ, emisZ) : baseZ);
        buf.brush({ z, occ, emis: occ >= 128 ? 0 : emis, nx, ny, ztest }).put(wx, wy, color);
      }
    }
  }
}

/**
 * Bake the tall deep-space monochrome starfield + crisp monochrome ringed planet (bg_planet) on Z.SKY.
 */
export function bakeSpaceBackdrop(seed = 7) {
  return bakeScene({
    seed,
    view: [W, H],
    size: [W, 2600],
    layers: [
      { name: 'space', z: Z.SKY, parallax: [0, 0.20] },
    ],
    stages: [
      {
        name: 'deep_space_stars_and_planet',
        paint(ctx) {
          const SP = ctx.layers.space;
          const rng = makeRng((seed || 7) ^ 0x51a7);
          const lw = SP.w || SP.width || W;
          const lh = SP.h || SP.height || 1040;
          SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).rect(0, 0, lw, lh, 0x141414);

          // Faint deep-space dust stipple
          for (let i = 0; i < 360; i++) {
            const x = Math.floor(rng() * lw);
            const y = Math.floor(rng() * lh);
            SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0x222222);
          }

          // Distant crisp stars (3 monochrome brightness tiers)
          for (let i = 0; i < 320; i++) {
            const x = Math.floor(rng() * (lw - 6)) + 3;
            const y = Math.floor(rng() * (lh - 6)) + 3;
            const r = rng();
            if (r < 0.62) {
              SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0x5c5c5c);
            } else if (r < 0.91) {
              SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0xb8b8b8);
            } else {
              const br = SP.brush({ z: Z.SKY, occ: 0, emis: 0 });
              br.put(x, y, 0xf4f4f4);
              br.put(x - 1, y, 0x767676);
              br.put(x + 1, y, 0x767676);
              br.put(x, y - 1, 0x767676);
              br.put(x, y + 1, 0x767676);
            }
          }

          // Crisp monochrome Bayer-dithered ringed planet in upper-left deep space (just like v1 play_mono8!)
          const planet = getSpriteInfo('bg_planet');
          if (planet && planet.spans) {
            const px0 = 16;
            const py0 = 56;
            const pBrush = SP.brush({ z: Z.SKY, occ: 0, emis: 0, ztest: false });
            for (let i = 0; i < planet.spans.length; i++) {
              const sp = planet.spans[i];
              const col = MONO_TONES[sp[3]] || 0x6e6e6e;
              // Keep planet slightly atmospheric so foreground space loot & prow pop cleanly in front
              pBrush.rect(px0 + sp[0], py0 + sp[1], sp[2], 1, col);
            }
          }

          // Subtle sector chart ticks along far margins
          const tickBrush = SP.brush({ z: Z.SKY, occ: 0, emis: 0 });
          for (let y = 48; y < lh; y += 64) {
            tickBrush.rect(4, y, 4, 1, 0x282828);
            tickBrush.rect(lw - 8, y, 4, 1, 0x282828);
          }
        },
      },
    ],
  });
}

/**
 * Create the 2-layer scene surface (baked space + live PixelBuf modular warship layer with Sobel normals).
 */
export function createShipSurface(seed = 7) {
  const spaceBaked = bakeSpaceBackdrop(seed);
  const spaceLayer = spaceBaked.layers[0];
  const initH = 640; // exact 1-screen height on boot for instant zero-lag skyStep/freezeCast; auto-grows cleanly!
  const shipBuf = new PixelBuf(W, initH);
  const shipLayer = {
    name: 'ship',
    z: Z.SURFACE,
    parallax: [1, 1],
    x: 0,
    y: 0,
    width: W,
    height: initH,
    albedo: shipBuf.albedo,
    aux: shipBuf.aux,
    mat: null,
  };
  return { spaceLayer, shipBuf, shipLayer, lastSig: '' };
}

/** Compute a compact deterministic signature of the modular ship architecture */
function computeShipSignature(state) {
  const decks = state.decks || [];
  let s = `D${decks.length}|`;
  for (let d = 0; d < decks.length; d++) {
    const sl = decks[d].slots;
    for (let c = 0; c < 2; c++) {
      const r = sl[c];
      if (!r) {
        s += '_,';
      } else {
        const cl = (r.clutter || []).map((e) => `${e.prop}@${e.xOffset}`).join('.');
        s += `${r.typeId}:${r.lv}:${r.merged ? 1 : 0}:${r.isMergeSlave ? 1 : 0}:${cl},`;
      }
    }
    s += ';';
  }
  const links = state.synergyLinks || [];
  for (let i = 0; i < links.length; i++) {
    const ln = links[i];
    s += `S${ln.id}:${ln.orientation}:${ln.x}:${ln.y}|`;
  }
  return s;
}

/**
 * Synchronize the live PixelBuf 'ship' layer whenever rooms/merges/clutter/synergies/decks change.
 * Stamps full-bleed NB3 room plates & cruiser hull modules with TRUE Sobel relief normals!
 */
export function syncShipLayer(surface, state, app, force = false) {
  const sig = computeShipSignature(state);
  if (!force && sig === surface.lastSig) return false;
  surface.lastSig = sig;

  const decks = state.decks || [];
  const deckCount = decks.length;
  const decksBotY = getShipBottomY(state);
  const expandRect = getExpandSlotRect(state);
  const thrusterTopY = expandRect.y + expandRect.h + 2;
  const thrusterBotY = thrusterTopY + THRUSTER_H;
  const neededH = Math.max(640, thrusterBotY + 64);

  // Auto-grow PixelBuf cleanly in 256px chunks as player expands decks downward
  if (neededH > surface.shipBuf.h) {
    const nextH = Math.ceil(neededH / 256) * 256;
    surface.shipBuf = new PixelBuf(W, nextH);
    surface.shipLayer = {
      name: 'ship',
      z: Z.SURFACE,
      parallax: [1, 1],
      x: 0,
      y: 0,
      width: W,
      height: nextH,
      albedo: surface.shipBuf.albedo,
      aux: surface.shipBuf.aux,
      mat: null,
    };
  }

  const buf = surface.shipBuf;
  buf.albedo.fill(0);
  buf.aux.fill(0);

  // 1) Top Armored Cruiser Prow (296x60, centered at SHIP_CX=184, bottom aligned at DECK0_Y)
  stampSpriteToBuf(buf, 'ship_prow', SHIP_CX - 148, DECK0_Y - 60, {
    z: Z.SURFACE,
    occ: 255,
    normScale: 0.72,
    emisZ: Z.PROP,
    ztest: false,
  });

  // Top Deck 0 Steel Roof Girder Beam (232x8 at x=88, y=DECK0_Y - 8)
  stampSpriteToBuf(buf, 'floor_slab', 88, DECK0_Y - 8, {
    z: Z.SURFACE,
    occ: 255,
    normScale: 0.75,
    ztest: false,
  });

  // 2) Per-Deck Full-Bleed NB3 Room Plates, Hull Modules, Floor Slabs & Unmerged Center Bulkheads
  for (let d = 0; d < deckCount; d++) {
    const deckTop = DECK0_Y + d * DECK_H;
    const floorY = deckFloorY(d);
    const slots = decks[d].slots;
    const r0 = slots[0];
    const r1 = slots[1];
    const isMerged = Boolean(r0 && r0.merged);
    const isBottomDeck = d === deckCount - 1;

    // 2a) Left Cruiser Armor Hull + Glass Elevator Shaft (hull_left 44x58 at x=48..92)
    //     Outer armor (sx < 8): occ=255. Open shaft (sx 8..39): occ=0 (sealed at sy>=50 on bottom deck!).
    //     Shaft-to-deck pillar (sx >= 40): upper 28px occ=255, doorway 22px occ=0, slab 8px occ=255.
    stampSpriteToBuf(buf, 'hull_left', SHIP_X, deckTop, {
      normScale: 0.72,
      ztest: false,
      occFn(sx, sy) {
        if (sx < 8) return 255;
        if (sy >= 50) return (isBottomDeck || sx >= 40) ? 255 : 0;
        if (sx >= 40) return sy < 28 ? 255 : 0;
        return 0;
      },
      zFn(sx, sy, occ) {
        return occ >= 128 ? Z.SURFACE : Z.WALL;
      },
    });

    // 2b) Right Beveled Cruiser Armor Hull (hull_right 16x58 at x=312..328, occ=255)
    stampSpriteToBuf(buf, 'hull_right', 312, deckTop, {
      z: Z.SURFACE,
      occ: 255,
      normScale: 0.72,
      ztest: false,
    });

    // 2c) Full-Bleed NB3 1U / 2U Room Plates or Recessed Architectural empty_bay (occ=0, Z.WALL)
    const colsToStamp = isMerged ? [0] : [0, 1];
    for (const col of colsToStamp) {
      const room = col === 0 ? r0 : r1;
      const rx = COL_X[col];

      if (!room) {
        // Architectural empty_bay (108x50) with diagonal trusses, caution chevrons & dim work lamp!
        stampSpriteToBuf(buf, 'empty_bay', rx, deckTop, {
          z: Z.WALL,
          occ: 0,
          normScale: 0.68,
          emisZ: Z.PROP,
          emisScale: 0.85,
          ztest: false,
        });
        continue;
      }

      const plateKey = isMerged ? `grand_room_${room.typeId}` : `room_${room.typeId}`;
      stampSpriteToBuf(buf, plateKey, rx, deckTop, {
        z: Z.WALL,
        occ: 0,
        normScale: 0.72,
        emisZ: Z.PROP,
        // Keep emissive accents crisp & non-blooming like v1 play_mono8
        emisScale: room.typeId === 'catnip' && isMerged ? 0.75 : 0.90,
        ztest: false,
      });

      // Stamp unlocked personality/level clutter props cleanly along room floor (z=0.50, occ=0)
      const clutter = Array.isArray(room.clutter) ? room.clutter : [];
      for (let ci = 0; ci < Math.min(4, clutter.length); ci++) {
        const entry = clutter[ci];
        if (!entry || !entry.prop) continue;
        const propSpr = getSpriteInfo(entry.prop);
        if (!propSpr) continue;
        const px = Math.round(rx + entry.xOffset - propSpr.w / 2);
        const py = floorY - propSpr.h;
        stampSpriteToBuf(buf, entry.prop, px, py, {
          z: 0.50,
          occ: 0,
          normScale: 0.65,
          emisZ: Z.PROP,
          ztest: false,
        });
      }
    }

    // 2d) Center Partition Bulkhead (center_wall 6x50 at x=199..205, occ=255 ONLY WHEN NOT MERGED!)
    //     When both rooms are built, lower 18px cat pass-through doorway stays occ=0 so cats walk through!
    if (!isMerged) {
      const bothBuilt = Boolean(r0 && r1);
      stampSpriteToBuf(buf, 'center_wall', 199, deckTop, {
        normScale: 0.72,
        ztest: false,
        occFn(_sx, sy) {
          if (bothBuilt && sy >= 32) return 0;
          return 255;
        },
        zFn(_sx, _sy, occ) {
          return occ >= 128 ? Z.SURFACE : Z.WALL;
        },
      });
    }

    // 2e) Horizontal 8px Riveted Steel Floor Slab (floor_slab 232x8 at x=88..320, occ=255)
    stampSpriteToBuf(buf, 'floor_slab', 88, floorY, {
      z: Z.SURFACE,
      occ: 255,
      normScale: 0.75,
      ztest: false,
    });
  }

  // 3) Cross-Room Synergy Conduits & Wall-Mounted Neon Fish Signs (with Sobel relief normals!)
  const synLinks = state.synergyLinks || [];
  for (let i = 0; i < synLinks.length; i++) {
    const ln = synLinks[i];
    const pipeKey = ln.orientation === 'v' ? 'prop_pipe_v' : 'prop_pipe_h';
    const pipeSpr = getSpriteInfo(pipeKey);
    if (pipeSpr) {
      const px = Math.round(ln.x - pipeSpr.w / 2);
      const py = Math.round(ln.y - pipeSpr.h / 2);
      stampSpriteToBuf(buf, pipeKey, px, py, {
        z: Z.PROP,
        occ: 0,
        normScale: 0.72,
        emisZ: Z.PROP,
        ztest: false,
      });
    }
    const signSpr = ln.signSprite ? getSpriteInfo(ln.signSprite) : null;
    if (signSpr) {
      const sx = Math.round(ln.x + (ln.orientation === 'v' ? 20 : 0) - signSpr.w / 2);
      // For vertical synergies, mount sign cleanly high on upper room wall clear of floor bar stools & 8px slab!
      const sy = (ln.orientation === 'v' ? (ln.y - 26) : (ln.y - 4)) - signSpr.h;
      stampSpriteToBuf(buf, ln.signSprite, sx, sy, {
        z: Z.PROP,
        occ: 0,
        normScale: 0.65,
        emisZ: Z.PROP,
        ztest: false,
      });
    }
  }

  // 4) Bottom `+ EXPAND DECK` Architectural Construction Bay + Armored Thruster Keel (296x46)
  const expBayH = thrusterTopY - decksBotY; // 34px
  // Left & right armored side skirts framing the expand bay (cropped from hull_left / hull_right!)
  stampSpriteToBuf(buf, 'hull_left', SHIP_X, decksBotY, {
    clipY0: 0,
    clipH: expBayH,
    normScale: 0.70,
    ztest: false,
    occFn(sx) {
      return (sx < 8 || sx >= 40) ? 255 : 0;
    },
    zFn(_sx, _sy, occ) {
      return occ >= 128 ? Z.SURFACE : Z.WALL;
    },
  });
  stampSpriteToBuf(buf, 'hull_right', 312, decksBotY, {
    clipY0: 0,
    clipH: expBayH,
    z: Z.SURFACE,
    occ: 255,
    normScale: 0.70,
    ztest: false,
  });
  // Recessed construction steel backing across the full 220px expand bay (x=92..311, zero 4px void!)
  for (const bx of [COL_X[0], COL_X[0] + 56, COL_X[1]]) {
    stampSpriteToBuf(buf, 'empty_bay', bx, decksBotY, {
      clipY0: 14,
      clipH: expBayH,
      z: Z.WALL,
      occ: 0,
      normScale: 0.60,
      toneShift: -1,
      ztest: false,
    });
  }

  // Heavy Armored Thruster Keel (`ship_thrusters`, 296x46, centered at SHIP_CX=184)
  stampSpriteToBuf(buf, 'ship_thrusters', SHIP_CX - 148, thrusterTopY, {
    z: Z.SURFACE,
    occ: 255,
    normScale: 0.75,
    emisZ: Z.PROP,
    ztest: false,
  });

  // Upload updated ship layer cleanly (same array refs -> fresh=false -> zero GI flicker, updates shadow mask!)
  app.setLayers([surface.spaceLayer, surface.shipLayer]);
  return true;
}

/** Draw a crisp dashed monochrome rectangle into dynamic G-buffer batch */
function drawDashedRect(batch, x, y, w, h, color, dash = 5, gap = 3) {
  const step = dash + gap;
  for (let px = x; px < x + w; px += step) {
    const seg = Math.min(dash, x + w - px);
    batch.rect(px, y, seg, 1, color);
    batch.rect(px, y + h - 1, seg, 1, color);
  }
  for (let py = y; py < y + h; py += step) {
    const seg = Math.min(dash, y + h - py);
    batch.rect(x, py, 1, seg, color);
    batch.rect(x + w - 1, py, 1, seg, color);
  }
}

/**
 * Main per-frame dynamic world render pass:
 *   Draws ONLY moving 60fps elements (cats, elevator car, plumes, loot, ships, FX, wireframes)
 *   and submits strictly <=12 viewport-culled point lights (0 dropped, 0 inside solids).
 */
export function renderWorld(r, state, uiState, simTime, camY) {
  const b = r.batch;
  const fx = r.fx;
  const decks = state.decks || [];
  const deckCount = decks.length;
  const viewTop = camY - 84;
  const viewBot = camY + H + 84;
  const is1Bit = uiState.lightMode === 1;

  const expandRect = getExpandSlotRect(state);
  const thrusterTopY = expandRect.y + expandRect.h + 2;
  const thrusterBotY = thrusterTopY + THRUSTER_H;
  const gw = state.goldWreck || {};
  const isGoldFrenzy = gw.phase === 'frenzy';

  /** @type {Array<{ x: number, y: number, intensity: number, radius: number, soft?: boolean, important?: boolean, name: string, prio: number }>} */
  const lightCandidates = [];

  // =========================================================================
  // 1) PER-DECK DYNAMIC ACCENTS (Wireframes, Room Ambient FX, Point Lights)
  // =========================================================================
  for (let d = 0; d < deckCount; d++) {
    const deckTop = DECK0_Y + d * DECK_H;
    const floorY = deckFloorY(d);
    if (deckTop + DECK_H < viewTop || deckTop > viewBot) continue;

    const slots = decks[d].slots;
    const r0 = slots[0];
    const r1 = slots[1];
    const isMerged = Boolean(r0 && r0.merged);
    const colsToDraw = isMerged ? [0] : [0, 1];

    for (const col of colsToDraw) {
      const room = col === 0 ? r0 : r1;
      const rx = COL_X[col];
      const rw = isMerged ? MERGED_W : COL_W;
      const rh = floorY - deckTop;
      const rcx = rx + Math.floor(rw / 2);

      const isSelected = uiState.selectedSlot && uiState.selectedSlot.deck === d && uiState.selectedSlot.col === col;
      const isHovered = uiState.hoverSlot && uiState.hoverSlot.deck === d && uiState.hoverSlot.col === col;

      if (!room) {
        // Subtle glowing dashed blueprint wireframe + centered `+` accent over architectural empty_bay!
        const wireEmis = (isSelected || isHovered) ? 215 : (is1Bit ? 185 : 95 + Math.round(Math.sin(simTime * 3.0 + d + col) * 25));
        const wireCol = (isSelected || isHovered || is1Bit) ? 0xf4f4f4 : 0xa8a8a8;
        b.style({ z: Z.PROP, occ: 0, emis: wireEmis, shade: 'flat' });
        drawDashedRect(b, rx + 4, deckTop + 4, rw - 8, rh - 8, wireCol, 5, 3);

        const pcx = rcx;
        const pcy = deckTop + Math.floor(rh / 2) - 4;
        b.style({ z: Z.PROP, occ: 0, emis: (isSelected || isHovered) ? 235 : 165, shade: 'flat' });
        b.rect(pcx - 4, pcy - 1, 9, 2, 0xf4f4f4);
        b.rect(pcx - 1, pcy - 4, 2, 9, 0xf4f4f4);
        continue;
      }

      const typeId = room.typeId;
      const lv = room.lv || 1;

      // Ambient Room FX (Fish Bar steam / Zero-G Wash rising bubbles)
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      if (typeId === 'fish') {
        for (let i = 0; i < 3; i++) {
          const sy = floorY - 14 - ((simTime * 11 + i * 7 + d * 5) % 20);
          fx.pixel(rcx - 10 + i * 10, Math.round(sy), 0xf4f4f4, 0.85);
        }
      } else if (typeId === 'wash') {
        for (let i = 0; i < 4; i++) {
          const by = floorY - 6 - ((simTime * 14 + i * 9 + d * 3) % 26);
          const bx = rcx - 12 + i * 8 + Math.round(Math.sin(simTime * 2.5 + i) * 2);
          fx.pixel(bx, Math.round(by), 0xf4f4f4, 0.88);
        }
      }

      // Crisp 1-Bit Corner Selection / Hover Brackets
      if (isSelected || isHovered) {
        const bc = 0xf4f4f4;
        const br = 7;
        fx.style({ blend: 'alpha', lit: false, z: 0 });
        fx.rect(rx + 1, deckTop + 1, br, 1, bc, 1);
        fx.rect(rx + 1, deckTop + 1, 1, br, bc, 1);
        fx.rect(rx + rw - 1 - br, deckTop + 1, br, 1, bc, 1);
        fx.rect(rx + rw - 2, deckTop + 1, 1, br, bc, 1);
        fx.rect(rx + 1, floorY - 2, br, 1, bc, 1);
        fx.rect(rx + 1, floorY - 1 - br, 1, br, bc, 1);
        fx.rect(rx + rw - 1 - br, floorY - 2, br, 1, bc, 1);
        fx.rect(rx + rw - 2, floorY - 1 - br, 1, br, bc, 1);
      }

      // Queue Viewport-Culled Room Point Light (GUARANTEED inside open room air occ: 0!)
      const ly = deckTop + 21;
      if (ly >= camY - 60 && ly <= camY + H + 60) {
        const L_SCALE = is1Bit ? 0.64 : 0.72;
        let baseI = 0.72;
        if (typeId === 'reactor') baseI = 0.90 + 0.18 * Math.sin(simTime * 3.4 + d);
        else if (typeId === 'catnip' || typeId === 'fish') baseI = 0.80;
        else if (typeId === 'bridge') baseI = 0.76;
        const lvBoost = Math.min(0.32, (lv - 1) * 0.09);
        const synBoost = (room.synergies && room.synergies.length > 0) ? 0.12 : 0;
        const mergeBoost = isMerged ? 0.24 : 0;
        const lx = typeId === 'bridge' ? rcx + Math.sin(simTime * 1.4) * 14 : rcx;

        lightCandidates.push({
          x: lx,
          y: ly,
          intensity: (baseI + lvBoost + synBoost + mergeBoost + (room.flashTimer > 0 ? 0.28 : 0)) * L_SCALE,
          radius: (isMerged ? 116 : 70) + Math.min(20, (lv - 1) * 5),
          soft: typeId === 'wash' || typeId === 'bunk',
          important: isMerged || typeId === 'reactor',
          name: `rm_d${d}_c${col}_${typeId}`,
          prio: (isMerged ? 72 : 52) + (typeId === 'reactor' ? 15 : 0) - Math.abs((ly - (camY + H * 0.45)) * 0.05),
        });
      }
    }
  }

  // Animated flow beads along Synergy Conduits
  const synLinks = state.synergyLinks || [];
  if (synLinks.length > 0) {
    fx.style({ blend: 'alpha', lit: false, z: 0 });
    for (let i = 0; i < synLinks.length; i++) {
      const ln = synLinks[i];
      if (ln.y < viewTop - 24 || ln.y > viewBot + 24) continue;
      if (ln.orientation === 'v') {
        const pulseY = ln.y - 10 + ((simTime * 22 + i * 7) % 20);
        fx.rect(Math.round(ln.x) - 1, Math.round(pulseY), 2, 3, 0xf4f4f4, 0.92);
      } else {
        const pulseX = ln.x - 10 + ((simTime * 22 + i * 7) % 20);
        fx.rect(Math.round(pulseX), Math.round(ln.y) - 1, 3, 2, 0xf4f4f4, 0.92);
      }
    }
  }

  // =========================================================================
  // 2) `+ EXPAND DECK` GLOWING BLUEPRINT WIREFRAME + THRUSTER PLUMES
  // =========================================================================
  if (expandRect.y + expandRect.h >= viewTop && expandRect.y <= viewBot) {
    const canAffordExpand = (state.alloy || 0) >= getExpandDeckCost(state);
    const isExpandHover = !!uiState.hoverExpand;
    const exEmis = isExpandHover ? 235 : (is1Bit ? 205 : (canAffordExpand ? 160 + Math.round(Math.sin(simTime * 4) * 35) : 90));
    const exCol = (isExpandHover || canAffordExpand || is1Bit) ? 0xf4f4f4 : 0x909090;
    b.style({ z: Z.PROP, occ: 0, emis: exEmis, shade: 'flat' });
    drawDashedRect(b, expandRect.x, expandRect.y, expandRect.w, expandRect.h, exCol, 6, 3);
  }

  // Animated Twin Plasma Thruster Plumes (aligned dead-center under the 296x46 ship_thrusters bells!)
  if (thrusterBotY + 24 >= viewTop && thrusterTopY <= viewBot) {
    const frenzyBoost = isGoldFrenzy ? 6 : 0;
    const thrustLen = 10 + (Math.floor(simTime * 16) % 2) * 3 + frenzyBoost;
    b.style({ z: Z.PROP, occ: 0, emis: 215, shade: 'flat' });
    for (const tx of [79, 281]) {
      b.rect(tx - 11, thrusterBotY - 3, 22, 4, 0xf4f4f4);
      b.rect(tx - 8, thrusterBotY + 1, 16, Math.max(4, thrustLen - 5), 0xd8d8d8);
      b.rect(tx - 4, thrusterBotY + Math.max(5, thrustLen - 4), 8, 4, 0xa2a2a2);
    }

    const tly = thrusterBotY + 12;
    if (tly >= camY - 40 && tly <= camY + H + 80) {
      const L_SCALE = is1Bit ? 0.56 : 0.68;
      lightCandidates.push({
        x: SHIP_CX,
        y: tly,
        intensity: (0.76 + (Math.floor(simTime * 14) % 2) * 0.14 + (frenzyBoost > 0 ? 0.35 : 0)) * L_SCALE,
        radius: 128,
        soft: true,
        name: 'thruster_bounce',
        prio: 40,
      });
    }
  }

  // =========================================================================
  // 3) MOVING GLASS ELEVATOR CARRIAGE + ELEVATOR LAMP
  // =========================================================================
  const elevY = typeof state.elevY === 'number' ? state.elevY : deckFloorY(0);
  if (elevY >= viewTop && elevY - 36 <= viewBot) {
    drawV2Sprite(b, 'elev_car', ELEV_X, elevY, { z: Z.PROP, occ: 0, shade: 'flat' });
    b.style({ z: Z.PROP, occ: 0, emis: 175, shade: 'flat' });
    b.rect(ELEV_X - 7, Math.round(elevY) - 31, 14, 2, 0xf4f4f4);

    if (elevY - 16 >= camY - 40 && elevY - 16 <= camY + H + 40) {
      lightCandidates.push({
        x: ELEV_X,
        y: elevY - 16,
        intensity: is1Bit ? 0.62 : 0.74,
        radius: 70,
        important: true,
        name: 'elevator_lamp',
        prio: 85,
      });
    }
  }

  // =========================================================================
  // 4) GENUINE NB3 2-HEAD-TALL MICRO-CHIBI CATS (via cats.js drawCat)
  // =========================================================================
  const cats = state.cats || [];
  let evaCat = null;
  for (let i = 0; i < cats.length; i++) {
    const c = cats[i];
    if (c.isEva) evaCat = c;
    if (c.y < viewTop - 28 || c.y > viewBot + 28) continue;

    // Crisp swaying 1px EVA safety tether to right cruiser armor hull (x=327)
    if (c.isEva) {
      const anchorX = 327;
      const anchorY = DECK0_Y + 28;
      const mx = (anchorX + c.x) * 0.5 + Math.sin(simTime * 2.1) * 3;
      const my = (anchorY + c.y - 8) * 0.5 + Math.cos(simTime * 1.8) * 3;
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      fx.line(anchorX, anchorY, mx, my, 1, 0xf4f4f4, 0.9);
      fx.line(mx, my, c.x - 5, c.y - 8, 1, 0xf4f4f4, 0.9);
    }

    drawCat(b, c, camY, Z, { drawTether: false, z: (c.isSSR || c.isImpostor || c.isEva) ? Z.HERO : Z.ACTOR });
  }

  // EVA cat helmet headlamp (strictly outside hull_right x=312..328!)
  if (evaCat && evaCat.y >= camY - 40 && evaCat.y <= camY + H + 40) {
    lightCandidates.push({
      x: Math.max(334, evaCat.x),
      y: evaCat.y - 9,
      intensity: is1Bit ? 0.64 : 0.76,
      radius: 58,
      name: 'eva_headlamp',
      prio: 45,
    });
  }

  // =========================================================================
  // 5) FLOATING DEEP-SPACE SALVAGE, CRYO PODS, PIRATE RAIDER & GOLD WRECK
  // =========================================================================
  const spaceItems = state.spaceItems || [];
  for (let i = 0; i < spaceItems.length; i++) {
    const it = spaceItems[i];
    const iy = it.y + (it.state === 'drift' ? Math.sin(simTime * 2.2 + (it.phase || i)) * 2.0 : 0);
    if (iy < viewTop - 32 || iy > viewBot + 32) continue;

    const spName = it.sprite || it.kind || 'loot_scrap';
    const isCryo = spName === 'loot_cryo' || spName === 'loot_mystery_cryo';
    const isMystery = spName === 'loot_mystery_cryo';
    drawV2Sprite(b, spName, it.x, iy + 10, {
      z: Z.HERO,
      occ: 0,
      emisBoost: isMystery ? 70 : (isCryo ? 38 : 0),
      shade: 'round',
    });

    if (isCryo) {
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      const rPulse = (isMystery ? 15 : 13) + Math.sin(simTime * 4 + i) * 1.5;
      fx.ring(it.x, iy, rPulse, 1, 0xf4f4f4, isMystery ? 0.76 : 0.45);
      if (isMystery) {
        fx.star(it.x + 8, iy - 9, 4, 0xf4f4f4, 0.92, 1);
      }
    }
  }

  // Active Pirate Raider Skiff
  const raider = state.raider;
  if (raider && raider.active && raider.hp > 0) {
    const ry = raider.y;
    if (ry >= viewTop - 40 && ry <= viewBot + 40) {
      drawV2Sprite(b, 'ship_raider', raider.x, ry + 11, {
        z: Z.HERO,
        occ: 0,
        emisBoost: raider.flashTimer > 0 ? 110 : 28,
      });
      const maxHp = raider.maxHp || 3;
      const pipW = 5;
      const startX = Math.round(raider.x - (maxHp * (pipW + 2)) / 2);
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      for (let h = 0; h < maxHp; h++) {
        fx.rect(startX + h * (pipW + 2), Math.round(ry - 16), pipW, 2, h < raider.hp ? 0xf4f4f4 : 0x484848, 0.95);
      }
      lightCandidates.push({
        x: raider.x,
        y: ry,
        intensity: is1Bit ? 0.72 : 0.86,
        radius: 66,
        name: 'raider_glow',
        prio: 78,
      });
    }
  }

  // Active Massive Ornate Derelict Gold Wreck (Single Non-Blocking AD Event!)
  if (gw && (gw.phase === 'drifting' || gw.phase === 'frenzy')) {
    const gwx = gw.x;
    const gwy = gw.y;
    if (gwy >= viewTop - 60 && gwy <= viewBot + 60) {
      drawV2Sprite(b, gw.sprite || 'ship_gold_wreck', gwx, gwy + 20, {
        z: Z.HERO,
        occ: 0,
        emisBoost: isGoldFrenzy ? 95 : 42,
      });
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      for (let s = 0; s < (isGoldFrenzy ? 6 : 3); s++) {
        const sx = gwx - 28 + ((s * 23 + Math.floor(simTime * 12) * 7) % 56);
        const sy = gwy - 10 + ((s * 11) % 20);
        fx.star(sx, sy, isGoldFrenzy ? 5 : 3, 0xf4f4f4, 0.92, 1);
      }
      lightCandidates.push({
        x: gwx,
        y: gwy + 8,
        intensity: (isGoldFrenzy ? 1.45 : 0.96) * (is1Bit ? 0.72 : 0.84),
        radius: isGoldFrenzy ? 136 : 98,
        important: true,
        name: 'gold_wreck',
        prio: isGoldFrenzy ? 100 : 88,
      });
    }
  }

  // =========================================================================
  // 6) ACTIVE GRAPPLE TETHERS, LASER BOLTS, SPARKS & SWIPE TRAIL FX
  // =========================================================================
  fx.style({ blend: 'alpha', lit: false, z: 0 });

  const tethers = state.tethers || [];
  for (let i = 0; i < tethers.length; i++) {
    const bm = tethers[i];
    fx.band(bm.x0, bm.y0, bm.x1, bm.y1, bm.gold ? 3 : 2, bm.gold ? 7 : 4, 0xf4f4f4, bm.gold ? 0.28 : 0.20);
    fx.line(bm.x0, bm.y0, bm.x1, bm.y1, bm.gold ? 1.8 : 1.3, 0xf4f4f4, 0.96);
    drawV2Sprite(b, 'grapple_claw', bm.x1, bm.y1 + 7, { z: Z.FRONT, occ: 0, emisBoost: bm.gold ? 105 : 70 });
    if (i === 0 && bm.y1 >= camY - 40 && bm.y1 <= camY + H + 40) {
      lightCandidates.push({
        x: bm.x1,
        y: bm.y1,
        intensity: (bm.gold ? 1.15 : 0.92) * (is1Bit ? 0.65 : 0.78),
        radius: bm.gold ? 76 : 60,
        name: 'grapple_beam',
        prio: 92,
      });
    }
  }

  const lasers = state.lasers || [];
  for (let i = 0; i < lasers.length; i++) {
    const lz = lasers[i];
    fx.line(lz.x0, lz.y0, lz.x1, lz.y1, 2.6, 0xf4f4f4, 0.96);
    fx.circle(lz.x1, lz.y1, 5, 0xf4f4f4, 0.88);
    if (i === 0) {
      lightCandidates.push({
        x: lz.x1,
        y: lz.y1,
        intensity: 1.25 * (is1Bit ? 0.7 : 0.82),
        radius: 80,
        name: 'laser_hit',
        prio: 95,
      });
    }
  }

  const sparks = state.sparks || [];
  for (let i = 0; i < sparks.length; i++) {
    const p = sparks[i];
    if (p.y < viewTop || p.y > viewBot) continue;
    fx.rect(Math.round(p.x), Math.round(p.y), 2, 2, 0xf4f4f4, clamp((p.life || 0.3) * 2.5, 0.25, 1));
  }

  const trail = uiState.swipeTrail || [];
  if (trail.length >= 2) {
    for (let i = 1; i < trail.length; i++) {
      const a = trail[i - 1];
      const pt = trail[i];
      const frac = i / (trail.length - 1);
      const alpha = clamp(pt.life * 3.8 * frac, 0.15, 0.98);
      const w = Math.max(1, Math.round(1 + frac * 2.4));
      fx.line(a.x, a.y, pt.x, pt.y, w, 0xf4f4f4, alpha);
    }
    const head = trail[trail.length - 1];
    if (head && head.life > 0.06) {
      fx.star(head.x, head.y, 5, 0xf4f4f4, 0.95, 1);
    }
  }

  // =========================================================================
  // 7) SUBMIT STRICTLY <= 12 VIEWPORT-CULLED POINT LIGHTS (0 DROPPED!)
  // =========================================================================
  lightCandidates.sort((a, b2) => b2.prio - a.prio);
  const finalLights = lightCandidates.slice(0, 12);
  const WHT = [1.0, 1.0, 1.0];
  for (let i = 0; i < finalLights.length; i++) {
    const l = finalLights[i];
    r.addLight({
      x: l.x,
      y: l.y,
      color: WHT,
      intensity: l.intensity,
      radius: l.radius,
      kind: 'point',
      soft: !!l.soft,
      important: !!l.important,
      name: l.name,
    });
  }

  return { lightsUsed: finalLights.length };
}
