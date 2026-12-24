// @ts-check
// Starship Cat City v4 — Main Loop, Conflict-Free Single-Thumb Router, Micro-SFX & Persistence

import * as sim from './sim.js';
import { renderFrame, getUiHitRegions } from './render.js';
import { assetsLoader } from './assets_loader.js';
import * as storage from './storage.js';

const {
  W, H, SPINE_X, SPINE_RIGHT, TOP_CROWN_Y, DECK_H,
  createInitialState, stepSimulation, getMaxCamY,
} = sim;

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
  const beep = (freq, dur, type = 'triangle', vol = 0.055, slideTo = null) => {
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
    pickup()  { beep(480, 0.07, 'sine', 0.05, 760); },
    drop()    { beep(620, 0.08, 'triangle', 0.05, 420); },
    rushWin() {
      beep(660, 0.08, 'triangle', 0.055, 880);
      setTimeout(() => beep(990, 0.12, 'triangle', 0.06, 1320), 75);
    },
    rushFail() {
      beep(240, 0.16, 'sawtooth', 0.06, 92);
      setTimeout(() => beep(140, 0.2, 'square', 0.05, 70), 90);
    },
    synergy() {
      beep(587, 0.08, 'sine', 0.055);
      setTimeout(() => beep(880, 0.09, 'sine', 0.055), 80);
      setTimeout(() => beep(1174, 0.15, 'sine', 0.06), 160);
    },
    lightup() {
      beep(520, 0.07, 'triangle', 0.055);
      setTimeout(() => beep(660, 0.07, 'triangle', 0.055), 80);
      setTimeout(() => beep(880, 0.12, 'triangle', 0.06), 165);
    },
  };
}

// ---- Boot Simulation State (with safe localStorage restore) ----
const canvas = /** @type {HTMLCanvasElement} */ (document.getElementById('game'));
const ctx = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
const sfx = createSfx();

function initGameState() {
  const st = createInitialState(2026, { loadSaved: true });
  st.sfx = sfx;
  return st;
}

let state = initGameState();
assetsLoader.start();

// Throttled persistence helper (guards against stale re-save after clear/reset!)
let lastSaveAt = 0;
let skipUnloadSave = false;
function persistNow(force = false) {
  const now = performance.now();
  if (!force && now - lastSaveAt < 1800) return;
  lastSaveAt = now;
  skipUnloadSave = false;
  try {
    if (typeof storage.saveState === 'function') {
      storage.saveState(state);
    }
  } catch (_) {}
}

function resizeCanvas() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(W * dpr);
  canvas.height = Math.round(H * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
resizeCanvas();
window.addEventListener('resize', resizeCanvas);

// ---- Coordinate Helpers ----
function toLogic(clientX, clientY) {
  const r = canvas.getBoundingClientRect();
  return {
    sx: ((clientX - r.left) / r.width) * W,
    sy: ((clientY - r.top) / r.height) * H,
  };
}

function hitRect(px, py, rect) {
  return !!rect && px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function findCatAt(wx, wy) {
  if (!Array.isArray(state.cats)) return null;
  let best = null;
  let bestDist = 18;
  for (const cat of state.cats) {
    if (cat.isEva && state.eva && state.eva.phase === 'scavenging') continue;
    const dist = Math.hypot(wx - cat.x, wy - (cat.y - 12));
    if (dist < bestDist) {
      bestDist = dist;
      best = cat;
    }
  }
  return best;
}

function showNotice(text, duration = 2.6) {
  state.notice = { text, timer: duration };
}

function syncCanvasClasses() {
  canvas.classList.toggle('dragging-cat', !!state.draggedCatId);
  canvas.classList.toggle('build-mode', !!state.buildMode);
}

// ---- Conflict-Free Single-Thumb Pointer Router ----
let pointer = {
  active: false,
  id: -1,
  startSx: 0,
  startSy: 0,
  lastSy: 0,
  moved: 0,
  mode: 'pending', // pending | drag_cat | scroll | space_swipe | build_drag
  candidateCatId: null,
  holdTimer: null,
  buildStartSlot: null,
};

function clearHoldTimer() {
  if (pointer.holdTimer !== null) {
    clearTimeout(pointer.holdTimer);
    pointer.holdTimer = null;
  }
}

function safeCapture(id) {
  try { canvas.setPointerCapture(id); } catch (_) {}
}

function beginCatDrag(catId, wx, wy) {
  clearHoldTimer();
  const ok = sim.pickUpCat(state, catId);
  if (!ok) return false;
  sim.moveDraggedCat(state, wx, wy);
  pointer.mode = 'drag_cat';
  syncCanvasClasses();
  return true;
}

canvas.addEventListener('pointerdown', (e) => {
  if (pointer.active) return;

  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;
  const regions = getUiHitRegions(state);

  state.camVy = 0;

  // ---- PRIORITY 1: Top Wrench Toggle, Ad Banner, 1-Tap EVA Relaunch, Per-Room Rush Button ----
  if (hitRect(sx, sy, regions.buildToggleBtn)) {
    sim.toggleBuildMode(state);
    syncCanvasClasses();
    persistNow(true);
    return;
  }

  if (!state.buildMode && regions.adAcceptBtn && hitRect(sx, sy, regions.adAcceptBtn)) {
    sim.acceptAdOffer(state);
    persistNow(true);
    return;
  }

  if (!state.buildMode && regions.adDismissBtn && hitRect(sx, sy, regions.adDismissBtn)) {
    sim.dismissAdOffer(state);
    persistNow(true);
    return;
  }

  if (!state.buildMode && regions.evaRelaunchBtn && hitRect(wx, wy, regions.evaRelaunchBtn)) {
    sim.relaunchEva(state);
    persistNow(true);
    return;
  }

  if (!state.buildMode) {
    for (const rb of regions.rushButtons) {
      if (hitRect(wx, wy, rb)) {
        if (typeof sim.triggerRoomRush === 'function') {
          sim.triggerRoomRush(state, rb.deck, rb.side);
        }
        persistNow(true);
        return;
      }
    }
  }

  // Start tracking gesture
  pointer.active = true;
  pointer.id = e.pointerId;
  pointer.startSx = sx;
  pointer.startSy = sy;
  pointer.lastSy = sy;
  pointer.moved = 0;
  pointer.mode = 'pending';
  pointer.candidateCatId = null;
  pointer.buildStartSlot = null;
  clearHoldTimer();
  safeCapture(e.pointerId);

  // ---- PRIORITY 2: Isolated Wrench / Renovation Mode ----
  if (state.buildMode) {
    for (const r of regions.rooms) {
      if (hitRect(wx, wy, r)) {
        pointer.buildStartSlot = r;
        break;
      }
    }
    return;
  }

  // ---- PRIORITY 3: Pinch-drag any cat by the scruff (hold >= 170ms OR clear horizontal pick; fast vertical swipe scrolls!) ----
  const hitCat = findCatAt(wx, wy);
  if (hitCat) {
    pointer.candidateCatId = hitCat.id;
    pointer.holdTimer = setTimeout(() => {
      if (pointer.active && pointer.mode === 'pending' && pointer.candidateCatId === hitCat.id && pointer.moved <= 7) {
        beginCatDrag(hitCat.id, pointer.startSx, pointer.startSy + state.camY);
      }
    }, 170);
  }
});

canvas.addEventListener('pointermove', (e) => {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;

  if (pointer.mode === 'drag_cat') {
    if (typeof sim.moveDraggedCat === 'function') {
      sim.moveDraggedCat(state, wx, wy);
    } else {
      const c = state.cats.find((x) => x.id === state.draggedCatId);
      if (c) { c.x = wx; c.y = wy; }
    }
    return;
  }

  const dx = sx - pointer.startSx;
  const dy = sy - pointer.startSy;
  pointer.moved = Math.max(pointer.moved, Math.hypot(dx, dy));

  // In Build Mode: allow dragging a lit standard base room horizontally OR vertically onto another lit standard base room;
  // dragging from spine/dark/exotic/space scrolls smoothly!
  if (state.buildMode && pointer.mode === 'pending' && pointer.moved > 10) {
    const startSlot = pointer.buildStartSlot;
    if (startSlot && startSlot.lit && !startSlot.isExotic) {
      pointer.mode = 'build_drag';
      state.selectedSwapSlot = { deck: startSlot.deck, side: startSlot.side };
    } else {
      pointer.mode = 'scroll';
    }
  } else if (!state.buildMode && pointer.mode === 'pending' && pointer.moved > 7) {
    // Fast vertical swipe before 170ms hold threshold MUST route to smooth scroll (never hijack into cat grab!)
    if (Math.abs(dy) > Math.abs(dx) * 1.1) {
      clearHoldTimer();
      pointer.candidateCatId = null;
      const inUpperSpace = pointer.startSy + state.camY < TOP_CROWN_Y - 14;
      const pullingDownAtTop = state.camY <= 1 && dy > 0;
      if (inUpperSpace && pullingDownAtTop) {
        pointer.mode = 'space_swipe';
        if (typeof sim.pullSpaceItemsAlong === 'function') {
          sim.pullSpaceItemsAlong(state, pointer.startSx, pointer.startSy + state.camY, 38);
        }
      } else {
        pointer.mode = 'scroll';
      }
    } else if (pointer.candidateCatId) {
      // Deliberate horizontal/sideways pick directly on a cat -> pinch-drag cat!
      if (beginCatDrag(pointer.candidateCatId, wx, wy)) {
        return;
      }
    } else {
      clearHoldTimer();
      const inUpperSpace = pointer.startSy + state.camY < TOP_CROWN_Y - 14;
      if (inUpperSpace) {
        pointer.mode = 'space_swipe';
        if (typeof sim.pullSpaceItemsAlong === 'function') {
          sim.pullSpaceItemsAlong(state, pointer.startSx, pointer.startSy + state.camY, 38);
        }
      } else {
        pointer.mode = 'scroll';
      }
    }
  }

  if (pointer.mode === 'space_swipe') {
    if (typeof sim.pullSpaceItemsAlong === 'function') {
      sim.pullSpaceItemsAlong(state, wx, wy, 38);
    }
  } else if (pointer.mode === 'scroll') {
    const stepY = pointer.lastSy - sy;
    state.camY = Math.max(0, Math.min(getMaxCamY(state), state.camY + stepY));
    state.camVy = stepY * 22;
  }

  pointer.lastSy = sy;
});

function handleBuildRoomInteraction(slot) {
  if (!slot) return;
  if (typeof sim.selectSwapSlot === 'function') {
    const res = sim.selectSwapSlot(state, slot.deck, slot.side);
    if (res && res.ok && res.action === 'swapped') {
      persistNow(true);
    }
  }
}

function endPointer(e) {
  if (!pointer.active || e.pointerId !== pointer.id) return;
  clearHoldTimer();

  const { sx, sy } = toLogic(e.clientX, e.clientY);
  const wx = sx;
  const wy = sy + state.camY;
  const regions = getUiHitRegions(state);

  if (pointer.mode === 'drag_cat') {
    sim.dropDraggedCat(state, wx, wy);
    syncCanvasClasses();
    persistNow(true);
  } else if (pointer.mode === 'build_drag') {
    const target = regions.rooms.find((r) => hitRect(wx, wy, r));
    if (target && state.selectedSwapSlot &&
        (target.deck !== state.selectedSwapSlot.deck || target.side !== state.selectedSwapSlot.side)) {
      handleBuildRoomInteraction(target);
    }
  } else if (pointer.mode === 'pending' && pointer.moved <= 9) {
    // Clean tap
    if (state.buildMode) {
      const hitRoom = regions.rooms.find((r) => hitRect(wx, wy, r));
      if (hitRoom) handleBuildRoomInteraction(hitRoom);
    } else {
      // Check direct tap on floating blindbox / drifting exotic pod in upper space
      if (state.adOffer && regions.heavyHaulEntity && hitRect(wx, wy, regions.heavyHaulEntity)) {
        if (typeof sim.acceptAdOffer === 'function') sim.acceptAdOffer(state);
        persistNow(true);
      } else if (wx >= SPINE_X - 4 && wx <= SPINE_RIGHT + 4 && wy >= TOP_CROWN_Y) {
        // Priority 4: Tap central spine -> turbo-call elevator
        const deckIdx = Math.floor((wy - TOP_CROWN_Y) / DECK_H);
        if (deckIdx >= 0 && deckIdx < state.decks.length) {
          sim.callElevatorToDeck(state, deckIdx);
        }
      } else if (wy >= TOP_CROWN_Y) {
        // Tap dark room -> power up; tap lit room -> gently summon elevator
        const hitRoom = regions.rooms.find((r) => hitRect(wx, wy, r));
        if (hitRoom) {
          if (!hitRoom.lit && typeof sim.lightUpDarkRoom === 'function') {
            const litOk = sim.lightUpDarkRoom(state, hitRoom.deck, hitRoom.side);
            if (litOk !== false) persistNow(true);
          } else if (typeof sim.callElevatorToDeck === 'function') {
            sim.callElevatorToDeck(state, hitRoom.deck);
          }
        }
      } else if (typeof sim.pullSpaceItemsAlong === 'function') {
        // Tap in upper space -> magnet pull nearby floating item
        sim.pullSpaceItemsAlong(state, wx, wy, 42);
      }
    }
  }

  pointer.active = false;
  pointer.mode = 'pending';
  pointer.candidateCatId = null;
  pointer.buildStartSlot = null;
}

canvas.addEventListener('pointerup', endPointer);
canvas.addEventListener('pointercancel', endPointer);

// Desktop mouse wheel support for smooth vertical inspection
canvas.addEventListener('wheel', (e) => {
  e.preventDefault();
  state.camY = Math.max(0, Math.min(getMaxCamY(state), state.camY + e.deltaY * 0.45));
}, { passive: false });

// ---- Collapsible Bottom-Right Review / QA Dock ----
const dock = document.getElementById('review-dock');
const btnDockToggle = document.getElementById('btn-dock-toggle');
btnDockToggle?.addEventListener('click', () => {
  const collapsed = dock?.classList.toggle('collapsed');
  btnDockToggle.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
  btnDockToggle.textContent = collapsed ? '≡ 演练' : '× 收起';
  sfx.clack();
});

let nextHaulToggle = 'blindbox';
document.getElementById('btn-heavy-haul')?.addEventListener('click', () => {
  if (typeof sim.spawnHeavyHaul === 'function') {
    sim.spawnHeavyHaul(state, nextHaulToggle);
    nextHaulToggle = nextHaulToggle === 'blindbox' ? 'exotic_pod' : 'blindbox';
    persistNow(true);
  }
});

document.getElementById('btn-fast-eva')?.addEventListener('click', () => {
  if (typeof sim.fastForwardEva === 'function') {
    sim.fastForwardEva(state, 35);
    sfx.zip();
    persistNow(true);
  }
});

const btnSfx = document.getElementById('btn-sfx');
btnSfx?.addEventListener('click', () => {
  const on = sfx.toggle();
  btnSfx.textContent = on ? '音效:开' : '音效:关';
  btnSfx.classList.toggle('active', !on);
});

document.getElementById('btn-reset-save')?.addEventListener('click', () => {
  skipUnloadSave = true;
  state = typeof sim.resetState === 'function' ? sim.resetState(2026) : createInitialState(2026);
  state.sfx = sfx;
  syncCanvasClasses();
  sfx.clack();
  showNotice('存档已重置，欢迎重新点亮太空猫城！', 2.4);
});

// ---- Read-Only Inspection Handle (ZERO cheat-win helpers!) ----
window.__CAT_STATION_V4__ = Object.freeze({
  getState: () => state,
  getAssetsStatus: () => assetsLoader.getStatus(),
  getUiHitRegions: () => getUiHitRegions(state),
  getStateSummary: () => ({
    time: state.time,
    camY: state.camY,
    energy: state.energy,
    parts: state.parts,
    steel: state.steel,
    totalLitRooms: state.totalLitRooms,
    catCount: state.cats ? state.cats.length : 0,
    buildMode: !!state.buildMode,
    draggedCatId: state.draggedCatId || null,
    eva: state.eva ? { ...state.eva } : null,
    adOffer: state.adOffer ? { kind: state.adOffer.kind, deck: state.adOffer.deck, side: state.adOffer.side } : null,
    activeSynergies: Array.isArray(state.activeSynergies) ? state.activeSynergies.map((s) => s.id || s.name) : [],
    discoveredSynergies: Array.isArray(state.discoveredSynergies)
      ? [...state.discoveredSynergies]
      : (state.discoveredSynergies instanceof Set ? [...state.discoveredSynergies] : []),
    assets: assetsLoader.getStatus(),
  }),
  worldToClient: (wx, wy) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + (wx / W) * r.width,
      y: r.top + ((wy - state.camY) / H) * r.height,
    };
  },
  screenToClient: (sx, sy) => {
    const r = canvas.getBoundingClientRect();
    return {
      x: r.left + (sx / W) * r.width,
      y: r.top + (sy / H) * r.height,
    };
  },
});

// ---- Fixed 60fps Simulation & Render Loop ----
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
  renderFrame(ctx, state, assetsLoader);
  requestAnimationFrame(tick);
}

renderFrame(ctx, state, assetsLoader);
requestAnimationFrame(tick);

window.addEventListener('beforeunload', () => {
  if (skipUnloadSave) return;
  try {
    // Never overwrite cleared localStorage with stale memory on reload!
    if (window.localStorage && window.localStorage.getItem('starship_cat_city_v4') === null) {
      return;
    }
  } catch (_) {}
  persistNow(true);
});
