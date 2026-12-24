// @ts-check
// Starship Cat City v4 — Safe localStorage Persistence
// Throttled auto-save + safe JSON try/catch so headless/incognito/Node environments never throw.

export const STORAGE_KEY = 'starship_cat_city_v4';
export const SCHEMA_VERSION = 1;

function hasLocalStorage() {
  try {
    return typeof globalThis !== 'undefined' && typeof globalThis.localStorage !== 'undefined' && globalThis.localStorage !== null;
  } catch {
    return false;
  }
}

function serializeRoom(room) {
  if (!room) return null;
  return {
    id: room.id,
    facility: room.facility,
    shell: room.shell,
    span: room.span,
    isExotic: !!room.isExotic,
    lit: !!room.lit,
    costEnergy: room.costEnergy,
    rushRisk: typeof room.rushRisk === 'number' ? room.rushRisk : 0.18,
    smokeTimer: typeof room.smokeTimer === 'number' ? room.smokeTimer : 0,
    passiveProgress: typeof room.passiveProgress === 'number' ? room.passiveProgress : 0,
  };
}

function serializeCat(cat) {
  return {
    id: cat.id,
    fur: cat.fur,
    ear: cat.ear,
    hat: cat.hat,
    trait: cat.trait,
    assignedRoomId: cat.assignedRoomId ?? null,
    isEva: !!cat.isEva,
    deck: cat.deck ?? 0,
    side: cat.side || 'left',
    x: typeof cat.x === 'number' ? cat.x : 180,
    y: typeof cat.y === 'number' ? cat.y : 251,
    dir: cat.dir || 1,
    mode: cat.mode === 'dragged' ? 'idle' : (cat.mode || 'idle'),
    carry: cat.carry || null,
    carryAmount: cat.carryAmount || 0,
  };
}

function serializeAdOffer(adOffer) {
  if (!adOffer) return null;
  return {
    id: adOffer.id,
    kind: adOffer.kind,
    x: adOffer.x,
    y: adOffer.y,
    vx: adOffer.vx,
    timer: adOffer.timer,
    maxTimer: adOffer.maxTimer,
    deck: adOffer.deck,
    side: adOffer.side,
    roomId: adOffer.roomId,
    roomName: adOffer.roomName,
    bonusEnergy: adOffer.bonusEnergy,
    bonusParts: adOffer.bonusParts,
    template: adOffer.template ? { ...adOffer.template } : null,
    title: adOffer.title,
  };
}

/**
 * Serialize and persist simulation state safely to localStorage.
 * @param {any} state
 * @returns {boolean}
 */
export function saveState(state) {
  if (!state || !hasLocalStorage()) return false;
  try {
    const payload = {
      version: SCHEMA_VERSION,
      savedAt: Date.now(),
      camY: typeof state.camY === 'number' ? state.camY : 0,
      energy: state.energy ?? 3,
      parts: state.parts ?? 0,
      steel: state.steel ?? 2,
      unlockedHats: Array.isArray(state.unlockedHats) ? [...state.unlockedHats] : [],
      discoveredSynergies: Array.isArray(state.discoveredSynergies) ? [...state.discoveredSynergies] : [],
      totalDockedPods: state.totalDockedPods ?? 0,
      podCounter: state.podCounter ?? 0,
      adTriggers: state.adTriggers ?? 0,
      rushSuccessCount: state.rushSuccessCount ?? 0,
      rushFailCount: state.rushFailCount ?? 0,
      totalSwaps: state.totalSwaps ?? 0,
      decks: (state.decks || []).map((d) => ({
        index: d.index,
        left: serializeRoom(d.left),
        right: serializeRoom(d.right),
      })),
      cats: (state.cats || []).map(serializeCat),
      eva: state.eva ? {
        stationedCatId: state.eva.stationedCatId ?? null,
        phase: state.eva.phase || 'need_assign',
        elapsed: state.eva.elapsed ?? 0,
        duration: state.eva.duration ?? 60,
        beatsDone: state.eva.beatsDone ?? 0,
        tripsCompleted: state.eva.tripsCompleted ?? 0,
        lastLootSummary: state.eva.lastLootSummary || '',
        pendingHeavy: serializeAdOffer(state.eva.pendingHeavy),
        tripsSinceExoticPod: state.eva.tripsSinceExoticPod ?? 0,
      } : null,
      adOffer: serializeAdOffer(state.adOffer),
    };
    globalThis.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

/**
 * Load previously saved simulation snapshot from localStorage.
 * Returns null if none exists, storage is unavailable, or data is invalid.
 * @returns {any | null}
 */
export function loadState() {
  if (!hasLocalStorage()) return null;
  try {
    const raw = globalThis.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || parsed.version !== SCHEMA_VERSION) return null;
    if (!Array.isArray(parsed.decks) || parsed.decks.length < 2) return null;
    if (!Array.isArray(parsed.cats)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Clear saved state safely.
 * @returns {boolean}
 */
export function clearSave() {
  if (!hasLocalStorage()) return false;
  try {
    globalThis.localStorage.removeItem(STORAGE_KEY);
    return true;
  } catch {
    return false;
  }
}
