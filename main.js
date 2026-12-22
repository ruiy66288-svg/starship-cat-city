// @ts-check
// STARSHIP CAT CITY: DEEP-SPACE ARK
// Built with nb3-pixel-scene-craft (NB3 clean-plate + binary-alpha sprite extraction)
// and xikhar/pixelcore (WebGL2 deferred 2D lighting, occluder shadows, GI & monochrome Bayer dither).

import {
  createApp, setFrame, withUrlEnv, bakeScene, Z, PARALLAX,
  buildPalette, registerPalette, clamp, makeRng,
  createUiTheme, panel, uiText, font, FONT_UI, FONT_TINY, FONT_BOLD,
} from './engine/pixelcore.js';
import { SHIP_ASSETS, decodeRle } from './assets/ship_assets.js';

const W = 360, H = 640; // px:size
setFrame(W, H);

// ---- 1. Monochrome Palettes (strictly no pure #000000; neutral ink-black #141414 -> chalk #F4F4F4) ----
const PAL_MONO8 = buildPalette({
  colors: [0x141414, 0x242424, 0x3b3b3b, 0x575757, 0x7a7a7a, 0xa2a2a2, 0xcccccc, 0xf4f4f4],
});
const PAL_1BIT = buildPalette({
  colors: [0x141414, 0xf4f4f4],
});
registerPalette('mono8', PAL_MONO8);
registerPalette('mono1bit', PAL_1BIT);

// Decode 8 binary-alpha sprites extracted by nb3-pixel-scene-craft/scripts/asset_extractor_v2.py
// Pre-compile into horizontal spans for ultra-fast WebGL2 G-buffer instanced rendering!
const SPRITE_TONES = [0, 0x1a1a1a, 0x828282, 0xe4e4e4];
const SPRITES = {};
for (const [name, s] of Object.entries(SHIP_ASSETS.sprites)) {
  const bytes = decodeRle(s.rle, s.w * s.h);
  const spans = [];
  for (let y = 0; y < s.h; y++) {
    let x = 0;
    while (x < s.w) {
      const t = bytes[y * s.w + x];
      if (t === 0) { x++; continue; }
      let len = 1;
      while (x + len < s.w && bytes[y * s.w + x + len] === t) len++;
      spans.push([x, y, len, t]);
      x += len;
    }
  }
  SPRITES[name] = { w: s.w, h: s.h, spans };
}

/** Draw an extracted NB3 sprite into pixelcore's WebGL2 G-buffer batch (receives real 2D lighting!) */
function drawSprite(batch, name, cx, bottomY, opts = {}) {
  const spr = SPRITES[name];
  if (!spr) return;
  const flip = !!opts.flip;
  const z = opts.z ?? Z.ACTOR;
  const emis = opts.emis ?? 0;
  const ox = Math.round(cx - spr.w / 2);
  const oy = Math.round(bottomY - spr.h);
  batch.style({ z, occ: 0, emis, shade: 'round' });
  for (let i = 0; i < spr.spans.length; i++) {
    const [sx, sy, len, t] = spr.spans[i];
    const rx = flip ? ox + (spr.w - sx - len) : ox + sx;
    batch.rect(rx, oy + sy, len, 1, SPRITE_TONES[t]);
  }
}

// ---- 2. Warship Room & Incoming Ship Definitions ----
const DECK_FLOOR_Y = [263, 329, 395, 466];
const ELEV_X = 52;

const ROOMS_DEF = [
  { id: 'gun',     name: 'GUN BAY',   tag: 'DEF', deck: 0, x: 75,  y: 207, w: 114, h: 55, lx: 132, ly: 224, baseCap: 2 },
  { id: 'bridge',  name: 'BRIDGE',    tag: 'NAV', deck: 0, x: 196, y: 207, w: 104, h: 55, lx: 248, ly: 224, baseCap: 2 },
  { id: 'fish',    name: 'FISH BAR',  tag: 'EAT', deck: 1, x: 75,  y: 273, w: 114, h: 55, lx: 132, ly: 288, baseCap: 3 },
  { id: 'wash',    name: 'ZERO-G WASH', tag: 'WSH', deck: 1, x: 196, y: 273, w: 104, h: 55, lx: 258, ly: 294, baseCap: 2 },
  { id: 'catnip',  name: 'CATNIP O2', tag: 'O2',  deck: 2, x: 75,  y: 339, w: 114, h: 55, lx: 120, ly: 356, baseCap: 3 },
  { id: 'bunk',    name: 'BOX BUNK',  tag: 'SLP', deck: 2, x: 196, y: 339, w: 104, h: 55, lx: 248, ly: 356, baseCap: 2 },
  { id: 'reactor', name: 'REACTOR',   tag: 'PWR', deck: 3, x: 75,  y: 405, w: 114, h: 60, lx: 132, ly: 432, baseCap: 2 },
  { id: 'repair',  name: 'REPAIR',    tag: 'FIX', deck: 3, x: 196, y: 405, w: 104, h: 60, lx: 246, ly: 430, baseCap: 2 },
];

const SHIP_TYPES = [
  {
    id: 'miner', title: 'MINER SHIP', sprite: 'shuttle_miner', isRaider: false,
    needs: { fish: 5, wash: 4, repair: 3 }, baseAlloy: 420, visitors: 10,
    tagline: 'NEED FISH + WASH + FIX',
  },
  {
    id: 'lost', title: 'LOST POD', sprite: 'shuttle_miner', isRaider: false,
    needs: { catnip: 5, bunk: 4, fish: 3 }, baseAlloy: 460, visitors: 11,
    tagline: 'NEED O2 + BUNK + FISH',
  },
  {
    id: 'raider', title: 'RAIDER ALERT', sprite: 'shuttle_raider', isRaider: true,
    needs: { gun: 4, bridge: 3, reactor: 4 }, baseAlloy: 560, visitors: 8,
    tagline: 'NEED GUN + NAV + PWR',
  },
];

const MEOW_LINES = ['MEOW!', 'FISH?', 'PURR~', 'WARM!', 'Zzz', 'SO BIG!', 'TUNA!'];

// Normal octant LUT matching bake_assets.py encoding (1..8)
const OCT_NX = [0, -1, -0.71, 0, 0.71, 1, 0.71, 0, -0.71];
const OCT_NY = [0, 0, -0.71, -1, -0.71, 0, 0.71, 1, 0.71];

// ---- 3. Scene Factory ----
const warshipScene = (app) => {
  const rng = makeRng(app.seed || 7);

  // Decode baked ship G-buffer once
  const shipCls = decodeRle(SHIP_ASSETS.ship.cls_rle, W * H);
  const shipNorm = decodeRle(SHIP_ASSETS.ship.norm_rle, W * H);

  // Playable state
  const state = {
    sector: 7,
    alloy: 2640,
    pressure: 68, // Starts at 68% (offline standby feel) so player can immediately test DOCK 0!
    dockCount: 0,
    lightMode: 0, // 0 = MONO 8-step ink-wash, 1 = 1-BIT strict 2-color Bayer dither
    debugMode: 0, // 0 = final, 1 = light, 2 = normal, 3 = occluder
    simWaitMode: false, // false = 2.5s quick ritual, true = 30s Opus 5.5 friction test
    rooms: ROOMS_DEF.map((r) => ({ ...r, lv: 1 })),
    shipIdx: 0,
    // Docking climax state machine
    dockPhase: 'idle', // 'idle' | 'pressurizing' | 'approaching' | 'climax' | 'departing'
    dockTimer: 0,
    dockDuration: 2.5,
    dockMult: 1,
    dockStartY: 96,
    shuttleX: 204,
    shuttleY: 96,
    deckWaveY: -100,
    turretFlash: 0,
    // Elevator & cats
    elevY: 329,
    elevTargetY: 329,
    elevWait: 0,
    cats: [],
    visitors: [],
    bubbles: [],
    sparks: [],
    toast: null,
    selectedRoomId: null,
    hoverRoomId: null,
  };

  function getRoom(id) {
    return state.rooms.find((r) => r.id === id);
  }

  function calcSatisfaction() {
    const sh = SHIP_TYPES[state.shipIdx];
    let met = 0, total = 0;
    for (const [rid, req] of Object.entries(sh.needs)) {
      const rm = getRoom(rid);
      const cap = rm ? rm.baseCap * rm.lv : 0;
      met += Math.min(req, cap);
      total += req;
    }
    const ratio = total > 0 ? met / total : 1;
    const est1x = Math.round(sh.baseAlloy * (0.55 + 0.85 * ratio) + state.rooms.reduce((a, r) => a + (r.lv - 1) * 45, 0));
    return { met, total, est1x, est2x: est1x * 2, sh };
  }

  function initCrew() {
    state.cats = [
      // Deck 1: Gunner & Captain
      { id: 'c_gun', role: 'gunner', sprite: 'cat_walk1', x: 108, y: 263, deck: 0, dir: 1, phase: 0.2, mode: 'idle', tx: 108 },
      { id: 'c_cap', role: 'captain', sprite: 'cat_captain', x: 252, y: 256, deck: 0, dir: -1, phase: 1.1, mode: 'idle', tx: 252 },
      // Deck 2: Chef & Zero-G Bath cat
      { id: 'c_chef', role: 'chef', sprite: 'cat_chef', x: 122, y: 317, deck: 1, dir: 1, phase: 2.0, mode: 'idle', tx: 122 },
      { id: 'c_bath', role: 'bath', sprite: 'cat_eva', x: 267, y: 312, deck: 1, dir: 1, phase: 0.5, mode: 'float', tx: 267 },
      // Deck 2 -> Deck 4 active Elevator Delivery Cat!
      { id: 'c_deliv', role: 'delivery', sprite: 'cat_chef', x: 164, y: 329, deck: 1, dir: -1, phase: 0, mode: 'walk_to_elev', destDeck: 3, tx: ELEV_X },
      // Deck 3: Hydroponic Gardener & Cardboard Box Sleeper
      { id: 'c_gard', role: 'gardener', sprite: 'cat_eva', x: 162, y: 382, deck: 2, dir: -1, phase: 1.7, mode: 'float', tx: 162 },
      { id: 'c_box', role: 'sleeper', sprite: 'cat_walk2', x: 274, y: 381, deck: 2, dir: -1, phase: 3.1, mode: 'nap', tx: 274 },
      // Deck 4: Hamster-Wheel Sprinter & Welder
      { id: 'c_wheel', role: 'sprinter', sprite: 'cat_walk1', x: 176, y: 454, deck: 3, dir: 1, phase: 0, mode: 'wheel', tx: 176 },
      { id: 'c_weld', role: 'welder', sprite: 'cat_welder', x: 238, y: 466, deck: 3, dir: -1, phase: 0.8, mode: 'weld', tx: 238 },
      // Outer Right Hull EVA Cat!
      { id: 'c_eva', role: 'eva', sprite: 'cat_eva', x: 332, y: 320, deck: -1, dir: -1, phase: 0.4, mode: 'eva', tx: 332 },
    ];
  }

  function addBubble(x, y, text, life = 1.6) {
    state.bubbles.push({ x, y, text, life, maxLife: life });
    if (state.bubbles.length > 10) state.bubbles.shift();
  }

  function addSparks(x, y, count = 8, speed = 42) {
    for (let i = 0; i < count; i++) {
      const a = rng() * Math.PI * 2;
      const sp = speed * (0.4 + rng() * 0.8);
      state.sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 12,
        life: 0.25 + rng() * 0.35,
      });
    }
  }

  function playTone(freq, dur = 0.07, gain = 0.08) {
    try {
      const aud = app.audio;
      if (!aud || !aud.enabled) return;
      if (!aud.unlocked) aud.unlock();
      const ctx = aud.context;
      if (!ctx || ctx.state === 'suspended') return;
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = 'square';
      osc.frequency.setValueAtTime(freq, ctx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.35, ctx.currentTime + dur);
      g.gain.setValueAtTime(gain, ctx.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + dur);
    } catch (_) { /* audio optional */ }
  }

  function buildEnv() {
    const is1Bit = state.lightMode === 1;
    return withUrlEnv({
      palette: is1Bit ? 'mono1bit' : 'mono8',
      sky: { top: [0.007, 0.007, 0.007], bottom: [0.011, 0.011, 0.011] },
      ambient: { near: is1Bit ? [0.18, 0.18, 0.18] : [0.10, 0.10, 0.10], far: [0.09, 0.09, 0.09] },
      sun: {
        dir: [-0.45, 0.89],
        color: [0.95, 0.95, 0.95],
        intensity: is1Bit ? 0.62 : 0.34,
        wrap: 0.55,
        face: is1Bit ? 0.60 : 0.45,
        cast: { floor: 0.25, floorFar: 0.55, casterDist: 22 },
      },
      gi: { sky: [0.04, 0.04, 0.04], skyBelow: 0.04, emissiveGain: is1Bit ? 0.75 : 1.05 },
      fog: { near: [0.01, 0.01, 0.01], far: [0.01, 0.01, 0.01], start: 0.9, density: 0 },
      dark: 0.34,
      darkAmbient: 0.55,
      darkFar: 0,
      lights: {
        k: is1Bit ? 0.95 : 1.05,
        wobble: is1Bit ? 0.10 : 0.12,
        soak: is1Bit ? 10 : 12,
        shadow: 4,
        shadowMin: is1Bit ? 0.06 : 0.08,
        normal: 0.55,
        dither: is1Bit ? 0.24 : 0.035,
      },
      bloom: { threshold: is1Bit ? 1.45 : 0.98, intensity: is1Bit ? 0.04 : 0.62, radius: is1Bit ? 4 : 6, halo: 0 },
      toe: [0.006, 0.006, 0.006, 4],
      litClamp: is1Bit ? 0.94 : 1.00,
      emissiveGain: is1Bit ? 0.32 : 0.55,
      grade: { saturation: 0, contrast: is1Bit ? 1.06 : 1.08, dither: is1Bit ? 0.95 : 0.35 },
    });
  }

  function applyLightMode() {
    const env = buildEnv();
    app.renderer.setEnvironment(env);
    app.renderer.preloadPalette(env.palette);
  }

  const DEBUG_VIEWS = ['final', 'light', 'normal', 'occluder'];
  function syncDebugBanner() {
    const el = typeof document !== 'undefined' ? document.getElementById('dbg') : null;
    if (!el) return;
    if (state.debugMode === 0) {
      el.style.display = 'none';
    } else {
      el.textContent = `VIEW: ${DEBUG_VIEWS[state.debugMode].toUpperCase()}  ·  PRESS [V] OR CLICK TO CYCLE`;
      el.style.display = 'block';
    }
  }
  function cycleDebugView() {
    state.debugMode = (state.debugMode + 1) % DEBUG_VIEWS.length;
    app.renderer.debugView = DEBUG_VIEWS[state.debugMode];
    syncDebugBanner();
    state.toast = { text: `VIEW: ${DEBUG_VIEWS[state.debugMode].toUpperCase()}`, life: 1.5 };
  }

  function toggleLightMode() {
    state.lightMode = state.lightMode === 0 ? 1 : 0;
    applyLightMode();
    state.toast = { text: state.lightMode === 1 ? 'MODE: 1-BIT BAYER DITHER' : 'MODE: 8-STEP MONO INK', life: 1.8 };
    playTone(520, 0.06);
  }

  function triggerDock(mult) {
    if (state.dockPhase !== 'idle') return;
    if (mult === 2 && state.pressure < 40) {
      state.toast = { text: 'NEED 40% PRESSURE FIRST', life: 1.5 };
      playTone(180, 0.08);
      return;
    }
    if (mult === 1 && state.pressure < 100) {
      state.toast = { text: 'FREE DOCK AT 100% PRESSURE', life: 1.5 };
      playTone(180, 0.08);
      return;
    }
    state.dockMult = mult;
    state.dockPhase = mult === 2 ? 'pressurizing' : 'approaching';
    state.dockDuration = mult === 2 ? (state.simWaitMode ? 30.0 : 2.2) : 0.9;
    state.dockStartY = state.shuttleY;
    state.dockTimer = 0;
    state.pressure = 0;
    playTone(mult === 2 ? 640 : 440, 0.1);
  }

  function spawnDockClimax() {
    const sat = calcSatisfaction();
    const reward = state.dockMult === 2 ? sat.est2x : sat.est1x;
    state.alloy += reward;
    state.dockCount += 1;
    state.deckWaveY = 196;

    if (sat.sh.isRaider) {
      state.turretFlash = 0.75;
      addSparks(132, 154, 18, 85);
      addSparks(state.shuttleX, state.shuttleY + 10, 26, 95);
      state.toast = { text: `RAIDER REPELLED! +${reward} ALLOY`, life: 3.2 };
      addBubble(110, 232, 'PEW PEW!', 2.0);
      playTone(220, 0.16, 0.12);
    } else {
      state.toast = { text: `${sat.sh.title} ${sat.met}/${sat.total} · +${reward}`, life: 3.2 };
      playTone(760, 0.12, 0.1);
    }

    // Spawn visiting chibi cats physically emerging from the Dorsal Airlock Hatch (x=204, y=194),
    // sprinting left across Deck 1 to the glass Elevator Shaft (x=52), and cascading down into all 4 decks!
    const count = Math.min(12, Math.round(sat.sh.visitors * (state.dockMult === 2 ? 1.2 : 0.8)));
    for (let i = 0; i < count; i++) {
      const targetDeck = i % 4;
      const targetX = 96 + ((i * 47) % 182);
      state.visitors.push({
        sprite: i % 3 === 0 ? 'cat_walk2' : 'cat_walk1',
        x: 204 + (i % 3 - 1) * 4,
        y: 194,
        delay: i * 0.22,
        deck: targetDeck,
        floorY: DECK_FLOOR_Y[targetDeck],
        targetX,
        stage: 'airlock', // 'airlock' -> 'to_elev' -> 'drop' -> 'walk' -> 'hang' -> 'leave_elev' -> 'leave_deck1' -> 'leave_hatch'
        timer: 1.6 + (i % 3) * 0.45,
        dir: -1,
      });
    }
  }

  function stepVisitors(dt) {
    for (let i = state.visitors.length - 1; i >= 0; i--) {
      const v = state.visitors[i];
      if (v.delay > 0) {
        v.delay -= dt;
        continue;
      }
      if (v.stage === 'airlock') {
        v.y += 96 * dt;
        if (v.y >= DECK_FLOOR_Y[0]) {
          v.y = DECK_FLOOR_Y[0];
          v.stage = v.deck === 0 ? 'walk' : 'to_elev';
        }
      } else if (v.stage === 'to_elev') {
        const dx = ELEV_X - v.x;
        v.dir = -1;
        v.x += Math.sign(dx) * 84 * dt;
        if (Math.abs(dx) < 4) {
          v.x = ELEV_X + ((i % 3) - 1) * 4;
          v.stage = 'drop';
        }
      } else if (v.stage === 'drop') {
        v.y += 116 * dt;
        if (v.y >= v.floorY) {
          v.y = v.floorY;
          v.stage = 'walk';
        }
      } else if (v.stage === 'walk') {
        const dx = v.targetX - v.x;
        v.dir = dx < 0 ? -1 : 1;
        v.x += Math.sign(dx) * 56 * dt;
        if (Math.abs(dx) < 3) {
          v.stage = 'hang';
        }
      } else if (v.stage === 'hang') {
        v.timer -= dt;
        if (v.timer <= 0) v.stage = v.deck === 0 ? 'leave_deck1' : 'leave_elev';
      } else if (v.stage === 'leave_elev') {
        const dx = ELEV_X - v.x;
        if (Math.abs(dx) >= 3) {
          v.dir = -1;
          v.x += Math.sign(dx) * 60 * dt;
        } else {
          v.x = ELEV_X;
          v.y -= 124 * dt;
          if (v.y <= DECK_FLOOR_Y[0]) {
            v.y = DECK_FLOOR_Y[0];
            v.stage = 'leave_deck1';
          }
        }
      } else if (v.stage === 'leave_deck1') {
        const dx = 204 - v.x;
        v.dir = dx < 0 ? -1 : 1;
        v.x += Math.sign(dx) * 76 * dt;
        if (Math.abs(dx) < 4) {
          v.x = 204;
          v.stage = 'leave_hatch';
        }
      } else if (v.stage === 'leave_hatch') {
        v.y -= 110 * dt;
        if (v.y <= 192) state.visitors.splice(i, 1);
      }
    }
  }

  function upgradeRoom(room) {
    const cost = room.lv === 1 ? 320 : room.lv === 2 ? 640 : 1200;
    if (room.lv >= 3) {
      state.toast = { text: `${room.name} MAX LV.3`, life: 1.4 };
      return;
    }
    if (state.alloy < cost) {
      state.toast = { text: `NEED ${cost} ALLOY`, life: 1.4 };
      playTone(170, 0.07);
      return;
    }
    state.alloy -= cost;
    room.lv += 1;
    state.selectedRoomId = room.id;
    addSparks(room.lx, room.ly + 12, 14, 52);
    addBubble(room.lx, room.y + 18, `${room.name} LV${room.lv}!`, 1.8);
    state.toast = { text: `UPGRADED ${room.name} TO LV.${room.lv}`, life: 2.0 };
    playTone(580 + room.lv * 120, 0.09);
  }

  function handleClick(vx, vy) {
    // When in a debug view (light/normal/occluder), the UI pass is hidden: clicking anywhere cycles cleanly back!
    if (state.debugMode !== 0) {
      cycleDebugView();
      return;
    }

    // Bottom console buttons (y = 530..640)
    if (vy >= 530) {
      // Left mode / debug view buttons (exact drawn bounds!)
      if (vx >= 10 && vx <= 122 && vy >= 554 && vy <= 584) {
        toggleLightMode();
        return;
      }
      if (vx >= 10 && vx <= 122 && vy >= 592 && vy <= 622) {
        cycleDebugView();
        return;
      }
      // Center friction toggle pill
      if (vx >= 132 && vx <= 206 && vy >= 594 && vy <= 622) {
        state.simWaitMode = !state.simWaitMode;
        state.toast = { text: state.simWaitMode ? 'AD RITUAL: 30s TEST' : 'AD RITUAL: 2.2s FAST', life: 1.8 };
        return;
      }
      // Right SOLE DOCK 0 Console: split cleanly into AD 2X lever plate vs FREE 1X strip!
      if (vx >= 242 && vx <= 342 && vy >= 572 && vy <= 602) {
        triggerDock(2);
        return;
      }
      if (vx >= 242 && vx <= 342 && vy >= 606 && vy <= 626) {
        triggerDock(1);
        return;
      }
      return;
    }

    // Click on any cat -> happy hop + meow + +4% pressure!
    for (const c of state.cats) {
      if (Math.abs(vx - c.x) <= 14 && Math.abs(vy - (c.y - 12)) <= 15) {
        const line = MEOW_LINES[Math.floor(rng() * MEOW_LINES.length)];
        addBubble(c.x, c.y - 26, line, 1.3);
        addSparks(c.x, c.y - 12, 6, 32);
        state.pressure = Math.min(100, state.pressure + 4);
        playTone(680 + rng() * 200, 0.05);
        return;
      }
    }

    // Click on any of the 8 rooms -> upgrade room!
    for (const rm of state.rooms) {
      if (vx >= rm.x && vx <= rm.x + rm.w && vy >= rm.y && vy <= rm.y + rm.h) {
        upgradeRoom(rm);
        return;
      }
    }
  }

  // UI Theme (strict monochrome #141414 + #F4F4F4)
  const uiTheme = createUiTheme({
    ink: 0x141414, fill: 0x141414, fillAlpha: 0.94,
    frame: 0xf4f4f4, frameLo: 0x6a6a6a, inner: 0x262626,
    text: 0xf4f4f4, textHi: 0xf4f4f4, textDim: 0xa0a0a0,
    accent: 0xf4f4f4, barFrom: 0xd8d8d8, barTo: 0xf4f4f4,
  });

  let prevMouseDown = false;
  let simTime = 0;

  return {
    camera: { x: 0, y: 0 },

    enter() {
      initCrew();
      const baked = bakeScene({
        seed: app.seed || 7,
        view: [W, H],
        size: [W, H],
        layers: [
          { name: 'space', z: Z.SKY, parallax: PARALLAX.SKY },
          { name: 'ship', z: Z.SURFACE, parallax: 1 },
        ],
        stages: [
          {
            name: 'bake_nb3_warship_gbuffer',
            paint(ctx) {
              const SP = ctx.layers.space;
              const SH = ctx.layers.ship;

              // 1) Deep space backdrop (unlit SKY band)
              SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).rect(0, 0, W, H, 0x141414);
              for (let y = 0; y < H; y++) {
                const row = y * W;
                for (let x = 0; x < W; x++) {
                  if (shipCls[row + x] === 1) {
                    SP.brush({ z: Z.SKY, occ: 0, emis: 0 }).put(x, y, 0xe8e8e8);
                  }
                }
              }

              // 2) Warship G-buffer (unlit mid-tone albedo + Sobel relief normals + real occ=255 steel bulkheads + curated emissives)
              for (let y = 0; y < H; y++) {
                const row = y * W;
                for (let x = 0; x < W; x++) {
                  const c = shipCls[row + x];
                  if (c <= 1) continue;
                  const nc = shipNorm[row + x];
                  const nx = OCT_NX[nc] * 0.65;
                  const ny = OCT_NY[nc] * 0.65;
                  if (c === 2) {
                    // Cabin dark wall (unlit dark steel 0x2c2c2c so point lights cast visible monochrome pools!)
                    const panelShade = ((x % 16 === 0) || (y % 16 === 0)) ? 0x242424 : 0x303030;
                    SH.brush({ z: Z.WALL, occ: 0, emis: 0, nx: 0, ny: 0 }).put(x, y, panelShade);
                  } else if (c === 3) {
                    // Cabin bright structural machinery / signs / pipes (unlit 0xc0c0c0 + relief normal)
                    SH.brush({ z: Z.WALL, occ: 0, emis: 0, nx, ny }).put(x, y, 0xc2c2c2);
                  } else if (c === 4) {
                    // Steel deck/bulkhead occluder core (occ=255 blocks light!)
                    SH.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx, ny }).put(x, y, 0x222222);
                  } else if (c === 5) {
                    // Steel deck/bulkhead occluder plating (occ=255)
                    SH.brush({ z: Z.SURFACE, occ: 255, emis: 0, nx, ny }).put(x, y, 0xc8c8c8);
                  } else if (c === 6) {
                    // Curated emissive pixels (reactor core, monitors, catnip glow, thrusters)
                    SH.brush({ z: Z.PROP, occ: 0, emis: 175, nx: 0, ny: 0 }).put(x, y, 0xebebeb);
                  }
                }
              }
            },
          },
        ],
      });

      applyLightMode();
      app.setLayers(baked);
      // Support URL param ?mode=1bit or ?dock=1 for deterministic screenshots
      if (app.param('mode', '') === '1bit') {
        state.lightMode = 1;
        applyLightMode();
      }
      if (app.param('dock', 0)) {
        state.pressure = 85;
        triggerDock(2);
        state.dockPhase = 'climax';
        state.dockTimer = 2.6;
        state.shuttleY = 140;
        spawnDockClimax();
        // Pre-step 4.0s so visiting cats span airlock hatch -> Deck 1 run -> elevator shaft cascade -> lower decks!
        for (let s = 0; s < 240; s++) stepVisitors(1 / 60);
        state.deckWaveY = 360;
      }
    },

    update(dt) {
      simTime += dt;

      // Keyboard shortcuts
      const inp = app.input;
      if (inp) {
        if (inp.pressed('toggleLight')) toggleLightMode();
        if (inp.pressed('cycleView')) cycleDebugView();
        if (inp.pressed('toggleWait')) {
          state.simWaitMode = !state.simWaitMode;
          state.toast = { text: state.simWaitMode ? 'AD RITUAL: 30s TEST' : 'AD RITUAL: 2.2s FAST', life: 1.6 };
        }
        if (inp.pressed('dock')) {
          if (state.pressure >= 100) triggerDock(1);
          else triggerDock(2);
        }
        // Pointer hover & click detection (use built-in ptr.pressed so fast taps are never dropped!)
        const ptr = inp.pointer;
        if (ptr) {
          let hov = null;
          if (ptr.inside && ptr.x >= 0 && ptr.y >= 0) {
            for (const rm of state.rooms) {
              if (ptr.x >= rm.x && ptr.x <= rm.x + rm.w && ptr.y >= rm.y && ptr.y <= rm.y + rm.h) {
                hov = rm.id;
                break;
              }
            }
          }
          state.hoverRoomId = hov;
          if (ptr.pressed) {
            handleClick(ptr.x, ptr.y);
          }
        }
      }

      // Passive pressure growth driven by total room levels
      if (state.dockPhase === 'idle') {
        const totalLv = state.rooms.reduce((a, r) => a + r.lv, 0);
        const rate = 1.6 + (totalLv - 8) * 0.35; // ~40% in 20s for snappy playable demo
        state.pressure = Math.min(100, state.pressure + rate * dt);
        state.shuttleX = 204 + Math.sin(simTime * 1.1) * 7;
        state.shuttleY = 96 + Math.sin(simTime * 1.9) * 4;
      } else if (state.dockPhase === 'pressurizing') {
        state.dockTimer += dt;
        state.shuttleX = 204 + Math.sin(simTime * 3.0) * 2;
        state.shuttleY = state.dockStartY + (state.dockTimer / state.dockDuration) * (116 - state.dockStartY);
        if (state.dockTimer >= state.dockDuration) {
          state.dockPhase = 'approaching';
          state.dockStartY = state.shuttleY;
          state.dockDuration = 0.75;
          state.dockTimer = 0;
        }
      } else if (state.dockPhase === 'approaching') {
        state.dockTimer += dt;
        const u = clamp(state.dockTimer / Math.max(state.dockDuration, 0.2), 0, 1);
        state.shuttleX = 204;
        state.shuttleY = state.dockStartY + u * (140 - state.dockStartY);
        if (u >= 1) {
          state.dockPhase = 'climax';
          state.dockTimer = 0;
          spawnDockClimax();
        }
      } else if (state.dockPhase === 'climax') {
        state.dockTimer += dt;
        state.deckWaveY = Math.min(500, state.deckWaveY + 165 * dt);
        if ((state.dockTimer >= 5.2 && state.visitors.length === 0) || state.dockTimer >= 14.0) {
          state.dockPhase = 'departing';
          state.dockTimer = 0;
        }
      } else if (state.dockPhase === 'departing') {
        state.dockTimer += dt;
        const u = clamp(state.dockTimer / 1.1, 0, 1);
        state.shuttleX = 204 + u * 165;
        state.shuttleY = 140 - u * 75;
        if (u >= 1) {
          state.dockPhase = 'idle';
          state.shipIdx = (state.shipIdx + 1) % SHIP_TYPES.length;
          state.shuttleX = 204;
          state.shuttleY = 96;
        }
      }

      if (state.turretFlash > 0) {
        state.turretFlash = Math.max(0, state.turretFlash - dt);
        const mag = Math.round(state.turretFlash * 4);
        app.renderer.setScreenShake((rng() - 0.5) * mag * 2, (rng() - 0.5) * mag * 2);
      } else {
        app.renderer.setScreenShake(0, 0);
      }

      // Update elevator delivery cat & moving elevator carriage!
      const deliv = state.cats.find((c) => c.id === 'c_deliv');
      if (deliv) {
        if (deliv.mode === 'walk_to_elev') {
          const dx = ELEV_X - deliv.x;
          deliv.dir = dx < 0 ? -1 : 1;
          deliv.x += Math.sign(dx) * 32 * dt;
          if (Math.abs(dx) < 2) {
            deliv.x = ELEV_X;
            deliv.mode = 'wait_elev';
            state.elevTargetY = DECK_FLOOR_Y[deliv.deck];
          }
        } else if (deliv.mode === 'wait_elev') {
          if (Math.abs(state.elevY - DECK_FLOOR_Y[deliv.deck]) < 2) {
            deliv.mode = 'ride_elev';
            state.elevTargetY = DECK_FLOOR_Y[deliv.destDeck];
          }
        } else if (deliv.mode === 'ride_elev') {
          deliv.y = state.elevY;
          if (Math.abs(state.elevY - DECK_FLOOR_Y[deliv.destDeck]) < 2) {
            deliv.deck = deliv.destDeck;
            deliv.y = DECK_FLOOR_Y[deliv.deck];
            deliv.tx = deliv.deck === 3 ? 214 : 158;
            deliv.mode = 'walk_out';
          }
        } else if (deliv.mode === 'walk_out') {
          const dx = deliv.tx - deliv.x;
          deliv.dir = dx < 0 ? -1 : 1;
          deliv.x += Math.sign(dx) * 32 * dt;
          if (Math.abs(dx) < 2) {
            deliv.x = deliv.tx;
            deliv.mode = 'pause';
            state.elevWait = 1.8;
            if (deliv.deck === 3) addBubble(deliv.x, deliv.y - 26, 'HOT RAMEN!', 1.5);
          }
        } else if (deliv.mode === 'pause') {
          state.elevWait -= dt;
          if (state.elevWait <= 0) {
            deliv.destDeck = deliv.deck === 3 ? 1 : 3;
            deliv.mode = 'walk_to_elev';
          }
        }
      }

      // Move elevator smoothly
      const edy = state.elevTargetY - state.elevY;
      if (Math.abs(edy) > 1) {
        state.elevY += Math.sign(edy) * Math.min(Math.abs(edy), 56 * dt);
      }

      // Welder periodic sparks
      const weldFreq = Math.sin(simTime * 2.6);
      if (weldFreq > 0.72 && rng() < 0.35) {
        addSparks(222, 456, 2, 34);
      }

      // Update visiting docking cats waterfall
      stepVisitors(dt);

      // Update sparks & bubbles
      for (let i = state.sparks.length - 1; i >= 0; i--) {
        const p = state.sparks[i];
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 90 * dt;
        p.life -= dt;
        if (p.life <= 0) state.sparks.splice(i, 1);
      }
      for (let i = state.bubbles.length - 1; i >= 0; i--) {
        state.bubbles[i].y -= 7 * dt;
        state.bubbles[i].life -= dt;
        if (state.bubbles[i].life <= 0) state.bubbles.splice(i, 1);
      }
      if (state.toast) {
        state.toast.life -= dt;
        if (state.toast.life <= 0) state.toast = null;
      }
    },

    render(r) {
      const t = simTime;
      const b = r.batch;
      const fx = r.fx;

      // 1) Moving Glass Elevator Carriage (lit inside G-buffer!)
      const ey = Math.round(state.elevY);
      b.style({ z: Z.PROP, occ: 0, emis: 0, shade: 'flat' });
      b.rect(38, ey - 32, 28, 32, 0x262626);
      b.rect(38, ey - 32, 28, 2, 0xd8d8d8);
      b.rect(38, ey - 2, 28, 2, 0xd8d8d8);
      b.rect(38, ey - 32, 2, 32, 0xb8b8b8);
      b.rect(64, ey - 32, 2, 32, 0xb8b8b8);
      // Elevator ceiling lamp strip (emissive!)
      b.style({ z: Z.PROP, occ: 0, emis: 170 });
      b.rect(45, ey - 30, 14, 2, 0xf0f0f0);

      // 2) Live Crew Chibi Cats (drawn via extracted NB3 binary-alpha spans -> lit by WebGL2 deferred lights!)
      for (const c of state.cats) {
        let cx = c.x, cy = c.y, sp = c.sprite, flip = c.dir < 0;
        if (c.mode === 'float') {
          cy = c.y + Math.sin(t * 2.4 + c.phase) * 3.5;
          cx = c.x + Math.cos(t * 1.5 + c.phase) * 2.5;
        } else if (c.mode === 'eva') {
          cx = 332 + Math.cos(t * 1.1) * 5;
          cy = 324 + Math.sin(t * 1.6) * 8;
          // Draw 1px swaying EVA safety tether to right hull (311, 356)
          fx.style({ blend: 'alpha', lit: false, z: 0 });
          const mx = 320 + Math.sin(t * 2.1) * 3;
          const my = 344 + Math.cos(t * 1.7) * 3;
          fx.line(311, 356, mx, my, 1, 0xf4f4f4, 0.9);
          fx.line(mx, my, cx - 8, cy - 10, 1, 0xf4f4f4, 0.9);
        } else if (c.mode === 'wheel') {
          const runStep = Math.floor(t * (7 + state.pressure * 0.06)) % 2;
          sp = runStep === 0 ? 'cat_walk1' : 'cat_walk2';
          cy = c.y - runStep;
        } else if (c.mode === 'walk_to_elev' || c.mode === 'walk_out') {
          const step = Math.floor(t * 6) % 2;
          cy = c.y - step;
        } else if (c.mode === 'nap') {
          cy = c.y + Math.round(Math.sin(t * 1.8) * 1);
        } else if (c.mode === 'weld') {
          cy = c.y;
        }
        drawSprite(b, sp, cx, cy, { flip, z: Z.ACTOR });
      }

      // 3) Visiting Docking Waterfall Cats!
      for (const v of state.visitors) {
        if (v.delay > 0) continue;
        const hop = (v.stage === 'to_elev' || v.stage === 'walk' || v.stage === 'leave_deck1' || v.stage === 'leave_elev')
          ? (Math.floor(t * 9 + v.x) % 2) : 0;
        drawSprite(b, v.sprite, v.x, v.y - hop, { flip: v.dir < 0, z: Z.HERO });
      }

      // 4) Incoming Deep-Space Shuttle (with waving cats inside porthole!)
      const curShip = SHIP_TYPES[state.shipIdx];
      drawSprite(b, curShip.sprite, state.shuttleX, state.shuttleY + 26, { z: Z.HERO });

      // 5) Animated Twin Bottom Thruster Plumes (clamped strictly above y=528 console border!)
      const thrustLen = Math.min(13, 8 + (Math.floor(t * 14) % 2) * 2 + (state.dockPhase === 'climax' ? 3 : 0));
      b.style({ z: Z.PROP, occ: 0, emis: 210 });
      for (const tx of [56, 263]) {
        b.rect(tx - 9, 513, 18, 4, 0xf4f4f4);
        b.rect(tx - 6, 517, 12, Math.max(3, thrustLen - 6), 0xd8d8d8);
        b.rect(tx - 3, Math.min(523, 513 + thrustLen - 2), 6, 3, 0xa8a8a8);
      }

      // 6) Crisp Pixel FX: Welding sparks, steam puffs, laser volley, docking beacon beam!
      fx.style({ blend: 'alpha', lit: false, z: 0 });
      for (const p of state.sparks) {
        fx.rect(Math.round(p.x), Math.round(p.y), 2, 2, 0xf4f4f4, clamp(p.life * 2.5, 0.2, 1));
      }
      // Zero-G Wash bubbles
      for (let i = 0; i < 4; i++) {
        const by = 318 - ((t * 12 + i * 9) % 28);
        const bx = 256 + ((i * 11) % 24) + Math.round(Math.sin(t * 2 + i) * 2);
        fx.pixel(bx, Math.round(by), 0xf4f4f4, 0.9);
      }
      // Fish Bar steam ticks
      for (let i = 0; i < 3; i++) {
        const sy = 304 - ((t * 9 + i * 6) % 16);
        fx.pixel(114 + i * 9, Math.round(sy), 0xf4f4f4, 0.85);
      }
      // Raider Alert bow laser volley!
      if (state.turretFlash > 0) {
        fx.line(130, 154, state.shuttleX, state.shuttleY + 12, 3, 0xf4f4f4, 0.95);
        fx.circle(130, 154, 7, 0xf4f4f4, 0.9);
      }
      // Dorsal Docking Beacon Beam during pressurizing/climax!
      if (state.dockPhase === 'pressurizing' || state.dockPhase === 'approaching' || state.dockPhase === 'climax') {
        const beamW = state.dockPhase === 'climax' ? 28 : 14;
        fx.band(204, 166, state.shuttleX, state.shuttleY + 20, beamW, beamW + 16, 0xf4f4f4, 0.16);
      }

      // =========================================================================
      // 7) REAL-TIME WEBGL2 DEFERRED BLACK-AND-WHITE LIGHTING (pixelcore!)
      //    Strictly <= 12 point lights (matches POINT_BUDGET=12, 0 dropped!)
      //    and casts crisp shadows against occ=255 steel decks & bulkheads!
      // =========================================================================
      const WHT = [1.0, 1.0, 1.0];
      const L_SCALE = state.lightMode === 1 ? 0.65 : 0.72;

      // #1 Reactor Core Pulsing Light (Deck 4 Left — pulses faster with higher pressure!)
      const rLv = getRoom('reactor').lv;
      const rPulse = (0.95 + 0.28 * Math.sin(t * (3.2 + state.pressure * 0.04)) + (rLv - 1) * 0.20) * L_SCALE;
      r.addLight({ x: 132, y: 438, color: WHT, intensity: rPulse, radius: 74 + rLv * 10, kind: 'point', important: true, name: 'reactor' });

      // #2 Welding Arc Flicker / Repair Lamp (Deck 4 Right)
      const weldOn = Math.sin(t * 2.6) > 0.72 && (Math.floor(t * 24) % 2 === 0);
      if (weldOn) {
        r.addLight({ x: 224, y: 450, color: WHT, intensity: 1.45 * L_SCALE, radius: 66, kind: 'point', name: 'weld_arc' });
      } else {
        r.addLight({ x: 246, y: 430, color: WHT, intensity: (0.68 + (getRoom('repair').lv - 1) * 0.16) * L_SCALE, radius: 58, kind: 'point', soft: true, name: 'repair_lamp' });
      }

      // #3 Moving Glass Elevator Lamp (glides up & down illuminating decks through shaft!)
      r.addLight({ x: ELEV_X, y: ey - 16, color: WHT, intensity: 0.98 * L_SCALE, radius: 66, kind: 'point', important: true, name: 'elevator' });

      // #4–#9 Deck 1–3 Cabin Practical Lamps (Gun Bay also flashes as Raider Bow Muzzle Light; Bridge sweeps subtly!)
      for (const rm of state.rooms) {
        if (rm.id === 'reactor' || rm.id === 'repair') continue;
        if (rm.id === 'gun' && state.turretFlash > 0) {
          r.addLight({ x: 132, y: 154, color: WHT, intensity: 1.85 * state.turretFlash * L_SCALE, radius: 110, kind: 'point', important: true, name: 'muzzle' });
          continue;
        }
        const surgeDist = Math.abs(state.deckWaveY - rm.ly);
        const surgeBoost = (state.dockPhase === 'climax' && surgeDist < 52) ? 0.65 * (1 - surgeDist / 52) : 0;
        const lvBoost = (rm.lv - 1) * 0.18;
        const baseI = rm.id === 'fish' || rm.id === 'catnip' ? 0.80 : 0.66;
        const lx = rm.id === 'bridge' ? rm.lx + Math.sin(t * 1.4) * 14 : rm.lx;
        r.addLight({
          x: lx,
          y: rm.ly,
          color: WHT,
          intensity: (baseI + lvBoost + surgeBoost) * L_SCALE,
          radius: 58 + rm.lv * 8,
          kind: 'point',
          soft: rm.id === 'wash' || rm.id === 'bunk',
          name: rm.id,
        });
      }

      // #10 Outer EVA Cat Helmet Headlamp (sweeps right warship hull armor!)
      const evaCat = state.cats.find((c) => c.id === 'c_eva');
      if (evaCat) {
        r.addLight({
          x: 318 + Math.cos(t * 1.1) * 5,
          y: 316 + Math.sin(t * 1.6) * 8,
          color: WHT,
          intensity: 0.95 * L_SCALE,
          radius: 56,
          kind: 'point',
          name: 'eva_headlamp',
        });
      }

      // #11 Dorsal Docking Shuttle Spotlight (illuminates airlock collar & bow turret!)
      const dockGlow = (state.dockPhase === 'idle' ? 0.78 : 1.35) * L_SCALE;
      r.addLight({ x: state.shuttleX, y: state.shuttleY + 24, color: WHT, intensity: dockGlow, radius: 112, kind: 'point', important: true, name: 'shuttle_dock' });

      // #12 Twin Bottom Thruster Under-Hull Bounce Light (symmetrical underside fill; flames themselves emit GI!)
      const tFlick = (0.72 + (Math.floor(t * 16) % 2) * 0.16) * L_SCALE;
      r.addLight({ x: 160, y: 514, color: WHT, intensity: tFlick, radius: 128, kind: 'point', soft: true, name: 'thruster_bounce' });
    },

    drawUi(ui) {
      const sat = calcSatisfaction();
      const is1Bit = state.lightMode === 1;
      const cDim = is1Bit ? 0xf4f4f4 : 0xa0a0a0;
      const cBorderLo = is1Bit ? 0xf4f4f4 : 0x6a6a6a;
      const cFillLo = is1Bit ? 0x141414 : 0x262626;

      // 1) Top-Left Safe Telemetry (Right half x=180..360 left completely clean for WeChat capsule!)
      uiText(ui, `SECTOR 0${state.sector}`, 10, 10, uiTheme, { font: FONT_BOLD });
      uiText(ui, `ALLOY ${state.alloy}`, 10, 24, uiTheme, { font: FONT_UI });
      uiText(ui, is1Bit ? '1-BIT' : 'MONO-8', 10, 36, uiTheme, { font: FONT_TINY, color: cDim });

      // 2) Floating Shuttle Manifest Tag in Deep Space (full title + room needs, clear of WeChat capsule!)
      if (state.dockPhase !== 'departing') {
        const bx = Math.round(clamp(state.shuttleX + 36, 210, 260));
        const by = Math.round(clamp(state.shuttleY - 14, 54, 112));
        panel(ui, bx, by, 92, 36, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });
        font.draw(ui, sat.sh.title, bx + 4, by + 5, { font: FONT_TINY, color: 0xf4f4f4 });
        font.draw(ui, `SAT ${sat.met}/${sat.total}`, bx + 4, by + 15, { font: FONT_TINY, color: sat.met >= sat.total ? 0xf4f4f4 : cDim });
        font.draw(ui, sat.sh.tagline.replace('NEED ', '').replace(/ \+ /g, '+'), bx + 4, by + 25, { font: FONT_TINY, color: cDim });
      }

      // 2b) Crisp Pixel Room Signplates (replaces AI-garbled letters like AFACTOR/AEPA R with sharp 1-bit signs!)
      const SIGNS = [
        { x: 85,  y: 211, w: 38, txt: 'GUN BAY' },
        { x: 225, y: 211, w: 34, txt: 'BRIDGE' },
        { x: 85,  y: 277, w: 26, txt: 'FISH' },
        { x: 222, y: 277, w: 28, txt: 'WASH' },
        { x: 85,  y: 343, w: 46, txt: 'CATNIP O2' },
        { x: 200, y: 343, w: 44, txt: 'BOX BUNK' },
        { x: 99,  y: 412, w: 38, txt: 'REACTOR' },
        { x: 208, y: 412, w: 34, txt: 'REPAIR' },
      ];
      for (const sg of SIGNS) {
        ui.rect(sg.x, sg.y, sg.w, 10, 0xf4f4f4, 1);
        font.draw(ui, sg.txt, sg.x + Math.floor(sg.w / 2), sg.y + 3, { font: FONT_TINY, color: 0x141414, align: 'center' });
      }

      // 3) Room Upgrade Level Badges + Crisp 1-Bit Hover Brackets
      for (const rm of state.rooms) {
        if (rm.lv > 1) {
          const rx = rm.x + rm.w - 22;
          const ry = rm.y + 3;
          ui.rect(rx, ry, 20, 9, 0xf4f4f4, 0.95);
          font.draw(ui, `LV${rm.lv}`, rx + 2, ry + 2, { font: FONT_TINY, color: 0x141414 });
        }
        if (state.hoverRoomId === rm.id) {
          const c = 0xf4f4f4;
          // 4 crisp corner brackets (6px arms)
          ui.rect(rm.x, rm.y, 7, 1, c, 1);
          ui.rect(rm.x, rm.y, 1, 7, c, 1);
          ui.rect(rm.x + rm.w - 7, rm.y, 7, 1, c, 1);
          ui.rect(rm.x + rm.w - 1, rm.y, 1, 7, c, 1);
          ui.rect(rm.x, rm.y + rm.h - 1, 7, 1, c, 1);
          ui.rect(rm.x, rm.y + rm.h - 7, 1, 7, c, 1);
          ui.rect(rm.x + rm.w - 7, rm.y + rm.h - 1, 7, 1, c, 1);
          ui.rect(rm.x + rm.w - 1, rm.y + rm.h - 7, 1, 7, c, 1);
        }
      }

      // 4) Cat Speech Bubbles
      for (const bb of state.bubbles) {
        const tw = bb.text.length * 4 + 8;
        const bx = Math.round(clamp(bb.x - tw / 2, 6, W - tw - 6));
        const by = Math.round(clamp(bb.y, 44, 510));
        ui.rect(bx, by, tw, 11, 0x141414, 0.92);
        ui.rect(bx, by, tw, 1, 0xf4f4f4, 1);
        ui.rect(bx, by + 10, tw, 1, 0xf4f4f4, 1);
        ui.rect(bx, by, 1, 11, 0xf4f4f4, 1);
        ui.rect(bx + tw - 1, by, 1, 11, 0xf4f4f4, 1);
        font.draw(ui, bb.text, bx + 4, by + 3, { font: FONT_TINY, color: 0xf4f4f4 });
      }

      // 5) Sleek BLACK-BACKGROUND Bottom Console (y = 528..640, opaque 1.0 so nothing bleeds through!)
      ui.rect(0, 528, W, H - 528, 0x141414, 1);
      ui.rect(0, 528, W, 1, 0xf4f4f4, 1);

      // Narrow Order / Manifest Ticker Strip (y = 530..548)
      const hovRoom = state.hoverRoomId ? getRoom(state.hoverRoomId) : null;
      const hovCost = hovRoom ? (hovRoom.lv === 1 ? 320 : hovRoom.lv === 2 ? 640 : 0) : 0;
      const ticker = state.toast
        ? state.toast.text
        : hovRoom
          ? (hovRoom.lv >= 3 ? `${hovRoom.name} MAX LV.3` : `UPGRADE ${hovRoom.name} LV.${hovRoom.lv}->${hovRoom.lv + 1} (${hovCost})`)
          : `${sat.sh.title}  SAT ${sat.met}/${sat.total}  1X:+${sat.est1x}  2X:+${sat.est2x}`;
      font.draw(ui, ticker, W / 2, 535, { font: FONT_UI, color: 0xf4f4f4, align: 'center' });
      ui.rect(0, 548, W, 1, cBorderLo, 1);

      // Left Subtle Hollow Controls (x = 10..122): Lighting Mode + Debug View
      panel(ui, 10, 554, 112, 30, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });
      font.draw(ui, is1Bit ? '[L] 1-BIT ON' : '[L] MONO 8', 66, 565, { font: FONT_UI, color: 0xf4f4f4, align: 'center' });

      panel(ui, 10, 592, 112, 30, { fill: 0x141414, fillAlpha: 1, frame: is1Bit ? 0xf4f4f4 : 0x8a8a8a });
      font.draw(ui, `[V] ${DEBUG_VIEWS[state.debugMode].toUpperCase()}`, 66, 603, { font: FONT_UI, color: is1Bit ? 0xf4f4f4 : 0xc8c8c8, align: 'center' });

      // Center Info + 30s Friction Test Toggle (x = 130..206)
      font.draw(ui, `DOCKED ${state.dockCount}`, 168, 560, { font: FONT_TINY, color: cDim, align: 'center' });
      font.draw(ui, 'TAP ROOM', 168, 571, { font: FONT_TINY, color: 0xf4f4f4, align: 'center' });
      font.draw(ui, 'TO UPGRADE', 168, 580, { font: FONT_TINY, color: cDim, align: 'center' });
      panel(ui, 132, 594, 74, 28, { fill: 0x141414, fillAlpha: 1, frame: cBorderLo });
      font.draw(ui, state.simWaitMode ? 'AD: 30S' : 'AD: 2.2S', 169, 604, { font: FONT_TINY, color: is1Bit ? 0xf4f4f4 : 0xc8c8c8, align: 'center' });

      // Right HERO FOCAL POINT: SOLE DOCK 0 CONSOLE (x = 214..350, y = 552..630)
      const adReady = state.pressure >= 40 && state.dockPhase === 'idle';
      const freeReady = state.pressure >= 100 && state.dockPhase === 'idle';
      panel(ui, 214, 552, 136, 78, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });

      // Pressure Gauge Bar (left side inside DOCK 0, with explicit 40% & 100% ticks!)
      const gx = 222, gy = 560, gw = 12, gh = 62;
      ui.rect(gx, gy, gw, gh, cFillLo, 1);
      ui.rect(gx, gy, gw, 1, 0xf4f4f4, 1);
      ui.rect(gx, gy + gh - 1, gw, 1, 0xf4f4f4, 1);
      ui.rect(gx, gy, 1, gh, 0xf4f4f4, 1);
      ui.rect(gx + gw - 1, gy, 1, gh, 0xf4f4f4, 1);
      const fillH = Math.round((clamp(state.pressure, 0, 100) / 100) * (gh - 2));
      if (fillH > 0) ui.rect(gx + 1, gy + gh - 1 - fillH, gw - 2, fillH, 0xf4f4f4, 1);
      // 40% threshold tick mark
      const y40 = gy + gh - 1 - Math.round(0.4 * (gh - 2));
      ui.rect(gx - 2, y40, gw + 4, 1, 0xf4f4f4, 1);

      // Header + Percentage
      font.draw(ui, `DOCK 0 ${Math.round(state.pressure)}%`, 242, 558, { font: FONT_UI, color: 0xf4f4f4 });

      // Main Action Lever Plate (White-Inverted ONLY when actionable!)
      if (state.dockPhase === 'pressurizing') {
        const pct = clamp(state.dockTimer / state.dockDuration, 0, 1);
        ui.rect(242, 572, 100, 30, cFillLo, 1);
        ui.rect(242, 572, Math.round(100 * pct), 30, 0xf4f4f4, is1Bit ? 0.5 : 0.25);
        font.draw(ui, 'AIRLOCK...', 292, 583, { font: FONT_UI, color: 0xf4f4f4, align: 'center' });
      } else if (state.dockPhase !== 'idle') {
        ui.rect(242, 572, 100, 30, 0xf4f4f4, 1);
        font.draw(ui, 'DOCKING!!', 292, 583, { font: FONT_UI, color: 0x141414, align: 'center' });
      } else if (adReady) {
        ui.rect(242, 572, 100, 30, 0xf4f4f4, 1);
        for (let i = 0; i < 5; i++) ui.rect(249 + i, 582 + i, 1, 9 - i * 2, 0x141414, 1);
        font.draw(ui, 'AD 2X DOCK', 260, 583, { font: FONT_UI, color: 0x141414 });
      } else {
        ui.rect(242, 572, 100, 30, cFillLo, 1);
        ui.rect(242, 572, 100, 1, cBorderLo, 1);
        ui.rect(242, 601, 100, 1, cBorderLo, 1);
        font.draw(ui, 'WAIT 40%', 292, 583, { font: FONT_UI, color: cDim, align: 'center' });
      }

      // Bottom strip inside DOCK 0: explicit FREE 1X button when 100% (fixes Codex P0-1!)
      if (state.dockPhase !== 'idle') {
        font.draw(ui, 'AIRLOCK ACTIVE', 292, 612, { font: FONT_TINY, color: cDim, align: 'center' });
      } else if (freeReady) {
        ui.rect(242, 606, 100, 18, 0x141414, 1);
        ui.rect(242, 606, 100, 1, 0xf4f4f4, 1);
        ui.rect(242, 623, 100, 1, 0xf4f4f4, 1);
        ui.rect(242, 606, 1, 18, 0xf4f4f4, 1);
        ui.rect(341, 606, 1, 18, 0xf4f4f4, 1);
        font.draw(ui, 'FREE 1X DOCK', 292, 612, { font: FONT_TINY, color: 0xf4f4f4, align: 'center' });
      } else {
        const totalLv = state.rooms.reduce((a, r) => a + r.lv, 0);
        const curRate = 1.6 + (totalLv - 8) * 0.35;
        const rem = Math.max(0, Math.ceil((100 - state.pressure) / curRate));
        font.draw(ui, `FREE IN ${rem}S`, 292, 612, { font: FONT_TINY, color: cDim, align: 'center' });
      }
    },

    time(t) {
      simTime = t;
    },

    inspect() {
      const sat = calcSatisfaction();
      return {
        sector: state.sector,
        alloy: state.alloy,
        pressure: Math.round(state.pressure),
        dockPhase: state.dockPhase,
        dockCount: state.dockCount,
        lightMode: state.lightMode === 1 ? '1bit' : 'mono8',
        debugView: DEBUG_VIEWS[state.debugMode],
        incoming: sat.sh.title,
        satisfy: `${sat.met}/${sat.total}`,
        rooms: state.rooms.map((r) => `${r.id}:lv${r.lv}`),
      };
    },
  };
};

const app = await createApp({
  canvas: document.getElementById('view'),
  width: W,
  height: H, // px:size
  scenes: { main: warshipScene },
  initial: 'main',
  input: {
    actions: ['toggleLight', 'cycleView', 'toggleWait', 'dock'],
    keys: {
      KeyL: ['toggleLight'],
      KeyV: ['cycleView'],
      KeyT: ['toggleWait'],
      Space: ['dock'],
    },
  },
  audio: { manifest: {} },
});
app.start();
