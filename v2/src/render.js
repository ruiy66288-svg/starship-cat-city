// @ts-check
// Plan A v2 WebGL2 Monochrome Renderer (pixelcore deferred 2D lighting + modular warship cutaway)
// Owns all world-space G-buffer drawing, FX, viewport-culled <=12 point lights, and baked deep-space sky.

import { bakeScene, Z, clamp, makeRng } from '../../engine/pixelcore.js';
import { V2_ASSETS, MONO_TONES, compileSprite } from '../assets/v2_assets.js';
import {
  W, H, SHIP_X, SHIP_RIGHT, ELEV_X, COL_X, COL_W, MERGED_W, DECK0_Y, DECK_H,
  deckFloorY, ROOM_TYPES, getExpandSlotRect, getShipBottomY, getRoomAt, getExpandDeckCost,
} from './world.js';
import { drawCat } from './cats.js';

export const THRUSTER_H = 36;
export const SHIP_CX = Math.floor((SHIP_X + SHIP_RIGHT) / 2); // 184

// Pre-compile all RLE sprites from V2_ASSETS into fast horizontal spans once at module load
/** @type {Record<string, { w: number, h: number, spans: Array<[number, number, number, number, number]> }>} */
const SPRITES = Object.create(null);
if (V2_ASSETS && V2_ASSETS.sprites) {
  for (const [name, raw] of Object.entries(V2_ASSETS.sprites)) {
    try {
      SPRITES[name] = compileSprite(raw);
    } catch (err) {
      console.warn(`[render] failed to compile sprite "${name}":`, err);
    }
  }
}

export function getSpriteInfo(name) {
  return SPRITES[name] || null;
}

/**
 * Draw a pre-compiled V2 monochrome sprite into pixelcore's G-buffer batch.
 * Coordinates are WORLD px (pixelcore subtracts scene.camera on GPU).
 * @param {any} batch
 * @param {string} name
 * @param {number} cx
 * @param {number} bottomY
 * @param {{ flip?: boolean, z?: number, occ?: number, emisBoost?: number, shade?: 'flat'|'round'|'bevel' }} [opts]
 */
export function drawV2Sprite(batch, name, cx, bottomY, opts = {}) {
  const spr = SPRITES[name];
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
 * Bake a tall deep-space monochrome starfield with gentle vertical parallax for 20+ decks.
 * Strictly neutral ink-black #141414 (no pure #000000) on unlit Z.SKY.
 */
export function bakeSpaceBackdrop(seed = 7) {
  return bakeScene({
    seed,
    view: [W, H],
    size: [W, 2600],
    layers: [
      { name: 'space', z: Z.SKY, parallax: [0, 0.22] },
    ],
    stages: [
      {
        name: 'deep_space_stars',
        paint(ctx) {
          const SP = ctx.layers.space;
          const rng = makeRng((seed || 7) ^ 0x51a7);
          const lw = SP.w || SP.width || W;
          const lh = SP.h || SP.height || 1072;
          SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).rect(0, 0, lw, lh, 0x141414);

          // Faint deep-space dust stipple (strictly subtle monochrome)
          for (let i = 0; i < 420; i++) {
            const x = Math.floor(rng() * lw);
            const y = Math.floor(rng() * lh);
            SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0x242424);
          }

          // Distant crisp stars (3 monochrome brightness tiers)
          for (let i = 0; i < 360; i++) {
            const x = Math.floor(rng() * (lw - 6)) + 3;
            const y = Math.floor(rng() * (lh - 6)) + 3;
            const r = rng();
            if (r < 0.60) {
              SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0x606060);
            } else if (r < 0.90) {
              SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0xb8b8b8);
            } else {
              const br = SP.brush({ z: Z.SKY, occ: 0, emis: 0 });
              br.put(x, y, 0xf4f4f4);
              br.put(x - 1, y, 0x7a7a7a);
              br.put(x + 1, y, 0x7a7a7a);
              br.put(x, y - 1, 0x7a7a7a);
              br.put(x, y + 1, 0x7a7a7a);
            }
          }

          // Subtle faint deep-space sector ticks along far margins
          const tickBrush = SP.brush({ z: Z.SKY, occ: 0, emis: 0 });
          for (let y = 40; y < lh; y += 64) {
            tickBrush.rect(4, y, 4, 1, 0x2a2a2a);
            tickBrush.rect(lw - 8, y, 4, 1, 0x2a2a2a);
          }
        },
      },
    ],
  });
}

/** Draw a crisp dashed monochrome rectangle into G-buffer batch */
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

/** Draw recessed interior back wall styled by shell type ('steel' | 'glass' | 'cantilever') */
function drawRoomBackWall(batch, x, y, w, h, shell, isMerged) {
  if (shell === 'glass') {
    batch.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
    batch.rect(x, y, w, h, 0x1c1c1c);
    batch.rect(x, y, w, 3, 0x383838);
    batch.rect(x, y + h - 6, w, 6, 0x2c2c2c);
    batch.rect(x, y + h - 6, w, 1, 0x525252);
    const mullionStep = isMerged ? 44 : 36;
    for (let mx = x + mullionStep; mx < x + w - 8; mx += mullionStep) {
      batch.rect(mx, y + 3, 2, h - 9, 0x363636);
    }
    for (let i = 0; i < (isMerged ? 5 : 3); i++) {
      const gx = x + 12 + i * 36;
      const gy = y + 9 + (i % 2) * 8;
      batch.rect(gx, gy, 3, 1, 0x3e3e3e);
      batch.rect(gx - 2, gy + 2, 3, 1, 0x3e3e3e);
    }
  } else if (shell === 'cantilever') {
    batch.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
    batch.rect(x, y, w, h, 0x222222);
    for (let gx = x + 18; gx < x + w - 6; gx += 26) {
      batch.rect(gx, y, 2, h, 0x2f2f2f);
    }
    batch.rect(x, y + 14, w, 2, 0x323232);
    batch.rect(x, y + h - 4, w, 4, 0x2a2a2a);
    for (let hx = x + 2; hx < x + w - 6; hx += 10) {
      batch.rect(hx, y + h - 3, 4, 2, 0x5c5c5c);
    }
  } else {
    batch.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
    batch.rect(x, y, w, h, 0x282828);
    batch.rect(x, y + 18, w, 1, 0x1e1e1e);
    batch.rect(x, y + 19, w, 1, 0x363636);
    batch.rect(x, y + h - 10, w, 10, 0x232323);
    batch.rect(x, y + h - 10, w, 1, 0x3c3c3c);
    for (let px = x + 24; px < x + w - 8; px += 28) {
      batch.rect(px, y, 1, h, 0x1f1f1f);
      batch.rect(px + 2, y + 4, 1, 1, 0x444444);
      batch.rect(px + 2, y + 14, 1, 1, 0x444444);
      batch.rect(px + 2, y + h - 7, 1, 1, 0x444444);
    }
  }
}

/**
 * Main per-frame world render pass: draws modular ship, cats, space targets, FX, and strictly <=12 culled lights.
 * Returns { lightsUsed }.
 */
export function renderWorld(r, state, uiState, simTime, camY) {
  const b = r.batch;
  const fx = r.fx;
  const decks = state.decks || [];
  const deckCount = decks.length;
  const viewTop = camY - 80;
  const viewBot = camY + H + 80;
  const is1Bit = uiState.lightMode === 1;

  const shipTopY = DECK0_Y;
  const decksBotY = getShipBottomY(state);
  const expandRect = getExpandSlotRect(state); // { x: 92, y: decksBotY + 4, w: 220, h: 28 }
  const thrusterTopY = expandRect.y + expandRect.h + 2;
  const thrusterBotY = thrusterTopY + THRUSTER_H;
  const gw = state.goldWreck || {};
  const isGoldFrenzy = gw.phase === 'frenzy';

  // =========================================================================
  // 1) SHIP EXTERIOR: TOP PROW, ROOF SLAB & LEFT ELEVATOR SHAFT
  // =========================================================================

  // Top Armored Warship Prow (above Deck 0 roof)
  if (shipTopY >= viewTop && shipTopY - 56 <= viewBot) {
    drawV2Sprite(b, 'ship_prow', SHIP_CX, shipTopY, { z: Z.SURFACE, occ: 255, shade: 'bevel' });
    // Subtle blinking beacon right on the dorsal right-hand comms spire tip
    const pulse = (Math.sin(simTime * 4.5) > 0.25) ? 210 : 75;
    b.style({ z: Z.PROP, occ: 0, emis: pulse, shade: 'flat' });
    b.rect(SHIP_X + 221, shipTopY - 37, 2, 2, 0xf4f4f4);
  }

  // Top Deck 0 Roof Slab (6px thick steel armor, occ: 255)
  if (shipTopY >= viewTop && shipTopY - 8 <= viewBot) {
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'bevel' });
    b.rect(SHIP_X, shipTopY - 6, SHIP_RIGHT - SHIP_X, 6, 0x3a3a3a);
    b.rect(SHIP_X, shipTopY - 6, SHIP_RIGHT - SHIP_X, 1, 0xa8a8a8);
    b.rect(SHIP_X, shipTopY - 1, SHIP_RIGHT - SHIP_X, 1, 0x1c1c1c);
  }

  // Continuous Left Outer Armor Hull (x=48..56, occ: 255) & Glass Elevator Shaft Backing (x=56..88, occ: 0)
  const hullVisTop = Math.max(shipTopY, Math.floor(viewTop));
  const hullVisBot = Math.min(decksBotY, Math.ceil(viewBot));
  if (hullVisBot > hullVisTop) {
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'bevel' });
    b.rect(SHIP_X, hullVisTop, 8, hullVisBot - hullVisTop, 0x363636);
    b.rect(SHIP_X, hullVisTop, 2, hullVisBot - hullVisTop, 0x9c9c9c);
    b.rect(SHIP_X + 7, hullVisTop, 1, hullVisBot - hullVisTop, 0x1e1e1e);

    // Glass elevator shaft interior (occ: 0, open vertically across all decks!)
    b.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
    b.rect(SHIP_X + 8, hullVisTop, 32, hullVisBot - hullVisTop, 0x1d1d1d);
    b.rect(ELEV_X - 11, hullVisTop, 2, hullVisBot - hullVisTop, 0x3f3f3f);
    b.rect(ELEV_X + 9, hullVisTop, 2, hullVisBot - hullVisTop, 0x3f3f3f);
    b.rect(ELEV_X, hullVisTop, 1, hullVisBot - hullVisTop, 0x555555);

    const startRung = Math.floor((hullVisTop - shipTopY) / 14) * 14 + shipTopY;
    for (let ry = startRung; ry < hullVisBot; ry += 14) {
      if (ry >= hullVisTop) b.rect(SHIP_X + 8, ry, 32, 1, 0x292929);
    }
  }

  // =========================================================================
  // 2) PER-DECK MODULAR ROOMS, BULKHEADS, CLUTTER & HERO MACHINES
  // =========================================================================
  /** @type {Array<{ x: number, y: number, intensity: number, radius: number, soft?: boolean, important?: boolean, name: string, prio: number }>} */
  const lightCandidates = [];

  for (let d = 0; d < deckCount; d++) {
    const deckTop = DECK0_Y + d * DECK_H;
    const floorY = deckFloorY(d);
    const slabBot = deckTop + DECK_H;
    if (slabBot < viewTop || deckTop > viewBot) continue;

    const slots = decks[d].slots;
    const r0 = slots[0];
    const r1 = slots[1];
    const isMerged = Boolean(r0 && r0.merged);
    const rightRoom = isMerged ? r0 : r1;
    const rightDef = rightRoom ? ROOM_TYPES[rightRoom.typeId] : null;
    const rightShell = rightDef ? rightDef.shell : 'steel';

    // 2a) Horizontal 8px Steel Floor Slab (occ: 255) spanning rooms (x=88..320) + outer left cap (48..56)
    //     Elevator shaft x=56..88 stays OPEN between decks, and is SEALED on the bottom deck so no light leaks!
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'bevel' });
    const isBottomDeck = d === deckCount - 1;
    if (isBottomDeck) {
      b.rect(SHIP_X, floorY, SHIP_RIGHT - SHIP_X, 8, 0x303030);
      b.rect(SHIP_X, floorY, SHIP_RIGHT - SHIP_X, 1, 0x989898);
      b.rect(SHIP_X, floorY + 7, SHIP_RIGHT - SHIP_X, 1, 0x1a1a1a);
    } else {
      b.rect(SHIP_X, floorY, 8, 8, 0x444444);
      b.rect(88, floorY, SHIP_RIGHT - 88, 8, 0x303030);
      b.rect(88, floorY, SHIP_RIGHT - 88, 1, 0x989898);
      b.rect(88, floorY + 7, SHIP_RIGHT - 88, 1, 0x1a1a1a);
    }
    for (let fx2 = 96; fx2 < SHIP_RIGHT - 10; fx2 += 18) {
      b.rect(fx2, floorY + 3, 6, 2, 0x202020);
      b.rect(fx2 + 10, floorY + 3, 2, 2, 0x5c5c5c);
    }

    // 2b) Shaft-to-Deck Column (x=88..92, occ: 255 on upper 28px; lower 22px OPEN doorway for cats & light!)
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'flat' });
    b.rect(88, deckTop, 4, 28, 0x424242);
    b.rect(88, deckTop + 26, 4, 2, 0x8a8a8a);

    // 2c) Right Outer Warship Armor Hull (x=312..320, occ: 255; glass rooms get armored window viewport!)
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'bevel' });
    if (rightShell === 'glass' && rightRoom) {
      b.rect(312, deckTop, 8, 12, 0x3c3c3c);
      b.rect(312, floorY - 10, 8, 10, 0x3c3c3c);
      b.rect(318, deckTop, 2, 12, 0x9c9c9c);
      b.rect(318, floorY - 10, 2, 10, 0x9c9c9c);
      b.style({ z: Z.PROP, occ: 0, emis: 30, shade: 'flat' });
      b.rect(314, deckTop + 12, 4, floorY - deckTop - 22, 0x5a5a5a);
      b.rect(317, deckTop + 12, 1, floorY - deckTop - 22, 0xb8b8b8);
    } else {
      b.rect(312, deckTop, 8, DECK_H - 8, 0x363636);
      b.rect(318, deckTop, 2, DECK_H - 8, 0x9c9c9c);
      b.rect(312, deckTop, 1, DECK_H - 8, 0x1e1e1e);
      if (rightShell === 'cantilever' && rightRoom) {
        b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'bevel' });
        b.rect(320, floorY - 4, 9, 4, 0x626262);
        b.rect(320, deckTop + 7, 7, 3, 0x525252);
        b.rect(326, deckTop + 7, 2, floorY - deckTop - 7, 0x484848);
        b.style({ z: Z.PROP, occ: 0, emis: 155, shade: 'flat' });
        b.rect(327, floorY - 3, 2, 2, 0xf4f4f4);
      }
    }

    // 2d) Center Bulkhead Wall (x=200..204, occ: 255 ONLY WHEN NOT MERGED!)
    if (!isMerged) {
      b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'flat' });
      if (r0 && r1) {
        b.rect(200, deckTop, 4, 32, 0x3d3d3d);
        b.rect(200, deckTop + 30, 4, 2, 0x828282);
        b.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
        b.rect(200, deckTop + 32, 4, floorY - (deckTop + 32), 0x1f1f1f);
      } else {
        b.rect(200, deckTop, 4, floorY - deckTop, 0x3d3d3d);
        b.rect(201, deckTop, 2, floorY - deckTop, 0x555555);
      }
    } else {
      // Merged 2U Grand Room! Center wall removed (occ: 0) — full 220px open 2D light field!
      b.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
      b.rect(196, deckTop, 12, 3, 0x525252);
    }

    // 2e) Render Rooms or Empty `+ BUILD` Slots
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
        // ---- EMPTY `+ BUILD` SLOT ----
        b.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
        b.rect(rx, deckTop, rw, rh, 0x1a1a1a);

        const glowPulse = 85 + Math.round(Math.sin(simTime * 3.0 + d + col) * 28);
        const wireEmis = (isSelected || isHovered) ? 210 : glowPulse;
        const wireCol = (isSelected || isHovered) ? 0xf4f4f4 : 0xa8a8a8;
        b.style({ z: Z.PROP, occ: 0, emis: wireEmis, shade: 'flat' });
        drawDashedRect(b, rx + 5, deckTop + 5, rw - 10, rh - 10, wireCol, 5, 3);

        const pcx = rcx;
        const pcy = deckTop + Math.floor(rh / 2) - 4;
        b.style({ z: Z.PROP, occ: 0, emis: (isSelected || isHovered) ? 235 : 155, shade: 'flat' });
        b.rect(pcx - 5, pcy - 1, 11, 2, 0xf4f4f4);
        b.rect(pcx - 1, pcy - 5, 2, 11, 0xf4f4f4);
        continue;
      }

      // ---- BUILT ROOM ----
      const typeId = room.typeId;
      const def = ROOM_TYPES[typeId] || { shell: 'steel', machineSprite: `mach_${typeId}`, grandSprite: `grand_${typeId}` };
      const lv = room.lv || 1;
      const flashBoost = room.flashTimer > 0 ? Math.round(clamp(room.flashTimer * 120, 0, 80)) : 0;

      // 1) Recessed back wall (`Z.WALL`, `occ: 0`)
      drawRoomBackWall(b, rx, deckTop, rw, rh, def.shell, isMerged);

      // 2) Ceiling light fixture bar (`Z.PROP`, emissive)
      b.style({ z: Z.PROP, occ: 0, emis: clamp(170 + lv * 10 + flashBoost, 0, 255), shade: 'flat' });
      const lampW = isMerged ? 44 : 22;
      b.rect(rcx - Math.floor(lampW / 2), deckTop + 1, lampW, 2, 0xf4f4f4);

      // 3) Up to 4 Interior Clutter Props (`room.clutter = [{ slotIdx, prop, xOffset }]`)
      const clutter = Array.isArray(room.clutter) ? room.clutter : [];
      for (let ci = 0; ci < Math.min(4, clutter.length); ci++) {
        const entry = clutter[ci];
        if (!entry) continue;
        const propName = typeof entry === 'string' ? entry : entry.prop;
        const px = typeof entry === 'object' && typeof entry.xOffset === 'number'
          ? (rx + entry.xOffset)
          : (rx + 16 + ci * 24);
        if (propName) {
          drawV2Sprite(b, propName, px, floorY, { z: 0.52, occ: 0, shade: 'round' });
        }
      }

      // 4) Hero Machine (`grand_<type>` when merged, `mach_<type>` when 1U!)
      const machSprite = isMerged ? (def.grandSprite || `grand_${typeId}`) : (def.machineSprite || `mach_${typeId}`);
      const machPulse = typeId === 'reactor'
        ? Math.round(Math.sin(simTime * 3.8 + d) * 24)
        : typeId === 'catnip'
          ? Math.round(Math.sin(simTime * 2.4 + d) * 18)
          : 0;
      drawV2Sprite(b, machSprite, rcx, floorY, {
        z: 0.49,
        occ: 0,
        emisBoost: Math.max(0, machPulse + Math.floor(flashBoost * 0.5)),
        shade: 'round',
      });

      // 5) Ambient Room FX (Fish Bar steam / Zero-G Wash bubbles)
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      if (typeId === 'fish') {
        for (let i = 0; i < 3; i++) {
          const sy = floorY - 14 - ((simTime * 11 + i * 7 + d * 5) % 20);
          fx.pixel(rcx - 8 + i * 8, Math.round(sy), 0xf4f4f4, 0.8);
        }
      } else if (typeId === 'wash') {
        for (let i = 0; i < 4; i++) {
          const by = floorY - 6 - ((simTime * 14 + i * 9 + d * 3) % 28);
          const bx = rcx - 14 + i * 9 + Math.round(Math.sin(simTime * 2.5 + i) * 2);
          fx.pixel(bx, Math.round(by), 0xf4f4f4, 0.85);
        }
      }

      // 6) Crisp Selection / Hover Corner Brackets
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

      // 7) Queue Viewport-Culled Room Point Light (GUARANTEED inside open room air, occ: 0!)
      const ly = deckTop + 21;
      if (ly >= camY - 60 && ly <= camY + H + 60) {
        const L_SCALE = is1Bit ? 0.56 : 0.60;
        let baseI = 0.72;
        if (typeId === 'reactor') baseI = 0.86 + 0.16 * Math.sin(simTime * 3.4 + d);
        else if (typeId === 'catnip' || typeId === 'fish') baseI = 0.78;
        else if (typeId === 'bridge') baseI = 0.76;
        const lvBoost = Math.min(0.36, (lv - 1) * 0.10);
        const synBoost = (room.synergies && room.synergies.length > 0) ? 0.12 : 0;
        const mergeBoost = isMerged ? 0.22 : 0;
        const lx = typeId === 'bridge' ? rcx + Math.sin(simTime * 1.4) * 14 : rcx;

        lightCandidates.push({
          x: lx,
          y: ly,
          intensity: (baseI + lvBoost + synBoost + mergeBoost + (room.flashTimer > 0 ? 0.3 : 0)) * L_SCALE,
          radius: (isMerged ? 112 : 68) + Math.min(20, (lv - 1) * 5),
          soft: typeId === 'wash' || typeId === 'bunk',
          important: isMerged || typeId === 'reactor',
          name: `rm_d${d}_c${col}_${typeId}`,
          prio: (isMerged ? 72 : 52) + (typeId === 'reactor' ? 15 : 0) - Math.abs((ly - (camY + H * 0.45)) * 0.05),
        });
      }
    }
  }

  // =========================================================================
  // 2f) CROSS-ROOM SYNERGY PIPES & NEON SIGNS (`state.synergyLinks`)
  // =========================================================================
  const synLinks = state.synergyLinks || [];
  for (let i = 0; i < synLinks.length; i++) {
    const ln = synLinks[i];
    if (ln.y < viewTop - 24 || ln.y > viewBot + 24) continue;

    if (ln.orientation === 'v') {
      // Vertical conduit crossing the 8px slab between stacked rooms!
      drawV2Sprite(b, 'prop_pipe_v', ln.x, ln.y + 10, { z: Z.PROP, occ: 0, emisBoost: 45 });
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      const pulseY = ln.y - 10 + ((simTime * 22 + i * 7) % 20);
      fx.rect(Math.round(ln.x) - 1, Math.round(pulseY), 2, 3, 0xf4f4f4, 0.9);
    } else {
      // Horizontal conduit spanning center bulkhead between adjacent rooms!
      drawV2Sprite(b, 'prop_pipe_h', ln.x, ln.y + 6, { z: Z.PROP, occ: 0, emisBoost: 45 });
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      const pulseX = ln.x - 10 + ((simTime * 22 + i * 7) % 20);
      fx.rect(Math.round(pulseX), Math.round(ln.y) - 1, 3, 2, 0xf4f4f4, 0.9);
    }

    if (ln.signSprite) {
      // For vertical synergies, mount sign cleanly on upper room wall (4px clear above the 8px steel floor slab!)
      const signX = ln.x + (ln.orientation === 'v' ? 20 : 0);
      const signBottomY = ln.orientation === 'v' ? (ln.y - 12) : (ln.y - 4);
      drawV2Sprite(b, ln.signSprite, signX, signBottomY, {
        z: Z.PROP,
        occ: 0,
        emisBoost: 75,
      });
    }
  }

  // =========================================================================
  // 3) BOTTOM `+ EXPAND DECK` GLOWING BLUEPRINT SLOT + THRUSTER SKIRT
  // =========================================================================
  if (expandRect.y + expandRect.h >= viewTop && expandRect.y <= viewBot) {
    const canAffordExpand = (state.alloy || 0) >= getExpandDeckCost(state);
    const isExpandHover = !!uiState.hoverExpand;

    // Outer steel weld struts + elevator pit housing under shaft (x=56..88)
    b.style({ z: Z.SURFACE, occ: 255, emis: 0, shade: 'flat' });
    b.rect(SHIP_X, decksBotY, 8, expandRect.h + 6, 0x363636);
    b.rect(SHIP_RIGHT - 8, decksBotY, 8, expandRect.h + 6, 0x363636);
    b.rect(88, decksBotY, 4, expandRect.h + 6, 0x343434);
    b.style({ z: Z.WALL, occ: 0, emis: 0, shade: 'flat' });
    b.rect(SHIP_X + 8, decksBotY, 32, expandRect.h + 6, 0x202020);
    // Elevator hydraulic pit piston bars
    b.rect(ELEV_X - 6, decksBotY + 3, 3, expandRect.h, 0x3e3e3e);
    b.rect(ELEV_X + 3, decksBotY + 3, 3, expandRect.h, 0x3e3e3e);
    b.rect(SHIP_X + 10, decksBotY + expandRect.h, 28, 3, 0x4c4c4c);

    // Blueprint recess backing (`x=92..312` matching clickable `expandRect`)
    b.rect(expandRect.x, decksBotY, expandRect.w, expandRect.h + 6, 0x181818);

    const exEmis = isExpandHover ? 235 : (is1Bit ? 205 : (canAffordExpand ? 160 + Math.round(Math.sin(simTime * 4) * 35) : 95));
    const exCol = (isExpandHover || canAffordExpand || is1Bit) ? 0xf4f4f4 : 0x828282;
    b.style({ z: Z.PROP, occ: 0, emis: exEmis, shade: 'flat' });
    drawDashedRect(b, expandRect.x, expandRect.y, expandRect.w, expandRect.h, exCol, 6, 3);
  }

  // Bottom Thruster Skirt + Animated Twin Engine Plumes (dead-center under the two thruster bells!)
  if (thrusterBotY + 24 >= viewTop && thrusterTopY <= viewBot) {
    drawV2Sprite(b, 'ship_thrusters', SHIP_CX, thrusterBotY, { z: Z.SURFACE, occ: 255, shade: 'bevel' });
    const frenzyBoost = isGoldFrenzy ? 6 : 0;
    const thrustLen = 10 + (Math.floor(simTime * 16) % 2) * 3 + frenzyBoost;
    b.style({ z: Z.PROP, occ: 0, emis: 215, shade: 'flat' });
    for (const tx of [SHIP_X + 27, SHIP_RIGHT - 27]) {
      b.rect(tx - 10, thrusterBotY, 20, 4, 0xf4f4f4);
      b.rect(tx - 7, thrusterBotY + 4, 14, Math.max(4, thrustLen - 6), 0xd4d4d4);
      b.rect(tx - 3, thrusterBotY + Math.max(8, thrustLen - 2), 6, 4, 0x989898);
    }

    const tly = thrusterBotY + 12;
    if (tly >= camY - 40 && tly <= camY + H + 80) {
      const L_SCALE = is1Bit ? 0.54 : 0.62;
      lightCandidates.push({
        x: SHIP_CX,
        y: tly,
        intensity: (0.72 + (Math.floor(simTime * 14) % 2) * 0.12 + (frenzyBoost > 0 ? 0.35 : 0)) * L_SCALE,
        radius: 118,
        soft: true,
        name: 'thruster_bounce',
        prio: 40,
      });
    }
  }

  // =========================================================================
  // 4) MOVING GLASS ELEVATOR CARRIAGE + ELEVATOR LAMP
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
        intensity: is1Bit ? 0.56 : 0.66,
        radius: 68,
        important: true,
        name: 'elevator_lamp',
        prio: 85,
      });
    }
  }

  // =========================================================================
  // 5) PROCEDURAL 14x16 MICRO-CHIBI CATS (via cats.js drawCat)
  // =========================================================================
  const cats = state.cats || [];
  let evaCat = null;
  for (let i = 0; i < cats.length; i++) {
    const c = cats[i];
    if (c.isEva) evaCat = c;
    if (c.y < viewTop - 24 || c.y > viewBot + 24) continue;

    // Crisp swaying 1px EVA safety tether in fx (we pass drawTether: false to drawCat so it isn't doubled)
    if (c.isEva) {
      const anchorX = SHIP_RIGHT;
      const anchorY = DECK0_Y + 26;
      const mx = (anchorX + c.x) * 0.5 + Math.sin(simTime * 2.1) * 3;
      const my = (anchorY + c.y - 8) * 0.5 + Math.cos(simTime * 1.8) * 3;
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      fx.line(anchorX, anchorY, mx, my, 1, 0xf4f4f4, 0.9);
      fx.line(mx, my, c.x - 4, c.y - 7, 1, 0xf4f4f4, 0.9);
    }

    drawCat(b, c, camY, Z, { drawTether: false, z: (c.isSSR || c.isImpostor || c.isEva) ? Z.HERO : Z.ACTOR });
  }

  // EVA cat helmet headlamp (strictly outside right hull in open space!)
  if (evaCat && evaCat.y >= camY - 40 && evaCat.y <= camY + H + 40) {
    lightCandidates.push({
      x: Math.max(SHIP_RIGHT + 6, evaCat.x - 4),
      y: evaCat.y - 8,
      intensity: is1Bit ? 0.65 : 0.78,
      radius: 58,
      name: 'eva_headlamp',
      prio: 45,
    });
  }

  // =========================================================================
  // 6) FLOATING DEEP-SPACE SALVAGE, CRYO PODS, PIRATE RAIDER & GOLD WRECK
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
  // 7) ACTIVE GRAPPLE TETHERS, LASER BOLTS, SPARKS & SWIPE TRAIL FX
  // =========================================================================
  fx.style({ blend: 'alpha', lit: false, z: 0 });

  // Active grapple tethers (`state.tethers` from world.js — includes Gold Wreck rapid beams!)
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

  // Turret laser bolts (`state.lasers`)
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

  // Sparks (`state.sparks`)
  const sparks = state.sparks || [];
  for (let i = 0; i < sparks.length; i++) {
    const p = sparks[i];
    if (p.y < viewTop || p.y > viewBot) continue;
    fx.rect(Math.round(p.x), Math.round(p.y), 2, 2, 0xf4f4f4, clamp((p.life || 0.3) * 2.5, 0.25, 1));
  }

  // Player bright white pixel Swipe-to-Salvage trail!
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
  // 8) SUBMIT STRICTLY <= 12 VIEWPORT-CULLED POINT LIGHTS (0 DROPPED!)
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
