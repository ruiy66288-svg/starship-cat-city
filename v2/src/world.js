// @ts-check
// STARSHIP CAT CITY v2 — Deep-Space Cat Warship Simulation & Modular Expansion Engine
// Owns: grid geometry, 8 room types across 3 visual shells, 1U+1U -> 2U auto-merge,
// 4 cross-room synergies, 4-slot personality clutter, 4-neighbor bitmasks,
// swipe-to-salvage & cryo unpacking, Pirate Raider Skiff, single non-blocking GOLD WRECK (AD),
// unlimited vertical deck expansion (20+ decks), and localStorage autosave.

import { createCat, stepCats, bonkImpostor, tapCat as tapCatEntity, PERSONALITIES } from './cats.js';

// ---- 1. Shared Grid & Layout Constants (MUST MATCH cats.js & render.js) ----
export const W = 360;
export const H = 640;
export const SHIP_X = 48;
export const SHIP_RIGHT = 320;
export const ELEV_X = 72;
export const COL_X = [92, 204];
export const COL_W = 108;
export const MERGED_W = 220;
export const DECK0_Y = 220;
export const DECK_H = 58;
export const deckFloorY = (deck) => DECK0_Y + (deck + 1) * DECK_H - 8;
export const deckTopY = (deck) => DECK0_Y + deck * DECK_H;

export const MAX_ROOM_LEVEL = 5;
export const SAVE_KEY = 'starship_cat_city_v2';

// ---- 2. Deterministic Fallback PRNG (Mulberry32) ----
export function createSeededRng(seed = 7) {
  let a = (seed >>> 0) || 7;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

// ---- 3. 8 Room Types across 3 Visual Shells ('steel', 'glass', 'cantilever') ----
export const ROOM_ORDER = [
  'reactor',
  'grapple',
  'fish',
  'wash',
  'catnip',
  'bunk',
  'turret',
  'bridge',
];

export const ROOM_TYPES = {
  reactor: {
    id: 'reactor',
    name: 'REACTOR',
    grandName: 'GRAND FUSION CORE',
    short: 'PWR',
    shell: 'steel',
    baseCost: 45,
    baseOutput: 3.2,
    power: 3,
    catCap: 2,
    machineSprite: 'mach_reactor',
    grandSprite: 'grand_reactor',
    clutterPool: ['prop_screen', 'prop_toolrack', 'prop_mug_table', 'prop_box'],
    desc: '+ALLOY & POWER',
  },
  grapple: {
    id: 'grapple',
    name: 'GRAPPLE BAY',
    grandName: 'GRAND SALVAGE ARRAY',
    short: 'GRP',
    shell: 'cantilever',
    baseCost: 50,
    baseOutput: 1.8,
    reelInterval: 4.2,
    catCap: 2,
    machineSprite: 'mach_grapple',
    grandSprite: 'grand_grapple',
    clutterPool: ['prop_toolrack', 'prop_box', 'prop_screen', 'prop_mug_table'],
    desc: 'AUTO-REEL LOOT',
  },
  fish: {
    id: 'fish',
    name: 'FISH BAR',
    grandName: 'GRAND FISH BAR',
    short: 'FSH',
    shell: 'steel',
    baseCost: 55,
    baseOutput: 4.2,
    speedBuff: 0.15,
    catCap: 3,
    machineSprite: 'mach_fish',
    grandSprite: 'grand_fish',
    clutterPool: ['prop_fish_stack', 'prop_neon_fish', 'prop_mug_table', 'prop_box'],
    desc: '+ALLOY & CAT SPEED',
  },
  wash: {
    id: 'wash',
    name: 'ZERO-G WASH',
    grandName: 'GRAND THERMAL SPA',
    short: 'WSH',
    shell: 'glass',
    baseCost: 70,
    baseOutput: 5.5,
    happiness: 12,
    catCap: 2,
    machineSprite: 'mach_wash',
    grandSprite: 'grand_wash',
    clutterPool: ['prop_pillow', 'prop_plant', 'prop_screen', 'prop_mug_table'],
    desc: '+ALLOY & MORALE',
  },
  catnip: {
    id: 'catnip',
    name: 'CATNIP O2',
    grandName: 'GRAND CATNIP DOME',
    short: 'NIP',
    shell: 'glass',
    baseCost: 80,
    baseOutput: 6.4,
    cryoBoost: 0.25,
    catCap: 3,
    machineSprite: 'mach_catnip',
    grandSprite: 'grand_catnip',
    clutterPool: ['prop_plant', 'prop_pillow', 'prop_screen', 'prop_box'],
    desc: '+ALLOY & CRYO RATE',
  },
  bunk: {
    id: 'bunk',
    name: 'BOX BUNK',
    grandName: 'GRAND CAT LOFT',
    short: 'BNK',
    shell: 'steel',
    baseCost: 60,
    baseOutput: 2.0,
    capBonus: 3,
    catCap: 3,
    machineSprite: 'mach_bunk',
    grandSprite: 'grand_bunk',
    clutterPool: ['prop_pillow', 'prop_box', 'prop_mug_table', 'prop_plant'],
    desc: '+3 MAX CATS',
  },
  turret: {
    id: 'turret',
    name: 'LASER TURRET',
    grandName: 'GRAND RAIL BATTERY',
    short: 'GUN',
    shell: 'cantilever',
    baseCost: 90,
    baseOutput: 3.0,
    fireInterval: 1.4,
    catCap: 2,
    machineSprite: 'mach_turret',
    grandSprite: 'grand_turret',
    clutterPool: ['prop_screen', 'prop_toolrack', 'prop_box', 'prop_mug_table'],
    desc: 'AUTO-SHOOT RAIDERS',
  },
  bridge: {
    id: 'bridge',
    name: 'CMD BRIDGE',
    grandName: 'GRAND FLAGSHIP DECK',
    short: 'NAV',
    shell: 'glass',
    baseCost: 110,
    baseOutput: 5.0,
    globalBoost: 0.15,
    wreckRadarBoost: 0.2,
    catCap: 2,
    machineSprite: 'mach_bridge',
    grandSprite: 'grand_bridge',
    clutterPool: ['prop_screen', 'prop_mug_table', 'prop_plant', 'prop_toolrack'],
    desc: '+15% ALL & RADAR',
  },
};

// ---- 4. Cross-Room Synergies ----
export const SYNERGIES = {
  THERMAL_SPA: {
    id: 'THERMAL_SPA',
    name: 'THERMAL SPA',
    desc: 'WASH ABOVE REACTOR (+45% OUTPUT)',
    outputBonus: 0.45,
    pipeType: 'v',
    signSprite: null,
  },
  CATNIP_MARKET: {
    id: 'CATNIP_MARKET',
    name: 'CATNIP NIGHT MARKET',
    desc: 'FISH + CATNIP (+45% OUTPUT)',
    outputBonus: 0.45,
    pipeType: 'any',
    signSprite: 'prop_neon_fish',
  },
  LOCKON_BATTERY: {
    id: 'LOCKON_BATTERY',
    name: 'LOCK-ON BATTERY',
    desc: 'TURRET + BRIDGE (+50% FIRE RATE)',
    fireRateBonus: 0.5,
    outputBonus: 0.2,
    pipeType: 'any',
    signSprite: null,
  },
  SNACK_DORM: {
    id: 'SNACK_DORM',
    name: '24H SNACK DORM',
    desc: 'BUNK + FISH (+35% SPEED & OUTPUT)',
    outputBonus: 0.35,
    catSpeedBonus: 0.35,
    pipeType: 'any',
    signSprite: null,
  },
};

const PERSONALITY_PROP_MAP = {
  BOX_LOVER: 'prop_box',
  FOODIE: 'prop_fish_stack',
  WORKAHOLIC: 'prop_toolrack',
  CURIOUS: 'prop_plant',
  SLACKER: 'prop_pillow',
};

const LOOT_DEFS = {
  loot_scrap: { sprite: 'loot_scrap', alloy: 18, r: 13, label: 'SCRAP' },
  loot_fish: { sprite: 'loot_fish', alloy: 22, r: 12, label: 'SPACE FISH', speedBoost: 3.0 },
  loot_ore: { sprite: 'loot_ore', alloy: 30, r: 13, label: 'ORE METEOR' },
  loot_cryo: { sprite: 'loot_cryo', alloy: 20, r: 14, label: 'CRYO-POD', isCryo: true },
  loot_mystery_cryo: {
    sprite: 'loot_mystery_cryo',
    alloy: 30,
    r: 15,
    label: 'MYSTERY POD',
    isCryo: true,
    isMystery: true,
  },
};

// ---- 5. Geometry & Query Helpers ----
export function getRoomRect(deck, col, merged = false) {
  return {
    x: merged ? COL_X[0] : COL_X[col],
    y: DECK0_Y + deck * DECK_H,
    w: merged ? MERGED_W : COL_W,
    h: DECK_H,
  };
}

export function getShipBottomY(state) {
  return DECK0_Y + state.decks.length * DECK_H;
}

export function getExpandSlotRect(state) {
  return {
    x: COL_X[0],
    y: getShipBottomY(state) + 4,
    w: MERGED_W,
    h: 28,
  };
}

export function getMaxCamY(state) {
  // Bottom thruster skirt (~36px) + expand slot (32px) + comfortable deep-space margin (~150px)
  const contentBottom = getShipBottomY(state) + 218;
  return Math.max(0, contentBottom - H);
}

export function getPrimaryRoom(state, deck, col) {
  const d = state.decks[deck];
  if (!d) return null;
  const slot = d.slots[col];
  if (!slot) return null;
  if (slot.isMergeSlave) return d.slots[0] || null;
  return slot;
}

export function getRoomAt(state, deck, col) {
  return getPrimaryRoom(state, deck, col);
}

export function getAllPrimaryRooms(state) {
  const list = [];
  for (let d = 0; d < state.decks.length; d++) {
    const slots = state.decks[d].slots;
    for (let c = 0; c < 2; c++) {
      const r = slots[c];
      if (r && !r.isMergeSlave) list.push(r);
    }
  }
  return list;
}

export function hasRoomType(state, typeId) {
  for (let d = 0; d < state.decks.length; d++) {
    for (let c = 0; c < 2; c++) {
      const r = state.decks[d].slots[c];
      if (r && r.typeId === typeId) return true;
    }
  }
  return false;
}

export function countRoomsOfType(state, typeId) {
  let n = 0;
  for (let d = 0; d < state.decks.length; d++) {
    for (let c = 0; c < 2; c++) {
      const r = state.decks[d].slots[c];
      if (r && !r.isMergeSlave && r.typeId === typeId) n++;
    }
  }
  return n;
}

export function getExpandDeckCost(state) {
  return 60 + state.decks.length * 45;
}

export function getRoomBuildCost(state, typeId) {
  const def = ROOM_TYPES[typeId];
  if (!def) return 9999;
  const existing = countRoomsOfType(state, typeId);
  return Math.round(def.baseCost * Math.pow(1.22, existing));
}

export function getRoomUpgradeCost(room) {
  if (!room) return 9999;
  const def = ROOM_TYPES[room.typeId];
  if (!def) return 9999;
  return Math.round(def.baseCost * 0.85 * Math.pow(1.55, room.lv) * (room.merged ? 1.35 : 1));
}

export function getMaxCats(state) {
  let cap = 4; // starter crew capacity on Deck 0
  const rooms = getAllPrimaryRooms(state);
  for (let i = 0; i < rooms.length; i++) {
    const r = rooms[i];
    if (r.typeId === 'bunk') {
      cap += (r.merged ? 5 : 3) + (r.lv - 1);
    }
  }
  return cap;
}

export function getActiveCatCount(state) {
  let n = 0;
  for (let i = 0; i < state.cats.length; i++) {
    if (!state.cats[i].isImpostor) n++;
  }
  return n;
}

/**
 * 4-Neighbor Tile Bitmask Helper for render.js
 * Bitmask bits: 1 = Up, 2 = Right, 4 = Down, 8 = Left (built room exists)
 */
export function getRoomNeighbors(state, deck, col) {
  const dObj = state.decks[deck];
  const slot = dObj ? dObj.slots[col] : null;
  const upRoom = deck > 0 ? state.decks[deck - 1].slots[col] : null;
  const downRoom = deck + 1 < state.decks.length ? state.decks[deck + 1].slots[col] : null;
  const rightRoom = col === 0 && dObj ? dObj.slots[1] : null;
  const leftRoom = col === 1 && dObj ? dObj.slots[0] : null;

  const up = Boolean(upRoom);
  const right = Boolean(rightRoom);
  const down = Boolean(downRoom);
  const left = Boolean(leftRoom);

  const mask = (up ? 1 : 0) | (right ? 2 : 0) | (down ? 4 : 0) | (left ? 8 : 0);
  const mergedCenter = Boolean(dObj && dObj.slots[0] && dObj.slots[0].merged);

  let synergyUp = false;
  let synergyDown = false;
  let synergyRight = false;
  let synergyLeft = false;
  const links = state.synergyLinks || [];
  for (let i = 0; i < links.length; i++) {
    const ln = links[i];
    if (ln.orientation === 'v') {
      if (ln.from.deck === deck && ln.from.col === col && ln.to.deck === deck + 1) synergyDown = true;
      if (ln.to.deck === deck && ln.to.col === col && ln.from.deck === deck - 1) synergyUp = true;
    } else if (ln.orientation === 'h') {
      if (ln.from.deck === deck && ln.from.col === 0 && col === 0) synergyRight = true;
      if (ln.from.deck === deck && ln.to.col === 1 && col === 1) synergyLeft = true;
    }
  }

  return {
    mask,
    up,
    right,
    down,
    left,
    hasRoom: Boolean(slot),
    openLeftDoor: col === 0,
    mergedCenter,
    hasCenterWall: !mergedCenter,
    ladderUp: up,
    ladderDown: down,
    outerLeftHull: col === 0,
    outerRightHull: col === 1,
    outerTopHull: deck === 0,
    outerBottomHull: deck === state.decks.length - 1,
    synergyUp,
    synergyDown,
    synergyRight,
    synergyLeft,
  };
}

export function hitTestShipSlot(state, worldX, worldY) {
  // Check Expand Deck slot first
  const exp = getExpandSlotRect(state);
  if (worldX >= exp.x && worldX <= exp.x + exp.w && worldY >= exp.y && worldY <= exp.y + exp.h) {
    return { kind: 'expand', deck: state.decks.length, col: 0, room: null };
  }

  // Check deck slots
  for (let d = 0; d < state.decks.length; d++) {
    const top = deckTopY(d);
    if (worldY < top || worldY > top + DECK_H) continue;

    const leftSlot = state.decks[d].slots[0];
    if (leftSlot && leftSlot.merged) {
      const rect = getRoomRect(d, 0, true);
      if (worldX >= rect.x && worldX <= rect.x + rect.w) {
        return { kind: 'room', deck: d, col: 0, room: leftSlot };
      }
      continue;
    }

    for (let c = 0; c < 2; c++) {
      const rect = getRoomRect(d, c, false);
      if (worldX >= rect.x && worldX <= rect.x + rect.w) {
        const room = state.decks[d].slots[c];
        return { kind: room ? 'room' : 'empty', deck: d, col: c, room: room || null };
      }
    }
  }
  return null;
}

export function getWorldSummary(state) {
  const primaries = getAllPrimaryRooms(state);
  let mergedCount = 0;
  for (let i = 0; i < primaries.length; i++) {
    if (primaries[i].merged) mergedCount++;
  }
  return {
    decks: state.decks.length,
    rooms: primaries.length,
    mergedCount,
    synergyCount: state.synergyLinks.length,
    cats: state.cats.length,
    activeCats: getActiveCatCount(state),
    maxCats: getMaxCats(state),
    alloy: Math.floor(state.alloy),
    alloyPerSec: Number(state.alloyPerSec.toFixed(1)),
    goldWreckAvailable: Boolean(state.goldWreck && state.goldWreck.available),
    goldWreckPhase: state.goldWreck ? state.goldWreck.phase : 'cooldown',
    raiderActive: Boolean(state.raider && state.raider.active),
  };
}

// ---- 6. Visual FX & Notification Helpers ----
export function addSparks(state, x, y, count = 8, speed = 60, rng = Math.random) {
  const r = rng || Math.random;
  for (let i = 0; i < count; i++) {
    const ang = r() * Math.PI * 2;
    const sp = speed * (0.35 + r() * 0.85);
    state.sparks.push({
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 12,
      life: 0.25 + r() * 0.35,
      maxLife: 0.6,
    });
  }
  if (state.sparks.length > 140) {
    state.sparks.splice(0, state.sparks.length - 140);
  }
}

export function addFloater(state, x, y, text, life = 1.35, bright = false) {
  state.floaters.push({ x, y, vy: -22, text, life, maxLife: life, bright });
  if (state.floaters.length > 28) state.floaters.shift();
}

export function addBubble(state, x, y, text, life = 1.4) {
  state.bubbles.push({ x, y, text, life, maxLife: life });
  if (state.bubbles.length > 16) state.bubbles.shift();
}

export function setToast(state, text, life = 2.4) {
  state.toast = { text, life, maxLife: life };
}

function emitSfx(hooks, kind) {
  if (hooks && typeof hooks.onSfx === 'function') hooks.onSfx(kind);
}

// ---- 7. Room Factory, Auto-Merge, Synergies & Clutter ----
function makeRoomObject(deck, col, typeId, lv = 1) {
  const def = ROOM_TYPES[typeId];
  return {
    id: `r_${deck}_${col}`,
    typeId,
    deck,
    col,
    lv,
    merged: false,
    isMergeSlave: false,
    isMergedSecondary: false,
    mergedInto: null,
    linkedTo: null,
    shell: def.shell,
    clutter: [],
    synergies: [],
    synergyMult: 1,
    fireRateMult: 1,
    catSpeedMult: 1,
    actionTimer: typeId === 'grapple' ? 2.4 : 0.4,
    flashTimer: 0.45,
    outputPerSec: def.baseOutput,
  };
}

function getSlotOffsets(merged) {
  return merged ? [18, 54, 166, 202] : [14, 30, 78, 94];
}

export function refreshRoomClutter(state, room) {
  if (!room || room.isMergeSlave) return;
  const def = ROOM_TYPES[room.typeId];
  if (!def) return;

  const targetCount = clamp(room.lv + (room.merged ? 1 : 0), 1, 4);
  const chosen = [];

  // 1. First gather personality-driven clutter props from cats residing in this room
  for (let i = 0; i < state.cats.length; i++) {
    const c = state.cats[i];
    if (c.isEva || c.isImpostor) continue;
    const inRoom =
      c.deck === room.deck &&
      (room.merged || c.col === room.col || (c.x >= COL_X[room.col] && c.x <= COL_X[room.col] + COL_W));
    if (!inRoom) continue;
    const pKey = typeof c.personality === 'string' ? c.personality.toUpperCase() : '';
    const prefProp = PERSONALITY_PROP_MAP[pKey];
    if (prefProp && !chosen.includes(prefProp) && chosen.length < 4) {
      chosen.push(prefProp);
    }
  }

  // 2. Fill remaining slots up to targetCount from the room's signature clutter pool
  const pool = def.clutterPool || ['prop_box', 'prop_screen', 'prop_toolrack', 'prop_mug_table'];
  for (let i = 0; i < pool.length && chosen.length < targetCount; i++) {
    if (!chosen.includes(pool[i])) chosen.push(pool[i]);
  }
  while (chosen.length < targetCount) {
    chosen.push(pool[chosen.length % pool.length]);
  }

  const offsets = getSlotOffsets(room.merged);
  room.clutter = chosen.slice(0, 4).map((prop, idx) => ({
    slotIdx: idx,
    prop,
    xOffset: offsets[idx],
  }));
}

export function refreshAllClutter(state) {
  const primaries = getAllPrimaryRooms(state);
  for (let i = 0; i < primaries.length; i++) {
    refreshRoomClutter(state, primaries[i]);
  }
}

export function recomputeSynergies(state) {
  const primaries = getAllPrimaryRooms(state);
  for (let i = 0; i < primaries.length; i++) {
    const r = primaries[i];
    r.synergies = [];
    r.synergyMult = 1;
    r.fireRateMult = 1;
    r.catSpeedMult = 1;
  }

  const links = [];
  const seenKeys = new Set();

  function addLink(synId, orientation, d1, c1, d2, c2) {
    const r1 = getPrimaryRoom(state, d1, c1);
    const r2 = getPrimaryRoom(state, d2, c2);
    if (!r1 || !r2 || r1 === r2) return;
    const pairKey = `${synId}:${r1.id}:${r2.id}`;
    const revKey = `${synId}:${r2.id}:${r1.id}`;
    if (seenKeys.has(pairKey) || seenKeys.has(revKey)) return;
    seenKeys.add(pairKey);

    const def = SYNERGIES[synId];
    const x =
      orientation === 'h'
        ? COL_X[0] + COL_W + 2
        : COL_X[c1] + Math.floor(COL_W / 2);
    const y =
      orientation === 'h'
        ? deckTopY(d1) + Math.floor(DECK_H * 0.45)
        : deckTopY(Math.max(d1, d2));

    links.push({
      id: synId,
      name: def.name,
      orientation,
      sprite: orientation === 'v' ? 'prop_pipe_v' : 'prop_pipe_h',
      signSprite: def.signSprite || null,
      from: { deck: d1, col: c1 },
      to: { deck: d2, col: c2 },
      roomIds: [r1.id, r2.id],
      x,
      y,
    });

    for (const r of [r1, r2]) {
      if (!r.synergies.includes(synId)) {
        r.synergies.push(synId);
        if (def.outputBonus) r.synergyMult += def.outputBonus;
        if (def.fireRateBonus && r.typeId === 'turret') r.fireRateMult += def.fireRateBonus;
        if (def.catSpeedBonus) r.catSpeedMult += def.catSpeedBonus;
      }
    }
  }

  for (let d = 0; d < state.decks.length; d++) {
    const s0 = state.decks[d].slots[0];
    const s1 = state.decks[d].slots[1];

    // Horizontal adjacency (same deck, col 0 <-> col 1, when not merged into same room)
    if (s0 && s1 && !s1.isMergeSlave) {
      checkPairSynergy(s0.typeId, s1.typeId, 'h', d, 0, d, 1);
    }

    // Vertical adjacency (deck d <-> deck d + 1, same col)
    if (d + 1 < state.decks.length) {
      for (let c = 0; c < 2; c++) {
        const top = state.decks[d].slots[c];
        const bot = state.decks[d + 1].slots[c];
        if (!top || !bot) continue;
        // THERMAL_SPA requires wash directly ABOVE reactor
        if (top.typeId === 'wash' && bot.typeId === 'reactor') {
          addLink('THERMAL_SPA', 'v', d, c, d + 1, c);
        }
        checkPairSynergy(top.typeId, bot.typeId, 'v', d, c, d + 1, c);
      }
    }
  }

  function checkPairSynergy(tA, tB, orient, d1, c1, d2, c2) {
    if ((tA === 'fish' && tB === 'catnip') || (tA === 'catnip' && tB === 'fish')) {
      addLink('CATNIP_MARKET', orient, d1, c1, d2, c2);
    }
    if ((tA === 'turret' && tB === 'bridge') || (tA === 'bridge' && tB === 'turret')) {
      addLink('LOCKON_BATTERY', orient, d1, c1, d2, c2);
    }
    if ((tA === 'bunk' && tB === 'fish') || (tA === 'fish' && tB === 'bunk')) {
      addLink('SNACK_DORM', orient, d1, c1, d2, c2);
    }
  }

  state.synergyLinks = links;
  return links;
}

export function recomputeStats(state) {
  const primaries = getAllPrimaryRooms(state);
  let bridgeBoost = 0;
  let wreckRadarBoost = 0;
  let cryoBoost = 0;
  let globalSpeedBuff = state.fishBuffTimer > 0 ? 0.25 : 0;

  for (let i = 0; i < primaries.length; i++) {
    const r = primaries[i];
    const def = ROOM_TYPES[r.typeId];
    if (!def) continue;
    if (r.typeId === 'bridge') {
      bridgeBoost += def.globalBoost * r.lv * (r.merged ? 1.65 : 1);
      wreckRadarBoost += def.wreckRadarBoost * r.lv * (r.merged ? 1.5 : 1);
    }
    if (r.typeId === 'catnip') {
      cryoBoost += def.cryoBoost * r.lv * (r.merged ? 1.5 : 1);
    }
    if (r.typeId === 'fish') {
      globalSpeedBuff += def.speedBuff * (r.merged ? 1.5 : 1);
    }
  }

  const globalMult = 1 + bridgeBoost;
  let totalAlloyPerSec = 0;

  for (let i = 0; i < primaries.length; i++) {
    const r = primaries[i];
    const def = ROOM_TYPES[r.typeId];
    if (!def) continue;

    // Count resident cats & honor cat.outputMult (SSR 2.2x, WORKAHOLIC +25%, personality-scaled crew)
    let catBonus = 1;
    let residentCount = 0;
    for (let j = 0; j < state.cats.length; j++) {
      const c = state.cats[j];
      if (c.isEva || c.isImpostor) continue;
      if (c.deck === r.deck && (r.merged || c.col === r.col)) {
        residentCount++;
        const mult = typeof c.outputMult === 'number' && Number.isFinite(c.outputMult) ? c.outputMult : 1;
        if (c.isSSR) {
          catBonus += Math.max(0.5, mult - 1);
        } else if (mult >= 1.2) {
          catBonus += mult - 1;
        } else {
          catBonus += Math.max(0.02, 0.1 * mult);
        }
      }
    }

    const lvMult = 1 + (r.lv - 1) * 0.45;
    const mergeMult = r.merged ? 1.65 : 1;
    const eff = def.baseOutput * lvMult * mergeMult * r.synergyMult * catBonus * globalMult;
    r.outputPerSec = eff;
    r.residentCount = residentCount;
    r.effectiveCatCap = Math.round(def.catCap * (r.merged ? 1.65 : 1));
    totalAlloyPerSec += eff;
  }

  state.alloyPerSec = totalAlloyPerSec;
  state.bridgeBoost = bridgeBoost;
  state.wreckRadarBoost = wreckRadarBoost;
  state.cryoBoost = cryoBoost;
  state.catSpeedBuff = 1 + globalSpeedBuff;
  state.maxCats = getMaxCats(state);
}

// ---- 8. Deep-Space Salvage & Cryo-Pod Unpacking ----
function pickSpaceItemKind(state, rng) {
  const cryoFactor = 1 + (state.cryoBoost || 0);
  const wScrap = 36;
  const wFish = 24;
  const wOre = 20;
  const wCryo = 14 * cryoFactor;
  const wMyst = 6 * cryoFactor;
  const total = wScrap + wFish + wOre + wCryo + wMyst;
  let roll = rng() * total;
  if ((roll -= wScrap) < 0) return 'loot_scrap';
  if ((roll -= wFish) < 0) return 'loot_fish';
  if ((roll -= wOre) < 0) return 'loot_ore';
  if ((roll -= wCryo) < 0) return 'loot_cryo';
  return 'loot_mystery_cryo';
}

function spawnSpaceItem(state, rng, opts = {}) {
  const kind = opts.kind || pickSpaceItemKind(state, rng);
  const def = LOOT_DEFS[kind] || LOOT_DEFS.loot_scrap;
  const shipBottom = getShipBottomY(state);
  const camY = state.camY || 0;

  let x = opts.x;
  let y = opts.y;
  let vx = opts.vx;
  let vy = opts.vy;

  if (x === undefined || y === undefined) {
    // Choose a clean deep-space lane: upper sky (45%), lower deep space (35%), left/right flanks (20%)
    const laneRoll = rng();
    if (laneRoll < 0.48) {
      // Upper open deep space above ship prow
      const fromLeft = rng() < 0.5;
      x = fromLeft ? -14 : W + 14;
      y = 66 + rng() * 102; // y = 66..168 (well above prow at ~172)
      vx = (fromLeft ? 1 : -1) * (10 + rng() * 14);
      vy = (rng() - 0.5) * 3;
    } else if (laneRoll < 0.8) {
      // Lower deep space strictly below bottom thruster skirt & plumes (shipBottom + 94)
      const fromLeft = rng() < 0.5;
      x = fromLeft ? -14 : W + 14;
      const minY = Math.max(shipBottom + 94, camY + 340);
      const maxY = Math.max(minY + 120, camY + H - 86);
      y = minY + rng() * (maxY - minY);
      vx = (fromLeft ? 1 : -1) * (9 + rng() * 13);
      vy = rng() * 2.5;
    } else {
      // Left or right flanks outside the armored warship hull
      const leftSide = rng() < 0.5;
      x = leftSide ? 16 + rng() * 20 : SHIP_RIGHT + 14 + rng() * 18;
      y = Math.max(185, camY + 90) + rng() * 260;
      vx = (leftSide ? -1 : 1) * (1.5 + rng() * 2);
      vy = (rng() < 0.5 ? 1 : -1) * (6 + rng() * 8);
    }
  }

  const item = {
    id: ++state.nextEntityId,
    kind,
    sprite: def.sprite,
    x,
    y,
    vx: vx !== undefined ? vx : (rng() < 0.5 ? 1 : -1) * 12,
    vy: vy !== undefined ? vy : (rng() - 0.5) * 2.5,
    r: def.r,
    phase: rng() * Math.PI * 2,
    alloy: opts.alloy !== undefined ? opts.alloy : def.alloy,
    state: 'drift', // 'drift' | 'reeling'
    reelT: 0,
    reelDur: 0.36,
    startX: x,
    startY: y,
    anchorX: x,
    anchorY: y,
    guaranteedSSR: Boolean(opts.guaranteedSSR),
    isGoldDrop: Boolean(opts.isGoldDrop),
  };

  state.spaceItems.push(item);
  return item;
}

function spawnStarterSpaceItems(state, rng) {
  // 9 rich Minute-1 targets framed cleanly around the starter 1-deck ship (y=220..278)
  const presets = [
    { kind: 'loot_scrap', x: 56,  y: 94,  vx: 11,  vy: 0.8 },
    { kind: 'loot_cryo',  x: 174, y: 84,  vx: -9,  vy: 1.0 },
    { kind: 'loot_ore',   x: 294, y: 102, vx: -12, vy: 0.6 },
    { kind: 'loot_fish',  x: 114, y: 146, vx: 13,  vy: -0.6 },
    { kind: 'loot_scrap', x: 256, y: 148, vx: -11, vy: -0.5 },
    { kind: 'loot_ore',   x: 24,  y: 258, vx: 1.2, vy: 5.5 },
    { kind: 'loot_fish',  x: 338, y: 292, vx: -1.2, vy: -5.0 },
    { kind: 'loot_cryo',  x: 120, y: 392, vx: 10,  vy: -0.8 },
    { kind: 'loot_scrap', x: 266, y: 424, vx: -11, vy: 0.7 },
  ];
  for (let i = 0; i < presets.length; i++) {
    spawnSpaceItem(state, rng, presets[i]);
  }
}

function findNearestGrappleAnchor(state, tx, ty) {
  let best = null;
  let bestD2 = Infinity;

  // Prefer built grapple rooms
  const primaries = getAllPrimaryRooms(state);
  for (let i = 0; i < primaries.length; i++) {
    const r = primaries[i];
    if (r.typeId !== 'grapple') continue;
    const rect = getRoomRect(r.deck, r.col, r.merged);
    const ax = rect.x + rect.w * 0.5;
    const ay = rect.y + 18;
    const d2 = (ax - tx) * (ax - tx) + (ay - ty) * (ay - ty);
    if (d2 < bestD2) {
      bestD2 = d2;
      best = { x: ax, y: ay, room: r };
    }
  }
  if (best) return best;

  // Fallback to EVA cat if floating outside
  for (let i = 0; i < state.cats.length; i++) {
    const c = state.cats[i];
    if (c.isEva) return { x: c.x, y: c.y - 8, room: null };
  }

  // Final fallback: dorsal prow airlock hatch
  return { x: 184, y: DECK0_Y - 12, room: null };
}

export function startReelItem(state, item, anchor, rng, hooks) {
  if (!item || item.state !== 'drift') return false;
  const a = anchor || findNearestGrappleAnchor(state, item.x, item.y);
  item.state = 'reeling';
  item.reelT = 0;
  item.reelDur = 0.34;
  item.startX = item.x;
  item.startY = item.y;
  item.anchorX = a.x;
  item.anchorY = a.y;
  if (a.room) a.room.flashTimer = Math.max(a.room.flashTimer, 0.25);

  state.tethers.push({
    x0: a.x,
    y0: a.y,
    x1: item.x,
    y1: item.y,
    itemId: item.id,
    life: item.reelDur + 0.08,
    maxLife: item.reelDur + 0.08,
    gold: Boolean(item.isGoldDrop),
  });

  addSparks(state, item.x, item.y, 6, 48, rng);
  hooks?.onGrapple?.(item);
  emitSfx(hooks, 'grapple');
  return true;
}

function pickBestRoomForNewCat(state, rng) {
  const primaries = getAllPrimaryRooms(state);
  if (primaries.length === 0) return { deck: 0, col: 0 };
  // Prefer a room with lowest resident count / under cap
  let best = primaries[0];
  let bestScore = Infinity;
  for (let i = 0; i < primaries.length; i++) {
    const r = primaries[i];
    const score = (r.residentCount || 0) - (r.typeId === 'bunk' ? 0.5 : 0) + rng() * 0.3;
    if (score < bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return { deck: best.deck, col: best.col };
}

function resolveReeledItem(state, item, rng, hooks) {
  const def = LOOT_DEFS[item.kind] || LOOT_DEFS.loot_scrap;
  const alloyGain = Math.round(item.alloy);
  state.alloy += alloyGain;
  state.stats.totalSalvaged += 1;

  addSparks(state, item.anchorX, item.anchorY, 10, 62, rng);
  addFloater(state, item.anchorX, item.anchorY - 10, `+${alloyGain} ALLOY`, 1.3, Boolean(item.isGoldDrop));

  if (def.speedBoost) {
    state.fishBuffTimer = Math.min(12, state.fishBuffTimer + def.speedBoost);
  }

  hooks?.onSalvage?.(item, alloyGain);
  emitSfx(hooks, 'salvage');

  if (def.isCryo) {
    unpackCryoPod(state, item, rng, hooks);
  }
}

function unpackCryoPod(state, item, rng, hooks) {
  const isMystery = item.kind === 'loot_mystery_cryo';
  const roll = rng();

  // Mystery pods: 30% Impostor Alien Cat (NEVER deletes rooms!), unless guaranteedSSR
  if (isMystery && !item.guaranteedSSR && roll < 0.3) {
    const builtRooms = getAllPrimaryRooms(state);
    const spawnRoom =
      builtRooms.length > 0
        ? builtRooms[Math.floor(rng() * builtRooms.length)]
        : { deck: 0, col: 0, merged: false };
    const rect = getRoomRect(spawnRoom.deck, spawnRoom.col, Boolean(spawnRoom.merged));
    const spawnX = rect.x + 14 + rng() * Math.max(4, rect.w - 28);
    const imp = createCat(rng, {
      deck: spawnRoom.deck,
      col: spawnRoom.col,
      x: spawnX,
      isImpostor: true,
    });
    state.cats.push(imp);
    addSparks(state, imp.x, imp.y - 8, 14, 75, rng);
    addFloater(state, imp.x, imp.y - 22, 'IMPOSTOR! TAP 2X!', 2.0, true);
    setToast(state, 'ALIEN IMPOSTOR! TAP 2X FOR +120 ALLOY!', 3.0);
    hooks?.onCryoUnpack?.(imp);
    emitSfx(hooks, 'cryo');
    return;
  }

  const maxCats = getMaxCats(state);
  const currentCats = getActiveCatCount(state);

  // Never punish the player when crew is full! Grant generous bonus Alloy + bunk hint
  if (currentCats >= maxCats && !item.guaranteedSSR) {
    const bonus = isMystery ? 75 : 45;
    state.alloy += bonus;
    addFloater(state, item.anchorX, item.anchorY - 22, `+${bonus} ALLOY (FULL)`, 1.7, true);
    setToast(state, `CREW FULL (${currentCats}/${maxCats})! +${bonus} ALLOY · BUILD BOX BUNK`, 2.8);
    emitSfx(hooks, 'salvage');
    return;
  }

  const isSSR = Boolean(item.guaranteedSSR) || (isMystery ? roll < 0.65 : roll < 0.12);
  const home = pickBestRoomForNewCat(state, rng);
  const newCat = createCat(rng, {
    deck: home.deck,
    col: home.col,
    isSSR,
  });
  state.cats.push(newCat);
  state.stats.cryoUnpacked += 1;
  refreshAllClutter(state);
  recomputeStats(state);

  const label = isSSR ? `SSR CAT! ${newCat.name || 'LEGEND'}` : `NEW CAT: ${newCat.name || 'CREW'}`;
  addSparks(state, newCat.x, newCat.y - 10, isSSR ? 20 : 12, isSSR ? 88 : 65, rng);
  addFloater(state, newCat.x, newCat.y - 22, label, 1.8, isSSR);
  setToast(
    state,
    isSSR ? `SSR UNPACKED! ${newCat.name || 'LEGEND'} (2.2X OUTPUT)` : `CRYO UNPACKED! ${newCat.name || 'NEW CAT'} JOINED`,
    2.8
  );
  hooks?.onCryoUnpack?.(newCat);
  emitSfx(hooks, 'cryo');
}

// ---- 9. Segment-to-Circle Swipe-to-Salvage ----
function distSqToSegment(px, py, x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 0.0001) {
    const ex = px - x0;
    const ey = py - y0;
    return ex * ex + ey * ey;
  }
  const t = clamp(((px - x0) * dx + (py - y0) * dy) / lenSq, 0, 1);
  const cx = x0 + t * dx;
  const cy = y0 + t * dy;
  const ex = px - cx;
  const ey = py - cy;
  return ex * ex + ey * ey;
}

const SWIPE_HIT_COOLDOWN = 0.25;

export function swipeSalvage(state, x0, y0, x1, y1, camY = 0, rng = Math.random, hooks = {}) {
  const r = rng || Math.random;
  const wy0 = y0 + camY;
  const wy1 = y1 + camY;

  let hits = 0;
  const reeledItems = [];
  let bonkedImpostors = 0;
  let raiderHit = false;

  // 1. Check all drifting space salvage items
  for (let i = 0; i < state.spaceItems.length; i++) {
    const item = state.spaceItems[i];
    if (item.state !== 'drift') continue;
    const hitR = item.r + 14;
    if (distSqToSegment(item.x, item.y, x0, wy0, x1, wy1) <= hitR * hitR) {
      if (startReelItem(state, item, null, r, hooks)) {
        hits++;
        reeledItems.push(item);
      }
    }
  }

  // 2. Check Impostor cats (with 0.25s per-target swipe cooldown so 1 swipe = 1 hit)
  for (let i = state.cats.length - 1; i >= 0; i--) {
    const cat = state.cats[i];
    if (!cat.isImpostor || cat.mode === 'yeet') continue;
    if (state.time - (cat.lastSwipeHitTime ?? -999) < SWIPE_HIT_COOLDOWN) continue;
    const hitR = 22;
    if (distSqToSegment(cat.x, cat.y - 8, x0, wy0, x1, wy1) <= hitR * hitR) {
      cat.lastSwipeHitTime = state.time;
      const alloyBefore = state.alloy;
      const res = bonkImpostor(state, cat, r, hooks) || { popped: false, bonusAlloy: 0 };
      hits++;
      bonkedImpostors++;
      if (res.popped) {
        const bonus = res.bonusAlloy || 120;
        // Guard against double-crediting since cats.js already adds bonusAlloy to state.alloy
        if (state.alloy === alloyBefore) {
          state.alloy += bonus;
        }
        addFloater(state, cat.x, cat.y - 18, `+${bonus} IMPOSTOR!`, 1.7, true);
        state.shake = Math.max(state.shake, 3.2);
      } else {
        addFloater(state, cat.x, cat.y - 18, 'BONK! 1 MORE!', 1.0, false);
      }
      hooks?.onImpostorBonk?.(cat, res.popped);
      // Avoid duplicate SFX if cats.js already fired hooks.playSfx
      if (!(hooks && typeof hooks.playSfx === 'function')) {
        emitSfx(hooks, 'bonk');
      }
    }
  }

  // 3. Check Pirate Raider Skiff manual tap/swipe (with 0.25s per-target swipe cooldown)
  if (state.raider && state.raider.active) {
    const rd = state.raider;
    if (state.time - (rd.lastSwipeHitTime ?? -999) >= SWIPE_HIT_COOLDOWN) {
      const hitR = 26;
      if (distSqToSegment(rd.x, rd.y, x0, wy0, x1, wy1) <= hitR * hitR) {
        rd.lastSwipeHitTime = state.time;
        hitRaider(state, r, hooks);
        hits++;
        raiderHit = true;
      }
    }
  }

  return { hits, reeledItems, bonkedImpostors, raiderHit };
}

export function tapCat(state, worldX, worldY, rng = Math.random, hooks = {}) {
  const r = rng || Math.random;
  for (let i = state.cats.length - 1; i >= 0; i--) {
    const cat = state.cats[i];
    if (!cat || cat.mode === 'yeet') continue;
    const dx = cat.x - worldX;
    const dy = (cat.y - 8) - worldY;
    if (dx * dx + dy * dy > 18 * 18) continue;

    if (cat.isImpostor) {
      if (state.time - (cat.lastSwipeHitTime ?? -999) < SWIPE_HIT_COOLDOWN) {
        return { hit: true, cat, cooldown: true, impostorResult: { popped: false, bonusAlloy: 0 } };
      }
      cat.lastSwipeHitTime = state.time;
    }

    const alloyBefore = state.alloy;
    const res = tapCatEntity(state, cat, r, hooks);
    if (cat.isImpostor) {
      if (res.popped) {
        const bonus = res.bonusAlloy || 120;
        if (state.alloy === alloyBefore) state.alloy += bonus;
        addFloater(state, cat.x, cat.y - 18, `+${bonus} IMPOSTOR!`, 1.7, true);
        state.shake = Math.max(state.shake, 3.2);
      } else {
        addFloater(state, cat.x, cat.y - 18, 'BONK!', 0.9, false);
      }
      hooks?.onImpostorBonk?.(cat, Boolean(res.popped));
      if (!(hooks && typeof hooks.playSfx === 'function')) {
        emitSfx(hooks, 'bonk');
      }
      return { hit: true, cat, impostorResult: res };
    }

    if (!(hooks && typeof hooks.playSfx === 'function')) {
      emitSfx(hooks, 'cryo');
    }
    return { hit: true, cat, result: res };
  }
  return { hit: false, cat: null };
}

// ---- 10. Build, Auto-Merge, Upgrade & Unlimited Vertical Expand ----
export function buildRoom(state, deck, col, typeId, rng = Math.random, hooks = {}) {
  const r = rng || Math.random;
  const dObj = state.decks[deck];
  const def = ROOM_TYPES[typeId];
  if (!dObj || (col !== 0 && col !== 1) || !def) {
    return { ok: false, reason: 'invalid_slot' };
  }
  if (dObj.slots[col]) {
    return { ok: false, reason: 'occupied' };
  }
  const cost = getRoomBuildCost(state, typeId);
  if (state.alloy < cost) {
    setToast(state, `NEED ${cost} ALLOY FOR ${def.name}`, 1.6);
    emitSfx(hooks, 'error');
    return { ok: false, reason: 'insufficient_alloy', cost };
  }

  state.alloy -= cost;
  const prevSynergyIds = new Set(state.synergyLinks.map((s) => `${s.id}:${s.roomIds.join(',')}`));
  const room = makeRoomObject(deck, col, typeId, 1);
  dObj.slots[col] = room;

  const rect = getRoomRect(deck, col, false);
  addSparks(state, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5, 14, 72, r);
  addFloater(state, rect.x + rect.w * 0.5, rect.y + 14, `${def.name} BUILT!`, 1.3, false);

  let merged = false;
  let finalRoom = room;

  // Auto-Merge Check: col 0 and col 1 on the SAME deck have the SAME typeId -> 1U + 1U = 2U Grand Room!
  const left = dObj.slots[0];
  const right = dObj.slots[1];
  if (left && right && !left.merged && !right.merged && left.typeId === right.typeId) {
    merged = true;
    const mergedLv = clamp(
      Math.max(left.lv, right.lv) + (left.lv > 1 && right.lv > 1 ? 1 : 0),
      1,
      MAX_ROOM_LEVEL
    );
    left.merged = true;
    left.isMergeSlave = false;
    left.isMergedSecondary = false;
    left.linkedTo = null;
    left.lv = mergedLv;
    left.flashTimer = 0.85;

    right.merged = true;
    right.isMergeSlave = true;
    right.isMergedSecondary = true;
    right.mergedInto = 0;
    right.linkedTo = left.id;
    right.lv = mergedLv;

    finalRoom = left;
    state.stats.totalMerges += 1;
    state.shake = Math.max(state.shake, 4.2);

    const seamX = COL_X[0] + COL_W + 2;
    const seamY = deckTopY(deck) + Math.floor(DECK_H * 0.5);
    addSparks(state, seamX, seamY, 26, 95, r);
    addFloater(state, seamX, deckTopY(deck) + 10, `MERGED! ${def.grandName}`, 2.1, true);
    setToast(state, `MERGED! ${def.grandName} (1.65X OUTPUT)`, 2.8);
    hooks?.onMerge?.(left);
    emitSfx(hooks, 'merge');
  } else {
    hooks?.onBuild?.(room);
    emitSfx(hooks, 'weld');
  }

  // Recompute Synergies, Clutter & Stats
  const links = recomputeSynergies(state);
  const newSynergies = [];
  for (let i = 0; i < links.length; i++) {
    const ln = links[i];
    const key = `${ln.id}:${ln.roomIds.join(',')}`;
    if (!prevSynergyIds.has(key)) {
      newSynergies.push(ln);
      addSparks(state, ln.x, ln.y, 16, 70, r);
      addFloater(state, ln.x, ln.y - 10, `SYNERGY! ${ln.name}`, 1.9, true);
      if (!merged) setToast(state, `SYNERGY LINKED: ${ln.name}!`, 2.6);
      hooks?.onSynergy?.(ln);
      emitSfx(hooks, 'synergy');
    }
  }

  refreshAllClutter(state);
  recomputeStats(state);
  saveState(state);

  return { ok: true, room: finalRoom, merged, newSynergies, cost };
}

export function upgradeRoom(state, deck, col, rng = Math.random, hooks = {}) {
  const r = rng || Math.random;
  const room = getPrimaryRoom(state, deck, col);
  if (!room) return { ok: false, reason: 'no_room' };
  if (room.lv >= MAX_ROOM_LEVEL) {
    setToast(state, `${ROOM_TYPES[room.typeId].name} ALREADY MAX LV`, 1.4);
    emitSfx(hooks, 'error');
    return { ok: false, reason: 'max_level' };
  }
  const cost = getRoomUpgradeCost(room);
  if (state.alloy < cost) {
    setToast(state, `NEED ${cost} ALLOY TO UPGRADE`, 1.5);
    emitSfx(hooks, 'error');
    return { ok: false, reason: 'insufficient_alloy', cost };
  }

  state.alloy -= cost;
  room.lv += 1;
  room.flashTimer = 0.55;
  if (room.merged && state.decks[room.deck]?.slots[1]) {
    state.decks[room.deck].slots[1].lv = room.lv;
  }

  const rect = getRoomRect(room.deck, room.col, room.merged);
  addSparks(state, rect.x + rect.w * 0.5, rect.y + rect.h * 0.5, 14, 72, r);
  addFloater(state, rect.x + rect.w * 0.5, rect.y + 12, `LV ${room.lv}!`, 1.3, true);

  refreshRoomClutter(state, room);
  recomputeStats(state);
  hooks?.onUpgrade?.(room);
  emitSfx(hooks, 'upgrade');
  saveState(state);

  return { ok: true, room, cost };
}

export function expandDeck(state, rng = Math.random, hooks = {}) {
  const r = rng || Math.random;
  const cost = getExpandDeckCost(state);
  if (state.alloy < cost) {
    setToast(state, `NEED ${cost} ALLOY FOR DECK ${state.decks.length + 1}`, 1.7);
    emitSfx(hooks, 'error');
    return { ok: false, reason: 'insufficient_alloy', cost };
  }

  state.alloy -= cost;
  const newIdx = state.decks.length;
  state.decks.push({ index: newIdx, slots: [null, null] });

  // Push any space loot overlapping the new deck or bottom thruster skirt/plumes strictly below shipBottom + 94
  const thrusterClearY = getShipBottomY(state) + 94;
  for (let i = 0; i < state.spaceItems.length; i++) {
    const it = state.spaceItems[i];
    if (
      it.state === 'drift' &&
      it.x > SHIP_X - 18 &&
      it.x < SHIP_RIGHT + 18 &&
      it.y >= deckTopY(newIdx) - 6 &&
      it.y < thrusterClearY + it.r
    ) {
      it.y = thrusterClearY + it.r + 12 + r() * 36;
      if (it.vy < 0) it.vy = Math.abs(it.vy);
    }
  }

  const fy = deckFloorY(newIdx);
  for (let sx = SHIP_X + 20; sx <= SHIP_RIGHT - 20; sx += 44) {
    addSparks(state, sx, fy, 6, 65, r);
  }
  addFloater(state, 184, deckTopY(newIdx) + 18, `DECK ${newIdx + 1} WELDED!`, 1.9, true);
  setToast(state, `DECK ${newIdx + 1} EXPANDED! 2 NEW BUILD SLOTS`, 2.5);
  state.shake = Math.max(state.shake, 3.6);

  recomputeStats(state);
  hooks?.onExpand?.(newIdx);
  emitSfx(hooks, 'expand');
  saveState(state);

  return { ok: true, deckIndex: newIdx, cost };
}

// ---- 11. Pirate Raider Skiff & Single Non-Blocking GOLD WRECK (AD) ----
function spawnRaider(state, rng, hooks) {
  const fromLeft = rng() < 0.5;
  state.raider = {
    active: true,
    sprite: 'ship_raider',
    x: fromLeft ? -28 : W + 28,
    y: 112 + rng() * 24,
    vx: fromLeft ? 28 : -28,
    hp: 3,
    maxHp: 3,
    life: 26,
    flashTimer: 0,
    rewardPerDrop: 24 + state.decks.length * 8,
  };
  setToast(state, 'PIRATE RAIDER INBOUND! TURRETS OR TAP 3X!', 2.8);
  hooks?.onRaiderSpawn?.(state.raider);
}

export function hitRaider(state, rng = Math.random, hooks = {}) {
  const rd = state.raider;
  if (!rd || !rd.active) return { hit: false, destroyed: false };
  const r = rng || Math.random;

  rd.hp -= 1;
  rd.flashTimer = 0.22;
  addSparks(state, rd.x, rd.y, 12, 74, r);
  addFloater(state, rd.x, rd.y - 12, rd.hp > 0 ? `HIT! (${rd.hp})` : 'BOOM!', 0.9, rd.hp <= 0);

  if (rd.hp <= 0) {
    rd.active = false;
    state.stats.raidersDestroyed += 1;
    state.shake = Math.max(state.shake, 4.5);
    addSparks(state, rd.x, rd.y, 28, 105, r);
    setToast(state, 'RAIDER DESTROYED! 4 SALVAGE DROPS!', 2.6);

    // Shower 4 juicy scrap & ore drops!
    const kinds = ['loot_ore', 'loot_scrap', 'loot_ore', 'loot_fish'];
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * Math.PI * 2 + r() * 0.6;
      spawnSpaceItem(state, r, {
        kind: kinds[i],
        x: clamp(rd.x + Math.cos(ang) * 22, 24, W - 24),
        y: clamp(rd.y + Math.sin(ang) * 16, 68, 170),
        vx: Math.cos(ang) * 16,
        vy: Math.sin(ang) * 6,
        alloy: rd.rewardPerDrop,
      });
    }

    state.raiderTimer = 36 + r() * 10;
    hooks?.onRaiderDestroyed?.(rd);
    emitSfx(hooks, 'boom');
    return { hit: true, destroyed: true };
  }

  emitSfx(hooks, 'laser');
  return { hit: true, destroyed: false };
}

export function triggerGoldWreckAd(state, rng = Math.random, hooks = {}) {
  const gw = state.goldWreck;
  if (!gw || !gw.available || gw.phase !== 'drifting') {
    setToast(state, 'NO GOLD WRECK IN RADAR RANGE', 1.5);
    emitSfx(hooks, 'error');
    return { ok: false, reason: 'not_available' };
  }
  const r = rng || Math.random;

  const deckCost = getExpandDeckCost(state);
  // Scales dynamically: +220..360 early/mid game, and always enough to fund a full new deck at high deck counts!
  const scaled = Math.round(deckCost * 1.45 + 110);
  const totalAlloy = deckCost > 320 ? Math.max(360, deckCost + 60) : clamp(scaled, 220, 360);

  gw.phase = 'frenzy';
  gw.available = false;
  gw.frenzyTimer = 0;
  gw.frenzyDur = state.simWaitMode ? 30.0 : 2.5;
  gw.beamCooldown = 0;
  gw.totalAlloy = totalAlloy;
  gw.alloyDelivered = 0;

  setToast(state, `GOLD WRECK DISMANTLE! +${totalAlloy} ALLOY + SSR POD!`, 2.8);
  state.shake = Math.max(state.shake, 3.0);
  hooks?.onGoldWreckStart?.(gw);
  emitSfx(hooks, 'ad_start');

  return { ok: true, totalAlloy, duration: gw.frenzyDur };
}

// ---- 12. Main Simulation Step (`stepWorld`) ----
export function stepWorld(state, dt, rng = Math.random, hooks = {}) {
  const stepDt = clamp(dt || 0, 0, 0.1);
  if (stepDt <= 0) return;
  const r = rng || Math.random;

  state.time += stepDt;
  if (state.shake > 0) state.shake = Math.max(0, state.shake - stepDt * 14);
  if (state.fishBuffTimer > 0) state.fishBuffTimer = Math.max(0, state.fishBuffTimer - stepDt);
  if (state.toast && state.toast.life > 0) {
    state.toast.life -= stepDt;
    if (state.toast.life <= 0) state.toast = null;
  }

  // 1. Passive room Alloy production & room automated actions (grapple auto-reel, turret laser)
  recomputeStats(state);
  state.alloy += state.alloyPerSec * stepDt;

  const primaries = getAllPrimaryRooms(state);
  for (let i = 0; i < primaries.length; i++) {
    const room = primaries[i];
    if (room.flashTimer > 0) room.flashTimer = Math.max(0, room.flashTimer - stepDt);
    const def = ROOM_TYPES[room.typeId];
    if (!def) continue;

    // Grapple Bay auto-reel
    if (room.typeId === 'grapple') {
      room.actionTimer -= stepDt;
      if (room.actionTimer <= 0) {
        const interval = (def.reelInterval / (1 + (room.lv - 1) * 0.35)) / (room.merged ? 1.5 : 1);
        room.actionTimer = Math.max(1.1, interval);
        // Pick nearest drifting space item
        const rect = getRoomRect(room.deck, room.col, room.merged);
        const ax = rect.x + rect.w * 0.5;
        const ay = rect.y + 18;
        let nearest = null;
        let bestD2 = Infinity;
        for (let j = 0; j < state.spaceItems.length; j++) {
          const it = state.spaceItems[j];
          if (it.state !== 'drift') continue;
          const d2 = (it.x - ax) * (it.x - ax) + (it.y - ay) * (it.y - ay);
          if (d2 < bestD2) {
            bestD2 = d2;
            nearest = it;
          }
        }
        if (nearest) {
          startReelItem(state, nearest, { x: ax, y: ay, room }, r, hooks);
        }
      }
    }

    // Laser Turret auto-fire at Pirate Raider OR drifting Ore Meteors
    if (room.typeId === 'turret') {
      room.actionTimer -= stepDt;
      if (room.actionTimer <= 0) {
        const interval =
          def.fireInterval / (1 + (room.lv - 1) * 0.25) / (room.fireRateMult || 1) / (room.merged ? 1.45 : 1);
        const rect = getRoomRect(room.deck, room.col, room.merged);
        const fx = rect.x + rect.w * 0.5;
        const fy = rect.y + 14;

        if (state.raider && state.raider.active) {
          room.actionTimer = Math.max(0.45, interval);
          room.flashTimer = 0.25;
          state.lasers.push({
            x0: fx,
            y0: fy,
            x1: state.raider.x,
            y1: state.raider.y,
            life: 0.22,
            maxLife: 0.22,
          });
          hooks?.onTurretFire?.(room, state.raider);
          hitRaider(state, r, hooks);
        } else {
          // Check for drifting loot_ore meteor to crack into bonus loot!
          let meteor = null;
          for (let j = 0; j < state.spaceItems.length; j++) {
            const it = state.spaceItems[j];
            if (it.state === 'drift' && it.kind === 'loot_ore' && it.x > 16 && it.x < W - 16) {
              meteor = it;
              break;
            }
          }
          if (meteor) {
            room.actionTimer = Math.max(1.2, interval * 1.8);
            room.flashTimer = 0.22;
            state.lasers.push({
              x0: fx,
              y0: fy,
              x1: meteor.x,
              y1: meteor.y,
              life: 0.2,
              maxLife: 0.2,
            });
            meteor.alloy = Math.round(meteor.alloy * 1.35);
            addSparks(state, meteor.x, meteor.y, 10, 65, r);
            startReelItem(state, meteor, { x: fx, y: fy, room }, r, hooks);
            emitSfx(hooks, 'laser');
          } else {
            room.actionTimer = 0.5;
          }
        }
      }
    }
  }

  // 2. Step Space Salvage Items & Ambient Replenishment
  state.spawnTimer -= stepDt;
  const thrusterClearY = getShipBottomY(state) + 94;
  let driftingCount = 0;
  for (let i = state.spaceItems.length - 1; i >= 0; i--) {
    const it = state.spaceItems[i];
    if (it.state === 'drift') {
      driftingCount++;
      it.phase += stepDt * 2.1;
      it.x += it.vx * stepDt;
      it.y += (it.vy + Math.sin(it.phase) * 3.5) * stepDt;
      // Keep lower-space loot strictly clear of bottom thruster skirt & plumes
      if (
        it.x > SHIP_X - 16 &&
        it.x < SHIP_RIGHT + 16 &&
        it.y >= getShipBottomY(state) - 4 &&
        it.y < thrusterClearY + it.r
      ) {
        it.y = thrusterClearY + it.r;
        if (it.vy < 0) it.vy = Math.abs(it.vy);
      }
      // Remove if drifted well outside play space
      if (it.x < -56 || it.x > W + 56 || it.y < 36 || it.y > getShipBottomY(state) + 340) {
        state.spaceItems.splice(i, 1);
      }
    } else if (it.state === 'reeling') {
      it.reelT += stepDt;
      const p = clamp(it.reelT / it.reelDur, 0, 1);
      const ease = p * p * (3 - 2 * p);
      it.x = it.startX + (it.anchorX - it.startX) * ease;
      it.y = it.startY + (it.anchorY - it.startY) * ease;
      if (p >= 1) {
        state.spaceItems.splice(i, 1);
        resolveReeledItem(state, it, r, hooks);
      }
    }
  }

  if (state.spawnTimer <= 0) {
    state.spawnTimer = driftingCount < 6 ? 1.1 : 2.1;
    if (driftingCount < 10) {
      spawnSpaceItem(state, r);
    }
  }

  // 3. Step Pirate Raider Skiff
  if (state.raider && state.raider.active) {
    const rd = state.raider;
    if (rd.flashTimer > 0) rd.flashTimer = Math.max(0, rd.flashTimer - stepDt);
    rd.x += rd.vx * stepDt;
    rd.y += Math.sin(state.time * 2.2) * 8 * stepDt;
    rd.life -= stepDt;
    if (rd.life > 4) {
      if (rd.x < 46 && rd.vx < 0) rd.vx = Math.abs(rd.vx);
      if (rd.x > W - 46 && rd.vx > 0) rd.vx = -Math.abs(rd.vx);
    } else if (rd.x < -48 || rd.x > W + 48 || rd.life <= 0) {
      rd.active = false;
      state.raiderTimer = 34 + r() * 10;
    }
  } else if (state.decks.length >= 2 || hasRoomType(state, 'turret')) {
    state.raiderTimer -= stepDt;
    if (state.raiderTimer <= 0) {
      spawnRaider(state, r, hooks);
    }
  }

  // 4. Step Single Non-Blocking GOLD WRECK (AD)
  stepGoldWreck(state, stepDt, r, hooks);

  // 5. Step Cats via cats.js (with Box Bunk slacker recovery) & Elevator Tracking
  if (hasRoomType(state, 'bunk')) {
    for (let i = 0; i < state.cats.length; i++) {
      const c = state.cats[i];
      if (c && c.personality === 'SLACKER' && c.mode === 'nap' && c.stateTimer > 0) {
        c.stateTimer -= stepDt * 0.85;
      }
    }
  }
  stepCats(state, stepDt, r, hooks);
  stepElevator(state, stepDt);

  // 6. Step Tethers, Lasers, Sparks, Floaters & Bubbles
  for (let i = state.tethers.length - 1; i >= 0; i--) {
    const t = state.tethers[i];
    t.life -= stepDt;
    if (t.itemId) {
      const it = state.spaceItems.find((s) => s.id === t.itemId);
      if (it) {
        t.x1 = it.x;
        t.y1 = it.y;
      }
    }
    if (t.life <= 0) state.tethers.splice(i, 1);
  }

  for (let i = state.lasers.length - 1; i >= 0; i--) {
    state.lasers[i].life -= stepDt;
    if (state.lasers[i].life <= 0) state.lasers.splice(i, 1);
  }

  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const s = state.sparks[i];
    s.x += s.vx * stepDt;
    s.y += s.vy * stepDt;
    s.vy += 85 * stepDt;
    s.life -= stepDt;
    if (s.life <= 0) state.sparks.splice(i, 1);
  }

  for (let i = state.floaters.length - 1; i >= 0; i--) {
    const f = state.floaters[i];
    f.y += f.vy * stepDt;
    f.life -= stepDt;
    if (f.life <= 0) state.floaters.splice(i, 1);
  }

  for (let i = state.bubbles.length - 1; i >= 0; i--) {
    state.bubbles[i].life -= stepDt;
    if (state.bubbles[i].life <= 0) state.bubbles.splice(i, 1);
  }

  // Periodic autosave every ~12s
  state.autosaveTimer -= stepDt;
  if (state.autosaveTimer <= 0) {
    state.autosaveTimer = 12;
    saveState(state);
  }
}

function stepGoldWreck(state, dt, rng, hooks) {
  const gw = state.goldWreck;
  if (!gw) return;

  if (gw.phase === 'cooldown') {
    gw.available = false;
    const radarSpeed = 1 + (state.wreckRadarBoost || 0);
    gw.nextSpawnIn -= dt * radarSpeed;
    if (gw.nextSpawnIn <= 0) {
      gw.phase = 'drifting';
      gw.available = true;
      gw.x = -52;
      gw.y = 108;
      gw.vx = 18;
      gw.stayTimer = 48;
      setToast(state, 'GOLD WRECK DETECTED! TAP [GOLD WRECK (AD)]', 3.0);
    }
  } else if (gw.phase === 'drifting') {
    gw.stayTimer -= dt;
    gw.x += gw.vx * dt;
    gw.y = 108 + Math.sin(state.time * 1.1) * 7;
    if (gw.stayTimer > 8) {
      if (gw.x < 72 && gw.vx < 0) gw.vx = Math.abs(gw.vx);
      if (gw.x > W - 72 && gw.vx > 0) gw.vx = -Math.abs(gw.vx);
    } else if (gw.x < -70 || gw.x > W + 70 || gw.stayTimer <= 0) {
      gw.phase = 'cooldown';
      gw.available = false;
      gw.nextSpawnIn = 75;
    }
  } else if (gw.phase === 'frenzy') {
    gw.frenzyTimer += dt;
    gw.beamCooldown -= dt;
    // Gently center the wreck over the warship prow during dismantle frenzy
    gw.x += (184 - gw.x) * Math.min(1, dt * 2.5);
    gw.y = 104 + Math.sin(state.time * 14) * 2.5;

    if (gw.beamCooldown <= 0) {
      gw.beamCooldown = 0.18;
      // All grapple rooms (or prow hardpoints) fire rapid golden beams!
      const anchors = [];
      const primaries = getAllPrimaryRooms(state);
      for (let i = 0; i < primaries.length; i++) {
        if (primaries[i].typeId === 'grapple') {
          const rect = getRoomRect(primaries[i].deck, primaries[i].col, primaries[i].merged);
          anchors.push({ x: rect.x + rect.w * 0.5, y: rect.y + 14 });
        }
      }
      if (anchors.length === 0) {
        anchors.push({ x: 136, y: DECK0_Y - 12 }, { x: 232, y: DECK0_Y - 12 });
      } else if (anchors.length === 1) {
        anchors.push({ x: 136, y: DECK0_Y - 12 });
      }

      for (let i = 0; i < anchors.length; i++) {
        const tx = gw.x + (rng() - 0.5) * 56;
        const ty = gw.y + (rng() - 0.5) * 22;
        state.tethers.push({
          x0: anchors[i].x,
          y0: anchors[i].y,
          x1: tx,
          y1: ty,
          itemId: null,
          life: 0.22,
          maxLife: 0.22,
          gold: true,
        });
        addSparks(state, tx, ty, 6, 75, rng);
      }

      const targetDelivered = Math.floor((gw.frenzyTimer / gw.frenzyDur) * gw.totalAlloy);
      const delta = Math.max(0, targetDelivered - gw.alloyDelivered);
      if (delta > 0) {
        state.alloy += delta;
        gw.alloyDelivered += delta;
        addFloater(state, gw.x + (rng() - 0.5) * 32, gw.y + 6, `+${delta}`, 0.9, true);
      }
      state.shake = Math.max(state.shake, 1.8);
    }

    if (gw.frenzyTimer >= gw.frenzyDur) {
      const rem = Math.max(0, gw.totalAlloy - gw.alloyDelivered);
      if (rem > 0) {
        state.alloy += rem;
        gw.alloyDelivered += rem;
      }
      state.stats.goldWrecksSalvaged += 1;
      addSparks(state, gw.x, gw.y, 32, 115, rng);
      state.shake = Math.max(state.shake, 4.5);

      // Guaranteed SSR Cat Cryo-Pod auto-reels straight into the warship!
      const ssrPod = spawnSpaceItem(state, rng, {
        kind: 'loot_mystery_cryo',
        x: gw.x,
        y: gw.y,
        vx: 0,
        vy: 0,
        alloy: 35,
        guaranteedSSR: true,
        isGoldDrop: true,
      });
      startReelItem(state, ssrPod, null, rng, hooks);

      setToast(state, `WRECK SALVAGED! +${gw.totalAlloy} ALLOY & SSR CAT POD!`, 3.2);
      gw.phase = 'cooldown';
      gw.available = false;
      gw.nextSpawnIn = 75;
      hooks?.onGoldWreckComplete?.(gw.totalAlloy);
      emitSfx(hooks, 'ad_done');
      saveState(state);
    }
  }
}

function stepElevator(state, dt) {
  const elev = state.elevator;
  if (!elev) return;
  let targetY = elev.targetY;

  for (let i = 0; i < state.cats.length; i++) {
    const c = state.cats[i];
    if (c.mode === 'ride_elev' || c.ridingElevator) {
      targetY = c.y;
      break;
    }
  }

  const maxFloor = deckFloorY(Math.max(0, state.decks.length - 1));
  targetY = clamp(targetY, deckFloorY(0), maxFloor);
  elev.targetY = targetY;

  const dy = elev.targetY - elev.y;
  const maxStep = 96 * dt;
  if (Math.abs(dy) <= maxStep) {
    elev.y = elev.targetY;
  } else {
    elev.y += Math.sign(dy) * maxStep;
  }
  state.elevY = elev.y;
}

// ---- 13. Initial Starter State & Autosave Persistence ----
export function createInitialState(seed = 7) {
  const rng = createSeededRng(seed);

  const state = {
    v: 2,
    seed,
    time: 0,
    alloy: 75, // Enough to expand Deck 1 or build right after 1-2 swipes!
    alloyPerSec: 0,
    bridgeBoost: 0,
    wreckRadarBoost: 0,
    cryoBoost: 0,
    catSpeedBuff: 1,
    fishBuffTimer: 0,
    maxCats: 4,
    camY: 0,
    shake: 0,
    simWaitMode: false,
    nextEntityId: 100,
    autosaveTimer: 12,
    spawnTimer: 2.0,
    raiderTimer: 38,

    // Minute-1: Start with 1 Deck (Deck 0 only) so vast deep space surrounds the ship!
    decks: [
      {
        index: 0,
        slots: [
          makeRoomObject(0, 0, 'reactor', 1),
          makeRoomObject(0, 1, 'grapple', 1),
        ],
      },
    ],
    synergyLinks: [],
    cats: [],
    spaceItems: [],
    tethers: [],
    lasers: [],
    sparks: [],
    floaters: [],
    bubbles: [],
    toast: { text: 'SWIPE SPACE LOOT · BUILD & MERGE ROOMS!', life: 3.2, maxLife: 3.2 },
    elevY: deckFloorY(0),
    elevator: { y: deckFloorY(0), targetY: deckFloorY(0) },
    raider: { active: false, x: -40, y: 112, vx: 26, hp: 3, maxHp: 3, life: 0, flashTimer: 0 },
    goldWreck: {
      phase: 'cooldown', // 'cooldown' | 'drifting' | 'frenzy'
      available: false,
      nextSpawnIn: 18, // First arrives at ~18s so players & testers see it early!
      stayTimer: 0,
      x: -52,
      y: 108,
      vx: 18,
      frenzyTimer: 0,
      frenzyDur: 2.5,
      beamCooldown: 0,
      totalAlloy: 260,
      alloyDelivered: 0,
      sprite: 'ship_gold_wreck',
    },
    stats: {
      totalSalvaged: 0,
      cryoUnpacked: 0,
      totalMerges: 0,
      raidersDestroyed: 0,
      goldWrecksSalvaged: 0,
    },
  };

  // Delay first starter grapple auto-reel slightly so Minute-1 displays all 9 drifting space targets
  if (state.decks[0].slots[1]) {
    state.decks[0].slots[1].actionTimer = 3.2;
  }

  // Starter crew: 1 indoor beanie cat in reactor, 1 tethered EVA helmet cat outside Deck 0 right
  const indoorCat = createCat(rng, {
    deck: 0,
    col: 0,
    x: COL_X[0] + 44,
    hat: 'beanie',
    isEva: false,
    personality: PERSONALITIES?.WORKAHOLIC ? 'WORKAHOLIC' : undefined,
  });
  const evaCat = createCat(rng, {
    deck: 0,
    col: 1,
    x: SHIP_RIGHT + 18,
    y: deckFloorY(0) - 18,
    hat: 'helmet',
    isEva: true,
    personality: PERSONALITIES?.CURIOUS ? 'CURIOUS' : undefined,
  });
  state.cats.push(indoorCat, evaCat);

  // Spawn 9 rich floating deep-space targets immediately on Minute-1!
  spawnStarterSpaceItems(state, rng);
  recomputeSynergies(state);
  refreshAllClutter(state);
  recomputeStats(state);

  return state;
}

export function saveState(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const payload = {
      v: 2,
      seed: state.seed,
      time: state.time,
      alloy: state.alloy,
      raiderTimer: state.raiderTimer,
      decks: state.decks.map((d) => ({
        index: d.index,
        slots: d.slots.map((r) =>
          r
            ? {
                id: r.id,
                typeId: r.typeId,
                deck: r.deck,
                col: r.col,
                lv: r.lv,
                merged: r.merged,
                isMergeSlave: r.isMergeSlave,
                mergedInto: r.mergedInto,
              }
            : null
        ),
      })),
      cats: state.cats.filter((c) => !c.isImpostor),
      goldWreckNextIn: state.goldWreck ? Math.max(5, state.goldWreck.nextSpawnIn) : 35,
      stats: state.stats,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function loadState(fallbackSeed = 7) {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw);
    if (!data || data.v !== 2 || !Array.isArray(data.decks) || data.decks.length === 0) {
      return null;
    }

    const state = createInitialState(data.seed || fallbackSeed);
    state.time = Number(data.time) || 0;
    state.alloy = Number.isFinite(data.alloy) ? data.alloy : 75;
    state.raiderTimer = Number.isFinite(data.raiderTimer) ? data.raiderTimer : 38;
    state.decks = data.decks.map((d, idx) => ({
      index: idx,
      slots: [0, 1].map((c) => {
        const s = d.slots && d.slots[c];
        if (!s || !ROOM_TYPES[s.typeId]) return null;
        const room = makeRoomObject(idx, c, s.typeId, clamp(Number(s.lv) || 1, 1, MAX_ROOM_LEVEL));
        room.merged = Boolean(s.merged);
        room.isMergeSlave = Boolean(s.isMergeSlave);
        room.isMergedSecondary = Boolean(s.isMergeSlave);
        room.mergedInto = s.mergedInto ?? null;
        room.linkedTo = s.isMergeSlave ? `r_${idx}_0` : null;
        room.flashTimer = 0;
        return room;
      }),
    }));

    if (Array.isArray(data.cats) && data.cats.length > 0) {
      state.cats = data.cats;
    }
    if (data.stats && typeof data.stats === 'object') {
      state.stats = { ...state.stats, ...data.stats };
    }
    if (Number.isFinite(data.goldWreckNextIn)) {
      state.goldWreck.nextSpawnIn = clamp(data.goldWreckNextIn, 6, 75);
    }

    recomputeSynergies(state);
    refreshAllClutter(state);
    recomputeStats(state);
    return state;
  } catch {
    return null;
  }
}

export function resetState(seed = 7) {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SAVE_KEY);
    }
  } catch {
    // ignore storage errors in headless / private contexts
  }
  return createInitialState(seed);
}
