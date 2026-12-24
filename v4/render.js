// @ts-check
// Starship Cat City v4 — Bright Clean Monochrome Manga Renderer & Shared UI Hitbox Registry
// Renders Solution A central-spine diorama with NB3 transparent PNG cutouts (graceful vector
// manga fallbacks while loading), combinatorial 2-head-tall chibi cats, adjacency synergies
// (+ build-mode swap previews), per-room Rush pills, top Airlock EVA station, unique
// Electromagnetic Grapple Ad Slot, and isolated Wrench/Renovation Mode.

import {
  W, H, SPINE_X, SPINE_W, SPINE_CX, SPINE_RIGHT, TOP_CROWN_Y, DECK_H,
  AIRLOCK_ZONE, deckTopY, getRoomRect, getRoomById, getMaxCamY, getRoomRushRisk,
  previewSwapSynergies,
} from './sim.js';
import { assetsLoader as defaultAssetsLoader } from './assets_loader.js';

const INK = '#111114';
const WHITE = '#f6f6f4';
const WALL_LIGHT = '#ededeb';
const DARK_ROOM = '#1c1c21';

let halftoneLight = null;
let halftoneMid = null;
let halftoneDark = null;
let hazardStripe = null;

function makeHalftonePattern(ctx, bg, dot, step, r) {
  const c = document.createElement('canvas');
  c.width = step * 2;
  c.height = step * 2;
  const g = c.getContext('2d');
  if (!g) return bg;
  g.fillStyle = bg;
  g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = dot;
  g.fillRect(0, 0, r, r);
  g.fillRect(step, step, r, r);
  return ctx.createPattern(c, 'repeat') || bg;
}

function makeHazardPattern(ctx) {
  const c = document.createElement('canvas');
  c.width = 8;
  c.height = 8;
  const g = c.getContext('2d');
  if (!g) return INK;
  g.fillStyle = INK;
  g.fillRect(0, 0, 8, 8);
  g.strokeStyle = WHITE;
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(-2, 8); g.lineTo(8, -2);
  g.moveTo(2, 10); g.lineTo(10, 2);
  g.stroke();
  return ctx.createPattern(c, 'repeat') || INK;
}

function ensurePatterns(ctx) {
  if (halftoneLight) return;
  halftoneLight = makeHalftonePattern(ctx, WALL_LIGHT, '#c9c9c5', 4, 1);
  halftoneMid   = makeHalftonePattern(ctx, '#dcdcd8', '#989894', 4, 1.5);
  halftoneDark  = makeHalftonePattern(ctx, '#222228', '#141418', 4, 1.5);
  hazardStripe  = makeHazardPattern(ctx);
}

function drawLine(ctx, x1, y1, x2, y2, w = 1, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
  ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
  ctx.stroke();
}

function drawRoundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
  } else {
    ctx.rect(x, y, w, h);
  }
}

// ---- Pure-Monochrome Hand-Drawn Vector Glyphs (ZERO Colored System Emojis!) ----
function drawGlyphBolt(ctx, cx, cy, s = 1, color = INK) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(1.2, -5.2);
  ctx.lineTo(-3.2, 0.4);
  ctx.lineTo(0.2, 0.4);
  ctx.lineTo(-1.2, 5.2);
  ctx.lineTo(3.4, -0.5);
  ctx.lineTo(0.0, -0.5);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawGlyphGear(ctx, cx, cy, s = 1, color = WHITE) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * 2.8, Math.sin(a) * 2.8);
    ctx.lineTo(Math.cos(a) * 4.6, Math.sin(a) * 4.6);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGlyphWrench(ctx, cx, cy, s = 1, color = WHITE) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3.2, 3.2);
  ctx.lineTo(1.8, -1.8);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(2.4, -2.4, 2.1, 0.7, Math.PI * 1.9);
  ctx.stroke();
  ctx.restore();
}

function drawGlyphLock(ctx, cx, cy, s = 1, color = WHITE) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(s, s);
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.arc(0, -1.6, 2.2, Math.PI, 0);
  ctx.stroke();
  ctx.fillRect(-3.2, -1.2, 6.4, 4.8);
  ctx.restore();
}

function cleanMonochromeText(str) {
  if (!str) return '';
  return String(str)
    .replace(/🔧\s*/g, '')
    .replace(/🔒\s*/g, '')
    .replace(/⚡/g, '✦')
    .replace(/⚙/g, '零件');
}

// Auto-sized crisp rounded white manga celebration card with subtle radiating comic rays (ZERO text overflow!)
function drawComicCard(ctx, centerX, centerY, title, subtitle, time = 0, rayLen = 7) {
  ctx.save();
  ctx.font = 'bold 11px sans-serif';
  const tw1 = ctx.measureText(title).width;
  ctx.font = 'bold 9.5px sans-serif';
  const tw2 = subtitle ? ctx.measureText(subtitle).width : 0;
  const cardW = Math.min(W - 16, Math.max(92, Math.max(tw1, tw2) + 22));
  const cardH = subtitle ? 33 : 22;
  const clampedX = Math.max(8, Math.min(W - cardW - 8, centerX - cardW / 2));
  const clampedY = centerY - cardH / 2;
  const midX = clampedX + cardW / 2;
  const midY = clampedY + cardH / 2;

  // Subtle monochrome comic speed rays radiating behind card
  if (rayLen > 0) {
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + time * 0.4;
      const rx0 = Math.cos(a) * (cardW * 0.48);
      const ry0 = Math.sin(a) * (cardH * 0.54);
      const rx1 = Math.cos(a) * (cardW * 0.52 + rayLen);
      const ry1 = Math.sin(a) * (cardH * 0.58 + rayLen);
      ctx.beginPath();
      ctx.moveTo(midX + rx0, midY + ry0);
      ctx.lineTo(midX + rx1, midY + ry1);
      ctx.stroke();
    }
  }

  // Thick black drop shadow + crisp rounded white manga card
  ctx.fillStyle = INK;
  drawRoundRect(ctx, clampedX + 2.5, clampedY + 2.5, cardW, cardH, 6);
  ctx.fill();

  ctx.fillStyle = WHITE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  drawRoundRect(ctx, clampedX, clampedY, cardW, cardH, 6);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = INK;
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px sans-serif';
  if (subtitle) {
    ctx.fillText(title, midX, clampedY + 14.5);
    ctx.font = 'bold 9.5px sans-serif';
    ctx.fillText(subtitle, midX, clampedY + 27.5);
  } else {
    ctx.fillText(title, midX, clampedY + 14.5);
  }
  ctx.restore();
}

// ---- Shared Hit-Test Region Registry (100% identical between render.js & main.js) ----
export const AIRLOCK_BOX = { x: 106, y: 146, w: 48, h: 40 };
export const AIRLOCK_DROP_ZONE = {
  x: AIRLOCK_ZONE.x,
  y: AIRLOCK_ZONE.y,
  w: AIRLOCK_ZONE.w,
  h: AIRLOCK_ZONE.h,
};
export const BUILD_TOGGLE_BTN = { x: 280, y: 6, w: 72, h: 36 };

export function getAdBannerRects(state) {
  if (!state || !state.adOffer) return null;
  return {
    accept:  { x: 10, y: 48, w: 312, h: 28 },
    dismiss: { x: 322, y: 48, w: 28, h: 28 },
    full:    { x: 10, y: 48, w: 340, h: 28 },
  };
}

export function getEvaRelaunchRect(state) {
  if (!state || !state.eva || state.eva.phase !== 'ready_relaunch') return null;
  // Positioned cleanly above EVA cat (x~96, y~142) and below ad banner (y=48..76)
  return { x: 56, y: 84, w: 80, h: 26 };
}

export function getHeavyHaulDrawPos(state) {
  if (state && state.adOffer && (state.adOffer.kind === 'blindbox' || state.adOffer.kind === 'exotic_pod')) {
    return {
      kind: state.adOffer.kind,
      phase: 'drifting',
      x: state.adOffer.x,
      y: Math.max(108, state.adOffer.y),
      template: state.adOffer.template,
    };
  }
  if (state && state.adWatching && (state.adWatching.kind === 'blindbox' || state.adWatching.kind === 'exotic_pod')) {
    const aw = state.adWatching;
    const baseY = aw.phase === 'charging' ? Math.max(108, aw.y) : aw.y;
    return {
      kind: aw.kind,
      phase: aw.phase,
      x: aw.x,
      y: baseY,
      progress: aw.progress || 0,
      template: aw.offer ? aw.offer.template : null,
      pushCats: aw.pushCats || [],
      rewardSummary: aw.rewardSummary || '',
    };
  }
  return null;
}

export function getRoomRushButtonRect(deckIndex, side, room) {
  const rect = getRoomRect(deckIndex, side, room);
  const w = 62;
  const h = 16;
  // Top-outer corner of each lit room: completely clear of floor-walking cats AND vertical deck-seam synergy pills!
  const y = room.shell === 'sphere' ? (rect.y + 2) : (rect.y + 5);
  let x;
  if (room.shell === 'sphere') {
    x = Math.round(rect.cx - w / 2);
  } else if (side === 'left') {
    x = Math.round(rect.x + 5);
  } else {
    x = Math.round(rect.x + rect.w - w - 5);
  }
  return { x, y, w, h };
}

export function getUiHitRegions(state) {
  const adBanner = getAdBannerRects(state);
  const evaRelaunchBtn = getEvaRelaunchRect(state);
  const heavyHaul = getHeavyHaulDrawPos(state);
  const rushButtons = [];
  const rooms = [];

  if (state && Array.isArray(state.decks)) {
    for (const d of state.decks) {
      for (const side of ['left', 'right']) {
        const rm = d[side];
        if (!rm) continue;
        const rect = getRoomRect(d.index, side, rm);
        const isExotic = !!(rm.isExotic || rm.exotic);
        rooms.push({
          deck: d.index,
          side,
          roomId: rm.id,
          facility: rm.facility,
          isExotic,
          lit: !!rm.lit,
          x: rect.x,
          y: rect.y,
          w: rect.w,
          h: rect.h,
          cx: rect.cx,
          floorY: rect.floorY,
        });
        if (rm.lit && !state.buildMode) {
          const rb = getRoomRushButtonRect(d.index, side, rm);
          rushButtons.push({
            deck: d.index,
            side,
            roomId: rm.id,
            x: rb.x,
            y: rb.y,
            w: rb.w,
            h: rb.h,
            smoking: (rm.smokeTimer || 0) > 0,
          });
        }
      }
    }
  }

  return {
    buildToggleBtn: { ...BUILD_TOGGLE_BTN },
    adAcceptBtn: adBanner ? { ...adBanner.accept } : null,
    adDismissBtn: adBanner ? { ...adBanner.dismiss } : null,
    evaRelaunchBtn,
    airlockDropZone: { ...AIRLOCK_DROP_ZONE },
    heavyHaulEntity: heavyHaul && heavyHaul.phase === 'drifting'
      ? { x: heavyHaul.x - 28, y: heavyHaul.y - 28, w: 56, h: 56, cx: heavyHaul.x, cy: heavyHaul.y, kind: heavyHaul.kind }
      : null,
    rushButtons,
    rooms,
  };
}

// ---- Mini Monochrome Trait Icons ----
const TRAIT_LABELS = {
  wrench: '扳手 · 降风险-18%',
  fish:   '小鱼 · 产速+40%',
  muscle: '肌肉 · 2×搬运',
  helmet: '头盔 · 拾荒-25%',
};

function drawTraitBadge(ctx, trait, cx, cy, emphasized = false) {
  if (!trait) return;
  const r = emphasized ? 7.5 : 5.6;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = emphasized ? INK : WHITE;
  ctx.strokeStyle = emphasized ? WHITE : INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  const fg = emphasized ? WHITE : INK;
  ctx.strokeStyle = fg;
  ctx.fillStyle = fg;
  ctx.lineWidth = 1.25;
  ctx.lineCap = 'round';

  if (trait === 'wrench') {
    ctx.beginPath();
    ctx.moveTo(-2.5, 2.5);
    ctx.lineTo(1.5, -1.5);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(2.0, -2.0, 1.7, 0.7, Math.PI * 1.9);
    ctx.stroke();
  } else if (trait === 'fish') {
    ctx.beginPath();
    ctx.ellipse(-0.6, 0, 2.6, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(1.7, 0);
    ctx.lineTo(3.5, -1.7);
    ctx.lineTo(3.5, 1.7);
    ctx.closePath();
    ctx.fill();
  } else if (trait === 'muscle') {
    ctx.beginPath();
    ctx.moveTo(-2.6, 1.7);
    ctx.lineTo(-0.4, 1.7);
    ctx.lineTo(1.8, -0.8);
    ctx.lineTo(0.2, -2.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-0.4, 0.4, 1.3, 0, Math.PI * 2);
    ctx.fill();
  } else if (trait === 'helmet') {
    ctx.beginPath();
    ctx.arc(0, 0.5, 2.9, Math.PI, 0);
    ctx.lineTo(2.9, 2.1);
    ctx.lineTo(-2.9, 2.1);
    ctx.closePath();
    ctx.stroke();
    ctx.fillRect(-1.4, -0.5, 2.8, 1.2);
  }
  ctx.restore();
}

// ---- 1. Combinatorial 2-Head-Tall Chibi Cat (NB3 PNG Cutouts + Vector Manga Fallback) ----
function drawChibiCatVector(ctx, cat) {
  if (cat.mode === 'nap') {
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(0, -5, 8.5, 5.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-6, -9); ctx.lineTo(-4, -13); ctx.lineTo(-1, -10);
    ctx.moveTo(1, -10); ctx.lineTo(4, -13); ctx.lineTo(6, -9);
    ctx.fill();
    ctx.stroke();
    drawLine(ctx, -4, -6, -2, -6, 1.2);
    drawLine(ctx, 2, -6, 4, -6, 1.2);
    return;
  }

  // Tail
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, -5);
  ctx.quadraticCurveTo(-9.5, -8 + Math.sin(cat.anim * 5) * 2, -7.5, -12);
  ctx.stroke();

  const stride = cat.mode === 'walk' ? Math.sin(cat.anim * 12) * 2.2 : 0;
  const dangling = cat._isDragged ? Math.sin(cat.anim * 18) * 1.6 : 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  if (cat.isEva) {
    ctx.fillStyle = '#cfcfcb';
    ctx.fillRect(-8, -11, 5, 7);
    ctx.strokeRect(-8, -11, 5, 7);
  }
  ctx.fillStyle = cat.isEva ? WHITE : (cat.fur === 'cow' ? '#d4d4d0' : WHITE);
  drawRoundRect(ctx, -4.5, -9, 9, 6.5, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.fillRect(-4 + stride * 0.4, -3 + (cat._isDragged ? 1.5 + dangling : 0), 3, 3);
  ctx.strokeRect(-4 + stride * 0.4, -3 + (cat._isDragged ? 1.5 + dangling : 0), 3, 3);
  ctx.fillRect(1 - stride * 0.4, -3 + (cat._isDragged ? 1.5 - dangling : 0), 3, 3);
  ctx.strokeRect(1 - stride * 0.4, -3 + (cat._isDragged ? 1.5 - dangling : 0), 3, 3);

  const headY = -16;
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, headY, 8.0, 6.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = cat.fur === 'siamese' || cat.fur === 'cow' ? '#3a3a40' : WHITE;
  if (cat.ear === 'folded') {
    ctx.beginPath();
    ctx.ellipse(-5.8, headY - 5, 2.8, 1.9, -0.4, 0, Math.PI * 2);
    ctx.ellipse(5.8, headY - 5, 2.8, 1.9, 0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(-6.8, headY - 4); ctx.lineTo(-5.8, headY - 9.8); ctx.lineTo(-2, headY - 6.3);
    ctx.moveTo(2, headY - 6.3); ctx.lineTo(5.8, headY - 9.8); ctx.lineTo(6.8, headY - 4);
    ctx.fill();
    ctx.stroke();
  }

  if (cat.fur === 'tabby') {
    drawLine(ctx, -2, headY - 6, -2, headY - 3, 1.1);
    drawLine(ctx, 0, headY - 6.4, 0, headY - 3, 1.1);
    drawLine(ctx, 2, headY - 6, 2, headY - 3, 1.1);
  } else if (cat.fur === 'cow') {
    ctx.fillStyle = '#2d2d34';
    ctx.beginPath();
    ctx.arc(-4.8, headY - 3, 2.6, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = INK;
  if (cat.expr === 'happy') {
    drawLine(ctx, -3.5, headY, -1.5, headY - 1.5, 1.2);
    drawLine(ctx, -1.5, headY - 1.5, 0, headY, 1.2);
    drawLine(ctx, 2, headY, 4, headY - 1.5, 1.2);
    drawLine(ctx, 4, headY - 1.5, 5.5, headY, 1.2);
  } else if (cat.expr === 'shock' || cat._isDragged) {
    ctx.beginPath();
    ctx.arc(-2, headY - 0.5, 1.5, 0, Math.PI * 2);
    ctx.arc(3.8, headY - 0.5, 1.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(1, headY + 2.4, 1.2, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    ctx.fillRect(-3, headY - 1.5, 1.8, 2.2);
    ctx.fillRect(3.0, headY - 1.5, 1.8, 2.2);
    ctx.fillRect(0.2, headY + 0.5, 1.4, 1.2);
  }

  if (cat.isEva || cat.hat === 'helmet') {
    ctx.strokeStyle = INK;
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(0, headY - 1, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, headY - 1, 8.0, -2.5, -1.7);
    ctx.stroke();
  } else if (cat.hat === 'beanie') {
    ctx.fillStyle = '#4c4c54';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, headY - 5, 7.4, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(0, headY - 12.2, 1.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (cat.hat === 'chef') {
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(-3, headY - 9, 3.0, 0, Math.PI * 2);
    ctx.arc(0, headY - 10.4, 3.4, 0, Math.PI * 2);
    ctx.arc(3, headY - 9, 3.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (cat.hat === 'hardhat') {
    ctx.fillStyle = '#d8d8d4';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, headY - 5, 7.3, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-8.2, headY - 6, 16.4, 2);
    ctx.strokeRect(-8.2, headY - 6, 16.4, 2);
  } else if (cat.hat === 'goggles') {
    ctx.fillStyle = '#33333a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.fillRect(-6.8, headY - 7, 13.6, 3);
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(-2.5, headY - 5.5, 2.1, 0, Math.PI * 2);
    ctx.arc(3.4, headY - 5.5, 2.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (cat.hat === 'captain') {
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.fillRect(-6.8, headY - 10, 13.6, 4.4);
    ctx.strokeRect(-6.8, headY - 10, 13.6, 4.4);
    ctx.fillStyle = INK;
    ctx.fillRect(-5.8, headY - 6, 13.6, 2);
  }
}

export function drawChibiCat(ctx, cat, opts = {}) {
  const scale = opts.scale ?? 1;
  const loader = opts.assetsLoader || defaultAssetsLoader;
  const isDragged = !!opts.isDragged;
  const showTrait = opts.showTrait !== false;

  ctx.save();
  const x = Math.round(cat.x);
  const y = Math.round(cat.y);
  const bob = (!isDragged && cat.mode === 'walk') ? Math.abs(Math.sin((cat.anim || 0) * 11)) * -2 : 0;

  let rot = 0;
  if (isDragged) {
    rot = (cat.dragSway || 0) + Math.sin((cat.anim || 0) * 14) * 0.1;
  } else if (cat.mode === 'float_sphere') {
    rot = Math.sin((cat.anim || 0) * 2.4) * 0.42;
  } else if (cat.isEva) {
    rot = Math.sin((cat.anim || 0) * 1.4) * 0.12;
  }

  if (isDragged) {
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.beginPath();
    ctx.ellipse(x, y + 6, 10, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(x, y + bob);
  const finalScale = isDragged ? scale * 1.16 : scale;
  if (finalScale !== 1) ctx.scale(finalScale, finalScale);
  if (rot) ctx.rotate(rot);

  const bodyKey = cat.isEva ? 'eva' : (cat.fur || 'white');
  const hatKey = cat.isEva ? 'helmet' : (cat.hat && cat.hat !== 'none' ? cat.hat : null);
  const bodyImg = loader ? loader.getAsset('cats.bodies', bodyKey) : null;
  const hatImg = (loader && hatKey) ? loader.getAsset('cats.hats', hatKey) : null;

  const flip = (cat.dir || 1) < 0 ? -1 : 1;

  if (bodyImg) {
    ctx.save();
    ctx.scale(flip, 1);
    const drawSize = cat.isEva ? 38 : 36;
    const [ax, ay] = loader.getCatFootAnchor ? loader.getCatFootAnchor() : [0.5, 0.953125];
    const baseX = -drawSize * ax;
    const baseY = -drawSize * ay;

    if (cat.mode === 'nap' && !isDragged) {
      ctx.scale(1.06, 0.78);
    } else if (isDragged) {
      ctx.scale(0.95, 1.07);
    }
    ctx.drawImage(bodyImg, baseX, baseY, drawSize, drawSize);

    if (isDragged) {
      const kick = Math.sin((cat.anim || 0) * 18) * 1.4;
      ctx.fillStyle = WHITE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.fillRect(-4.5, -1 + kick, 3, 3.2);
      ctx.strokeRect(-4.5, -1 + kick, 3, 3.2);
      ctx.fillRect(1.5, -1 - kick, 3, 3.2);
      ctx.strokeRect(1.5, -1 - kick, 3, 3.2);
    }

    if (hatImg) {
      const anchor = loader.getHatAnchor(hatKey);
      const hw = drawSize * anchor.scale;
      const hh = drawSize * anchor.scale;
      const hx = baseX + (drawSize - hw) * 0.5 + anchor.dx;
      const hy = baseY + (drawSize - hh) * 0.5 + anchor.dy;
      ctx.drawImage(hatImg, hx, hy, hw, hh);
    }
    ctx.restore();
  } else {
    ctx.save();
    if (cat.mode !== 'nap') ctx.scale(flip, 1);
    cat._isDragged = isDragged;
    drawChibiCatVector(ctx, cat);
    cat._isDragged = false;
    ctx.restore();
  }

  // Carried tangible cargo block (with x2 stack accent for muscle haulers!)
  if (cat.carry && !isDragged) {
    ctx.save();
    ctx.scale(flip, 1);
    const count = (cat.carryAmount || 1) > 1 ? 2 : 1;
    for (let i = 0; i < count; i++) {
      const cx = 8;
      const cy = -11 - i * 8;
      const isEnergy = cat.carry === 'energy';
      const isParts = cat.carry === 'parts';
      ctx.fillStyle = isEnergy ? WHITE : (isParts ? '#e8e8e3' : '#c6c6c2');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.fillRect(cx - 4.5, cy - 4.5, 9, 9);
      ctx.strokeRect(cx - 4.5, cy - 4.5, 9, 9);
      if (isEnergy) {
        ctx.fillStyle = INK;
        ctx.fillRect(cx - 1, cy - 2.5, 2, 5);
        ctx.fillRect(cx - 2.5, cy - 1, 5, 2);
      } else if (isParts) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(cx, cy, 2.3, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        drawLine(ctx, cx - 3, cy - 3, cx + 3, cy + 3, 1);
      }
    }
    ctx.restore();
  }

  // Expression FX (hearts on cheer, ! on panic, zZ on nap — cleanly above tall hats!)
  if (cat.expr === 'happy' && !isDragged) {
    const hy = -37 - Math.abs(Math.sin((cat.anim || 0) * 6)) * 3;
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(0, hy + 3);
    ctx.bezierCurveTo(-4, hy, -4, hy - 3, -1.5, hy - 3);
    ctx.bezierCurveTo(-0.4, hy - 3, 0, hy - 1.6, 0, hy - 1.6);
    ctx.bezierCurveTo(0, hy - 1.6, 0.4, hy - 3, 1.5, hy - 3);
    ctx.bezierCurveTo(4, hy - 3, 4, hy, 0, hy + 3);
    ctx.fill();
    ctx.stroke();
  } else if (cat.expr === 'shock' && !isDragged) {
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeText('!', 10, -33);
    ctx.fillText('!', 10, -33);
  } else if (cat.mode === 'nap' && !isDragged) {
    ctx.fillStyle = INK;
    ctx.font = 'bold 8px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('zZ', 10, -18 - Math.sin((cat.anim || 0) * 2) * 2);
  }

  if (showTrait && cat.trait) {
    drawTraitBadge(ctx, cat.trait, 13, -24, isDragged);
  }

  if (isDragged) {
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.4;
    ctx.setLineDash([2, 2]);
    ctx.beginPath();
    ctx.arc(0, -18, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.restore();

  // Draw scruff-dragged cat's trait tooltip UNROTATED (0°) cleanly below the dangling paws (never overlaps airlock label!)
  if (isDragged) {
    ctx.save();
    const label = TRAIT_LABELS[cat.trait] || '拖进舱室或气闸';
    ctx.font = 'bold 9.5px sans-serif';
    const tw = ctx.measureText(label).width + 12;
    const tx = Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, x));
    const ty = y + 16;
    ctx.fillStyle = 'rgba(11, 11, 14, 0.96)';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.2;
    drawRoundRect(ctx, tx - tw / 2, ty - 7, tw, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.textAlign = 'center';
    ctx.fillText(label, tx, ty + 3.5);
    ctx.restore();
  }
}

// ---- 2. Cantilever Steel Truss Brackets ----
function drawTruss(ctx, x, y, w, side, isSphere = false) {
  const th = 14;
  ctx.save();
  ctx.strokeStyle = '#9a9aa2';
  ctx.lineWidth = 1.3;

  if (isSphere) {
    const sx = side === 'left' ? x + w : x;
    const tx = side === 'left' ? x + w * 0.56 : x + w * 0.44;
    drawLine(ctx, sx, y + 6, tx, y - 4, 3, INK);
    drawLine(ctx, sx, y + 6, tx, y - 4, 1.5, '#b8b8b4');
    ctx.restore();
    return;
  }

  ctx.beginPath();
  if (side === 'left') {
    ctx.moveTo(x + 8, y);
    ctx.lineTo(x + w, y + th);
    ctx.lineTo(x + w, y);
  } else {
    ctx.moveTo(x, y);
    ctx.lineTo(x, y + th);
    ctx.lineTo(x + w - 8, y);
  }
  ctx.closePath();
  ctx.stroke();

  const steps = Math.max(2, Math.floor((w - 16) / 18));
  for (let i = 0; i < steps; i++) {
    const t0 = i / steps;
    const t1 = (i + 1) / steps;
    const x0 = side === 'left' ? x + 10 + t0 * (w - 12) : x + t0 * (w - 12);
    const x1 = side === 'left' ? x + 10 + t1 * (w - 12) : x + t1 * (w - 12);
    const yBot0 = side === 'left' ? y + t0 * th : y + (1 - t0) * th;
    const yBot1 = side === 'left' ? y + t1 * th : y + (1 - t1) * th;
    drawLine(ctx, x0, y, x1, yBot1, 1.0, '#9c9ca4');
    drawLine(ctx, x1, y, x0, yBot0, 1.0, '#9c9ca4');
  }
  ctx.restore();
}

// ---- 3. Unified Shell Geometry Path ----
function traceShellPath(ctx, room, rect, side, inset = 0) {
  const x = rect.x + inset;
  const y = rect.y + inset;
  const w = rect.w - inset * 2;
  const h = rect.h - inset * 2;
  const cx = rect.cx;
  const cy = rect.y + rect.h / 2;

  ctx.beginPath();
  if (room.shell === 'greenhouse') {
    const rad = Math.max(12, 26 - inset);
    if (side === 'left') {
      ctx.moveTo(x + w, y);
      ctx.lineTo(x + rad, y);
      ctx.quadraticCurveTo(x, y, x, y + rad);
      ctx.lineTo(x, y + h);
      ctx.lineTo(x + w, y + h);
    } else {
      ctx.moveTo(x, y);
      ctx.lineTo(x + w - rad, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
      ctx.lineTo(x + w, y + h);
      ctx.lineTo(x, y + h);
    }
    ctx.closePath();
  } else if (room.shell === 'sphere') {
    const r = Math.max(20, 33 - inset);
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
  } else if (room.shell === 'dome') {
    const eave = y + Math.max(14, 24 - inset * 0.4);
    ctx.moveTo(x, y + h);
    ctx.lineTo(x, eave);
    ctx.quadraticCurveTo(cx, y - 4 + inset, x + w, eave);
    ctx.lineTo(x + w, y + h);
    ctx.closePath();
  } else {
    const ch = Math.max(4, 10 - inset * 0.6);
    ctx.moveTo(x + ch, y);
    ctx.lineTo(x + w - ch, y);
    ctx.lineTo(x + w, y + ch);
    ctx.lineTo(x + w, y + h - ch);
    ctx.lineTo(x + w - ch, y + h);
    ctx.lineTo(x + ch, y + h);
    ctx.lineTo(x, y + h - ch);
    ctx.lineTo(x, y + ch);
    ctx.closePath();
  }
}

// ---- 4. Vector Fallback Interior Facilities (ONLY before NB3 PNG finishes loading) ----
function drawFacilityInteriorFallback(ctx, room, rect, side, time) {
  const { x, y, w, h, floorY, cx } = rect;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;

  if (room.facility === 'greenhouse') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 22, y + 11, 44, 4);
    ctx.strokeRect(cx - 22, y + 11, 44, 4);
    for (let i = 0; i < 3; i++) {
      const px = x + 22 + i * ((w - 44) / 2);
      ctx.fillStyle = '#c8c8c3';
      ctx.fillRect(px - 7, floorY - 9, 14, 9);
      ctx.strokeRect(px - 7, floorY - 9, 14, 9);
      const sway = Math.sin(time * 2 + i) * 1.4;
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.ellipse(px - 3 + sway, floorY - 16, 3.3, 5.8, -0.3, 0, Math.PI * 2);
      ctx.ellipse(px + 3 + sway, floorY - 17, 3.3, 6.2, 0.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  } else if (room.facility === 'ramen') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 20, y + 12, 40, 14);
    ctx.strokeRect(cx - 20, y + 12, 40, 14);
    ctx.beginPath();
    ctx.ellipse(cx - 2, y + 19, 10, 4.2, 0, 0, Math.PI * 2);
    ctx.moveTo(cx + 8, y + 19); ctx.lineTo(cx + 14, y + 15.5); ctx.lineTo(cx + 14, y + 22.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    const bx = x + 16;
    const bw = w - 32;
    ctx.fillStyle = WHITE;
    ctx.fillRect(bx, floorY - 17, bw, 17);
    ctx.strokeRect(bx, floorY - 17, bw, 17);
  } else if (room.facility === 'reactor') {
    const rx = cx;
    ctx.fillStyle = '#d6d6d2';
    ctx.fillRect(rx - 14, y + 14, 28, floorY - y - 14);
    ctx.strokeRect(rx - 14, y + 14, 28, floorY - y - 14);
    ctx.fillStyle = WHITE;
    ctx.fillRect(rx - 9, y + 20, 18, floorY - y - 26);
    ctx.strokeRect(rx - 9, y + 20, 18, floorY - y - 26);
  } else if (room.facility === 'washer') {
    const r = 22;
    const cy = y + h / 2;
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (room.facility === 'bunk') {
    ctx.fillStyle = '#e4e4df';
    ctx.fillRect(cx - 32, floorY - 16, 22, 16);
    ctx.strokeRect(cx - 32, floorY - 16, 22, 16);
    ctx.fillRect(cx - 6, floorY - 14, 20, 14);
    ctx.strokeRect(cx - 6, floorY - 14, 20, 14);
    ctx.fillRect(cx - 24, floorY - 30, 18, 14);
    ctx.strokeRect(cx - 24, floorY - 30, 18, 14);
  } else if (room.facility === 'workshop') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 22, y + 14, 44, 15);
    ctx.strokeRect(cx - 22, y + 14, 44, 15);
    ctx.fillStyle = '#d4d4cf';
    ctx.fillRect(cx - 26, floorY - 16, 32, 16);
    ctx.strokeRect(cx - 26, floorY - 16, 32, 16);
  } else if (room.facility === 'radar') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 22, floorY - 22, 20, 16);
    ctx.strokeRect(cx - 22, floorY - 22, 20, 16);
    drawLine(ctx, cx + 8, floorY, cx + 14, floorY - 15, 1.6);
    drawLine(ctx, cx + 4, floorY - 11, cx + 22, floorY - 22, 3.0);
  } else if (room.facility === 'tube_lab') {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(cx, y + 40, 18, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(cx, y + 40, 18, Math.PI, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawFittedImage(ctx, img, x, y, w, h, alignBottom = true) {
  const iw = img.naturalWidth || 1;
  const ih = img.naturalHeight || 1;
  const scale = Math.min(w / iw, h / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  const dx = x + (w - dw) / 2;
  const dy = alignBottom ? (y + h - dh) : (y + (h - dh) / 2);
  ctx.drawImage(img, dx, dy, dw, dh);
}

// Tight silhouette clip path for NB3 exotic pods (eliminates any rectangular powerPulse halo around dome/sphere!)
function traceTightPodClip(ctx, room, drawX, y, drawW, h) {
  const cx = drawX + drawW / 2;
  const cy = y + h / 2;
  ctx.beginPath();
  if (room.shell === 'sphere') {
    ctx.arc(cx, cy, Math.min(drawW, h) * 0.43, 0, Math.PI * 2);
  } else if (room.shell === 'dome') {
    const r = 32;
    const baseY = y + h - 5;
    const domeCy = y + h - 22;
    ctx.moveTo(cx - r, baseY);
    ctx.lineTo(cx - r, domeCy);
    ctx.arc(cx, domeCy, r, Math.PI, 0, false);
    ctx.lineTo(cx + r, baseY);
    ctx.closePath();
  } else {
    const ix = drawX + 10;
    const iy = y + 10;
    const iw = drawW - 20;
    const ih = h - 14;
    const ch = 7;
    ctx.moveTo(ix + ch, iy);
    ctx.lineTo(ix + iw - ch, iy);
    ctx.lineTo(ix + iw, iy + ch);
    ctx.lineTo(ix + iw, iy + ih - ch);
    ctx.lineTo(ix + iw - ch, iy + ih);
    ctx.lineTo(ix + ch, iy + ih);
    ctx.lineTo(ix, iy + ih - ch);
    ctx.lineTo(ix, iy + ch);
    ctx.closePath();
  }
}

// ---- 5. Draw One Cantilevered Room Module (Standard Base Room OR Exotic Wonder Pod) ----
function drawRoom(ctx, state, deckIndex, side, room, loader, swapPreviewMap) {
  const rect = getRoomRect(deckIndex, side, room);
  const { x, y, w, h, floorY, cx } = rect;
  const isLit = !!room.lit;
  const isExotic = !!(room.isExotic || room.exotic);
  const smoking = (room.smokeTimer || 0) > 0;
  const flicker = smoking && Math.sin(state.time * 22 + deckIndex) > 0.1;

  const below = state.decks[deckIndex + 1];
  const belowRoom = below && below[side];
  if (!belowRoom || belowRoom.span < room.span - 12 || room.shell === 'sphere') {
    drawTruss(ctx, x, y + h, w, side, room.shell === 'sphere');
  }

  ctx.save();

  const podImg = (isExotic && isLit && loader) ? loader.getAsset('pods', room.shell) : null;
  const roomImg = (!isExotic && isLit && loader) ? loader.getAsset('rooms', room.facility) : null;
  const hasNb3Art = !!(podImg || roomImg);

  // ALWAYS draw a riveted metallic spine docking collar bridging SPINE_X/SPINE_RIGHT flush into EVERY exotic pod (ZERO gap!)
  if (isExotic) {
    const collarW = 28;
    const collarX = side === 'left' ? (SPINE_X - collarW + 2) : (SPINE_RIGHT - 2);
    const collarY = y + 22;
    const collarH = floorY - collarY + 5;
    ctx.fillStyle = isLit ? '#c8c8c3' : '#2f2f37';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(collarX, collarY, collarW, collarH);
    ctx.strokeRect(collarX, collarY, collarW, collarH);
    // Interior corridor deck slab + structural rivets
    ctx.fillStyle = isLit ? WHITE : '#26262e';
    ctx.fillRect(collarX + 2, collarY + 5, collarW - 4, collarH - 9);
    drawLine(ctx, collarX + 2, floorY, collarX + collarW - 2, floorY, 1.3, INK);
    ctx.fillStyle = INK;
    const boltX = side === 'left' ? (SPINE_X - 4) : (SPINE_RIGHT + 2);
    ctx.fillRect(boltX, collarY + 2, 2, 2);
    ctx.fillRect(boltX, collarY + collarH - 4, 2, 2);
  }

  if (hasNb3Art) {
    // Draw crisp NB3 monochrome manga cutout at native 324:222 aspect, nudged flush against central spine!
    const img = podImg || roomImg;
    const aspect = (img.naturalWidth || 324) / (img.naturalHeight || 222);
    const podScale = isExotic ? 1.06 : 1;
    const drawH = Math.round(h * podScale);
    const drawW = isExotic ? Math.round(drawH * aspect) : w;
    const drawY = y + Math.round((h - drawH) * 0.5);
    const spineNudge = isExotic ? 7 : 0;
    const drawX = side === 'left'
      ? (x + w - drawW + spineNudge)
      : (x - spineNudge);
    const flipH =
      (room.facility === 'greenhouse' && side === 'right') ||
      (isExotic && (room.shell === 'sphere' || room.shell === 'tube_pod') && side === 'left');

    ctx.save();
    if (flipH) {
      ctx.translate(drawX + drawW, drawY);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, drawW, drawH);
    } else {
      ctx.drawImage(img, drawX, drawY, drawW, drawH);
    }
    ctx.restore();

    // Tightly clipped live overlays (zero gray box halo outside dome/sphere PNG silhouette!)
    ctx.save();
    if (isExotic) {
      traceTightPodClip(ctx, room, drawX, drawY, drawW, drawH);
    } else {
      traceShellPath(ctx, room, rect, side, 2);
    }
    ctx.clip();

    const lightAnim = room.lightAnim ?? 1;
    if (lightAnim < 1) {
      const steps = 3;
      const litSteps = Math.floor(lightAnim * (steps + 0.99));
      const segW = w / steps;
      ctx.fillStyle = 'rgba(18, 18, 22, 0.88)';
      for (let s = litSteps; s < steps; s++) {
        const sx = side === 'right' ? x + s * segW : x + (steps - 1 - s) * segW;
        ctx.fillRect(sx, y, segW + 1, h);
      }
    }

    if (smoking) {
      ctx.fillStyle = flicker ? 'rgba(14, 14, 18, 0.66)' : 'rgba(20, 20, 26, 0.4)';
      ctx.fillRect(x, y, w, h);

      for (let i = 0; i < 4; i++) {
        const phase = (state.time * 0.9 + i * 0.27) % 1;
        const sx = cx + Math.sin(state.time * 3 + i * 2.1) * 18;
        const sy = floorY - 10 - phase * 42;
        const sr = 6 + phase * 8;
        ctx.fillStyle = `rgba(28, 28, 34, ${(1 - phase) * 0.82})`;
        ctx.strokeStyle = `rgba(246, 246, 244, ${(1 - phase) * 0.55})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(sx, sy, sr, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (Math.sin(state.time * 28 + deckIndex * 3) > -0.1) {
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        const zx = cx - 12 + Math.sin(state.time * 19) * 10;
        const zy = y + 18;
        ctx.moveTo(zx, zy);
        ctx.lineTo(zx + 7, zy + 8);
        ctx.lineTo(zx + 2, zy + 12);
        ctx.lineTo(zx + 11, zy + 22);
        ctx.stroke();
      }
    }

    const flash = Math.max(room.powerPulse || 0, room.rushSuccessFlash || 0);
    if (flash > 0.01) {
      ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, flash * 0.55)})`;
      ctx.fillRect(x, y, w, h);
    }

    if (state.draggedCatId) {
      const hovered = state.dragHoverTarget && state.dragHoverTarget.kind === 'room' && state.dragHoverTarget.roomId === room.id;
      ctx.strokeStyle = hovered ? INK : 'rgba(17, 17, 20, 0.45)';
      ctx.lineWidth = hovered ? 3 : 1.6;
      ctx.setLineDash(hovered ? [] : [4, 3]);
      ctx.strokeRect(x + 5, y + 5, w - 10, h - 10);
      ctx.setLineDash([]);
      if (hovered) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.22)';
        ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
      }
    }

    ctx.restore();
  } else {
    // Dark chamber OR graceful vector fallback while PNGs finish loading
    traceShellPath(ctx, room, rect, side, 0);
    ctx.fillStyle = isLit ? '#cfcfca' : '#2f2f37';
    ctx.fill();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.stroke();

    ctx.save();
    traceShellPath(ctx, room, rect, side, 5);
    ctx.clip();

    ctx.fillStyle = isLit ? WALL_LIGHT : DARK_ROOM;
    ctx.fillRect(x, y, w, h);

    if (isLit) {
      ctx.fillStyle = halftoneLight;
      ctx.fillRect(x + 11, y + 10, w - 22, floorY - y - 10);
      ctx.fillStyle = halftoneMid;
      ctx.beginPath();
      ctx.moveTo(x + 5, y + 5); ctx.lineTo(x + 12, y + 11); ctx.lineTo(x + 12, floorY); ctx.lineTo(x + 5, y + h - 5);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x + w - 5, y + 5); ctx.lineTo(x + w - 12, y + 11); ctx.lineTo(x + w - 12, floorY); ctx.lineTo(x + w - 5, y + h - 5);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = WHITE;
      ctx.fillRect(x + 5, floorY, w - 10, y + h - floorY - 5);
      drawLine(ctx, x + 5, floorY, x + w - 5, floorY, 1.3, INK);
      drawFacilityInteriorFallback(ctx, room, rect, side, state.time);

      const lightAnim = room.lightAnim ?? 1;
      if (lightAnim < 1) {
        const steps = 3;
        const litSteps = Math.floor(lightAnim * (steps + 0.99));
        const segW = w / steps;
        ctx.fillStyle = 'rgba(18, 18, 22, 0.88)';
        for (let s = litSteps; s < steps; s++) {
          const sx = side === 'right' ? x + s * segW : x + (steps - 1 - s) * segW;
          ctx.fillRect(sx, y, segW + 1, h);
        }
      }
      if (smoking) {
        ctx.fillStyle = flicker ? 'rgba(14, 14, 18, 0.68)' : 'rgba(20, 20, 26, 0.42)';
        ctx.fillRect(x, y, w, h);
      }
      const flash = Math.max(room.powerPulse || 0, room.rushSuccessFlash || 0);
      if (flash > 0.01) {
        ctx.fillStyle = `rgba(255, 255, 255, ${Math.min(0.65, flash * 0.55)})`;
        ctx.fillRect(x, y, w, h);
      }
    } else {
      ctx.fillStyle = halftoneDark;
      ctx.fillRect(x + 12, y + 12, w - 24, floorY - y - 12);
      drawLine(ctx, x + 5, floorY, x + w - 5, floorY, 1.2, '#3d3d46');
      ctx.strokeStyle = '#3a3a44';
      ctx.lineWidth = 1;
      ctx.strokeRect(cx - 22, floorY - 20, 44, 20);
      const blink = Math.sin(state.time * 3 + deckIndex) > 0;
      ctx.fillStyle = blink ? '#f4f4f4' : '#55555e';
      ctx.fillRect(side === 'left' ? x + w - 14 : x + 10, y + 16, 3, 3);

      const cost = room.costEnergy ?? 2;
      const canAfford = (state.energy ?? 0) >= cost;
      const col = canAfford ? 'rgba(246,246,244,0.95)' : 'rgba(155,155,165,0.65)';
      const lx = cx - 32;
      const ly = y + h / 2;
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(lx + 3, ly - 6);
      ctx.lineTo(lx - 2, ly + 1);
      ctx.lineTo(lx + 1, ly + 1);
      ctx.lineTo(lx - 1, ly + 7);
      ctx.lineTo(lx + 5, ly - 1);
      ctx.lineTo(lx + 2, ly - 1);
      ctx.closePath();
      ctx.fill();
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`通电 (${cost}核)`, cx + 6, ly + 4);
    }

    ctx.restore();

    traceShellPath(ctx, room, rect, side, 5);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
  }

  // Rush-reversal lock-on reticle if active adOffer targets this smoking room
  if (state.adOffer && state.adOffer.kind === 'rush_reversal' &&
      state.adOffer.deck === deckIndex && state.adOffer.side === side) {
    ctx.save();
    const r = 15 + Math.sin(state.time * 10) * 2.5;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.8;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(cx, y + h / 2, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  ctx.restore();
}

// ---- 5b. Post-Cat Room UI Overlays (Rush Pills & Build-Mode Badges — ALWAYS on top of cats & trait badges!) ----
function drawRoomUiOverlays(ctx, state, swapPreviewMap) {
  for (const d of state.decks) {
    for (const side of ['left', 'right']) {
      const room = d[side];
      if (!room || !room.lit) continue;
      const deckIndex = d.index;
      const rect = getRoomRect(deckIndex, side, room);
      const { x, y, w, h, cx } = rect;
      const isExotic = !!(room.isExotic || room.exotic);
      const smoking = (room.smokeTimer || 0) > 0;

      // Isolated Wrench / Renovation Mode Overlays
      if (state.buildMode) {
        const sel = state.selectedSwapSlot;
        const isSelected = sel && sel.deck === deckIndex && sel.side === side;
        const slotKey = `${deckIndex}:${side}`;
        const previewInfo = swapPreviewMap ? swapPreviewMap.get(slotKey) : null;

        if (isExotic) {
          ctx.save();
          ctx.fillStyle = 'rgba(14, 14, 18, 0.94)';
          ctx.strokeStyle = WHITE;
          ctx.lineWidth = 1.2;
          drawRoundRect(ctx, cx - 33, y + 4, 66, 17, 3);
          ctx.fill();
          ctx.stroke();
          drawGlyphLock(ctx, cx - 22, y + 12.5, 0.95, WHITE);
          ctx.fillStyle = WHITE;
          ctx.font = 'bold 9.5px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('外挂固定', cx + 5, y + 16);
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = isSelected ? WHITE : (previewInfo && previewInfo.newCount > 0 ? WHITE : 'rgba(17, 17, 20, 0.5)');
          ctx.lineWidth = isSelected ? 2.4 : (previewInfo && previewInfo.newCount > 0 ? 2.0 : 1.3);
          ctx.setLineDash([5, 3]);
          ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
          ctx.setLineDash([]);

          if (isSelected) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
            ctx.fillRect(x + 5, y + 5, w - 10, h - 10);
            ctx.strokeStyle = INK;
            ctx.lineWidth = 2.6;
            ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
            ctx.strokeStyle = WHITE;
            ctx.lineWidth = 1.6;
            ctx.setLineDash([4, 3]);
            ctx.lineDashOffset = -state.time * 18;
            ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
            ctx.setLineDash([]);
          }

          let tagText = '可换位';
          let showWrenchGlyph = true;
          let invert = false;
          if (isSelected) {
            tagText = '已选中 · 点目标互换';
            showWrenchGlyph = false;
            invert = true;
          } else if (sel) {
            showWrenchGlyph = false;
            if (previewInfo && previewInfo.newCount > 0) {
              tagText = `★ 凑出${previewInfo.firstName}!`;
              invert = true;
            } else {
              tagText = '⇄ 点此互换';
            }
          }
          ctx.font = 'bold 9px sans-serif';
          const tw = Math.min(w - 6, ctx.measureText(tagText).width + (showWrenchGlyph ? 22 : 10));
          ctx.fillStyle = invert ? WHITE : 'rgba(14, 14, 18, 0.92)';
          ctx.strokeStyle = invert ? INK : WHITE;
          ctx.lineWidth = 1.1;
          drawRoundRect(ctx, cx - tw / 2, y + 4, tw, 15, 3);
          ctx.fill();
          ctx.stroke();
          if (showWrenchGlyph) {
            drawGlyphWrench(ctx, cx - tw / 2 + 8, y + 11.5, 0.88, invert ? INK : WHITE);
          }
          ctx.fillStyle = invert ? INK : WHITE;
          ctx.textAlign = 'center';
          ctx.fillText(tagText, showWrenchGlyph ? (cx + 5) : cx, y + 14.5);
          ctx.restore();
        }
        continue;
      }

      // Per-Lit-Room Rush Pill (Top-Outer Corner, pure-monochrome vector bolt, drawn AFTER cats!)
      const rb = getRoomRushButtonRect(deckIndex, side, room);
      const risk = typeof getRoomRushRisk === 'function'
        ? getRoomRushRisk(state, deckIndex, side)
        : (room.rushRisk ?? 0.18);
      const pct = Math.round(risk * 100);
      const highRisk = !smoking && risk > 0.45;

      ctx.save();
      if (smoking) {
        ctx.fillStyle = 'rgba(16, 16, 20, 0.96)';
        ctx.strokeStyle = '#d8d8d4';
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, rb.x, rb.y, rb.w, rb.h, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = WHITE;
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`抢修 ${Math.max(1, Math.ceil(room.smokeTimer))}s`, rb.x + rb.w / 2, rb.y + 11.5);
      } else if (highRisk) {
        ctx.fillStyle = hazardStripe || INK;
        drawRoundRect(ctx, rb.x - 1.5, rb.y - 1.5, rb.w + 3, rb.h + 3, 5);
        ctx.fill();
        ctx.fillStyle = INK;
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 1.2;
        drawRoundRect(ctx, rb.x + 1, rb.y + 1, rb.w - 2, rb.h - 2, 3);
        ctx.fill();
        ctx.stroke();
        drawGlyphBolt(ctx, rb.x + 9, rb.y + 8, 0.88, WHITE);
        ctx.fillStyle = WHITE;
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`过载 ${pct}%!`, rb.x + rb.w / 2 + 4, rb.y + 11.5);
      } else {
        ctx.fillStyle = WHITE;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.3;
        drawRoundRect(ctx, rb.x, rb.y, rb.w, rb.h, 4);
        ctx.fill();
        ctx.stroke();
        drawGlyphBolt(ctx, rb.x + 9, rb.y + 8, 0.88, INK);
        ctx.fillStyle = INK;
        ctx.font = 'bold 9.5px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`过载 ${pct}%`, rb.x + rb.w / 2 + 4, rb.y + 11.5);
      }
      ctx.restore();
    }
  }
}

// ---- 6. Active Adjacency Synergy Visual Linkages + Build-Mode Swap Preview Lines ----
function getSynergyAnchor(state, slot) {
  if (!slot || !state.decks[slot.deck]) return null;
  const rm = state.decks[slot.deck][slot.side];
  if (!rm) return null;
  return getRoomRect(slot.deck, slot.side, rm);
}

function drawSynergyLinkages(ctx, state, swapPreviewMap) {
  const list = state.activeSynergies;
  if (Array.isArray(list)) {
    for (const syn of list) {
      const slotA = syn.a;
      const slotB = syn.b;
      const rA = getSynergyAnchor(state, slotA);
      const rB = getSynergyAnchor(state, slotB);
      if (!rA || !rB) continue;

      const sameDeck = slotA.deck === slotB.deck;
      let x1, y1, x2, y2, mx, my;
      if (sameDeck) {
        const leftR = slotA.side === 'left' ? rA : rB;
        const rightR = slotA.side === 'left' ? rB : rA;
        x1 = leftR.x + leftR.w - 4;
        x2 = rightR.x + 4;
        y1 = leftR.y + 18;
        y2 = rightR.y + 18;
        mx = SPINE_CX;
        my = y1;
      } else {
        const topR = slotA.deck < slotB.deck ? rA : rB;
        const botR = slotA.deck < slotB.deck ? rB : rA;
        mx = (topR.cx + botR.cx) / 2;
        x1 = mx;
        x2 = mx;
        y1 = topR.y + topR.h - 4;
        y2 = botR.y + 4;
        // Anchor vertical synergy badge neatly above lower room's top-outer Rush pill (y = botR.y + 5)
        my = topR.y + topR.h - 3;
      }

      const effect = syn.effect || 'steam_pipe';
      ctx.save();

      if (effect === 'steam_pipe' || effect === 'pneumatic_tube') {
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();

        const t = (state.time * 0.9) % 1;
        const px = x1 + (x2 - x1) * t;
        const py = y1 + (y2 - y1) * t;
        ctx.fillStyle = WHITE;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(px, py - (effect === 'steam_pipe' ? 5 : 0), 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (effect === 'spark_arc' || effect === 'radar_beam') {
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 1.8;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 4;
        ctx.beginPath();
        const segs = 5;
        for (let i = 0; i <= segs; i++) {
          const f = i / segs;
          const j = (i > 0 && i < segs) ? Math.sin(state.time * 24 + i * 2.7) * 4 : 0;
          const px = x1 + (x2 - x1) * f + (sameDeck ? 0 : j);
          const py = y1 + (y2 - y1) * f + (sameDeck ? j : 0);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.stroke();
        ctx.shadowBlur = 0;
      } else {
        ctx.strokeStyle = 'rgba(246,246,244,0.68)';
        ctx.lineWidth = 1.2;
        ctx.setLineDash([3, 3]);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
        ctx.setLineDash([]);

        for (let i = 0; i < 3; i++) {
          const t = ((state.time * 0.45) + i * 0.33) % 1;
          const px = x1 + (x2 - x1) * t + Math.sin(state.time * 3 + i) * 3;
          const py = y1 + (y2 - y1) * t - Math.sin(t * Math.PI) * 5;
          ctx.fillStyle = WHITE;
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1;
          if (effect === 'mint_leaves') {
            ctx.beginPath();
            ctx.ellipse(px, py, 3.6, 2.0, Math.sin(state.time * 2 + i), 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else if (effect === 'bubble_spa') {
            ctx.beginPath();
            ctx.arc(px, py, 3.0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          } else {
            ctx.beginPath();
            ctx.arc(px, py, 2.4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
        }
      }

      if (syn.name) {
        ctx.font = 'bold 8.5px sans-serif';
        const label = `★ ${syn.name}`;
        const tw = ctx.measureText(label).width + 8;
        ctx.fillStyle = state.buildMode ? WHITE : 'rgba(16, 16, 20, 0.88)';
        ctx.strokeStyle = state.buildMode ? INK : WHITE;
        ctx.lineWidth = 1;
        drawRoundRect(ctx, mx - tw / 2, my - 7, tw, 13, 3);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = state.buildMode ? INK : WHITE;
        ctx.textAlign = 'center';
        ctx.fillText(label, mx, my + 2.5);
      }

      ctx.restore();
    }
  }

  // Preview dashed swap lines from selected Room A to targets that create new synergies!
  if (state.buildMode && state.selectedSwapSlot && swapPreviewMap) {
    const rA = getSynergyAnchor(state, state.selectedSwapSlot);
    if (rA) {
      for (const [key, info] of swapPreviewMap.entries()) {
        if (info.newCount <= 0) continue;
        const [dStr, side] = key.split(':');
        const rB = getSynergyAnchor(state, { deck: Number(dStr), side });
        if (!rB) continue;
        ctx.save();
        ctx.strokeStyle = WHITE;
        ctx.lineWidth = 1.6;
        ctx.setLineDash([5, 4]);
        ctx.lineDashOffset = -state.time * 22;
        ctx.beginPath();
        ctx.moveTo(rA.cx, rA.y + rA.h / 2);
        ctx.lineTo(rB.cx, rB.y + rB.h / 2);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();
      }
    }
  }
}

// ---- 7. Central Transparent Elevator Spine & Glowing Downward Power Cables ----
function drawCentralSpine(ctx, state) {
  const totalH = state.decks.length * DECK_H + 34;
  const y0 = TOP_CROWN_Y;

  ctx.save();
  ctx.fillStyle = '#1b1b21';
  ctx.fillRect(SPINE_X, y0, SPINE_W, totalH);

  ctx.fillStyle = '#c8c8c3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.fillRect(SPINE_X, y0, 6, totalH);
  ctx.strokeRect(SPINE_X, y0, 6, totalH);
  ctx.fillRect(SPINE_RIGHT - 6, y0, 6, totalH);
  ctx.strokeRect(SPINE_RIGHT - 6, y0, 6, totalH);

  for (const d of state.decks) {
    const dy = deckTopY(d.index);
    ctx.fillStyle = '#a8a8a3';
    ctx.fillRect(SPINE_X + 6, dy - 2, SPINE_W - 12, 4);
    ctx.strokeRect(SPINE_X + 6, dy - 2, SPINE_W - 12, 4);
  }

  drawLine(ctx, SPINE_CX - 10, y0, SPINE_CX - 10, y0 + totalH, 1, '#585862');
  drawLine(ctx, SPINE_CX + 10, y0, SPINE_CX + 10, y0 + totalH, 1, '#585862');

  let deepestLitY = deckTopY(1) + 40;
  for (const d of state.decks) {
    const midY = deckTopY(d.index) + 34;
    if ((d.left && d.left.lit) || (d.right && d.right.lit)) {
      deepestLitY = Math.max(deepestLitY, midY);
    }
  }
  ctx.save();
  ctx.strokeStyle = WHITE;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = '#ffffff';
  ctx.shadowBlur = 7;
  ctx.beginPath();
  ctx.moveTo(SPINE_CX - 4, deckTopY(0) + 20);
  ctx.lineTo(SPINE_CX - 4, deepestLitY);
  ctx.moveTo(SPINE_CX + 4, deckTopY(0) + 20);
  ctx.lineTo(SPINE_CX + 4, deepestLitY);
  ctx.stroke();

  for (const d of state.decks) {
    const my = deckTopY(d.index) + 34;
    if (d.left && d.left.lit && (d.left.smokeTimer || 0) <= 0) {
      ctx.beginPath();
      ctx.moveTo(SPINE_CX - 4, my - 12);
      ctx.quadraticCurveTo(SPINE_CX - 4, my, SPINE_X + 2, my);
      ctx.stroke();
    }
    if (d.right && d.right.lit && (d.right.smokeTimer || 0) <= 0) {
      ctx.beginPath();
      ctx.moveTo(SPINE_CX + 4, my - 12);
      ctx.quadraticCurveTo(SPINE_CX + 4, my, SPINE_RIGHT - 2, my);
      ctx.stroke();
    }
  }

  const cableSpan = Math.max(40, deepestLitY - deckTopY(0));
  const pulsePos = ((state.time * 58) % cableSpan) + deckTopY(0) + 12;
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(SPINE_CX - 4, pulsePos, 3, 0, Math.PI * 2);
  ctx.arc(SPINE_CX + 4, ((pulsePos + 45 - deckTopY(0)) % cableSpan) + deckTopY(0), 2.5, 0, Math.PI * 2);
  ctx.fill();

  if (Array.isArray(state.cableSurges)) {
    for (const sg of state.cableSurges) {
      const sy = sg.y + (sg.targetY - sg.y) * sg.progress;
      ctx.beginPath();
      ctx.arc(SPINE_CX + (sg.side === 'left' ? -4 : 4), sy, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  const cabH = 38;
  const cabW = SPINE_W - 14;
  const cabX = SPINE_X + 7;
  const cabY = Math.round((state.elevator ? state.elevator.y : deckTopY(0) + 60) - cabH + 2);

  if (state.elevator && state.elevator.turboTimer > 0) {
    for (const ox of [4, cabW / 2, cabW - 4]) {
      drawLine(ctx, cabX + ox, cabY - 12, cabX + ox, cabY - 2, 1.4, WHITE);
      drawLine(ctx, cabX + ox, cabY + cabH + 2, cabX + ox, cabY + cabH + 12, 1.4, WHITE);
    }
  }

  ctx.fillStyle = 'rgba(242, 242, 240, 0.88)';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.fillRect(cabX, cabY, cabW, cabH);
  ctx.strokeRect(cabX, cabY, cabW, cabH);
  ctx.fillStyle = '#9c9c9a';
  ctx.fillRect(cabX, cabY, cabW, 5);
  ctx.strokeRect(cabX, cabY, cabW, 5);
  ctx.fillRect(cabX, cabY + cabH - 4, cabW, 4);
  ctx.strokeRect(cabX, cabY + cabH - 4, cabW, 4);

  ctx.restore();
}

// ---- 8. Top Crown: Airlock EVA Station + Electromagnetic Grapple Crane + Sorting Conveyor ----
function drawTopCrown(ctx, state, loader) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;

  // Left Airlock EVA Station Hatch Box
  const ab = AIRLOCK_BOX;
  ctx.fillStyle = '#dadad5';
  ctx.fillRect(ab.x, ab.y, ab.w, ab.h);
  ctx.strokeRect(ab.x, ab.y, ab.w, ab.h);
  const airlockVent = state.airlock && state.airlock.ventTimer > 0;
  ctx.fillStyle = airlockVent ? WHITE : '#2c2c34';
  ctx.fillRect(ab.x + 5, ab.y + 7, 14, 26);
  ctx.strokeRect(ab.x + 5, ab.y + 7, 14, 26);
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(ab.x + 33, ab.y + 18, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Right Sorting Conveyor Deck
  ctx.fillStyle = '#cfcfca';
  ctx.fillRect(206, 170, 102, 16);
  ctx.strokeRect(206, 170, 102, 16);
  ctx.fillStyle = '#2d2d34';
  ctx.fillRect(210, 173, 92, 6);
  const treadOff = Math.floor((state.time * 22) % 10);
  ctx.fillStyle = WHITE;
  for (let tx = 298 - treadOff; tx >= 212; tx -= 10) {
    ctx.fillRect(tx, 174, 3, 4);
  }

  if (state.airlock && Array.isArray(state.airlock.conveyorItems)) {
    for (const it of state.airlock.conveyorItems) {
      ctx.fillStyle = it.kind === 'energy' ? WHITE : (it.kind === 'parts' ? '#e6e6e0' : '#b8b8b4');
      ctx.fillRect(it.x - 5, 163, 10, 10);
      ctx.strokeRect(it.x - 5, 163, 10, 10);
      if (it.kind === 'energy') {
        ctx.fillStyle = INK;
        ctx.fillRect(it.x - 1, 165, 2, 6);
        ctx.fillRect(it.x - 3, 167, 6, 2);
      }
    }
  }

  // Articulated 2-Bone Sorting Mechanical Arm
  const baseX = 292;
  const baseY = 170;
  const gx = state.airlock ? (state.airlock.armGrabX ?? 280) : 280;
  const gy = state.airlock ? (state.airlock.armGrabY ?? 142) : 142;
  const elbowX = (baseX + gx) * 0.5 + 14;
  const elbowY = Math.min(baseY, gy) - 24;
  ctx.fillStyle = '#d0d0cb';
  ctx.fillRect(baseX - 9, baseY - 8, 18, 10);
  ctx.strokeRect(baseX - 9, baseY - 8, 18, 10);
  ctx.lineCap = 'round';
  drawLine(ctx, baseX, baseY - 6, elbowX, elbowY, 5.5, INK);
  drawLine(ctx, baseX, baseY - 6, elbowX, elbowY, 3, '#e4e4df');
  drawLine(ctx, elbowX, elbowY, gx, gy, 4.5, INK);
  drawLine(ctx, elbowX, elbowY, gx, gy, 2.2, '#e4e4df');
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(elbowX, elbowY, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawLine(ctx, gx, gy, gx - 5, gy + 7, 1.8, WHITE);
  drawLine(ctx, gx, gy, gx + 5, gy + 7, 1.8, WHITE);

  // Central Top Electromagnetic Grapple Crane (Unique Single Physical Ad Slot)
  const craneX = SPINE_CX;
  const craneY = TOP_CROWN_Y - 6;
  const adActive = !!(state.adOffer || state.adWatching);
  const craneImg = loader ? loader.getAsset('props', 'crane') : null;
  const heavy = getHeavyHaulDrawPos(state);

  if (adActive) {
    const pr = 22 + Math.sin(state.time * 8) * 4;
    ctx.save();
    ctx.strokeStyle = 'rgba(246, 246, 244, 0.78)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(craneX, craneY - 26, pr, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  let boomTipX = craneX + 34;
  let boomTipY = craneY - 48;
  if (heavy && heavy.phase !== 'pushing') {
    const dx = heavy.x - craneX;
    const dy = Math.min(-24, heavy.y - (craneY - 10));
    const len = Math.max(1, Math.hypot(dx, dy));
    boomTipX = craneX + (dx / len) * 52;
    boomTipY = (craneY - 10) + (dy / len) * 52;
  }

  const craneFaceLeft = !!(heavy && heavy.x < craneX);
  if (craneImg) {
    ctx.save();
    if (adActive) {
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
    }
    if (craneFaceLeft) {
      ctx.translate(craneX, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(craneImg, -26, craneY - 64, 72, 72);
    } else {
      ctx.drawImage(craneImg, craneX - 26, craneY - 64, 72, 72);
    }
    ctx.restore();
  } else {
    ctx.fillStyle = '#dcdcd7';
    ctx.fillRect(SPINE_X + 6, craneY - 14, SPINE_W - 12, 20);
    ctx.strokeRect(SPINE_X + 6, craneY - 14, SPINE_W - 12, 20);
    drawLine(ctx, craneX, craneY - 10, boomTipX, boomTipY, 6, INK);
    drawLine(ctx, craneX, craneY - 10, boomTipX, boomTipY, 3.2, '#e8e8e3');
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(boomTipX, boomTipY, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Electromagnetic grapple beam when charging/reeling heavy haul OR zapping rush_reversal
  const clawOriginX = craneImg ? (craneFaceLeft ? craneX - 28 : craneX + 28) : craneX;
  const clawOriginY = craneImg ? (craneY - 26) : (craneY - 44);
  if (heavy && (heavy.phase === 'charging' || heavy.phase === 'reeling')) {
    ctx.save();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 2;
    ctx.shadowColor = '#ffffff';
    ctx.shadowBlur = 8;
    drawLine(ctx, clawOriginX, clawOriginY, heavy.x - 8, heavy.y, 1.8, WHITE);
    drawLine(ctx, clawOriginX, clawOriginY, heavy.x + 8, heavy.y, 1.8, WHITE);
    ctx.restore();
  } else if (state.adWatching && state.adWatching.kind === 'rush_reversal') {
    const aw = state.adWatching;
    const loc = aw.offer && aw.offer.roomId ? getRoomById(state, aw.offer.roomId) : null;
    const deck = loc ? loc.deck : (aw.offer ? aw.offer.deck : aw.targetDeck);
    const side = loc ? loc.side : (aw.offer ? aw.offer.side : aw.targetSide);
    const rm = loc ? loc.room : (state.decks[deck] && state.decks[deck][side]);
    if (rm) {
      const r = getRoomRect(deck, side, rm);
      ctx.save();
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 2.6;
      ctx.shadowColor = '#ffffff';
      ctx.shadowBlur = 10;
      ctx.beginPath();
      ctx.moveTo(craneX, craneY - 30);
      ctx.lineTo(SPINE_CX, r.y + r.h / 2);
      ctx.lineTo(r.cx, r.y + r.h / 2);
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- Top Airlock EVA Station UI States (Idle drag hint hidden while dragging a cat!) ----
  const eva = state.eva;
  if (eva) {
    if (eva.phase === 'need_assign' && !state.draggedCatId) {
      const pulse = 0.55 + 0.45 * Math.sin(state.time * 5);
      ctx.save();
      ctx.strokeStyle = `rgba(246, 246, 244, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      drawRoundRect(ctx, ab.x - 10, ab.y - 12, ab.w + 14, ab.h + 14, 5);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(14, 14, 18, 0.92)';
      ctx.strokeStyle = WHITE;
      ctx.lineWidth = 1.1;
      drawRoundRect(ctx, ab.x - 24, ab.y - 32, 72, 17, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = WHITE;
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('拖猫进气闸', ab.x + 12, ab.y - 20);

      // Subtle dashed curved guide arrow routed cleanly OUTSIDE left hull edge (never crosses Greenhouse Rush pill!)
      ctx.strokeStyle = `rgba(246, 246, 244, ${(0.42 + pulse * 0.4).toFixed(2)})`;
      ctx.lineWidth = 1.4;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(42, TOP_CROWN_Y + 46);
      ctx.quadraticCurveTo(28, TOP_CROWN_Y - 6, 102, ab.y + 20);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.moveTo(105, ab.y + 20);
      ctx.lineTo(98, ab.y + 16);
      ctx.lineTo(99, ab.y + 24);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  // Highlight airlock drop zone when player is dragging a cat
  if (state.draggedCatId) {
    const dz = AIRLOCK_DROP_ZONE;
    const hovered = state.dragHoverTarget && state.dragHoverTarget.kind === 'airlock';
    ctx.save();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = hovered ? 2.6 : 1.6;
    ctx.setLineDash(hovered ? [] : [4, 3]);
    drawRoundRect(ctx, dz.x, dz.y, dz.w, dz.h, 6);
    ctx.stroke();
    ctx.setLineDash([]);
    if (hovered) {
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.fill();
    }
    ctx.fillStyle = hovered ? WHITE : 'rgba(14, 14, 18, 0.9)';
    drawRoundRect(ctx, dz.x + dz.w / 2 - 36, dz.y + 4, 72, 15, 3);
    ctx.fill();
    ctx.fillStyle = hovered ? INK : WHITE;
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('放进气闸派岗', dz.x + dz.w / 2, dz.y + 14.5);
    ctx.restore();
  }

  ctx.restore();
}

// ---- 9. Heavy Haul Entities (Giant Blind Box & Drifting Exotic Wonder Pod) ----
function drawHeavyHaulEntities(ctx, state, loader) {
  const heavy = getHeavyHaulDrawPos(state);
  if (!heavy) return;

  if (heavy.kind === 'blindbox') {
    // Burst card is rendered in drawWorldTopOverlays AFTER particles so sparks never cover text!
    if (heavy.phase === 'burst') return;

    ctx.save();
    ctx.translate(Math.round(heavy.x), Math.round(heavy.y));
    ctx.rotate(Math.sin(state.time * 1.8) * 0.08);
    ctx.strokeStyle = 'rgba(255,255,255,0.58)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 27 + Math.sin(state.time * 6) * 2, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    const bbImg = loader ? loader.getAsset('props', 'blindbox') : null;
    if (bbImg) {
      drawFittedImage(ctx, bbImg, -26, -26, 52, 52, false);
    } else {
      ctx.fillStyle = WHITE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      drawRoundRect(ctx, -20, -18, 40, 36, 5);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#cfcfca';
      ctx.fillRect(-20, -4, 40, 8);
      ctx.strokeRect(-20, -4, 40, 8);
      ctx.fillStyle = INK;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('?', 0, 5);
    }
    ctx.restore();
    return;
  }

  // Exotic Wonder Pod (drifting / charging / reeling / pushing)
  ctx.save();
  ctx.translate(Math.round(heavy.x), Math.round(heavy.y));
  let transitScale = 1;
  if (heavy.phase === 'reeling') {
    const ease = 1 - Math.pow(1 - heavy.progress, 3);
    transitScale = 1 - 0.36 * ease;
  } else if (heavy.phase === 'pushing') {
    if (heavy.progress < 0.72) transitScale = 0.64;
    else {
      const sub = (heavy.progress - 0.72) / 0.28;
      transitScale = 0.64 + 0.36 * (1 - Math.pow(1 - sub, 3));
    }
  }
  ctx.scale(transitScale, transitScale);

  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 31 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);

  const shell = heavy.template ? heavy.template.shell : 'dome';
  const podImg = loader ? loader.getAsset('pods', shell) : null;
  if (podImg) {
    drawFittedImage(ctx, podImg, -30, -24, 60, 48, false);
  } else {
    ctx.fillStyle = '#e8e8e3';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    if (shell === 'sphere') {
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      drawRoundRect(ctx, -26, -18, 52, 36, 10);
      ctx.fill();
      ctx.stroke();
    }
  }

  if (heavy.phase === 'pushing' && Array.isArray(heavy.pushCats)) {
    for (const pc of heavy.pushCats) {
      drawChibiCat(ctx, {
        x: pc.ox + Math.sin(state.time * 4 + pc.phase) * 2,
        y: pc.oy + Math.cos(state.time * 4 + pc.phase) * 2,
        dir: pc.ox < 0 ? 1 : -1,
        isEva: true, mode: 'idle', anim: state.time * 2 + pc.phase,
        ear: 'pointy', fur: 'white', hat: 'helmet', expr: 'focus',
      }, { scale: 0.82, assetsLoader: loader, showTrait: false });
    }
  }
  ctx.restore();
}

// ---- 10a. Background Space Debris (Drawn BEFORE Top Crown so floating steel NEVER covers 再出发!) ----
function drawSpaceDebris(ctx, state) {
  if (Array.isArray(state.spaceItems)) {
    for (const it of state.spaceItems) {
      ctx.save();
      ctx.translate(Math.round(it.x), Math.round(it.y));
      ctx.rotate(it.rot || 0);
      if (it.kind === 'energy') {
        ctx.fillStyle = WHITE;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.shadowColor = '#ffffff';
        ctx.shadowBlur = 6;
        ctx.fillRect(-6, -6, 12, 12);
        ctx.strokeRect(-6, -6, 12, 12);
        ctx.shadowBlur = 0;
        ctx.fillStyle = INK;
        ctx.fillRect(-1.5, -3.5, 3, 7);
        ctx.fillRect(-3.5, -1.5, 7, 3);
      } else {
        ctx.fillStyle = '#c4c4bf';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.4;
        ctx.fillRect(-7, -5, 14, 10);
        ctx.strokeRect(-7, -5, 14, 10);
        drawLine(ctx, -6, -4, 6, 4, 1.1);
        drawLine(ctx, 6, -4, -6, 4, 1.1);
      }
      ctx.restore();
    }
  }

  if (Array.isArray(state.pullLines)) {
    for (const pl of state.pullLines) {
      ctx.save();
      ctx.strokeStyle = `rgba(255,255,255,${Math.min(1, pl.life * 4)})`;
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      drawLine(ctx, pl.x1, pl.y1, pl.x2, pl.y2, 1.6, WHITE);
      ctx.restore();
    }
  }
}

// ---- 10b. EVA Tethers & Ambient Particles ----
function drawTethersAndParticles(ctx, state) {

  // Safety tethers for EVA cats
  if (Array.isArray(state.cats)) {
    for (const c of state.cats) {
      if (!c.isEva || c.id === state.draggedCatId) continue;
      const ax = c.tetherAnchorX ?? 118;
      const ay = c.tetherAnchorY ?? 164;
      ctx.save();
      ctx.strokeStyle = '#d8d8d4';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      const midX = (ax + c.x) * 0.5 - 10;
      const midY = (ay + c.y) * 0.5 + 14;
      ctx.quadraticCurveTo(midX, midY, c.x - 5, c.y - 6);
      ctx.stroke();
      ctx.restore();
    }
  }

  if (Array.isArray(state.particles)) {
    for (const p of state.particles) {
      const a = Math.max(0, (p.life || 0) / (p.maxLife || 1));
      ctx.save();
      if (p.kind === 'mist' || p.kind === 'smoke') {
        ctx.fillStyle = p.kind === 'smoke'
          ? `rgba(26, 26, 32, ${a * 0.85})`
          : `rgba(246, 246, 244, ${a * 0.85})`;
        ctx.strokeStyle = `rgba(17, 17, 20, ${a * 0.7})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, (p.r || 4) * (1.25 - a * 0.3), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.fillStyle = WHITE;
        ctx.fillRect(p.x - 1.2, p.y - 1.2, 2.6, 2.6);
      } else if (p.kind === 'heart') {
        ctx.fillStyle = WHITE;
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x - 1.5, p.y, 2, 0, Math.PI * 2);
        ctx.arc(p.x + 1.5, p.y, 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'bubble') {
        ctx.strokeStyle = `rgba(17, 17, 20, ${a * 0.8})`;
        ctx.fillStyle = `rgba(255, 255, 255, ${a * 0.7})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r || 2.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (p.kind === 'aroma') {
        ctx.strokeStyle = `rgba(17, 17, 20, ${a * 0.55})`;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y + 4);
        ctx.quadraticCurveTo(p.x + 3, p.y, p.x, p.y - 4);
        ctx.stroke();
      }
      ctx.restore();
    }
  }
}

// ---- 10b. Top-Most World Overlays (EVA Scavenging Plaque on Airlock, Floating Texts & Egg Celebrations) ----
function drawWorldTopOverlays(ctx, state) {
  // Compact 3-beat EVA scavenging plaque anchored squarely on the airlock hatch (clear of orbiting EVA cat x=44..92!)
  const eva = state.eva;
  if (eva && eva.phase === 'scavenging' && !state.draggedCatId) {
    const dur = Math.max(1, eva.duration || 60);
    const frac = Math.min(1, Math.max(0, (eva.elapsed || 0) / dur));
    const rem = Math.max(0, Math.ceil(dur - (eva.elapsed || 0)));
    const beats = Math.min(3, eva.beatsDone || Math.floor(frac * 3));
    const bx = 96;
    const by = 152;
    const bw = 58;
    const bh = 32;

    ctx.save();
    ctx.fillStyle = 'rgba(11, 11, 14, 0.95)';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.2;
    drawRoundRect(ctx, bx, by, bw, bh, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = WHITE;
    ctx.font = 'bold 8.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`拾荒 ${beats}/3`, bx + bw / 2, by + 10.5);
    ctx.fillStyle = '#d4d4dc';
    ctx.font = 'bold 8.5px sans-serif';
    ctx.fillText(`余 ${rem}s`, bx + bw / 2, by + 20.5);

    const segW = (bw - 12) / 3;
    for (let i = 0; i < 3; i++) {
      const sx = bx + 4 + i * (segW + 2);
      const sy = by + 24.5;
      ctx.fillStyle = '#2d2d36';
      ctx.fillRect(sx, sy, segW, 4);
      const segFrac = Math.max(0, Math.min(1, frac * 3 - i));
      if (segFrac > 0) {
        ctx.fillStyle = WHITE;
        ctx.fillRect(sx, sy, segW * segFrac, 4);
      }
    }
    ctx.restore();
  }

  const blindboxBursting = !!(
    state.adWatching &&
    state.adWatching.kind === 'blindbox' &&
    state.adWatching.phase === 'burst'
  );

  const relaunchR = (!state.draggedCatId) ? getEvaRelaunchRect(state) : null;

  // World-space floating texts (skip texts inside active Blind Box burst OR colliding with ▶ 再出发!)
  if (Array.isArray(state.floatingTexts)) {
    for (const ft of state.floatingTexts) {
      if (blindboxBursting && Math.abs(ft.x - SPINE_CX) < 92 && Math.abs(ft.y - 114) < 56) {
        continue;
      }
      if (relaunchR) {
        const pad = 6;
        const hitRelaunch =
          ft.x + 42 >= relaunchR.x - pad &&
          ft.x - 42 <= relaunchR.x + relaunchR.w + pad &&
          ft.y + 4 >= relaunchR.y - pad &&
          ft.y - 12 <= relaunchR.y + relaunchR.h + pad + 6;
        if (hitRelaunch) continue;
      }
      const a = Math.max(0, Math.min(1, (ft.life || 0) / Math.max(0.2, ft.maxLife || 1)));
      const yOff = (ft.text && ft.text.includes('冒烟')) ? 20 : 0;
      ctx.save();
      ctx.globalAlpha = a;
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3;
      ctx.strokeText(cleanMonochromeText(ft.text), ft.x, ft.y + yOff);
      ctx.fillStyle = WHITE;
      ctx.fillText(cleanMonochromeText(ft.text), ft.x, ft.y + yOff);
      ctx.restore();
    }
  }

  // 1-Tap `▶ 再出发` CTA bubble drawn AFTER floating texts so it is ALWAYS 100% crisp & unobstructed!
  if (relaunchR) {
    const bob = Math.sin(state.time * 5.5) * 2;
    ctx.save();
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    drawRoundRect(ctx, relaunchR.x, relaunchR.y + bob, relaunchR.w, relaunchR.h, 5);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(relaunchR.x + relaunchR.w * 0.44, relaunchR.y + relaunchR.h + bob);
    ctx.lineTo(relaunchR.x + relaunchR.w * 0.50, relaunchR.y + relaunchR.h + 6 + bob);
    ctx.lineTo(relaunchR.x + relaunchR.w * 0.60, relaunchR.y + relaunchR.h + bob);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = INK;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('▶ 再出发', relaunchR.x + relaunchR.w / 2, relaunchR.y + 17 + bob);
    ctx.restore();
  }

  // Giant Blind Box burst comic card (nudged cleanly to y=114 with breathing room above 拾荒 plaque!)
  if (blindboxBursting) {
    const aw = state.adWatching;
    const summary = (aw.rewardSummary || '新猫蛋 + 限定帽 +4零件 +3能源')
      .replace(/⚙/g, '零件')
      .replace(/⚡/g, '能源');
    drawComicCard(ctx, SPINE_CX, 114, '★ 星际盲盒爆开！', summary, state.time, 6);
  }

  // First-discovery Cat Egg hatch auto-sized comic cards (short rays so they never touch top badges!)
  if (Array.isArray(state.eggCelebrations)) {
    for (const eg of state.eggCelebrations) {
      const a = Math.max(0, Math.min(1, (eg.timer || 0) / 0.7));
      ctx.save();
      ctx.globalAlpha = a;
      drawComicCard(ctx, eg.x, eg.y + 6, '★ 新猫蛋孵化！', eg.title || '新相性解锁', state.time, 3);
      ctx.restore();
    }
  }
}

// ---- 11. Minimal Top HUD + Corner Wrench Toggle + Ad Banner + Whisper Toast ----
function drawHUD(ctx, state) {
  ctx.save();

  // Solid dark header backdrop so scrolled world geometry never bleeds behind top HUD!
  ctx.fillStyle = 'rgba(11, 11, 14, 0.94)';
  ctx.fillRect(0, 0, W, 45);

  // Top-left resource bar
  ctx.fillStyle = 'rgba(11, 11, 14, 0.98)';
  ctx.strokeStyle = '#e0e0db';
  ctx.lineWidth = 1.3;
  drawRoundRect(ctx, 8, 6, 266, 36, 4);
  ctx.fill();
  ctx.stroke();

  const energy = state.energy ?? 0;
  const parts = state.parts ?? 0;
  const catCount = Array.isArray(state.cats) ? state.cats.length : 0;
  const discoveredCount = Array.isArray(state.discoveredSynergies)
    ? state.discoveredSynergies.length
    : 0;
  const litRooms = state.totalLitRooms ?? 0;

  ctx.fillStyle = WHITE;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`✦ 能源核 ${energy}`, 15, 20);
  drawGlyphGear(ctx, 111, 16, 0.92, WHITE);
  ctx.fillText(`零件 ${parts}`, 120, 20);
  ctx.fillText(`猫员 ${catCount}`, 190, 20);

  ctx.fillStyle = '#c8c8ce';
  ctx.font = '10px sans-serif';
  ctx.fillText(`★ 相性 ${discoveredCount}/9`, 15, 35);
  ctx.fillText(`亮舱 ${litRooms}`, 106, 35);
  if (state.activeSynergies && state.activeSynergies.length > 0) {
    ctx.fillStyle = WHITE;
    ctx.fillText(`联动 ${state.activeSynergies.length}`, 190, 35);
  }

  // Top-right corner isolated 【装修】 toggle button (pure-monochrome vector wrench!)
  const bt = BUILD_TOGGLE_BTN;
  ctx.fillStyle = state.buildMode ? WHITE : 'rgba(14, 14, 18, 0.95)';
  ctx.strokeStyle = state.buildMode ? INK : '#e4e4df';
  ctx.lineWidth = 1.5;
  drawRoundRect(ctx, bt.x, bt.y, bt.w, bt.h, 4);
  ctx.fill();
  ctx.stroke();

  if (!state.buildMode) {
    drawGlyphWrench(ctx, bt.x + 17, bt.y + 18, 1.05, WHITE);
  }
  ctx.fillStyle = state.buildMode ? INK : WHITE;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(state.buildMode ? '✓ 完成' : '装修', state.buildMode ? (bt.x + bt.w / 2) : (bt.x + bt.w / 2 + 8), bt.y + 22.5);

  // Build Mode instruction ribbon
  if (state.buildMode) {
    ctx.fillStyle = 'rgba(246, 246, 244, 0.95)';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    drawRoundRect(ctx, 10, 48, W - 20, 22, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('装修模式：点选两个已通电基础舱互换凑相性（奇观舱外挂固定）', W / 2, 62.5);
  }

  // Unique Single Physical Ad Slot Banner (`y = 48..76`)
  const adRects = getAdBannerRects(state);
  if (adRects && !state.buildMode) {
    const offer = state.adOffer;
    const pulse = Math.sin(state.time * 7) > 0;
    const acc = adRects.accept;
    const dis = adRects.dismiss;

    let copy = '▶ 电磁截留 · 巨型星际盲盒！(猫蛋+限定帽+零件)';
    if (offer.kind === 'exotic_pod') {
      copy = '▶ 电磁截留 · 异形奇观舱！(外挂脊柱)';
    } else if (offer.kind === 'rush_reversal') {
      copy = '▶ 逆天改命 · 2× 暴击必掉稀有零件！';
    }

    ctx.fillStyle = pulse ? WHITE : '#14141a';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.8;
    drawRoundRect(ctx, acc.x, acc.y, acc.w, acc.h, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = pulse ? INK : WHITE;
    let fontSize = 11;
    ctx.font = `bold ${fontSize}px sans-serif`;
    while (ctx.measureText(copy).width > acc.w - 14 && fontSize > 8.5) {
      fontSize -= 0.5;
      ctx.font = `bold ${fontSize}px sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.fillText(copy, acc.x + acc.w / 2, acc.y + 18);

    ctx.fillStyle = '#18181f';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.5;
    drawRoundRect(ctx, dis.x, dis.y, dis.w, dis.h, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText('×', dis.x + dis.w / 2, dis.y + 18.5);
  }

  // Ad Watching Overdrive Charge Progress Bar
  if (state.adWatching && state.adWatching.phase === 'charging') {
    const aw = state.adWatching;
    const frac = Math.min(1, Math.max(0, 1 - (aw.timer ?? 0) / (aw.maxTimer || 1)));
    ctx.fillStyle = 'rgba(14, 14, 18, 0.96)';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.6;
    drawRoundRect(ctx, 48, 48, W - 96, 28, 4);
    ctx.fill();
    ctx.stroke();
    drawGlyphBolt(ctx, 98, 57, 0.9, WHITE);
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 10.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('站顶超载电磁截留充能中...', W / 2 + 6, 61);
    ctx.fillStyle = '#2d2d36';
    ctx.fillRect(60, 66, W - 120, 5);
    ctx.fillStyle = WHITE;
    ctx.fillRect(60, 66, (W - 120) * frac, 5);
  }

  // Compact transient whisper toast above bottom dock (auto-fit font + maxWidth -> ZERO clipping!)
  if (state.notice && state.notice.timer > 0) {
    const alpha = Math.min(1, state.notice.timer);
    const barW = W - 16;
    const msg = cleanMonochromeText(state.notice.text);
    ctx.fillStyle = `rgba(14, 14, 18, ${alpha * 0.92})`;
    ctx.strokeStyle = `rgba(228, 228, 223, ${alpha * 0.88})`;
    ctx.lineWidth = 1.2;
    drawRoundRect(ctx, 8, H - 62, barW, 24, 4);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = `rgba(246, 246, 244, ${alpha})`;
    let fontSize = 10.5;
    ctx.font = `bold ${fontSize}px sans-serif`;
    while (ctx.measureText(msg).width > barW - 16 && fontSize > 8.5) {
      fontSize -= 0.5;
      ctx.font = `bold ${fontSize}px sans-serif`;
    }
    ctx.textAlign = 'center';
    ctx.fillText(msg, W / 2, H - 46.5, barW - 14);
  }

  // Slim vertical scrollbar indicator
  const maxCam = getMaxCamY(state);
  if (maxCam > 10) {
    const trackH = 150;
    const trackY = 92;
    ctx.fillStyle = 'rgba(255,255,255,0.16)';
    ctx.fillRect(W - 4, trackY, 2, trackH);
    const thumbH = Math.max(24, (H / (H + maxCam)) * trackH);
    const thumbY = trackY + (state.camY / maxCam) * (trackH - thumbH);
    ctx.fillStyle = WHITE;
    ctx.fillRect(W - 5, thumbY, 3, thumbH);
  }

  ctx.restore();
}

// Compute swap preview map once per frame when Build Mode has a selected room
function buildSwapPreviewMap(state) {
  if (!state.buildMode || !state.selectedSwapSlot) return null;
  const sel = state.selectedSwapSlot;
  const currentIds = new Set((state.activeSynergies || []).map((s) => s.id));
  const map = new Map();
  for (const d of state.decks) {
    for (const side of ['left', 'right']) {
      const rm = d[side];
      if (!rm || !rm.lit || rm.isExotic) continue;
      if (d.index === sel.deck && side === sel.side) continue;
      const preview = previewSwapSynergies(state.decks, sel, { deck: d.index, side });
      const gained = preview.filter((s) => !currentIds.has(s.id));
      map.set(`${d.index}:${side}`, {
        totalCount: preview.length,
        newCount: gained.length,
        firstName: gained[0] ? gained[0].name : '',
      });
    }
  }
  return map;
}

// ---- Main Frame Renderer ----
export function renderFrame(ctx, state, assetsLoader = defaultAssetsLoader) {
  ensurePatterns(ctx);

  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(0, 0, W, H);

  if (Array.isArray(state.stars)) {
    for (const st of state.stars) {
      const sy = ((st.y - state.camY * 0.25) % H + H) % H;
      const tw = 0.45 + 0.55 * Math.sin(state.time * 1.8 + st.phase);
      ctx.fillStyle = `rgba(246, 246, 244, ${tw.toFixed(2)})`;
      ctx.fillRect(st.x, sy, st.size, st.size);
    }
  }

  const swapPreviewMap = buildSwapPreviewMap(state);

  ctx.save();
  const sx = state.shake > 0 ? ((state.rng ? state.rng() : Math.random()) - 0.5) * state.shake : 0;
  const sy = state.shake > 0 ? ((state.rng ? state.rng() : Math.random()) - 0.5) * state.shake : 0;
  ctx.translate(sx, Math.round(-state.camY + sy));

  for (const d of state.decks) {
    if (d.left) drawRoom(ctx, state, d.index, 'left', d.left, assetsLoader, swapPreviewMap);
    if (d.right) drawRoom(ctx, state, d.index, 'right', d.right, assetsLoader, swapPreviewMap);
  }

  drawCentralSpine(ctx, state);
  // Draw background space debris BEFORE top crown so floating steel NEVER covers 再出发!
  drawSpaceDebris(ctx, state);
  drawTopCrown(ctx, state, assetsLoader);
  drawHeavyHaulEntities(ctx, state, assetsLoader);
  drawTethersAndParticles(ctx, state);

  let draggedCat = null;
  if (Array.isArray(state.cats)) {
    for (const cat of state.cats) {
      if (cat.id === state.draggedCatId) {
        draggedCat = cat;
        continue;
      }
      const d = (!cat.isEva && state.decks[cat.deck]) ? state.decks[cat.deck] : null;
      const rm = d && d[cat.side];
      if (rm && rm.shell === 'sphere' && cat.mode === 'float_sphere') {
        ctx.save();
        traceShellPath(ctx, rm, getRoomRect(cat.deck, cat.side, rm), cat.side, 5);
        ctx.clip();
        drawChibiCat(ctx, cat, { assetsLoader });
        ctx.restore();
      } else {
        drawChibiCat(ctx, cat, { assetsLoader });
      }
    }
  }

  // Draw Rush pills, Build-Mode badges & Synergy linkages AFTER standing cats so labels are never occluded!
  drawRoomUiOverlays(ctx, state, swapPreviewMap);
  drawSynergyLinkages(ctx, state, swapPreviewMap);
  drawWorldTopOverlays(ctx, state);

  // Pinched/dragged cat always renders on top of all room overlays
  if (draggedCat) {
    drawChibiCat(ctx, draggedCat, { assetsLoader, isDragged: true });
  }

  ctx.restore();

  drawHUD(ctx, state);
}
