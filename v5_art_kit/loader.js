/**
 * v5 Art Kit Asset Loader (loader.js)
 * Loads props_manifest.json (7 shells + 11 props) & cats_manifest.json (6 bodies + 6 hats),
 * with crisp muted-palette pixel-art fallback canvases while assets load.
 */
(function (global) {
  'use strict';

  const PALETTE = {
    ink: '#262430',
    space: '#141622',
    cream: '#E8DFCE',
    creamShade: '#CFC4B0',
    slateDark: '#3A4254',
    slate: '#586375',
    slateLight: '#7A8699',
    sage: '#6D8A6B',
    sageLight: '#8BA687',
    terracotta: '#C7744E',
    terracottaDark: '#995337',
    amber: '#E2B96F',
    amberSoft: '#F0D39A',
    glass: '#7999A6',
    navy: '#374761'
  };

  const DEFAULT_SHELLS = {
    wall_bright: { path: 'assets/shell/wall_bright.png', w: 216, h: 148, name: '标准亮舱', slot: 'shell' },
    wall_glass: { path: 'assets/shell/wall_glass.png', w: 216, h: 148, name: '玻璃温室', slot: 'shell' },
    wall_dark: { path: 'assets/shell/wall_dark.png', w: 216, h: 148, name: '停电暗舱', slot: 'shell' },
    spine_segment: { path: 'assets/shell/spine_segment.png', w: 104, h: 148, name: '中央脊柱井', slot: 'spine' },
    elevator_cab: { path: 'assets/shell/elevator_cab.png', w: 76, h: 92, name: '观光电梯厢', slot: 'elevator' },
    pod_sphere_shell: { path: 'assets/shell/pod_sphere_shell.png', w: 216, h: 168, name: '失重水球舱', slot: 'pod' },
    pod_dome_shell: { path: 'assets/shell/pod_dome_shell.png', w: 216, h: 168, name: '观星穹顶舱', slot: 'pod' }
  };

  const DEFAULT_PROPS = {
    reactor: { path: 'assets/props/prop_reactor.png', w: 92, h: 96, slot: 'floor', name: '反应炉' },
    ramen_bar: { path: 'assets/props/prop_ramen_bar.png', w: 112, h: 86, slot: 'floor', name: '鱼拉面吧' },
    planter: { path: 'assets/props/prop_planter.png', w: 96, h: 72, slot: 'floor', name: '猫草花槽' },
    hanging_pots: { path: 'assets/props/prop_hanging_pots.png', w: 96, h: 52, slot: 'ceiling', name: '吊盆' },
    cardboard: { path: 'assets/props/prop_cardboard.png', w: 92, h: 74, slot: 'floor', name: '纸箱窝' },
    workbench: { path: 'assets/props/prop_workbench.png', w: 106, h: 88, slot: 'floor', name: '工作台' },
    window: { path: 'assets/props/prop_window.png', w: 56, h: 56, slot: 'wall', name: '圆舷窗' },
    fish_sign: { path: 'assets/props/prop_fish_sign.png', w: 68, h: 42, slot: 'wall', name: '小鱼牌' },
    telescope: { path: 'assets/props/prop_telescope.png', w: 88, h: 86, slot: 'floor', name: '望远镜' },
    top_crane: { path: 'assets/props/prop_top_crane.png', w: 140, h: 96, slot: 'roof', name: '电磁截留钩' },
    blindbox: { path: 'assets/props/prop_blindbox.png', w: 72, h: 72, slot: 'space', name: '星际盲盒' }
  };

  const DEFAULT_BODIES = {
    cream: { path: 'assets/cats/body_cream.png', w: 128, h: 128, name: '奶油猫', footAnchor: [0.5, 0.92], hatOffsetY: 0 },
    ginger: { path: 'assets/cats/body_ginger.png', w: 128, h: 128, name: '橘虎斑', footAnchor: [0.5, 0.92], hatOffsetY: 0 },
    calico: { path: 'assets/cats/body_calico.png', w: 128, h: 128, name: '三花猫', footAnchor: [0.5, 0.92], hatOffsetY: 0 },
    tuxedo: { path: 'assets/cats/body_tuxedo.png', w: 128, h: 128, name: '奶牛猫', footAnchor: [0.5, 0.92], hatOffsetY: 0 },
    tabby: { path: 'assets/cats/body_tabby.png', w: 128, h: 128, name: '灰条纹', footAnchor: [0.5, 0.92], hatOffsetY: 0 },
    eva: { path: 'assets/cats/body_eva.png', w: 128, h: 128, name: '宇航服猫', footAnchor: [0.5, 0.92], hatOffsetY: 0 }
  };

  const DEFAULT_HATS = {
    beanie: { path: 'assets/cats/hat_beanie.png', w: 128, h: 128, name: '毛线帽', hatOffsetY: 0 },
    chef: { path: 'assets/cats/hat_chef.png', w: 128, h: 128, name: '厨师帽', hatOffsetY: 0 },
    hardhat: { path: 'assets/cats/hat_hardhat.png', w: 128, h: 128, name: '安全帽', hatOffsetY: 0 },
    goggles: { path: 'assets/cats/hat_goggles.png', w: 128, h: 128, name: '护目镜', hatOffsetY: 0 },
    captain: { path: 'assets/cats/hat_captain.png', w: 128, h: 128, name: '舰长帽', hatOffsetY: 0 },
    helmet: { path: 'assets/cats/hat_helmet.png', w: 128, h: 128, name: '宇航头盔', hatOffsetY: 0 }
  };

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    return { c, ctx };
  }

  function pxRect(ctx, x, y, w, h, fill, stroke) {
    if (fill) {
      ctx.fillStyle = fill;
      ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
    }
    if (stroke) {
      ctx.fillStyle = stroke;
      const rx = Math.round(x), ry = Math.round(y), rw = Math.round(w), rh = Math.round(h);
      ctx.fillRect(rx, ry, rw, 2);
      ctx.fillRect(rx, ry + rh - 2, rw, 2);
      ctx.fillRect(rx, ry, 2, rh);
      ctx.fillRect(rx + rw - 2, ry, 2, rh);
    }
  }

  function createFallbackShell(key, meta) {
    const w = meta.w || 216;
    const h = meta.h || 148;
    const { c, ctx } = makeCanvas(w, h);

    if (key === 'wall_bright' || key === 'wall_glass' || key === 'wall_dark') {
      const isDark = key === 'wall_dark';
      const isGlass = key === 'wall_glass';
      // Outer riveted bulkhead frame
      pxRect(ctx, 2, 2, w - 4, h - 4, isDark ? '#23283A' : (isGlass ? 'rgba(121,153,166,0.22)' : PALETTE.cream), PALETTE.ink);
      // Inner bevel
      pxRect(ctx, 6, 6, w - 12, h - 14, isDark ? '#1D2130' : (isGlass ? 'rgba(121,153,166,0.16)' : '#DDD2BF'), isDark ? '#323A4F' : PALETTE.slate);
      if (isGlass) {
        // Arched conservatory mullions
        ctx.fillStyle = PALETTE.slate;
        ctx.fillRect(Math.round(w * 0.34), 8, 4, h - 22);
        ctx.fillRect(Math.round(w * 0.66), 8, 4, h - 22);
        ctx.fillRect(8, Math.round(h * 0.36), w - 16, 4);
      } else {
        // Subtle panel seam lines
        ctx.fillStyle = isDark ? '#272E42' : '#CFC3AE';
        ctx.fillRect(Math.round(w * 0.33), 14, 2, h - 32);
        ctx.fillRect(Math.round(w * 0.67), 14, 2, h - 32);
      }
      // Floor deck
      pxRect(ctx, 4, h - 18, w - 8, 14, isDark ? '#2B3144' : PALETTE.slate, PALETTE.ink);
      // Ceiling lamp strip or standby LED
      if (isDark) {
        pxRect(ctx, w - 26, 18, 8, 6, PALETTE.terracotta, PALETTE.ink);
      } else {
        pxRect(ctx, Math.round(w * 0.25), 8, Math.round(w * 0.5), 8, PALETTE.amberSoft, PALETTE.ink);
      }
      return c;
    }

    if (key === 'spine_segment') {
      pxRect(ctx, 4, 0, w - 8, h, 'rgba(58,66,84,0.34)', PALETTE.ink);
      pxRect(ctx, 6, 0, 12, h, PALETTE.slate, PALETTE.ink);
      pxRect(ctx, w - 18, 0, 12, h, PALETTE.slate, PALETTE.ink);
      // Vertical rails & power cable
      ctx.fillStyle = PALETTE.slateLight;
      ctx.fillRect(24, 0, 4, h);
      ctx.fillRect(w - 28, 0, 4, h);
      ctx.fillStyle = PALETTE.amber;
      ctx.fillRect(Math.round(w / 2) - 2, 0, 4, h);
      // Cross braces
      ctx.fillStyle = PALETTE.slateDark;
      ctx.fillRect(18, 22, w - 36, 6);
      ctx.fillRect(18, h - 28, w - 36, 6);
      return c;
    }

    if (key === 'elevator_cab') {
      pxRect(ctx, 4, 4, w - 8, h - 8, PALETTE.slate, PALETTE.ink);
      pxRect(ctx, 10, 14, w - 20, h - 32, 'rgba(232,223,206,0.45)', PALETTE.ink);
      pxRect(ctx, 16, 8, w - 32, 6, PALETTE.amber, PALETTE.ink);
      pxRect(ctx, 6, h - 16, w - 12, 10, PALETTE.terracotta, PALETTE.ink);
      return c;
    }

    if (key === 'pod_sphere_shell') {
      const cx = Math.round(w * 0.54);
      const cy = Math.round(h * 0.5);
      const r = Math.round(Math.min(w, h) * 0.44);
      // Left docking collar
      pxRect(ctx, 0, cy - 28, 34, 56, PALETTE.slate, PALETTE.ink);
      // Glass sphere
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = PALETTE.slateLight;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(121,153,166,0.38)';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 8, 0, Math.PI * 2);
      ctx.fill();
      return c;
    }

    if (key === 'pod_dome_shell') {
      const cx = Math.round(w * 0.52);
      const baseY = h - 22;
      const r = Math.round(w * 0.42);
      pxRect(ctx, 0, baseY - 46, 28, 52, PALETTE.slate, PALETTE.ink);
      ctx.fillStyle = PALETTE.ink;
      ctx.beginPath();
      ctx.arc(cx, baseY, r + 4, Math.PI, 0);
      ctx.fill();
      ctx.fillStyle = 'rgba(121,153,166,0.34)';
      ctx.beginPath();
      ctx.arc(cx, baseY, r - 4, Math.PI, 0);
      ctx.fill();
      pxRect(ctx, 12, baseY - 4, w - 20, 22, PALETTE.slate, PALETTE.ink);
      return c;
    }

    pxRect(ctx, 4, 4, w - 8, h - 8, PALETTE.slate, PALETTE.ink);
    return c;
  }

  function createFallbackProp(key, meta) {
    const w = meta.w || 88;
    const h = meta.h || 80;
    const { c, ctx } = makeCanvas(w, h);

    switch (key) {
      case 'reactor':
        pxRect(ctx, 16, 12, w - 32, h - 18, PALETTE.slate, PALETTE.ink);
        pxRect(ctx, 26, 22, w - 52, h - 42, PALETTE.amber, PALETTE.ink);
        pxRect(ctx, 10, h - 14, w - 20, 12, PALETTE.slateDark, PALETTE.ink);
        break;
      case 'ramen_bar':
        pxRect(ctx, 8, h - 42, w - 16, 40, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, 4, h - 48, w - 8, 10, PALETTE.cream, PALETTE.ink);
        pxRect(ctx, 22, h - 60, 22, 12, PALETTE.cream, PALETTE.ink);
        pxRect(ctx, w - 44, h - 60, 22, 12, PALETTE.cream, PALETTE.ink);
        break;
      case 'planter':
        pxRect(ctx, 12, h - 32, w - 24, 30, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, 18, h - 58, 22, 28, PALETTE.sage, PALETTE.ink);
        pxRect(ctx, 38, h - 66, 24, 36, PALETTE.sageLight, PALETTE.ink);
        pxRect(ctx, 56, h - 54, 22, 24, PALETTE.sage, PALETTE.ink);
        break;
      case 'hanging_pots':
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(26, 0, 3, 20);
        ctx.fillRect(w - 29, 0, 3, 24);
        pxRect(ctx, 14, 18, 26, 20, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, 18, 12, 18, 10, PALETTE.sage, PALETTE.ink);
        pxRect(ctx, w - 40, 22, 26, 20, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, w - 36, 16, 18, 10, PALETTE.sageLight, PALETTE.ink);
        break;
      case 'cardboard':
        pxRect(ctx, 10, h - 38, 44, 36, '#C2A37E', PALETTE.ink);
        pxRect(ctx, 42, h - 52, 40, 50, '#B3916C', PALETTE.ink);
        pxRect(ctx, 16, h - 44, 30, 8, PALETTE.terracotta, PALETTE.ink);
        break;
      case 'workbench':
        pxRect(ctx, 10, 8, w - 20, 34, PALETTE.slateLight, PALETTE.ink);
        pxRect(ctx, 6, h - 40, w - 12, 10, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, 12, h - 30, 12, 28, PALETTE.slateDark, PALETTE.ink);
        pxRect(ctx, w - 24, h - 30, 12, 28, PALETTE.slateDark, PALETTE.ink);
        break;
      case 'window': {
        const cx = Math.round(w / 2), cy = Math.round(h / 2), r = Math.round(Math.min(w, h) * 0.42);
        ctx.fillStyle = PALETTE.ink;
        ctx.beginPath(); ctx.arc(cx, cy, r + 3, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.slateLight;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.space;
        ctx.beginPath(); ctx.arc(cx, cy, r - 6, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = PALETTE.amberSoft;
        ctx.fillRect(cx - 5, cy - 4, 3, 3);
        ctx.fillRect(cx + 4, cy + 3, 2, 2);
        break;
      }
      case 'fish_sign':
        pxRect(ctx, 6, 8, w - 12, h - 14, PALETTE.cream, PALETTE.ink);
        pxRect(ctx, 16, 16, w - 34, h - 30, PALETTE.terracotta, PALETTE.ink);
        break;
      case 'telescope':
        pxRect(ctx, 20, 18, 48, 16, PALETTE.amber, PALETTE.ink);
        ctx.fillStyle = PALETTE.ink;
        ctx.fillRect(42, 34, 4, h - 36);
        ctx.fillRect(28, 46, 4, h - 48);
        ctx.fillRect(56, 46, 4, h - 48);
        break;
      case 'top_crane':
        pxRect(ctx, 24, h - 22, w - 48, 20, PALETTE.slate, PALETTE.ink);
        pxRect(ctx, Math.round(w * 0.44), 18, 16, h - 38, PALETTE.slateLight, PALETTE.ink);
        pxRect(ctx, Math.round(w * 0.44), 14, 52, 14, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, Math.round(w * 0.74), 28, 12, 26, PALETTE.amber, PALETTE.ink);
        break;
      case 'blindbox':
        pxRect(ctx, 10, 10, w - 20, h - 20, PALETTE.cream, PALETTE.ink);
        pxRect(ctx, 10, 10, w - 20, 16, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, Math.round(w / 2) - 8, Math.round(h / 2) - 4, 16, 16, PALETTE.amber, PALETTE.ink);
        break;
      default:
        pxRect(ctx, 10, 10, w - 20, h - 20, PALETTE.slateLight, PALETTE.ink);
    }
    return c;
  }

  function createFallbackBody(key) {
    const { c, ctx } = makeCanvas(128, 128);
    const coats = {
      cream: ['#EFE7D6', '#DDD1BC'],
      ginger: ['#D68957', '#B5663B'],
      calico: ['#EFE7D6', '#C7744E'],
      tuxedo: ['#3E4352', '#EFE7D6'],
      tabby: ['#8A919E', '#626A78'],
      eva: ['#E8DFCE', '#C7744E']
    };
    const [primary, secondary] = coats[key] || coats.cream;

    // 2-head-tall chibi proportions: head y=42..92, tiny body y=88..116, feet touch y=118
    // Ears
    pxRect(ctx, 36, 36, 14, 16, primary, PALETTE.ink);
    pxRect(ctx, 78, 36, 14, 16, primary, PALETTE.ink);
    // Big round head
    pxRect(ctx, 32, 44, 64, 48, primary, PALETTE.ink);
    if (key === 'calico') {
      pxRect(ctx, 36, 48, 22, 18, secondary, null);
      pxRect(ctx, 74, 48, 18, 16, '#434959', null);
    } else if (key === 'tuxedo') {
      pxRect(ctx, 36, 68, 56, 20, secondary, null);
    }
    // Minimalist dot eyes & tiny nose
    ctx.fillStyle = PALETTE.ink;
    ctx.fillRect(48, 66, 6, 8);
    ctx.fillRect(74, 66, 6, 8);
    ctx.fillStyle = PALETTE.terracotta;
    ctx.fillRect(61, 74, 6, 4);
    // Stubby chibi body
    const bodyW = key === 'eva' ? 56 : 40;
    const bodyX = 64 - bodyW / 2;
    pxRect(ctx, bodyX, 90, bodyW, 24, key === 'eva' ? secondary : primary, PALETTE.ink);
    // Tiny feet touching y=118
    pxRect(ctx, 48, 110, 12, 8, secondary, PALETTE.ink);
    pxRect(ctx, 68, 110, 12, 8, secondary, PALETTE.ink);
    return c;
  }

  function createFallbackHat(key) {
    const { c, ctx } = makeCanvas(128, 128);
    switch (key) {
      case 'beanie':
        pxRect(ctx, 32, 24, 64, 24, PALETTE.terracotta, PALETTE.ink);
        pxRect(ctx, 28, 40, 72, 10, PALETTE.terracottaDark, PALETTE.ink);
        break;
      case 'chef':
        pxRect(ctx, 34, 14, 60, 28, PALETTE.cream, PALETTE.ink);
        pxRect(ctx, 36, 36, 56, 12, PALETTE.creamShade, PALETTE.ink);
        break;
      case 'hardhat':
        pxRect(ctx, 32, 24, 64, 22, PALETTE.amber, PALETTE.ink);
        pxRect(ctx, 24, 40, 80, 8, PALETTE.amber, PALETTE.ink);
        break;
      case 'goggles':
        pxRect(ctx, 30, 34, 68, 14, PALETTE.slateDark, PALETTE.ink);
        pxRect(ctx, 38, 32, 22, 18, PALETTE.amber, PALETTE.ink);
        pxRect(ctx, 68, 32, 22, 18, PALETTE.amber, PALETTE.ink);
        break;
      case 'captain':
        pxRect(ctx, 28, 22, 72, 20, PALETTE.navy, PALETTE.ink);
        pxRect(ctx, 34, 40, 60, 8, PALETTE.ink, PALETTE.ink);
        pxRect(ctx, 60, 28, 8, 8, PALETTE.amber, null);
        break;
      case 'helmet':
        ctx.strokeStyle = PALETTE.ink;
        ctx.lineWidth = 4;
        ctx.fillStyle = 'rgba(200, 228, 238, 0.22)';
        ctx.beginPath();
        ctx.arc(64, 64, 42, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        pxRect(ctx, 34, 88, 60, 10, PALETTE.slateLight, PALETTE.ink);
        break;
      default:
        break;
    }
    return c;
  }

  function normalizePath(rawPath, fallbackPath) {
    const p = rawPath || fallbackPath || '';
    if (!p) return '';
    if (/^(https?:)?\//.test(p) || p.startsWith('./')) return p;
    return './' + p.replace(/^(\.\/)+/, '');
  }

  function loadImage(url) {
    return new Promise((resolve) => {
      if (!url) {
        resolve({ ok: false, img: null });
        return;
      }
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0 && img.naturalHeight > 0) {
          resolve({ ok: true, img });
        } else {
          resolve({ ok: false, img: null });
        }
      };
      img.onerror = () => resolve({ ok: false, img: null });
      img.src = url;
    });
  }

  async function fetchJsonSafe(url) {
    try {
      const res = await fetch(url, { cache: 'no-cache' });
      if (!res.ok) return null;
      return await res.json();
    } catch (_) {
      return null;
    }
  }

  const registry = {
    ready: false,
    manifestsLoaded: { props: false, cats: false },
    shell: {},
    props: {},
    bodies: {},
    hats: {}
  };

  function seedFallbacks() {
    Object.keys(DEFAULT_SHELLS).forEach((k) => {
      const meta = Object.assign({ key: k }, DEFAULT_SHELLS[k]);
      registry.shell[k] = {
        key: k,
        category: 'shell',
        meta,
        img: null,
        fallback: createFallbackShell(k, meta),
        status: 'fallback',
        naturalWidth: 0,
        naturalHeight: 0
      };
    });
    Object.keys(DEFAULT_PROPS).forEach((k) => {
      const meta = Object.assign({ key: k }, DEFAULT_PROPS[k]);
      registry.props[k] = {
        key: k,
        category: 'props',
        meta,
        img: null,
        fallback: createFallbackProp(k, meta),
        status: 'fallback',
        naturalWidth: 0,
        naturalHeight: 0
      };
    });
    Object.keys(DEFAULT_BODIES).forEach((k) => {
      const meta = Object.assign({ key: k }, DEFAULT_BODIES[k]);
      registry.bodies[k] = {
        key: k,
        category: 'bodies',
        meta,
        img: null,
        fallback: createFallbackBody(k),
        status: 'fallback',
        naturalWidth: 0,
        naturalHeight: 0
      };
    });
    Object.keys(DEFAULT_HATS).forEach((k) => {
      const meta = Object.assign({ key: k }, DEFAULT_HATS[k]);
      registry.hats[k] = {
        key: k,
        category: 'hats',
        meta,
        img: null,
        fallback: createFallbackHat(k),
        status: 'fallback',
        naturalWidth: 0,
        naturalHeight: 0
      };
    });
  }

  seedFallbacks();

  function mergeManifestSection(targetBucket, manifestSection, defaultSection) {
    if (!manifestSection || typeof manifestSection !== 'object') return;
    Object.keys(manifestSection).forEach((k) => {
      const incoming = manifestSection[k];
      if (!incoming || typeof incoming !== 'object') return;
      const base = targetBucket[k]
        ? targetBucket[k].meta
        : Object.assign({ key: k }, (defaultSection && defaultSection[k]) || {});
      const merged = Object.assign({}, base, incoming, {
        key: k,
        path: incoming.path || incoming.file || incoming.src || base.path
      });
      if (!targetBucket[k]) {
        targetBucket[k] = {
          key: k,
          category: base.category || 'props',
          meta: merged,
          img: null,
          fallback: createFallbackProp(k, merged),
          status: 'fallback',
          naturalWidth: 0,
          naturalHeight: 0
        };
      } else {
        targetBucket[k].meta = merged;
      }
    });
  }

  async function loadAll(onProgress) {
    const [propsManifest, catsManifest] = await Promise.all([
      fetchJsonSafe('./assets/props_manifest.json'),
      fetchJsonSafe('./assets/cats_manifest.json')
    ]);

    if (propsManifest) {
      registry.manifestsLoaded.props = true;
      mergeManifestSection(registry.shell, propsManifest.shell || propsManifest.shells, DEFAULT_SHELLS);
      mergeManifestSection(registry.props, propsManifest.props, DEFAULT_PROPS);
    }

    if (catsManifest) {
      registry.manifestsLoaded.cats = true;
      const bodiesSrc = catsManifest.bodies || (catsManifest.cats && catsManifest.cats.bodies);
      const hatsSrc = catsManifest.hats || (catsManifest.cats && catsManifest.cats.hats);
      const globalAnchor = catsManifest.footAnchor || [0.5, 0.92];
      const globalHatOffsetY = typeof catsManifest.hatOffsetY === 'number' ? catsManifest.hatOffsetY : 0;

      mergeManifestSection(registry.bodies, bodiesSrc, DEFAULT_BODIES);
      mergeManifestSection(registry.hats, hatsSrc, DEFAULT_HATS);

      Object.values(registry.bodies).forEach((entry) => {
        if (!entry.meta.footAnchor) entry.meta.footAnchor = globalAnchor;
        if (typeof entry.meta.hatOffsetY !== 'number') entry.meta.hatOffsetY = globalHatOffsetY;
      });
      Object.values(registry.hats).forEach((entry) => {
        if (typeof entry.meta.hatOffsetY !== 'number') entry.meta.hatOffsetY = globalHatOffsetY;
      });
    }

    const allEntries = [
      ...Object.values(registry.shell),
      ...Object.values(registry.props),
      ...Object.values(registry.bodies),
      ...Object.values(registry.hats)
    ];

    let done = 0;
    await Promise.all(
      allEntries.map(async (entry) => {
        const url = normalizePath(entry.meta.path);
        const result = await loadImage(url);
        if (result.ok) {
          entry.img = result.img;
          entry.status = 'loaded';
          entry.naturalWidth = result.img.naturalWidth;
          entry.naturalHeight = result.img.naturalHeight;
          if (!entry.meta.w) entry.meta.w = result.img.naturalWidth;
          if (!entry.meta.h) entry.meta.h = result.img.naturalHeight;
        } else {
          entry.status = 'fallback';
        }
        done += 1;
        if (typeof onProgress === 'function') {
          onProgress(done, allEntries.length);
        }
      })
    );

    registry.ready = true;
    return getStatus();
  }

  function getDrawable(entry) {
    if (!entry) return null;
    return entry.img || entry.fallback;
  }

  function getStatus() {
    const buckets = [
      ['shell', registry.shell],
      ['props', registry.props],
      ['bodies', registry.bodies],
      ['hats', registry.hats]
    ];
    let total = 0;
    let loadedCount = 0;
    let fallbackCount = 0;
    const items = {};
    buckets.forEach(([bName, bucket]) => {
      items[bName] = {};
      Object.keys(bucket).forEach((k) => {
        const e = bucket[k];
        total += 1;
        if (e.status === 'loaded') loadedCount += 1;
        else fallbackCount += 1;
        items[bName][k] = {
          status: e.status,
          path: e.meta.path,
          name: e.meta.name || k,
          naturalWidth: e.naturalWidth,
          naturalHeight: e.naturalHeight,
          slot: e.meta.slot || bName
        };
      });
    });

    return {
      ready: registry.ready,
      total,
      loadedCount,
      fallbackCount,
      allPngLoaded: total > 0 && loadedCount === total,
      manifestsLoaded: Object.assign({}, registry.manifestsLoaded),
      items
    };
  }

  global.ArtKitLoader = {
    PALETTE,
    DEFAULT_SHELLS,
    DEFAULT_PROPS,
    DEFAULT_BODIES,
    DEFAULT_HATS,
    registry,
    loadAll,
    getDrawable,
    getShell: (k) => registry.shell[k] || null,
    getProp: (k) => registry.props[k] || null,
    getBody: (k) => registry.bodies[k] || null,
    getHat: (k) => registry.hats[k] || null,
    getStatus
  };
})(window);
