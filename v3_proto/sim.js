// @ts-check
// Central-Spine Deep-Space Cat Station — Minimal Living-Diorama Prototype Simulation
// Strictly follows TASTE.md:
//   - Solution A central transparent elevator spine + asymmetric cantilevered wings
//   - Combinatorial exotic pods (shell x facility x cat) intercepted by top electromagnetic crane
//     & pushed down outside safe clearance lane by spacesuit cats to weld onto central spine
//   - Zero abstract DPS/idle-clicker inflation: tangible energy cores & steel plates moved by real cats
//   - Real spatial crises (hull breach air-suction + deep-shadow frost) with real consequences

export const W = 360;
export const H = 640;

export const SPINE_X = 154;
export const SPINE_W = 52;
export const SPINE_CX = SPINE_X + SPINE_W / 2; // 180
export const SPINE_RIGHT = SPINE_X + SPINE_W; // 206

export const TOP_CROWN_Y = 186;
export const DECK_H = 74;

export function deckTopY(d) { return TOP_CROWN_Y + d * DECK_H; }
export function deckFloorY(d) { return TOP_CROWN_Y + (d + 1) * DECK_H - 9; }

// Deterministic PRNG
export function makeRng(seed = 2026) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const FACILITIES = {
  greenhouse: { id: 'greenhouse', name: '猫薄荷温室', costEnergy: 2, defaultShell: 'greenhouse', defaultSpan: 112 },
  ramen:      { id: 'ramen',      name: '鱼拉面吧',   costEnergy: 2, defaultShell: 'standard',   defaultSpan: 112 },
  reactor:    { id: 'reactor',    name: '核心反应炉', costEnergy: 2, defaultShell: 'standard',   defaultSpan: 98 },
  washer:     { id: 'washer',     name: '失重水球舱', costEnergy: 2, defaultShell: 'sphere',     defaultSpan: 102 },
  bunk:       { id: 'bunk',       name: '纸箱宿舍',   costEnergy: 2, defaultShell: 'standard',   defaultSpan: 110 },
  workshop:   { id: 'workshop',   name: '维修工坊',   costEnergy: 3, defaultShell: 'standard',   defaultSpan: 104 },
  radar:      { id: 'radar',      name: '观星穹顶',   costEnergy: 3, defaultShell: 'dome',       defaultSpan: 106 },
  tube_lab:   { id: 'tube_lab',   name: '气动管舱',   costEnergy: 3, defaultShell: 'tube_pod',   defaultSpan: 102 },
};

// Combinatorial Exotic Pod Pools (shell x facility x special hat -> never monotonous!)
const EXOTIC_SHELLS = [
  { shell: 'tube_pod',   span: 102, prefix: '气动', shortName: '气动管舱' },
  { shell: 'dome',       span: 106, prefix: '穹顶', shortName: '观星穹顶' },
  { shell: 'greenhouse', span: 110, prefix: '玻璃', shortName: '玻璃温室' },
  { shell: 'sphere',     span: 102, prefix: '球形', shortName: '失重球舱' },
];
const EXOTIC_FACILITIES = [
  { facility: 'tube_lab',   suffix: '管舱' },
  { facility: 'radar',      suffix: '观星舱' },
  { facility: 'greenhouse', suffix: '花房' },
  { facility: 'washer',     suffix: '泡泡舱' },
  { facility: 'ramen',      suffix: '夜宵舱' },
  { facility: 'bunk',       suffix: '猫窝舱' },
];
const EXOTIC_HATS = ['goggles', 'captain', 'beanie', 'helmet', 'chef'];

const DARK_DECK_POOL = [
  { facility: 'bunk',       shell: 'standard',   span: 110 },
  { facility: 'workshop',   shell: 'standard',   span: 102 },
  { facility: 'ramen',      shell: 'standard',   span: 108 },
  { facility: 'reactor',    shell: 'standard',   span: 98 },
  { facility: 'greenhouse', shell: 'greenhouse', span: 110 },
  { facility: 'washer',     shell: 'sphere',     span: 102 },
];

const EARS = ['pointy', 'folded', 'notched'];
const FURS = ['white', 'cow', 'tabby', 'siamese'];
const HATS = ['none', 'beanie', 'hardhat', 'chef', 'goggles', 'captain'];
const PERSONALITIES = ['hauler', 'foodie', 'boxer', 'curious', 'fixer'];

let nextEntityId = 1;
const uid = (prefix) => `${prefix}_${nextEntityId++}`;

export function getRoomRect(deckIndex, side, room) {
  const y = deckTopY(deckIndex);
  const h = DECK_H;
  const w = room.span;
  const x = side === 'left' ? SPINE_X - w : SPINE_RIGHT;
  return { x, y, w, h, cx: x + w / 2, floorY: deckFloorY(deckIndex) };
}

function getSafeRoomXRange(deckIndex, side, room) {
  const rect = getRoomRect(deckIndex, side, room);
  if (room.shell === 'sphere') {
    // Keep sphere interior strictly centered around sphere core
    return { minX: rect.cx - 10, maxX: rect.cx + 10 };
  }
  return { minX: rect.x + 18, maxX: rect.x + rect.w - 18 };
}

function makeRoom(spec, lit = false) {
  return {
    id: uid('rm'),
    facility: spec.facility,
    shell: spec.shell || FACILITIES[spec.facility].defaultShell,
    span: Math.min(114, spec.span || FACILITIES[spec.facility].defaultSpan),
    lit,
    lightAnim: lit ? 1 : 0, // 0..1 three-stage light-up sweep from spine outward
    powerPulse: 0,
    costEnergy: FACILITIES[spec.facility]?.costEnergy ?? 2,
    breach: null, // { x, y, progress: 0..1, holding }
    frost: 0, // 0..1
    exotic: !!spec.exotic,
  };
}

export function createCat(rng, opts = {}) {
  const personality = opts.personality || PERSONALITIES[Math.floor(rng() * PERSONALITIES.length)];
  const defaultHat =
    personality === 'foodie' ? 'chef' :
    personality === 'fixer' ? 'hardhat' :
    personality === 'hauler' ? 'beanie' :
    HATS[Math.floor(rng() * HATS.length)];
  return {
    id: uid('cat'),
    isEva: !!opts.isEva,
    ear: opts.ear || EARS[Math.floor(rng() * EARS.length)],
    fur: opts.fur || FURS[Math.floor(rng() * FURS.length)],
    hat: opts.hat || (opts.isEva ? 'helmet' : defaultHat),
    personality,
    deck: opts.deck ?? 0,
    side: opts.side || 'left',
    x: opts.x ?? SPINE_CX,
    y: opts.y ?? deckFloorY(opts.deck ?? 0),
    dir: opts.dir ?? 1,
    targetX: opts.targetX ?? opts.x ?? SPINE_CX,
    targetDeck: opts.targetDeck ?? opts.deck ?? 0,
    targetSide: opts.targetSide || opts.side || 'left',
    mode: opts.mode || 'idle', // idle | walk | to_elev | wait_elev | ride_elev | fetch_top | work | nap | float_sphere | eva_patrol | eva_fetch | eva_return
    carry: null, // null | 'energy' | 'steel'
    timer: 0.6 + rng() * 1.6,
    anim: rng() * 10,
    expr: 'dot', // dot | happy | focus | shock | sleep
    tetherAnchorX: 118,
    tetherAnchorY: 164,
    fetchTargetId: null,
  };
}

export function createInitialState(seed = 2026) {
  const rng = makeRng(seed);
  // Keep all outer room edges inside x = [40..320] so outer clearance lanes [0..38] & [322..354] stay clean!
  const decks = [
    {
      index: 0,
      left:  makeRoom({ facility: 'greenhouse', shell: 'greenhouse', span: 112 }, true), // x: 42..154
      right: makeRoom({ facility: 'ramen',      shell: 'standard',   span: 112 }, true), // x: 206..318
    },
    {
      index: 1,
      left:  makeRoom({ facility: 'reactor',    shell: 'standard',   span: 98 }, true),  // x: 56..154
      right: makeRoom({ facility: 'washer',     shell: 'sphere',     span: 102 }, true), // x: 206..308
    },
    {
      index: 2,
      left:  makeRoom({ facility: 'bunk',       shell: 'standard',   span: 110 }, false), // x: 44..154
      right: null, // open cantilevered mount for drifting exotic pods!
    },
    {
      index: 3,
      left:  null,
      right: makeRoom({ facility: 'workshop',   shell: 'standard',   span: 104 }, false),
    },
    {
      index: 4,
      left:  makeRoom({ facility: 'ramen',      shell: 'standard',   span: 102 }, false),
      right: makeRoom({ facility: 'bunk',       shell: 'standard',   span: 110 }, false),
    },
    {
      index: 5,
      left:  makeRoom({ facility: 'workshop',   shell: 'standard',   span: 108 }, false),
      right: makeRoom({ facility: 'reactor',    shell: 'standard',   span: 100 }, false),
    },
  ];

  // Initial lively cast cleanly inside valid room & elevator bounds
  const cats = [
    // Tethered bulky spacesuit cat outside upper-left airlock
    createCat(rng, { isEva: true, x: 74, y: 126, mode: 'eva_patrol', fur: 'white', hat: 'helmet', personality: 'hauler' }),
    // Greenhouse gardener cat (Deck 0 left: x 42..154)
    createCat(rng, { deck: 0, side: 'left', x: 96, y: deckFloorY(0), fur: 'white', hat: 'beanie', personality: 'curious', mode: 'work' }),
    // Fish ramen chef (Deck 0 right: x 206..318)
    createCat(rng, { deck: 0, side: 'right', x: 262, y: deckFloorY(0), fur: 'cow', hat: 'chef', personality: 'foodie', mode: 'work' }),
    // Elevator hauler properly riding inside cab on Deck 1 carrying an energy block to Reactor!
    createCat(rng, { deck: 1, side: 'left', x: SPINE_CX, y: deckFloorY(1), fur: 'tabby', hat: 'beanie', personality: 'hauler', mode: 'ride_elev', targetDeck: 1, targetSide: 'left', targetX: 105 }),
    // Fixer / reactor engineer (Deck 1 left: x 56..154)
    createCat(rng, { deck: 1, side: 'left', x: 112, y: deckFloorY(1), fur: 'siamese', hat: 'hardhat', personality: 'fixer', mode: 'work' }),
    // Zero-G sphere bubble tumbler cat (strictly centered inside r=28 inner glass)
    createCat(rng, { deck: 1, side: 'right', x: 257, y: deckTopY(1) + 49, fur: 'white', hat: 'none', personality: 'curious', mode: 'float_sphere' }),
  ];
  cats[3].carry = 'energy';

  const spaceItems = [];
  for (let i = 0; i < 6; i++) {
    spaceItems.push(spawnSpaceItem(rng, 32 + i * 54, 60 + (i % 3) * 26));
  }

  const stars = [];
  for (let i = 0; i < 110; i++) {
    stars.push({
      x: Math.floor(rng() * W),
      y: Math.floor(rng() * 1400),
      size: rng() < 0.8 ? 1 : 2,
      phase: rng() * Math.PI * 2,
    });
  }

  return {
    rng,
    time: 0,
    camY: 0,
    camVy: 0,
    decks,
    cats,
    stars,
    // Tangible station stockpiles (small human-readable counts)
    energy: 3,
    steel: 2,
    reactorFuel: 0.84,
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
    spaceItems,
    spaceSpawnTimer: 1.8,
    pullLines: [],
    particles: [],
    cableSurges: [],
    driftingPod: null,
    podCooldown: 18,
    podCounter: 0,
    crisis: null,
    crisisCooldown: 32,
    nextCrisisKind: 'breach',
    notice: { text: '划太空拉货 · 点中央电梯提速 · 点暗舱通电亮灯', timer: 4.5 },
    shake: 0,
    totalLitRooms: 4,
    totalDockedPods: 0,
    adTriggers: 0,
    sfx: null,
  };
}

function spawnSpaceItem(rng, x, y) {
  const kind = rng() < 0.58 ? 'energy' : 'steel';
  const dir = x > W * 0.5 ? -1 : 1;
  return {
    id: uid('sp'),
    kind,
    x: x ?? (dir > 0 ? -14 : W + 14),
    y: y ?? (60 + rng() * 72),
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

export function showNotice(state, text, duration = 2.8) {
  state.notice = { text, timer: duration };
}

function playSfx(state, name) {
  if (state.sfx && typeof state.sfx[name] === 'function') {
    state.sfx[name]();
  }
}

function emitParticle(state, p) {
  if (state.particles.length > 220) state.particles.shift();
  state.particles.push(p);
}

function getAllLitRooms(state) {
  const out = [];
  for (const d of state.decks) {
    if (d.left && d.left.lit) out.push({ deck: d.index, side: 'left', room: d.left });
    if (d.right && d.right.lit) out.push({ deck: d.index, side: 'right', room: d.right });
  }
  return out;
}

function findNextOpenMount(state) {
  for (let i = 1; i < state.decks.length; i++) {
    const d = state.decks[i];
    if (!d.right) return { deck: i, side: 'right' };
    if (!d.left) return { deck: i, side: 'left' };
  }
  const idx = state.decks.length;
  state.decks.push({ index: idx, left: null, right: null });
  return { deck: idx, side: idx % 2 === 0 ? 'right' : 'left' };
}

function ensureDeepDarkDecks(state) {
  let deepestLit = 0;
  for (const d of state.decks) {
    if ((d.left && d.left.lit) || (d.right && d.right.lit)) deepestLit = d.index;
  }
  while (state.decks.length <= deepestLit + 3) {
    const idx = state.decks.length;
    const rng = state.rng;
    const pick = () => DARK_DECK_POOL[Math.floor(rng() * DARK_DECK_POOL.length)];
    const leaveLeft = idx % 3 === 1;
    const leaveRight = idx % 3 === 2;
    state.decks.push({
      index: idx,
      left: leaveLeft ? null : makeRoom(pick(), false),
      right: leaveRight ? null : makeRoom(pick(), false),
    });
  }
}

function buildCombinatorialPodTemplate(state) {
  const idx = state.podCounter++;
  // Rotate shell deterministically for rich silhouette variety while mixing facility & cat hat!
  const shellSpec = EXOTIC_SHELLS[idx % EXOTIC_SHELLS.length];
  const facSpec = idx < EXOTIC_SHELLS.length
    ? EXOTIC_FACILITIES[idx]
    : EXOTIC_FACILITIES[Math.floor(state.rng() * EXOTIC_FACILITIES.length)];
  const catHat = EXOTIC_HATS[(idx + Math.floor(state.rng() * 2)) % EXOTIC_HATS.length];
  const title = idx < 4
    ? ['透明气动管舱', '深空观星穹顶', '球顶猫薄荷温室', '失重泡泡球舱'][idx]
    : `${shellSpec.prefix}${facSpec.suffix}`;
  return {
    shell: shellSpec.shell,
    facility: facSpec.facility,
    span: shellSpec.span,
    title,
    shortTitle: shellSpec.shortName,
    catHat,
  };
}

export function spawnDriftingExoticPod(state, force = false) {
  // Never discard an active pod mid-reel or mid-dock!
  if (state.driftingPod) {
    if (!force || state.driftingPod.state !== 'drifting') return false;
  }
  const tpl = buildCombinatorialPodTemplate(state);
  const fromLeft = (state.podCounter % 2) === 1;
  state.driftingPod = {
    id: uid('pod'),
    x: fromLeft ? 48 : W - 48,
    y: 82, // Clean band below top HUD (y 8..48) & above EVA hover (y 148)!
    vx: fromLeft ? 15 : -15,
    template: tpl,
    state: 'drifting', // drifting | ad_sim | reeling | pushing
    adTimer: 0,
    reelT: 0,
    startX: 0,
    startY: 0,
    pushT: 0,
    targetDeck: 2,
    targetSide: 'right',
    pushCats: [],
  };
  showNotice(state, `发光漂流舱「${tpl.title}」擦肩而过！小猫拉不动`, 3.4);
  playSfx(state, 'ping');
  return true;
}

export function triggerGrappleIntercept(state) {
  const pod = state.driftingPod;
  if (!pod || pod.state !== 'drifting') return false;
  pod.state = 'ad_sim';
  pod.adTimer = 0.95;
  state.adTriggers += 1;
  showNotice(state, '超载电磁截留钩充能锁定中…', 1.3);
  playSfx(state, 'lock');
  return true;
}

export function triggerCrisis(state, forcedKind = null) {
  if (state.crisis) return false;
  const litRooms = getAllLitRooms(state);
  const kind = forcedKind || state.nextCrisisKind;
  state.nextCrisisKind = kind === 'breach' ? 'frost' : 'breach';

  if (kind === 'breach' && litRooms.length > 0) {
    const candidates = litRooms.filter((r) => r.room.facility !== 'reactor');
    const chosen = candidates.length > 0
      ? candidates[Math.floor(state.rng() * candidates.length)]
      : litRooms[0];
    const rect = getRoomRect(chosen.deck, chosen.side, chosen.room);
    const bx = chosen.room.shell === 'sphere'
      ? (chosen.side === 'left' ? rect.cx - 28 : rect.cx + 28)
      : (chosen.side === 'left' ? Math.max(46, rect.x + 10) : Math.min(W - 46, rect.x + rect.w - 10));
    const by = chosen.room.shell === 'sphere' ? rect.y + DECK_H / 2 : rect.y + 34;
    chosen.room.breach = { x: bx, y: by, progress: 0, holding: false };
    state.crisis = { kind: 'breach', timer: 20, maxTimer: 20, deck: chosen.deck, side: chosen.side };
    state.shake = 6;
    // Gently reveal breach if it happened off-screen on a deeper scrolled deck
    if (by - state.camY < 60 || by - state.camY > H - 90) {
      state.camY = Math.max(0, Math.min(getMaxCamY(state), by - H * 0.45));
    }
    for (let i = 0; i < 18; i++) {
      const a = state.rng() * Math.PI * 2;
      const spd = 25 + state.rng() * 75;
      emitParticle(state, { kind: 'spark', x: bx, y: by, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.4 + state.rng() * 0.4, maxLife: 0.8 });
    }
    showNotice(state, '微陨石擦破外墙漏气！按住破洞紧急封堵', 4.0);
    playSfx(state, 'impact');
    return true;
  }

  state.crisis = { kind: 'frost', timer: 26, maxTimer: 26, deck: -1, side: null };
  state.reactorFuel = Math.min(state.reactorFuel, 0.44);
  for (const c of state.cats) {
    if (!c.isEva && (c.mode === 'work' || c.mode === 'idle')) c.timer = Math.min(c.timer, 0.25);
  }
  showNotice(state, '背阳极寒！拉太空能源核并呼梯让小猫送进反应炉', 4.2);
  playSfx(state, 'alarm');
  return true;
}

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
  state.totalLitRooms += 1;

  state.cableSurges.push({
    y: deckTopY(1) + 28,
    targetY: deckTopY(deckIndex) + 34,
    side,
    progress: 0,
  });

  const rect = getRoomRect(deckIndex, side, room);
  const newCat = createCat(state.rng, {
    deck: deckIndex,
    side,
    x: rect.cx,
    y: room.shell === 'sphere' ? rect.y + 37 : rect.floorY,
    mode: room.shell === 'sphere' ? 'float_sphere' : 'idle',
  });
  state.cats.push(newCat);

  ensureDeepDarkDecks(state);
  showNotice(state, `接通供电！「${FACILITIES[room.facility]?.name || '新舱室'}」逐格点亮`, 2.6);
  playSfx(state, 'lightup');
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
  for (let i = 0; i < 7; i++) {
    emitParticle(state, {
      kind: 'mist',
      x: 118 + (state.rng() - 0.5) * 10,
      y: 162 + (state.rng() - 0.5) * 10,
      vx: -18 - state.rng() * 26,
      vy: -8 + (state.rng() - 0.5) * 16,
      r: 3 + state.rng() * 4,
      life: 0.55 + state.rng() * 0.25,
      maxLife: 0.8,
    });
  }
  if (state.airlock.conveyorItems.length < 7) {
    state.airlock.conveyorItems.push({ id: uid('cv'), kind, x: 302, grabbed: false });
  } else {
    if (kind === 'energy') {
      state.energy = Math.min(18, state.energy + 1);
      state.elevator.queueTop = Math.min(6, state.elevator.queueTop + 1);
    } else {
      state.steel = Math.min(18, state.steel + 1);
    }
  }
  playSfx(state, 'airlock');
}

function stepAirlockAndArm(state, dt) {
  const al = state.airlock;
  if (al.ventTimer > 0) al.ventTimer = Math.max(0, al.ventTimer - dt);

  const convSpeed = state.crisis && state.crisis.kind === 'frost' ? 42 : 24;
  for (let i = al.conveyorItems.length - 1; i >= 0; i--) {
    const it = al.conveyorItems[i];
    if (it.grabbed) continue;
    it.x -= convSpeed * dt;
    if (it.x <= 212) {
      al.conveyorItems.splice(i, 1);
      if (it.kind === 'energy') {
        // Tangible delivery: goes into station energy & top elevator chute for haulers to bring to reactor!
        state.energy = Math.min(18, state.energy + 1);
        state.elevator.queueTop = Math.min(6, state.elevator.queueTop + 1);
      } else {
        state.steel = Math.min(18, state.steel + 1);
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
  const maxItems = state.crisis && state.crisis.kind === 'frost' ? 9 : 7;
  if (state.spaceSpawnTimer <= 0 && state.spaceItems.length < maxItems) {
    state.spaceSpawnTimer = state.crisis && state.crisis.kind === 'frost' ? 1.4 : 2.5;
    const fromLeft = state.rng() < 0.55;
    state.spaceItems.push(spawnSpaceItem(state.rng, fromLeft ? -14 : W + 14, 60 + state.rng() * 72));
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
      if (it.y < 58) { it.y = 58; it.vy = Math.abs(it.vy); }
      if (it.y > 134) { it.y = 134; it.vy = -Math.abs(it.vy); }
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

function stepDriftingPod(state, dt) {
  if (!state.driftingPod) {
    state.podCooldown -= dt;
    if (state.podCooldown <= 0) {
      state.podCooldown = 36;
      spawnDriftingExoticPod(state);
    }
    return;
  }

  const pod = state.driftingPod;
  if (pod.state === 'drifting') {
    pod.x += pod.vx * dt;
    pod.y = 82 + Math.sin(state.time * 1.4) * 3.5;
    if ((pod.vx > 0 && pod.x > W + 64) || (pod.vx < 0 && pod.x < -64)) {
      state.driftingPod = null;
      state.podCooldown = 32;
      showNotice(state, '发光漂流舱顺惯性飘入深空了…', 2.2);
    }
  } else if (pod.state === 'ad_sim') {
    pod.adTimer -= dt;
    pod.x += pod.vx * 0.2 * dt;
    // Gently pan camera UP if user was scrolled down so they clearly see crane interception!
    if (state.camY > 40) {
      state.camY = Math.max(0, state.camY - 220 * dt);
    }
    if (pod.adTimer <= 0) {
      // Lock mount slot ONCE right here (never re-evaluate per frame!)
      const mount = findNextOpenMount(state);
      pod.targetDeck = mount.deck;
      pod.targetSide = mount.side;
      pod.state = 'reeling';
      pod.reelT = 0;
      pod.startX = pod.x;
      pod.startY = pod.y;
      state.shake = 5;
      playSfx(state, 'clank');
      showNotice(state, '电磁钢索锁紧！宇航猫小队出舱推舱对接', 3.2);
    }
  } else if (pod.state === 'reeling') {
    pod.reelT = Math.min(1, pod.reelT + dt * 1.2);
    const ease = 1 - Math.pow(1 - pod.reelT, 3);
    // Stage in outer-space clear lane outside all room walls (Deck 0..N walls lie in [42..318], scrollbar at 356)
    const dockStageX = pod.targetSide === 'right' ? 335 : 25;
    const dockStageY = 122;
    pod.x = pod.startX + (dockStageX - pod.startX) * ease;
    pod.y = pod.startY + (dockStageY - pod.startY) * ease;

    if (state.camY > 30) {
      state.camY = Math.max(0, state.camY - 180 * dt);
    }

    if (state.rng() < 0.45) {
      emitParticle(state, {
        kind: 'spark',
        x: pod.x + (state.rng() - 0.5) * 16,
        y: pod.y - 8,
        vx: (state.rng() - 0.5) * 45,
        vy: -20 - state.rng() * 35,
        life: 0.35,
        maxLife: 0.35,
      });
    }

    if (pod.reelT >= 1) {
      pod.state = 'pushing';
      pod.pushT = 0;
      pod.startX = pod.x;
      pod.startY = pod.y;
      // 3 compact spacesuit pusher cats clustered neatly on top of the pod (staying inside canvas!)
      pod.pushCats = [
        { ox: -13, oy: -20, phase: 0 },
        { ox: 0,   oy: -24, phase: 2.1 },
        { ox: 13,  oy: -19, phase: 4.2 },
      ];
    }
  } else if (pod.state === 'pushing') {
    pod.pushT = Math.min(1, pod.pushT + dt * 0.45);
    const dummyRoom = { span: pod.template.span };
    const targetRect = getRoomRect(pod.targetDeck, pod.targetSide, dummyRoom);
    const destX = targetRect.cx;
    const destY = targetRect.y + DECK_H / 2;

    if (pod.pushT < 0.72) {
      const sub = pod.pushT / 0.72;
      const se = sub * sub * (3 - 2 * sub);
      pod.x = pod.startX;
      pod.y = pod.startY + (destY - pod.startY) * se;
    } else {
      const sub = (pod.pushT - 0.72) / 0.28;
      const se = 1 - Math.pow(1 - sub, 3);
      pod.x = pod.startX + (destX - pod.startX) * se;
      pod.y = destY;
    }

    // Smoothly track pod vertically both down & up
    const viewY = pod.y - state.camY;
    if (viewY > H - 150) {
      state.camY = Math.min(getMaxCamY(state), state.camY + 130 * dt);
    } else if (viewY < 100 && state.camY > 0) {
      state.camY = Math.max(0, state.camY - 130 * dt);
    }

    if (pod.pushT >= 1) {
      const d = state.decks[pod.targetDeck];
      const newRoom = makeRoom({
        facility: pod.template.facility,
        shell: pod.template.shell,
        span: pod.template.span,
        exotic: true,
      }, true);
      newRoom.lightAnim = 0.01;
      newRoom.powerPulse = 1;
      d[pod.targetSide] = newRoom;
      state.totalLitRooms += 1;
      state.totalDockedPods += 1;
      state.shake = 7;

      const collarX = pod.targetSide === 'right' ? SPINE_RIGHT : SPINE_X;
      for (let i = 0; i < 20; i++) {
        const a = state.rng() * Math.PI * 2;
        const spd = 25 + state.rng() * 75;
        emitParticle(state, { kind: 'spark', x: collarX, y: destY, vx: Math.cos(a) * spd, vy: Math.sin(a) * spd, life: 0.45, maxLife: 0.45 });
      }
      state.cableSurges.push({
        y: deckTopY(1) + 28,
        targetY: destY,
        side: pod.targetSide,
        progress: 0,
      });

      state.cats.push(createCat(state.rng, {
        deck: pod.targetDeck,
        side: pod.targetSide,
        x: destX,
        y: pod.template.shell === 'sphere' ? destY : deckFloorY(pod.targetDeck),
        hat: pod.template.catHat,
        fur: 'white',
        personality: 'curious',
        mode: pod.template.shell === 'sphere' ? 'float_sphere' : 'idle',
      }));

      ensureDeepDarkDecks(state);
      showNotice(state, `焊接完成！「${pod.template.title}」已并入中央脊柱`, 3.2);
      playSfx(state, 'lightup');
      state.driftingPod = null;
      state.podCooldown = 36;
    }
  }
}

function stepCrisis(state, dt) {
  if (!state.crisis) {
    state.crisisCooldown -= dt;
    if (state.crisisCooldown <= 0) {
      state.crisisCooldown = 46;
      triggerCrisis(state);
    }
    for (const d of state.decks) {
      for (const s of ['left', 'right']) {
        if (d[s] && d[s].frost > 0) d[s].frost = Math.max(0, d[s].frost - dt * 0.35);
      }
    }
    state.reactorFuel = Math.min(1, state.reactorFuel + dt * 0.015);
    return;
  }

  const cr = state.crisis;
  cr.timer -= dt;

  if (cr.kind === 'breach') {
    const d = state.decks[cr.deck];
    const room = d && d[cr.side];
    if (!room || !room.breach) {
      state.crisis = null;
      return;
    }
    const br = room.breach;
    if (state.rng() < 0.65) {
      const dir = cr.side === 'left' ? -1 : 1;
      emitParticle(state, {
        kind: 'mist',
        x: br.x,
        y: br.y + (state.rng() - 0.5) * 6,
        vx: dir * (48 + state.rng() * 55),
        vy: (state.rng() - 0.5) * 26,
        r: 2 + state.rng() * 3.5,
        life: 0.45,
        maxLife: 0.45,
      });
    }
    if (br.holding) {
      // Holding to seal: steel plate acts as real weld-patch booster (faster seal!)
      const weldRate = state.steel > 0 ? 1.15 : 0.85;
      br.progress += dt * weldRate;
      if (state.rng() < 0.5) {
        emitParticle(state, { kind: 'spark', x: br.x, y: br.y, vx: (state.rng() - 0.5) * 40, vy: -20 - state.rng() * 30, life: 0.3, maxLife: 0.3 });
      }
    }
    // Fixer cats on the SAME side can stabilize up to 45%, but NEVER auto-win without player hold!
    if (br.progress < 0.45) {
      for (const c of state.cats) {
        if (!c.isEva && c.personality === 'fixer' && c.deck === cr.deck && c.side === cr.side && Math.abs(c.x - br.x) < 34) {
          br.progress = Math.min(0.45, br.progress + dt * 0.05);
        }
      }
    }
    if (br.progress >= 1) {
      if (state.steel > 0) state.steel -= 1; // Tangible steel weld patch consumed!
      room.breach = null;
      room.powerPulse = 1;
      state.crisis = null;
      state.crisisCooldown = 44;
      showNotice(state, '破洞已焊死！舱室气压与灯光恢复正常', 2.6);
      playSfx(state, 'lightup');
    } else if (cr.timer <= 0) {
      // Genuine consequence (no fake victory, never soft-locks!): room loses power & goes dormant
      room.breach = null;
      room.lit = false;
      room.lightAnim = 0;
      state.totalLitRooms = Math.max(1, state.totalLitRooms - 1);
      state.crisis = null;
      state.crisisCooldown = 40;
      showNotice(state, '气压失守！该舱紧急断电保主站，需重新通电', 3.4);
      playSfx(state, 'bump');
    }
  } else if (cr.kind === 'frost') {
    state.reactorFuel = Math.max(0.08, state.reactorFuel - dt * 0.022);
    const frostTarget = 1 - state.reactorFuel;
    for (const d of state.decks) {
      for (const s of ['left', 'right']) {
        if (d[s] && d[s].lit) {
          d[s].frost += (frostTarget - d[s].frost) * Math.min(1, dt * 1.4);
        }
      }
    }
    if (state.reactorFuel >= 0.9) {
      state.crisis = null;
      state.crisisCooldown = 46;
      showNotice(state, '炉火烧旺！成功顶住深空背阳极寒', 2.8);
      playSfx(state, 'lightup');
    } else if (cr.timer <= 0) {
      // Genuine consequence: deepest non-reactor lit room shuts down to protect core!
      const lit = getAllLitRooms(state).filter((r) => r.room.facility !== 'reactor');
      if (lit.length > 2) {
        const victim = lit[lit.length - 1];
        victim.room.lit = false;
        victim.room.lightAnim = 0;
        victim.room.frost = 0;
        state.totalLitRooms = Math.max(1, state.totalLitRooms - 1);
      }
      state.reactorFuel = 0.48;
      state.crisis = null;
      state.crisisCooldown = 42;
      showNotice(state, '炉温不足！底层一间舱室被迫断电过冬', 3.4);
      playSfx(state, 'bump');
    }
  }
}

function getCabCatX(slotIndex) {
  // Strictly inside cab interior [161..199] with ±8.2px head radius -> center inside [171..189]
  const offsets = [0, -7, 7, -3];
  return SPINE_CX + offsets[slotIndex % offsets.length];
}

function stepElevator(state, dt) {
  const el = state.elevator;
  if (el.turboTimer > 0) el.turboTimer = Math.max(0, el.turboTimer - dt);

  const targetY = deckFloorY(el.targetDeck);
  const dy = targetY - el.y;
  const speed = el.turboTimer > 0 ? 195 : 70;

  if (Math.abs(dy) <= speed * dt + 1) {
    el.y = targetY;
    el.doorOpen = Math.min(1, el.doorOpen + dt * 5);

    // Let riding cats disembark cleanly onto their destination floor
    for (const c of state.cats) {
      if (c.mode === 'ride_elev' && c.targetDeck === el.targetDeck) {
        c.deck = el.targetDeck;
        c.y = targetY;
        c.side = c.targetSide;
        c.x = c.targetSide === 'left' ? SPINE_X - 16 : SPINE_RIGHT + 16;
        c.mode = 'walk';
      }
    }

    // Board waiting cats on this floor
    let riders = state.cats.filter((c) => c.mode === 'ride_elev').length;
    for (const c of state.cats) {
      if (c.mode === 'wait_elev' && c.deck === el.targetDeck && riders < 4) {
        // If same-deck cross-side travel, walk through cab smoothly!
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
      } else if (el.turboTimer <= 0 && state.rng() < dt * 0.45) {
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
  // Never walk across open elevator shaft! If changing deck OR changing side, route via elevator!
  if (cat.deck !== destDeck || cat.side !== destSide) {
    cat.mode = 'to_elev';
  } else {
    cat.mode = 'walk';
  }
}

function pickNextCatGoal(state, cat) {
  const lit = getAllLitRooms(state);
  if (lit.length === 0) return;

  // 1) Hull breach repair priority
  if (state.crisis && state.crisis.kind === 'breach' && (cat.personality === 'fixer' || state.rng() < 0.45)) {
    const d = state.decks[state.crisis.deck];
    const rm = d && d[state.crisis.side];
    if (rm && rm.breach) {
      const rngX = getSafeRoomXRange(state.crisis.deck, state.crisis.side, rm);
      const tx = Math.max(rngX.minX, Math.min(rngX.maxX, rm.breach.x));
      sendCatToRoom(state, cat, state.crisis.deck, state.crisis.side, tx);
      return;
    }
  }

  // 2) Real physical hauler fetch: haulers (and any idle indoor cat during frost!) go to Deck 0 right chute FIRST!
  const isFrostEmergency = state.crisis && state.crisis.kind === 'frost';
  if ((cat.personality === 'hauler' || isFrostEmergency) && !cat.carry && state.elevator.queueTop > 0) {
    cat.targetDeck = 0;
    cat.targetSide = 'right';
    cat.targetX = SPINE_RIGHT + 18;
    cat.mode = (cat.deck !== 0 || cat.side !== 'right') ? 'to_elev' : 'fetch_top';
    return;
  }

  // 3) If hauler already carries an energy block, deliver it straight to the Reactor!
  if (cat.carry === 'energy') {
    const reactor = lit.find((r) => r.room.facility === 'reactor') || lit[0];
    const rngX = getSafeRoomXRange(reactor.deck, reactor.side, reactor.room);
    sendCatToRoom(state, cat, reactor.deck, reactor.side, (rngX.minX + rngX.maxX) * 0.5);
    return;
  }

  // 4) Personality-based room preference
  let preferred = lit;
  if (cat.personality === 'foodie') {
    const ramens = lit.filter((r) => r.room.facility === 'ramen');
    if (ramens.length > 0 && state.rng() < 0.72) preferred = ramens;
  } else if (cat.personality === 'boxer') {
    const bunks = lit.filter((r) => r.room.facility === 'bunk');
    if (bunks.length > 0 && state.rng() < 0.75) preferred = bunks;
  } else if (cat.personality === 'curious') {
    const fun = lit.filter((r) => r.room.shell === 'sphere' || r.room.shell === 'greenhouse' || r.room.shell === 'dome' || r.room.shell === 'tube_pod');
    if (fun.length > 0 && state.rng() < 0.65) preferred = fun;
  }

  const pick = preferred[Math.floor(state.rng() * preferred.length)];
  const rngX = getSafeRoomXRange(pick.deck, pick.side, pick.room);
  const tx = rngX.minX + state.rng() * Math.max(4, rngX.maxX - rngX.minX);
  sendCatToRoom(state, cat, pick.deck, pick.side, tx);
}

function stepCats(state, dt) {
  for (const cat of state.cats) {
    cat.anim += dt;

    // 1) Tethered Spacesuit Cat outside in deep space
    if (cat.isEva) {
      if (state.driftingPod && state.driftingPod.state === 'drifting') {
        // Release any previously claimed item so it doesn't freeze in mid-air!
        if (cat.fetchTargetId) {
          const old = state.spaceItems.find((s) => s.id === cat.fetchTargetId);
          if (old && old.claimedBy === cat.id) old.claimedBy = null;
          cat.fetchTargetId = null;
          cat.mode = 'eva_patrol';
        }
        const tx = Math.max(38, Math.min(130, state.driftingPod.x));
        const ty = 148 + Math.sin(cat.anim * 2.5) * 2.5; // strictly below drifting pod halo (bottom ~115)!
        cat.x += (tx - cat.x) * Math.min(1, dt * 1.5);
        cat.y += (ty - cat.y) * Math.min(1, dt * 1.5);
        cat.dir = state.driftingPod.x >= cat.x ? 1 : -1;
        cat.expr = 'shock';
        continue;
      }

      cat.expr = 'dot';
      if (cat.mode === 'eva_return') {
        const dx = 116 - cat.x;
        const dy = 158 - cat.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 10) {
          if (cat.carry) {
            deliverToAirlock(state, cat.carry);
            cat.carry = null;
          }
          cat.mode = 'eva_patrol';
          cat.fetchTargetId = null;
        } else {
          const spd = 28;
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
          const dy = target.y - cat.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 14) {
            cat.carry = target.kind;
            const idx = state.spaceItems.indexOf(target);
            if (idx >= 0) state.spaceItems.splice(idx, 1);
            cat.mode = 'eva_return';
          } else {
            const spd = 34;
            cat.x += (dx / dist) * spd * dt;
            cat.y += (dy / dist) * spd * dt;
            cat.dir = dx >= 0 ? 1 : -1;
          }
        }
      } else {
        const px = 66 + Math.sin(cat.anim * 0.7) * 22;
        const py = 118 + Math.cos(cat.anim * 0.9) * 14;
        cat.x += (px - cat.x) * Math.min(1, dt * 1.8);
        cat.y += (py - cat.y) * Math.min(1, dt * 1.8);
        cat.dir = Math.cos(cat.anim * 0.7) >= 0 ? 1 : -1;

        const nearby = state.spaceItems.find((s) => !s.pulled && !s.claimedBy && s.x < 170 && s.y < 145);
        if (nearby) {
          nearby.claimedBy = cat.id;
          cat.fetchTargetId = nearby.id;
          cat.mode = 'eva_fetch';
        }
      }
      continue;
    }

    const curDeck = state.decks[cat.deck];
    const curRoom = curDeck && curDeck[cat.side];

    // If the room a cat is in lost power, relocate it gently to nearest lit room
    if (curRoom && !curRoom.lit && cat.mode !== 'to_elev' && cat.mode !== 'wait_elev' && cat.mode !== 'ride_elev') {
      pickNextCatGoal(state, cat);
    }

    // Real physical breach air-suction wakes sleeping/waiting cats (prevents wait_elev teleport!) & pulls toward breach!
    if (curRoom && curRoom.breach && cat.mode !== 'ride_elev') {
      const br = curRoom.breach;
      if (cat.mode === 'nap' || cat.mode === 'float_sphere' || cat.mode === 'wait_elev' || cat.mode === 'to_elev') {
        cat.mode = 'idle';
      }
      const dx = br.x - cat.x;
      const targetY = curRoom.shell === 'sphere' ? br.y + 12 : deckFloorY(cat.deck);
      const dy = targetY - cat.y;
      if (Math.abs(dx) > 12) cat.x += Math.sign(dx) * 32 * dt;
      cat.y += dy * Math.min(1, dt * 4);
      cat.expr = 'shock';
      continue;
    } else if (cat.expr === 'shock') {
      cat.expr = 'dot';
    }

    // Zero-G Sphere Washer tumbling cat (feet anchored at cy+12 so head+hat stay strictly inside r=28 glass!)
    if (cat.mode === 'float_sphere') {
      if (!curRoom || curRoom.shell !== 'sphere' || !curRoom.lit) {
        cat.y = deckFloorY(cat.deck);
        cat.mode = 'idle';
        continue;
      }
      const rect = getRoomRect(cat.deck, cat.side, curRoom);
      cat.x = rect.cx + Math.cos(cat.anim * 1.1) * 8;
      cat.y = rect.y + DECK_H / 2 + 12 + Math.sin(cat.anim * 1.6) * 3.5;
      cat.expr = 'happy';
      if (state.rng() < dt * 0.08) {
        cat.y = deckFloorY(cat.deck);
        pickNextCatGoal(state, cat);
      }
      continue;
    }

    const walkSpd = cat.personality === 'hauler' ? 44 : 34;

    if (cat.mode === 'to_elev') {
      // Safe inside-room wait position (16px inside room so ±8px cat head NEVER overlaps bulkhead wall!)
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

      // Immediately enter sphere float as soon as cat crosses into sphere collar!
      if (curRoom && curRoom.shell === 'sphere' && cat.deck === cat.targetDeck && cat.side === cat.targetSide && Math.abs(dx) <= 22) {
        cat.mode = 'float_sphere';
        continue;
      }

      if (Math.abs(dx) <= 3) {
        cat.x = cat.targetX;

        // Physically grab queued energy cube ONLY at Deck 0 Right airlock chute!
        const isFrostNow = state.crisis && state.crisis.kind === 'frost';
        if ((cat.personality === 'hauler' || isFrostNow) && !cat.carry && cat.deck === 0 && cat.side === 'right' && state.elevator.queueTop > 0) {
          state.elevator.queueTop -= 1;
          cat.carry = 'energy';
          pickNextCatGoal(state, cat);
          continue;
        }

        // Deliver carried energy cube ONLY into a Reactor room!
        if (cat.carry === 'energy' && curRoom && curRoom.facility === 'reactor') {
          cat.carry = null;
          state.reactorFuel = Math.min(1, state.reactorFuel + 0.34);
          curRoom.powerPulse = 0.9;
          for (let k = 0; k < 6; k++) {
            emitParticle(state, { kind: 'spark', x: cat.x, y: cat.y - 12, vx: (state.rng() - 0.5) * 34, vy: -18 - state.rng() * 24, life: 0.35, maxLife: 0.35 });
          }
          // Skip idle delay if frost crisis or more cubes wait at top chute!
          if (state.elevator.queueTop > 0) {
            pickNextCatGoal(state, cat);
            continue;
          }
        }

        if (curRoom && curRoom.shell === 'sphere') {
          cat.mode = 'float_sphere';
        } else if (curRoom && curRoom.facility === 'bunk' && (cat.personality === 'boxer' || state.rng() < 0.5)) {
          cat.mode = 'nap';
          cat.expr = 'sleep';
          cat.timer = 3.5 + state.rng() * 3.0;
        } else {
          cat.mode = 'work';
          cat.expr = curRoom && curRoom.facility === 'ramen' ? 'happy' : 'dot';
          cat.timer = 2.4 + state.rng() * 2.8;
        }
      } else {
        cat.dir = dx >= 0 ? 1 : -1;
        cat.x += Math.sign(dx) * walkSpd * dt;
      }
    } else {
      cat.y = deckFloorY(cat.deck);
      // Hard invariant: stationary indoor cats can NEVER stand inside central elevator shaft!
      if (cat.x > SPINE_X - 12 && cat.x < SPINE_RIGHT + 12) {
        cat.x = cat.side === 'left' ? SPINE_X - 18 : SPINE_RIGHT + 18;
      }
      cat.timer -= dt;
      if (cat.timer <= 0) {
        cat.expr = 'dot';
        pickNextCatGoal(state, cat);
      }
    }
  }
}

function stepRoomsAndParticles(state, dt) {
  for (const d of state.decks) {
    for (const side of ['left', 'right']) {
      const rm = d[side];
      if (!rm) continue;
      if (rm.lit && rm.lightAnim < 1) {
        rm.lightAnim = Math.min(1, rm.lightAnim + dt * 1.65);
      }
      if (rm.powerPulse > 0) {
        rm.powerPulse = Math.max(0, rm.powerPulse - dt * 1.4);
      }
      if (rm.lit && rm.lightAnim >= 0.9 && !rm.breach) {
        const rect = getRoomRect(d.index, side, rm);
        if (rm.facility === 'ramen' && state.rng() < dt * 1.2) {
          emitParticle(state, { kind: 'aroma', x: rect.cx + (state.rng() - 0.5) * 38, y: rect.floorY - 18, vx: (state.rng() - 0.5) * 4, vy: -12, life: 1.2, maxLife: 1.2 });
        } else if (rm.shell === 'sphere' && state.rng() < dt * 2.4) {
          emitParticle(state, { kind: 'bubble', x: rect.cx + (state.rng() - 0.5) * 28, y: rect.y + 42 + (state.rng() - 0.5) * 14, vx: (state.rng() - 0.5) * 8, vy: -10 - state.rng() * 8, r: 2 + state.rng() * 2.5, life: 1.1, maxLife: 1.1 });
        }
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
  stepDriftingPod(state, cdt);
  stepCrisis(state, cdt);
  stepElevator(state, cdt);
  stepCats(state, cdt);
  stepRoomsAndParticles(state, cdt);
}
