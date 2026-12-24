// @ts-check
// Starship Cat City v4 — Complete Core-Loop Simulation Engine
// Implements all 4 locked pieces from TASTE.md on top of the Solution A central-spine chassis:
//   1. Active Overload (Rush) with live risk, wrench/synergy mitigation, rare parts burst & 10s smoke -> Ad Trigger B
//   2. Pinch-assign combinatorial cats + Isolated Wrench-mode room swapping + 9 Adjacency Synergies + Cat Eggs
//   3. 60s Airlock EVA Scavenging (first-time drag ritual -> permanent stationing -> 1-tap 再出发)
//   4. Single Physical Ad Slot (站顶超载电磁截留钩): 80% Blind Box / 20% Exotic Wonder Pod / Rush Reversal 2x Crit
// Also fixes all 3 v3_proto P2s:
//   - Sphere cat feet anchor cleanly restored after any event / drop / swap
//   - totalLitRooms always recomputed from live decks (zero drift)
//   - camVy always reset to 0 whenever camera auto-focuses

import {
  SYNERGIES,
  SYNERGY_BY_ID,
  findSynergyDef,
  detectActiveSynergies,
  previewSwapSynergies,
  getRoomSynergyBonuses,
  getStationSynergyBonuses,
  recomputeSynergies,
} from './synergies.js';
import { saveState, loadState, clearSave } from './storage.js';

export {
  SYNERGIES,
  SYNERGY_BY_ID,
  findSynergyDef,
  detectActiveSynergies,
  previewSwapSynergies,
  getRoomSynergyBonuses,
  getStationSynergyBonuses,
  recomputeSynergies,
  saveState,
  loadState,
  clearSave,
};

export const W = 360;
export const H = 640;

export const SPINE_X = 154;
export const SPINE_W = 52;
export const SPINE_CX = SPINE_X + SPINE_W / 2; // 180
export const SPINE_RIGHT = SPINE_X + SPINE_W; // 206

export const TOP_CROWN_Y = 186;
export const DECK_H = 74;

// Airlock drop & hover zone on upper crown (generous single-thumb target)
export const AIRLOCK_ZONE = {
  x: 78,
  y: 112,
  w: 142,
  h: 72,
  cx: 132,
  cy: 150,
};

export function deckTopY(d) { return TOP_CROWN_Y + d * DECK_H; }
export function deckFloorY(d) { return TOP_CROWN_Y + (d + 1) * DECK_H - 9; }
export function sphereCenterFeetY(d) { return deckTopY(d) + DECK_H / 2 + 12; }

// Deterministic PRNG (Mulberry32)
export function makeRng(seed = 2026) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Tiered sizing: Standard Base Rooms share uniform internal docking span (108) for flush swapping;
// Exotic Wonder Pods are permanently welded exterior spine mounts (isExotic: true).
export const FACILITIES = {
  greenhouse: {
    id: 'greenhouse',
    name: '猫薄荷温室',
    isExotic: false,
    costEnergy: 2,
    defaultShell: 'greenhouse',
    defaultSpan: 108,
    passiveSec: 12,
    passiveYield: { energy: 1 },
  },
  ramen: {
    id: 'ramen',
    name: '鱼拉面吧',
    isExotic: false,
    costEnergy: 2,
    defaultShell: 'standard',
    defaultSpan: 108,
    passiveSec: 12,
    passiveYield: { energy: 1 },
  },
  reactor: {
    id: 'reactor',
    name: '核心反应炉',
    isExotic: false,
    costEnergy: 2,
    defaultShell: 'standard',
    defaultSpan: 108,
    passiveSec: 11,
    passiveYield: { energy: 1 },
  },
  bunk: {
    id: 'bunk',
    name: '纸箱宿舍',
    isExotic: false,
    costEnergy: 2,
    defaultShell: 'standard',
    defaultSpan: 108,
    passiveSec: 14,
    passiveYield: { energy: 1 },
  },
  workshop: {
    id: 'workshop',
    name: '维修工坊',
    isExotic: false,
    costEnergy: 2,
    defaultShell: 'standard',
    defaultSpan: 108,
    passiveSec: 14,
    passiveYield: { steel: 1 },
  },
  // Exotic Wonder Pods (permanently welded to exterior spine mounts, NEVER swappable)
  washer: {
    id: 'washer',
    name: '失重水球舱',
    isExotic: true,
    costEnergy: 2,
    defaultShell: 'sphere',
    defaultSpan: 102,
    passiveSec: 13,
    passiveYield: { energy: 1 },
  },
  radar: {
    id: 'radar',
    name: '观星穹顶',
    isExotic: true,
    costEnergy: 3,
    defaultShell: 'dome',
    defaultSpan: 106,
    passiveSec: 13,
    passiveYield: { energy: 1 },
  },
  tube_lab: {
    id: 'tube_lab',
    name: '气动管舱',
    isExotic: true,
    costEnergy: 3,
    defaultShell: 'tube_pod',
    defaultSpan: 102,
    passiveSec: 13,
    passiveYield: { energy: 1 },
  },
};

export const TRAITS = {
  wrench: { id: 'wrench', name: '扳手', desc: '所在舱过载风险 -18%' },
  fish:   { id: 'fish',   name: '小鱼', desc: '产速 +40% · 过载能源 +1' },
  muscle: { id: 'muscle', name: '肌肉', desc: '电梯双倍搬运能源块' },
  helmet: { id: 'helmet', name: '头盔', desc: '气闸拾荒提速 25% · 归来多掉零件' },
};

const EXOTIC_POD_TEMPLATES = [
  { facility: 'radar',    shell: 'dome',     span: 106, title: '深空观星穹顶', shortTitle: '观星穹顶', catHat: 'goggles' },
  { facility: 'tube_lab', shell: 'tube_pod', span: 102, title: '超导气动管舱', shortTitle: '气动管舱', catHat: 'captain' },
  { facility: 'washer',   shell: 'sphere',   span: 102, title: '失重水球舱',   shortTitle: '失重球舱', catHat: 'beanie' },
];

const DARK_STANDARD_POOL = [
  { facility: 'bunk',       shell: 'standard',   span: 108 },
  { facility: 'workshop',   shell: 'standard',   span: 108 },
  { facility: 'ramen',      shell: 'standard',   span: 108 },
  { facility: 'reactor',    shell: 'standard',   span: 108 },
  { facility: 'greenhouse', shell: 'greenhouse', span: 108 },
];

export const FURS = ['white', 'cow', 'tabby', 'siamese'];
export const EARS = ['pointy', 'folded', 'notched'];
export const HATS = ['none', 'beanie', 'chef', 'hardhat', 'goggles', 'captain', 'helmet'];
export const LIMITED_HATS = ['goggles', 'captain', 'chef', 'hardhat', 'beanie', 'helmet'];
export const HAT_NAMES = {
  none: '无帽',
  beanie: '毛线帽',
  chef: '厨师帽',
  hardhat: '安全帽',
  goggles: '护目镜',
  captain: '船长帽',
  helmet: '宇航盔',
};
export const TRAIT_KEYS = ['wrench', 'fish', 'muscle', 'helmet'];

let nextEntityId = 1;
const uid = (prefix) => `${prefix}_${nextEntityId++}`;

function syncUidCounterFromState(state) {
  let maxNum = nextEntityId;
  const scan = (id) => {
    if (typeof id !== 'string') return;
    const m = /_(\d+)$/.exec(id);
    if (m) maxNum = Math.max(maxNum, parseInt(m[1], 10) + 1);
  };
  for (const d of state.decks) {
    if (d.left) scan(d.left.id);
    if (d.right) scan(d.right.id);
  }
  for (const c of state.cats) scan(c.id);
  nextEntityId = maxNum;
}

export function getRoomRect(deckIndex, side, room) {
  const y = deckTopY(deckIndex);
  const h = DECK_H;
  const w = room.span;
  const x = side === 'left' ? SPINE_X - w : SPINE_RIGHT;
  return { x, y, w, h, cx: x + w / 2, floorY: deckFloorY(deckIndex) };
}

export function getSafeRoomXRange(deckIndex, side, room) {
  const rect = getRoomRect(deckIndex, side, room);
  if (room.shell === 'sphere') {
    return { minX: rect.cx - 10, maxX: rect.cx + 10 };
  }
  return { minX: rect.x + 18, maxX: rect.x + rect.w - 18 };
}

export function countLitRooms(state) {
  let count = 0;
  for (const d of state.decks) {
    if (d.left && d.left.lit) count++;
    if (d.right && d.right.lit) count++;
  }
  return count;
}

export function recomputeLitRooms(state) {
  state.totalLitRooms = countLitRooms(state);
  return state.totalLitRooms;
}

export function getRoomById(state, roomId) {
  if (!roomId) return null;
  for (const d of state.decks) {
    if (d.left && d.left.id === roomId) return { deck: d.index, side: /** @type {'left'} */ ('left'), room: d.left };
    if (d.right && d.right.id === roomId) return { deck: d.index, side: /** @type {'right'} */ ('right'), room: d.right };
  }
  return null;
}

export function getAllLitRooms(state) {
  const out = [];
  for (const d of state.decks) {
    if (d.left && d.left.lit) out.push({ deck: d.index, side: /** @type {'left'} */ ('left'), room: d.left });
    if (d.right && d.right.lit) out.push({ deck: d.index, side: /** @type {'right'} */ ('right'), room: d.right });
  }
  return out;
}

export function getRoomAssignedCats(state, roomId) {
  if (!roomId) return [];
  return state.cats.filter(
    (c) => c.assignedRoomId === roomId && !c.isEva && state.draggedCatId !== c.id
  );
}

function makeRoom(spec, lit = false) {
  const facDef = FACILITIES[spec.facility] || FACILITIES.bunk;
  const isExotic = typeof spec.isExotic === 'boolean' ? spec.isExotic : !!facDef.isExotic;
  return {
    id: spec.id || uid('rm'),
    facility: spec.facility,
    shell: spec.shell || facDef.defaultShell,
    span: Math.min(114, spec.span || facDef.defaultSpan),
    isExotic,
    exotic: isExotic, // alias for convenience
    lit: !!lit,
    lightAnim: lit ? 1 : 0, // 0..1 three-stage step-by-step light-up sweep
    powerPulse: 0,
    costEnergy: spec.costEnergy ?? facDef.costEnergy ?? 2,
    // Piece 1 — Active Overload (Rush)
    rushRisk: typeof spec.rushRisk === 'number' ? spec.rushRisk : 0.18,
    smokeTimer: typeof spec.smokeTimer === 'number' ? spec.smokeTimer : 0,
    rushSuccessFlash: 0,
    // Passive energy/steel cycle
    passiveProgress: typeof spec.passiveProgress === 'number' ? spec.passiveProgress : 0,
  };
}

function defaultHatForTrait(trait, rng) {
  if (trait === 'wrench') return 'hardhat';
  if (trait === 'fish') return 'chef';
  if (trait === 'helmet') return 'helmet';
  if (trait === 'muscle') return 'beanie';
  return HATS[Math.floor(rng() * HATS.length)];
}

export function createCat(rng, opts = {}) {
  const trait = opts.trait || TRAIT_KEYS[Math.floor(rng() * TRAIT_KEYS.length)];
  const hat = opts.hat !== undefined ? opts.hat : (opts.isEva ? 'helmet' : defaultHatForTrait(trait, rng));
  const deck = opts.deck ?? 0;
  return {
    id: opts.id || uid('cat'),
    isEva: !!opts.isEva,
    fur: opts.fur || FURS[Math.floor(rng() * FURS.length)],
    ear: opts.ear || EARS[Math.floor(rng() * EARS.length)],
    hat,
    trait,
    assignedRoomId: opts.assignedRoomId ?? null,
    deck,
    side: opts.side || 'left',
    x: opts.x ?? SPINE_CX,
    y: opts.y ?? deckFloorY(deck),
    dir: opts.dir ?? 1,
    targetX: opts.targetX ?? opts.x ?? SPINE_CX,
    targetDeck: opts.targetDeck ?? deck,
    targetSide: opts.targetSide || opts.side || 'left',
    mode: opts.mode || 'idle', // idle | walk | to_elev | wait_elev | ride_elev | fetch_top | work | nap | float_sphere | dragged | eva_patrol | eva_fetch | eva_return | eva_ready
    carry: opts.carry ?? null, // null | 'energy' | 'steel'
    carryAmount: opts.carryAmount ?? (opts.carry ? 1 : 0),
    timer: 0.7 + rng() * 1.8,
    anim: rng() * 10,
    expr: 'dot', // dot | happy | focus | shock | sleep
    cheerTimer: 0,
    dragSway: 0,
    tetherAnchorX: 118,
    tetherAnchorY: 164,
    fetchTargetId: null,
  };
}

function spawnSpaceItem(rng, x, y) {
  const kind = rng() < 0.62 ? 'energy' : 'steel';
  const dir = (x ?? 0) > W * 0.5 ? -1 : 1;
  return {
    id: uid('sp'),
    kind,
    x: x ?? (dir > 0 ? -14 : W + 14),
    y: y ?? (58 + rng() * 68),
    vx: dir * (7 + rng() * 9),
    vy: (rng() - 0.5) * 3,
    rot: rng() * Math.PI * 2,
    vrot: (rng() - 0.5) * 0.8,
    pulled: false,
    claimedBy: null,
  };
}

export function getMaxCamY(state) {
  const bottom = deckTopY(state.decks.length) + 92;
  return Math.max(0, bottom - H);
}

/**
 * Focus camera cleanly toward a world Y (or exact camY), ALWAYS resetting camVy = 0 (P2 fix).
 */
export function focusCameraTo(state, targetCamY) {
  state.camVy = 0;
  state.camY = Math.max(0, Math.min(getMaxCamY(state), targetCamY));
}

export function showNotice(state, text, duration = 2.8) {
  state.notice = { text, timer: duration };
}

function playSfx(state, name) {
  if (state.sfx && typeof state.sfx[name] === 'function') {
    state.sfx[name]();
  }
}

function emitParticle(state, p) {
  if (state.particles.length > 260) state.particles.shift();
  state.particles.push(p);
}

function emitFloatingText(state, x, y, text, color = '#111') {
  if (state.floatingTexts.length > 24) state.floatingTexts.shift();
  // P1-1 fix: stagger Y when another live floating text is nearby so rapid texts never stack/overlap!
  let adjustedY = y;
  for (let pass = 0; pass < 4; pass++) {
    const collides = state.floatingTexts.some(
      (ft) => Math.abs(ft.x - x) < 58 && Math.abs(ft.y - adjustedY) < 18
    );
    if (!collides) break;
    adjustedY = adjustedY > 96 ? adjustedY - 18 : adjustedY + 18;
  }
  state.floatingTexts.push({
    id: uid('ft'),
    x,
    y: adjustedY,
    text,
    color,
    life: 1.5,
    maxLife: 1.5,
  });
}

function unlockHat(state, hat) {
  if (!hat || hat === 'none') return false;
  if (!state.unlockedHats.includes(hat)) {
    state.unlockedHats.push(hat);
    return true;
  }
  return false;
}

function findNextOpenMount(state) {
  for (let i = 1; i < state.decks.length; i++) {
    const d = state.decks[i];
    if (!d.right) return { deck: i, side: /** @type {'right'} */ ('right') };
    if (!d.left) return { deck: i, side: /** @type {'left'} */ ('left') };
  }
  const idx = state.decks.length;
  state.decks.push({ index: idx, left: null, right: null });
  return { deck: idx, side: /** @type {'left'|'right'} */ (idx % 2 === 0 ? 'right' : 'left') };
}

function ensureDeepDarkDecks(state) {
  let deepestLit = 0;
  for (const d of state.decks) {
    if ((d.left && d.left.lit) || (d.right && d.right.lit)) deepestLit = d.index;
  }
  while (state.decks.length <= deepestLit + 3) {
    const idx = state.decks.length;
    const rng = state.rng;
    const pick = () => DARK_STANDARD_POOL[Math.floor(rng() * DARK_STANDARD_POOL.length)];
    // Leave alternating open exterior spine mounts so welded exotic pods always have natural asymmetric slots
    const leaveLeft = idx % 3 === 0;
    const leaveRight = idx % 3 === 2;
    const cost = idx >= 4 ? 3 : 2;
    state.decks.push({
      index: idx,
      left: leaveLeft ? null : makeRoom({ ...pick(), costEnergy: cost }, false),
      right: leaveRight ? null : makeRoom({ ...pick(), costEnergy: cost }, false),
    });
  }
}

/**
 * Anchor a cat cleanly inside a room (fixes v3_proto P2 sphere feet anchor!).
 */
function anchorCatInRoom(cat, deckIndex, side, room, preferredX = null) {
  const rect = getRoomRect(deckIndex, side, room);
  const range = getSafeRoomXRange(deckIndex, side, room);
  const clampedX = preferredX === null
    ? rect.cx
    : Math.max(range.minX, Math.min(range.maxX, preferredX));

  cat.deck = deckIndex;
  cat.side = side;
  cat.targetDeck = deckIndex;
  cat.targetSide = side;
  cat.x = clampedX;
  cat.targetX = clampedX;
  cat.isEva = false;

  if (room.shell === 'sphere') {
    cat.y = sphereCenterFeetY(deckIndex);
    cat.mode = 'float_sphere';
  } else {
    cat.y = deckFloorY(deckIndex);
    cat.mode = 'work';
  }
}

function makeFreshState(seed = 2026) {
  const rng = makeRng(seed);

  // Opening layout from TASTE.md / spec:
  // Deck 0: left=greenhouse (lit), right=ramen (lit)
  // Deck 1: left=reactor (lit), right=washer (sphere exotic pod, lit)
  // Deck 2: left=bunk (dark, cost 2), right=null (open exotic mount)
  // Deck 3: left=null (open exotic mount), right=workshop (dark, cost 2)
  // Deck 4+: deep dark rooms auto-expanding as player lights deeper decks
  const decks = [
    {
      index: 0,
      left:  makeRoom({ facility: 'greenhouse', shell: 'greenhouse', span: 108, isExotic: false, costEnergy: 2 }, true),
      right: makeRoom({ facility: 'ramen',      shell: 'standard',   span: 108, isExotic: false, costEnergy: 2 }, true),
    },
    {
      index: 1,
      left:  makeRoom({ facility: 'reactor',    shell: 'standard',   span: 108, isExotic: false, costEnergy: 2 }, true),
      right: makeRoom({ facility: 'washer',     shell: 'sphere',     span: 102, isExotic: true,  costEnergy: 2 }, true),
    },
    {
      index: 2,
      left:  makeRoom({ facility: 'bunk',       shell: 'standard',   span: 108, isExotic: false, costEnergy: 2 }, false),
      right: null, // open exterior mount for exotic wonder pod
    },
    {
      index: 3,
      left:  null, // open exterior mount for exotic wonder pod
      right: makeRoom({ facility: 'workshop',   shell: 'standard',   span: 108, isExotic: false, costEnergy: 2 }, false),
    },
    {
      index: 4,
      left:  makeRoom({ facility: 'ramen',      shell: 'standard',   span: 108, isExotic: false, costEnergy: 3 }, false),
      right: makeRoom({ facility: 'bunk',       shell: 'standard',   span: 108, isExotic: false, costEnergy: 3 }, false),
    },
    {
      index: 5,
      left:  makeRoom({ facility: 'workshop',   shell: 'standard',   span: 108, isExotic: false, costEnergy: 3 }, false),
      right: makeRoom({ facility: 'reactor',    shell: 'standard',   span: 108, isExotic: false, costEnergy: 3 }, false),
    },
  ];

  const ghRoom = decks[0].left;
  const ramenRoom = decks[0].right;
  const reactorRoom = decks[1].left;
  const washerRoom = decks[1].right;

  // Initial cast: all 4 traits represented; eager helmet cat on Deck 0 ready to drag into top airlock!
  const cats = [
    createCat(rng, {
      deck: 0, side: 'left', x: 112, y: deckFloorY(0),
      fur: 'white', ear: 'pointy', hat: 'helmet', trait: 'helmet',
      assignedRoomId: ghRoom.id, mode: 'work',
    }),
    createCat(rng, {
      deck: 0, side: 'right', x: 260, y: deckFloorY(0),
      fur: 'cow', ear: 'folded', hat: 'chef', trait: 'fish',
      assignedRoomId: ramenRoom.id, mode: 'work',
    }),
    createCat(rng, {
      deck: 1, side: 'left', x: 106, y: deckFloorY(1),
      fur: 'siamese', ear: 'pointy', hat: 'hardhat', trait: 'wrench',
      assignedRoomId: reactorRoom.id, mode: 'work',
    }),
    createCat(rng, {
      deck: 1, side: 'left', x: SPINE_CX, y: deckFloorY(1),
      fur: 'tabby', ear: 'notched', hat: 'beanie', trait: 'muscle',
      assignedRoomId: reactorRoom.id, mode: 'ride_elev',
      targetDeck: 1, targetSide: 'left', targetX: 90,
      carry: 'energy', carryAmount: 2,
    }),
    createCat(rng, {
      deck: 1, side: 'right', x: getRoomRect(1, 'right', washerRoom).cx, y: sphereCenterFeetY(1),
      fur: 'white', ear: 'folded', hat: 'none', trait: 'fish',
      assignedRoomId: washerRoom.id, mode: 'float_sphere',
    }),
  ];

  const spaceItems = [];
  for (let i = 0; i < 5; i++) {
    spaceItems.push(spawnSpaceItem(rng, 36 + i * 64, 88 + (i % 3) * 18));
  }

  const stars = [];
  for (let i = 0; i < 110; i++) {
    stars.push({
      x: Math.floor(rng() * W),
      y: Math.floor(rng() * 1500),
      size: rng() < 0.8 ? 1 : 2,
      phase: rng() * Math.PI * 2,
    });
  }

  const state = {
    rng,
    time: 0,
    camY: 0,
    camVy: 0,
    decks,
    cats,
    stars,
    // Stockpiles
    energy: 3,
    parts: 0,
    steel: 2,
    unlockedHats: ['helmet', 'chef', 'hardhat', 'beanie'],
    discoveredSynergies: [],
    activeSynergies: [],
    // Elevator & Airlock conveyor
    elevator: {
      y: deckFloorY(1),
      targetDeck: 1,
      turboTimer: 0,
      doorOpen: 0,
      queueTop: 1,
    },
    airlock: {
      ventTimer: 0,
      conveyorItems: [
        { id: uid('cv'), kind: 'energy', x: 292, grabbed: false },
      ],
      armPhase: 0,
      armGrabX: 274,
      armGrabY: 152,
    },
    // Piece 3 — 60s Airlock EVA Scavenging
    eva: {
      stationedCatId: null,
      phase: /** @type {'need_assign' | 'scavenging' | 'ready_relaunch'} */ ('need_assign'),
      elapsed: 0,
      duration: 60,
      beatsDone: 0,
      tripsCompleted: 0,
      lastLootSummary: '',
      pendingHeavy: null,
      tripsSinceExoticPod: 0,
    },
    // Piece 2 — Pinch-drag & Isolated Wrench/Renovation Mode
    draggedCatId: null,
    dragX: 0,
    dragY: 0,
    dragPrevX: 0,
    dragOrigin: null,
    dragHoverTarget: null,
    buildMode: false,
    selectedSwapSlot: null,
    // Piece 4 — Single Physical Ad Slot (站顶超载电磁截留钩)
    adOffer: null,
    adWatching: null,
    // Visual & Ambient FX
    spaceItems,
    spaceSpawnTimer: 2.0,
    pullLines: [],
    particles: [],
    cableSurges: [],
    floatingTexts: [],
    eggCelebrations: [],
    notice: { text: '把顶层头盔猫拖进顶部气闸出舱拾荒 · 点亮舱可⚡过载', timer: 5.2 },
    shake: 0,
    // Accurate telemetry
    totalLitRooms: 4,
    totalDockedPods: 0,
    podCounter: 0,
    adTriggers: 0,
    rushSuccessCount: 0,
    rushFailCount: 0,
    totalSwaps: 0,
    // Internal auto-save throttle
    _saveTimer: 3.0,
    _dirtySave: false,
    sfx: null,
  };

  recomputeLitRooms(state);
  // Register initial layout's starting synergy silently so player immediately sees live synergy FX
  // without a popup on frame 0, while any first swap unlocks a brand-new synergy + Cat Egg!
  recomputeSynergies(state, null, true);

  return state;
}

function hydrateStateFromSnapshot(baseState, snap) {
  const state = baseState;
  state.camY = typeof snap.camY === 'number' ? snap.camY : 0;
  state.camVy = 0;
  state.energy = typeof snap.energy === 'number' ? snap.energy : 3;
  state.parts = typeof snap.parts === 'number' ? snap.parts : 0;
  state.steel = typeof snap.steel === 'number' ? snap.steel : 2;
  state.unlockedHats = Array.isArray(snap.unlockedHats) ? [...snap.unlockedHats] : ['helmet', 'chef', 'hardhat', 'beanie'];
  state.discoveredSynergies = Array.isArray(snap.discoveredSynergies) ? [...snap.discoveredSynergies] : [];
  state.totalDockedPods = snap.totalDockedPods ?? 0;
  state.podCounter = snap.podCounter ?? 0;
  state.adTriggers = snap.adTriggers ?? 0;
  state.rushSuccessCount = snap.rushSuccessCount ?? 0;
  state.rushFailCount = snap.rushFailCount ?? 0;
  state.totalSwaps = snap.totalSwaps ?? 0;

  state.decks = snap.decks.map((d, idx) => ({
    index: typeof d.index === 'number' ? d.index : idx,
    left: d.left ? makeRoom(d.left, !!d.left.lit) : null,
    right: d.right ? makeRoom(d.right, !!d.right.lit) : null,
  }));

  state.cats = snap.cats.map((c) => {
    const cat = createCat(state.rng, {
      id: c.id,
      fur: c.fur,
      ear: c.ear,
      hat: c.hat,
      trait: c.trait,
      assignedRoomId: c.assignedRoomId,
      isEva: !!c.isEva,
      deck: c.deck ?? 0,
      side: c.side || 'left',
      x: c.x,
      y: c.y,
      dir: c.dir || 1,
      mode: c.mode || 'idle',
      carry: c.carry || null,
      carryAmount: c.carryAmount || 0,
    });
    // Ensure valid anchor on load (P2 sphere feet fix + safe bounds)
    if (!cat.isEva) {
      const loc = getRoomById(state, cat.assignedRoomId);
      if (loc && loc.room.lit) {
        anchorCatInRoom(cat, loc.deck, loc.side, loc.room, cat.x);
      } else {
        const lit = getAllLitRooms(state);
        if (lit.length > 0) {
          anchorCatInRoom(cat, lit[0].deck, lit[0].side, lit[0].room);
          cat.assignedRoomId = lit[0].room.id;
        }
      }
    } else {
      cat.mode = 'eva_patrol';
      cat.x = Math.max(44, Math.min(118, cat.x || 84));
      cat.y = Math.max(116, Math.min(152, cat.y || 134));
    }
    return cat;
  });

  if (snap.eva) {
    state.eva = {
      stationedCatId: snap.eva.stationedCatId ?? null,
      phase: snap.eva.phase || 'need_assign',
      elapsed: snap.eva.elapsed ?? 0,
      duration: snap.eva.duration ?? 60,
      beatsDone: snap.eva.beatsDone ?? 0,
      tripsCompleted: snap.eva.tripsCompleted ?? 0,
      lastLootSummary: snap.eva.lastLootSummary || '',
      pendingHeavy: snap.eva.pendingHeavy || null,
      tripsSinceExoticPod: snap.eva.tripsSinceExoticPod ?? 0,
    };
    if (state.eva.pendingHeavy && (state.eva.pendingHeavy.kind === 'blindbox' || state.eva.pendingHeavy.kind === 'exotic_pod')) {
      state.eva.pendingHeavy.x = Math.max(266, Math.min(308, state.eva.pendingHeavy.x ?? 288));
      state.eva.pendingHeavy.y = Math.max(108, Math.min(122, state.eva.pendingHeavy.y ?? 114));
    }
    // Verify stationed cat still exists
    if (state.eva.stationedCatId && !state.cats.some((c) => c.id === state.eva.stationedCatId)) {
      state.eva.stationedCatId = null;
      state.eva.phase = 'need_assign';
      state.eva.elapsed = 0;
      state.eva.beatsDone = 0;
    }
  }

  state.adOffer = snap.adOffer || null;
  if (state.adOffer && (state.adOffer.kind === 'blindbox' || state.adOffer.kind === 'exotic_pod')) {
    state.adOffer.x = Math.max(266, Math.min(308, state.adOffer.x ?? 288));
    state.adOffer.y = Math.max(108, Math.min(122, state.adOffer.y ?? 114));
  }
  state.adWatching = null;

  // P2 fix: show welcome-back notice instead of first-time onboarding hint when restoring a save
  if (state.eva.stationedCatId) {
    state.notice = { text: '欢迎回到深空猫站！存档已恢复', timer: 3.2 };
  } else {
    state.notice = { text: '欢迎回到深空猫站！拖一只小猫进顶部气闸开始拾荒', timer: 3.8 };
  }

  syncUidCounterFromState(state);
  ensureDeepDarkDecks(state);
  recomputeLitRooms(state);
  recomputeSynergies(state, null, true);
  state.camY = Math.max(0, Math.min(getMaxCamY(state), state.camY));
  return state;
}

/**
 * Create initial simulation state.
 * Pass `{ loadSaved: true }` to automatically resume from localStorage if a valid save exists.
 */
export function createInitialState(seed = 2026, opts = {}) {
  const fresh = makeFreshState(seed);
  if (opts && opts.loadSaved) {
    const snap = loadState();
    if (snap) {
      return hydrateStateFromSnapshot(fresh, snap);
    }
  }
  return fresh;
}

export function resetState(seed = 2026) {
  clearSave();
  return makeFreshState(seed);
}

function markSaveDirty(state, immediate = false) {
  state._dirtySave = true;
  if (immediate) {
    saveState(state);
    state._dirtySave = false;
    state._saveTimer = 3.0;
  }
}

// ============================================================================
// PIECE 1 — ACTIVE OVERLOAD (RUSH)
// ============================================================================

/**
 * Compute live Rush fail risk for a lit room (clamped [0.05, 0.85]).
 */
export function getRoomRushRisk(state, deckIndex, side) {
  const d = state.decks[deckIndex];
  const room = d && d[side];
  if (!room || !room.lit) return 0;

  let risk = room.rushRisk;
  const assigned = getRoomAssignedCats(state, room.id);
  const hasWrench = assigned.some((c) => c.trait === 'wrench');
  if (hasWrench) risk -= 0.18;

  const syn = getRoomSynergyBonuses(state.activeSynergies, room.id);
  risk += syn.rushRiskDelta;

  return Math.max(0.05, Math.min(0.85, Math.round(risk * 1000) / 1000));
}

export function getRoomRushPreview(state, deckIndex, side) {
  const d = state.decks[deckIndex];
  const room = d && d[side];
  if (!room || !room.lit) {
    return { canRush: false, risk: 0, smokeTimer: 0, hasWrench: false, hasFish: false, expectedEnergy: 0, expectedParts: 0 };
  }
  const assigned = getRoomAssignedCats(state, room.id);
  const hasWrench = assigned.some((c) => c.trait === 'wrench');
  const hasFish = assigned.some((c) => c.trait === 'fish');
  const syn = getRoomSynergyBonuses(state.activeSynergies, room.id);
  const risk = getRoomRushRisk(state, deckIndex, side);
  const expectedEnergy = 2 + (hasFish ? 1 : 0) + syn.rushEnergyBonus;
  const baseParts = risk >= 0.50 ? 3 : risk >= 0.30 ? 2 : 1;
  const expectedParts = baseParts + syn.rushPartsBonus;
  return {
    canRush: room.smokeTimer <= 0,
    risk,
    smokeTimer: room.smokeTimer,
    hasWrench,
    hasFish,
    expectedEnergy,
    expectedParts,
  };
}

/**
 * Trigger Active Overload (Rush) on any lit, non-smoking room.
 * @param {any} state
 * @param {number} deckIndex
 * @param {'left'|'right'} side
 * @param {'success'|'fail'|null} [forcedOutcome] - optional deterministic hook for unit tests only
 */
export function triggerRoomRush(state, deckIndex, side, forcedOutcome = null) {
  const d = state.decks[deckIndex];
  const room = d && d[side];
  if (!room || !room.lit) return { ok: false, reason: 'not_lit' };
  if (room.smokeTimer > 0) {
    showNotice(state, `正在紧急抢修中（剩余 ${Math.ceil(room.smokeTimer)} 秒）`, 1.8);
    playSfx(state, 'bump');
    return { ok: false, reason: 'smoking', smokeTimer: room.smokeTimer };
  }

  const preview = getRoomRushPreview(state, deckIndex, side);
  const risk = preview.risk;
  const roll = state.rng();
  const success = forcedOutcome === 'success'
    ? true
    : forcedOutcome === 'fail'
      ? false
      : roll >= risk;

  const rect = getRoomRect(deckIndex, side, room);
  const roomCats = getRoomAssignedCats(state, room.id);

  if (success) {
    const energyGain = preview.expectedEnergy;
    const partsGain = preview.expectedParts;
    state.energy = Math.min(99, state.energy + energyGain);
    state.parts = Math.min(999, state.parts + partsGain);
    room.rushSuccessFlash = 1.0;
    room.powerPulse = 1.0;
    room.rushRisk = Math.min(0.85, Math.round((room.rushRisk + 0.13) * 1000) / 1000);
    state.rushSuccessCount += 1;

    for (const c of roomCats) {
      c.expr = 'happy';
      c.cheerTimer = 2.2;
      emitParticle(state, {
        kind: 'heart',
        x: c.x,
        y: c.y - 26,
        vx: (state.rng() - 0.5) * 10,
        vy: -22 - state.rng() * 10,
        life: 1.1,
        maxLife: 1.1,
      });
    }
    for (let i = 0; i < 14; i++) {
      const a = state.rng() * Math.PI * 2;
      const spd = 24 + state.rng() * 68;
      emitParticle(state, {
        kind: 'spark',
        x: rect.cx + (state.rng() - 0.5) * 32,
        y: rect.y + 34,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 14,
        life: 0.45 + state.rng() * 0.25,
        maxLife: 0.7,
      });
    }

    emitFloatingText(state, rect.cx, rect.y + 24, `+${energyGain}⚡ +${partsGain}⚙`, '#111');
    showNotice(state, `过载大成功！爆出 +${energyGain}能源 +${partsGain}稀有零件`, 2.4);
    playSfx(state, 'lightup');
    markSaveDirty(state, true);

    return {
      ok: true,
      success: true,
      energyGain,
      partsGain,
      risk,
      nextRisk: getRoomRushRisk(state, deckIndex, side),
    };
  }

  // FAILURE: ZERO deduction of existing resources! 10s black smoke + immediate Ad Trigger B!
  room.smokeTimer = 10.0;
  room.rushRisk = Math.max(0.15, Math.round((room.rushRisk - 0.08) * 1000) / 1000);
  state.rushFailCount += 1;
  state.shake = 6;

  for (const c of roomCats) {
    c.expr = 'shock';
    c.cheerTimer = 0;
  }
  for (let i = 0; i < 16; i++) {
    emitParticle(state, {
      kind: i % 2 === 0 ? 'smoke' : 'spark',
      x: rect.cx + (state.rng() - 0.5) * 44,
      y: rect.y + 36 + (state.rng() - 0.5) * 14,
      vx: (state.rng() - 0.5) * 36,
      vy: -18 - state.rng() * 32,
      r: 4 + state.rng() * 5,
      life: 0.6 + state.rng() * 0.4,
      maxLife: 1.0,
    });
  }

  // P1-3b fix: if a heavy haul (blindbox/exotic_pod) is currently waiting in state.adOffer,
  // park it safely in state.eva.pendingHeavy so it is NEVER dropped or overwritten!
  if (state.adOffer && (state.adOffer.kind === 'blindbox' || state.adOffer.kind === 'exotic_pod')) {
    state.eva.pendingHeavy = state.adOffer;
  }

  // P1-3a fix: True 2x Rush Reversal math strictly >= 2x expected yield (min 4 each)!
  const bonusEnergy = Math.max(4, preview.expectedEnergy * 2);
  const bonusParts = Math.max(4, preview.expectedParts * 2);

  state.adOffer = {
    id: uid('ad'),
    kind: 'rush_reversal',
    deck: deckIndex,
    side,
    roomId: room.id,
    roomName: FACILITIES[room.facility]?.name || '舱室',
    timer: 10.0,
    maxTimer: 10.0,
    bonusEnergy,
    bonusParts,
    title: '逆天改命 · 2× 暴击必掉稀有零件！',
  };

  // Note: render.js offsets '冒烟' floating text +20px downward to room mid-height (rect.y + 44)
  emitFloatingText(state, rect.cx, rect.y + 24, '过载冒烟！', '#111');
  showNotice(state, `过载冒烟10秒（零扣损）！点顶钩「逆天改命」2×暴击（+${bonusEnergy}核 +${bonusParts}零件）`, 3.6);
  playSfx(state, 'impact');
  markSaveDirty(state, true);

  return {
    ok: true,
    success: false,
    smokeTimer: 10.0,
    risk,
    adOffer: state.adOffer,
  };
}

// ============================================================================
// PIECE 2 — PINCH-ASSIGN CATS, WRENCH-MODE SWAPPING & CAT EGGS
// ============================================================================

export function isPointInAirlockZone(wx, wy) {
  return (
    wx >= AIRLOCK_ZONE.x &&
    wx <= AIRLOCK_ZONE.x + AIRLOCK_ZONE.w &&
    wy >= AIRLOCK_ZONE.y &&
    wy <= AIRLOCK_ZONE.y + AIRLOCK_ZONE.h
  );
}

export function findRoomAtPoint(state, wx, wy, litOnly = false) {
  for (const d of state.decks) {
    for (const side of /** @type {const} */ (['left', 'right'])) {
      const rm = d[side];
      if (!rm) continue;
      if (litOnly && !rm.lit) continue;
      const r = getRoomRect(d.index, side, rm);
      if (wx >= r.x && wx <= r.x + r.w && wy >= r.y && wy <= r.y + r.h) {
        return { deck: d.index, side, room: rm, rect: r };
      }
    }
  }
  return null;
}

/**
 * Hatch a celebratory Cat Egg inside a room (first-time synergy discovery or Blind Box reward).
 */
export function hatchCatEgg(state, deckIndex, side, reason = '新相性', opts = {}) {
  let targetDeck = deckIndex;
  let targetSide = side;
  let room = state.decks[targetDeck]?.[targetSide];

  if (!room || !room.lit) {
    const lit = getAllLitRooms(state);
    if (lit.length === 0) return null;
    targetDeck = lit[0].deck;
    targetSide = lit[0].side;
    room = lit[0].room;
  }

  const rng = state.rng;
  let chosenHat = opts.hat;
  if (!chosenHat) {
    const locked = LIMITED_HATS.filter((h) => !state.unlockedHats.includes(h));
    if (opts.preferLimitedHat && locked.length > 0) {
      chosenHat = locked[Math.floor(rng() * locked.length)];
    } else {
      chosenHat = LIMITED_HATS[Math.floor(rng() * LIMITED_HATS.length)];
    }
  }
  unlockHat(state, chosenHat);

  const newCat = createCat(rng, {
    hat: chosenHat,
    trait: opts.trait || TRAIT_KEYS[Math.floor(rng() * TRAIT_KEYS.length)],
    assignedRoomId: room.id,
    deck: targetDeck,
    side: targetSide,
  });
  anchorCatInRoom(newCat, targetDeck, targetSide, room);
  newCat.expr = 'happy';
  newCat.cheerTimer = 2.6;
  state.cats.push(newCat);

  const rect = getRoomRect(targetDeck, targetSide, room);
  state.eggCelebrations.push({
    id: uid('egg'),
    x: rect.cx,
    y: rect.y + 34,
    timer: 2.6,
    maxTimer: 2.6,
    title: reason,
    catId: newCat.id,
  });

  for (let i = 0; i < 16; i++) {
    const a = rng() * Math.PI * 2;
    const spd = 25 + rng() * 60;
    emitParticle(state, {
      kind: i % 3 === 0 ? 'heart' : 'spark',
      x: rect.cx,
      y: rect.y + 34,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 16,
      life: 0.7 + rng() * 0.4,
      maxLife: 1.1,
    });
  }

  // P1-1 fix: do NOT emit redundant floating text here — eggCelebrations already renders the celebratory badge!
  if (!opts.suppressNotice) {
    showNotice(state, `首次触发「${reason}」！孵化猫蛋 +1 新猫员`, 3.4);
  }
  playSfx(state, 'lightup');
  return newCat;
}

export function pickUpCat(state, catId) {
  if (state.buildMode || state.adWatching) return false;
  const cat = state.cats.find((c) => c.id === catId);
  if (!cat) return false;

  state.draggedCatId = cat.id;
  state.dragX = cat.x;
  state.dragY = cat.y;
  state.dragPrevX = cat.x;
  state.dragHoverTarget = null;
  state.dragOrigin = {
    deck: cat.deck,
    side: cat.side,
    x: cat.x,
    y: cat.y,
    mode: cat.mode,
    assignedRoomId: cat.assignedRoomId,
    isEva: cat.isEva,
  };

  cat.mode = 'dragged';
  cat.expr = 'shock';
  cat.dragSway = 0;
  playSfx(state, 'zip');
  return true;
}

export function moveDraggedCat(state, wx, wy) {
  if (!state.draggedCatId) return false;
  const cat = state.cats.find((c) => c.id === state.draggedCatId);
  if (!cat) return false;

  const dx = wx - state.dragPrevX;
  state.dragPrevX = wx;
  state.dragX = Math.max(18, Math.min(W - 18, wx));
  state.dragY = Math.max(54, wy);
  cat.x = state.dragX;
  cat.y = state.dragY;
  cat.dragSway = Math.max(-0.55, Math.min(0.55, cat.dragSway * 0.75 + dx * 0.045));

  if (isPointInAirlockZone(cat.x, cat.y)) {
    state.dragHoverTarget = { kind: 'airlock' };
  } else {
    const hit = findRoomAtPoint(state, cat.x, cat.y, true);
    state.dragHoverTarget = hit ? { kind: 'room', deck: hit.deck, side: hit.side, roomId: hit.room.id } : null;
  }
  return true;
}

function startEvaTrip(state, cat) {
  const duration = cat.trait === 'helmet' ? 45 : 60;
  state.eva.stationedCatId = cat.id;
  state.eva.phase = 'scavenging';
  state.eva.elapsed = 0;
  state.eva.duration = duration;
  state.eva.beatsDone = 0;
  cat.assignedRoomId = 'airlock';
  cat.isEva = true;
  cat.mode = 'eva_patrol';
  cat.x = 88;
  cat.y = 132;
  cat.expr = 'focus';
  cat.carry = null;
  cat.carryAmount = 0;
  state.airlock.ventTimer = 0.55;
  playSfx(state, 'airlock');
}

function relocateCatToFirstLitRoom(state, cat) {
  const lit = getAllLitRooms(state);
  if (lit.length === 0) return;
  const pick = lit[0];
  cat.assignedRoomId = pick.room.id;
  anchorCatInRoom(cat, pick.deck, pick.side, pick.room);
}

export function dropDraggedCat(state, wx, wy) {
  if (!state.draggedCatId) return { ok: false, reason: 'none_dragged' };
  const cat = state.cats.find((c) => c.id === state.draggedCatId);
  const origin = state.dragOrigin;
  state.draggedCatId = null;
  state.dragHoverTarget = null;
  state.dragOrigin = null;

  if (!cat) return { ok: false, reason: 'missing_cat' };
  cat.dragSway = 0;
  const dropX = typeof wx === 'number' ? wx : cat.x;
  const dropY = typeof wy === 'number' ? wy : cat.y;

  // 1) Dropped onto Top Airlock Station -> Station for 60s (or 45s with helmet) EVA Scavenging!
  if (isPointInAirlockZone(dropX, dropY)) {
    const prevStationedId = state.eva.stationedCatId;
    const wasScavenging = state.eva.phase === 'scavenging';
    const prevProgress = wasScavenging && state.eva.duration > 0
      ? Math.min(0.99, state.eva.elapsed / state.eva.duration)
      : 0;
    const prevBeatsDone = state.eva.beatsDone;

    if (prevStationedId && prevStationedId !== cat.id) {
      const oldEvaCat = state.cats.find((c) => c.id === prevStationedId);
      if (oldEvaCat) {
        relocateCatToFirstLitRoom(state, oldEvaCat);
      }
    }
    const alreadyStationedSame = prevStationedId === cat.id;
    if (alreadyStationedSame && wasScavenging) {
      cat.isEva = true;
      cat.assignedRoomId = 'airlock';
      cat.mode = 'eva_patrol';
      cat.x = 88;
      cat.y = 132;
      cat.expr = 'dot';
      return { ok: true, target: 'airlock', resumed: true };
    }

    // P2-3 fix: preserve proportional EVA progress when swapping cats mid-trip!
    if (wasScavenging && !alreadyStationedSame) {
      const newDuration = cat.trait === 'helmet' ? 45 : 60;
      state.eva.stationedCatId = cat.id;
      state.eva.phase = 'scavenging';
      state.eva.duration = newDuration;
      state.eva.elapsed = prevProgress * newDuration;
      state.eva.beatsDone = prevBeatsDone;
      cat.assignedRoomId = 'airlock';
      cat.isEva = true;
      cat.mode = 'eva_patrol';
      cat.x = 88;
      cat.y = 132;
      cat.expr = 'focus';
      cat.carry = null;
      cat.carryAmount = 0;
      state.airlock.ventTimer = 0.55;
      playSfx(state, 'airlock');
      showNotice(state, `空中换班，已继承拾荒进度（${Math.round(prevProgress * 100)}%）`, 2.8);
      markSaveDirty(state, true);
      return { ok: true, target: 'airlock', swappedMidTrip: true, progress: prevProgress, duration: newDuration };
    }

    startEvaTrip(state, cat);
    const speedTag = cat.trait === 'helmet' ? '头盔专长提速，45秒' : '60秒';
    showNotice(state, `宇航猫就位气闸！${speedTag}深空拾荒出发`, 3.0);
    markSaveDirty(state, true);
    return { ok: true, target: 'airlock', duration: state.eva.duration };
  }

  // 2) Dropped onto any lit room -> Assign cleanly!
  const hit = findRoomAtPoint(state, dropX, dropY, true);
  if (hit) {
    // If this cat was previously the airlock cat, vacate airlock cleanly
    if (state.eva.stationedCatId === cat.id) {
      state.eva.stationedCatId = null;
      state.eva.phase = 'need_assign';
      state.eva.elapsed = 0;
      state.eva.beatsDone = 0;
    }

    cat.assignedRoomId = hit.room.id;
    anchorCatInRoom(cat, hit.deck, hit.side, hit.room, dropX);
    cat.expr = 'happy';
    cat.cheerTimer = 1.4;

    const facName = FACILITIES[hit.room.facility]?.name || '舱室';
    const traitInfo = TRAITS[cat.trait];
    emitParticle(state, {
      kind: 'heart',
      x: cat.x,
      y: cat.y - 24,
      vx: 0,
      vy: -18,
      life: 0.9,
      maxLife: 0.9,
    });
    showNotice(state, `已派岗「${facName}」· ${traitInfo ? traitInfo.desc : ''}`, 2.4);
    playSfx(state, 'ding');
    markSaveDirty(state, true);
    return { ok: true, target: 'room', deck: hit.deck, side: hit.side, roomId: hit.room.id };
  }

  // 3) Invalid drop -> snap back cleanly to origin with exact anchor!
  if (origin) {
    cat.assignedRoomId = origin.assignedRoomId;
    cat.isEva = origin.isEva;
    if (origin.isEva) {
      cat.mode = state.eva.phase === 'ready_relaunch' ? 'eva_ready' : 'eva_patrol';
      cat.x = 88;
      cat.y = 132;
    } else {
      const origLoc = getRoomById(state, origin.assignedRoomId);
      if (origLoc && origLoc.room.lit) {
        anchorCatInRoom(cat, origLoc.deck, origLoc.side, origLoc.room, origin.x);
      } else {
        relocateCatToFirstLitRoom(state, cat);
      }
    }
  }
  cat.expr = 'dot';
  playSfx(state, 'bump');
  return { ok: false, target: 'snapback' };
}

/**
 * Toggle Isolated Wrench / Renovation Mode.
 */
export function toggleBuildMode(state, forced = null) {
  const next = forced === null ? !state.buildMode : !!forced;
  state.buildMode = next;
  state.selectedSwapSlot = null;
  if (next && state.draggedCatId) {
    dropDraggedCat(state, -999, -999);
  }
  showNotice(
    state,
    next ? '🔧 装修换位模式：点两间标准基础舱互换凑相性（异形奇观舱固定）' : '已退出装修模式',
    2.6
  );
  playSfx(state, next ? 'lock' : 'clack');
  return state.buildMode;
}

/**
 * Tap-to-select-then-swap helper for Wrench/Renovation Mode.
 */
export function selectSwapSlot(state, deckIndex, side) {
  if (!state.buildMode) return { ok: false, reason: 'not_in_build_mode' };
  const d = state.decks[deckIndex];
  const room = d && d[side];
  if (!room) return { ok: false, reason: 'empty' };
  if (room.isExotic) {
    showNotice(state, `「${FACILITIES[room.facility]?.name || '奇观舱'}」永久外挂在脊柱上，不可挪动！`, 2.4);
    playSfx(state, 'bump');
    return { ok: false, reason: 'exotic_locked' };
  }
  if (!room.lit) {
    showNotice(state, '需先通电点亮该标准舱再参与装修换位', 2.2);
    playSfx(state, 'bump');
    return { ok: false, reason: 'dark_room' };
  }

  if (!state.selectedSwapSlot) {
    state.selectedSwapSlot = { deck: deckIndex, side };
    playSfx(state, 'ding');
    return { ok: true, action: 'selected', slot: state.selectedSwapSlot };
  }

  if (state.selectedSwapSlot.deck === deckIndex && state.selectedSwapSlot.side === side) {
    state.selectedSwapSlot = null;
    playSfx(state, 'clack');
    return { ok: true, action: 'deselected' };
  }

  const slotA = state.selectedSwapSlot;
  state.selectedSwapSlot = null;
  return swapBaseRooms(state, slotA, { deck: deckIndex, side });
}

/**
 * Swap two lit Standard Base Rooms ONLY when state.buildMode === true.
 * Refuses exotic pods (isExotic === true) and dark rooms.
 * Moves assigned cats seamlessly along with their room and triggers synergy recomputation + Cat Egg!
 */
export function swapBaseRooms(state, slotA, slotB) {
  if (!state.buildMode) {
    return { ok: false, reason: 'not_in_build_mode' };
  }
  if (!slotA || !slotB) return { ok: false, reason: 'invalid_slots' };
  if (slotA.deck === slotB.deck && slotA.side === slotB.side) {
    return { ok: false, reason: 'same_slot' };
  }

  const deckA = state.decks[slotA.deck];
  const deckB = state.decks[slotB.deck];
  const roomA = deckA && deckA[slotA.side];
  const roomB = deckB && deckB[slotB.side];

  if (!roomA || !roomB) return { ok: false, reason: 'missing_room' };
  if (roomA.isExotic || roomB.isExotic) {
    showNotice(state, '奇观异形舱永久焊在脊柱外挂位，不能参与互换！', 2.4);
    playSfx(state, 'bump');
    return { ok: false, reason: 'exotic_locked' };
  }
  if (!roomA.lit || !roomB.lit) {
    showNotice(state, '仅已通电的标准基础舱可互换位置', 2.2);
    playSfx(state, 'bump');
    return { ok: false, reason: 'dark_room' };
  }

  // Perform swap
  deckA[slotA.side] = roomB;
  deckB[slotB.side] = roomA;
  roomA.powerPulse = 0.85;
  roomB.powerPulse = 0.85;
  state.totalSwaps += 1;

  // Move assigned cats along with their swapped rooms (and keep any smoking adOffer aligned!)
  for (const c of state.cats) {
    if (c.isEva) continue;
    if (c.assignedRoomId === roomA.id) {
      anchorCatInRoom(c, slotB.deck, slotB.side, roomA);
    } else if (c.assignedRoomId === roomB.id) {
      anchorCatInRoom(c, slotA.deck, slotA.side, roomB);
    }
  }

  if (state.adOffer && state.adOffer.kind === 'rush_reversal') {
    if (state.adOffer.roomId === roomA.id) {
      state.adOffer.deck = slotB.deck;
      state.adOffer.side = slotB.side;
    } else if (state.adOffer.roomId === roomB.id) {
      state.adOffer.deck = slotA.deck;
      state.adOffer.side = slotA.side;
    }
  }

  const rectA = getRoomRect(slotA.deck, slotA.side, roomB);
  const rectB = getRoomRect(slotB.deck, slotB.side, roomA);
  for (const r of [rectA, rectB]) {
    for (let i = 0; i < 8; i++) {
      emitParticle(state, {
        kind: 'spark',
        x: r.cx + (state.rng() - 0.5) * 44,
        y: r.y + 36,
        vx: (state.rng() - 0.5) * 40,
        vy: -12 - state.rng() * 24,
        life: 0.4,
        maxLife: 0.4,
      });
    }
  }

  const { activeSynergies, newlyDiscovered } = recomputeSynergies(state, (link) => {
    hatchCatEgg(state, link.b.deck, link.b.side, link.name, { preferLimitedHat: false });
  });

  if (newlyDiscovered.length === 0) {
    const activeNames = [...new Set(activeSynergies.map((s) => s.name))];
    showNotice(
      state,
      activeNames.length > 0
        ? `换位完成！当前激活相性：${activeNames.slice(0, 2).join(' · ')}`
        : '换位完成！试试把关联舱室贴在一起凑相性',
      2.4
    );
    playSfx(state, 'clank');
  }

  markSaveDirty(state, true);
  return { ok: true, action: 'swapped', newlyDiscovered, activeSynergies };
}

// ============================================================================
// PIECE 3 — 60s AIRLOCK EVA SCAVENGING (ANTI-CHORE)
// ============================================================================

export function relaunchEva(state) {
  const eva = state.eva;
  if (!eva.stationedCatId) {
    showNotice(state, '请先拖一只小猫到顶部气闸常驻！', 2.4);
    playSfx(state, 'bump');
    return false;
  }
  if (eva.phase !== 'ready_relaunch') return false;
  const cat = state.cats.find((c) => c.id === eva.stationedCatId);
  if (!cat) {
    eva.stationedCatId = null;
    eva.phase = 'need_assign';
    return false;
  }

  startEvaTrip(state, cat);
  showNotice(state, `一键再出发！宇航猫 ${eva.duration} 秒深空拾荒启动`, 2.6);
  markSaveDirty(state, true);
  return true;
}

/**
 * Prototype / QA helper: fast-forward active EVA trip by N seconds cleanly so all loot beats fire.
 */
export function fastForwardEva(state, seconds = 20) {
  const eva = state.eva;
  if (!eva.stationedCatId || eva.phase === 'need_assign') {
    showNotice(state, '请先拖动一只小猫进入顶部气闸开始拾荒', 2.4);
    return { ok: false, reason: 'need_assign' };
  }
  if (eva.phase === 'ready_relaunch') {
    relaunchEva(state);
  }
  const steps = Math.max(1, Math.ceil(seconds / 0.5));
  const stepDt = seconds / steps;
  for (let i = 0; i < steps; i++) {
    if (state.eva.phase !== 'scavenging') break;
    // P1-2 fix: always skip intermediate Beat 1/2 floating texts during fastForwardEva
    // (still awards 100% of beat loot & beatsDone) so rapid fast-forward never piles texts in the airlock!
    stepEvaScavenging(state, stepDt, true);
  }
  return { ok: true, phase: state.eva.phase, elapsed: state.eva.elapsed, beatsDone: state.eva.beatsDone };
}

function stepEvaScavenging(state, dt, suppressMidBeatFloat = false) {
  const eva = state.eva;
  if (eva.phase !== 'scavenging') return;
  const cat = state.cats.find((c) => c.id === eva.stationedCatId);
  if (!cat) {
    eva.stationedCatId = null;
    eva.phase = 'need_assign';
    return;
  }

  const stBonuses = getStationSynergyBonuses(state.activeSynergies);
  const speedMult = 1 + stBonuses.evaSpeedBonus;
  eva.elapsed = Math.min(eva.duration, eva.elapsed + dt * speedMult);
  const progress = eva.elapsed / Math.max(1, eva.duration);

  // Beat 1 (33%)
  if (eva.beatsDone < 1 && progress >= 1 / 3) {
    eva.beatsDone = 1;
    deliverToAirlock(state, 'energy');
    if (!suppressMidBeatFloat) {
      emitFloatingText(state, 222, 158, '+1核 拾荒1/3', '#111');
    }
  }

  // Beat 2 (66%)
  if (eva.beatsDone < 2 && progress >= 2 / 3) {
    eva.beatsDone = 2;
    const lootKind = state.rng() < 0.55 ? 'energy' : 'steel';
    deliverToAirlock(state, lootKind);
    if (cat.trait === 'helmet') {
      state.parts = Math.min(999, state.parts + 1);
      if (!suppressMidBeatFloat) {
        emitFloatingText(state, 222, 158, '+1零件 拾荒2/3', '#111');
      }
    } else if (!suppressMidBeatFloat) {
      emitFloatingText(state, 222, 158, '+1物资 拾荒2/3', '#111');
    }
  }

  // Beat 3 (100% Return — guaranteed rich haul, never empty, never kills cat!)
  if (eva.beatsDone < 3 && eva.elapsed >= eva.duration) {
    eva.beatsDone = 3;
    eva.tripsCompleted += 1;
    eva.phase = 'ready_relaunch';

    const bonusParts = cat.trait === 'helmet' ? 2 : 1;
    deliverToAirlock(state, 'energy');
    state.energy = Math.min(99, state.energy + 1); // +1 direct + 1 on conveyor = +2 total
    state.steel = Math.min(99, state.steel + 1);
    state.parts = Math.min(999, state.parts + bonusParts);
    eva.lastLootSummary = `+2能源 +1钢板 +${bonusParts}零件`;

    cat.mode = 'eva_ready';
    cat.expr = 'happy';
    cat.cheerTimer = 2.4;

    // P1-2 fix: clear any lingering EVA-zone floating texts and emit compact return loot over right conveyor (clear of ▶ 再出发!)
    state.floatingTexts = state.floatingTexts.filter((ft) => !(ft.x < 185 && ft.y < 165));
    emitFloatingText(state, 222, 158, `+2核 +${bonusParts}零件`, '#111');
    showNotice(state, `宇航猫满载归来（${eva.lastLootSummary}）！点气泡一键「再出发」`, 3.6);
    playSfx(state, 'lightup');

    // P1-3b fix: always roll Heavy Space Haul; if adOffer/adWatching is busy, spawnHeavyHaul parks it in eva.pendingHeavy!
    spawnHeavyHaul(state);

    markSaveDirty(state, true);
  }
}

// ============================================================================
// PIECE 4 — SINGLE PHYSICAL AD SLOT (站顶超载电磁截留钩)
// ============================================================================

function pickExoticPodTemplate(state) {
  const idx = state.podCounter++;
  const base = EXOTIC_POD_TEMPLATES[idx % EXOTIC_POD_TEMPLATES.length];
  return { ...base };
}

function buildHeavyHaulOffer(state, forcedKind = null) {
  let kind = forcedKind;
  if (kind !== 'blindbox' && kind !== 'exotic_pod') {
    const since = state.eva.tripsSinceExoticPod || 0;
    if (since >= 3) {
      kind = 'exotic_pod';
    } else if (since >= 1 && state.rng() < 0.20) {
      kind = 'exotic_pod';
    } else {
      kind = 'blindbox';
    }
  }

  // Always spawn Heavy Hauls in open right upper space (x ~ 274..302, y ~ 114),
  // strictly clear of left airlock, EVA cat, 再出发 bubble, and top Ad Banner (y=48..76).
  const spawnX = 274 + state.rng() * 28;
  const driftDir = state.rng() < 0.5 ? 1 : -1;
  if (kind === 'exotic_pod') {
    state.eva.tripsSinceExoticPod = 0;
    const tpl = pickExoticPodTemplate(state);
    return {
      id: uid('ad'),
      kind: 'exotic_pod',
      x: spawnX,
      y: 114,
      vx: driftDir * 7.5,
      timer: 26,
      maxTimer: 26,
      template: tpl,
      title: `电磁截留 · ${tpl.title}！(外挂脊柱)`,
    };
  }
  state.eva.tripsSinceExoticPod = (state.eva.tripsSinceExoticPod || 0) + 1;
  return {
    id: uid('ad'),
    kind: 'blindbox',
    x: spawnX,
    y: 114,
    vx: driftDir * 7.0,
    timer: 26,
    maxTimer: 26,
    template: null,
    title: '电磁截留 · 巨型星际盲盒！(猫蛋+限定帽+零件)',
  };
}

function announceHeavyOffer(state, offer) {
  if (!offer) return;
  if (offer.kind === 'exotic_pod' && offer.template) {
    showNotice(state, `深空飘过「${offer.template.title}」！宇航猫拉不动，快用站顶电磁钩截留`, 3.8);
  } else {
    showNotice(state, '撞见超重「巨型星际盲盒」！点站顶电磁钩硬拽回站开箱', 3.8);
  }
  playSfx(state, 'ping');
}

function promotePendingHeavyOffer(state) {
  if (state.adOffer || state.adWatching || !state.eva.pendingHeavy) return false;
  const next = state.eva.pendingHeavy;
  state.eva.pendingHeavy = null;
  next.timer = Math.max(next.timer || 26, 20);
  next.x = Math.max(266, Math.min(308, next.x ?? 288));
  next.y = Math.max(108, Math.min(122, next.y ?? 114));
  state.adOffer = next;
  announceHeavyOffer(state, next);
  return true;
}

/**
 * Spawn Heavy Space Haul (Ad Trigger A):
 * Exact ratio: 80% Giant Interstellar Blind Box vs 20% Exotic Wonder Pod,
 * guaranteed Exotic Wonder Pod every 3rd–4th trip so assets never exhaust in 15 min!
 * P1-3b fix: if adOffer/adWatching is occupied, parks cleanly in state.eva.pendingHeavy instead of dropping!
 * @param {any} state
 * @param {'blindbox'|'exotic_pod'|null} [forcedKind]
 */
export function spawnHeavyHaul(state, forcedKind = null) {
  const offer = buildHeavyHaulOffer(state, forcedKind);

  // If adWatching is busy, OR a rush_reversal is active, OR (non-forced) another adOffer is active -> park in pendingHeavy!
  const occupiedByUrgent = state.adWatching || (state.adOffer && state.adOffer.kind === 'rush_reversal');
  const occupiedByAny = occupiedByUrgent || !!state.adOffer;
  if (occupiedByUrgent || (!forcedKind && occupiedByAny)) {
    state.eva.pendingHeavy = offer;
    return true;
  }

  state.adOffer = offer;
  announceHeavyOffer(state, offer);
  return true;
}

/**
 * Accept current active Ad Offer on the Single Physical Ad Slot.
 * Plays 1.0s crane overdrive charge, then executes the unmistakable physical reward.
 */
export function acceptAdOffer(state) {
  const offer = state.adOffer;
  if (!offer || state.adWatching) return false;

  state.adOffer = null;
  state.adTriggers += 1;

  // P2 fix: cancel residual scroll inertia before focusing camera!
  state.camVy = 0;

  state.adWatching = {
    kind: offer.kind,
    phase: 'charging', // charging (1.0s) -> reeling / pushing / burst / zapping
    timer: 1.0,
    maxTimer: 1.0,
    offer,
    x: offer.x ?? SPINE_CX,
    y: offer.y ?? 84,
    startX: offer.x ?? SPINE_CX,
    startY: offer.y ?? 84,
    progress: 0,
    targetDeck: offer.deck ?? 0,
    targetSide: offer.side ?? 'right',
    pushCats: [],
    rewardSummary: '',
  };

  if (offer.kind === 'rush_reversal') {
    showNotice(state, '站顶超载电磁钩充能！准备逆天改命 2×暴击…', 1.4);
  } else {
    showNotice(state, '站顶超载电磁截留钩锁定充能中…', 1.4);
  }
  playSfx(state, 'lock');
  return true;
}

/**
 * Decline current active Ad Offer cleanly with ZERO penalty.
 */
export function dismissAdOffer(state) {
  if (!state.adOffer) return false;
  const kind = state.adOffer.kind;
  state.adOffer = null;
  playSfx(state, 'clack');
  // P1-3b fix: if a heavy haul was parked behind this offer, immediately restore it!
  if (!promotePendingHeavyOffer(state)) {
    showNotice(
      state,
      kind === 'rush_reversal' ? '小猫将继续安静抢修（零扣损）' : '已目送重宝飘入深空',
      2.0
    );
  }
  return true;
}

function stepAdSlot(state, dt) {
  // 1) Active waiting offer countdown & drift
  if (state.adOffer) {
    const offer = state.adOffer;
    // P2-1 fix: pause heavy-haul adOffer timer while Wrench/Renovation Mode hides the Ad Banner!
    if (!(state.buildMode && offer.kind !== 'rush_reversal')) {
      offer.timer -= dt;
    }

    if (offer.kind === 'blindbox' || offer.kind === 'exotic_pod') {
      offer.x += (offer.vx || 0) * dt;
      offer.y = 114 + Math.sin(state.time * 1.5) * 4.0;
      // Gently drift inside open right upper space [266..308], never colliding with left airlock/EVA!
      if (offer.x < 266) { offer.x = 266; offer.vx = Math.abs(offer.vx || 7); }
      if (offer.x > 308) { offer.x = 308; offer.vx = -Math.abs(offer.vx || 7); }
    } else if (offer.kind === 'rush_reversal') {
      const loc = getRoomById(state, offer.roomId);
      if (!loc || !loc.room || loc.room.smokeTimer <= 0) {
        state.adOffer = null;
      } else {
        offer.timer = loc.room.smokeTimer;
      }
    }

    if (state.adOffer && state.adOffer.timer <= 0) {
      state.adOffer = null;
    }
  }

  // Promote any parked heavy haul as soon as the single ad slot is completely free!
  if (!state.adOffer && !state.adWatching && state.eva.pendingHeavy) {
    promotePendingHeavyOffer(state);
  }

  // 2) Active crane overdrive & physical delivery animation
  const aw = state.adWatching;
  if (!aw) return;

  if (aw.phase === 'charging') {
    aw.timer -= dt;
    // Focus smoothly up to top gantry for heavy hauls, with camVy = 0 (P2 fix)
    if ((aw.kind === 'blindbox' || aw.kind === 'exotic_pod') && state.camY > 24) {
      state.camVy = 0;
      state.camY = Math.max(0, state.camY - 240 * dt);
    }
    if (aw.timer <= 0) {
      state.shake = 5;
      playSfx(state, 'clank');

      if (aw.kind === 'blindbox') {
        aw.phase = 'reeling';
        aw.progress = 0;
        aw.startX = aw.x;
        aw.startY = aw.y;
      } else if (aw.kind === 'exotic_pod') {
        const mount = findNextOpenMount(state);
        aw.targetDeck = mount.deck;
        aw.targetSide = mount.side;
        aw.phase = 'reeling';
        aw.progress = 0;
        aw.startX = aw.x;
        aw.startY = aw.y;
        showNotice(state, '电磁钢索锁紧！宇航猫推舱小队护送下轨焊接', 3.0);
      } else if (aw.kind === 'rush_reversal') {
        aw.phase = 'zapping';
        aw.progress = 0;
        const loc = getRoomById(state, aw.offer.roomId);
        if (loc && loc.room) {
          const rect = getRoomRect(loc.deck, loc.side, loc.room);
          // Focus camera cleanly if room is off-screen (P2 fix: reset camVy!)
          if (rect.y - state.camY < 64 || rect.y - state.camY > H - 110) {
            focusCameraTo(state, rect.y - H * 0.42);
          }
          // Immediate unmistakable 2x CRIT JACKPOT + smoke clear!
          loc.room.smokeTimer = 0;
          loc.room.rushSuccessFlash = 1.0;
          loc.room.powerPulse = 1.0;
          const eGain = aw.offer.bonusEnergy ?? 4;
          const pGain = aw.offer.bonusParts ?? 4;
          state.energy = Math.min(99, state.energy + eGain);
          state.parts = Math.min(999, state.parts + pGain);
          aw.rewardSummary = `2× 暴击！+${eGain}⚡ +${pGain}⚙`;

          state.cableSurges.push({
            y: TOP_CROWN_Y,
            targetY: rect.y + 34,
            side: loc.side,
            progress: 0,
          });
          for (const c of getRoomAssignedCats(state, loc.room.id)) {
            c.expr = 'happy';
            c.cheerTimer = 2.8;
            // P2 fix: guarantee clean sphere feet anchor after panic clears
            if (loc.room.shell === 'sphere') {
              c.y = sphereCenterFeetY(loc.deck);
              c.mode = 'float_sphere';
            }
            emitParticle(state, {
              kind: 'heart',
              x: c.x,
              y: c.y - 26,
              vx: (state.rng() - 0.5) * 14,
              vy: -24,
              life: 1.2,
              maxLife: 1.2,
            });
          }
          for (let i = 0; i < 22; i++) {
            const a = state.rng() * Math.PI * 2;
            const spd = 30 + state.rng() * 80;
            emitParticle(state, {
              kind: 'spark',
              x: rect.cx,
              y: rect.y + 34,
              vx: Math.cos(a) * spd,
              vy: Math.sin(a) * spd,
              life: 0.55,
              maxLife: 0.55,
            });
          }
          emitFloatingText(state, rect.cx, rect.y + 20, `2×暴击 +${eGain}⚡ +${pGain}⚙`, '#111');
          showNotice(state, `逆天改命大成功！2×暴击 +${eGain}能源 +${pGain}稀有零件！`, 3.4);
          playSfx(state, 'lightup');
          markSaveDirty(state, true);
        }
      }
    }
    return;
  }

  if (aw.kind === 'rush_reversal' && aw.phase === 'zapping') {
    aw.progress = Math.min(1, aw.progress + dt * 1.45);
    if (aw.progress >= 1) {
      state.adWatching = null;
      promotePendingHeavyOffer(state);
    }
    return;
  }

  if (aw.kind === 'blindbox') {
    if (aw.phase === 'reeling') {
      aw.progress = Math.min(1, aw.progress + dt * 1.25);
      const ease = 1 - Math.pow(1 - aw.progress, 3);
      aw.x = aw.startX + (SPINE_CX - aw.startX) * ease;
      aw.y = aw.startY + (132 - aw.startY) * ease;
      if (state.rng() < 0.5) {
        emitParticle(state, {
          kind: 'spark',
          x: aw.x + (state.rng() - 0.5) * 16,
          y: aw.y - 8,
          vx: (state.rng() - 0.5) * 40,
          vy: -18 - state.rng() * 30,
          life: 0.35,
          maxLife: 0.35,
        });
      }
      if (aw.progress >= 1) {
        aw.phase = 'burst';
        aw.timer = 1.6;
        state.shake = 7;

        // Grant exact blindbox rewards: 1 rare Cat Egg + 1 limited hat + +4 rare parts + +3 energy!
        state.parts = Math.min(999, state.parts + 4);
        state.energy = Math.min(99, state.energy + 3);
        const lit = getAllLitRooms(state);
        const home = lit[0] || { deck: 0, side: 'left' };
        const hatched = hatchCatEgg(state, home.deck, home.side, '星际盲盒', {
          preferLimitedHat: true,
          suppressNotice: true,
        });
        const hatId = hatched ? hatched.hat : 'goggles';
        const hatLabel = HAT_NAMES[hatId] || '限定帽';
        aw.rewardSummary = `新猫蛋 + ${hatLabel} +4⚙ +3⚡`;

        for (let i = 0; i < 24; i++) {
          const a = state.rng() * Math.PI * 2;
          const spd = 30 + state.rng() * 85;
          emitParticle(state, {
            kind: i % 3 === 0 ? 'heart' : 'spark',
            x: SPINE_CX,
            y: 132,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.65,
            maxLife: 0.65,
          });
        }
        emitFloatingText(state, SPINE_CX, 118, `+猫蛋 +${hatLabel} +4⚙ +3⚡`, '#111');
        showNotice(state, `巨型星际盲盒爆开！获得 稀有猫蛋 + ${hatLabel} +4零件 +3能源！`, 3.8);
        playSfx(state, 'lightup');
        markSaveDirty(state, true);
      }
    } else if (aw.phase === 'burst') {
      aw.timer -= dt;
      if (aw.timer <= 0) {
        state.adWatching = null;
        promotePendingHeavyOffer(state);
      }
    }
    return;
  }

  if (aw.kind === 'exotic_pod') {
    const tpl = aw.offer.template;
    if (aw.phase === 'reeling') {
      aw.progress = Math.min(1, aw.progress + dt * 1.2);
      const ease = 1 - Math.pow(1 - aw.progress, 3);
      // P2-5 fix: outer clearance lane at 326 / 34 so 3 EVA pusher cats never clip x=360 edge/scrollbar!
      const stageX = aw.targetSide === 'right' ? 326 : 34;
      const stageY = 122;
      aw.x = aw.startX + (stageX - aw.startX) * ease;
      aw.y = aw.startY + (stageY - aw.startY) * ease;

      if (state.camY > 24) {
        state.camVy = 0;
        state.camY = Math.max(0, state.camY - 180 * dt);
      }
      if (state.rng() < 0.45) {
        emitParticle(state, {
          kind: 'spark',
          x: aw.x + (state.rng() - 0.5) * 16,
          y: aw.y - 8,
          vx: (state.rng() - 0.5) * 45,
          vy: -20 - state.rng() * 35,
          life: 0.35,
          maxLife: 0.35,
        });
      }

      if (aw.progress >= 1) {
        aw.phase = 'pushing';
        aw.progress = 0;
        aw.startX = aw.x;
        aw.startY = aw.y;
        aw.pushCats = [
          { ox: -13, oy: -20, phase: 0 },
          { ox: 0,   oy: -24, phase: 2.1 },
          { ox: 13,  oy: -19, phase: 4.2 },
        ];
      }
    } else if (aw.phase === 'pushing') {
      aw.progress = Math.min(1, aw.progress + dt * 0.48);
      const dummyRoom = { span: tpl.span };
      const targetRect = getRoomRect(aw.targetDeck, aw.targetSide, dummyRoom);
      const destX = targetRect.cx;
      const destY = targetRect.y + DECK_H / 2;

      if (aw.progress < 0.72) {
        const sub = aw.progress / 0.72;
        const se = sub * sub * (3 - 2 * sub);
        aw.x = aw.startX;
        aw.y = aw.startY + (destY - aw.startY) * se;
      } else {
        const sub = (aw.progress - 0.72) / 0.28;
        const se = 1 - Math.pow(1 - sub, 3);
        aw.x = aw.startX + (destX - aw.startX) * se;
        aw.y = destY;
      }

      // Smoothly track pod vertically with camVy = 0 (P2 fix)
      const viewY = aw.y - state.camY;
      if (viewY > H - 150) {
        state.camVy = 0;
        state.camY = Math.min(getMaxCamY(state), state.camY + 140 * dt);
      } else if (viewY < 100 && state.camY > 0) {
        state.camVy = 0;
        state.camY = Math.max(0, state.camY - 140 * dt);
      }

      if (aw.progress >= 1) {
        const d = state.decks[aw.targetDeck];
        const newRoom = makeRoom({
          facility: tpl.facility,
          shell: tpl.shell,
          span: tpl.span,
          isExotic: true,
        }, true);
        newRoom.lightAnim = 0.01;
        newRoom.powerPulse = 1;
        d[aw.targetSide] = newRoom;
        recomputeLitRooms(state); // P2 fix: always exact!
        state.totalDockedPods += 1;
        state.shake = 7;

        const collarX = aw.targetSide === 'right' ? SPINE_RIGHT : SPINE_X;
        for (let i = 0; i < 20; i++) {
          const a = state.rng() * Math.PI * 2;
          const spd = 25 + state.rng() * 75;
          emitParticle(state, {
            kind: 'spark',
            x: collarX,
            y: destY,
            vx: Math.cos(a) * spd,
            vy: Math.sin(a) * spd,
            life: 0.45,
            maxLife: 0.45,
          });
        }
        state.cableSurges.push({
          y: deckTopY(1) + 28,
          targetY: destY,
          side: aw.targetSide,
          progress: 0,
        });

        unlockHat(state, tpl.catHat);
        const podCat = createCat(state.rng, {
          hat: tpl.catHat,
          fur: 'white',
          assignedRoomId: newRoom.id,
          deck: aw.targetDeck,
          side: aw.targetSide,
        });
        anchorCatInRoom(podCat, aw.targetDeck, aw.targetSide, newRoom);
        state.cats.push(podCat);

        ensureDeepDarkDecks(state);
        recomputeSynergies(state, (link) => {
          hatchCatEgg(state, aw.targetDeck, aw.targetSide, link.name);
        });

        showNotice(state, `焊接完成！「${tpl.title}」永久并入脊柱并入驻新猫员！`, 3.4);
        playSfx(state, 'lightup');
        state.adWatching = null;
        promotePendingHeavyOffer(state);
        markSaveDirty(state, true);
      }
    }
  }
}

// ============================================================================
// BASE STATION INTERACTIONS (DARK ROOMS, ELEVATOR, SPACE SWIPE)
// ============================================================================

export function lightUpDarkRoom(state, deckIndex, side) {
  const d = state.decks[deckIndex];
  if (!d) return false;
  const room = d[side];
  if (!room || room.lit) return false;
  const cost = room.costEnergy;
  if (state.energy < cost) {
    showNotice(state, `需要 ${cost} 块能源核才能接通该舱（当前 ${state.energy}）`, 2.2);
    playSfx(state, 'bump');
    return false;
  }

  state.energy -= cost;
  room.lit = true;
  room.lightAnim = 0.01;
  room.powerPulse = 1;
  recomputeLitRooms(state); // P2 fix: always exact!

  state.cableSurges.push({
    y: deckTopY(1) + 28,
    targetY: deckTopY(deckIndex) + 34,
    side,
    progress: 0,
  });

  const newCat = createCat(state.rng, {
    assignedRoomId: room.id,
    deck: deckIndex,
    side,
  });
  anchorCatInRoom(newCat, deckIndex, side, room);
  state.cats.push(newCat);

  ensureDeepDarkDecks(state);
  const { newlyDiscovered } = recomputeSynergies(state, (link) => {
    hatchCatEgg(state, deckIndex, side, link.name);
  });

  if (newlyDiscovered.length === 0) {
    showNotice(state, `接通供电！「${FACILITIES[room.facility]?.name || '新舱室'}」逐格点亮`, 2.6);
    playSfx(state, 'lightup');
  }
  markSaveDirty(state, true);
  return true;
}

export function callElevatorToDeck(state, deckIndex) {
  const clamped = Math.max(0, Math.min(state.decks.length - 1, deckIndex));
  state.elevator.targetDeck = clamped;
  state.elevator.turboTimer = 1.6;
  playSfx(state, 'ding');
  const ty = deckFloorY(clamped) - 16;
  for (let i = 0; i < 6; i++) {
    emitParticle(state, {
      kind: 'spark',
      x: SPINE_CX + (state.rng() - 0.5) * 26,
      y: ty + (state.rng() - 0.5) * 16,
      vx: (state.rng() - 0.5) * 18,
      vy: -14 - state.rng() * 18,
      life: 0.35,
      maxLife: 0.35,
    });
  }
  return true;
}

export function pullSpaceItemsAlong(state, wx, wy, radius = 34) {
  let count = 0;
  for (const item of state.spaceItems) {
    if (item.pulled) continue;
    const dx = item.x - wx;
    const dy = item.y - wy;
    if (dx * dx + dy * dy <= radius * radius) {
      item.pulled = true;
      item.claimedBy = null;
      state.pullLines.push({ x1: 136, y1: 162, x2: item.x, y2: item.y, life: 0.25 });
      count++;
    }
  }
  if (count > 0) playSfx(state, 'zip');
  return count;
}

export function deliverToAirlock(state, kind) {
  state.airlock.ventTimer = 0.45;
  for (let i = 0; i < 6; i++) {
    emitParticle(state, {
      kind: 'mist',
      x: 118 + (state.rng() - 0.5) * 10,
      y: 162 + (state.rng() - 0.5) * 10,
      vx: -18 - state.rng() * 24,
      vy: -8 + (state.rng() - 0.5) * 14,
      r: 3 + state.rng() * 3.5,
      life: 0.5 + state.rng() * 0.25,
      maxLife: 0.75,
    });
  }
  if (state.airlock.conveyorItems.length < 7) {
    state.airlock.conveyorItems.push({ id: uid('cv'), kind, x: 302, grabbed: false });
  } else {
    if (kind === 'energy') {
      state.energy = Math.min(99, state.energy + 1);
      state.elevator.queueTop = Math.min(8, state.elevator.queueTop + 1);
    } else {
      state.steel = Math.min(99, state.steel + 1);
    }
  }
  playSfx(state, 'airlock');
}

// ============================================================================
// STEP LOOPS (AIRLOCK, SPACE, ELEVATOR, CATS, ROOMS, PARTICLES)
// ============================================================================

function stepAirlockAndArm(state, dt) {
  const al = state.airlock;
  if (al.ventTimer > 0) al.ventTimer = Math.max(0, al.ventTimer - dt);

  const convSpeed = 26;
  for (let i = al.conveyorItems.length - 1; i >= 0; i--) {
    const it = al.conveyorItems[i];
    if (it.grabbed) continue;
    it.x -= convSpeed * dt;
    if (it.x <= 212) {
      al.conveyorItems.splice(i, 1);
      if (it.kind === 'energy') {
        state.energy = Math.min(99, state.energy + 1);
        state.elevator.queueTop = Math.min(8, state.elevator.queueTop + 1);
      } else {
        state.steel = Math.min(99, state.steel + 1);
      }
      playSfx(state, 'clack');
    }
  }

  al.armPhase += dt * 1.45;
  const targetIt = al.conveyorItems.find((c) => c.x > 234 && c.x < 292);
  if (targetIt) {
    const wave = Math.sin(al.armPhase * 2.2);
    al.armGrabX = targetIt.x + wave * 6;
    al.armGrabY = 158 - Math.abs(wave) * 14;
  } else {
    al.armGrabX = 266 + Math.sin(al.armPhase) * 14;
    al.armGrabY = 144 + Math.cos(al.armPhase * 1.3) * 8;
  }
}

function stepSpaceItems(state, dt) {
  state.spaceSpawnTimer -= dt;
  if (state.spaceSpawnTimer <= 0 && state.spaceItems.length < 6) {
    state.spaceSpawnTimer = 2.6;
    const fromLeft = state.rng() < 0.55;
    state.spaceItems.push(spawnSpaceItem(state.rng, fromLeft ? -14 : W + 14, 86 + state.rng() * 48));
  }

  for (let i = state.spaceItems.length - 1; i >= 0; i--) {
    const it = state.spaceItems[i];
    if (it.pulled) {
      const dx = 122 - it.x;
      const dy = 162 - it.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 10) {
        deliverToAirlock(state, it.kind);
        state.spaceItems.splice(i, 1);
        continue;
      }
      const spd = 240;
      it.x += (dx / dist) * spd * dt;
      it.y += (dy / dist) * spd * dt;
      it.rot += 8 * dt;
    } else if (!it.claimedBy) {
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      it.rot += it.vrot * dt;
      if (it.y < 84) { it.y = 84; it.vy = Math.abs(it.vy); }
      if (it.y > 136) { it.y = 136; it.vy = -Math.abs(it.vy); }
      if (it.x < -40 || it.x > W + 40) {
        state.spaceItems.splice(i, 1);
      }
    }
  }

  for (let i = state.pullLines.length - 1; i >= 0; i--) {
    state.pullLines[i].life -= dt;
    if (state.pullLines[i].life <= 0) state.pullLines.splice(i, 1);
  }
}

function getCabCatX(slotIndex) {
  const offsets = [0, -7, 7, -3];
  return SPINE_CX + offsets[slotIndex % offsets.length];
}

function stepElevator(state, dt) {
  const el = state.elevator;
  if (el.turboTimer > 0) el.turboTimer = Math.max(0, el.turboTimer - dt);

  const stBonuses = getStationSynergyBonuses(state.activeSynergies);
  const synMult = 1 + stBonuses.elevatorSpeedBonus;
  const targetY = deckFloorY(el.targetDeck);
  const dy = targetY - el.y;
  const speed = (el.turboTimer > 0 ? 195 : 74) * synMult;

  if (Math.abs(dy) <= speed * dt + 1) {
    el.y = targetY;
    el.doorOpen = Math.min(1, el.doorOpen + dt * 5);

    for (const c of state.cats) {
      if (c.mode === 'ride_elev' && c.targetDeck === el.targetDeck) {
        c.deck = el.targetDeck;
        c.y = targetY;
        c.side = c.targetSide;
        c.x = c.targetSide === 'left' ? SPINE_X - 16 : SPINE_RIGHT + 16;
        c.mode = 'walk';
      }
    }

    let riders = state.cats.filter((c) => c.mode === 'ride_elev').length;
    for (const c of state.cats) {
      if (c.mode === 'wait_elev' && c.deck === el.targetDeck && riders < 4) {
        if (c.targetDeck === el.targetDeck) {
          c.side = c.targetSide;
          c.x = c.targetSide === 'left' ? SPINE_X - 16 : SPINE_RIGHT + 16;
          c.mode = 'walk';
        } else {
          c.mode = 'ride_elev';
          c.x = getCabCatX(riders);
          c.y = el.y;
          riders++;
        }
      }
    }

    const rider = state.cats.find((c) => c.mode === 'ride_elev');
    if (rider) {
      el.targetDeck = rider.targetDeck;
    } else {
      const waiter = state.cats.find((c) => c.mode === 'wait_elev');
      if (waiter) {
        el.targetDeck = waiter.deck;
      } else if (el.turboTimer <= 0 && state.rng() < dt * 0.42) {
        const lit = getAllLitRooms(state);
        if (lit.length > 0) {
          el.targetDeck = lit[Math.floor(state.rng() * lit.length)].deck;
        }
      }
    }
  } else {
    el.doorOpen = Math.max(0, el.doorOpen - dt * 6);
    el.y += Math.sign(dy) * speed * dt;
    for (const c of state.cats) {
      if (c.mode === 'ride_elev') c.y = el.y;
    }
  }
}

function sendCatToRoom(state, cat, destDeck, destSide, destX) {
  cat.targetDeck = destDeck;
  cat.targetSide = destSide;
  cat.targetX = destX;
  if (cat.deck !== destDeck || cat.side !== destSide) {
    cat.mode = 'to_elev';
  } else {
    cat.mode = 'walk';
  }
}

function pickNextCatGoal(state, cat) {
  const lit = getAllLitRooms(state);
  if (lit.length === 0) return;

  // Muscle haulers actively haul top-chute energy blocks via central elevator (2x cargo carry!)
  if (cat.trait === 'muscle') {
    if (!cat.carry && state.elevator.queueTop > 0) {
      cat.targetDeck = 0;
      cat.targetSide = 'right';
      cat.targetX = SPINE_RIGHT + 18;
      cat.mode = (cat.deck !== 0 || cat.side !== 'right') ? 'to_elev' : 'fetch_top';
      return;
    }
    if (cat.carry === 'energy') {
      const assignedLoc = getRoomById(state, cat.assignedRoomId);
      const reactor = lit.find((r) => r.room.facility === 'reactor') || assignedLoc || lit[0];
      const rngX = getSafeRoomXRange(reactor.deck, reactor.side, reactor.room);
      sendCatToRoom(state, cat, reactor.deck, reactor.side, (rngX.minX + rngX.maxX) * 0.5);
      return;
    }
  }

  // Room-assigned cats stay happily active inside their assigned room!
  const assignedLoc = getRoomById(state, cat.assignedRoomId);
  if (assignedLoc && assignedLoc.room.lit) {
    const rngX = getSafeRoomXRange(assignedLoc.deck, assignedLoc.side, assignedLoc.room);
    const tx = rngX.minX + state.rng() * Math.max(4, rngX.maxX - rngX.minX);
    sendCatToRoom(state, cat, assignedLoc.deck, assignedLoc.side, tx);
    return;
  }

  // Fallback for any unassigned cat
  const pick = lit[Math.floor(state.rng() * lit.length)];
  cat.assignedRoomId = pick.room.id;
  const rngX = getSafeRoomXRange(pick.deck, pick.side, pick.room);
  const tx = rngX.minX + state.rng() * Math.max(4, rngX.maxX - rngX.minX);
  sendCatToRoom(state, cat, pick.deck, pick.side, tx);
}

function stepCats(state, dt) {
  for (const cat of state.cats) {
    cat.anim += dt;
    if (cat.cheerTimer > 0) {
      cat.cheerTimer = Math.max(0, cat.cheerTimer - dt);
      if (cat.cheerTimer === 0 && cat.expr === 'happy') cat.expr = 'dot';
    }

    // 0) Currently pinched & dragged by the player
    if (cat.mode === 'dragged' || state.draggedCatId === cat.id) {
      cat.dragSway *= Math.pow(0.08, dt);
      cat.expr = 'shock';
      continue;
    }

    // 1) Stationed Airlock EVA Cat outside on safety tether
    if (cat.isEva) {
      if (state.eva.phase === 'ready_relaunch') {
        // Hover cleanly right next to airlock hatch waiting for 1-tap 再出发
        const tx = 96;
        const ty = 142 + Math.sin(cat.anim * 2.1) * 3;
        cat.x += (tx - cat.x) * Math.min(1, dt * 3.0);
        cat.y += (ty - cat.y) * Math.min(1, dt * 3.0);
        cat.dir = 1;
        cat.expr = 'happy';
        continue;
      }

      if (state.adOffer && (state.adOffer.kind === 'blindbox' || state.adOffer.kind === 'exotic_pod')) {
        const tx = 94;
        const ty = 144 + Math.sin(cat.anim * 2.5) * 2.5;
        cat.x += (tx - cat.x) * Math.min(1, dt * 1.8);
        cat.y += (ty - cat.y) * Math.min(1, dt * 1.8);
        cat.dir = 1;
        cat.expr = 'shock';
        continue;
      }

      // Active EVA scavenging patrol & drifting debris grab (clamped y >= 116 so helmet clears top Ad Banner y=48..76!)
      cat.expr = 'focus';
      if (cat.mode === 'eva_return') {
        const dx = 114 - cat.x;
        const dy = 154 - cat.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          if (cat.carry) {
            deliverToAirlock(state, cat.carry);
            cat.carry = null;
          }
          cat.mode = 'eva_patrol';
          cat.fetchTargetId = null;
        } else {
          const spd = cat.trait === 'helmet' ? 38 : 30;
          cat.x += (dx / dist) * spd * dt;
          cat.y += (dy / dist) * spd * dt;
          cat.dir = dx >= 0 ? 1 : -1;
        }
      } else if (cat.mode === 'eva_fetch') {
        const target = state.spaceItems.find((s) => s.id === cat.fetchTargetId && !s.pulled);
        if (!target) {
          cat.mode = 'eva_patrol';
          cat.fetchTargetId = null;
        } else {
          const dx = target.x - cat.x;
          const dy = Math.max(116, target.y) - cat.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 16) {
            cat.carry = target.kind;
            const idx = state.spaceItems.indexOf(target);
            if (idx >= 0) state.spaceItems.splice(idx, 1);
            cat.mode = 'eva_return';
          } else {
            const spd = cat.trait === 'helmet' ? 42 : 34;
            cat.x += (dx / dist) * spd * dt;
            cat.y += (dy / dist) * spd * dt;
            cat.dir = dx >= 0 ? 1 : -1;
          }
        }
      } else {
        const px = 62 + Math.sin(cat.anim * 0.75) * 20;
        const py = 132 + Math.cos(cat.anim * 0.95) * 10;
        cat.x += (px - cat.x) * Math.min(1, dt * 1.8);
        cat.y += (py - cat.y) * Math.min(1, dt * 1.8);
        cat.dir = Math.cos(cat.anim * 0.75) >= 0 ? 1 : -1;

        const nearby = state.spaceItems.find((s) => !s.pulled && !s.claimedBy && s.x < 162 && s.y >= 92 && s.y <= 152);
        if (nearby) {
          nearby.claimedBy = cat.id;
          cat.fetchTargetId = nearby.id;
          cat.mode = 'eva_fetch';
        }
      }
      cat.y = Math.max(116, Math.min(156, cat.y));
      continue;
    }

    const curDeck = state.decks[cat.deck];
    const curRoom = curDeck && curDeck[cat.side];

    // Room currently smoking (Rush fail panic-repair) — keep sphere anchor intact (P2 fix!)
    if (curRoom && curRoom.smokeTimer > 0 && cat.mode !== 'ride_elev' && cat.mode !== 'to_elev' && cat.mode !== 'wait_elev') {
      const rect = getRoomRect(cat.deck, cat.side, curRoom);
      cat.expr = 'shock';
      if (curRoom.shell === 'sphere') {
        cat.x = rect.cx + Math.cos(cat.anim * 4.5) * 7;
        cat.y = sphereCenterFeetY(cat.deck) + Math.sin(cat.anim * 5.2) * 3;
      } else {
        const range = getSafeRoomXRange(cat.deck, cat.side, curRoom);
        cat.x = Math.max(range.minX, Math.min(range.maxX, rect.cx + Math.sin(cat.anim * 5.0) * 20));
        cat.y = deckFloorY(cat.deck);
      }
      continue;
    } else if (cat.expr === 'shock') {
      cat.expr = 'dot';
      // P2 fix: cleanly restore sphere anchor or floor anchor right when smoke ends!
      if (curRoom && curRoom.shell === 'sphere') {
        cat.y = sphereCenterFeetY(cat.deck);
        cat.mode = 'float_sphere';
      } else {
        cat.y = deckFloorY(cat.deck);
      }
    }

    // Zero-G Sphere Washer tumbling cat
    if (cat.mode === 'float_sphere') {
      if (!curRoom || curRoom.shell !== 'sphere' || !curRoom.lit) {
        cat.y = deckFloorY(cat.deck);
        cat.mode = 'idle';
        continue;
      }
      const rect = getRoomRect(cat.deck, cat.side, curRoom);
      cat.x = rect.cx + Math.cos(cat.anim * 1.1) * 8;
      cat.y = sphereCenterFeetY(cat.deck) + Math.sin(cat.anim * 1.6) * 3.5;
      if (cat.cheerTimer <= 0) cat.expr = 'happy';
      // Stay floating in sphere unless assigned elsewhere
      if (cat.assignedRoomId && cat.assignedRoomId !== curRoom.id) {
        cat.y = deckFloorY(cat.deck);
        pickNextCatGoal(state, cat);
      }
      continue;
    }

    const walkSpd = cat.trait === 'muscle' ? 46 : 34;

    if (cat.mode === 'to_elev') {
      const waitX = cat.side === 'left' ? SPINE_X - 16 : SPINE_RIGHT + 16;
      const dx = waitX - cat.x;
      cat.y = deckFloorY(cat.deck);
      if (Math.abs(dx) <= 3) {
        cat.x = waitX;
        cat.mode = 'wait_elev';
      } else {
        cat.dir = dx >= 0 ? 1 : -1;
        cat.x += Math.sign(dx) * walkSpd * dt;
      }
    } else if (cat.mode === 'wait_elev') {
      cat.y = deckFloorY(cat.deck);
      cat.dir = cat.side === 'left' ? 1 : -1;
    } else if (cat.mode === 'ride_elev') {
      cat.y = state.elevator.y;
    } else if (cat.mode === 'walk' || cat.mode === 'fetch_top') {
      cat.y = deckFloorY(cat.deck);
      const dx = cat.targetX - cat.x;

      if (curRoom && curRoom.shell === 'sphere' && cat.deck === cat.targetDeck && cat.side === cat.targetSide && Math.abs(dx) <= 22) {
        cat.y = sphereCenterFeetY(cat.deck);
        cat.mode = 'float_sphere';
        continue;
      }

      if (Math.abs(dx) <= 3) {
        cat.x = cat.targetX;

        // Muscle hauler grabs up to 2 queued energy blocks at Deck 0 right chute!
        if (cat.trait === 'muscle' && !cat.carry && cat.deck === 0 && cat.side === 'right' && state.elevator.queueTop > 0) {
          const take = Math.min(2, state.elevator.queueTop);
          state.elevator.queueTop -= take;
          cat.carry = 'energy';
          cat.carryAmount = take;
          pickNextCatGoal(state, cat);
          continue;
        }

        // Muscle hauler delivers carried energy blocks to Reactor (2x cargo bonus!)
        if (cat.carry === 'energy' && curRoom && curRoom.facility === 'reactor') {
          const delivered = cat.carryAmount || 1;
          cat.carry = null;
          cat.carryAmount = 0;
          // Muscle 2x haul bonus: +1 extra energy when hauling a double stack!
          if (cat.trait === 'muscle' && delivered >= 2) {
            state.energy = Math.min(99, state.energy + 1);
            emitFloatingText(state, cat.x, cat.y - 24, '+1⚡ 双倍搬运', '#111');
          }
          curRoom.powerPulse = 0.85;
          for (let k = 0; k < 6; k++) {
            emitParticle(state, {
              kind: 'spark',
              x: cat.x,
              y: cat.y - 12,
              vx: (state.rng() - 0.5) * 34,
              vy: -18 - state.rng() * 24,
              life: 0.35,
              maxLife: 0.35,
            });
          }
          if (state.elevator.queueTop > 0) {
            pickNextCatGoal(state, cat);
            continue;
          }
        }

        if (curRoom && curRoom.shell === 'sphere') {
          cat.y = sphereCenterFeetY(cat.deck);
          cat.mode = 'float_sphere';
        } else if (curRoom && curRoom.facility === 'bunk' && state.rng() < 0.5) {
          cat.mode = 'nap';
          cat.expr = 'sleep';
          cat.timer = 3.2 + state.rng() * 2.8;
        } else {
          cat.mode = 'work';
          if (cat.cheerTimer <= 0) {
            cat.expr = curRoom && curRoom.facility === 'ramen' ? 'happy' : 'dot';
          }
          cat.timer = 2.4 + state.rng() * 2.6;
        }
      } else {
        cat.dir = dx >= 0 ? 1 : -1;
        cat.x += Math.sign(dx) * walkSpd * dt;
      }
    } else {
      cat.y = deckFloorY(cat.deck);
      if (cat.x > SPINE_X - 12 && cat.x < SPINE_RIGHT + 12) {
        cat.x = cat.side === 'left' ? SPINE_X - 18 : SPINE_RIGHT + 18;
      }
      cat.timer -= dt;
      if (cat.timer <= 0) {
        if (cat.cheerTimer <= 0) cat.expr = 'dot';
        pickNextCatGoal(state, cat);
      }
    }
  }
}

function stepRoomsAndParticles(state, dt) {
  for (const d of state.decks) {
    for (const side of /** @type {const} */ (['left', 'right'])) {
      const rm = d[side];
      if (!rm) continue;

      if (rm.lit && rm.lightAnim < 1) {
        rm.lightAnim = Math.min(1, rm.lightAnim + dt * 1.65);
      }
      if (rm.powerPulse > 0) {
        rm.powerPulse = Math.max(0, rm.powerPulse - dt * 1.4);
      }
      if (rm.rushSuccessFlash > 0) {
        rm.rushSuccessFlash = Math.max(0, rm.rushSuccessFlash - dt * 1.15);
      }

      const rect = getRoomRect(d.index, side, rm);

      // Smoke countdown & black smoke emission
      if (rm.smokeTimer > 0) {
        rm.smokeTimer = Math.max(0, rm.smokeTimer - dt);
        if (state.rng() < dt * 7.5) {
          emitParticle(state, {
            kind: state.rng() < 0.72 ? 'smoke' : 'spark',
            x: rect.cx + (state.rng() - 0.5) * 48,
            y: rect.y + 38 + (state.rng() - 0.5) * 14,
            vx: (state.rng() - 0.5) * 16,
            vy: -16 - state.rng() * 18,
            r: 4 + state.rng() * 5,
            life: 0.75 + state.rng() * 0.35,
            maxLife: 1.1,
          });
        }
        continue;
      }

      if (!rm.lit || rm.lightAnim < 0.9) continue;

      // Passive risk cooldown toward 0.15 (-0.008/sec base, boosted by spa/nap synergies)
      const syn = getRoomSynergyBonuses(state.activeSynergies, rm.id);
      if (rm.rushRisk > 0.15) {
        rm.rushRisk = Math.max(0.15, rm.rushRisk - 0.008 * syn.rushCooldownMult * dt);
      }

      // Passive room production (energy / steel — NEVER drops rare parts, keeping Rush & EVA special!)
      const facDef = FACILITIES[rm.facility];
      if (facDef && facDef.passiveSec > 0) {
        const assigned = getRoomAssignedCats(state, rm.id);
        const hasFish = assigned.some((c) => c.trait === 'fish');
        const rateMult = (hasFish ? 1.4 : 1.0) * syn.passiveSpeedMult;
        rm.passiveProgress += (dt * rateMult) / facDef.passiveSec;
        if (rm.passiveProgress >= 1) {
          rm.passiveProgress -= 1;
          if (facDef.passiveYield.energy) {
            state.energy = Math.min(99, state.energy + facDef.passiveYield.energy);
            rm.powerPulse = Math.max(rm.powerPulse, 0.35);
          }
          if (facDef.passiveYield.steel) {
            state.steel = Math.min(99, state.steel + facDef.passiveYield.steel);
            rm.powerPulse = Math.max(rm.powerPulse, 0.35);
          }
        }
      }

      // Ambient cozy diorama particles
      if (rm.facility === 'ramen' && state.rng() < dt * 1.2) {
        emitParticle(state, {
          kind: 'aroma',
          x: rect.cx + (state.rng() - 0.5) * 38,
          y: rect.floorY - 18,
          vx: (state.rng() - 0.5) * 4,
          vy: -12,
          life: 1.2,
          maxLife: 1.2,
        });
      } else if (rm.shell === 'sphere' && state.rng() < dt * 2.2) {
        emitParticle(state, {
          kind: 'bubble',
          x: rect.cx + (state.rng() - 0.5) * 28,
          y: rect.y + 42 + (state.rng() - 0.5) * 14,
          vx: (state.rng() - 0.5) * 8,
          vy: -10 - state.rng() * 8,
          r: 2 + state.rng() * 2.5,
          life: 1.1,
          maxLife: 1.1,
        });
      }
    }
  }

  for (let i = state.cableSurges.length - 1; i >= 0; i--) {
    const sg = state.cableSurges[i];
    sg.progress += dt * 2.2;
    if (sg.progress >= 1) state.cableSurges.splice(i, 1);
  }

  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.x += (p.vx || 0) * dt;
    p.y += (p.vy || 0) * dt;
  }

  for (let i = state.floatingTexts.length - 1; i >= 0; i--) {
    const ft = state.floatingTexts[i];
    ft.life -= dt;
    ft.y -= 18 * dt;
    if (ft.life <= 0) state.floatingTexts.splice(i, 1);
  }

  for (let i = state.eggCelebrations.length - 1; i >= 0; i--) {
    const eg = state.eggCelebrations[i];
    eg.timer -= dt;
    if (eg.timer <= 0) state.eggCelebrations.splice(i, 1);
  }
}

export function stepSimulation(state, dt) {
  const cdt = Math.min(0.05, Math.max(0.001, dt));
  state.time += cdt;

  if (state.shake > 0) state.shake = Math.max(0, state.shake - cdt * 18);
  if (state.notice && state.notice.timer > 0) {
    state.notice.timer -= cdt;
  }

  if (Math.abs(state.camVy) > 1) {
    state.camY += state.camVy * cdt;
    state.camVy *= Math.pow(0.06, cdt);
    const maxY = getMaxCamY(state);
    if (state.camY < 0) { state.camY = 0; state.camVy = 0; }
    if (state.camY > maxY) { state.camY = maxY; state.camVy = 0; }
  }

  stepSpaceItems(state, cdt);
  stepAirlockAndArm(state, cdt);
  stepEvaScavenging(state, cdt);
  stepAdSlot(state, cdt);
  stepElevator(state, cdt);
  stepCats(state, cdt);
  stepRoomsAndParticles(state, cdt);

  // Throttled auto-save
  state._saveTimer -= cdt;
  if (state._saveTimer <= 0) {
    state._saveTimer = 4.0;
    if (state._dirtySave || state.eva.phase === 'scavenging') {
      saveState(state);
      state._dirtySave = false;
    }
  }
}
