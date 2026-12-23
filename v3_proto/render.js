// @ts-check
// Central-Spine Deep-Space Cat Station — Crisp Manga Ink & Halftone Prototype Renderer
// Matches TASTE.md visual anchor: bright clean light-gray/white lit chambers with ordered halftone
// shading, crisp 1px pure black outlines, subtle interior depth lines, glowing central spine cables,
// steel triangular cantilever trusses, dark unpowered dormant chambers, and plump 2-head-tall chibi cats.

import {
  W, H, SPINE_X, SPINE_W, SPINE_CX, SPINE_RIGHT, TOP_CROWN_Y, DECK_H,
  deckTopY, getRoomRect, getMaxCamY,
} from './sim.js';

const INK = '#111114';
const WHITE = '#f6f6f4';
const WALL_LIGHT = '#ededeb';
const DARK_ROOM = '#1c1c21';

let halftoneLight = null;
let halftoneMid = null;
let halftoneDark = null;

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

function ensurePatterns(ctx) {
  if (halftoneLight) return;
  halftoneLight = makeHalftonePattern(ctx, WALL_LIGHT, '#c9c9c5', 4, 1);
  halftoneMid   = makeHalftonePattern(ctx, '#dcdcd8', '#989894', 4, 1.5);
  halftoneDark  = makeHalftonePattern(ctx, '#222228', '#141418', 4, 1.5);
}

function drawLine(ctx, x1, y1, x2, y2, w = 1, color = INK) {
  ctx.strokeStyle = color;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(Math.round(x1) + 0.5, Math.round(y1) + 0.5);
  ctx.lineTo(Math.round(x2) + 0.5, Math.round(y2) + 0.5);
  ctx.stroke();
}

// ---- 1. Crisp 6-Layer Combinatorial 2-Head-Tall Chibi Cat ----
export function drawChibiCat(ctx, cat, scale = 1) {
  ctx.save();
  const x = Math.round(cat.x);
  const y = Math.round(cat.y);
  const bob = cat.mode === 'walk' ? Math.abs(Math.sin(cat.anim * 11)) * -2 : 0;
  const rot = cat.mode === 'float_sphere' ? Math.sin(cat.anim * 2.4) * 0.45 : (cat.isEva ? Math.sin(cat.anim * 1.4) * 0.12 : 0);

  ctx.translate(x, y + bob);
  if (scale !== 1) ctx.scale(scale, scale);
  if (rot) ctx.rotate(rot);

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
    ctx.restore();
    return;
  }

  const flip = cat.dir < 0 ? -1 : 1;
  ctx.scale(flip, 1);

  // Tail
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-4, -5);
  ctx.quadraticCurveTo(-9.5, -8 + Math.sin(cat.anim * 5) * 2, -7.5, -12);
  ctx.stroke();

  // Stubby torso + backpack + 2 stubby feet
  const stride = cat.mode === 'walk' ? Math.sin(cat.anim * 12) * 2.2 : 0;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  if (cat.isEva) {
    ctx.fillStyle = '#cfcfcb';
    ctx.fillRect(-8, -11, 5, 7);
    ctx.strokeRect(-8, -11, 5, 7);
  }
  ctx.fillStyle = cat.isEva ? WHITE : (cat.fur === 'cow' ? '#d4d4d0' : WHITE);
  ctx.beginPath();
  ctx.roundRect(-4.5, -9, 9, 6.5, 2.5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = WHITE;
  ctx.fillRect(-4 + stride * 0.4, -3, 3, 3);
  ctx.strokeRect(-4 + stride * 0.4, -3, 3, 3);
  ctx.fillRect(1 - stride * 0.4, -3, 3, 3);
  ctx.strokeRect(1 - stride * 0.4, -3, 3, 3);

  // Big plump round head (~68% of height)
  const headY = -16;
  ctx.fillStyle = WHITE;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, headY, 8.0, 6.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Ears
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

  // Coat markings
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

  // Minimalist crisp face
  ctx.fillStyle = INK;
  if (cat.expr === 'happy') {
    drawLine(ctx, -3.5, headY, -1.5, headY - 1.5, 1.2);
    drawLine(ctx, -1.5, headY - 1.5, 0, headY, 1.2);
    drawLine(ctx, 2, headY, 4, headY - 1.5, 1.2);
    drawLine(ctx, 4, headY - 1.5, 5.5, headY, 1.2);
  } else if (cat.expr === 'shock') {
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

  // Combinatorial Hat / Space Helmet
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

  // Carried tangible cargo block
  if (cat.carry) {
    const cx = 6;
    const cy = -11;
    ctx.fillStyle = cat.carry === 'energy' ? WHITE : '#c6c6c2';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.fillRect(cx - 4, cy - 4, 8, 8);
    ctx.strokeRect(cx - 4, cy - 4, 8, 8);
    if (cat.carry === 'energy') {
      ctx.fillStyle = INK;
      ctx.fillRect(cx - 1, cy - 2, 2, 4);
      ctx.fillRect(cx - 2, cy - 1, 4, 2);
    } else {
      drawLine(ctx, cx - 3, cy - 3, cx + 3, cy + 3, 1);
    }
  }

  ctx.restore();
}

// ---- 2. Cantilever Steel Truss Brackets (Tightly Attached to Both Flat & Spherical Shells) ----
function drawTruss(ctx, x, y, w, side, isSphere = false) {
  const th = 14;
  ctx.save();
  ctx.strokeStyle = '#9a9aa2';
  ctx.lineWidth = 1.3;

  if (isSphere) {
    // Diagonal arm bracing sphere lower flank squarely back into central spine (zero gap!)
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

// ---- 3. Unified Shell Geometry Path (Shared by Outer Hull, Inner Clip & Inner Stroke — ZERO Corner Poke!) ----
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
    // Chamfered industrial space hull (used by standard & tube_pod)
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

// ---- 4. Interior Facilities ----
function drawFacilityInterior(ctx, room, rect, side, time) {
  const { x, y, w, h, floorY, cx } = rect;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;

  if (room.facility === 'greenhouse') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 22, y + 11, 44, 4);
    ctx.strokeRect(cx - 22, y + 11, 44, 4);
    for (const ox of [-22, 18]) {
      drawLine(ctx, cx + ox, y + 8, cx + ox, y + 19, 1);
      ctx.fillStyle = '#cfcfca';
      ctx.fillRect(cx + ox - 4, y + 19, 8, 5);
      ctx.strokeRect(cx + ox - 4, y + 19, 8, 5);
    }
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
    ctx.fillRect(cx - 20, y + 14, 40, 14);
    ctx.strokeRect(cx - 20, y + 14, 40, 14);
    ctx.beginPath();
    ctx.ellipse(cx - 2, y + 21, 10, 4.2, 0, 0, Math.PI * 2);
    ctx.moveTo(cx + 8, y + 21); ctx.lineTo(cx + 14, y + 17.5); ctx.lineTo(cx + 14, y + 24.5); ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 7, y + 19.5, 2, 2);

    const bx = x + 16;
    const bw = w - 32;
    ctx.fillStyle = WHITE;
    ctx.fillRect(bx, floorY - 17, bw, 17);
    ctx.strokeRect(bx, floorY - 17, bw, 17);
    ctx.fillStyle = halftoneMid;
    ctx.fillRect(bx + 2, floorY - 13, bw - 4, 11);
    for (let i = 0; i < 3; i++) {
      const mx = bx + 14 + i * ((bw - 28) / 2);
      ctx.fillStyle = WHITE;
      ctx.beginPath();
      ctx.arc(mx, floorY - 19, 4.6, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillRect(mx - 4.5, floorY - 9, 9, 3);
      ctx.strokeRect(mx - 4.5, floorY - 9, 9, 3);
      drawLine(ctx, mx, floorY - 6, mx, floorY, 1.4);
    }
  } else if (room.facility === 'reactor') {
    const rx = cx - 2;
    ctx.fillStyle = '#d6d6d2';
    ctx.fillRect(rx - 14, y + 16, 28, floorY - y - 16);
    ctx.strokeRect(rx - 14, y + 16, 28, floorY - y - 16);
    const glowH = Math.max(8, (floorY - y - 28) * (0.4 + 0.6 * room.lightAnim));
    ctx.fillStyle = WHITE;
    ctx.fillRect(rx - 9, y + 22, 18, floorY - y - 28);
    ctx.strokeRect(rx - 9, y + 22, 18, floorY - y - 28);
    ctx.strokeStyle = INK;
    ctx.beginPath();
    for (let py = 0; py < glowH; py += 4) {
      const wx = Math.sin(time * 7 + py * 0.4) * 5;
      if (py === 0) ctx.moveTo(rx + wx, floorY - 8 - py);
      else ctx.lineTo(rx + wx, floorY - 8 - py);
    }
    ctx.stroke();
    const pipeEnd = side === 'left' ? x + w : x;
    drawLine(ctx, rx + (side === 'left' ? 14 : -14), y + 24, pipeEnd, y + 24, 3, '#b8b8b4');
    drawLine(ctx, rx + (side === 'left' ? 14 : -14), y + 24, pipeEnd, y + 24, 1, INK);
  } else if (room.facility === 'washer') {
    const r = 23;
    const cy = y + h / 2;
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = halftoneLight;
    ctx.beginPath();
    ctx.arc(cx, cy, r - 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(time * 1.1);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.arc(0, 0, r - 8, 0.2, 1.6);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, r - 11, 3.2, 4.7);
    ctx.stroke();
    ctx.restore();
  } else if (room.facility === 'bunk') {
    const boxes = [
      { ox: -34, oy: 0, bw: 22, bh: 16 },
      { ox: -10, oy: 0, bw: 20, bh: 14 },
      { ox: -26, oy: -16, bw: 18, bh: 13 },
      { ox: 12,  oy: 0, bw: 18, bh: 12 },
    ];
    for (const b of boxes) {
      ctx.fillStyle = '#e4e4df';
      ctx.fillRect(cx + b.ox, floorY + b.oy - b.bh, b.bw, b.bh);
      ctx.strokeRect(cx + b.ox, floorY + b.oy - b.bh, b.bw, b.bh);
      drawLine(ctx, cx + b.ox, floorY + b.oy - b.bh + 4, cx + b.ox + b.bw, floorY + b.oy - b.bh + 4, 1);
    }
    const lx = side === 'left' ? x + w - 20 : x + 12;
    drawLine(ctx, lx, y + 12, lx, floorY, 1.3);
    drawLine(ctx, lx + 8, y + 12, lx + 8, floorY, 1.3);
    for (let ly = y + 18; ly < floorY - 4; ly += 9) {
      drawLine(ctx, lx, ly, lx + 8, ly, 1.1);
    }
  } else if (room.facility === 'workshop') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 22, y + 14, 44, 15);
    ctx.strokeRect(cx - 22, y + 14, 44, 15);
    drawLine(ctx, cx - 12, y + 21.5, cx + 12, y + 21.5, 2.2);
    ctx.fillStyle = '#d4d4cf';
    ctx.fillRect(cx - 28, floorY - 16, 32, 16);
    ctx.strokeRect(cx - 28, floorY - 16, 32, 16);
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx + 8, floorY - 14, 16, 14);
    ctx.strokeRect(cx + 8, floorY - 14, 16, 14);
  } else if (room.facility === 'radar') {
    ctx.fillStyle = WHITE;
    ctx.fillRect(cx - 24, floorY - 22, 20, 16);
    ctx.strokeRect(cx - 24, floorY - 22, 20, 16);
    ctx.fillStyle = INK;
    ctx.fillRect(cx - 22, floorY - 20, 16, 12);
    ctx.strokeStyle = WHITE;
    ctx.beginPath();
    ctx.arc(cx - 14, floorY - 14, 4.2, 0, Math.PI * 2);
    ctx.stroke();
    const ang = time * 2.5;
    drawLine(ctx, cx - 14, floorY - 14, cx - 14 + Math.cos(ang) * 4.2, floorY - 14 + Math.sin(ang) * 4.2, 1, WHITE);
    ctx.strokeStyle = INK;
    drawLine(ctx, cx + 10, floorY, cx + 14, floorY - 14, 1.5);
    drawLine(ctx, cx + 20, floorY, cx + 14, floorY - 14, 1.5);
    drawLine(ctx, cx + 4, floorY - 11, cx + 24, floorY - 22, 3.2);
  } else if (room.facility === 'tube_lab') {
    // Interior curved glass pneumatic loop with circulating orb
    ctx.strokeStyle = INK;
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.arc(cx, y + 40, 20, Math.PI, 0);
    ctx.stroke();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(cx, y + 40, 20, Math.PI, 0);
    ctx.stroke();
    const t = (time * 0.9) % 1;
    const ang = Math.PI + t * Math.PI;
    const ox = cx + Math.cos(ang) * 20;
    const oy = y + 40 + Math.sin(ang) * 20;
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(ox, oy, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

// ---- 5. Draw One Cantilevered Room Module ----
function drawRoom(ctx, state, deckIndex, side, room) {
  const rect = getRoomRect(deckIndex, side, room);
  const { x, y, w, h, floorY, cx } = rect;
  const isLit = room.lit;
  const flicker =
    (room.breach && Math.sin(state.time * 26) > 0.05) ||
    (room.frost > 0.45 && Math.sin(state.time * 14 + deckIndex * 2) > 0.35);

  const below = state.decks[deckIndex + 1];
  const belowRoom = below && below[side];
  if (!belowRoom || belowRoom.span < room.span - 12 || room.shell === 'sphere') {
    drawTruss(ctx, x, y + h, w, side, room.shell === 'sphere');
  }

  ctx.save();

  // For spherical pods, draw a full floor-level riveted airlock walkway collar firmly bridging spine <-> sphere!
  if (room.shell === 'sphere') {
    const collarW = Math.max(30, Math.round(w / 2 - 6));
    const collarX = side === 'left' ? x + w - collarW : x;
    ctx.fillStyle = isLit ? '#cfcfca' : '#2f2f37';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(collarX, y + 20, collarW, floorY - (y + 20) + 4);
    ctx.strokeRect(collarX, y + 20, collarW, floorY - (y + 20) + 4);
    // Floor deck slab across collar so cats walking into sphere NEVER dangle in vacuum!
    ctx.fillStyle = isLit ? WHITE : '#26262e';
    ctx.fillRect(collarX + 2, y + 26, collarW - 4, floorY - (y + 26));
    drawLine(ctx, collarX + 2, floorY, collarX + collarW - 2, floorY, 1.3, INK);
  }

  // Side-mounted exterior curved pneumatic pipe on tube_pod (compact 9px radius -> clears outer pod lane x=335!)
  if (room.shell === 'tube_pod' && isLit) {
    const edgeX = side === 'right' ? x + w - 2 : x + 2;
    const midY = y + h / 2;
    const startA = side === 'right' ? -Math.PI / 2 : Math.PI / 2;
    const endA = side === 'right' ? Math.PI / 2 : Math.PI * 1.5;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(edgeX, midY, 9, startA, endA);
    ctx.stroke();
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.arc(edgeX, midY, 9, startA, endA);
    ctx.stroke();
    const ang = startA + ((state.time * 1.15) % 1) * Math.PI;
    ctx.fillStyle = WHITE;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(edgeX + Math.cos(ang) * 9, midY + Math.sin(ang) * 9, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Outer hull rim
  traceShellPath(ctx, room, rect, side, 0);
  ctx.fillStyle = isLit ? '#cfcfca' : '#2f2f37';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // Clip interior using the EXACT same inset shell contour (ZERO spiky square poke-outs!)
  ctx.save();
  traceShellPath(ctx, room, rect, side, 5);
  ctx.clip();

  ctx.fillStyle = isLit ? WALL_LIGHT : DARK_ROOM;
  ctx.fillRect(x, y, w, h);

  if (isLit) {
    // Always render full lit interior (during breach/frost flicker we dim via overlay instead of erasing furniture!)
    ctx.fillStyle = halftoneLight;
    ctx.fillRect(x + 12, y + 11, w - 24, floorY - y - 11);
    ctx.fillStyle = halftoneMid;
    ctx.beginPath();
    ctx.moveTo(x + 5, y + 5); ctx.lineTo(x + 13, y + 12); ctx.lineTo(x + 13, floorY); ctx.lineTo(x + 5, y + h - 5);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(x + w - 5, y + 5); ctx.lineTo(x + w - 13, y + 12); ctx.lineTo(x + w - 13, floorY); ctx.lineTo(x + w - 5, y + h - 5);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = WHITE;
    ctx.fillRect(x + 5, floorY, w - 10, y + h - floorY - 5);
    drawLine(ctx, x + 5, floorY, x + w - 5, floorY, 1.3, INK);
    drawLine(ctx, x + 13, y + 12, x + w - 13, y + 12, 1, '#9c9c98');
    drawLine(ctx, x + 13, y + 12, x + 13, floorY, 1, '#9c9c98');
    drawLine(ctx, x + w - 13, y + 12, x + w - 13, floorY, 1, '#9c9c98');

    drawFacilityInterior(ctx, room, rect, side, state.time);

    // 3-Stage Step-by-Step Light-Up Sweep
    if (room.lightAnim < 1) {
      const steps = 3;
      const litSteps = Math.floor(room.lightAnim * (steps + 0.99));
      const segW = w / steps;
      ctx.fillStyle = 'rgba(18, 18, 22, 0.88)';
      for (let s = litSteps; s < steps; s++) {
        const sx = side === 'right' ? x + s * segW : x + (steps - 1 - s) * segW;
        ctx.fillRect(sx, y, segW + 1, h);
      }
    }

    // Dimming flicker overlay for breach/frost (furniture & panicked cats remain clearly readable!)
    if (flicker) {
      ctx.fillStyle = 'rgba(14, 14, 20, 0.62)';
      ctx.fillRect(x, y, w, h);
    }

    if (room.powerPulse > 0) {
      ctx.fillStyle = `rgba(255, 255, 255, ${room.powerPulse * 0.55})`;
      ctx.fillRect(x, y, w, h);
    }

    if (room.frost > 0.05) {
      ctx.fillStyle = `rgba(235, 240, 248, ${room.frost * 0.32})`;
      ctx.fillRect(x, y, w, h);
      ctx.fillStyle = WHITE;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1;
      for (let ix = x + 10; ix < x + w - 10; ix += 14) {
        const ih = 4 + room.frost * 8;
        ctx.beginPath();
        ctx.moveTo(ix, y + 5); ctx.lineTo(ix + 4, y + 5 + ih); ctx.lineTo(ix + 8, y + 5);
        ctx.fill();
        ctx.stroke();
      }
    }
  } else {
    // Dark unpowered dormant chamber
    ctx.fillStyle = halftoneDark;
    ctx.fillRect(x + 12, y + 12, w - 24, floorY - y - 12);
    drawLine(ctx, x + 5, floorY, x + w - 5, floorY, 1.2, '#3d3d46');
    ctx.strokeStyle = '#3a3a44';
    ctx.lineWidth = 1;
    ctx.strokeRect(cx - 22, floorY - 20, 44, 20);
    const blink = Math.sin(state.time * 3 + deckIndex) > 0;
    ctx.fillStyle = blink ? '#f4f4f4' : '#55555e';
    ctx.fillRect(side === 'left' ? x + w - 14 : x + 10, y + 16, 3, 3);

    // Pure monochrome hand-drawn lightning bolt + compact tap prompt
    const canAfford = state.energy >= room.costEnergy;
    const col = canAfford ? 'rgba(246,246,244,0.94)' : 'rgba(155,155,165,0.62)';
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
    ctx.fillText(`通电 (${room.costEnergy}核)`, cx + 6, ly + 4);
  }

  ctx.restore();

  // Inner sharp border following the EXACT same inset shell contour!
  traceShellPath(ctx, room, rect, side, 5);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Hull breach interactive visual with clamped crisp dark pill label (never clips border/edge!)
  if (room.breach) {
    const br = room.breach;
    ctx.save();
    ctx.fillStyle = '#08080a';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(br.x - 6, br.y - 5);
    ctx.lineTo(br.x + 2, br.y - 2);
    ctx.lineTo(br.x + 7, br.y - 6);
    ctx.lineTo(br.x + 5, br.y + 6);
    ctx.lineTo(br.x - 6, br.y + 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const pulseR = 15 + Math.sin(state.time * 10) * 2.0;
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(br.x, br.y, pulseR, 0, Math.PI * 2);
    ctx.stroke();
    if (br.progress > 0) {
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(br.x, br.y, pulseR + 4, -Math.PI / 2, -Math.PI / 2 + br.progress * Math.PI * 2);
      ctx.stroke();
    }
    const labelX = Math.max(36, Math.min(W - 36, br.x));
    const labelY = br.y - 26;
    ctx.fillStyle = 'rgba(12,12,16,0.92)';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1;
    ctx.fillRect(labelX - 24, labelY - 10, 48, 14);
    ctx.strokeRect(labelX - 24, labelY - 10, 48, 14);
    ctx.fillStyle = WHITE;
    ctx.font = 'bold 9.5px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('按住堵漏', labelX, labelY);
    ctx.restore();
  }

  ctx.restore();
}

// ---- 6. Central Transparent Elevator Spine & Glowing Downward Power Cables ----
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
    if (d.left && d.left.lit && !d.left.breach) {
      ctx.beginPath();
      ctx.moveTo(SPINE_CX - 4, my - 12);
      ctx.quadraticCurveTo(SPINE_CX - 4, my, SPINE_X + 2, my);
      ctx.stroke();
    }
    if (d.right && d.right.lit && !d.right.breach) {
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

  for (const sg of state.cableSurges) {
    const sy = sg.y + (sg.targetY - sg.y) * sg.progress;
    ctx.beginPath();
    ctx.arc(SPINE_CX + (sg.side === 'left' ? -4 : 4), sy, 5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  const cabH = 38;
  const cabW = SPINE_W - 14;
  const cabX = SPINE_X + 7;
  const cabY = Math.round(state.elevator.y - cabH + 2);

  if (state.elevator.turboTimer > 0) {
    for (const ox of [4, cabW / 2, cabW - 4]) {
      drawLine(ctx, cabX + ox, cabY - 12, cabX + ox, cabY - 2, 1.4, WHITE);
      drawLine(ctx, cabX + ox, cabY + cabH + 2, cabX + ox, cabY + cabH + 12, 1.4, WHITE);
    }
  }

  ctx.fillStyle = 'rgba(242, 242, 240, 0.86)';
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

// ---- 7. Top Crown: Electromagnetic Grapple Crane + Left Airlock + Right Sorting Arm & Conveyor ----
function drawTopCrown(ctx, state) {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;

  // Left Airlock Hatch Box
  ctx.fillStyle = '#dadad5';
  ctx.fillRect(114, 150, 40, 36);
  ctx.strokeRect(114, 150, 40, 36);
  ctx.fillStyle = state.airlock.ventTimer > 0 ? WHITE : '#2c2c34';
  ctx.fillRect(118, 156, 12, 24);
  ctx.strokeRect(118, 156, 12, 24);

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

  for (const it of state.airlock.conveyorItems) {
    ctx.fillStyle = it.kind === 'energy' ? WHITE : '#b8b8b4';
    ctx.fillRect(it.x - 5, 163, 10, 10);
    ctx.strokeRect(it.x - 5, 163, 10, 10);
    if (it.kind === 'energy') {
      ctx.fillStyle = INK;
      ctx.fillRect(it.x - 1, 165, 2, 6);
      ctx.fillRect(it.x - 3, 167, 6, 2);
    }
  }

  // Articulated 2-Bone Sorting Mechanical Arm
  const baseX = 292;
  const baseY = 170;
  const gx = state.airlock.armGrabX;
  const gy = state.airlock.armGrabY;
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

  // Central Top Electromagnetic Grapple Crane (strictly points UPWARD into sky; NEVER stabs down into Deck 0!)
  const craneX = SPINE_CX;
  const craneY = TOP_CROWN_Y - 6;
  ctx.fillStyle = '#dcdcd7';
  ctx.fillRect(SPINE_X + 6, craneY - 14, SPINE_W - 12, 20);
  ctx.strokeRect(SPINE_X + 6, craneY - 14, SPINE_W - 12, 20);

  let boomTipX = craneX + 38;
  let boomTipY = craneY - 52;
  const pod = state.driftingPod;
  if (pod && pod.state !== 'pushing') {
    const dx = pod.x - craneX;
    // Clamp dy strictly upward (<= -26) so boom NEVER dips down into conveyor or Deck 0 ceiling!
    const dy = Math.min(-26, pod.y - (craneY - 10));
    const len = Math.max(1, Math.hypot(dx, dy));
    boomTipX = craneX + (dx / len) * 56;
    boomTipY = (craneY - 10) + (dy / len) * 56;
  }
  drawLine(ctx, craneX, craneY - 10, boomTipX, boomTipY, 6, INK);
  drawLine(ctx, craneX, craneY - 10, boomTipX, boomTipY, 3.2, '#e8e8e3');
  ctx.fillStyle = WHITE;
  ctx.beginPath();
  ctx.arc(boomTipX, boomTipY, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (pod && (pod.state === 'ad_sim' || pod.state === 'reeling')) {
    drawLine(ctx, boomTipX - 2, boomTipY, pod.x - 10, pod.y, 1.6, WHITE);
    drawLine(ctx, boomTipX + 2, boomTipY, pod.x + 10, pod.y, 1.6, WHITE);
  } else {
    drawLine(ctx, boomTipX, boomTipY + 4, boomTipX, boomTipY + 17, 1.4, '#cfcfcb');
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(boomTipX - 8, boomTipY + 24);
    ctx.lineTo(boomTipX - 5, boomTipY + 17);
    ctx.lineTo(boomTipX + 5, boomTipY + 17);
    ctx.lineTo(boomTipX + 8, boomTipY + 24);
    ctx.stroke();
  }

  ctx.restore();
}

// ---- 8. Drifting Exotic Pod + Pusher Spacesuit Cat Squad ----
function drawDriftingPod(ctx, state) {
  const pod = state.driftingPod;
  if (!pod) return;

  ctx.save();
  ctx.translate(Math.round(pod.x), Math.round(pod.y));
  // Smooth transit scale across BOTH reeling (1.0 -> 0.62) and pushing (0.62 -> 1.0) — zero scale pop or edge clip!
  let transitScale = 1;
  if (pod.state === 'reeling') {
    const ease = 1 - Math.pow(1 - pod.reelT, 3);
    transitScale = 1 - 0.38 * ease;
  } else if (pod.state === 'pushing') {
    if (pod.pushT < 0.72) {
      transitScale = 0.62;
    } else {
      const sub = (pod.pushT - 0.72) / 0.28;
      const se = 1 - Math.pow(1 - sub, 3);
      transitScale = 0.62 + 0.38 * se;
    }
  }
  ctx.scale(transitScale, transitScale);

  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 1.2;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(0, 0, 31 + Math.sin(state.time * 5) * 2, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = '#e8e8e3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  if (pod.template.shell === 'sphere') {
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-26, -18, 52, 36, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = WHITE;
    ctx.beginPath();
    ctx.roundRect(-20, -12, 40, 24, 7);
    ctx.fill();
    ctx.stroke();
  }

  drawChibiCat(ctx, {
    x: 0, y: 10, dir: 1, mode: 'idle', anim: state.time * 2,
    ear: 'pointy', fur: 'white', hat: pod.template.catHat, expr: 'happy',
  }, 0.9);

  if (pod.state === 'pushing' && pod.pushCats) {
    for (const pc of pod.pushCats) {
      drawChibiCat(ctx, {
        x: pc.ox + Math.sin(state.time * 4 + pc.phase) * 2,
        y: pc.oy + Math.cos(state.time * 4 + pc.phase) * 2,
        dir: pc.ox < 0 ? 1 : -1,
        isEva: true, mode: 'idle', anim: state.time * 2 + pc.phase,
        ear: 'pointy', fur: 'white', hat: 'helmet', expr: 'focus',
      }, 0.85);
    }
  }

  ctx.restore();
}

// ---- 9. Deep Space Items, Tether Cable & Particles ----
function drawSpaceAndParticles(ctx, state) {
  for (const it of state.spaceItems) {
    ctx.save();
    ctx.translate(Math.round(it.x), Math.round(it.y));
    ctx.rotate(it.rot);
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

  for (const pl of state.pullLines) {
    ctx.save();
    ctx.strokeStyle = `rgba(255,255,255,${pl.life * 4})`;
    ctx.lineWidth = 1.6;
    ctx.setLineDash([3, 3]);
    drawLine(ctx, pl.x1, pl.y1, pl.x2, pl.y2, 1.6, WHITE);
    ctx.restore();
  }

  for (const c of state.cats) {
    if (!c.isEva) continue;
    ctx.save();
    ctx.strokeStyle = '#d8d8d4';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(c.tetherAnchorX, c.tetherAnchorY);
    const midX = (c.tetherAnchorX + c.x) * 0.5 - 12;
    const midY = (c.tetherAnchorY + c.y) * 0.5 + 16;
    ctx.quadraticCurveTo(midX, midY, c.x - 5, c.y - 6);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of state.particles) {
    const a = Math.max(0, p.life / p.maxLife);
    ctx.save();
    if (p.kind === 'mist') {
      ctx.fillStyle = `rgba(246, 246, 244, ${a * 0.85})`;
      ctx.strokeStyle = `rgba(17, 17, 20, ${a * 0.7})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(p.x, p.y, (p.r || 4) * (1.25 - a * 0.3), 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (p.kind === 'spark') {
      ctx.fillStyle = WHITE;
      ctx.fillRect(p.x - 1, p.y - 1, 2.5, 2.5);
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

// ---- 10. Minimal Crisp HUD ----
export function getInterceptButtonRect(state) {
  if (!state.driftingPod || state.driftingPod.state !== 'drifting') return null;
  return { x: SPINE_CX - 66, y: 10, w: 132, h: 30 };
}

function drawHUD(ctx, state) {
  ctx.save();

  ctx.fillStyle = 'rgba(13, 13, 16, 0.84)';
  ctx.strokeStyle = '#d8d8d4';
  ctx.lineWidth = 1.2;
  ctx.fillRect(8, 8, 98, 40);
  ctx.strokeRect(8, 8, 98, 40);
  ctx.fillStyle = WHITE;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`✦ ${state.energy}   ▣ ${state.steel}`, 15, 24);
  ctx.fillStyle = '#b4b4bc';
  ctx.font = '10px sans-serif';
  ctx.fillText(`亮舱 ${state.totalLitRooms} · 猫 ${state.cats.length}`, 15, 40);

  const rx = W - 102;
  ctx.fillStyle = 'rgba(13, 13, 16, 0.84)';
  ctx.strokeStyle = state.crisis && state.crisis.kind === 'frost' ? WHITE : '#8a8a92';
  ctx.fillRect(rx, 8, 94, 24);
  ctx.strokeRect(rx, 8, 94, 24);
  ctx.fillStyle = '#b4b4bc';
  ctx.font = '10px sans-serif';
  ctx.fillText('炉温', rx + 6, 23);
  ctx.fillStyle = '#26262e';
  ctx.fillRect(rx + 32, 15, 54, 9);
  ctx.fillStyle = WHITE;
  ctx.fillRect(rx + 33, 16, Math.round(52 * state.reactorFuel), 7);

  // Unique Single Ad-Slot Banner with clean non-truncated shortTitle!
  const btn = getInterceptButtonRect(state);
  if (btn) {
    const pulse = Math.sin(state.time * 7) > 0;
    ctx.fillStyle = pulse ? WHITE : '#18181e';
    ctx.strokeStyle = WHITE;
    ctx.lineWidth = 1.8;
    ctx.fillRect(btn.x, btn.y, btn.w, btn.h);
    ctx.strokeRect(btn.x, btn.y, btn.w, btn.h);
    ctx.fillStyle = pulse ? INK : WHITE;
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`▶ 电磁截留 · ${state.driftingPod.template.shortTitle}`, btn.x + btn.w / 2, btn.y + 19);
  }

  if (state.crisis && state.crisis.kind === 'frost') {
    ctx.strokeStyle = 'rgba(246, 246, 244, 0.55)';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }

  // Compact transient whisper pill placed neatly above bottom dock (auto-fades quickly so lower decks stay visible!)
  if (state.notice && state.notice.timer > 0) {
    const alpha = Math.min(1, state.notice.timer);
    const barW = W - 16;
    ctx.fillStyle = `rgba(14, 14, 18, ${alpha * 0.86})`;
    ctx.strokeStyle = `rgba(220, 220, 216, ${alpha * 0.78})`;
    ctx.lineWidth = 1;
    ctx.fillRect(8, H - 58, barW, 22);
    ctx.strokeRect(8, H - 58, barW, 22);
    ctx.fillStyle = `rgba(246, 246, 244, ${alpha})`;
    ctx.font = '10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(state.notice.text, W / 2, H - 43);
  }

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

export function renderFrame(ctx, state) {
  ensurePatterns(ctx);

  ctx.fillStyle = '#0b0b0e';
  ctx.fillRect(0, 0, W, H);

  for (const st of state.stars) {
    const sy = ((st.y - state.camY * 0.25) % H + H) % H;
    const tw = 0.45 + 0.55 * Math.sin(state.time * 1.8 + st.phase);
    ctx.fillStyle = `rgba(246, 246, 244, ${tw.toFixed(2)})`;
    ctx.fillRect(st.x, sy, st.size, st.size);
  }

  ctx.save();
  const sx = state.shake > 0 ? (state.rng() - 0.5) * state.shake : 0;
  const sy = state.shake > 0 ? (state.rng() - 0.5) * state.shake : 0;
  ctx.translate(sx, Math.round(-state.camY + sy));

  for (const d of state.decks) {
    if (d.left) drawRoom(ctx, state, d.index, 'left', d.left);
    if (d.right) drawRoom(ctx, state, d.index, 'right', d.right);
  }

  drawCentralSpine(ctx, state);
  drawTopCrown(ctx, state);
  drawDriftingPod(ctx, state);
  drawSpaceAndParticles(ctx, state);

  for (const cat of state.cats) {
    // Clip floating sphere cats strictly inside their glass sphere interior so hats NEVER poke out!
    const d = !cat.isEva ? state.decks[cat.deck] : null;
    const rm = d && d[cat.side];
    if (rm && rm.shell === 'sphere' && cat.mode === 'float_sphere') {
      ctx.save();
      traceShellPath(ctx, rm, getRoomRect(cat.deck, cat.side, rm), cat.side, 5);
      ctx.clip();
      drawChibiCat(ctx, cat);
      ctx.restore();
    } else {
      drawChibiCat(ctx, cat);
    }
  }

  ctx.restore();

  drawHUD(ctx, state);
}
