#!/usr/bin/env node
// @ts-check
// Starship Cat City v4 — Full Live Headless Chrome QA & Visual Verification (Post-Blind-Audit Edition)
// Zero external dependencies (Node >= 22 global WebSocket + Chrome DevTools Protocol).
// ANTI-CHEAT: Drives 100% REAL mouse/pointer clicks and drags on the live Canvas & DOM.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..'); // f:\推特运营专用\starship-cat-city
const V4_DIR = path.resolve(__dirname, '..');

const DEFAULT_SHOTS_DIR = 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\f083109b-ca6f-4486-a8ee-761b9931ba73\\shots';
const CHROME_PATH = process.env.CHROME || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const VIEWPORT_W = 360;
const VIEWPORT_H = 640;
const DPR = 2;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------- static HTTP server

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function startStaticServer(rootDir, preferredPort = 8578) {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let rel = decodeURIComponent(urlPath);
      if (rel.endsWith('/')) rel += 'index.html';
      const safeRel = path.normalize(rel).replace(/^([/\\])+/, '');
      const abs = path.resolve(rootDir, safeRel);
      if (!abs.startsWith(rootDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.stat(abs, (err, st) => {
        if (err || !st.isFile()) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const ext = path.extname(abs).toLowerCase();
        res.writeHead(200, {
          'Content-Type': MIME[ext] || 'application/octet-stream',
          'Cache-Control': 'no-store',
        });
        fs.createReadStream(abs).pipe(res);
      });
    });

    server.on('error', (err) => {
      if (err.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.listen(0, '127.0.0.1');
      } else {
        reject(err);
      }
    });
    server.on('listening', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : preferredPort;
      resolve({ server, port });
    });
    server.listen(preferredPort, '127.0.0.1');
  });
}

// ---------------------------------------------------------------- CDP driver

class CDP {
  constructor(ws) {
    this.ws = ws;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
    ws.addEventListener('message', (ev) => this.#onMessage(ev));
    ws.addEventListener('close', () => {
      this.closed = true;
      for (const p of this.pending.values()) {
        p.reject(new Error(`CDP closed during ${p.method}`));
      }
      this.pending.clear();
    });
  }

  static connect(url, timeout = 10000) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(url);
      const timer = setTimeout(() => {
        try { ws.close(); } catch {}
        reject(new Error(`CDP connect timeout: ${url}`));
      }, timeout);
      ws.addEventListener('open', () => { clearTimeout(timer); resolve(new CDP(ws)); }, { once: true });
      ws.addEventListener('error', (e) => { clearTimeout(timer); reject(new Error(`CDP error: ${e.message || url}`)); }, { once: true });
    });
  }

  #onMessage(ev) {
    let msg;
    try {
      msg = JSON.parse(typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8'));
    } catch { return; }
    if (msg.id !== undefined) {
      const p = this.pending.get(msg.id);
      if (!p) return;
      this.pending.delete(msg.id);
      clearTimeout(p.timer);
      if (msg.error) p.reject(new Error(`${p.method}: ${msg.error.message}`));
      else p.resolve(msg.result);
      return;
    }
    const fns = this.listeners.get(msg.method);
    if (fns) {
      for (const fn of [...fns]) {
        try { fn(msg.params, msg.sessionId); } catch {}
      }
    }
  }

  send(method, params = {}, sessionId = undefined, timeout = 30000) {
    if (this.closed) return Promise.reject(new Error(`CDP closed (${method})`));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`${method}: timeout after ${timeout}ms`));
      }, timeout);
      this.pending.set(id, { resolve, reject, method, timer });
      this.ws.send(JSON.stringify(sessionId ? { id, method, params, sessionId } : { id, method, params }));
    });
  }

  on(method, fn) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(fn);
    return () => this.listeners.get(method)?.delete(fn);
  }

  close() { try { this.ws.close(); } catch {} }
}

async function launchChrome() {
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome not found at ${CHROME_PATH}`);
  }
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-station-v4-qa-'));
  const flags = [
    '--headless=new',
    '--remote-debugging-port=0',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-sync',
    '--disable-default-apps',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
    '--disable-renderer-backgrounding',
    '--autoplay-policy=no-user-gesture-required',
    '--mute-audio',
    '--hide-scrollbars',
    '--force-color-profile=srgb',
    `--user-data-dir=${userDataDir}`,
    `--window-size=${VIEWPORT_W},${VIEWPORT_H}`,
    'about:blank',
  ];

  const env = { ...process.env, NO_PROXY: '127.0.0.1,localhost', HTTP_PROXY: '', HTTPS_PROXY: '', http_proxy: '', https_proxy: '' };
  const proc = spawn(CHROME_PATH, flags, { stdio: ['ignore', 'ignore', 'pipe'], env });
  let stderr = '';
  proc.stderr.on('data', (d) => { stderr = (stderr + d).slice(-4000); });

  const portFile = path.join(userDataDir, 'DevToolsActivePort');
  const t0 = Date.now();
  let wsUrl = null;
  while (Date.now() - t0 < 15000) {
    if (proc.exitCode !== null) {
      throw new Error(`Chrome exited early (${proc.exitCode}): ${stderr}`);
    }
    try {
      const [port, wsPath] = fs.readFileSync(portFile, 'utf8').trim().split('\n');
      if (port && wsPath) {
        wsUrl = `ws://127.0.0.1:${port}${wsPath}`;
        break;
      }
    } catch {}
    await sleep(30);
  }
  if (!wsUrl) {
    try { proc.kill('SIGKILL'); } catch {}
    throw new Error(`Timed out waiting for DevToolsActivePort. stderr=${stderr}`);
  }

  const cdp = await CDP.connect(wsUrl);
  let target = null;
  for (let i = 0; i < 50 && !target; i++) {
    const { targetInfos } = await cdp.send('Target.getTargets');
    target = targetInfos.find((t) => t.type === 'page');
    if (!target) await sleep(30);
  }
  if (!target) {
    target = { targetId: (await cdp.send('Target.createTarget', { url: 'about:blank' })).targetId };
  }
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId: target.targetId, flatten: true });

  const consoleErrors = [];
  const consoleLogs = [];
  const pageErrors = [];
  const failedRequests = [];
  const reqMap = new Map();
  let loadWaiters = [];

  const send = (method, params = {}, timeout = 30000) => cdp.send(method, params, sessionId, timeout);
  const mine = (fn) => (params, sid) => { if (sid === sessionId) fn(params); };

  cdp.on('Runtime.consoleAPICalled', mine((p) => {
    const text = (p.args || []).map((a) => (a.value !== undefined ? String(a.value) : (a.description || a.type))).join(' ');
    consoleLogs.push({ type: p.type, text });
    if (p.type === 'error') consoleErrors.push(text);
  }));
  cdp.on('Runtime.exceptionThrown', mine((p) => {
    const d = p.exceptionDetails;
    const msg = d?.exception?.description || d?.text || 'Unknown exception';
    pageErrors.push(msg);
  }));
  cdp.on('Log.entryAdded', mine(({ entry }) => {
    if (entry.source !== 'network' && entry.level === 'error') {
      consoleErrors.push(`[browser] ${entry.text}`);
    }
  }));
  cdp.on('Network.requestWillBeSent', mine((p) => {
    reqMap.set(p.requestId, { url: p.request.url, method: p.request.method });
  }));
  cdp.on('Network.responseReceived', mine((p) => {
    if (p.response.status >= 400) {
      const r = reqMap.get(p.requestId) || { url: p.response.url, method: 'GET' };
      if (/\/favicon\.ico(\?.*)?$/.test(r.url)) return;
      failedRequests.push({ ...r, status: p.response.status });
    }
  }));
  cdp.on('Network.loadingFailed', mine((p) => {
    const r = reqMap.get(p.requestId);
    if (!r || p.canceled || /\/favicon\.ico(\?.*)?$/.test(r.url) || p.errorText === 'net::ERR_ABORTED') return;
    failedRequests.push({ ...r, error: p.errorText });
  }));
  cdp.on('Page.loadEventFired', mine(() => {
    const list = loadWaiters;
    loadWaiters = [];
    for (const fn of list) fn();
  }));

  await Promise.all([
    send('Page.enable'),
    send('Runtime.enable'),
    send('Network.enable'),
    send('Log.enable'),
  ]);
  await send('Emulation.setDeviceMetricsOverride', {
    width: VIEWPORT_W,
    height: VIEWPORT_H,
    deviceScaleFactor: DPR,
    mobile: true,
    screenWidth: VIEWPORT_W,
    screenHeight: VIEWPORT_H,
  });
  await send('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});

  async function goto(url) {
    const loaded = new Promise((res) => loadWaiters.push(res));
    await send('Page.navigate', { url });
    await Promise.race([loaded, sleep(15000)]);
  }

  async function reload() {
    const loaded = new Promise((res) => loadWaiters.push(res));
    await send('Page.reload', { ignoreCache: false });
    await Promise.race([loaded, sleep(15000)]);
  }

  async function evalJS(expression) {
    const r = await send('Runtime.evaluate', {
      expression: String(expression),
      awaitPromise: true,
      returnByValue: true,
      userGesture: true,
    });
    if (r.exceptionDetails) {
      throw new Error(`eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    }
    return r.result?.value;
  }

  async function waitFor(expr, timeoutMs = 10000, intervalMs = 60) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const v = await evalJS(expr);
      if (v) return v;
      await sleep(intervalMs);
    }
    throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
  }

  // Real pointer events in CSS px coordinates
  async function clickCss(x, y, holdMs = 45) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(holdMs);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
  }

  async function dragCss(x1, y1, x2, y2, { steps = 18, stepMs = 18, holdBeforeMoveMs = 200, holdBeforeUpMs = 60, onMidDrag = null } = {}) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: x1, y: y1, buttons: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: x1, y: y1, button: 'left', buttons: 1, clickCount: 1 });
    if (holdBeforeMoveMs > 0) await sleep(holdBeforeMoveMs);
    const midStep = Math.floor(steps * 0.55);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const x = x1 + (x2 - x1) * t;
      const y = y1 + (y2 - y1) * t;
      await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'left', buttons: 1 });
      await sleep(stepMs);
      if (i === midStep && typeof onMidDrag === 'function') {
        await onMidDrag();
      }
    }
    if (holdBeforeUpMs > 0) await sleep(holdBeforeUpMs);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: x2, y: y2, button: 'left', buttons: 0, clickCount: 1 });
  }

  async function screenToClient(sx, sy) {
    return evalJS(`window.__CAT_STATION_V4__.screenToClient(${Number(sx)}, ${Number(sy)})`);
  }

  async function worldToClient(wx, wy) {
    return evalJS(`window.__CAT_STATION_V4__.worldToClient(${Number(wx)}, ${Number(wy)})`);
  }

  async function clickScreen(sx, sy, holdMs = 45) {
    const pt = await screenToClient(sx, sy);
    await clickCss(pt.x, pt.y, holdMs);
  }

  async function clickWorld(wx, wy, holdMs = 45) {
    const pt = await worldToClient(wx, wy);
    await clickCss(pt.x, pt.y, holdMs);
  }

  async function dragWorld(wx1, wy1, wx2, wy2, opts = {}) {
    const p1 = await worldToClient(wx1, wy1);
    const p2 = await worldToClient(wx2, wy2);
    await dragCss(p1.x, p1.y, p2.x, p2.y, opts);
  }

  async function clickDom(selector) {
    const pt = await evalJS(`(() => {
      const el = document.querySelector(${JSON.stringify(selector)});
      if (!el) return null;
      const r = el.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return null;
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    if (!pt) throw new Error(`Element not visible/found: ${selector}`);
    await clickCss(pt.x, pt.y, 40);
  }

  async function shot(outFile) {
    const { data } = await send('Page.captureScreenshot', { format: 'png', captureBeyondViewport: false });
    fs.mkdirSync(path.dirname(outFile), { recursive: true });
    fs.writeFileSync(outFile, Buffer.from(data, 'base64'));
    return outFile;
  }

  async function close() {
    try { await cdp.send('Browser.close', {}, undefined, 2000); } catch {}
    cdp.close();
    try { proc.kill('SIGKILL'); } catch {}
    await sleep(150);
    try { fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 80 }); } catch {}
  }

  return {
    goto,
    reload,
    evalJS,
    waitFor,
    clickCss,
    dragCss,
    screenToClient,
    worldToClient,
    clickScreen,
    clickWorld,
    dragWorld,
    clickDom,
    shot,
    close,
    consoleErrors,
    consoleLogs,
    pageErrors,
    failedRequests,
  };
}

// ---------------------------------------------------------------- main verification runner

async function main() {
  const args = process.argv.slice(2);
  let shotsDir = DEFAULT_SHOTS_DIR;
  let portPref = 8578;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--shots-dir' && args[i + 1]) shotsDir = args[++i];
    if (args[i] === '--port' && args[i + 1]) portPref = Number(args[++i]);
  }
  fs.mkdirSync(shotsDir, { recursive: true });

  const manifestPath = path.join(V4_DIR, 'assets', 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing manifest at ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const expectedAssetCount =
    Object.keys(manifest.rooms || {}).length +
    Object.keys(manifest.pods || {}).length +
    Object.keys(manifest.props || {}).length +
    Object.keys(manifest.cats?.bodies || {}).length +
    Object.keys(manifest.cats?.hats || {}).length;
  console.log(`[qa-v4] Disk manifest lists ${expectedAssetCount} PNG assets.`);

  const { server, port } = await startStaticServer(PROJECT_ROOT, portPref);
  const url = `http://127.0.0.1:${port}/v4/`;
  console.log(`[qa-v4] Static server listening at ${url}`);

  let browser = null;
  const report = {
    url,
    checks: {},
    shots: [],
    failures: [],
  };

  const fail = (msg) => {
    report.failures.push(msg);
    console.error(`[qa-v4] FAIL: ${msg}`);
  };
  const pass = (key, detail) => {
    report.checks[key] = { ok: true, detail };
    console.log(`[qa-v4] PASS [${key}]: ${detail}`);
  };
  const recordShot = async (filename, desc) => {
    const full = path.join(shotsDir, filename);
    await browser.shot(full);
    report.shots.push({ file: full, desc });
    console.log(`[qa-v4] Shot: ${filename} — ${desc}`);
    return full;
  };

  const getSummary = () => browser.evalJS(`window.__CAT_STATION_V4__.getStateSummary()`);
  const getHits = () => browser.evalJS(`window.__CAT_STATION_V4__.getUiHitRegions()`);

  try {
    browser = await launchChrome();
    await browser.goto(url);

    // [P1-5] Verify clearing localStorage + reload produces a 100% genuine fresh boot (NO stale beforeunload re-save!)
    await browser.waitFor(`Boolean(window.__CAT_STATION_V4__)`, 10000);
    await browser.evalJS(`try { localStorage.removeItem('starship_cat_city_v4'); } catch {}`);
    await browser.reload();

    await browser.waitFor(`Boolean(window.__CAT_STATION_V4__ && window.__CAT_STATION_V4__.getAssetsStatus().ready)`, 15000);
    await sleep(350);

    // ---- CHECK 0: Assets & Canvas Render Health ----
    const assetsStatus = await browser.evalJS(`window.__CAT_STATION_V4__.getAssetsStatus()`);
    const canvasHealth = await browser.evalJS(`(() => {
      const c = document.getElementById('game');
      const ctx = c.getContext('2d');
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      let bright = 0, dark = 0, mid = 0;
      for (let i = 0; i < d.length; i += 40) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        if (lum > 200) bright++;
        else if (lum < 35) dark++;
        else mid++;
      }
      return { w: c.width, h: c.height, bright, dark, mid };
    })()`);

    if (!assetsStatus.allLoaded || assetsStatus.loadedCount !== expectedAssetCount || assetsStatus.failedCount > 0) {
      fail(`Assets incomplete: ${JSON.stringify(assetsStatus)} (expected ${expectedAssetCount})`);
    } else {
      pass('assets', `${assetsStatus.loadedCount}/${assetsStatus.totalCount} NB3 PNGs loaded (0 failed), canvas ${canvasHealth.w}x${canvasHealth.h} bright=${canvasHealth.bright} mid=${canvasHealth.mid} dark=${canvasHealth.dark}`);
    }

    // ---- CHECK 1: Fresh Boot Opening View (P1-5 exact energy === 3 & first-time notice) ----
    const s1 = await getSummary();
    const openNotice = await browser.evalJS(`window.__CAT_STATION_V4__.getState().notice?.text || ''`);
    await recordShot('01_opening.png', 'Fresh boot opening view: energy=3, spine, lit/dark rooms, NB3 cutouts');
    if (s1.totalLitRooms === 4 && s1.eva?.phase === 'need_assign' && s1.catCount === 5 && s1.energy === 3 && !openNotice.includes('欢迎回到')) {
      pass('opening_fresh_boot', `Genuine fresh boot: energy=${s1.energy}, litRooms=${s1.totalLitRooms}, cats=${s1.catCount}, eva=${s1.eva.phase}, notice="${openNotice}"`);
    } else {
      fail(`Fresh boot check failed (stale beforeunload re-save?): energy=${s1.energy}, litRooms=${s1.totalLitRooms}, notice="${openNotice}"`);
    }

    // ---- CHECK 2: 200ms Hold-Drag Cat by Scruff into Top Airlock (P1-4) ----
    let dragTargetCat = null;
    for (let attempt = 0; attempt < 15 && !dragTargetCat; attempt++) {
      dragTargetCat = await browser.evalJS(`(() => {
        const st = window.__CAT_STATION_V4__.getState();
        const hits = window.__CAT_STATION_V4__.getUiHitRegions();
        const overRush = (wx, wy) => hits.rushButtons.some(rb => wx >= rb.x - 2 && wx <= rb.x + rb.w + 2 && wy >= rb.y - 2 && wy <= rb.y + rb.h + 2);
        const candidates = st.cats.filter(c => !c.isEva && c.y - st.camY > 60 && c.y - st.camY < 580 && !overRush(c.x, c.y - 12));
        candidates.sort((a, b) => (b.trait === 'helmet' ? 1 : 0) - (a.trait === 'helmet' ? 1 : 0));
        const c = candidates[0];
        return c ? { id: c.id, trait: c.trait, x: c.x, y: c.y, deck: c.deck, side: c.side } : null;
      })()`);
      if (!dragTargetCat) await sleep(150);
    }
    if (!dragTargetCat) {
      fail('Could not locate a draggable non-EVA cat clear of Rush buttons');
    } else {
      const hits2 = await getHits();
      const az = hits2.airlockDropZone;
      const dropX = az.x + az.w * 0.5;
      const dropY = az.y + az.h * 0.5;
      let midDragState = null;

      await browser.dragWorld(dragTargetCat.x, dragTargetCat.y - 12, dropX, dropY, {
        steps: 18,
        stepMs: 20,
        holdBeforeMoveMs: 220, // >= 170ms deliberate scruff hold
        holdBeforeUpMs: 80,
        onMidDrag: async () => {
          midDragState = await getSummary();
          await recordShot('02_cat_scruff_drag.png', 'Hold-dragging cat by scruff with level 0-deg tooltip toward airlock');
        },
      });
      await sleep(500);
      const s2 = await getSummary();
      await recordShot('03_eva_scavenging.png', 'Cat suited up in EVA suit and 45s scavenging started');

      if (!midDragState?.draggedCatId) {
        fail(`200ms hold-drag did not engage draggedCatId (midDragState=${JSON.stringify(midDragState)})`);
      } else if (s2.eva?.phase !== 'scavenging' || !s2.eva?.stationedCatId) {
        fail(`Airlock drop did not start EVA scavenging (eva=${JSON.stringify(s2.eva)})`);
      } else {
        pass('pinch_drag_eva', `220ms hold-dragged cat ${dragTargetCat.id} (trait=${dragTargetCat.trait}) -> airlock EVA phase=${s2.eva.phase}, duration=${s2.eva.duration}s`);
      }
    }

    // ---- CHECK 3: Room Rush SUCCESS + Rush FAIL + True 2x Reversal Math (P1-3a) ----
    let rushSuccessSeen = false;
    let rushFailSeen = false;
    let rushTargetInfo = null;
    for (let tap = 0; tap < 14; tap++) {
      const target = await browser.evalJS(`(() => {
        const st = window.__CAT_STATION_V4__.getState();
        const hits = window.__CAT_STATION_V4__.getUiHitRegions();
        const valid = hits.rushButtons.filter(rb => !rb.smoking && rb.y - st.camY > 60 && rb.y - st.camY < 580);
        // Pick Ramen (fish cat + synergy bonus!) or highest risk to exercise true >=2x math
        valid.sort((a, b) => {
          const ra = st.decks[a.deck][a.side];
          const rb = st.decks[b.deck][b.side];
          const pa = ra.facility === 'ramen' ? 1 : 0;
          const pb = rb.facility === 'ramen' ? 1 : 0;
          if (pb !== pa) return pb - pa;
          return (rb.rushRisk || 0) - (ra.rushRisk || 0);
        });
        const pick = valid[0];
        if (!pick) return null;
        const rm = st.decks[pick.deck][pick.side];
        return { ...pick, energy: st.energy, parts: st.parts, risk: rm.rushRisk, facility: rm.facility };
      })()`);
      if (!target) break;
      rushTargetInfo = target;

      await browser.clickWorld(target.x + target.w * 0.5, target.y + target.h * 0.5);
      await sleep(160);

      const afterTap = await browser.evalJS(`(() => {
        const st = window.__CAT_STATION_V4__.getState();
        const rm = st.decks[${target.deck}][${JSON.stringify(target.side)}];
        return {
          energy: st.energy,
          parts: st.parts,
          smokeTimer: rm.smokeTimer,
          rushRisk: rm.rushRisk,
          adOffer: st.adOffer ? {
            kind: st.adOffer.kind,
            deck: st.adOffer.deck,
            side: st.adOffer.side,
            bonusEnergy: st.adOffer.bonusEnergy,
            bonusParts: st.adOffer.bonusParts,
          } : null,
        };
      })()`);

      if (afterTap.smokeTimer > 0 && afterTap.adOffer?.kind === 'rush_reversal') {
        rushFailSeen = true;
        console.log(`[qa-v4] Rush tap #${tap + 1} (${target.facility}): FAIL -> smoke=${afterTap.smokeTimer.toFixed(1)}s, reversal=+${afterTap.adOffer.bonusEnergy}E/+${afterTap.adOffer.bonusParts}P`);
        // Verify true 2x math (ramen with fish + synergy has expectedEnergy >= 3 -> bonusEnergy >= 6, expectedParts >= 2 -> bonusParts >= 4)
        if (afterTap.adOffer.bonusEnergy < 4 || afterTap.adOffer.bonusParts < 4 || (target.facility === 'ramen' && afterTap.adOffer.bonusEnergy < 6)) {
          fail(`True 2x reversal math shortfall on ${target.facility}: ${JSON.stringify(afterTap.adOffer)}`);
        } else {
          pass('rush_reversal_2x_math', `True 2x crit offer on ${target.facility}: +${afterTap.adOffer.bonusEnergy} energy, +${afterTap.adOffer.bonusParts} parts`);
        }
        await sleep(220);
        await recordShot('05_rush_fail_banner.png', 'Rush fail: black smoke + top 逆天改命 2x crit reversal banner');
        break;
      } else if (afterTap.energy > target.energy || afterTap.parts > target.parts) {
        console.log(`[qa-v4] Rush tap #${tap + 1} (${target.facility}): SUCCESS -> energy ${target.energy}->${afterTap.energy}, parts ${target.parts}->${afterTap.parts}, risk=${(afterTap.rushRisk * 100).toFixed(0)}%`);
        if (!rushSuccessSeen) {
          rushSuccessSeen = true;
          await recordShot('04_rush_success.png', 'Rush success burst: energy + rare parts + cheering hearts');
        }
      }
      await sleep(140);
    }

    if (!rushSuccessSeen) fail('Did not observe Rush success burst');
    if (!rushFailSeen) {
      fail('Did not trigger Rush fail + rush_reversal banner within 14 taps');
    } else {
      const beforeRev = await browser.evalJS(`(() => {
        const st = window.__CAT_STATION_V4__.getState();
        return { energy: st.energy, parts: st.parts, bonusEnergy: st.adOffer?.bonusEnergy || 0, bonusParts: st.adOffer?.bonusParts || 0 };
      })()`);
      const hitsRev = await getHits();
      if (!hitsRev.adAcceptBtn) {
        fail('adAcceptBtn missing when rush_reversal active');
      } else {
        await browser.clickScreen(hitsRev.adAcceptBtn.x + hitsRev.adAcceptBtn.w * 0.5, hitsRev.adAcceptBtn.y + hitsRev.adAcceptBtn.h * 0.5);
        await sleep(450);
        await recordShot('06a_rush_reversal_zap.png', 'Electromagnetic beam zapping smoking room during reversal');
        await browser.waitFor(`window.__CAT_STATION_V4__.getState().adWatching === null`, 5000);
        await sleep(250);
        const afterRev = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          const rm = st.decks[${rushTargetInfo.deck}][${JSON.stringify(rushTargetInfo.side)}];
          return { energy: st.energy, parts: st.parts, smokeTimer: rm.smokeTimer };
        })()`);
        await recordShot('06_rush_reversal.png', 'After 2x crit reversal: smoke cleared + jackpot energy/parts');

        const dE = afterRev.energy - beforeRev.energy;
        const dP = afterRev.parts - beforeRev.parts;
        if (afterRev.smokeTimer > 0 || dE < beforeRev.bonusEnergy || dP < beforeRev.bonusParts) {
          fail(`Rush reversal did not clear smoke & award full 2x jackpot: dE=${dE} (need >=${beforeRev.bonusEnergy}), dP=${dP} (need >=${beforeRev.bonusParts}), smoke=${afterRev.smokeTimer}`);
        } else {
          pass('rush_and_reversal', `Reversal cleared smoke & awarded +${dE}E/+${dP}P (offer +${beforeRev.bonusEnergy}E/+${beforeRev.bonusParts}P)`);
        }
      }
    }

    // ---- CHECK 4: Isolated Wrench/Renovation Mode -> Locked Exotic Pod + Swap 2 Base Rooms -> Adjacency Synergy + Cat Egg ----
    const hitsW = await getHits();
    await browser.clickScreen(hitsW.buildToggleBtn.x + hitsW.buildToggleBtn.w * 0.5, hitsW.buildToggleBtn.y + hitsW.buildToggleBtn.h * 0.5);
    await sleep(300);

    const inBuild = await getSummary();
    if (!inBuild.buildMode) {
      fail('Clicking buildToggleBtn did not enter Wrench/Renovation Mode');
    } else {
      const exoticRoom = (await getHits()).rooms.find((r) => r.isExotic && r.lit);
      if (!exoticRoom) {
        fail('No lit exotic pod found to test lock');
      } else {
        await browser.clickWorld(exoticRoom.cx, exoticRoom.y + exoticRoom.h * 0.5);
        await sleep(280);
        const lockCheck = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          return { selected: st.selectedSwapSlot, notice: st.notice?.text || '' };
        })()`);
        await recordShot('07_wrench_mode_locked.png', 'Wrench Mode: monochrome lock badge on exotic pod');
        if (lockCheck.selected !== null) {
          fail(`Exotic pod should not be selectable in Wrench Mode: ${JSON.stringify(lockCheck)}`);
        } else {
          pass('exotic_locked', `Exotic pod refused swap cleanly (notice="${lockCheck.notice}")`);
        }
      }

      const beforeSwap = await getSummary();
      const roomsNow = (await getHits()).rooms;
      const roomA = roomsNow.find((r) => r.deck === 0 && r.side === 'left' && !r.isExotic && r.lit);
      const roomB = roomsNow.find((r) => r.deck === 1 && r.side === 'left' && !r.isExotic && r.lit);

      if (!roomA || !roomB) {
        fail('Could not find Deck 0 left & Deck 1 left standard lit rooms for swap');
      } else {
        await browser.clickWorld(roomA.cx, roomA.y + roomA.h * 0.5);
        await sleep(260);
        await recordShot('07b_wrench_preview.png', 'Wrench Mode: room selected + synergy preview linkages');

        await browser.clickWorld(roomB.cx, roomB.y + roomB.h * 0.5);
        await sleep(450);
        const afterSwap = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          return {
            d0l: st.decks[0].left?.facility,
            d1l: st.decks[1].left?.facility,
            activeSynergies: st.activeSynergies.map(s => s.name || s.id),
            discoveredCount: st.discoveredSynergies.length,
            catCount: st.cats.length,
            eggCount: st.eggCelebrations.length,
          };
        })()`);
        await recordShot('08_synergy_swap.png', 'Swapped base rooms: dual synergies + crisp comic Cat Egg cards');

        if (afterSwap.d0l !== roomB.facility || afterSwap.d1l !== roomA.facility) {
          fail(`Rooms did not swap: ${JSON.stringify(afterSwap)}`);
        } else if (afterSwap.discoveredCount <= beforeSwap.discoveredSynergies.length || afterSwap.catCount <= beforeSwap.catCount) {
          fail(`Swap did not trigger new synergy & Cat Egg: before=${JSON.stringify(beforeSwap)} after=${JSON.stringify(afterSwap)}`);
        } else {
          pass('wrench_swap_synergy', `Swapped ${roomA.facility}<->${roomB.facility}: active=[${afterSwap.activeSynergies.join(', ')}], discovered ${beforeSwap.discoveredSynergies.length}->${afterSwap.discoveredCount}, cats ${beforeSwap.catCount}->${afterSwap.catCount}`);
        }
      }

      // Exit Wrench Mode
      await browser.clickScreen(hitsW.buildToggleBtn.x + hitsW.buildToggleBtn.w * 0.5, hitsW.buildToggleBtn.y + hitsW.buildToggleBtn.h * 0.5);
      await sleep(250);
    }

    // ---- CHECK 5: Complete EVA trip -> 1-tap 再出发 + Queued Heavy Offer Preservation (P1-3b) + Blind Box + Exotic Pod ----
    await browser.clickDom('#btn-dock-toggle');
    await sleep(220);

    for (let i = 0; i < 4; i++) {
      const s = await getSummary();
      if (s.eva?.phase === 'ready_relaunch') break;
      await browser.clickDom('#btn-fast-eva');
      await sleep(320);
    }
    const sEvaReady = await getSummary();
    await recordShot('09_eva_ready_relaunch.png', 'EVA returned: crisp 再出发 bubble clear of debris & right heavy haul');

    if (sEvaReady.eva?.phase !== 'ready_relaunch') {
      fail(`EVA did not reach ready_relaunch: ${JSON.stringify(sEvaReady.eva)}`);
    } else {
      const hitsEva = await getHits();
      if (!hitsEva.evaRelaunchBtn) {
        fail('evaRelaunchBtn hitbox missing in ready_relaunch phase');
      } else {
        await browser.clickWorld(hitsEva.evaRelaunchBtn.x + hitsEva.evaRelaunchBtn.w * 0.5, hitsEva.evaRelaunchBtn.y + hitsEva.evaRelaunchBtn.h * 0.5);
        await sleep(320);
        const sRelaunched = await getSummary();
        if (sRelaunched.eva?.phase !== 'scavenging') {
          fail(`Clicking 再出发 bubble did not relaunch EVA: ${JSON.stringify(sRelaunched.eva)}`);
        } else {
          pass('eva_relaunch', `1-tap 再出发 relaunched EVA cleanly (tripsCompleted=${sRelaunched.eva.tripsCompleted})`);
        }
      }
    }

    async function triggerHaulKind(desiredKind) {
      for (let i = 0; i < 4; i++) {
        const s = await getSummary();
        if (s.adOffer?.kind === desiredKind) return true;
        if (s.adOffer && s.adOffer.kind !== desiredKind) {
          const h = await getHits();
          if (h.adDismissBtn) {
            await browser.clickScreen(h.adDismissBtn.x + h.adDismissBtn.w * 0.5, h.adDismissBtn.y + h.adDismissBtn.h * 0.5);
            await sleep(200);
          }
        }
        await browser.clickDom('#btn-heavy-haul');
        await sleep(320);
        const s2 = await getSummary();
        if (s2.adOffer?.kind === desiredKind) return true;
      }
      return false;
    }

    // 5A: Giant Interstellar Blind Box + [P1-3b] Queued Heavy Offer Preservation test!
    const gotBlindbox = await triggerHaulKind('blindbox');
    if (!gotBlindbox) {
      fail('Failed to trigger Giant Interstellar Blind Box via #btn-heavy-haul');
    } else {
      await sleep(320);
      await recordShot('10_heavy_blindbox_banner.png', 'Heavy Haul A1: Giant Blind Box drifting cleanly in right upper space');

      // [P1-3b] Trigger a Rush fail WHILE blindbox adOffer is active -> verify blindbox is parked in pendingHeavy and auto-restored!
      let parkedOk = false;
      for (let tap = 0; tap < 14; tap++) {
        const rb = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          const hits = window.__CAT_STATION_V4__.getUiHitRegions();
          const valid = hits.rushButtons.filter(b => !b.smoking && b.y - st.camY > 60 && b.y - st.camY < 580);
          valid.sort((a, b) => (st.decks[b.deck][b.side].rushRisk || 0) - (st.decks[a.deck][a.side].rushRisk || 0));
          return valid[0] || null;
        })()`);
        if (!rb) break;
        await browser.clickWorld(rb.x + rb.w * 0.5, rb.y + rb.h * 0.5);
        await sleep(140);
        const qCheck = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          return { offerKind: st.adOffer?.kind || null, pendingKind: st.eva?.pendingHeavy?.kind || null };
        })()`);
        if (qCheck.offerKind === 'rush_reversal' && qCheck.pendingKind === 'blindbox') {
          parkedOk = true;
          break;
        }
      }
      if (!parkedOk) {
        fail('P1-3b failed: Rush fail while blindbox active did not park blindbox into state.eva.pendingHeavy');
      } else {
        // Dismiss rush_reversal via real click on X button -> verify blindbox immediately restores!
        const hDis = await getHits();
        await browser.clickScreen(hDis.adDismissBtn.x + hDis.adDismissBtn.w * 0.5, hDis.adDismissBtn.y + hDis.adDismissBtn.h * 0.5);
        await sleep(250);
        const restored = await browser.evalJS(`(() => {
          const st = window.__CAT_STATION_V4__.getState();
          return { offerKind: st.adOffer?.kind || null, pendingKind: st.eva?.pendingHeavy?.kind || null };
        })()`);
        if (restored.offerKind !== 'blindbox') {
          fail(`P1-3b failed: blindbox was not restored after dismissing rush_reversal: ${JSON.stringify(restored)}`);
        } else {
          pass('queued_heavy_offer', `Blindbox safely parked in pendingHeavy during rush_reversal and auto-restored on dismiss!`);
        }
      }

      // Now accept the restored Giant Blind Box!
      const beforeBox = await getSummary();
      const hBox = await getHits();
      await browser.clickScreen(hBox.adAcceptBtn.x + hBox.adAcceptBtn.w * 0.5, hBox.adAcceptBtn.y + hBox.adAcceptBtn.h * 0.5);
      try {
        await browser.waitFor(`window.__CAT_STATION_V4__.getState().adWatching?.phase === 'burst'`, 5000, 50);
        await sleep(140);
        await recordShot('11_heavy_blindbox_burst.png', 'Giant Blind Box auto-sized manga burst card (zero overflow)');
      } catch {
        await recordShot('11_heavy_blindbox_burst.png', 'Giant Blind Box completion frame');
      }
      await browser.waitFor(`window.__CAT_STATION_V4__.getState().adWatching === null`, 5000);
      await sleep(250);
      const afterBox = await getSummary();
      if (afterBox.catCount <= beforeBox.catCount || afterBox.parts <= beforeBox.parts) {
        fail(`Blindbox did not grant new cat + parts: before=${JSON.stringify(beforeBox)} after=${JSON.stringify(afterBox)}`);
      } else {
        pass('heavy_blindbox', `Blindbox burst granted cats ${beforeBox.catCount}->${afterBox.catCount}, parts ${beforeBox.parts}->${afterBox.parts}, energy ${beforeBox.energy}->${afterBox.energy}`);
      }
    }

    // 5B: Exotic Wonder Pod welding onto spine
    const gotPod = await triggerHaulKind('exotic_pod');
    if (!gotPod) {
      fail('Failed to trigger Exotic Wonder Pod via #btn-heavy-haul');
    } else {
      const beforePod = await getSummary();
      await sleep(350);
      await recordShot('12_heavy_pod_banner.png', 'Heavy Haul A2: Exotic Wonder Pod drifting cleanly in right space');
      const hPod = await getHits();
      await browser.clickScreen(hPod.adAcceptBtn.x + hPod.adAcceptBtn.w * 0.5, hPod.adAcceptBtn.y + hPod.adAcceptBtn.h * 0.5);
      try {
        await browser.waitFor(`window.__CAT_STATION_V4__.getState().adWatching?.phase === 'pushing'`, 5000, 60);
        await sleep(500);
        await recordShot('12b_heavy_pod_pushing.png', '3 pusher EVA cats in outer lane clear of right viewport edge');
      } catch {}
      await browser.waitFor(`window.__CAT_STATION_V4__.getState().adWatching === null`, 9000);
      await sleep(450);
      const afterPod = await getSummary();
      await recordShot('13_heavy_pod_welded.png', 'Exotic Wonder Pod welded flush with spine collar and zero gray box');
      if (afterPod.totalLitRooms <= beforePod.totalLitRooms) {
        fail(`Exotic pod welding did not add lit room: before=${beforePod.totalLitRooms} after=${afterPod.totalLitRooms}`);
      } else {
        pass('heavy_exotic_pod', `Exotic Wonder Pod welded flush onto spine: litRooms ${beforePod.totalLitRooms}->${afterPod.totalLitRooms}, cats ${beforePod.catCount}->${afterPod.catCount}`);
      }
    }

    // Collapse review dock
    await browser.clickDom('#btn-dock-toggle');
    await sleep(220);

    // ---- CHECK 6: Fast Vertical Scroll DIRECTLY Over Populated Room Cats (P1-4) + Tap Dark Room ----
    const catForScroll = await browser.evalJS(`(() => {
      const st = window.__CAT_STATION_V4__.getState();
      const hits = window.__CAT_STATION_V4__.getUiHitRegions();
      const overRush = (wx, wy) => hits.rushButtons.some(rb => wx >= rb.x - 2 && wx <= rb.x + rb.w + 2 && wy >= rb.y - 2 && wy <= rb.y + rb.h + 2);
      const c = st.cats.find(x => !x.isEva && x.y - st.camY > 220 && x.y - st.camY < 500 && !overRush(x.x, x.y - 10));
      return c ? { id: c.id, x: c.x, y: c.y, sx: c.x, sy: c.y - st.camY } : null;
    })()`);
    const camBefore = (await getSummary()).camY;
    let grabbedDuringScroll = false;

    if (!catForScroll) {
      fail('Could not find a populated-room cat to test scroll-over-cat gesture isolation');
    } else {
      const pStart = await browser.worldToClient(catForScroll.x, catForScroll.y - 10);
      const pEnd = await browser.screenToClient(catForScroll.sx, Math.max(80, catForScroll.sy - 170));
      await browser.dragCss(pStart.x, pStart.y, pEnd.x, pEnd.y, {
        steps: 10,
        stepMs: 12,
        holdBeforeMoveMs: 10, // fast vertical swipe (< 170ms) MUST scroll, NEVER grab cat!
        holdBeforeUpMs: 15,
        onMidDrag: async () => {
          const mid = await getSummary();
          if (mid.draggedCatId) grabbedDuringScroll = true;
        },
      });
      await sleep(450);
    }

    const afterScroll = await getSummary();
    await recordShot('14_scrolled_dark.png', 'Fast vertical scroll over populated cats: smooth scroll, zero cat grab');

    if (grabbedDuringScroll || afterScroll.draggedCatId) {
      fail(`P1-4 failed: fast vertical scroll directly over cat ${catForScroll?.id} accidentally grabbed a cat!`);
    } else if (afterScroll.camY <= camBefore + 20) {
      fail(`Vertical scroll over cat did not move camera down (camY ${camBefore.toFixed(1)}->${afterScroll.camY.toFixed(1)})`);
    } else {
      pass('vertical_scroll_over_cats', `Fast vertical swipe directly over cat ${catForScroll.id} scrolled smoothly camY=${camBefore.toFixed(1)}->${afterScroll.camY.toFixed(1)} with ZERO cat hijack!`);
    }

    // Find a visible dark room and tap it to light up
    const darkRoom = await browser.evalJS(`(() => {
      const st = window.__CAT_STATION_V4__.getState();
      const hits = window.__CAT_STATION_V4__.getUiHitRegions();
      const dark = hits.rooms.filter(r => !r.lit && (r.y + r.h * 0.5 - st.camY) > 70 && (r.y + r.h * 0.5 - st.camY) < 590);
      if (!dark.length) return null;
      const pick = dark[0];
      const rm = st.decks[pick.deck][pick.side];
      return { ...pick, costEnergy: rm.costEnergy };
    })()`);

    if (!darkRoom) {
      fail('No visible dark room found in viewport after scrolling down');
    } else {
      const beforeLight = await getSummary();
      await browser.clickWorld(darkRoom.cx, darkRoom.y + darkRoom.h * 0.5);
      await sleep(950);
      const afterLight = await getSummary();
      const litState = await browser.evalJS(`window.__CAT_STATION_V4__.getState().decks[${darkRoom.deck}][${JSON.stringify(darkRoom.side)}].lit`);
      await recordShot('15_dark_room_lit.png', 'Dark chamber powered up step-by-step + vertical synergy');

      if (!litState || afterLight.totalLitRooms <= beforeLight.totalLitRooms) {
        fail(`Tapping dark room (${darkRoom.facility} d${darkRoom.deck} ${darkRoom.side}) did not light it up`);
      } else {
        pass('light_dark_room', `Powered up ${darkRoom.facility} (deck ${darkRoom.deck} ${darkRoom.side}): litRooms ${beforeLight.totalLitRooms}->${afterLight.totalLitRooms}`);
      }
    }

    // ---- CHECK 7: Reload page & verify localStorage persistence ----
    await sleep(300);
    const preReload = await getSummary();
    const rawSave = await browser.evalJS(`localStorage.getItem('starship_cat_city_v4')`);
    if (!rawSave || rawSave.length < 40) {
      fail(`localStorage save missing before reload (len=${rawSave?.length || 0})`);
    }

    await browser.reload();
    await browser.waitFor(`Boolean(window.__CAT_STATION_V4__ && window.__CAT_STATION_V4__.getAssetsStatus().ready)`, 15000);
    await sleep(650);
    const postReload = await getSummary();
    await recordShot('16_reloaded_persist.png', 'After reload: localStorage restored rooms, cats, synergies & notice');

    if (
      postReload.totalLitRooms !== preReload.totalLitRooms ||
      postReload.catCount !== preReload.catCount ||
      postReload.discoveredSynergies.length !== preReload.discoveredSynergies.length ||
      postReload.parts !== preReload.parts
    ) {
      fail(`Persistence mismatch after reload: pre=${JSON.stringify(preReload)} post=${JSON.stringify(postReload)}`);
    } else {
      pass('persistence', `Reload restored cleanly: litRooms=${postReload.totalLitRooms}, cats=${postReload.catCount}, discoveredSynergies=${postReload.discoveredSynergies.length}, parts=${postReload.parts}, energy=${postReload.energy}`);
    }
  } finally {
    if (browser) await browser.close();
    await new Promise((res) => server.close(() => res()));
  }

  if (browser) {
    if (browser.consoleErrors.length) fail(`Console errors (${browser.consoleErrors.length}): ${browser.consoleErrors.join(' | ')}`);
    if (browser.pageErrors.length) fail(`Uncaught page errors (${browser.pageErrors.length}): ${browser.pageErrors.join(' | ')}`);
    if (browser.failedRequests.length) fail(`Failed network requests (${browser.failedRequests.length}): ${JSON.stringify(browser.failedRequests)}`);
  }

  const reportPath = path.join(shotsDir, 'qa_report.json');
  fs.writeFileSync(reportPath, JSON.stringify({
    ...report,
    consoleErrors: browser?.consoleErrors || [],
    pageErrors: browser?.pageErrors || [],
    failedRequests: browser?.failedRequests || [],
  }, null, 2));
  console.log(`[qa-v4] Saved report -> ${reportPath}`);

  if (report.failures.length > 0) {
    console.error(`\n[qa-v4] VERIFICATION FAILED (${report.failures.length} issue(s)):\n - ${report.failures.join('\n - ')}`);
    process.exitCode = 1;
  } else {
    console.log(`\n[qa-v4] ALL LIVE CHROME CHECKS PASSED! (0 console errors, 0 page errors, 0 network failures, ${report.shots.length} screenshots captured)`);
  }
}

main().catch((err) => {
  console.error('[qa-v4] Fatal:', err.stack || err.message);
  process.exit(1);
});
