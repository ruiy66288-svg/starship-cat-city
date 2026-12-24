#!/usr/bin/env node
// @ts-check
// Starship Cat City v5 Art Kit — Live Headless Chrome Visual & Pixel Hygiene QA
// Zero external npm dependencies (Node >= 22 global WebSocket + Chrome DevTools Protocol + Python PIL hygiene audit).
// ANTI-CHEAT: Drives 100% REAL mouse/pointer clicks on the live Canvas & DOM.

import { execFileSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..', '..'); // f:\推特运营专用\starship-cat-city
const V5_DIR = path.resolve(__dirname, '..');

const DEFAULT_SHOTS_DIR = 'C:\\Users\\Administrator\\.gemini\\antigravity\\brain\\8d798233-8a09-4615-9125-b867615864b6\\shots';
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

function startStaticServer(rootDir, port = 8580) {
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

    server.on('error', (err) => reject(err));
    server.on('listening', () => {
      const addr = server.address();
      const boundPort = typeof addr === 'object' && addr ? addr.port : port;
      resolve({ server, port: boundPort });
    });
    server.listen(port, '127.0.0.1');
  });
}

function isPortFree(port) {
  return new Promise((resolve) => {
    const srv = net.createServer();
    srv.once('error', () => resolve(false));
    srv.once('listening', () => {
      srv.close(() => resolve(true));
    });
    srv.listen(port, '127.0.0.1');
  });
}

// ---------------------------------------------------------------- Pixel Hygiene Audit (Python PIL + NumPy)

function runPixelHygieneAudit(v5Dir) {
  const pyCode = `
import json, sys
from pathlib import Path
import numpy as np
from PIL import Image

v5 = Path(sys.argv[1])
assets_dir = v5 / "assets"
props_manifest_path = assets_dir / "props_manifest.json"
cats_manifest_path = assets_dir / "cats_manifest.json"

report = {
    "manifests": {},
    "files": [],
    "missing": [],
    "magenta_failures": [],
    "neon_warnings": [],
    "size_warnings": [],
    "total_pngs_audited": 0,
}

def collect_manifest_paths(obj, out):
    if isinstance(obj, dict):
        if "path" in obj and isinstance(obj["path"], str):
            out.append(obj["path"])
        for v in obj.values():
            collect_manifest_paths(v, out)
    elif isinstance(obj, list):
        for v in obj:
            collect_manifest_paths(v, out)

for label, mp in [("props", props_manifest_path), ("cats", cats_manifest_path)]:
    if not mp.exists():
        report["missing"].append(str(mp))
        continue
    data = json.loads(mp.read_text(encoding="utf-8"))
    rels = []
    collect_manifest_paths(data, rels)
    report["manifests"][label] = {"count": len(rels), "paths": rels}
    for r in rels:
        full = v5 / r
        if not full.exists():
            report["missing"].append(r)

all_pngs = sorted(assets_dir.rglob("*.png"))
report["total_pngs_audited"] = len(all_pngs)

for p in all_pngs:
    rel = p.relative_to(v5).as_posix()
    im = Image.open(p).convert("RGBA")
    arr = np.array(im, dtype=np.int16)
    h, w, _ = arr.shape
    r, g, b, a = arr[:, :, 0], arr[:, :, 1], arr[:, :, 2], arr[:, :, 3]
    vis = a > 10
    vis_count = int(vis.sum())

    # Strict magenta spike check (classic #FF00FF chroma key leftover)
    hard_magenta = vis & (r >= 170) & (b >= 170) & (g <= 115) & ((r - g) >= 70) & ((b - g) >= 70)
    # Soft magenta edge fringe check (semi-transparent or blended magenta halo)
    soft_magenta = vis & (r >= 135) & (b >= 135) & (np.minimum(r, b) - g >= 50) & (np.abs(r - b) <= 65)

    hard_cnt = int(hard_magenta.sum())
    soft_cnt = int(soft_magenta.sum())

    # HSV saturation & value check for muted palette compliance
    rf = r[vis].astype(np.float32) / 255.0
    gf = g[vis].astype(np.float32) / 255.0
    bf = b[vis].astype(np.float32) / 255.0
    if vis_count > 0:
        cmax = np.maximum(np.maximum(rf, gf), bf)
        cmin = np.minimum(np.minimum(rf, gf), bf)
        delta = cmax - cmin
        sat = np.where(cmax > 1e-5, delta / np.maximum(cmax, 1e-5), 0.0)
        mean_sat = float(sat.mean())
        p95_sat = float(np.percentile(sat, 95))
        neon_mask = (sat > 0.85) & (cmax > 0.85)
        neon_ratio = float(neon_mask.mean())
        neon_cnt = int(neon_mask.sum())
    else:
        mean_sat, p95_sat, neon_ratio, neon_cnt = 0.0, 0.0, 0.0, 0

    ys, xs = np.where(a > 20)
    bbox = [int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max())] if len(xs) > 0 else None

    entry = {
        "rel": rel,
        "w": w,
        "h": h,
        "vis_pixels": vis_count,
        "bbox": bbox,
        "hard_magenta": hard_cnt,
        "soft_magenta": soft_cnt,
        "mean_sat": round(mean_sat, 3),
        "p95_sat": round(p95_sat, 3),
        "neon_pixels": neon_cnt,
        "neon_ratio": round(neon_ratio, 4),
    }
    report["files"].append(entry)

    if hard_cnt > 0 or soft_cnt > 0:
        report["magenta_failures"].append({
            "rel": rel,
            "hard_magenta": hard_cnt,
            "soft_magenta": soft_cnt,
        })
    if neon_ratio > 0.02:
        report["neon_warnings"].append({
            "rel": rel,
            "neon_pixels": neon_cnt,
            "neon_ratio": round(neon_ratio, 4),
            "mean_sat": round(mean_sat, 3),
        })
    if rel.startswith("assets/cats/") and (w != 128 or h != 128):
        report["size_warnings"].append({"rel": rel, "expected": "128x128", "actual": f"{w}x{h}"})

print(json.dumps(report, ensure_ascii=False))
`;
  const out = execFileSync('python', ['-c', pyCode, v5Dir], {
    encoding: 'utf8',
    maxBuffer: 10 * 1024 * 1024,
  });
  return JSON.parse(out);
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
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cat-station-v5-qa-'));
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

  async function waitFor(expr, timeoutMs = 12000, intervalMs = 60) {
    const start = Date.now();
    while (Date.now() - start < timeoutMs) {
      const v = await evalJS(expr);
      if (v) return v;
      await sleep(intervalMs);
    }
    throw new Error(`waitFor timeout (${timeoutMs}ms): ${expr}`);
  }

  async function clickCss(x, y, holdMs = 45) {
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, buttons: 0 });
    await send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
    await sleep(holdMs);
    await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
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
    await clickCss(pt.x, pt.y, 45);
    return pt;
  }

  async function clickDrawerChip(rowLabel, chipText) {
    const pt = await evalJS(`(() => {
      const rows = [...document.querySelectorAll('#drawer-rows .prop-row')];
      for (const row of rows) {
        const lbl = row.querySelector('.prop-label');
        if (!lbl || !lbl.textContent.includes(${JSON.stringify(rowLabel)})) continue;
        const chips = [...row.querySelectorAll('.chip')];
        for (const ch of chips) {
          if (ch.textContent.trim() === ${JSON.stringify(chipText)}) {
            ch.scrollIntoView({ inline: 'center', block: 'nearest' });
            const r = ch.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
          }
        }
      }
      return null;
    })()`);
    if (!pt) throw new Error(`Drawer chip "${chipText}" in row "${rowLabel}" not found`);
    await clickCss(pt.x, pt.y, 45);
    return pt;
  }

  async function clickLogicalCanvas(lx, ly) {
    const pt = await evalJS(`(() => {
      const c = document.getElementById('stage');
      const r = c.getBoundingClientRect();
      return {
        x: r.left + (${Number(lx)} / 360) * r.width,
        y: r.top + (${Number(ly)} / 640) * r.height,
      };
    })()`);
    await clickCss(pt.x, pt.y, 50);
    return pt;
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
    evalJS,
    waitFor,
    clickCss,
    clickDom,
    clickDrawerChip,
    clickLogicalCanvas,
    shot,
    close,
    consoleErrors,
    consoleLogs,
    pageErrors,
    failedRequests,
  };
}

function assert(cond, msg) {
  if (!cond) throw new Error(`ASSERTION FAILED: ${msg}`);
}

// ---------------------------------------------------------------- main runner

async function main() {
  const args = process.argv.slice(2);
  let shotsDir = DEFAULT_SHOTS_DIR;
  let portPref = 8580;
  let auditOnly = false;
  for (let i = 0; i < args.length; i++) {
    if (args[i] === '--shots-dir' && args[i + 1]) shotsDir = args[++i];
    if (args[i] === '--port' && args[i + 1]) portPref = Number(args[++i]);
    if (args[i] === '--audit-only') auditOnly = true;
  }
  fs.mkdirSync(shotsDir, { recursive: true });

  // 1. Pixel Hygiene Audit
  console.log('[qa-v5] Running pixel hygiene audit on v5_art_kit/assets/...');
  const hygiene = runPixelHygieneAudit(V5_DIR);
  const satValues = hygiene.files.map((f) => f.mean_sat);
  const minSat = Math.min(...satValues);
  const maxSat = Math.max(...satValues);
  console.log(
    `[qa-v5] Audited ${hygiene.total_pngs_audited} PNGs (props=${hygiene.manifests.props?.count}, cats=${hygiene.manifests.cats?.count}). ` +
    `Missing=${hygiene.missing.length}, MagentaFailures=${hygiene.magenta_failures.length}, ` +
    `NeonWarnings=${hygiene.neon_warnings.length}, SizeWarnings=${hygiene.size_warnings.length}, mean_sat=[${minSat.toFixed(3)}..${maxSat.toFixed(3)}]`
  );
  if (hygiene.missing.length) console.log('[qa-v5] MISSING:', JSON.stringify(hygiene.missing));
  if (hygiene.magenta_failures.length) console.log('[qa-v5] MAGENTA FAILURES:', JSON.stringify(hygiene.magenta_failures));
  if (hygiene.neon_warnings.length) console.log('[qa-v5] NEON WARNINGS:', JSON.stringify(hygiene.neon_warnings));
  if (hygiene.size_warnings.length) console.log('[qa-v5] SIZE WARNINGS:', JSON.stringify(hygiene.size_warnings));

  if (auditOnly) {
    console.log(JSON.stringify(hygiene, null, 2));
    return;
  }

  // 2. Live Headless Chrome Verification
  const { server, port } = await startStaticServer(PROJECT_ROOT, portPref);
  const url = `http://127.0.0.1:${port}/v5_art_kit/`;
  console.log(`[qa-v5] Static server listening at ${url}`);

  const chrome = await launchChrome();
  const assertions = [];
  try {
    await chrome.goto(url);
    await chrome.waitFor('Boolean(window.__ART_KIT_V5__)', 12000);
    await chrome.waitFor(`(() => {
      const s = window.__ART_KIT_V5__.getAssetsStatus();
      return s && s.ready === true;
    })()`, 15000);
    await sleep(700);

    const assetsStatus = await chrome.evalJS('window.__ART_KIT_V5__.getAssetsStatus()');
    const initSummary = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    const apiCheck = await chrome.evalJS(`({
      frozen: Object.isFrozen(window.__ART_KIT_V5__),
      keys: Object.keys(window.__ART_KIT_V5__).sort(),
    })`);
    assert(apiCheck.frozen === true, 'window.__ART_KIT_V5__ must be Object.freeze()d');
    assert(
      !apiCheck.keys.includes('selectRoom') && !apiCheck.keys.includes('setViewMode'),
      `window.__ART_KIT_V5__ must be read-only (no mutators), got keys=${JSON.stringify(apiCheck.keys)}`
    );
    assertions.push(`window.__ART_KIT_V5__ is frozen & strictly read-only (${apiCheck.keys.join(', ')})`);
    console.log(`[qa-v5] Assets loaded: ${assetsStatus.loadedCount}/${assetsStatus.total} (allPngLoaded=${assetsStatus.allPngLoaded}, fallback=${assetsStatus.fallbackCount})`);

    // Verify every single PNG in both manifests loaded cleanly (naturalWidth > 0)
    assert(assetsStatus.allPngLoaded === true, `Expected allPngLoaded=true, got loaded=${assetsStatus.loadedCount}/${assetsStatus.total}`);
    assert(assetsStatus.total === 30, `Expected 30 total manifest assets, got ${assetsStatus.total}`);
    assert(assetsStatus.manifestsLoaded.props === true && assetsStatus.manifestsLoaded.cats === true, 'Both manifests must load');
    for (const [bucketName, bucket] of Object.entries(assetsStatus.items)) {
      for (const [key, item] of Object.entries(bucket)) {
        assert(item.status === 'loaded' && item.naturalWidth > 0 && item.naturalHeight > 0, `Asset ${bucketName}.${key} failed to load cleanly`);
      }
    }
    assertions.push(`30/30 PNGs loaded cleanly (naturalWidth > 0)`);

    // Shot 01: Default living modular space station
    const s01 = await chrome.shot(path.join(shotsDir, '01_diorama_default.png'));
    console.log('[qa-v5] Saved:', s01);

    // Shot 02: Real tap on 0R (Deck 0 Right: x=206..314, y=164..238 -> click center 260, 201) -> open drawer -> swap props live!
    await chrome.clickLogicalCanvas(260, 201);
    await sleep(300);
    const afterSelect = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    assert(afterSelect.selectedRoomId === '0R', `Expected selectedRoomId='0R' after tapping Deck 0 Right, got ${afterSelect.selectedRoomId}`);
    const drawerOpen = await chrome.evalJS("document.getElementById('assembler-drawer').classList.contains('open')");
    assert(drawerOpen === true, 'Expected #assembler-drawer to open after tapping room 0R');

    // Verify all 7 floor-prop chips including 望远镜 are visible inside the drawer without off-edge clipping
    const chipVisibility = await chrome.evalJS(`(() => {
      const drawer = document.getElementById('assembler-drawer');
      const dr = drawer.getBoundingClientRect();
      const firstFloorRow = [...drawer.querySelectorAll('.prop-row')].find((r) => r.textContent.includes('左侧家具'));
      const chips = firstFloorRow ? [...firstFloorRow.querySelectorAll('.chip')] : [];
      const clipped = chips.filter((c) => {
        const cr = c.getBoundingClientRect();
        return cr.right > dr.right + 1 || cr.left < dr.left - 1;
      }).map((c) => c.textContent.trim());
      return { count: chips.length, labels: chips.map((c) => c.textContent.trim()), clipped };
    })()`);
    assert(chipVisibility.count === 7 && chipVisibility.labels.includes('望远镜'), `Expected 7 floor-prop chips including 望远镜, got ${JSON.stringify(chipVisibility)}`);
    assert(chipVisibility.clipped.length === 0, `Floor-prop chips clipped off-edge: ${JSON.stringify(chipVisibility.clipped)}`);
    assertions.push(`All 7 floor-prop chips (incl. 望远镜) visible inside drawer with 0 off-edge clipping`);

    // Swap 左侧家具 from 鱼拉面吧 -> 反应炉, and 吊顶挂件 from 无 -> 吊盆
    await chrome.clickDrawerChip('左侧家具', '反应炉');
    await sleep(180);
    await chrome.clickDrawerChip('吊顶挂件', '吊盆');
    await sleep(320);

    const afterSwap = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    const r0R = afterSwap.rooms.find((r) => r.id === '0R');
    assert(r0R.props.leftFloor === 'reactor', `Expected 0R.props.leftFloor='reactor', got ${r0R.props.leftFloor}`);
    assert(r0R.props.ceiling === 'hanging_pots', `Expected 0R.props.ceiling='hanging_pots', got ${r0R.props.ceiling}`);
    assertions.push(`Live room assembler drawer opened on 0R & swapped props (ramen_bar->reactor, ceiling->hanging_pots)`);

    const s02 = await chrome.shot(path.join(shotsDir, '02_room_assembler.png'));
    console.log('[qa-v5] Saved:', s02);

    // Close drawer cleanly before Shot 03
    await chrome.clickDom('#drawer-close');
    await sleep(250);
    const afterClose = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    assert(afterClose.selectedRoomId === null, 'Drawer should close cleanly');

    // Shot 03: Click 🎲 重组房间 + 🐱 随机换猫 -> visibly different modular combos & outfits
    const beforeRandRooms = JSON.stringify(afterClose.rooms.map((r) => ({ id: r.id, shell: r.shell, props: r.props })));
    const beforeRandCats = JSON.stringify(afterClose.cats.map((c) => ({ id: c.id, body: c.body, hat: c.hat })));
    await chrome.clickDom('#btn-randomize-rooms');
    await sleep(300);
    await chrome.clickDom('#btn-randomize-cats');
    await sleep(450);
    const afterRand = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    const afterRandRooms = JSON.stringify(afterRand.rooms.map((r) => ({ id: r.id, shell: r.shell, props: r.props })));
    const afterRandCats = JSON.stringify(afterRand.cats.map((c) => ({ id: c.id, body: c.body, hat: c.hat })));
    assert(afterRandRooms !== beforeRandRooms, 'Randomize rooms must change modular room assemblies');
    assert(afterRandCats !== beforeRandCats, 'Randomize cats must change cat body/hat outfits');
    assertions.push(`Randomized station rooms & 6x6 cat outfits via real clicks`);

    const s03 = await chrome.shot(path.join(shotsDir, '03_randomized_station.png'));
    console.log('[qa-v5] Saved:', s03);

    // Shot 04: Click 💡 开关灯 -> Deck 3 warm step-by-step light-up!
    assert(afterRand.deck3Lit === false, 'Deck 3 should start dark before clicking 开关灯');
    await chrome.clickDom('#btn-toggle-lights');
    // Wait for mid-sweep & full warm glow (3L starts at 0ms, 3R starts at 240ms, sweep duration 1050ms -> 1500ms fully lit & scrolled)
    await sleep(1550);
    const afterLight = await chrome.evalJS('window.__ART_KIT_V5__.getStateSummary()');
    assert(afterLight.deck3Lit === true, 'Deck 3 must be lit after clicking 开关灯');
    const d3L = afterLight.rooms.find((r) => r.id === '3L');
    const d3R = afterLight.rooms.find((r) => r.id === '3R');
    assert(d3L.lightUpProgress >= 0.99 && d3R.lightUpProgress >= 0.99, `Deck 3 light-up sweep should finish, got ${d3L.lightUpProgress}/${d3R.lightUpProgress}`);
    assertions.push(`Deck 3 warm light-up sweep completed (3L=${d3L.shell}, 3R=${d3R.shell}, scrollY=${afterLight.scrollY})`);

    const s04 = await chrome.shot(path.join(shotsDir, '04_dark_lightup.png'));
    console.log('[qa-v5] Saved:', s04);

    // Shot 04b: Real click on Deck 3 Left (3L) -> verify full 3L room + bottom border scrolls cleanly ABOVE open #assembler-drawer!
    const deck3ClickY = 164 + 3 * 74 + 37 - afterLight.scrollY;
    await chrome.clickLogicalCanvas(100, deck3ClickY);
    await sleep(600); // allow smooth scroll easing & drawer open transition
    const deck3Check = await chrome.evalJS(`(() => {
      const s = window.__ART_KIT_V5__.getStateSummary();
      const shell = document.getElementById('app-shell').getBoundingClientRect();
      const drawer = document.getElementById('assembler-drawer');
      const dr = drawer.getBoundingClientRect();
      const drawerTopLogical = ((dr.top - shell.top) / shell.height) * 640;
      const roomBottomLogical = (164 + 4 * 74) - s.scrollY; // 460 - scrollY
      return {
        selectedRoomId: s.selectedRoomId,
        scrollY: s.scrollY,
        drawerOpen: drawer.classList.contains('open'),
        drawerTopLogical: Number(drawerTopLogical.toFixed(1)),
        roomBottomLogical: Number(roomBottomLogical.toFixed(1)),
        clearancePx: Number((drawerTopLogical - roomBottomLogical).toFixed(1)),
      };
    })()`);
    console.log('[qa-v5] Deck 3 drawer clearance:', JSON.stringify(deck3Check));
    assert(deck3Check.selectedRoomId === '3L' && deck3Check.drawerOpen === true, `Expected 3L selected & drawer open, got ${JSON.stringify(deck3Check)}`);
    assert(deck3Check.clearancePx >= 4, `Deck 3 bottom occluded by open drawer! clearancePx=${deck3Check.clearancePx} (${JSON.stringify(deck3Check)})`);
    assertions.push(`Deck 3 (3L) scrolls cleanly above open #assembler-drawer (+${deck3Check.clearancePx}px clearance, scrollY=${deck3Check.scrollY})`);

    const s04b = await chrome.shot(path.join(shotsDir, '04b_deck3_assembler.png'));
    console.log('[qa-v5] Saved:', s04b);

    // Close drawer cleanly before Shot 05
    await chrome.clickDom('#drawer-close');
    await sleep(220);

    // Shot 05: Click 📦 组件库 -> side-by-side Art Kit Gallery
    await chrome.clickDom('#btn-kit-gallery');
    await sleep(500);
    const galleryInfo = await chrome.evalJS(`(() => {
      const s = window.__ART_KIT_V5__.getStateSummary();
      const gal = document.getElementById('kit-gallery');
      const imgs = [...gal.querySelectorAll('.kit-thumb img')];
      const loadedImgs = imgs.filter((im) => im.complete && im.naturalWidth > 0).length;
      const cards = gal.querySelectorAll('.kit-card').length;
      return {
        viewMode: s.viewMode,
        open: gal.classList.contains('open'),
        cards,
        imgCount: imgs.length,
        loadedImgs,
      };
    })()`);
    console.log('[qa-v5] Gallery info:', JSON.stringify(galleryInfo));
    assert(galleryInfo.viewMode === 'gallery' && galleryInfo.open === true, 'Gallery view must open');
    assert(galleryInfo.cards === 30 && galleryInfo.loadedImgs === 30, `Expected 30 loaded gallery cards, got cards=${galleryInfo.cards}, loadedImgs=${galleryInfo.loadedImgs}`);
    assertions.push(`Kit Gallery rendered all 30/30 PNG cards cleanly`);

    const s05 = await chrome.shot(path.join(shotsDir, '05_kit_gallery.png'));
    console.log('[qa-v5] Saved:', s05);

    // Auxiliary gallery inspection shots (scroll down to inspect props + cats & test 暖墙底 toggle)
    await chrome.evalJS(`(() => {
      const el = document.getElementById('gallery-scroll');
      el.scrollTop = 430;
    })()`);
    await sleep(250);
    const s05b = await chrome.shot(path.join(shotsDir, '05b_kit_gallery_props_cats.png'));
    console.log('[qa-v5] Saved:', s05b);

    await chrome.clickDom('#bg-light-btn');
    await chrome.evalJS(`(() => {
      const el = document.getElementById('gallery-scroll');
      el.scrollTop = 980;
    })()`);
    await sleep(250);
    const s05c = await chrome.shot(path.join(shotsDir, '05c_kit_gallery_cats_light.png'));
    console.log('[qa-v5] Saved:', s05c);

    // Final health assertions
    console.log('[qa-v5] Console errors:', chrome.consoleErrors.length, chrome.consoleErrors);
    console.log('[qa-v5] Page errors:', chrome.pageErrors.length, chrome.pageErrors);
    console.log('[qa-v5] Failed requests:', chrome.failedRequests.length, chrome.failedRequests);
    assert(chrome.consoleErrors.length === 0, `Console errors found: ${JSON.stringify(chrome.consoleErrors)}`);
    assert(chrome.pageErrors.length === 0, `Page errors found: ${JSON.stringify(chrome.pageErrors)}`);
    assert(chrome.failedRequests.length === 0, `Failed network requests: ${JSON.stringify(chrome.failedRequests)}`);
    assert(hygiene.missing.length === 0, `Missing manifest files: ${JSON.stringify(hygiene.missing)}`);
    assert(hygiene.magenta_failures.length === 0, `Magenta halo pixels found: ${JSON.stringify(hygiene.magenta_failures)}`);
    assert(hygiene.size_warnings.length === 0, `Cat PNG size warnings: ${JSON.stringify(hygiene.size_warnings)}`);

    console.log('[qa-v5] ALL AUTOMATED CHECKS PASSED:');
    for (const a of assertions) console.log('  - ' + a);
  } finally {
    await chrome.close();
    if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
    await new Promise((res) => server.close(() => res()));
    const free = await isPortFree(port);
    console.log(`[qa-v5] Port ${port} closed cleanly (PORT_${port}_FREE=${free}).`);
  }
}

main().then(() => {
  process.exit(0);
}).catch((err) => {
  console.error('[qa-v5] FATAL:', err);
  process.exit(1);
});
