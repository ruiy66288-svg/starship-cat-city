// @ts-check
// Starship Cat City v4 — NB3 Transparent Cutout Asset Loader
// Loads ./assets/manifest.json and all referenced RGBA PNG cutouts cleanly with zero blank frames.
// Exposes getAsset(category, key), exact pre-aligned cat/hat anchors, and live readiness counters.

const DEFAULT_MANIFEST_URL = './assets/manifest.json';

const DEFAULT_META = {
  catFootAnchor: [0.5, 0.953125],
  catHeadTopY: 0.296875,
  hatOffsetY: 0,
  roomPadding: { x: 0, y: 0 },
  podPadding: { x: 0, y: 0 },
};

function resolveAssetUrl(relPath) {
  if (!relPath || typeof relPath !== 'string') return '';
  if (relPath.startsWith('http://') || relPath.startsWith('https://') || relPath.startsWith('data:') || relPath.startsWith('./') || relPath.startsWith('/')) {
    return relPath;
  }
  return `./${relPath}`;
}

export function createAssetsLoader(manifestUrl = DEFAULT_MANIFEST_URL) {
  /** @type {Map<string, HTMLImageElement>} */
  const images = new Map();
  /** @type {Map<string, {status: 'loading'|'loaded'|'error', url: string, width: number, height: number}>} */
  const entries = new Map();
  /** @type {Set<Function>} */
  const listeners = new Set();

  let manifest = null;
  let manifestLoaded = false;
  let manifestError = null;
  let totalCount = 0;
  let loadedCount = 0;
  let failedCount = 0;
  let ready = false;
  let readyResolvers = [];

  function notify() {
    for (const fn of listeners) {
      try { fn(api.getStatus()); } catch (_) {}
    }
    if (ready && readyResolvers.length > 0) {
      const list = readyResolvers;
      readyResolvers = [];
      for (const r of list) r(api.getStatus());
    }
  }

  function recomputeReady() {
    ready = manifestLoaded && (loadedCount + failedCount >= totalCount);
    notify();
  }

  function makeKey(category, key) {
    return `${category}:${key}`;
  }

  function normalizeCategory(category) {
    if (category === 'bodies' || category === 'cat_bodies') return 'cats.bodies';
    if (category === 'hats' || category === 'cat_hats') return 'cats.hats';
    return category;
  }

  function queueImage(category, key, pathOrObj) {
    const rawPath = typeof pathOrObj === 'string'
      ? pathOrObj
      : (pathOrObj && typeof pathOrObj.path === 'string' ? pathOrObj.path : (pathOrObj && typeof pathOrObj.src === 'string' ? pathOrObj.src : ''));
    if (!rawPath) return;

    const fullKey = makeKey(category, key);
    if (entries.has(fullKey)) return;

    const url = resolveAssetUrl(rawPath);
    totalCount += 1;
    entries.set(fullKey, { status: 'loading', url, width: 0, height: 0 });

    const img = new Image();
    img.decoding = 'async';
    img.onload = () => {
      const rec = entries.get(fullKey);
      if (rec) {
        rec.status = 'loaded';
        rec.width = img.naturalWidth || 0;
        rec.height = img.naturalHeight || 0;
      }
      loadedCount += 1;
      recomputeReady();
    };
    img.onerror = () => {
      const rec = entries.get(fullKey);
      if (rec) rec.status = 'error';
      failedCount += 1;
      recomputeReady();
    };
    img.src = url;
    images.set(fullKey, img);
  }

  function ingestCategoryMap(category, obj) {
    if (!obj || typeof obj !== 'object') return;
    for (const [k, v] of Object.entries(obj)) {
      if (k === 'anchor' || k === 'anchors' || k === 'meta' || k === 'hatOffsetY') continue;
      queueImage(category, k, v);
    }
  }

  async function start() {
    try {
      const res = await fetch(manifestUrl, { cache: 'no-cache' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      manifest = data;

      ingestCategoryMap('rooms', data.rooms);
      ingestCategoryMap('pods', data.pods);
      ingestCategoryMap('props', data.props);
      if (data.cats && typeof data.cats === 'object') {
        ingestCategoryMap('cats.bodies', data.cats.bodies);
        ingestCategoryMap('cats.hats', data.cats.hats);
      }
      manifestLoaded = true;
      recomputeReady();
    } catch (err) {
      manifestError = String(err && err.message ? err.message : err);
      manifestLoaded = true;
      recomputeReady();
    }
  }

  function getAsset(category, key) {
    if (!category || !key) return null;
    const cat = normalizeCategory(category);
    const img = images.get(makeKey(cat, key));
    if (img && img.complete && img.naturalWidth > 0) {
      return img;
    }
    return null;
  }

  function getCatFootAnchor() {
    const a = manifest && manifest.meta && Array.isArray(manifest.meta.catFootAnchor)
      ? manifest.meta.catFootAnchor
      : DEFAULT_META.catFootAnchor;
    return [
      typeof a[0] === 'number' ? a[0] : 0.5,
      typeof a[1] === 'number' ? a[1] : 0.953125,
    ];
  }

  function getHatAnchor(hatKey) {
    const meta = (manifest && manifest.meta) || {};
    const perHat = meta.hatOffsets && meta.hatOffsets[hatKey];
    const baseY = typeof meta.hatOffsetY === 'number' ? meta.hatOffsetY : DEFAULT_META.hatOffsetY;
    if (perHat && typeof perHat === 'object') {
      return {
        dx: typeof perHat.offsetX === 'number' ? perHat.offsetX : (typeof perHat.dx === 'number' ? perHat.dx : 0),
        dy: typeof perHat.offsetY === 'number' ? perHat.offsetY : (typeof perHat.dy === 'number' ? perHat.dy : baseY),
        scale: typeof perHat.scale === 'number' ? perHat.scale : 1,
      };
    }
    return { dx: 0, dy: baseY, scale: 1 };
  }

  function getRoomPadding(isPod = false) {
    const def = isPod ? DEFAULT_META.podPadding : DEFAULT_META.roomPadding;
    const meta = (manifest && manifest.meta) || {};
    const pad = isPod ? meta.podPadding : meta.roomPadding;
    if (typeof pad === 'number') return { x: pad, y: pad };
    if (pad && typeof pad === 'object') {
      return {
        x: typeof pad.x === 'number' ? pad.x : def.x,
        y: typeof pad.y === 'number' ? pad.y : def.y,
      };
    }
    return def;
  }

  const api = {
    start,
    getAsset,
    getRoomAsset(facility) { return getAsset('rooms', facility); },
    getPodAsset(shell) { return getAsset('pods', shell); },
    getPropAsset(key) { return getAsset('props', key); },
    getCatBody(furOrEva) { return getAsset('cats.bodies', furOrEva); },
    getCatHat(hat) { return getAsset('cats.hats', hat); },
    getCatFootAnchor,
    getHatAnchor,
    getRoomPadding,
    get loadedCount() { return loadedCount; },
    get totalCount() { return totalCount; },
    get failedCount() { return failedCount; },
    get ready() { return ready; },
    get manifest() { return manifest; },
    get manifestError() { return manifestError; },
    getStatus() {
      const missing = [];
      for (const [k, rec] of entries.entries()) {
        if (rec.status !== 'loaded') missing.push(`${k}(${rec.status})`);
      }
      return {
        manifestLoaded,
        manifestError,
        loadedCount,
        totalCount,
        failedCount,
        ready,
        allLoaded: ready && totalCount > 0 && failedCount === 0,
        missing,
      };
    },
    onChange(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    whenReady() {
      if (ready) return Promise.resolve(api.getStatus());
      return new Promise((resolve) => readyResolvers.push(resolve));
    },
  };

  return api;
}

export const assetsLoader = createAssetsLoader();
