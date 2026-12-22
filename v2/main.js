// @ts-check
// STARSHIP CAT CITY v2 — Deep-Space Cat Warship (Plan A v2)
// Pure 2D WebGL2 monochrome cutaway warship built on xikhar/pixelcore.

import {
  createApp, setFrame, withUrlEnv,
  buildPalette, registerPalette, clamp, makeRng,
  createUiTheme, panel, uiText, font, FONT_UI, FONT_TINY, FONT_BOLD,
} from '../engine/pixelcore.js';
import { FONT_CN, FONT_CN_BOLD } from './assets/cn_font.js';

import {
  W, H, SHIP_X, SHIP_RIGHT, COL_X, COL_W, MERGED_W, DECK0_Y, DECK_H, MAX_ROOM_LEVEL,
  deckFloorY, ROOM_ORDER, ROOM_TYPES, SYNERGIES,
  createInitialState, stepWorld, swipeSalvage, tapCat, buildRoom, upgradeRoom,
  expandDeck, triggerGoldWreckAd, saveState, loadState, resetState,
  getRoomAt, getRoomBuildCost, getRoomUpgradeCost, getExpandDeckCost,
  getExpandSlotRect, getShipBottomY, getMaxCamY, hitTestShipSlot, getWorldSummary,
} from './src/world.js';
import {
  createShipSurface, syncShipLayer, renderWorld, THRUSTER_H,
} from './src/render.js';

setFrame(W, H);

// ---- 1. Monochrome Palettes (strictly no pure #000000; ink #141414 -> chalk #F4F4F4) ----
const PAL_MONO8 = buildPalette({
  colors: [0x141414, 0x242424, 0x3b3b3b, 0x575757, 0x7a7a7a, 0xa2a2a2, 0xcccccc, 0xf4f4f4],
});
const PAL_1BIT = buildPalette({
  colors: [0x141414, 0xf4f4f4],
});
registerPalette('mono8', PAL_MONO8);
registerPalette('mono1bit', PAL_1BIT);

const SHELL_BADGE = { steel: '钢', glass: '玻', cantilever: '挂' };
const PICKER_LABEL = {
  reactor: '反应堆',
  grapple: '抓钩舱',
  fish: '拉面鱼吧',
  wash: '零重澡堂',
  catnip: '猫薄荷舱',
  bunk: '纸箱宿舍',
  turret: '激光炮台',
  bridge: '舰桥中控',
};
const DEBUG_VIEWS = ['final', 'light', 'normal', 'occluder'];
const DEBUG_VIEW_CN = { final: '成品', light: '光影', normal: '法线', occluder: '遮挡' };

const FOOTER_Y = 598; // Slim 42px default footer strip
const PICKER_Y = 522; // Compact 2x4 monochrome room picker bar (bottom 118px)
const PICKER_CELL_W = 86;
const PICKER_CELL_H = 47;
const INSPECTOR_Y = 550; // Compact 1-row room inspector strip above footer (48px)

// ---- 2. Scene Factory ----
const warshipV2Scene = (app) => {
  const seed = app.seed || 7;
  const rng = makeRng(seed);

  let state = createInitialState(seed);
  let shipSurface = null;
  let simTime = 0;
  let camY = 0;
  let targetCamY = 0;
  let lastLightsUsed = 0;

  const uiState = {
    lightMode: 0, // 0 = MONO-8, 1 = 1-BIT
    debugMode: 0, // 0 = final, 1 = light, 2 = normal, 3 = occluder
    muted: false,
    mode: 'idle', // 'idle' | 'picker' | 'inspector'
    selectedSlot: null, // { deck, col }
    hoverSlot: null, // { deck, col }
    hoverExpand: false,
    swipeTrail: [], // Array<{ x, y, life }> in world px
    toast: null, // UI-local override toast (e.g. palette/debug/mute)
    // Pointer gesture tracking
    dragActive: false,
    dragKind: 'none', // 'none' | 'swipe' | 'scroll' | 'pending'
    dragStartX: 0,
    dragStartY: 0,
    dragPrevX: 0,
    dragPrevY: 0,
    dragMoved: 0,
    dragStartedOnShip: false,
  };

  function showToast(text, life = 1.9) {
    uiState.toast = { text: String(text).toUpperCase(), life };
  }

  // ---- Crisp Procedural WebAudio SFX (strictly unlocked on user gesture only!) ----
  function unlockAudioOnGesture() {
    if (uiState.muted) return;
    try {
      const aud = app.audio;
      if (!aud || !aud.enabled) return;
      if (!aud.unlocked) aud.unlock();
      const ctx = aud.context;
      if (ctx && ctx.state === 'suspended' && typeof ctx.resume === 'function') {
        ctx.resume().catch(() => {});
      }
    } catch (_) { /* audio optional */ }
  }

  function getAudioCtx() {
    if (uiState.muted) return null;
    try {
      const aud = app.audio;
      // Never call unlock()/resume() passively during stepWorld() auto-actions before a user gesture!
      if (!aud || !aud.enabled || !aud.unlocked) return null;
      const ctx = aud.context;
      if (!ctx || ctx.state !== 'running') return null;
      return ctx;
    } catch (_) {
      return null;
    }
  }

  function tone(ctx, freq0, freq1, dur, type = 'square', gainPeak = 0.06, delay = 0) {
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, freq0), now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, freq1), now + dur);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0008, now + dur);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.01);
  }

  function playSfx(kind) {
    const ctx = getAudioCtx();
    if (!ctx) return;
    try {
      switch (kind) {
        case 'grapple':
          tone(ctx, 320, 740, 0.09, 'sawtooth', 0.05);
          break;
        case 'salvage':
          tone(ctx, 520, 780, 0.07, 'square', 0.05);
          tone(ctx, 780, 1040, 0.08, 'triangle', 0.05, 0.045);
          break;
        case 'weld':
        case 'expand':
        case 'upgrade':
          tone(ctx, 190, 110, 0.09, 'square', 0.08);
          tone(ctx, 640, 320, 0.07, 'triangle', 0.05, 0.02);
          break;
        case 'merge':
        case 'synergy':
          tone(ctx, 140, 75, 0.22, 'sawtooth', 0.09);
          tone(ctx, 440, 660, 0.14, 'square', 0.06, 0.06);
          tone(ctx, 660, 880, 0.18, 'square', 0.06, 0.14);
          break;
        case 'cryo':
          tone(ctx, 587, 784, 0.08, 'triangle', 0.07);
          tone(ctx, 880, 1174, 0.12, 'triangle', 0.07, 0.07);
          tone(ctx, 1046, 1318, 0.14, 'sine', 0.06, 0.14);
          break;
        case 'meow':
          tone(ctx, 640, 880, 0.06, 'triangle', 0.05);
          tone(ctx, 860, 720, 0.07, 'sine', 0.04, 0.055);
          break;
        case 'meow_shock':
          tone(ctx, 520, 1180, 0.09, 'square', 0.06);
          break;
        case 'laser':
        case 'turret':
          tone(ctx, 820, 210, 0.09, 'sawtooth', 0.06);
          break;
        case 'boom':
          tone(ctx, 160, 48, 0.22, 'sawtooth', 0.09);
          tone(ctx, 320, 90, 0.14, 'square', 0.05, 0.04);
          break;
        case 'bonk':
          tone(ctx, 260, 560, 0.08, 'square', 0.07);
          tone(ctx, 520, 190, 0.11, 'triangle', 0.06, 0.06);
          break;
        case 'bonk_pop':
          tone(ctx, 280, 620, 0.07, 'square', 0.07);
          tone(ctx, 620, 980, 0.11, 'triangle', 0.07, 0.06);
          tone(ctx, 980, 1320, 0.12, 'sine', 0.06, 0.13);
          break;
        case 'ad_start':
        case 'ad_done':
          tone(ctx, 392, 523, 0.11, 'square', 0.07, 0.00);
          tone(ctx, 523, 659, 0.11, 'square', 0.07, 0.07);
          tone(ctx, 659, 784, 0.14, 'square', 0.07, 0.14);
          tone(ctx, 784, 1046, 0.22, 'triangle', 0.08, 0.21);
          break;
        case 'error':
          tone(ctx, 180, 130, 0.09, 'square', 0.05);
          break;
        case 'ui':
        default:
          tone(ctx, 500, 620, 0.045, 'square', 0.04);
          break;
      }
    } catch (_) { /* audio optional */ }
  }

  // Hooks passed into world.js / cats.js
  const hooks = {
    onSfx: playSfx,
    playSfx,
  };

  // ---- Environment (strictly lights.k = 1.05 MONO-8 / 0.95 1-BIT) ----
  function buildEnv() {
    const is1Bit = uiState.lightMode === 1;
    // 1) Environment tuned to match v1 play_mono8.png relief depth & contrast (lights.k strictly 1.05 / 0.95)
    return withUrlEnv({
      palette: is1Bit ? 'mono1bit' : 'mono8',
      sky: { top: [0.007, 0.007, 0.007], bottom: [0.011, 0.011, 0.011] },
      ambient: { near: is1Bit ? [0.22, 0.22, 0.22] : [0.11, 0.11, 0.11], far: [0.10, 0.10, 0.10] },
      sun: {
        dir: [-0.45, 0.89],
        color: [0.95, 0.95, 0.95],
        intensity: is1Bit ? 0.72 : 0.36,
        wrap: 0.56,
        face: is1Bit ? 0.64 : 0.46,
        cast: { floor: 0.25, floorFar: 0.55, casterDist: 22 },
      },
      gi: { sky: [0.04, 0.04, 0.04], skyBelow: 0.04, emissiveGain: is1Bit ? 0.74 : 1.02 },
      fog: { near: [0.01, 0.01, 0.01], far: [0.01, 0.01, 0.01], start: 0.92, density: 0 },
      dark: 0.34,
      darkAmbient: 0.55,
      darkFar: 0,
      lights: {
        k: is1Bit ? 0.95 : 1.05,
        wobble: is1Bit ? 0.09 : 0.11,
        soak: is1Bit ? 10 : 12,
        shadow: 4,
        shadowMin: is1Bit ? 0.06 : 0.08,
        normal: 0.62,
        dither: is1Bit ? 0.24 : 0.035,
      },
      bloom: { threshold: is1Bit ? 1.45 : 1.02, intensity: is1Bit ? 0.04 : 0.42, radius: is1Bit ? 4 : 5, halo: 0 },
      toe: [0.006, 0.006, 0.006, 4],
      litClamp: is1Bit ? 0.94 : 1.00,
      emissiveGain: is1Bit ? 0.30 : 0.48,
      grade: { exposure: is1Bit ? 1.14 : 1.0, saturation: 0, contrast: is1Bit ? 1.06 : 1.08, dither: is1Bit ? 0.95 : 0.34 },
    });
  }

  function applyLightMode() {
    const env = buildEnv();
    app.renderer.setEnvironment(env);
    app.renderer.preloadPalette(env.palette);
  }

  function syncDebugBanner() {
    const el = typeof document !== 'undefined' ? document.getElementById('dbg') : null;
    if (!el) return;
    if (uiState.debugMode === 0) {
      el.style.display = 'none';
    } else {
      el.textContent = `调试视图：${DEBUG_VIEW_CN[DEBUG_VIEWS[uiState.debugMode]] || DEBUG_VIEWS[uiState.debugMode]}  ·  按 [G] 或点击退出`;
      el.style.display = 'block';
    }
  }

  function setDebugModeByName(name) {
    const idx = DEBUG_VIEWS.indexOf(String(name || '').toLowerCase());
    uiState.debugMode = idx >= 0 ? idx : 0;
    app.renderer.debugView = DEBUG_VIEWS[uiState.debugMode];
    syncDebugBanner();
  }

  function cycleDebugView() {
    uiState.debugMode = (uiState.debugMode + 1) % DEBUG_VIEWS.length;
    app.renderer.debugView = DEBUG_VIEWS[uiState.debugMode];
    syncDebugBanner();
    showToast(`调试视图: ${DEBUG_VIEW_CN[DEBUG_VIEWS[uiState.debugMode]] || DEBUG_VIEWS[uiState.debugMode]}`, 1.5);
  }

  function toggleLightMode() {
    uiState.lightMode = uiState.lightMode === 0 ? 1 : 0;
    applyLightMode();
    showToast(uiState.lightMode === 1 ? '画风切换: 纯 1-BIT 黑白' : '画风切换: 黑白水墨', 1.7);
    playSfx('ui');
  }

  function toggleMute() {
    uiState.muted = !uiState.muted;
    showToast(uiState.muted ? '音效已静音' : '音效已开启', 1.4);
    if (!uiState.muted) playSfx('ui');
  }

  function doResetSave() {
    state = resetState(seed);
    camY = 0;
    targetCamY = 0;
    uiState.mode = 'idle';
    uiState.selectedSlot = null;
    if (shipSurface) syncShipLayer(shipSurface, state, app, true);
    showToast('战舰已重置至开局第1分钟', 2.0);
    playSfx('weld');
  }

  function buildReadOnlyState() {
    const sum = getWorldSummary(state);
    return Object.freeze({
      decks: sum.decks,
      rooms: sum.rooms,
      mergedCount: sum.mergedCount,
      synergyCount: sum.synergyCount,
      cats: sum.cats,
      maxCats: sum.maxCats,
      alloy: sum.alloy,
      alloyPerSec: sum.alloyPerSec,
      camY: Math.round(camY),
      maxCamY: Math.round(getMaxCamY(state)),
      lightsUsed: lastLightsUsed,
      lightMode: uiState.lightMode === 1 ? '1bit' : 'mono8',
      debugView: DEBUG_VIEWS[uiState.debugMode] || 'final',
      goldWreckAvailable: sum.goldWreckAvailable,
      goldWreckPhase: sum.goldWreckPhase,
      raiderActive: sum.raiderActive,
      spaceItems: state.spaceItems ? state.spaceItems.length : 0,
      missingGlyphs: typeof font.missingGlyphs === 'function' ? font.missingGlyphs().length : 0,
    });
  }

  // ---- Hit-Testing Helpers ----
  function getActiveHudTop() {
    if (uiState.mode === 'picker') return PICKER_Y;
    if (uiState.mode === 'inspector') return INSPECTOR_Y;
    return FOOTER_Y;
  }

  function isPointOnShipBody(wx, wy) {
    const shipBot = getShipBottomY(state) + 34 + THRUSTER_H;
    return wx >= SHIP_X && wx <= 328 && wy >= DECK0_Y - 10 && wy <= shipBot;
  }

  // ---- UI Click Handler (screen coordinates vx, vy) ----
  function handleUiClick(vx, vy) {
    // 1) Compact 2x4 Room Picker Bar (y = PICKER_Y .. H)
    if (uiState.mode === 'picker' && vy >= PICKER_Y) {
      if (vx >= 330 && vy <= PICKER_Y + 18) {
        uiState.mode = 'idle';
        uiState.selectedSlot = null;
        playSfx('ui');
        return true;
      }
      const gridTop = PICKER_Y + 18;
      const cellW = PICKER_CELL_W;
      const cellH = PICKER_CELL_H;
      const startX = 8;
      for (let i = 0; i < ROOM_ORDER.length; i++) {
        const gx = i % 4;
        const gy = Math.floor(i / 4);
        const cx = startX + gx * (cellW + 2);
        const cy = gridTop + gy * (cellH + 3);
        if (vx >= cx && vx <= cx + cellW && vy >= cy && vy <= cy + cellH) {
          const typeId = ROOM_ORDER[i];
          const slot = uiState.selectedSlot;
          if (slot) {
            const res = buildRoom(state, slot.deck, slot.col, typeId, rng, hooks);
            if (res && res.ok) {
              uiState.mode = 'idle';
              uiState.selectedSlot = null;
            }
          }
          return true;
        }
      }
      return true;
    }

    // 2) Compact 1-Row Room Inspector Strip (y = INSPECTOR_Y .. FOOTER_Y)
    if (uiState.mode === 'inspector' && vy >= INSPECTOR_Y && vy < FOOTER_Y) {
      const slot = uiState.selectedSlot;
      if (vx >= 328) {
        uiState.mode = 'idle';
        uiState.selectedSlot = null;
        playSfx('ui');
        return true;
      }
      if (vx >= 220 && vx <= 326 && slot) {
        upgradeRoom(state, slot.deck, slot.col, rng, hooks);
        return true;
      }
      return true;
    }

    // 3) Default Slim Footer Strip (y = FOOTER_Y .. H)
    if (vy >= FOOTER_Y) {
      if (vx >= 6 && vx <= 88 && vy >= FOOTER_Y + 5) {
        toggleLightMode();
        return true;
      }
      if (vx >= 90 && vx <= 128 && vy >= FOOTER_Y + 5) {
        toggleMute();
        return true;
      }
      // Single quiet bottom-right GOLD WRECK (AD) button
      if (vx >= 234 && vx <= 354 && vy >= FOOTER_Y + 4) {
        const gw = state.goldWreck;
        if (gw && gw.available && gw.phase === 'drifting') {
          const res = triggerGoldWreckAd(state, rng, hooks);
          if (res && res.ok) {
            targetCamY = 0; // smoothly glide up to watch the Gold Wreck salvage frenzy!
          }
        } else if (gw && gw.phase === 'frenzy') {
          showToast('正在全力拆解黄金废舰...', 1.3);
        } else {
          playSfx('ui');
          const eta = gw ? Math.max(1, Math.ceil(gw.nextSpawnIn || 0)) : 18;
          showToast(`黄金废舰还有 ${eta}秒 抵达`, 1.4);
        }
        return true;
      }
      return true;
    }
    return false;
  }

  // ---- World Tap Handler ----
  function handleWorldTap(vx, vy) {
    const wx = vx;
    const wy = vy + camY;

    // 1) Tap salvage on floating space items, raider skiff, or impostor cat
    const swiped = swipeSalvage(state, vx - 6, vy - 6, vx + 6, vy + 6, camY, rng, hooks);
    if (swiped && swiped.hits > 0) {
      uiState.swipeTrail.push({ x: wx - 8, y: wy - 4, life: 0.25 });
      uiState.swipeTrail.push({ x: wx + 8, y: wy + 4, life: 0.28 });
      return;
    }

    // 2) Tap on cats: ONLY special interactive cats (Impostor or woke napping Slacker) block Room Inspector!
    //    Normal cats inside a built room still give a happy pet reaction AND let the tap open the Room Inspector.
    const catHit = tapCat(state, wx, wy, rng, hooks);
    if (catHit && catHit.hit) {
      const isSpecial = Boolean(
        (catHit.cat && catHit.cat.isImpostor) ||
        (catHit.result && catHit.result.kind === 'woke_slacker')
      );
      if (isSpecial) return;
    }

    // 3) Tap on ship room, empty `+ BUILD` slot, or bottom `+ EXPAND DECK` blueprint slot
    const hit = hitTestShipSlot(state, wx, wy);
    if (hit) {
      if (hit.kind === 'expand') {
        const res = expandDeck(state, rng, hooks);
        if (res && res.ok) {
          uiState.mode = 'idle';
          uiState.selectedSlot = null;
          const newMax = getMaxCamY(state);
          targetCamY = clamp(Math.max(targetCamY + DECK_H * 0.85, newMax - 40), 0, newMax);
        }
        return;
      }
      if (hit.kind === 'empty') {
        uiState.selectedSlot = { deck: hit.deck, col: hit.col };
        uiState.mode = 'picker';
        if (!(catHit && catHit.hit)) playSfx('ui');
        return;
      }
      if (hit.kind === 'room') {
        uiState.selectedSlot = { deck: hit.deck, col: hit.col };
        uiState.mode = 'inspector';
        if (!(catHit && catHit.hit)) playSfx('ui');
        return;
      }
    }

    // If we petted an EVA cat outside the ship, don't fall through to close UI
    if (catHit && catHit.hit) return;

    // 4) Tap open space -> close picker / inspector cleanly
    if (uiState.mode !== 'idle') {
      uiState.mode = 'idle';
      uiState.selectedSlot = null;
      playSfx('ui');
    }
  }

  // ---- UI Theme ----
  const uiTheme = createUiTheme({
    ink: 0x141414, fill: 0x141414, fillAlpha: 0.96,
    frame: 0xf4f4f4, frameLo: 0x6e6e6e, inner: 0x242424,
    text: 0xf4f4f4, textHi: 0xf4f4f4, textDim: 0x9e9e9e,
    accent: 0xf4f4f4, barFrom: 0xd0d0d0, barTo: 0xf4f4f4,
  });

  // Expose strictly READ-ONLY window.__V2_STATE__ getter for QA verification (no cheats!)
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, '__V2_STATE__', {
      configurable: true,
      enumerable: true,
      get() {
        return buildReadOnlyState();
      },
    });
  }

  const scene = {
    camera: { x: 0, y: 0, shakeX: 0, shakeY: 0 },

    enter() {
      // Load saved ship unless ?reset=1 or ?seed= explicitly requests fresh deterministic run
      const forceReset = app.param('reset', false) || (app.params && app.params.raw && app.params.raw.seed !== undefined);
      if (!forceReset) {
        const loaded = loadState(seed);
        if (loaded && Array.isArray(loaded.decks) && loaded.decks.length > 0) {
          state = loaded;
        }
      }

      // Build 2-layer scene: deep-space starfield + ringed planet (Z.SKY) and live PixelBuf modular warship (Sobel normals!)
      shipSurface = createShipSurface(seed);
      syncShipLayer(shipSurface, state, app, true);

      // URL params: ?palette=mono1bit (or ?mode=1bit) & ?debug=light|normal|occluder
      const palParam = String(app.param('palette', '') || app.param('mode', '')).toLowerCase();
      if (palParam === 'mono1bit' || palParam === '1bit') {
        uiState.lightMode = 1;
      }
      applyLightMode();

      const dbgParam = String(app.param('debug', '') || app.param('view', '')).toLowerCase();
      if (dbgParam && dbgParam !== 'final') {
        setDebugModeByName(dbgParam);
      } else {
        syncDebugBanner();
      }
    },

    update(dt) {
      simTime += dt;
      const inp = app.input;
      const maxCamY = getMaxCamY(state);

      // 1) Keyboard shortcuts & camera vertical scroll (W/S/ArrowUp/ArrowDown)
      if (inp) {
        if (inp.pressed('toggleLight')) { unlockAudioOnGesture(); toggleLightMode(); }
        if (inp.pressed('cycleDebug')) { unlockAudioOnGesture(); cycleDebugView(); }
        if (inp.pressed('toggleMute')) { toggleMute(); if (!uiState.muted) unlockAudioOnGesture(); }
        if (inp.pressed('resetSave')) { unlockAudioOnGesture(); doResetSave(); }

        const scrollSpeed = 240;
        if (inp.down('up')) targetCamY = clamp(targetCamY - scrollSpeed * dt, 0, maxCamY);
        if (inp.down('down')) targetCamY = clamp(targetCamY + scrollSpeed * dt, 0, maxCamY);

        // 2) Pointer / Touch / Wheel handling
        const ptr = inp.pointer;
        if (ptr) {
          if (ptr.wheel) {
            targetCamY = clamp(targetCamY + ptr.wheel * 0.45, 0, maxCamY);
          }

          // Hover tracking
          if (ptr.inside && ptr.x >= 0 && ptr.y >= 0 && ptr.y < getActiveHudTop()) {
            const h = hitTestShipSlot(state, ptr.x, ptr.y + camY);
            uiState.hoverExpand = Boolean(h && h.kind === 'expand');
            uiState.hoverSlot = (h && h.kind !== 'expand') ? { deck: h.deck, col: h.col } : null;
          } else {
            uiState.hoverExpand = false;
            uiState.hoverSlot = null;
          }

          // Pointer down
          if (ptr.pressed) {
            unlockAudioOnGesture();
            if (uiState.debugMode !== 0) {
              setDebugModeByName('final');
              showToast('调试视图: 关闭', 1.2);
            } else if (ptr.y >= getActiveHudTop()) {
              handleUiClick(ptr.x, ptr.y);
              uiState.dragActive = false;
              uiState.dragKind = 'none';
            } else {
              uiState.dragActive = true;
              uiState.dragStartX = ptr.x;
              uiState.dragStartY = ptr.y;
              uiState.dragPrevX = ptr.x;
              uiState.dragPrevY = ptr.y;
              uiState.dragMoved = 0;
              uiState.dragStartedOnShip = isPointOnShipBody(ptr.x, ptr.y + camY);
              uiState.dragKind = 'pending';
            }
          }

          // Pointer held / dragging
          if (ptr.down && uiState.dragActive) {
            const dx = ptr.x - uiState.dragPrevX;
            const dy = ptr.y - uiState.dragPrevY;
            const stepDist = Math.hypot(dx, dy);
            uiState.dragMoved += stepDist;

            if (stepDist > 0.5) {
              if (uiState.dragKind === 'pending') {
                const sw = swipeSalvage(state, uiState.dragPrevX, uiState.dragPrevY, ptr.x, ptr.y, camY, rng, hooks);
                if ((sw && sw.hits > 0) || (!uiState.dragStartedOnShip && uiState.dragMoved >= 6)) {
                  uiState.dragKind = 'swipe';
                  uiState.swipeTrail.push({ x: uiState.dragPrevX, y: uiState.dragPrevY + camY, life: 0.25 });
                  uiState.swipeTrail.push({ x: ptr.x, y: ptr.y + camY, life: 0.28 });
                } else if (uiState.dragStartedOnShip && uiState.dragMoved >= 7) {
                  uiState.dragKind = 'scroll';
                  targetCamY = clamp(targetCamY - dy, 0, maxCamY);
                }
              } else if (uiState.dragKind === 'swipe') {
                uiState.swipeTrail.push({ x: ptr.x, y: ptr.y + camY, life: 0.28 });
                if (uiState.swipeTrail.length > 24) uiState.swipeTrail.shift();
                swipeSalvage(state, uiState.dragPrevX, uiState.dragPrevY, ptr.x, ptr.y, camY, rng, hooks);
              } else if (uiState.dragKind === 'scroll') {
                targetCamY = clamp(targetCamY - dy, 0, maxCamY);
              }
            }
            uiState.dragPrevX = ptr.x;
            uiState.dragPrevY = ptr.y;
          }

          // Pointer released: only run handleWorldTap when gesture never entered 'swipe' or 'scroll'
          if (ptr.released && uiState.dragActive) {
            if (uiState.dragMoved < 9 && uiState.dragKind === 'pending') {
              handleWorldTap(ptr.x, ptr.y);
            }
            uiState.dragActive = false;
            uiState.dragKind = 'none';
          }
        }
      }

      // 3) Smooth camera easing & sync state.camY (recompute live maxCamY in case expandDeck just ran!)
      const liveMaxCamY = getMaxCamY(state);
      targetCamY = clamp(targetCamY, 0, liveMaxCamY);
      camY += (targetCamY - camY) * Math.min(1, dt * 14);
      if (Math.abs(targetCamY - camY) < 0.2) camY = targetCamY;
      scene.camera.y = Math.round(camY);
      state.camY = scene.camera.y;

      // 4) Step simulation world & sync PixelBuf modular warship layer whenever layout/clutter/synergy changes
      stepWorld(state, dt, rng, hooks);
      if (shipSurface) {
        syncShipLayer(shipSurface, state, app, false);
      }

      // 5) Screen shake driven by world climax events (read by app.js via camera.shakeX/Y!)
      if (state.shake > 0.1) {
        const mag = state.shake;
        scene.camera.shakeX = (rng() - 0.5) * mag * 2;
        scene.camera.shakeY = (rng() - 0.5) * mag * 2;
      } else {
        scene.camera.shakeX = 0;
        scene.camera.shakeY = 0;
      }

      // 6) Decay swipe trail & UI-local toast
      for (let i = uiState.swipeTrail.length - 1; i >= 0; i--) {
        uiState.swipeTrail[i].life -= dt;
        if (uiState.swipeTrail[i].life <= 0) uiState.swipeTrail.splice(i, 1);
      }
      if (uiState.toast) {
        uiState.toast.life -= dt;
        if (uiState.toast.life <= 0) uiState.toast = null;
      }
    },

    render(r) {
      const res = renderWorld(r, state, uiState, simTime, scene.camera.y);
      lastLightsUsed = res ? res.lightsUsed : 0;
    },

    drawUi(ui) {
      const is1Bit = uiState.lightMode === 1;
      const cDim = is1Bit ? 0xf4f4f4 : 0x9c9c9c;
      const cBorderLo = is1Bit ? 0xf4f4f4 : 0x626262;
      const cFillLo = is1Bit ? 0x141414 : 0x222222;
      const hudTop = getActiveHudTop();
      const cam = scene.camera.y;
      const decks = state.decks || [];
      const sum = getWorldSummary(state);

      // =========================================================================
      // 1) TOP-LEFT SAFE TELEMETRY (x=8..178; right half clean for WeChat capsule!)
      // =========================================================================
      uiText(ui, `合金 ${sum.alloy}`, 8, 5, uiTheme, { font: FONT_CN_BOLD });
      uiText(ui, `+${sum.alloyPerSec}/秒 ${sum.decks}层 猫${sum.activeCats}/${sum.maxCats}`, 8, 20, uiTheme, { font: FONT_CN, color: cDim });
      const badgeLine = `${is1Bit ? '纯1-BIT' : '黑白水墨'}${sum.mergedCount > 0 ? ` 合体:${sum.mergedCount}` : ''}${sum.synergyCount > 0 ? ` 联动:${sum.synergyCount}` : ''}`;
      uiText(ui, badgeLine, 8, 34, uiTheme, { font: FONT_CN, color: cDim });

      // =========================================================================
      // 2) WORLD-PROJECTED LABELS (Rooms, + 建造, + 扩建, Bubbles, Floaters)
      // =========================================================================
      for (let d = 0; d < decks.length; d++) {
        const deckTopScr = DECK0_Y + d * DECK_H - cam;
        const floorScr = deckFloorY(d) - cam;
        if (floorScr < 46 || deckTopScr > hudTop - 10) continue;

        const r0 = decks[d].slots[0];
        const r1 = decks[d].slots[1];
        const isMerged = Boolean(r0 && r0.merged);
        const cols = isMerged ? [0] : [0, 1];

        for (const col of cols) {
          const rm = col === 0 ? r0 : r1;
          const rx = COL_X[col];
          const rw = isMerged ? MERGED_W : COL_W;
          const rcx = rx + Math.floor(rw / 2);

          if (!rm) {
            const ly = Math.round(deckTopScr + 27);
            if (ly >= 46 && ly <= hudTop - 16) {
              const bTxt = '+ 建造';
              const bw = font.measure(bTxt, FONT_CN) + 10;
              const bx = Math.round(rcx - bw / 2);
              const by = ly - 2;
              ui.rect(bx, by, bw, 15, 0x141414, 0.94);
              if (is1Bit) {
                ui.rect(bx, by, bw, 1, 0xf4f4f4, 0.9);
                ui.rect(bx, by + 14, bw, 1, 0xf4f4f4, 0.9);
              }
              font.draw(ui, bTxt, rcx, ly, { font: FONT_CN, color: is1Bit ? 0xf4f4f4 : 0xd8d8d8, align: 'center' });
            }
          } else {
            const def = ROOM_TYPES[rm.typeId] || { name: rm.typeId, grandName: rm.typeId };
            const title = isMerged ? def.grandName : def.name;
            const sy = Math.round(deckTopScr + 1);
            if (sy >= 44 && sy <= hudTop - 16) {
              // v1-style crisp chalk-white beveled industrial Chinese room placard!
              const label = `${title} L${rm.lv}`;
              const textW = font.measure(label, FONT_CN);
              const hasSyn = Boolean(rm.synergies && rm.synergies.length > 0);
              const maxTagW = rw - (hasSyn ? 36 : 8);
              const tagW = Math.min(maxTagW, textW + 8);
              const px = rx + 4;
              // 1px dark drop shadow + beveled chalk-white plate (1px notched corners)
              ui.rect(px + 1, sy + 14, tagW - 2, 1, 0x141414, 0.9);
              ui.rect(px + 1, sy, tagW - 2, 14, 0xf4f4f4, 1);
              ui.rect(px, sy + 1, tagW, 12, 0xf4f4f4, 1);
              font.draw(ui, label, px + Math.floor(tagW / 2), sy + 1, { font: FONT_CN, color: 0x141414, align: 'center' });
              if (hasSyn) {
                const synTxt = '联动';
                const synW = font.measure(synTxt, FONT_CN) + 6;
                const sx2 = rx + rw - synW - 3;
                ui.rect(sx2 + 1, sy, synW - 2, 14, 0x141414, 0.95);
                ui.rect(sx2, sy + 1, synW, 12, 0x141414, 0.95);
                ui.rect(sx2 + 1, sy, synW - 2, 1, 0xf4f4f4, 1);
                ui.rect(sx2 + 1, sy + 13, synW - 2, 1, 0xf4f4f4, 1);
                font.draw(ui, synTxt, sx2 + Math.floor(synW / 2), sy + 1, { font: FONT_CN, color: 0xf4f4f4, align: 'center' });
              }
            }
          }
        }
      }

      // `+ 扩建第N层` Blueprint Label right above bottom thrusters (with crisp #141414 backing pill!)
      const expRect = getExpandSlotRect(state);
      const expScrY = Math.round(expRect.y - cam);
      if (expScrY >= 46 && expScrY + expRect.h <= hudTop - 2) {
        const expCost = getExpandDeckCost(state);
        const canAfford = (state.alloy || 0) >= expCost;
        const expTxt = `+ 扩建第${decks.length + 1}层 (${expCost}合金)`;
        const expCx = expRect.x + Math.floor(expRect.w / 2);
        const expPillW = Math.min(expRect.w - 8, font.measure(expTxt, FONT_CN) + 14);
        const expPx = Math.round(expCx - expPillW / 2);
        const expPy = expScrY + 6;
        ui.rect(expPx, expPy, expPillW, 16, 0x141414, 0.94);
        if (is1Bit || canAfford) {
          ui.rect(expPx, expPy, expPillW, 1, 0xf4f4f4, 0.85);
          ui.rect(expPx, expPy + 15, expPillW, 1, 0xf4f4f4, 0.85);
        }
        font.draw(ui, expTxt, expCx, expPy + 2, {
          font: FONT_CN,
          color: (canAfford || is1Bit) ? 0xf4f4f4 : cDim,
          align: 'center',
        });
      }

      // Cat Speech Bubbles (anchor 16px bubble BOTTOM at bb.y so bubbles sit cleanly ABOVE 22px chibi hats!)
      const maxCamForClamp = getMaxCamY(state);
      const rightPad = maxCamForClamp > 8 ? 10 : 6;
      const bubbles = state.bubbles || [];
      for (let i = 0; i < bubbles.length; i++) {
        const bb = bubbles[i];
        const by0 = Math.round(bb.y - cam) - 16;
        if (by0 < 46 || by0 > hudTop - 18) continue;
        const txt = String(bb.text || '');
        if (!txt) continue;
        const tw = font.measure(txt, FONT_CN) + 8;
        const bx = Math.round(clamp(bb.x - tw / 2, 6, W - tw - rightPad));
        ui.rect(bx, by0, tw, 16, 0x141414, 0.95);
        ui.rect(bx, by0, tw, 1, 0xf4f4f4, 1);
        ui.rect(bx, by0 + 15, tw, 1, 0xf4f4f4, 1);
        ui.rect(bx, by0, 1, 16, 0xf4f4f4, 1);
        ui.rect(bx + tw - 1, by0, 1, 16, 0xf4f4f4, 1);
        font.draw(ui, txt, bx + 4, by0 + 2, { font: FONT_CN, color: 0xf4f4f4 });
      }

      // World Floating Text Popups (`state.floaters`: +合金, 合体!, 联动!, 新猫!)
      const floaters = state.floaters || [];
      for (let i = 0; i < floaters.length; i++) {
        const fl = floaters[i];
        const py = Math.round(fl.y - cam);
        if (py < 46 || py > hudTop - 16) continue;
        const txt = String(fl.text || '');
        if (!txt) continue;
        const tw = Math.min(W - 16, font.measure(txt, FONT_CN) + 8);
        const px = Math.round(clamp(fl.x, Math.ceil(tw / 2) + 4, W - Math.ceil(tw / 2) - rightPad));
        const bx = Math.round(px - tw / 2);
        const by = py - 2;
        ui.rect(bx, by, tw, 15, 0x141414, 0.94);
        if (fl.bright) {
          ui.rect(bx, by, tw, 1, 0xf4f4f4, 0.9);
          ui.rect(bx, by + 14, tw, 1, 0xf4f4f4, 0.9);
        }
        font.draw(ui, txt, px, py, { font: FONT_CN, color: 0xf4f4f4, align: 'center' });
      }

      // Subtle Vertical Scrollbar Indicator (far right edge x=354 when ship exceeds viewport)
      const maxCam = maxCamForClamp;
      if (maxCam > 8) {
        const trackY = 54;
        const trackH = hudTop - trackY - 12;
        const thumbH = Math.max(22, Math.round(trackH * (H / (H + maxCam))));
        const thumbY = trackY + Math.round((cam / maxCam) * (trackH - thumbH));
        ui.rect(354, trackY, 2, trackH, 0x2c2c2c, 0.85);
        ui.rect(353, thumbY, 4, thumbH, 0xf4f4f4, 0.92);
      }

      // Floating Toast Banner (prefer UI-local override, else world state.toast)
      const activeToast = uiState.toast || state.toast;
      if (activeToast && activeToast.text) {
        const tTxt = String(activeToast.text);
        const tw = Math.min(W - 12, font.measure(tTxt, FONT_CN) + 14);
        const tx = Math.round((W - tw) / 2);
        const ty = hudTop - 22;
        panel(ui, tx, ty, tw, 18, { fill: 0x141414, fillAlpha: 0.96, frame: 0xf4f4f4 });
        font.draw(ui, tTxt, W / 2, ty + 3, { font: FONT_CN, color: 0xf4f4f4, align: 'center' });
      }

      // =========================================================================
      // 3) COMPACT BOTTOM UI: ROOM PICKER OR ROOM INSPECTOR OR SLIM FOOTER
      // =========================================================================
      if (uiState.mode === 'picker' && uiState.selectedSlot) {
        ui.rect(0, PICKER_Y, W, H - PICKER_Y, 0x141414, 1);
        ui.rect(0, PICKER_Y, W, 1, 0xf4f4f4, 1);
        font.draw(ui, `建造 第${uiState.selectedSlot.deck + 1}层 · ${uiState.selectedSlot.col + 1}号舱位`, 10, PICKER_Y + 3, {
          font: FONT_CN, color: 0xf4f4f4,
        });
        panel(ui, 334, PICKER_Y + 2, 20, 14, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });
        font.draw(ui, 'X', 344, PICKER_Y + 6, { font: FONT_TINY, color: 0xf4f4f4, align: 'center' });

        const gridTop = PICKER_Y + 18;
        const cellW = PICKER_CELL_W;
        const cellH = PICKER_CELL_H;
        const startX = 8;
        for (let i = 0; i < ROOM_ORDER.length; i++) {
          const typeId = ROOM_ORDER[i];
          const def = ROOM_TYPES[typeId];
          const cost = getRoomBuildCost(state, typeId);
          const afford = (state.alloy || 0) >= cost;
          const gx = i % 4;
          const gy = Math.floor(i / 4);
          const cx = startX + gx * (cellW + 2);
          const cy = gridTop + gy * (cellH + 3);

          panel(ui, cx, cy, cellW, cellH, {
            fill: afford ? 0x1e1e1e : 0x141414,
            fillAlpha: 1,
            frame: afford ? 0xf4f4f4 : cBorderLo,
          });
          const badge = SHELL_BADGE[def.shell] || '钢';
          ui.rect(cx + cellW - 16, cy + 3, 13, 14, afford ? 0xf4f4f4 : cBorderLo, 1);
          font.draw(ui, badge, cx + cellW - 10, cy + 4, { font: FONT_CN, color: 0x141414, align: 'center' });

          const shortName = PICKER_LABEL[typeId] || def.name;
          font.draw(ui, shortName, cx + 4, cy + 4, { font: FONT_CN, color: afford ? 0xf4f4f4 : cDim });
          font.draw(ui, `${cost}合金`, cx + 4, cy + 18, { font: FONT_CN, color: afford ? 0xf4f4f4 : cDim });
          font.draw(ui, def.short, cx + 4, cy + 32, { font: FONT_CN, color: cDim });
        }
        return;
      }

      // Optional 1-Row Room Inspector Strip above Footer
      if (uiState.mode === 'inspector' && uiState.selectedSlot) {
        const rm = getRoomAt(state, uiState.selectedSlot.deck, uiState.selectedSlot.col);
        if (rm) {
          const def = ROOM_TYPES[rm.typeId];
          const upCost = getRoomUpgradeCost(rm);
          const canUp = rm.lv < MAX_ROOM_LEVEL && (state.alloy || 0) >= upCost;
          const synNames = (rm.synergies || []).map((id) => (SYNERGIES[id] ? SYNERGIES[id].name : id)).join('+');

          ui.rect(0, INSPECTOR_Y, W, FOOTER_Y - INSPECTOR_Y, 0x141414, 1);
          ui.rect(0, INSPECTOR_Y, W, 1, 0xf4f4f4, 1);
          const title = `${rm.merged ? def.grandName : def.name} LV.${rm.lv}`;
          font.draw(ui, title, 10, INSPECTOR_Y + 7, { font: FONT_CN_BOLD, color: 0xf4f4f4 });
          font.draw(ui, synNames ? `联动: ${synNames}` : `+${rm.outputPerSec.toFixed(1)}/秒 · ${def.desc}`, 10, INSPECTOR_Y + 26, { font: FONT_CN, color: cDim });

          if (rm.lv >= MAX_ROOM_LEVEL) {
            panel(ui, 224, INSPECTOR_Y + 9, 100, 29, { fill: cFillLo, fillAlpha: 1, frame: cBorderLo });
            font.draw(ui, '已满级 LV.5', 274, INSPECTOR_Y + 18, { font: FONT_CN, color: cDim, align: 'center' });
          } else {
            panel(ui, 224, INSPECTOR_Y + 9, 100, 29, { fill: canUp ? 0xf4f4f4 : cFillLo, fillAlpha: 1, frame: canUp ? 0xf4f4f4 : cBorderLo });
            font.draw(ui, `升级 ${upCost}`, 274, INSPECTOR_Y + 18, { font: FONT_CN, color: canUp ? 0x141414 : cDim, align: 'center' });
          }
          panel(ui, 330, INSPECTOR_Y + 9, 22, 29, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });
          font.draw(ui, 'X', 341, INSPECTOR_Y + 20, { font: FONT_UI, color: 0xf4f4f4, align: 'center' });
        }
      }

      // Default Slim Footer Strip (y = FOOTER_Y .. H)
      ui.rect(0, FOOTER_Y, W, H - FOOTER_Y, 0x141414, 1);
      ui.rect(0, FOOTER_Y, W, 1, 0xf4f4f4, 1);

      // Left subtle controls: [L] 黑白水墨 / 1-BIT + [M] 音效
      panel(ui, 8, FOOTER_Y + 7, 78, 27, { fill: 0x141414, fillAlpha: 1, frame: 0xf4f4f4 });
      font.draw(ui, is1Bit ? '[L]1-BIT' : '[L]水墨', 47, FOOTER_Y + 15, { font: FONT_CN, color: 0xf4f4f4, align: 'center' });

      panel(ui, 92, FOOTER_Y + 7, 34, 27, { fill: 0x141414, fillAlpha: 1, frame: cBorderLo });
      font.draw(ui, uiState.muted ? '静音' : '音效', 109, FOOTER_Y + 15, { font: FONT_CN, color: uiState.muted ? cDim : 0xf4f4f4, align: 'center' });

      // Center compact control hint
      font.draw(ui, '划屏捞资源', 180, FOOTER_Y + 8, { font: FONT_CN, color: 0xf4f4f4, align: 'center' });
      font.draw(ui, '点空槽建房', 180, FOOTER_Y + 22, { font: FONT_CN, color: cDim, align: 'center' });

      // Right SINGLE QUIET AD SLOT: `黄金废舰(广告)`
      const gw = state.goldWreck || {};
      if (gw.phase === 'frenzy') {
        const prog = clamp((gw.frenzyTimer || 0) / Math.max(0.2, gw.frenzyDur || 2.5), 0, 1);
        panel(ui, 236, FOOTER_Y + 6, 116, 29, { fill: cFillLo, fillAlpha: 1, frame: 0xf4f4f4 });
        ui.rect(237, FOOTER_Y + 7, Math.round(114 * prog), 27, 0xf4f4f4, is1Bit ? 0.5 : 0.28);
        font.draw(ui, '狂吸拆解中!', 294, FOOTER_Y + 15, { font: FONT_CN_BOLD, color: 0xf4f4f4, align: 'center' });
      } else if (gw.available && gw.phase === 'drifting') {
        // Bright inverted chalk-white plate ONLY when Gold Wreck is overhead!
        panel(ui, 236, FOOTER_Y + 6, 116, 29, { fill: 0xf4f4f4, fillAlpha: 1, frame: 0xf4f4f4 });
        font.draw(ui, '黄金废舰(广告)', 294, FOOTER_Y + 15, { font: FONT_CN_BOLD, color: 0x141414, align: 'center' });
      } else {
        const eta = typeof gw.nextSpawnIn === 'number' ? Math.max(1, Math.ceil(gw.nextSpawnIn)) : 0;
        panel(ui, 236, FOOTER_Y + 6, 116, 29, { fill: 0x141414, fillAlpha: 1, frame: cBorderLo });
        font.draw(ui, eta > 0 ? `黄金废舰 ${eta}秒` : '黄金废舰', 294, FOOTER_Y + 15, { font: FONT_CN, color: cDim, align: 'center' });
      }
    },

    time(t) {
      simTime = t;
    },

    inspect() {
      return buildReadOnlyState();
    },
  };

  return scene;
};

// ---- 3. Boot pixelcore App ----
const app = await createApp({
  canvas: document.getElementById('view'),
  width: W,
  height: H,
  scenes: { main: warshipV2Scene },
  initial: 'main',
  input: {
    actions: ['up', 'down', 'toggleLight', 'cycleDebug', 'toggleMute', 'resetSave'],
    keys: {
      KeyW: ['up'],
      ArrowUp: ['up'],
      KeyS: ['down'],
      ArrowDown: ['down'],
      KeyL: ['toggleLight'],
      KeyG: ['cycleDebug'],
      KeyM: ['toggleMute'],
      KeyR: ['resetSave'],
    },
  },
  audio: { manifest: {} },
});
app.start();
