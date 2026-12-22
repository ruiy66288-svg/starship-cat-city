// @ts-check
// STARSHIP CAT CITY v2.5 — NB3-Forged 2-Head-Tall Micro-Chibi Cat Astronauts
// Genuine NB3 monochrome chibi sprites (<=20x22, strict binary alpha, crisp 1px #141414 ink outlines)
// + procedural monochrome coat/hat tone variants + 5-Personality FSM + SSR & Impostor Specials.

import { CAT_PAL, CAT_SPRITES, decodeCatRle } from '../assets/cat_sprites.js';

// ---- 1. Exact Shared Grid Constants (synced with world.js & render.js) ----
export const SHIP_X = 48;
export const SHIP_RIGHT = 320;
export const ELEV_X = 72;
export const COL_X = [92, 204];
export const COL_W = 108;
export const MERGED_W = 220;
export const DECK0_Y = 220;
export const DECK_H = 58;
export const deckFloorY = (deck) => DECK0_Y + (deck + 1) * DECK_H - 8;

// ---- 2. Pure Monochrome Ink-Wash Palette & Procedural Coat Shade Variants ----
// Base palette indices from cat_sprites.js: 0=transparent, 1=ink(#141414), 2=dark(#3b3b3b),
// 3=mid(#7a7a7a), 4=light(#c8c8c8), 5=chalk(#f4f4f4)
export const CAT_TONES = [
  0,
  0x141414, // 1: crisp 1px dark ink outline & dot eyes (never altered!)
  0x3b3b3b, // 2: dark charcoal
  0x7a7a7a, // 3: mid gray
  0xc8c8c8, // 4: light silver
  0xf4f4f4, // 5: bright chalk white
  0xf4f4f4, // 6: emissive highlight
  0xd8d8d8, // 7: soft emissive glass/aura
];

// 4 tasteful pure-monochrome tone maps (preserve outline #141414 & bright eyes/face contrast!)
const SHADE_VARIANTS = {
  chalk:   [0, 0x141414, 0x3b3b3b, 0x7a7a7a, 0xc8c8c8, 0xf4f4f4],
  cow:     [0, 0x141414, 0x262626, 0x5c5c5c, 0xb8b8b8, 0xf4f4f4],
  tabby:   [0, 0x141414, 0x454545, 0x868686, 0xc2c2c2, 0xe8e8e8],
  siamese: [0, 0x141414, 0x303030, 0x6c6c6c, 0xd4d4d4, 0xf0f0f0],
};

export const CAT_W = 20;
export const CAT_H = 22;

// ---- 3. Combinatorial Trait Tables ----
export const EAR_TYPES = ['pointy', 'folded', 'tall', 'notched'];
export const FUR_PATTERNS = ['chalk', 'cow', 'tabby', 'siamese'];
export const EXPRESSIONS = ['dot', 'star', 'deadpan', 'happy', 'shades', 'shock'];
export const HATS = ['beanie', 'helmet', 'chef', 'hardhat', 'captain', 'fish_top', 'antenna', 'crown'];
export const PROPS = ['wrench', 'spatula', 'fish', 'mug', 'welder', 'box', 'laser', 'scanner'];

export const PERSONALITIES = {
  WORKAHOLIC: {
    id: 'WORKAHOLIC',
    label: 'WORKAHOLIC',
    speedMult: 1.35,
    outputMult: 1.25,
    prefProp: 'prop_toolrack',
    defaultExpr: 'dot',
    prefHats: ['hardhat', 'beanie', 'captain'],
    prefTools: ['wrench', 'welder', 'scanner'],
    bubbles: ['WORK!', 'GO!', 'WELD!', 'HUSTLE!'],
  },
  SLACKER: {
    id: 'SLACKER',
    label: 'SLACKER',
    speedMult: 0.84,
    outputMult: 0.92,
    prefProp: 'prop_pillow',
    defaultExpr: 'deadpan',
    prefHats: ['beanie', 'fish_top'],
    prefTools: ['mug', 'fish'],
    bubbles: ['Zzz', '5 MIN', 'NAP~', 'YAWN..'],
  },
  FOODIE: {
    id: 'FOODIE',
    label: 'FOODIE',
    speedMult: 1.06,
    outputMult: 1.05,
    prefProp: 'prop_fish_stack',
    defaultExpr: 'happy',
    prefHats: ['chef', 'fish_top', 'beanie'],
    prefTools: ['fish', 'spatula', 'mug'],
    bubbles: ['FISH?', 'YUM!', 'TUNA!', 'SNACK!'],
  },
  BOX_LOVER: {
    id: 'BOX_LOVER',
    label: 'BOX LOVER',
    speedMult: 0.96,
    outputMult: 1.02,
    prefProp: 'prop_box',
    defaultExpr: 'dot',
    prefHats: ['beanie', 'crown', 'hardhat'],
    prefTools: ['box', 'mug'],
    bubbles: ['BOX!', 'IF I FIT', 'COZY!', 'MINE!'],
  },
  CURIOUS: {
    id: 'CURIOUS',
    label: 'CURIOUS',
    speedMult: 1.12,
    outputMult: 1.08,
    prefProp: 'prop_plant',
    defaultExpr: 'star',
    prefHats: ['helmet', 'antenna', 'captain'],
    prefTools: ['scanner', 'laser', 'wrench'],
    bubbles: ['OOO!', 'STAR!', 'SHINY!', 'WHOA!'],
  },
};

export const PERSONALITY_KEYS = Object.keys(PERSONALITIES);

export const SSR_ARCHETYPES = [
  {
    id: 'four_arm_chef',
    name: '4-ARM CHEF',
    hat: 'chef',
    prop: 'spatula',
    expr: 'star',
    ear: 'pointy',
    fur: 'chalk',
    personality: 'FOODIE',
    bubbles: ['4X WOK!', 'MICHELIN!', 'SIZZLE!'],
  },
  {
    id: 'captain_shades',
    name: 'CAPTAIN SHADES',
    hat: 'captain',
    prop: 'laser',
    expr: 'shades',
    ear: 'tall',
    fur: 'cow',
    personality: 'WORKAHOLIC',
    bubbles: ['FULL AHEAD!', 'COOL.', 'ENGAGE!'],
  },
  {
    id: 'glow_core_cat',
    name: 'GLOW CORE CAT',
    hat: 'helmet',
    prop: 'scanner',
    expr: 'star',
    ear: 'notched',
    fur: 'siamese',
    personality: 'CURIOUS',
    bubbles: ['RADIANT!', 'OVERDRIVE!', 'PURR~'],
  },
];

const CAT_NAMES = [
  'MOCHI', 'BEAN', 'SOOT', 'INKY', 'TOFU', 'NIBBLE', 'BOLT', 'PIP',
  'MISO', 'DUST', 'CHIP', 'LUNA', 'TUNA', 'NOODLE', 'KIP', 'SPROUT',
  'PEBBLE', 'ORBIT', 'COSMO', 'FIZZ', 'CRUMB', 'BLIP', 'ZIGGY', 'PAWS',
];

// ---- 4. Pre-Decoded NB3 Chibi Sprite Compilation & Caching ----
const DECODED_SPRITES = {};

function getDecodedSprite(key) {
  if (DECODED_SPRITES[key]) return DECODED_SPRITES[key];
  const raw = CAT_SPRITES[key] || CAT_SPRITES.cat_beanie_a;
  const w = raw.w;
  const h = raw.h;
  const pixels = decodeCatRle(raw.rle, w * h);
  const emis = raw.emis_rle ? decodeCatRle(raw.emis_rle, w * h) : new Uint8Array(w * h);

  // Compile horizontal spans split into normal (emis===0) and emissive (emis>0) runs
  const normalSpans = [];
  const emisSpans = [];
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const idx = y * w + x;
      const t = pixels[idx];
      if (t === 0) { x++; continue; }
      const e = emis[idx];
      let len = 1;
      while (x + len < w && pixels[idx + len] === t && emis[idx + len] === e) len++;
      if (e > 0) {
        emisSpans.push([x, y, len, t, e]);
      } else {
        normalSpans.push([x, y, len, t, 0]);
      }
      x += len;
    }
  }

  const compiled = { w, h, pixels, emis, normalSpans, emisSpans };
  DECODED_SPRITES[key] = compiled;
  return compiled;
}

/**
 * Selects the exact NB3 chibi sprite archetype for a cat based on state, personality, hat & fur.
 */
export function selectCatSpriteKey(cat, animState = {}) {
  const pose = animState.pose || cat.pose || 'idle';
  const frame = (animState.frame ?? cat.animFrame ?? 0) & 1;

  if (cat.isImpostor) return 'cat_impostor';
  if (cat.isEva) return 'cat_eva';

  if (cat.isSSR) {
    if (cat.ssrId === 'four_arm_chef') return 'cat_ssr_chef';
    if (cat.ssrId === 'captain_shades') return 'cat_captain';
    if (cat.ssrId === 'glow_core_cat') return 'cat_eva';
    return 'cat_ssr_chef';
  }

  if (pose === 'nap') {
    if (cat.personality === 'BOX_LOVER') return 'cat_box';
    return 'cat_nap';
  }

  const hat = cat.hat || 'beanie';
  if (hat === 'beanie') return frame === 1 && pose === 'walk' ? 'cat_beanie_b' : (frame === 1 && pose === 'work' ? 'cat_beanie_b' : 'cat_beanie_a');
  if (hat === 'helmet') return 'cat_eva';
  if (hat === 'chef') return 'cat_chef';
  if (hat === 'hardhat') return 'cat_engineer';
  if (hat === 'captain') return 'cat_captain';

  // For open-head hats ('fish_top', 'antenna', 'crown'), showcase fur & personality archetypes!
  if (cat.personality === 'BOX_LOVER' && pose !== 'walk') return 'cat_box';
  if (cat.fur === 'tabby') return 'cat_tabby';
  if (cat.fur === 'cow') return 'cat_cow';
  return frame === 1 && pose === 'walk' ? 'cat_beanie_b' : 'cat_beanie_a';
}

/**
 * Exports a 20x22 padded Uint8Array (bottom-centered) of tone indices (0..5) for unit tests/previews.
 */
export function rasterizeCatPixels(cat, animState = {}) {
  const key = selectCatSpriteKey(cat, animState);
  const spr = getDecodedSprite(key);
  const out = new Uint8Array(CAT_W * CAT_H);
  const ox = Math.floor((CAT_W - spr.w) * 0.5);
  const oy = CAT_H - spr.h;
  for (let y = 0; y < spr.h; y++) {
    const dy = oy + y;
    if (dy < 0 || dy >= CAT_H) continue;
    for (let x = 0; x < spr.w; x++) {
      const dx = ox + x;
      if (dx < 0 || dx >= CAT_W) continue;
      out[dy * CAT_W + dx] = spr.pixels[y * spr.w + x];
    }
  }
  return out;
}

// ---- 5. Cat Factory ----
let _catSeq = 1;

function pick(arr, rng) {
  const r = typeof rng === 'function' ? rng() : Math.random();
  return arr[Math.floor(Math.max(0, Math.min(0.999999, r)) * arr.length)];
}

function rand(rng) {
  return typeof rng === 'function' ? rng() : Math.random();
}

/**
 * Creates a procedural micro-chibi cat astronaut backed by NB3 sprites + coat variants.
 * Supports opts: { deck, col, x, y, isEva, isSSR, isImpostor, hat, prop, ear, fur, expr, personality, name, ssrId }
 */
export function createCat(rng, opts = {}) {
  const isImpostor = !!opts.isImpostor;
  const isSSR = !isImpostor && !!opts.isSSR;
  const isEva = !isImpostor && !!opts.isEva;

  let ssrArchetype = null;
  if (isSSR) {
    ssrArchetype = opts.ssrId
      ? (SSR_ARCHETYPES.find((a) => a.id === opts.ssrId) || pick(SSR_ARCHETYPES, rng))
      : pick(SSR_ARCHETYPES, rng);
  }

  const pKey = opts.personality && PERSONALITIES[opts.personality]
    ? opts.personality
    : (ssrArchetype ? ssrArchetype.personality : pick(PERSONALITY_KEYS, rng));
  const pDef = PERSONALITIES[pKey];

  const deck = opts.deck ?? 0;
  const col = opts.col ?? (rand(rng) < 0.5 ? 0 : 1);
  const defaultX = isEva
    ? 342
    : (COL_X[col] + 24 + Math.floor(rand(rng) * (COL_W - 48)));
  const x = isEva ? Math.max(342, opts.x ?? defaultX) : (opts.x ?? defaultX);
  const y = opts.y ?? (isEva ? (DECK0_Y + 30) : deckFloorY(deck));

  const hat = opts.hat
    ?? (isEva ? 'helmet'
      : isImpostor ? 'beanie'
      : ssrArchetype ? ssrArchetype.hat
      : (rand(rng) < 0.68 ? pick(pDef.prefHats, rng) : pick(HATS, rng)));

  const prop = opts.prop
    ?? (isImpostor ? 'fish'
      : isEva ? pick(['wrench', 'scanner', 'welder'], rng)
      : ssrArchetype ? ssrArchetype.prop
      : (rand(rng) < 0.65 ? pick(pDef.prefTools, rng) : pick(PROPS, rng)));

  const ear = opts.ear ?? (ssrArchetype ? ssrArchetype.ear : pick(EAR_TYPES, rng));
  const fur = opts.fur ?? (ssrArchetype ? ssrArchetype.fur : pick(FUR_PATTERNS, rng));
  const baseExpr = opts.expr ?? (ssrArchetype ? ssrArchetype.expr : (isImpostor ? 'dot' : pDef.defaultExpr));

  const name = opts.name
    ?? (isImpostor ? 'TOTALLY CAT'
      : ssrArchetype ? ssrArchetype.name
      : pick(CAT_NAMES, rng));

  const speedMult = isImpostor ? 1.55 : (isSSR ? 1.25 : pDef.speedMult);
  const outputMult = isImpostor ? 0 : (isSSR ? 2.2 : pDef.outputMult);

  return {
    id: opts.id || `cat_${_catSeq++}`,
    name,
    personality: pKey,
    prefProp: pDef.prefProp,
    ear,
    fur,
    hat,
    prop,
    baseExpr,
    expr: baseExpr,
    isEva,
    isSSR,
    ssrId: ssrArchetype ? ssrArchetype.id : null,
    ssrTitle: ssrArchetype ? ssrArchetype.name : null,
    isImpostor,
    bonks: 0,
    speedMult,
    outputMult,
    // Spatial & FSM state
    deck,
    col,
    x,
    y,
    vx: 0,
    vy: 0,
    dir: rand(rng) < 0.5 ? 1 : -1,
    mode: isEva ? 'eva' : (isImpostor ? 'impostor_run' : 'idle'),
    pose: isEva ? 'idle' : (isImpostor ? 'walk' : 'idle'),
    targetDeck: deck,
    targetX: x,
    targetRoomType: null,
    nextMode: pKey === 'WORKAHOLIC' ? 'work' : 'idle',
    stateTimer: 0.25 + rand(rng) * 0.75,
    animTime: rand(rng) * 4.0,
    animFrame: 0,
    phase: rand(rng) * Math.PI * 2,
    exprTimer: 0,
    sparkTimer: 0.4 + rand(rng) * 0.6,
    bubbleTimer: 1.8 + rand(rng) * 4.2,
    bubble: null, // { text, life, maxLife }
    // EVA anchor (centered at x=342 with +/-4px sway -> 20px sprite stays in 328..356, clear of hull_right 312..328!)
    evaHomeX: isEva ? Math.max(342, x) : 342,
    evaHomeY: isEva ? y : DECK0_Y + 30,
    tetherX: isEva ? 327 : null,
    tetherY: isEva ? DECK0_Y + 26 : null,
    // Hop offset for tactile tap/bonk/box jumps
    hopY: 0,
    hopVy: 0,
  };
}

// ---- 6. Room & State Introspection Helpers (tolerant of world.js shapes) ----
function getDeckCount(state) {
  if (!state) return 1;
  if (Array.isArray(state.decks) && state.decks.length > 0) return state.decks.length;
  if (typeof state.deckCount === 'number' && state.deckCount > 0) return state.deckCount;
  return 1;
}

function getAllRooms(state) {
  const out = [];
  if (!state) return out;
  if (Array.isArray(state.rooms)) {
    for (const r of state.rooms) {
      if (r && r.typeId && !r.linkedTo) out.push(r);
    }
    return out;
  }
  if (Array.isArray(state.decks)) {
    for (let d = 0; d < state.decks.length; d++) {
      const deckObj = state.decks[d];
      const slots = deckObj?.rooms || deckObj?.slots || (Array.isArray(deckObj) ? deckObj : null);
      if (!Array.isArray(slots)) continue;
      for (let c = 0; c < slots.length; c++) {
        const r = slots[c];
        if (r && (r.typeId || r.type) && !r.linkedTo && !r.isMergedSecondary) {
          out.push({
            ...r,
            deck: r.deck ?? d,
            col: r.col ?? c,
            typeId: r.typeId || r.type,
          });
        }
      }
    }
  }
  return out;
}

function getRoomBounds(room) {
  const col = room.col ?? 0;
  const rx = COL_X[col] ?? COL_X[0];
  const rw = room.merged ? MERGED_W : COL_W;
  return { minX: rx + 12, maxX: rx + rw - 12, centerX: rx + rw * 0.5 };
}

function isInsideBuiltRoom(cat, rooms) {
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.deck !== cat.deck) continue;
    const b = getRoomBounds(r);
    if (cat.x >= b.minX - 4 && cat.x <= b.maxX + 4) return true;
  }
  return false;
}

function emitBubble(state, cat, text, life, hooks) {
  const dur = life ?? 1.6;
  cat.bubble = { text, life: dur, maxLife: dur };
  if (hooks && typeof hooks.addBubble === 'function') {
    hooks.addBubble(cat.x, cat.y - 24, text, dur, cat);
  } else if (state && Array.isArray(state.bubbles)) {
    state.bubbles.push({ x: cat.x, y: cat.y - 24, text, life: dur, maxLife: dur });
    if (state.bubbles.length > 14) state.bubbles.shift();
  }
}

function emitSparks(state, x, y, count, speed, hooks) {
  if (hooks && typeof hooks.addSparks === 'function') {
    hooks.addSparks(x, y, count, speed);
  } else if (state && Array.isArray(state.sparks)) {
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * Math.PI * 2 + 0.3;
      const sp = (speed || 42) * (0.45 + ((i * 37) % 10) * 0.06);
      state.sparks.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - 12,
        life: 0.28 + ((i * 19) % 10) * 0.03,
      });
    }
  }
}

// ---- 7. Impostor Bonk & Interactive Cat Tap ----
/**
 * Bonks an alien impostor cat!
 * Tap 1: startles in shock, bounces & runs faster shouting 'EEP! STILL CAT!' -> { popped: false, bonusAlloy: 0 }
 * Tap 2: yeets impostor spinning into deep space and awards +120 bonus Alloy -> { popped: true, bonusAlloy: 120 }
 */
export function bonkImpostor(state, cat, rng, hooks) {
  if (!cat || !cat.isImpostor || cat.mode === 'yeet') {
    return { popped: false, bonusAlloy: 0 };
  }

  cat.bonks = (cat.bonks || 0) + 1;
  cat.expr = 'shock';
  cat.exprTimer = 1.6;

  if (cat.bonks < 2) {
    cat.hopVy = -72;
    cat.dir = -cat.dir || 1;
    cat.speedMult = 1.95;
    // Clamp fleeing target strictly inside a built room on this deck (never an unbuilt + BUILD slot!)
    const deckRooms = getAllRooms(state).filter((r) => r.deck === cat.deck);
    if (deckRooms.length > 0) {
      const targetRm = cat.dir > 0 ? deckRooms[deckRooms.length - 1] : deckRooms[0];
      const b = getRoomBounds(targetRm);
      cat.targetX = cat.dir > 0 ? b.maxX : b.minX;
    } else {
      cat.targetX = COL_X[0] + 24;
    }
    emitBubble(state, cat, 'EEP! STILL CAT!', 1.5, hooks);
    emitSparks(state, cat.x, cat.y - 11, 8, 52, hooks);
    if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('bonk', 1);
    return { popped: false, bonusAlloy: 0 };
  }

  // 2nd bonk: launch spinning off into deep space + +120 bonus Alloy!
  const bonusAlloy = 120;
  cat.mode = 'yeet';
  cat.pose = 'idle';
  cat.vx = (cat.x > 180 ? 1 : -1) * (110 + rand(rng) * 55);
  cat.vy = -195 - rand(rng) * 45;
  cat.yeetTimer = 2.4;

  if (state && typeof state.alloy === 'number') {
    state.alloy += bonusAlloy;
  }
  emitBubble(state, cat, 'MY FISHHH!!', 1.6, hooks);
  emitSparks(state, cat.x, cat.y - 11, 18, 86, hooks);
  if (hooks && typeof hooks.onToast === 'function') {
    hooks.onToast(`IMPOSTOR BONKED! +${bonusAlloy} ALLOY`);
  } else if (state && 'toast' in state) {
    state.toast = { text: `IMPOSTOR BONKED! +${bonusAlloy} ALLOY`, life: 2.4 };
  }
  if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('bonk', 2);

  return { popped: true, bonusAlloy };
}

/**
 * Handles player tapping any cat (wakes sleeping SLACKER in shock, bonks impostor, or cheers normal cats).
 */
export function tapCat(state, cat, rng, hooks) {
  if (!cat) return { kind: 'none' };
  if (cat.isImpostor) {
    return { kind: 'impostor', ...bonkImpostor(state, cat, rng, hooks) };
  }
  cat.hopVy = -58;
  if (cat.personality === 'SLACKER' && cat.mode === 'nap') {
    cat.mode = 'idle';
    cat.pose = 'idle';
    cat.nextMode = 'work';
    cat.expr = 'shock';
    cat.exprTimer = 1.6;
    cat.stateTimer = 2.4;
    emitBubble(state, cat, 'IM AWAKE!!', 1.5, hooks);
    emitSparks(state, cat.x, cat.y - 11, 6, 40, hooks);
    if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('cryo');
    return { kind: 'woke_slacker' };
  }
  cat.expr = cat.isSSR ? 'star' : 'happy';
  cat.exprTimer = 1.4;
  const pDef = PERSONALITIES[cat.personality] || PERSONALITIES.CURIOUS;
  emitBubble(state, cat, pick(pDef.bubbles, rng), 1.4, hooks);
  emitSparks(state, cat.x, cat.y - 11, 5, 34, hooks);
  if (hooks && typeof hooks.playSfx === 'function') hooks.playSfx('ui');
  return { kind: 'pet' };
}

// ---- 8. Goal Selection per Personality (strictly constrained to built rooms!) ----
function pickNextGoal(state, cat, rooms, deckCount, rng) {
  const pKey = cat.personality;

  if (!rooms || rooms.length === 0) {
    cat.targetDeck = 0;
    cat.targetX = COL_X[0] + 24;
    cat.nextMode = 'idle';
    cat.nextDuration = 2.0;
    cat.mode = cat.deck === 0 ? 'walk' : 'to_elev';
    return;
  }

  const assignRoomDest = (room, nextMode, duration, customX = null) => {
    const clampedDeck = Math.max(0, Math.min(deckCount - 1, room.deck ?? 0));
    const b = getRoomBounds(room);
    const rawX = customX != null ? customX : (b.minX + rand(rng) * Math.max(0, b.maxX - b.minX));
    cat.targetDeck = clampedDeck;
    cat.targetX = Math.max(b.minX, Math.min(b.maxX, rawX));
    cat.nextMode = nextMode;
    cat.nextDuration = duration;
    cat.targetRoomType = room.typeId || null;
    if (clampedDeck !== cat.deck) {
      cat.mode = 'to_elev';
    } else {
      cat.mode = 'walk';
    }
  };

  if (pKey === 'WORKAHOLIC') {
    const rm = pick(rooms, rng);
    const b = getRoomBounds(rm);
    const tx = b.centerX + (rand(rng) - 0.5) * 34;
    assignRoomDest(rm, 'work', 3.0 + rand(rng) * 2.8, tx);
    return;
  }

  if (pKey === 'SLACKER') {
    // 55% chance to plop right down for a cozy floor nap ONLY if already inside a built room!
    if (rand(rng) < 0.55 && isInsideBuiltRoom(cat, rooms)) {
      cat.mode = 'nap';
      cat.pose = 'nap';
      cat.stateTimer = 3.8 + rand(rng) * 3.5;
      cat.expr = 'deadpan';
      return;
    }
    const bunk = rooms.find((r) => r.typeId === 'bunk');
    if (bunk && rand(rng) < 0.55) {
      const b = getRoomBounds(bunk);
      assignRoomDest(bunk, 'nap', 4.5 + rand(rng) * 3.0, b.centerX + (rand(rng) - 0.5) * 32);
      return;
    }
    const rm = pick(rooms, rng);
    assignRoomDest(rm, 'nap', 3.6 + rand(rng) * 2.8);
    return;
  }

  if (pKey === 'FOODIE') {
    const fishRooms = rooms.filter((r) => r.typeId === 'fish');
    if (fishRooms.length > 0 && rand(rng) < 0.78) {
      fishRooms.sort((a, b) => Math.abs(a.deck - cat.deck) - Math.abs(b.deck - cat.deck));
      const rm = fishRooms[0];
      const b = getRoomBounds(rm);
      assignRoomDest(rm, 'snack', 2.8 + rand(rng) * 2.2, b.centerX + (rand(rng) - 0.5) * 36);
      return;
    }
    const rm = pick(rooms, rng);
    assignRoomDest(rm, 'idle', 1.8 + rand(rng) * 1.6);
    return;
  }

  if (pKey === 'BOX_LOVER') {
    const bunkRooms = rooms.filter((r) => r.typeId === 'bunk');
    if (bunkRooms.length > 0 && rand(rng) < 0.72) {
      const rm = pick(bunkRooms, rng);
      const b = getRoomBounds(rm);
      assignRoomDest(rm, 'nap', 3.8 + rand(rng) * 3.0, b.centerX + (rand(rng) - 0.5) * 36);
      return;
    }
    const rm = pick(rooms, rng);
    const b = getRoomBounds(rm);
    const cornerX = rand(rng) < 0.5 ? (b.minX + 4) : (b.maxX - 4);
    assignRoomDest(rm, 'nap', 3.4 + rand(rng) * 2.5, cornerX);
    return;
  }

  // CURIOUS: wanders to built glass windows (wash / catnip / bridge) or built room outer edges!
  const curiousRooms = rooms.filter((r) => r.typeId === 'catnip' || r.typeId === 'bridge' || r.typeId === 'wash');
  if (curiousRooms.length > 0 && rand(rng) < 0.72) {
    const rm = pick(curiousRooms, rng);
    const b = getRoomBounds(rm);
    const windowX = (rm.col === 1 || rm.merged) ? (b.maxX - 2) : (b.minX + 2);
    assignRoomDest(rm, 'gaze', 2.6 + rand(rng) * 2.4, windowX);
    return;
  }
  const rm = pick(rooms, rng);
  const b = getRoomBounds(rm);
  const edgeX = rand(rng) < 0.5 ? (b.maxX - 2) : (b.minX + 2);
  assignRoomDest(rm, 'gaze', 2.4 + rand(rng) * 2.0, edgeX);
}

// ---- 9. Main Cat FSM Simulation Step ----
/**
 * Steps all cats: deck walking, synchronized glass elevator travel, EVA zero-G float,
 * 5 personality routines, dynamic expressions, speech bubbles, and impostor comedy sprint/yeet.
 */
export function stepCats(state, dt, rng, hooks) {
  if (!state || !Array.isArray(state.cats)) return;
  const clampedDt = Math.min(0.1, Math.max(0, dt || 0));
  const deckCount = getDeckCount(state);
  const rooms = getAllRooms(state);
  const baseWalkSpeed = 34;
  const maxFloorY = deckFloorY(Math.max(0, deckCount - 1));
  // x=98: firmly on solid steel room floor (floor starts at x=88; 20px sprite spans 88..108, ZERO shaft overhang!)
  const elevWaitX = COL_X[0] + 6;

  // Read current elevator car Y from world state (synced with world.js state.elevator.y & state.elevY)
  let elevY = (state.elevator && typeof state.elevator.y === 'number')
    ? state.elevator.y
    : (typeof state.elevY === 'number' ? state.elevY : deckFloorY(0));
  elevY = Math.max(deckFloorY(0), Math.min(maxFloorY, elevY));

  // Guard: if any indoor cat was spawned on a completely unbuilt deck, relocate it to a real built room immediately!
  if (rooms.length > 0) {
    for (let i = 0; i < state.cats.length; i++) {
      const c = state.cats[i];
      if (!c || c.isEva || c.mode === 'yeet' || c.mode === 'ride_elev') continue;
      if (!rooms.some((r) => r.deck === c.deck)) {
        const home = rooms[i % rooms.length];
        const b = getRoomBounds(home);
        c.deck = home.deck;
        c.targetDeck = home.deck;
        c.x = b.centerX;
        c.targetX = b.centerX;
        c.y = deckFloorY(home.deck);
        if (c.mode === 'wait_elev' || c.mode === 'to_elev') c.mode = c.isImpostor ? 'impostor_run' : 'idle';
      }
    }
  }

  // ---- Elevator Dispatch (single synchronized car: riders locked inside, waiters stand on floor!) ----
  const riders = [];
  const waiters = [];
  for (let i = 0; i < state.cats.length; i++) {
    const c = state.cats[i];
    if (!c || c.isEva || c.mode === 'yeet') continue;
    if (c.mode === 'ride_elev') riders.push(c);
    else if (c.mode === 'wait_elev') waiters.push(c);
  }

  let elevGoalY = null;
  if (riders.length > 0) {
    const leadDeck = Math.max(0, Math.min(deckCount - 1, riders[0].targetDeck ?? 0));
    elevGoalY = deckFloorY(leadDeck);
  } else if (waiters.length > 0) {
    const waitDeck = Math.max(0, Math.min(deckCount - 1, waiters[0].deck ?? 0));
    elevGoalY = deckFloorY(waitDeck);
  }

  if (elevGoalY != null) {
    const edy = elevGoalY - elevY;
    const step = 96 * clampedDt;
    if (Math.abs(edy) <= step) {
      elevY = elevGoalY;
    } else {
      elevY += Math.sign(edy) * step;
    }
  }

  // Board any waiting cats whose deck floor the elevator car has reached (max 2 co-riders)
  let riderCount = riders.length;
  for (let i = 0; i < waiters.length; i++) {
    const w = waiters[i];
    const wDeck = Math.max(0, Math.min(deckCount - 1, w.deck ?? 0));
    const wFloorY = deckFloorY(wDeck);
    if (Math.abs(elevY - wFloorY) <= 4 && riderCount < 2) {
      w.mode = 'ride_elev';
      w.x = ELEV_X + (riderCount === 0 ? 0 : (riderCount === 1 ? -3 : 3));
      w.y = elevY;
      riderCount++;
    }
  }

  for (let i = state.cats.length - 1; i >= 0; i--) {
    const cat = state.cats[i];
    if (!cat) continue;

    cat.animTime = (cat.animTime || 0) + clampedDt;
    cat.phase = (cat.phase || 0) + clampedDt * 2.2;

    // Step hop physics
    if (cat.hopY < 0 || cat.hopVy !== 0) {
      cat.hopY += cat.hopVy * clampedDt;
      cat.hopVy += 260 * clampedDt;
      if (cat.hopY >= 0) {
        cat.hopY = 0;
        cat.hopVy = 0;
      }
    }

    // Step expression override timer
    if (cat.exprTimer > 0) {
      cat.exprTimer -= clampedDt;
      if (cat.exprTimer <= 0) {
        cat.expr = cat.baseExpr || 'dot';
      }
    }

    // Step local bubble timer
    if (cat.bubble) {
      cat.bubble.life -= clampedDt;
      if (cat.bubble.life <= 0) cat.bubble = null;
    }

    // ---- Mode: YEET (bonked impostor flying off into deep space!) ----
    if (cat.mode === 'yeet') {
      cat.x += (cat.vx || 120) * clampedDt;
      cat.y += (cat.vy || -180) * clampedDt;
      cat.vy = (cat.vy || -180) - 35 * clampedDt;
      cat.dir = Math.floor(cat.animTime * 14) % 2 === 0 ? 1 : -1;
      cat.animFrame = Math.floor(cat.animTime * 10) & 1;
      cat.yeetTimer = (cat.yeetTimer ?? 2.0) - clampedDt;
      if (cat.yeetTimer <= 0 || cat.y < -60 || cat.x < -60 || cat.x > 420) {
        state.cats.splice(i, 1);
      }
      continue;
    }

    // ---- Mode: EVA Tethered Cat floating outside Deck 0 (clear of hull_right 312..328!) ----
    if (cat.isEva) {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      const hx = Math.max(342, cat.evaHomeX ?? 342);
      const hy = cat.evaHomeY ?? (DECK0_Y + 30);
      cat.x = hx + Math.sin(cat.phase * 0.55) * 4.0;
      cat.y = hy + Math.cos(cat.phase * 0.72) * 8.0;
      cat.dir = Math.cos(cat.phase * 0.55) >= 0 ? -1 : 1;
      cat.tetherX = 327;
      cat.tetherY = DECK0_Y + 26;

      cat.bubbleTimer -= clampedDt;
      if (cat.bubbleTimer <= 0) {
        cat.bubbleTimer = 5.5 + rand(rng) * 5.0;
        emitBubble(state, cat, pick(['ZERO-G!', 'SHINY!', 'SALVAGE!', 'FLOAT~'], rng), 1.6, hooks);
      }
      continue;
    }

    // ---- Mode: Impostor Alien Cat Comedy Run (never harms rooms!) ----
    if (cat.isImpostor) {
      const speed = baseWalkSpeed * (cat.speedMult || 1.55);
      cat.prop = 'fish';
      cat.animFrame = Math.floor(cat.animTime * 9.0) & 1;

      if (cat.mode === 'to_elev') {
        cat.pose = 'walk';
        const dx = elevWaitX - cat.x;
        cat.dir = dx < 0 ? -1 : 1;
        cat.x += Math.sign(dx) * speed * clampedDt;
        cat.y = deckFloorY(cat.deck);
        if (Math.abs(dx) <= 3) {
          cat.x = elevWaitX;
          cat.mode = 'wait_elev';
        }
      } else if (cat.mode === 'wait_elev') {
        cat.pose = 'idle';
        cat.x = elevWaitX;
        cat.y = deckFloorY(cat.deck);
        cat.dir = -1;
        if (cat.targetDeck === cat.deck) {
          cat.mode = 'impostor_run';
          const dRooms = rooms.filter((r) => r.deck === cat.deck);
          const rm = dRooms.length > 0 ? pick(dRooms, rng) : null;
          cat.targetX = rm ? getRoomBounds(rm).maxX : (COL_X[0] + 24);
        }
      } else if (cat.mode === 'ride_elev') {
        cat.pose = 'idle';
        const destDeck = Math.max(0, Math.min(deckCount - 1, cat.targetDeck ?? 0));
        const ty = deckFloorY(destDeck);
        cat.y = elevY;
        if (Math.abs(elevY - ty) <= 3) {
          cat.y = ty;
          cat.deck = destDeck;
          cat.mode = 'impostor_run';
          const dRooms = rooms.filter((r) => r.deck === destDeck);
          const rm = dRooms.length > 0 ? pick(dRooms, rng) : null;
          cat.targetX = rm ? getRoomBounds(rm).maxX : (COL_X[0] + 24);
        }
      } else {
        cat.pose = 'walk';
        const dx = cat.targetX - cat.x;
        if (Math.abs(dx) <= 4) {
          if (rooms.length > 0) {
            const sameDeckRooms = rooms.filter((r) => r.deck === cat.deck);
            const jumpDeck = rooms.some((r) => r.deck !== cat.deck) && rand(rng) < 0.4;
            const targetRm = jumpDeck
              ? pick(rooms, rng)
              : (sameDeckRooms.length > 0 ? pick(sameDeckRooms, rng) : pick(rooms, rng));
            const b = getRoomBounds(targetRm);
            cat.targetDeck = targetRm.deck;
            cat.targetX = Math.abs(cat.x - b.minX) > Math.abs(cat.x - b.maxX) ? b.minX : b.maxX;
            if (cat.targetDeck !== cat.deck) {
              cat.mode = 'to_elev';
            }
          } else {
            cat.targetX = COL_X[0] + 24;
          }
        } else {
          cat.dir = dx < 0 ? -1 : 1;
          cat.x += Math.sign(dx) * speed * clampedDt;
          cat.y = deckFloorY(cat.deck);
        }
      }

      cat.bubbleTimer -= clampedDt;
      if (cat.bubbleTimer <= 0) {
        cat.bubbleTimer = 2.4 + rand(rng) * 2.2;
        emitBubble(state, cat, pick(['TOTALLY CAT!', 'MEOW? YES!', 'MY FISH!', 'NOT ALIEN!'], rng), 1.6, hooks);
      }
      continue;
    }

    // ---- Regular & SSR Cat Movement / Elevator / Personality FSM ----
    const speed = baseWalkSpeed * (cat.speedMult || 1.0);
    cat.col = cat.x >= COL_X[1] ? 1 : 0;

    if (cat.mode === 'to_elev') {
      cat.pose = 'walk';
      cat.animFrame = Math.floor(cat.animTime * 6.5 * (cat.speedMult || 1)) & 1;
      const dx = elevWaitX - cat.x;
      cat.dir = dx < 0 ? -1 : 1;
      cat.x += Math.sign(dx) * speed * clampedDt;
      cat.y = deckFloorY(cat.deck);
      if (Math.abs(dx) <= 2.5) {
        cat.x = elevWaitX;
        cat.mode = 'wait_elev';
      }
    } else if (cat.mode === 'wait_elev') {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      cat.x = elevWaitX;
      cat.y = deckFloorY(cat.deck);
      cat.dir = -1;
      if (cat.targetDeck === cat.deck) {
        cat.mode = 'walk';
      }
    } else if (cat.mode === 'ride_elev') {
      cat.pose = 'idle';
      cat.animFrame = Math.floor(cat.animTime * 2.5) & 1;
      const destDeck = Math.max(0, Math.min(deckCount - 1, cat.targetDeck ?? 0));
      const targetY = deckFloorY(destDeck);
      cat.y = elevY;
      if (Math.abs(elevY - targetY) <= 3) {
        cat.y = targetY;
        cat.deck = destDeck;
        cat.mode = 'walk';
      }
    } else if (cat.mode === 'walk') {
      cat.pose = 'walk';
      cat.animFrame = Math.floor(cat.animTime * 6.5 * (cat.speedMult || 1)) & 1;
      cat.y = deckFloorY(cat.deck);
      const dx = cat.targetX - cat.x;
      if (Math.abs(dx) <= 2.5) {
        cat.x = cat.targetX;
        cat.mode = cat.nextMode || 'idle';
        cat.stateTimer = cat.nextDuration || (2.0 + rand(rng) * 2.5);
        if (cat.mode === 'nap') {
          cat.pose = 'nap';
          if (cat.personality === 'BOX_LOVER') {
            cat.hopVy = -44;
            emitBubble(state, cat, pick(['BOX!', 'IF I FIT'], rng), 1.6, hooks);
          } else if (cat.personality === 'SLACKER') {
            emitBubble(state, cat, pick(['Zzz', '5 MIN'], rng), 1.6, hooks);
          }
        } else if (cat.mode === 'snack') {
          cat.pose = 'work';
          cat.expr = 'happy';
          cat.exprTimer = 2.2;
          emitBubble(state, cat, pick(['FISH?', 'YUM!', 'TUNA!'], rng), 1.6, hooks);
        } else if (cat.mode === 'gaze') {
          cat.pose = 'idle';
          cat.expr = 'star';
          cat.exprTimer = 2.4;
          cat.dir = cat.x > 180 ? 1 : -1;
          emitBubble(state, cat, pick(['OOO!', 'STAR!'], rng), 1.6, hooks);
        } else if (cat.mode === 'work') {
          cat.pose = 'work';
          if (cat.personality === 'WORKAHOLIC') {
            emitBubble(state, cat, pick(['WORK!', 'GO!'], rng), 1.4, hooks);
          }
        }
      } else {
        cat.dir = dx < 0 ? -1 : 1;
        cat.x += Math.sign(dx) * speed * clampedDt;
      }
    } else if (cat.mode === 'work' || cat.mode === 'snack') {
      cat.pose = 'work';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * (cat.personality === 'WORKAHOLIC' ? 6.8 : 4.5)) & 1;

      if (cat.mode === 'work' && (cat.personality === 'WORKAHOLIC' || cat.isSSR)) {
        cat.sparkTimer -= clampedDt;
        if (cat.sparkTimer <= 0) {
          cat.sparkTimer = 0.55 + rand(rng) * 0.65;
          emitSparks(state, cat.x + cat.dir * 8, cat.y - 8, 3, 28, hooks);
        }
      }

      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    } else if (cat.mode === 'nap') {
      cat.pose = 'nap';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * 1.4) & 1;
      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    } else {
      cat.pose = 'idle';
      cat.y = deckFloorY(cat.deck);
      cat.animFrame = Math.floor(cat.animTime * 2.2) & 1;
      cat.stateTimer -= clampedDt;
      if (cat.stateTimer <= 0) {
        pickNextGoal(state, cat, rooms, deckCount, rng);
      }
    }

    // Periodic ambient personality / SSR chatter bubbles
    cat.bubbleTimer -= clampedDt;
    if (cat.bubbleTimer <= 0) {
      cat.bubbleTimer = 5.5 + rand(rng) * 6.5;
      if (cat.isSSR) {
        const ssrDef = SSR_ARCHETYPES.find((a) => a.id === cat.ssrId);
        emitBubble(state, cat, pick(ssrDef ? ssrDef.bubbles : ['SSR!', 'PURR~'], rng), 1.6, hooks);
      } else {
        const pDef = PERSONALITIES[cat.personality] || PERSONALITIES.CURIOUS;
        emitBubble(state, cat, pick(pDef.bubbles, rng), 1.5, hooks);
      }
    }
  }

  // Keep world state's elevator car perfectly synced with riding cats (prevents double-step in world.js)
  if (typeof state.elevY === 'number' || state.elevator) {
    state.elevY = elevY;
    if (state.elevator && typeof state.elevator === 'object') {
      state.elevator.y = elevY;
      state.elevator.targetY = elevY;
    }
  }
}

// ---- 10. WebGL2 Pixelcore G-Buffer Batch Renderer (NB3 Chibi Sprites + Emissive Flourishes!) ----
/**
 * Draws an NB3-forged 2-head-tall micro-chibi cat astronaut into pixelcore's G-buffer batch!
 * Uses WORLD coordinates (GPU subtracts scene.camera.y), viewY culling, compiled horizontal spans,
 * monochrome coat/hat variants, EVA tether, SSR orbiting sparkles, and Impostor antenna wiggle.
 */
export function drawCat(batch, cat, camY = 0, Z = null, opts = {}) {
  if (!batch || !cat) return;

  const z = opts.z ?? (typeof Z === 'number' ? Z : (Z && Z.ACTOR != null ? Z.ACTOR : 0.5));
  const flip = opts.flip ?? (cat.dir < 0);
  const scale = opts.scale ?? 1;
  const baseEmis = opts.emis ?? 0;

  const pose = opts.pose || cat.pose || 'idle';
  const animTime = cat.animTime || 0;
  const frame = (opts.frame ?? cat.animFrame ?? 0) & 1;
  const spriteKey = selectCatSpriteKey(cat, { pose, frame });
  const spr = getDecodedSprite(spriteKey);

  // Cute micro-chibi bounce for non-beanie walking/working sprites (beanie already has true 2-frame stride!)
  let bounceY = 0;
  if (pose === 'walk' && spriteKey !== 'cat_beanie_a' && spriteKey !== 'cat_beanie_b') {
    bounceY = frame === 1 ? -1 : 0;
  } else if (pose === 'work' && frame === 1) {
    bounceY = -1;
  }

  // pixelcore's r.batch takes WORLD coordinates (GPU subtracts scene.camera.y automatically);
  // use viewY strictly for viewport culling so Deck 8+ cats never get culled or double-scrolled!
  const worldX = Math.round(cat.x);
  const worldBottomY = Math.round(cat.y + (cat.hopY || 0) + bounceY);
  const viewY = worldBottomY - camY;

  if (viewY < -40 || viewY > 684) return;

  // Draw EVA tether cable back to ship airlock in WORLD coords if floating outside!
  if (cat.isEva && opts.drawTether !== false && cat.tetherX != null && cat.tetherY != null) {
    const ax = Math.round(cat.tetherX);
    const ay = Math.round(cat.tetherY);
    const bx = worldX - (flip ? -4 : 4);
    const by = worldBottomY - 6;
    const tetherZ = (Z && typeof Z === 'object' && Z.PROP != null) ? Z.PROP : 0.46;
    batch.style({ z: tetherZ, occ: 0, emis: 40, shade: 'flat' });
    const steps = 10;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sag = Math.sin(t * Math.PI) * 5;
      const px = Math.round(ax + (bx - ax) * t);
      const py = Math.round(ay + (by - ay) * t + sag);
      batch.rect(px, py, 1, 1, (s & 1) ? 0xc8c8c8 : 0x4a4a4a);
    }
  }

  const pal = SHADE_VARIANTS[cat.fur] || CAT_PAL;
  const ox = Math.round(worldX - (spr.w * scale) * 0.5);
  const oy = Math.round(worldBottomY - spr.h * scale);

  // Pass 1: Crisp NB3 monochrome ink-wash cat spans (receives real 2D lighting!)
  if (spr.normalSpans.length > 0) {
    batch.style({ z, occ: 0, emis: baseEmis, shade: 'round' });
    for (let i = 0; i < spr.normalSpans.length; i++) {
      const [sx, sy, len, t] = spr.normalSpans[i];
      const rx = flip ? ox + (spr.w - sx - len) * scale : ox + sx * scale;
      batch.rect(rx, oy + sy * scale, len * scale, scale, pal[t] || CAT_PAL[t]);
    }
  }

  // Pass 2: Curated emissive spans (EVA helmet glass shine, SSR chef crown, captain star, impostor antenna tips)
  if (spr.emisSpans.length > 0) {
    const hiEmis = cat.isSSR ? 215 : (cat.isImpostor ? 195 : 165);
    batch.style({ z, occ: 0, emis: Math.max(baseEmis, hiEmis), shade: 'round' });
    for (let i = 0; i < spr.emisSpans.length; i++) {
      const [sx, sy, len, t] = spr.emisSpans[i];
      const rx = flip ? ox + (spr.w - sx - len) * scale : ox + sx * scale;
      batch.rect(rx, oy + sy * scale, len * scale, scale, 0xf4f4f4);
    }
  }

  // Pass 3: Live animated micro-flourishes (SSR twinkling sparkles, Impostor antenna wiggle, Nap Z, Shock !)
  const hasSSR = !!cat.isSSR;
  const hasImpostor = !!cat.isImpostor;
  const hasShock = cat.expr === 'shock' && !hasImpostor;
  const hasSleepZ = pose === 'nap' && spriteKey === 'cat_nap' && frame === 1;

  if (hasSSR || hasImpostor || hasShock || hasSleepZ) {
    const flourishEmis = hasSSR ? 215 : (hasImpostor ? 195 : 165);
    batch.style({ z, occ: 0, emis: Math.max(baseEmis, flourishEmis), shade: 'round' });

    if (hasSSR) {
      const sp = Math.floor(animTime * 3.2) & 1;
      if (sp === 0) {
        batch.rect(ox - 1 * scale, oy + 2 * scale, scale, scale, 0xf4f4f4);
        batch.rect(ox + spr.w * scale, oy + 1 * scale, scale, scale, 0xf4f4f4);
        batch.rect(ox + (spr.w - 1) * scale, oy + 9 * scale, scale, scale, 0xd8d8d8);
      } else {
        batch.rect(ox - 2 * scale, oy + 6 * scale, scale, scale, 0xd8d8d8);
        batch.rect(ox + (spr.w - 1) * scale, oy - 1 * scale, scale, scale, 0xf4f4f4);
        batch.rect(ox, oy + 10 * scale, scale, scale, 0xf4f4f4);
      }
      // Glow Core Cat chest beacon
      if (cat.ssrId === 'glow_core_cat' && pose !== 'nap') {
        batch.rect(worldX, worldBottomY - 5 * scale, scale, scale, 0xf4f4f4);
      }
    }

    if (hasImpostor) {
      // Comical wiggly glowing alien antenna tips bobbing side-to-side above beanie!
      const wig = Math.floor(animTime * 6.0) & 1;
      const ax1 = ox + (wig === 0 ? 5 : 6) * scale;
      const ax2 = ox + (wig === 0 ? 13 : 12) * scale;
      batch.rect(ax1, oy - 1 * scale, scale, scale, 0xf4f4f4);
      batch.rect(ax2, oy - 1 * scale, scale, scale, 0xf4f4f4);
    }

    if (hasShock) {
      // Tiny crisp '!' above a startled woken SLACKER
      batch.rect(worldX, oy - 5 * scale, scale, 2 * scale, 0xf4f4f4);
      batch.rect(worldX, oy - 2 * scale, scale, scale, 0xf4f4f4);
    }

    if (hasSleepZ) {
      // Gentle floating 'z' puff above curled sleeping cat
      batch.rect(ox + (spr.w - 3) * scale, oy - 3 * scale, 2 * scale, scale, 0xd8d8d8);
      batch.rect(ox + (spr.w - 2) * scale, oy - 2 * scale, scale, scale, 0xd8d8d8);
      batch.rect(ox + (spr.w - 3) * scale, oy - 1 * scale, 2 * scale, scale, 0xd8d8d8);
    }
  }
}
