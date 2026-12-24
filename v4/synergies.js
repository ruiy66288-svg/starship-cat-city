// @ts-check
// Starship Cat City v4 — Adjacency Synergies (9 intuitive neighbor combinations)
// Zero punishment for non-adjacent layouts; first-time discovery awards a Cat Egg celebration.

export const SYNERGIES = [
  {
    id: 'reactor_ramen',
    pair: ['reactor', 'ramen'],
    name: '炭烤鱼拉面',
    effect: 'steam_pipe',
    shortDesc: '过载能源+1 · 产速+25%',
    bonuses: { rushEnergyBonus: 1, passiveSpeedMult: 1.25 },
  },
  {
    id: 'reactor_workshop',
    pair: ['reactor', 'workshop'],
    name: '高压焊炉',
    effect: 'spark_arc',
    shortDesc: '过载风险-10%',
    bonuses: { rushRiskDelta: -0.10 },
  },
  {
    id: 'greenhouse_ramen',
    pair: ['greenhouse', 'ramen'],
    name: '薄荷鲜鱼汤',
    effect: 'mint_leaves',
    shortDesc: '过载零件+1 · 产速+20%',
    bonuses: { rushPartsBonus: 1, passiveSpeedMult: 1.20 },
  },
  {
    id: 'greenhouse_washer',
    pair: ['greenhouse', 'washer'],
    name: '薄荷泡泡SPA',
    effect: 'bubble_spa',
    shortDesc: '风险-6% · 冷却+45%',
    bonuses: { rushRiskDelta: -0.06, rushCooldownMult: 1.45 },
  },
  {
    id: 'bunk_ramen',
    pair: ['bunk', 'ramen'],
    name: '深夜食堂',
    effect: 'warm_glow',
    shortDesc: '双舱产速+30%',
    bonuses: { passiveSpeedMult: 1.30 },
  },
  {
    id: 'bunk_workshop',
    pair: ['bunk', 'workshop'],
    name: 'DIY纸箱堡',
    effect: 'warm_glow',
    shortDesc: '风险-8% · 过载零件+1',
    bonuses: { rushRiskDelta: -0.08, rushPartsBonus: 1 },
  },
  {
    id: 'radar_workshop',
    pair: ['radar', 'workshop'],
    name: '深空雷达阵',
    effect: 'radar_beam',
    shortDesc: '拾荒+15% · 过载零件+1',
    bonuses: { evaSpeedBonus: 0.15, rushPartsBonus: 1 },
  },
  {
    id: 'tube_lab_reactor',
    pair: ['tube_lab', 'reactor'],
    name: '超导气动管',
    effect: 'pneumatic_tube',
    shortDesc: '过载能源+1 · 电梯+35%',
    bonuses: { rushEnergyBonus: 1, elevatorSpeedBonus: 0.35 },
  },
  {
    id: 'greenhouse_bunk',
    pair: ['greenhouse', 'bunk'],
    name: '暖阳午睡间',
    effect: 'mint_leaves',
    shortDesc: '风险-7% · 冷却+35%',
    bonuses: { rushRiskDelta: -0.07, rushCooldownMult: 1.35 },
  },
];

export const SYNERGY_BY_ID = Object.fromEntries(SYNERGIES.map((s) => [s.id, s]));

/**
 * Find synergy definition matching two facility IDs (order-independent).
 * @param {string} facA
 * @param {string} facB
 */
export function findSynergyDef(facA, facB) {
  if (!facA || !facB || facA === facB) return null;
  for (const def of SYNERGIES) {
    const [p0, p1] = def.pair;
    if ((p0 === facA && p1 === facB) || (p0 === facB && p1 === facA)) {
      return def;
    }
  }
  return null;
}

/**
 * Scan all lit rooms across decks and return active adjacency synergy links.
 * Adjacent = same deck (left <-> right) OR same side vertical (deck <-> deck + 1).
 * @param {Array<{index: number, left: any, right: any}>} decks
 */
export function detectActiveSynergies(decks) {
  const active = [];
  if (!Array.isArray(decks)) return active;

  for (let i = 0; i < decks.length; i++) {
    const d = decks[i];
    if (!d) continue;

    // 1) Horizontal neighbor (same deck: left <-> right across spine)
    if (d.left && d.left.lit && d.right && d.right.lit) {
      const def = findSynergyDef(d.left.facility, d.right.facility);
      if (def) {
        active.push({
          id: def.id,
          name: def.name,
          effect: def.effect,
          shortDesc: def.shortDesc,
          bonuses: def.bonuses,
          orientation: 'horizontal',
          a: { deck: d.index, side: 'left', roomId: d.left.id, facility: d.left.facility },
          b: { deck: d.index, side: 'right', roomId: d.right.id, facility: d.right.facility },
        });
      }
    }

    // 2) Vertical neighbor (same side: deck i <-> deck i + 1)
    const next = decks[i + 1];
    if (next) {
      for (const side of /** @type {const} */ (['left', 'right'])) {
        const topRm = d[side];
        const botRm = next[side];
        if (topRm && topRm.lit && botRm && botRm.lit) {
          const def = findSynergyDef(topRm.facility, botRm.facility);
          if (def) {
            active.push({
              id: def.id,
              name: def.name,
              effect: def.effect,
              shortDesc: def.shortDesc,
              bonuses: def.bonuses,
              orientation: 'vertical',
              a: { deck: d.index, side, roomId: topRm.id, facility: topRm.facility },
              b: { deck: next.index, side, roomId: botRm.id, facility: botRm.facility },
            });
          }
        }
      }
    }
  }

  return active;
}

/**
 * Preview active synergies if two standard base rooms were swapped (non-mutating).
 * Useful for Wrench/Renovation Mode visual preview lines.
 * @param {Array<{index: number, left: any, right: any}>} decks
 * @param {{deck: number, side: 'left'|'right'}} slotA
 * @param {{deck: number, side: 'left'|'right'}} slotB
 */
export function previewSwapSynergies(decks, slotA, slotB) {
  if (!slotA || !slotB) return detectActiveSynergies(decks);
  const copy = decks.map((d) => ({ index: d.index, left: d.left, right: d.right }));
  const dA = copy[slotA.deck];
  const dB = copy[slotB.deck];
  if (!dA || !dB) return detectActiveSynergies(decks);
  const tmp = dA[slotA.side];
  dA[slotA.side] = dB[slotB.side];
  dB[slotB.side] = tmp;
  return detectActiveSynergies(copy);
}

/**
 * Aggregate active synergy bonuses affecting a specific room.
 * @param {Array<any>} activeSynergies
 * @param {string} roomId
 */
export function getRoomSynergyBonuses(activeSynergies, roomId) {
  let rushRiskDelta = 0;
  let rushEnergyBonus = 0;
  let rushPartsBonus = 0;
  let passiveSpeedMult = 1;
  let rushCooldownMult = 1;
  const names = [];
  const seenIds = new Set();

  if (!Array.isArray(activeSynergies) || !roomId) {
    return { rushRiskDelta, rushEnergyBonus, rushPartsBonus, passiveSpeedMult, rushCooldownMult, names };
  }

  for (const link of activeSynergies) {
    if (link.a.roomId !== roomId && link.b.roomId !== roomId) continue;
    if (seenIds.has(link.id)) continue;
    seenIds.add(link.id);
    names.push(link.name);
    const b = link.bonuses || {};
    if (b.rushRiskDelta) rushRiskDelta += b.rushRiskDelta;
    if (b.rushEnergyBonus) rushEnergyBonus += b.rushEnergyBonus;
    if (b.rushPartsBonus) rushPartsBonus += b.rushPartsBonus;
    if (b.passiveSpeedMult) passiveSpeedMult *= b.passiveSpeedMult;
    if (b.rushCooldownMult) rushCooldownMult *= b.rushCooldownMult;
  }

  return { rushRiskDelta, rushEnergyBonus, rushPartsBonus, passiveSpeedMult, rushCooldownMult, names };
}

/**
 * Aggregate station-wide bonuses (e.g., EVA speed, elevator speed).
 * @param {Array<any>} activeSynergies
 */
export function getStationSynergyBonuses(activeSynergies) {
  let evaSpeedBonus = 0;
  let elevatorSpeedBonus = 0;
  const seenIds = new Set();

  if (Array.isArray(activeSynergies)) {
    for (const link of activeSynergies) {
      if (seenIds.has(link.id)) continue;
      seenIds.add(link.id);
      const b = link.bonuses || {};
      if (b.evaSpeedBonus) evaSpeedBonus += b.evaSpeedBonus;
      if (b.elevatorSpeedBonus) elevatorSpeedBonus += b.elevatorSpeedBonus;
    }
  }

  return { evaSpeedBonus, elevatorSpeedBonus };
}

/**
 * Recompute active synergies on state and report first-time discoveries.
 * @param {any} state
 * @param {((link: any) => void) | null} [onFirstDiscovery]
 * @param {boolean} [silent] - if true, records discoveries without invoking callback (used at frame 0 init)
 */
export function recomputeSynergies(state, onFirstDiscovery = null, silent = false) {
  const active = detectActiveSynergies(state.decks);
  state.activeSynergies = active;
  if (!Array.isArray(state.discoveredSynergies)) {
    state.discoveredSynergies = [];
  }

  const newlyDiscovered = [];
  for (const link of active) {
    if (!state.discoveredSynergies.includes(link.id)) {
      state.discoveredSynergies.push(link.id);
      newlyDiscovered.push(link);
      if (!silent && typeof onFirstDiscovery === 'function') {
        onFirstDiscovery(link);
      }
    }
  }

  return { activeSynergies: active, newlyDiscovered };
}
