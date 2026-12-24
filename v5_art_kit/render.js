/**
 * v5 Art Kit Renderer (render.js)
 * Crisp pixel-art modular space station renderer (360x640 logical, DPR 2, imageSmoothingEnabled = false).
 * Exact 1:1 native 2x pixel alignment against props_manifest.json & cats_manifest.json.
 */
(function (global) {
  'use strict';

  const LOGICAL_W = 360;
  const LOGICAL_H = 640;

  // Unified architectural spine & deck grid (1x logical = 0.5x of 2x source PNGs)
  const SPINE_X = 154;
  const SPINE_W = 52;
  const ROOM_W = 108;
  const ROOM_H = 74;
  const DECK_START_Y = 164;
  const DECK_STEP_Y = 74;

  // Room interior coordinates (from props_manifest roomInner / 2)
  const ROOM_INNER_LEFT = 8;
  const ROOM_INNER_RIGHT = 100;
  const ROOM_INNER_W = ROOM_INNER_RIGHT - ROOM_INNER_LEFT; // 92px
  const ROOM_FLOOR_OFFSET = 64; // floorY 128 / 2
  const ROOM_CEIL_OFFSET = 9;   // ceilY 18 / 2

  // Cat render scale: 128x128 sprites have exact 4x4 art pixel blocks (32x32 art grid).
  // On DPR=2 canvas, 48 logical = 96 physical (3x3 exact physical px/art-px) across all room & EVA cats,
  // and 32 logical = 64 physical (2x2 exact) inside the elevator cabin.
  const CAT_DRAW_SIZE = 48;
  const EVA_CAT_DRAW_SIZE = 48;
  const ELEVATOR_CAT_DRAW_SIZE = 32;

  const COLORS = {
    space: '#141622',
    ink: '#262430',
    cream: '#E8DFCE',
    slateDark: '#363D4E',
    slate: '#586375',
    slateLight: '#7A8699',
    sage: '#6D8A6B',
    terracotta: '#C7744E',
    amber: '#E2B96F',
    bubble: '#9CBCC6'
  };

  function getRoomRect(room) {
    const y = DECK_START_Y + room.deck * DECK_STEP_Y;
    if (room.kind === 'pod_sphere') {
      // Aspect-preserved 96x74 fits strictly inside 74px deck band with 0 overlap above/below
      // Built-in left docking flange at x=0 welds flush onto central spine at SPINE_X+SPINE_W-2
      return {
        x: SPINE_X + SPINE_W - 2,
        y: y,
        w: 96,
        h: 74,
        floorY: y + 54,
        sphereCx: SPINE_X + SPINE_W - 2 + 54,
        sphereCy: y + 37,
        sphereR: 30
      };
    }
    if (room.kind === 'pod_dome') {
      // Source 216x168 has opaque y=8..159 (4..79.5 logical). At 104x80 placed at y-3,
      // opaque bounds span y+1..y+73 => strictly inside 74px deck band with 0 overlap!
      const podY = y - 3;
      const podH = 80;
      const floorY = podY + Math.round((130 / 168) * podH); // y + 59
      return {
        x: SPINE_X + SPINE_W - 2,
        y: podY,
        w: 104,
        h: podH,
        floorY
      };
    }
    const x = room.side === 'left' ? SPINE_X - ROOM_W : SPINE_X + SPINE_W;
    return {
      x,
      y,
      w: ROOM_W,
      h: ROOM_H,
      floorY: y + ROOM_FLOOR_OFFSET,
      ceilY: y + (room.shell === 'wall_glass' ? 10 : ROOM_CEIL_OFFSET)
    };
  }

  function drawPixelSprite(ctx, entry, dx, dy, dw, dh) {
    const img = global.ArtKitLoader.getDrawable(entry);
    if (!img) return;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(img, Math.round(dx), Math.round(dy), Math.round(dw), Math.round(dh));
  }

  function nativeLogicalSize(entry, fallbackW, fallbackH) {
    const srcW = (entry && (entry.naturalWidth || (entry.meta && entry.meta.w))) || (fallbackW * 2);
    const srcH = (entry && (entry.naturalHeight || (entry.meta && entry.meta.h))) || (fallbackH * 2);
    return {
      w: Math.max(8, Math.round(srcW / 2)),
      h: Math.max(8, Math.round(srcH / 2))
    };
  }

  function drawStarfield(ctx, state) {
    ctx.fillStyle = COLORS.space;
    ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

    // Subtle deep-space banded nebula tint (muted indigo, zero garish neon)
    ctx.fillStyle = 'rgba(42, 49, 74, 0.22)';
    ctx.fillRect(0, 42, LOGICAL_W, 128);
    ctx.fillStyle = 'rgba(36, 44, 66, 0.15)';
    ctx.fillRect(0, 320, LOGICAL_W, 170);

    const t = state.time;
    const scrollParallax = state.scrollY * 0.25;

    for (let i = 0; i < state.stars.length; i++) {
      const s = state.stars[i];
      const twinkle = 0.45 + 0.55 * Math.sin(t * s.speed + s.phase);
      const sy = ((s.y - scrollParallax) % LOGICAL_H + LOGICAL_H) % LOGICAL_H;
      ctx.globalAlpha = twinkle * s.alpha;
      ctx.fillStyle = s.color;
      ctx.fillRect(Math.round(s.x), Math.round(sy), s.size, s.size);
      if (s.cross && twinkle > 0.82) {
        ctx.fillRect(Math.round(s.x) - 1, Math.round(sy), s.size + 2, 1);
        ctx.fillRect(Math.round(s.x), Math.round(sy) - 1, 1, s.size + 2);
      }
    }
    ctx.globalAlpha = 1;

    // Slow drifting muted space dust motes
    for (let i = 0; i < state.dust.length; i++) {
      const d = state.dust[i];
      const dx = ((d.x + t * d.vx) % (LOGICAL_W + 20) + (LOGICAL_W + 20)) % (LOGICAL_W + 20) - 10;
      const dy = ((d.y - state.scrollY * 0.4 + Math.sin(t * 0.7 + d.phase) * 3) % LOGICAL_H + LOGICAL_H) % LOGICAL_H;
      ctx.fillStyle = d.color;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(Math.round(dx), Math.round(dy), d.size, d.size);
    }
    ctx.globalAlpha = 1;
  }

  function drawStructuralBrackets(ctx, state) {
    // Lower spine docking pylon below Deck 3
    const bottomY = DECK_START_Y + 4 * DECK_STEP_Y;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(SPINE_X + 8, bottomY, SPINE_W - 16, 46);
    ctx.fillStyle = COLORS.slateDark;
    ctx.fillRect(SPINE_X + 10, bottomY, SPINE_W - 20, 42);
    ctx.fillStyle = COLORS.slate;
    ctx.fillRect(SPINE_X + 14, bottomY + 4, 6, 34);
    ctx.fillRect(SPINE_X + SPINE_W - 20, bottomY + 4, 6, 34);

    // Bottom thruster / navigation beacon
    const blink = Math.sin(state.time * 2.6) > 0;
    ctx.fillStyle = blink ? COLORS.amber : COLORS.terracotta;
    ctx.fillRect(SPINE_X + 23, bottomY + 36, 6, 4);
  }

  function drawSpineAndElevator(ctx, state) {
    const loader = global.ArtKitLoader;
    const spineEntry = loader.getShell('spine_segment');
    const cabEntry = loader.getShell('elevator_cab');

    // Draw 4 unified vertical spine segments (1:1 native 104x148 -> 52x74)
    for (let d = 0; d < 4; d++) {
      const sy = DECK_START_Y + d * DECK_STEP_Y;
      drawPixelSprite(ctx, spineEntry, SPINE_X, sy, SPINE_W, DECK_STEP_Y);
    }

    // Animated warm power-cable pulses flowing down the central spine's inner amber rails
    const shaftTop = DECK_START_Y + 4;
    const shaftLen = 4 * DECK_STEP_Y - 8;
    const pulseCount = 4;
    for (let i = 0; i < pulseCount; i++) {
      const frac = ((state.time * 0.24) + i / pulseCount) % 1;
      const py = Math.round(shaftTop + frac * shaftLen);
      ctx.fillStyle = 'rgba(226, 185, 111, 0.34)';
      ctx.fillRect(SPINE_X + 19, py - 1, 2, 7);
      ctx.fillRect(SPINE_X + 31, py - 1, 2, 7);
      ctx.fillStyle = COLORS.amber;
      ctx.fillRect(SPINE_X + 19, py, 2, 4);
      ctx.fillRect(SPINE_X + 31, py, 2, 4);
    }

    // Native elevator cabin size: 76x92 / 2 = 38x46
    const cabW = 38;
    const cabH = 46;
    const cabX = SPINE_X + Math.round((SPINE_W - cabW) / 2);
    const cabY = Math.round(state.elevator.y);

    // Elevator steel hoist cable
    ctx.fillStyle = COLORS.slateLight;
    ctx.fillRect(SPINE_X + 25, DECK_START_Y - 4, 2, Math.max(0, cabY - (DECK_START_Y - 4)));

    // Draw elevator cab sprite
    drawPixelSprite(ctx, cabEntry, cabX, cabY, cabW, cabH);

    // Draw passenger cat clearly visible through the elevator cabin window if riding
    if (state.elevator.passengerCatId) {
      const cat = state.cats.find((c) => c.id === state.elevator.passengerCatId);
      if (cat && cat.mode === 'riding') {
        drawCat(ctx, cat, SPINE_X + SPINE_W / 2, cabY + cabH - 6, ELEVATOR_CAT_DRAW_SIZE / CAT_DRAW_SIZE, state.time, false);
      }
    }
  }

  function drawTopCrown(ctx, state) {
    const loader = global.ArtKitLoader;
    const craneEntry = loader.getProp('top_crane');
    const blindboxEntry = loader.getProp('blindbox');

    // Sleek steel roof cap atop the central spine (welds crane base flush)
    const capY = DECK_START_Y - 5;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(SPINE_X - 4, capY, SPINE_W + 8, 7);
    ctx.fillStyle = COLORS.slate;
    ctx.fillRect(SPINE_X - 2, capY + 1, SPINE_W + 4, 4);
    ctx.fillStyle = COLORS.slateLight;
    ctx.fillRect(SPINE_X, capY + 2, SPINE_W, 1);

    // Small airlock hatch port on Deck 0 Left roof shoulder for EVA tether anchor
    const airlockX = SPINE_X - 16;
    const airlockY = DECK_START_Y - 7;
    ctx.fillStyle = COLORS.ink;
    ctx.fillRect(airlockX, airlockY, 12, 8);
    ctx.fillStyle = COLORS.slate;
    ctx.fillRect(airlockX + 1, airlockY + 1, 10, 6);
    ctx.fillStyle = COLORS.amber;
    ctx.fillRect(airlockX + 3, airlockY + 3, 3, 2);

    // Top grapple crane: native 148x112 / 2 = 74x56, bottom-aligned to capY + 2
    const craneSize = nativeLogicalSize(craneEntry, 74, 56);
    const craneBob = Math.round(Math.sin(state.time * 1.1) * 0.6);
    drawPixelSprite(
      ctx,
      craneEntry,
      SPINE_X + 2,
      capY - craneSize.h + 2 + craneBob,
      craneSize.w,
      craneSize.h
    );

    // Drifting interstellar supply blindbox: native 64x64 / 2 = 32x32
    const boxSize = nativeLogicalSize(blindboxEntry, 32, 32);
    const boxX = 276 + Math.sin(state.time * 0.55) * 8;
    const boxY = 84 + Math.cos(state.time * 0.85) * 6;
    drawPixelSprite(ctx, blindboxEntry, boxX, boxY, boxSize.w, boxSize.h);

    // Gentle muted pixel sparkle near blindbox
    if (Math.sin(state.time * 3.0) > 0.25) {
      ctx.fillStyle = COLORS.amber;
      ctx.fillRect(Math.round(boxX + boxSize.w + 2), Math.round(boxY + 4), 2, 2);
      ctx.fillStyle = COLORS.cream;
      ctx.fillRect(Math.round(boxX - 4), Math.round(boxY + boxSize.h - 8), 2, 2);
    }

    // Tethered bulky EVA cat gently floating outside airlock (upper-left)
    const evaCat = state.cats.find((c) => c.role === 'eva');
    if (evaCat) {
      const ex = 84 + Math.sin(state.time * 0.72) * 7;
      const ey = 138 + Math.cos(state.time * 1.05) * 4;

      // Pixel-stepped safety tether cable from airlock port to EVA cat backpack
      drawPixelTether(ctx, airlockX + 2, airlockY + 4, ex + 7, ey - 14, state.time);
      drawCat(ctx, evaCat, ex, ey, EVA_CAT_DRAW_SIZE / CAT_DRAW_SIZE, state.time, true);
    }
  }

  function drawPixelTether(ctx, x0, y0, x1, y1, t) {
    const steps = 22;
    const sag = 10 + Math.sin(t * 1.35) * 2;
    ctx.fillStyle = COLORS.ink;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = x0 + (x1 - x0) * u;
      const py = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag;
      ctx.fillRect(Math.round(px) - 1, Math.round(py) - 1, 3, 3);
    }
    ctx.fillStyle = COLORS.cream;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps;
      const px = x0 + (x1 - x0) * u;
      const py = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag;
      ctx.fillRect(Math.round(px), Math.round(py), 1, 1);
    }
  }

  function drawRoom(ctx, room, state) {
    const loader = global.ArtKitLoader;
    const rect = getRoomRect(room);
    const t = state.time;

    const lightProg = room.lightUpProgress;
    const isEffectivelyDark = room.shell === 'wall_dark' && lightProg < 0.35;

    // 1. Architectural Empty Shell
    const shellKey = isEffectivelyDark ? 'wall_dark' : room.shell;
    const shellEntry = loader.getShell(shellKey);
    drawPixelSprite(ctx, shellEntry, rect.x, rect.y, rect.w, rect.h);

    // 3-step warm light-up sweep overlay
    if (room.lightingUp && lightProg < 1) {
      if (lightProg < 0.35) {
        const flicker = Math.floor(lightProg * 28) % 2 === 0 ? 0.58 : 0.2;
        ctx.fillStyle = `rgba(226, 185, 111, ${flicker})`;
        ctx.fillRect(rect.x + 22, rect.y + 8, rect.w - 44, 5);
      } else if (lightProg < 0.75) {
        const sweepH = Math.round((1 - (lightProg - 0.35) / 0.4) * (rect.h - 14));
        ctx.fillStyle = 'rgba(20, 22, 34, 0.54)';
        ctx.fillRect(rect.x + 6, rect.y + rect.h - 9 - sweepH, rect.w - 12, sweepH);
      }
    }

    // Dormant dark chamber: tiny pulsing amber standby LED (matches wall_dark inner left LED)
    if (isEffectivelyDark) {
      const ledOn = Math.sin(t * 2.2 + room.deck + (room.side === 'left' ? 0 : 1.6)) > 0.1;
      ctx.fillStyle = ledOn ? COLORS.amber : COLORS.terracotta;
      ctx.fillRect(rect.x + 16, rect.y + 34, 3, 3);
      return;
    }

    const isGlass = room.shell === 'wall_glass';
    const innerPad = isGlass ? 13 : ROOM_INNER_LEFT;
    const innerLeft = rect.x + innerPad;
    const innerRight = rect.x + (ROOM_W - innerPad);
    const innerW = innerRight - innerLeft;
    const ceilY = rect.ceilY || (rect.y + ROOM_CEIL_OFFSET);

    const hasCeiling = room.kind === 'standard' && room.props.ceiling && room.props.ceiling !== 'none';
    const wallProp = room.props.wall;

    // 2 & 3. Wall Props + Ceiling Props in strictly non-overlapping horizontal zones
    if (room.kind === 'standard') {
      const hasWall = wallProp && wallProp !== 'none';
      if (wallProp === 'both' && hasCeiling) {
        // Strictly 3 disjoint horizontal zones: left=fish_sign, center=hanging_pots, right=window
        const signEntry = loader.getProp('fish_sign');
        const potEntry = loader.getProp(room.props.ceiling);
        const winEntry = loader.getProp('window');

        const signW = isGlass ? 24 : 26;
        const signH = Math.round(signW * (46 / 62));
        const potW = 24;
        const potH = Math.round(potW * (56 / 60));
        const winW = isGlass ? 24 : 26;
        const winH = winW;

        const signX = innerLeft + 1;
        const winX = innerRight - winW - 1;
        const potZoneLeft = signX + signW + 2;
        const potZoneRight = winX - 2;
        const potBaseX = Math.round((potZoneLeft + potZoneRight - potW) / 2);
        const maxSway = Math.max(0, Math.min(1, Math.floor((potZoneRight - potZoneLeft - potW) / 2)));
        const potSway = maxSway > 0 ? Math.round(Math.sin(t * 1.4 + room.deck) * maxSway) : 0;

        drawPixelSprite(ctx, signEntry, signX, ceilY + 6, signW, signH);
        drawPixelSprite(ctx, winEntry, winX, ceilY + 5, winW, winH);
        drawPixelSprite(ctx, potEntry, potBaseX + potSway, ceilY, potW, potH);
      } else {
        if (hasWall) {
          if (wallProp === 'both') {
            const signEntry = loader.getProp('fish_sign');
            const winEntry = loader.getProp('window');
            const ssRaw = nativeLogicalSize(signEntry, 31, 23);
            const ss = isGlass ? { w: 28, h: 21 } : ssRaw;
            const ws = nativeLogicalSize(winEntry, 26, 26);
            drawPixelSprite(ctx, signEntry, innerLeft + 4, ceilY + 2, ss.w, ss.h);
            drawPixelSprite(ctx, winEntry, innerRight - ws.w - 4, ceilY + 5, ws.w, ws.h);
          } else {
            const entry = loader.getProp(wallProp);
            const sz = nativeLogicalSize(entry, 26, 26);
            const wx = hasCeiling
              ? innerRight - sz.w - 4
              : rect.x + Math.round((rect.w - sz.w) / 2);
            const wy = wallProp === 'fish_sign' ? ceilY + 2 : ceilY + 5;
            drawPixelSprite(ctx, entry, wx, wy, sz.w, sz.h);
          }
        }

        if (hasCeiling) {
          const entry = loader.getProp(room.props.ceiling);
          const rawSz = nativeLogicalSize(entry, 30, 28);
          const sz = isGlass ? { w: 26, h: 24 } : rawSz;
          const sway = Math.round(Math.sin(t * 1.4 + room.deck) * 1);
          const cx = hasWall
            ? innerLeft + 5
            : rect.x + Math.round((rect.w - sz.w) / 2);
          drawPixelSprite(ctx, entry, cx + sway, ceilY, sz.w, sz.h);
        }
      }
    }

    // 4. Floor Props (exact 1:1 native pixel scale whenever pair fits inside 92px interior!)
    const propAlpha = room.lightingUp && lightProg < 0.75 ? Math.max(0.15, (lightProg - 0.35) / 0.4) : 1;
    ctx.save();
    ctx.globalAlpha = propAlpha;

    if (room.kind === 'standard') {
      const leftKey = room.props.leftFloor;
      const rightKey = room.props.rightFloor;
      const hasLeft = leftKey && leftKey !== 'none';
      const hasRight = rightKey && rightKey !== 'none';

      if (hasLeft && hasRight) {
        const eL = loader.getProp(leftKey);
        const eR = loader.getProp(rightKey);
        const sL = nativeLogicalSize(eL, 44, 40);
        const sR = nativeLogicalSize(eR, 44, 40);

        let wL = sL.w, hL = sL.h, wR = sR.w, hR = sR.h;
        const maxCombined = innerW - 2;
        if (wL + wR > maxCombined) {
          const ratio = maxCombined / (wL + wR);
          wL = Math.max(12, Math.floor(wL * ratio));
          hL = Math.max(12, Math.floor(hL * ratio));
          wR = Math.max(12, Math.floor(wR * ratio));
          hR = Math.max(12, Math.floor(hR * ratio));
        }
        const gap = Math.max(1, Math.floor((innerW - wL - wR) / 3));
        const xL = innerLeft + gap;
        const xR = innerRight - wR - gap;

        drawFloorPropBox(ctx, leftKey, eL, xL, rect.floorY - hL, wL, hL, t, room.id + '_L');
        drawFloorPropBox(ctx, rightKey, eR, xR, rect.floorY - hR, wR, hR, t, room.id + '_R');
      } else if (hasLeft) {
        const eL = loader.getProp(leftKey);
        const sL = nativeLogicalSize(eL, 44, 40);
        const scale = Math.min(1, innerW / sL.w);
        const wL = Math.round(sL.w * scale);
        const hL = Math.round(sL.h * scale);
        const xL = leftKey === 'ramen_bar'
          ? innerLeft + Math.round((innerW - wL) * 0.35)
          : innerLeft + Math.min(6, Math.max(2, Math.floor((innerW - wL) * 0.15)));
        drawFloorPropBox(ctx, leftKey, eL, xL, rect.floorY - hL, wL, hL, t, room.id + '_L');
      } else if (hasRight) {
        const eR = loader.getProp(rightKey);
        const sR = nativeLogicalSize(eR, 44, 40);
        const scale = Math.min(1, innerW / sR.w);
        const wR = Math.round(sR.w * scale);
        const hR = Math.round(sR.h * scale);
        const xR = innerRight - wR - Math.min(6, Math.max(2, Math.floor((innerW - wR) * 0.15)));
        drawFloorPropBox(ctx, rightKey, eR, xR, rect.floorY - hR, wR, hR, t, room.id + '_R');
      }
    } else if (room.kind === 'pod_dome') {
      const domeProp = room.props.rightFloor;
      if (domeProp && domeProp !== 'none') {
        const entry = loader.getProp(domeProp);
        const sz = nativeLogicalSize(entry, 48, 42);
        const scale = Math.min(1, 46 / sz.w, 40 / sz.h);
        const dw = Math.round(sz.w * scale);
        const dh = Math.round(sz.h * scale);
        const dx = rect.x + 58 - Math.round(dw / 2);
        const dy = rect.floorY - dh;
        drawFloorPropBox(ctx, domeProp, entry, dx, dy, dw, dh, t, room.id + '_D');
      }
    }
    ctx.restore();

    // 5. Floating pale-teal pixel bubbles inside pod_sphere_shell
    if (room.kind === 'pod_sphere') {
      const cx = rect.sphereCx;
      const cy = rect.sphereCy;
      for (let i = 0; i < 6; i++) {
        const bf = ((t * 0.28) + i * 0.17) % 1;
        const bx = cx - 18 + ((i * 9) % 36) + Math.sin(t * 2 + i) * 2;
        const by = cy + 18 - bf * 36;
        const bSize = i % 2 === 0 ? 3 : 2;
        ctx.fillStyle = COLORS.bubble;
        ctx.globalAlpha = Math.sin(bf * Math.PI) * 0.72;
        ctx.fillRect(Math.round(bx), Math.round(by), bSize, bSize);
      }
      ctx.globalAlpha = 1;
    }

    // 6. Subtle warm amber ceiling lamp wash (low-sat #E2B96F, never blurs crisp pixel lines)
    if (room.kind === 'standard' && room.shell !== 'wall_dark') {
      const pulse = 0.06 + 0.03 * Math.sin(t * 2.1 + room.deck);
      const grad = ctx.createRadialGradient(
        rect.x + rect.w / 2,
        rect.y + 12,
        3,
        rect.x + rect.w / 2,
        rect.y + 24,
        48
      );
      grad.addColorStop(0, `rgba(226, 185, 111, ${pulse + 0.07})`);
      grad.addColorStop(1, 'rgba(226, 185, 111, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(rect.x + 6, rect.y + 6, rect.w - 12, rect.h - 12);
    }

    // Step 3 light-up sparkle burst
    if (room.lightingUp && lightProg >= 0.72 && lightProg < 1) {
      const spAlpha = 1 - (lightProg - 0.72) / 0.28;
      ctx.fillStyle = COLORS.amber;
      ctx.globalAlpha = spAlpha;
      const pts = [
        [rect.x + 18, rect.y + 18],
        [rect.x + rect.w - 20, rect.y + 22],
        [rect.x + rect.w / 2, rect.y + 12],
        [rect.x + 32, rect.y + 42],
        [rect.x + rect.w - 30, rect.y + 40]
      ];
      pts.forEach(([px, py], idx) => {
        const rise = (lightProg - 0.72) * 24;
        ctx.fillRect(Math.round(px), Math.round(py - rise + (idx % 2) * 3), 3, 3);
      });
      ctx.globalAlpha = 1;
    }
  }

  function drawFloorPropBox(ctx, propKey, entry, dx, dy, dw, dh, t, seedStr) {
    if (!entry) return;
    const centerX = dx + dw / 2;

    // Soft warm amber glow pulse around plasma reactor core
    if (propKey === 'reactor') {
      const pulse = 0.14 + 0.08 * Math.sin(t * 3.4);
      const grad = ctx.createRadialGradient(centerX, dy + dh * 0.54, 3, centerX, dy + dh * 0.54, 26);
      grad.addColorStop(0, `rgba(226, 185, 111, ${pulse + 0.12})`);
      grad.addColorStop(1, 'rgba(226, 185, 111, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(dx - 10, dy - 8, dw + 20, dh + 14);
    }

    drawPixelSprite(ctx, entry, dx, dy, dw, dh);

    // Rising tiny pixel steam puffs from ramen_bar bowls
    if (propKey === 'ramen_bar') {
      const seed = seedStr.charCodeAt(0) * 0.3;
      for (let i = 0; i < 4; i++) {
        const prog = ((t * 0.55) + i * 0.25 + seed) % 1;
        const sx = dx + Math.round(dw * (i % 2 === 0 ? 0.34 : 0.68)) + Math.round(Math.sin(prog * 5 + i) * 2);
        const sy = dy + 5 - prog * 15;
        ctx.fillStyle = COLORS.cream;
        ctx.globalAlpha = Math.sin(prog * Math.PI) * 0.75;
        ctx.fillRect(Math.round(sx), Math.round(sy), i % 2 === 0 ? 3 : 2, 2);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawCat(ctx, cat, footX, footY, scaleMult, t, isFloating) {
    const loader = global.ArtKitLoader;
    const bodyEntry = loader.getBody(cat.body);
    const hatEntry = cat.hat && cat.hat !== 'none' ? loader.getHat(cat.hat) : null;
    if (!bodyEntry) return;

    const size = Math.round(CAT_DRAW_SIZE * (scaleMult || 1));
    const anchor = (bodyEntry.meta && bodyEntry.meta.footAnchor) || [0.5, 0.92];
    const ax = Math.round(size * anchor[0]);
    const ay = Math.round(size * anchor[1]);

    // Crisp 1px walk hop or smooth zero-G bob
    let bobY = 0;
    if (isFloating) {
      bobY = Math.round(Math.sin(t * 2.1 + cat.phase) * 2);
    } else if (cat.mode === 'walking' || cat.mode === 'to_elevator' || cat.mode === 'from_elevator') {
      bobY = Math.floor(t * 7 + cat.phase) % 2 === 0 ? -1 : 0;
    }

    // Subtle ground contact shadow
    if (!isFloating) {
      ctx.fillStyle = 'rgba(20, 22, 34, 0.26)';
      ctx.fillRect(Math.round(footX) - 9, Math.round(footY) - 1, 18, 2);
    }

    ctx.save();
    ctx.translate(Math.round(footX), Math.round(footY + bobY));
    if (cat.dir < 0) {
      ctx.scale(-1, 1);
    }
    ctx.imageSmoothingEnabled = false;

    const bodyImg = loader.getDrawable(bodyEntry);
    if (bodyImg) {
      ctx.drawImage(bodyImg, -ax, -ay, size, size);
    }

    if (hatEntry) {
      const hatImg = loader.getDrawable(hatEntry);
      if (hatImg) {
        const rawOffset =
          (typeof hatEntry.meta.hatOffsetY === 'number' ? hatEntry.meta.hatOffsetY : 0) +
          (typeof bodyEntry.meta.hatOffsetY === 'number' ? bodyEntry.meta.hatOffsetY : 0);
        const scaledOffset = Math.round((rawOffset / 128) * size);
        ctx.drawImage(hatImg, -ax, -ay + scaledOffset, size, size);
      }
    }
    ctx.restore();
  }

  function drawSelectionOutline(ctx, room, t) {
    const rect = getRoomRect(room);
    const dashOffset = Math.floor(t * 14) % 8;

    ctx.save();
    ctx.strokeStyle = COLORS.ink;
    ctx.lineWidth = 4;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);

    ctx.strokeStyle = COLORS.cream;
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 4]);
    ctx.lineDashOffset = -dashOffset;
    ctx.strokeRect(rect.x + 1, rect.y + 1, rect.w - 2, rect.h - 2);

    // Warm amber corner brackets
    ctx.setLineDash([]);
    ctx.fillStyle = COLORS.amber;
    const c = 6;
    ctx.fillRect(rect.x - 1, rect.y - 1, c, 2);
    ctx.fillRect(rect.x - 1, rect.y - 1, 2, c);
    ctx.fillRect(rect.x + rect.w - c + 1, rect.y - 1, c, 2);
    ctx.fillRect(rect.x + rect.w - 1, rect.y - 1, 2, c);
    ctx.fillRect(rect.x - 1, rect.y + rect.h - 1, c, 2);
    ctx.fillRect(rect.x - 1, rect.y + rect.h - c + 1, 2, c);
    ctx.fillRect(rect.x + rect.w - c + 1, rect.y + rect.h - 1, c, 2);
    ctx.fillRect(rect.x + rect.w - 1, rect.y + rect.h - c + 1, 2, c);
    ctx.restore();
  }

  function renderFrame(ctx, state) {
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Deep starry sky + space dust
    drawStarfield(ctx, state);

    // 2. World camera transform (vertical scroll)
    ctx.save();
    ctx.translate(0, -Math.round(state.scrollY));

    drawStructuralBrackets(ctx, state);

    // Central spine + elevator behind rooms? Wait: draw spine first so built-in pod flanges sit crisply over spine edge,
    // then elevator cab & riding cat cleanly over spine!
    for (let i = 0; i < state.rooms.length; i++) {
      drawRoom(ctx, state.rooms[i], state);
    }

    drawSpineAndElevator(ctx, state);

    // Cats standing/walking inside rooms or floating inside zero-G sphere pod
    for (let i = 0; i < state.cats.length; i++) {
      const cat = state.cats[i];
      if (cat.role === 'eva' || cat.mode === 'riding') continue;
      if (cat.role === 'zerog') {
        const pod = state.rooms.find((r) => r.id === cat.roomId);
        if (pod) {
          const rect = getRoomRect(pod);
          const fx = rect.sphereCx + Math.sin(state.time * 0.95 + cat.phase) * 8;
          const fy = rect.sphereCy + 14 + Math.cos(state.time * 1.3 + cat.phase) * 5;
          drawCat(ctx, cat, fx, fy, 1, state.time, true);
        }
        continue;
      }
      const room = state.rooms.find((r) => r.id === cat.roomId);
      if (room && room.shell === 'wall_dark' && room.lightUpProgress < 0.5) continue;
      drawCat(ctx, cat, cat.x, cat.y, 1, state.time, false);
    }

    // Top crown bulkhead, crane, tethered EVA cat, drifting blindbox
    drawTopCrown(ctx, state);

    if (state.selectedRoomId) {
      const selRoom = state.rooms.find((r) => r.id === state.selectedRoomId);
      if (selRoom) {
        drawSelectionOutline(ctx, selRoom, state.time);
      }
    }

    ctx.restore();
    ctx.restore();
  }

  global.ArtKitRender = {
    LOGICAL_W,
    LOGICAL_H,
    SPINE_X,
    SPINE_W,
    ROOM_W,
    ROOM_H,
    DECK_START_Y,
    DECK_STEP_Y,
    ROOM_FLOOR_OFFSET,
    getRoomRect,
    renderFrame
  };
})(window);
