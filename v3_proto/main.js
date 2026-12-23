// @ts-check
// Central-Spine Deep-Space Cat Station — Main Loop, Conflict-Free Single-Thumb Controls & Micro-SFX

import {
  W, H, SPINE_X, SPINE_RIGHT, TOP_CROWN_Y, DECK_H,
  createInitialState, stepSimulation, getMaxCamY, getRoomRect,
  pullSpaceItemsAlong, callElevatorToDeck, lightUpDarkRoom,
  triggerGrappleIntercept, spawnDriftingExoticPod, triggerCrisis,
} from './sim.js';
import { renderFrame, getInterceptButtonRect } from './render.js';

// ---- Lightweight Zero-Dependency Mechanical Watch WebAudio SFX ----
function createSfx() {
  let ctx = null;
  let enabled = true;
  const ensure = () => {
    if (!enabled) return null;
    if (!ctx && (window.AudioContext || window.webkitAudioContext)) {
      const AC = window.AudioContext || window.webkitAudioContext;
      ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  };
  const beep = (freq, dur, type = 'triangle', vol = 0.06, slideTo = null) => {
    const c = ensure();
    if (!c) return;
    const now = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, now);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + dur);
    o.connect(g);
    g.connect(c.destination);
    o.start(now);
    o.stop(now + dur);
  };
  return {
    toggle() { enabled = !enabled; return enabled; },
    isEnabled() { return enabled; },
    zip()     { beep(520, 0.09, 'sine', 0.05, 880); },
    airlock() { beep(190, 0.12, 'sawtooth', 0.03, 95); },
    clack()   { beep(340, 0.04, 'square', 0.03, 210); },
    ding()    { beep(880, 0.14, 'sine', 0.055, 1180); },
    bump()    { beep(140, 0.08, 'square', 0.04, 100); },
    ping()    { beep(720, 0.18, 'sine', 0.05, 960); },
    lock()    { beep(420, 0.14, 'triangle', 0.06, 680); },
    clank()   { beep(180, 0.16, 'square', 0.06, 85); },
    impact()  { beep(130, 0.24, 'sawtooth', 0.07, 52); },
    alarm()   { beep(620, 0.16, 'square', 0.045, 440); },
    lightup() {
      beep(520, 0.07, 'triangle', 0.055);
      setTimeout(() => beep(660, 0.07, 'triangle', 0.055), 80);
      setTimeout(() => beep(880, 0.12, 'triangle', 0.06), 165);
    },
  };
}

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const state = createInitialState(2026);
const sfx = createSfx();
state.sfx = sfx;

// Expose clean read/test handle for headless verification
window.__CAT_STATION_V3__ = {
  state,
  spawnPod: () => spawnDriftingExoticPod(state, true),
  interceptPod: () => triggerGrappleIntercept(state),
  triggerBreach: () => triggerCrisis(state, 'breach'),
  triggerFrost: () => triggerCrisis(state, 'frost'),
  lightRoom: (d, s) => lightUpDarkRoom(state, d, s),
  callElevator: (d) => callElevatorToDeck(state, d),
  scrollTo: (y) => { state.camY = Math.max(0, Math.min(getMaxCamY(state), y)); },
  stepFrames: (n) => { for (let i = 0; i < n; i++) stepSimulation(state, 1 / 60); renderFrame(ctx, state); },
};

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ---- Conflict-Free Single-Thumb Input Router ----
// Design rule from TASTE.md:
//   - Vertical drag anywhere on station body = smooth vertical scroll (NEVER conflicts with elevator!)
//   - Tap on central spine = summon elevator with turbo boost to that floor!
//   - Short swipe in upper outer space = magnet-pull drifting energy/steel into airlock!
//   - Press & hold directly on a hull breach = emergency seal!
//   - Tap on a dark chamber = route power & light it up step by step!
//   - Tap on top intercept banner or drifting exotic pod = activate unique Electromagnetic Grapple!

function toLogic(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    sx: ((clientX - r.left) / r.width) * W,
    sy: ((clientY - r.top) / r.height) * H,
  };
}

let pointer = {
  active: false,
  id: -1,
  startSx: 0,
  startSy: 0,
  lastSy: 0,
  moved: 0,
  mode: 'pending', // pending | scroll | space_swipe | hold_breach
  breachRoom: null,
};

function findBreachAt(wx, wy) {
  for (const d of state.decks) {
    for (const s of ['left', 'right']) {
      const rm = d[s];
      if (rm && rm.breach) {
        const dist = Math.hypot(wx - rm.breach.x, wy - rm.breach.y);
        if (dist <= 30) return rm;
      }
    }
  }
  return null;
}

function safeCapture(id) {
  try { canvas.setPointerCapture(id); } catch (_) {}
}

canvas.addEventListener('pointerdown', (e) => {
  // Guard multi-touch so a second finger never leaks breach.holding = true!
  if (pointer.active) return;

  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;

  pointer.active = true;
  pointer.id = e.pointerId;
  pointer.startSx = sx;
  pointer.startSy = sy;
  pointer.lastSy = sy;
  pointer.moved = 0;
  pointer.mode = 'pending';
  pointer.breachRoom = null;
  state.camVy = 0;

  // 1) Check unique top intercept banner first
  const btn = getInterceptButtonRect(state);
  if (btn && sx >= btn.x && sx <= btn.x + btn.w && sy >= btn.y && sy <= btn.y + btn.h) {
    triggerGrappleIntercept(state);
    pointer.active = false;
    return;
  }

  // 2) Check press-and-hold hull breach
  const brRoom = findBreachAt(wx, wy);
  if (brRoom) {
    pointer.mode = 'hold_breach';
    pointer.breachRoom = brRoom;
    brRoom.breach.holding = true;
    safeCapture(e.pointerId);
    return;
  }

  // 3) Check direct tap on drifting exotic pod in upper space
  if (state.driftingPod && state.driftingPod.state === 'drifting') {
    if (Math.hypot(wx - state.driftingPod.x, wy - state.driftingPod.y) <= 34) {
      triggerGrappleIntercept(state);
      pointer.active = false;
      return;
    }
  }

  // Do NOT pre-lock space_swipe on pointerdown so vertical scroll works everywhere seamlessly!
  safeCapture(e.pointerId);
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;

  if (pointer.mode === 'hold_breach') {
    if (pointer.breachRoom && pointer.breachRoom.breach) {
      const dist = Math.hypot(wx - pointer.breachRoom.breach.x, wy - pointer.breachRoom.breach.y);
      pointer.breachRoom.breach.holding = dist <= 40;
    }
    return;
  }

  const dx = sx - pointer.startSx;
  const dy = sy - pointer.startSy;
  pointer.moved = Math.max(pointer.moved, Math.hypot(dx, dy));

  if (pointer.mode === 'pending' && pointer.moved > 7) {
    // Upper outer space swipe = magnet-pull space loot (including downward drag toward airlock when already at top!)
    const inUpperSpace = pointer.startSy + state.camY < TOP_CROWN_Y - 14;
    const pullingDownAtTop = state.camY <= 1 && dy > 0;
    if (inUpperSpace && (Math.abs(dx) >= Math.abs(dy) * 0.75 || pullingDownAtTop)) {
      pointer.mode = 'space_swipe';
      pullSpaceItemsAlong(state, pointer.startSx, pointer.startSy + state.camY, 38);
    } else {
      pointer.mode = 'scroll';
    }
  }

  if (pointer.mode === 'space_swipe') {
    pullSpaceItemsAlong(state, wx, wy, 38);
  } else if (pointer.mode === 'scroll') {
    const stepY = pointer.lastSy - sy;
    state.camY = Math.max(0, Math.min(getMaxCamY(state), state.camY + stepY));
    state.camVy = stepY * 24;
  }
  pointer.lastSy = sy;
});

function endPointer(e) {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;

  if (pointer.breachRoom && pointer.breachRoom.breach) {
    pointer.breachRoom.breach.holding = false;
  }

  // Clean tap (zero drag conflict!)
  if (pointer.mode === 'pending' && pointer.moved <= 9) {
    // A) Tap on central elevator spine -> summon elevator with turbo boost to tapped deck!
    if (wx >= SPINE_X - 4 && wx <= SPINE_RIGHT + 4 && wy >= TOP_CROWN_Y) {
      const deckIdx = Math.floor((wy - TOP_CROWN_Y) / DECK_H);
      if (deckIdx >= 0 && deckIdx < state.decks.length) {
        callElevatorToDeck(state, deckIdx);
      }
    } else if (wy >= TOP_CROWN_Y) {
      // B) Tap on a dark chamber -> route power & light it up step by step!
      const deckIdx = Math.floor((wy - TOP_CROWN_Y) / DECK_H);
      const d = state.decks[deckIdx];
      if (d) {
        for (const side of ['left', 'right']) {
          const rm = d[side];
          if (!rm) continue;
          const rect = getRoomRect(deckIdx, side, rm);
          if (wx >= rect.x && wx <= rect.x + rect.w && wy >= rect.y && wy <= rect.y + rect.h) {
            if (!rm.lit) {
              lightUpDarkRoom(state, deckIdx, side);
            } else {
              // Tapping a lit room calls elevator there gently
              callElevatorToDeck(state, deckIdx);
            }
            break;
          }
        }
      }
    } else {
      // C) Tap in upper space -> pull nearest item
      pullSpaceItemsAlong(state, wx, wy, 42);
    }
  }

  pointer.active = false;
  pointer.mode = 'pending';
  pointer.breachRoom = null;
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// Desktop mouse wheel support for smooth vertical inspection
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.camY = Math.max(0, Math.min(getMaxCamY(state), state.camY + e.deltaY * 0.45));
}, { passive: false });

// Prototype quick-test dock buttons (for effortless immediate review)
document.getElementById('btn-pod')?.addEventListener('click', () => {
  spawnDriftingExoticPod(state, true);
});
document.getElementById('btn-crisis')?.addEventListener('click', () => {
  if (state.crisis) {
    // Finish current crisis and trigger the other one
    for (const d of state.decks) {
      if (d.left?.breach) d.left.breach = null;
      if (d.right?.breach) d.right.breach = null;
    }
    state.crisis = null;
  }
  triggerCrisis(state);
});
const btnSfx = document.getElementById('btn-sfx');
btnSfx?.addEventListener('click', () => {
  const on = sfx.toggle();
  btnSfx.textContent = on ? '音效:开' : '音效:关';
  btnSfx.classList.toggle('active', !on);
});

// Fixed 60fps simulation loop
let lastTs = performance.now();
let acc = 0;
const STEP = 1 / 60;

function tick(ts) {
  const dt = Math.min(0.1, (ts - lastTs) / 1000);
  lastTs = ts;
  acc += dt;
  while (acc >= STEP) {
    stepSimulation(state, STEP);
    acc -= STEP;
  }
  renderFrame(ctx, state);
  requestAnimationFrame(tick);
}

renderFrame(ctx, state);
requestAnimationFrame(tick);
