/**
 * v5 Art Kit Interactive Modular Space Station Sandbox (sandbox.js)
 * Zero-gameplay-bloat showcase & live modular room/cat assembler.
 */
(function (global) {
  'use strict';

  const Loader = global.ArtKitLoader;
  const Render = global.ArtKitRender;

  const FLOOR_PROP_OPTIONS = [
    { key: 'none', label: '无' },
    { key: 'reactor', label: '反应炉' },
    { key: 'ramen_bar', label: '鱼拉面' },
    { key: 'planter', label: '猫草箱' },
    { key: 'cardboard', label: '纸箱窝' },
    { key: 'workbench', label: '工作台' },
    { key: 'telescope', label: '望远镜' }
  ];

  const WALL_PROP_OPTIONS = [
    { key: 'none', label: '无' },
    { key: 'window', label: '圆舷窗' },
    { key: 'fish_sign', label: '小鱼牌' },
    { key: 'both', label: '窗+鱼牌' }
  ];

  const CEILING_PROP_OPTIONS = [
    { key: 'none', label: '无' },
    { key: 'hanging_pots', label: '吊盆' }
  ];

  const SHELL_OPTIONS = [
    { key: 'wall_bright', label: '标准亮舱' },
    { key: 'wall_glass', label: '玻璃温室' },
    { key: 'wall_dark', label: '停电暗舱' }
  ];

  const BODY_KEYS = ['cream', 'ginger', 'calico', 'tuxedo', 'tabby', 'eva'];
  const NORMAL_BODY_KEYS = ['cream', 'ginger', 'calico', 'tuxedo', 'tabby'];
  const HAT_KEYS = ['none', 'beanie', 'chef', 'hardhat', 'goggles', 'captain', 'helmet'];
  const NORMAL_HAT_KEYS = ['none', 'beanie', 'chef', 'hardhat', 'goggles', 'captain'];

  function makeStars() {
    const starColors = ['#E8DFCE', '#D6CBB8', '#A9B8C9', '#E2B96F', '#B8C4B4'];
    const stars = [];
    for (let i = 0; i < 64; i++) {
      stars.push({
        x: (i * 59 + 17) % Render.LOGICAL_W,
        y: (i * 97 + 23) % Render.LOGICAL_H,
        size: i % 9 === 0 ? 2 : 1,
        alpha: 0.35 + ((i * 19) % 10) * 0.06,
        speed: 0.9 + (i % 5) * 0.35,
        phase: i * 0.83,
        color: starColors[i % starColors.length],
        cross: i % 13 === 0
      });
    }
    return stars;
  }

  function makeDust() {
    const dust = [];
    const colors = ['#7A8699', '#6D8A6B', '#C7744E', '#E2B96F'];
    for (let i = 0; i < 14; i++) {
      dust.push({
        x: (i * 73 + 29) % Render.LOGICAL_W,
        y: (i * 113 + 41) % Render.LOGICAL_H,
        vx: (i % 2 === 0 ? 1 : -1) * (2.2 + (i % 4) * 0.8),
        size: i % 3 === 0 ? 2 : 1,
        phase: i * 1.1,
        color: colors[i % colors.length]
      });
    }
    return dust;
  }

  function createInitialRooms() {
    return [
      {
        id: '0L',
        deck: 0,
        side: 'left',
        kind: 'standard',
        label: '0F 左舱',
        shell: 'wall_glass',
        litShell: 'wall_glass',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'planter', rightFloor: 'none', wall: 'window', ceiling: 'hanging_pots' }
      },
      {
        id: '0R',
        deck: 0,
        side: 'right',
        kind: 'standard',
        label: '0F 右舱',
        shell: 'wall_bright',
        litShell: 'wall_bright',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'ramen_bar', rightFloor: 'none', wall: 'both', ceiling: 'none' }
      },
      {
        id: '1L',
        deck: 1,
        side: 'left',
        kind: 'standard',
        label: '1F 左舱',
        shell: 'wall_bright',
        litShell: 'wall_bright',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'reactor', rightFloor: 'workbench', wall: 'none', ceiling: 'none' }
      },
      {
        id: '1R',
        deck: 1,
        side: 'right',
        kind: 'pod_sphere',
        label: '1F 失重水球舱',
        shell: 'pod_sphere_shell',
        litShell: 'pod_sphere_shell',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'none', rightFloor: 'none', wall: 'none', ceiling: 'none' }
      },
      {
        id: '2L',
        deck: 2,
        side: 'left',
        kind: 'standard',
        label: '2F 左舱',
        shell: 'wall_bright',
        litShell: 'wall_bright',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'cardboard', rightFloor: 'planter', wall: 'window', ceiling: 'none' }
      },
      {
        id: '2R',
        deck: 2,
        side: 'right',
        kind: 'pod_dome',
        label: '2F 观星穹顶舱',
        shell: 'pod_dome_shell',
        litShell: 'pod_dome_shell',
        lightUpProgress: 1,
        lightingUp: false,
        props: { leftFloor: 'none', rightFloor: 'telescope', wall: 'none', ceiling: 'none' }
      },
      {
        id: '3L',
        deck: 3,
        side: 'left',
        kind: 'standard',
        label: '3F 左暗舱',
        shell: 'wall_dark',
        litShell: 'wall_bright',
        lightUpProgress: 0,
        lightingUp: false,
        props: { leftFloor: 'workbench', rightFloor: 'cardboard', wall: 'window', ceiling: 'none' }
      },
      {
        id: '3R',
        deck: 3,
        side: 'right',
        kind: 'standard',
        label: '3F 右暗舱',
        shell: 'wall_dark',
        litShell: 'wall_glass',
        lightUpProgress: 0,
        lightingUp: false,
        props: { leftFloor: 'planter', rightFloor: 'ramen_bar', wall: 'fish_sign', ceiling: 'hanging_pots' }
      }
    ];
  }

  function createInitialCats(rooms) {
    const placeInRoom = (roomId, offsetFromCenter) => {
      const room = rooms.find((r) => r.id === roomId);
      const rect = Render.getRoomRect(room);
      return {
        x: rect.x + rect.w / 2 + (offsetFromCenter || 0),
        y: rect.floorY
      };
    };

    const p0L = placeInRoom('0L', 14);
    const p0R = placeInRoom('0R', 18);
    const p1L = placeInRoom('1L', 2);
    const p2L = placeInRoom('2L', -4);
    const p2R = placeInRoom('2R', -20);

    return [
      { id: 'cat_0L', role: 'station', roomId: '0L', body: 'cream', hat: 'beanie', x: p0L.x, y: p0L.y, targetX: p0L.x, dir: 1, mode: 'idle', timer: 2.2, phase: 0.2 },
      { id: 'cat_0R', role: 'station', roomId: '0R', body: 'calico', hat: 'chef', x: p0R.x, y: p0R.y, targetX: p0R.x, dir: -1, mode: 'idle', timer: 3.1, phase: 1.1 },
      { id: 'cat_1L', role: 'station', roomId: '1L', body: 'tabby', hat: 'hardhat', x: p1L.x, y: p1L.y, targetX: p1L.x, dir: 1, mode: 'idle', timer: 1.6, phase: 2.0 },
      { id: 'cat_1R', role: 'zerog', roomId: '1R', body: 'ginger', hat: 'goggles', x: 0, y: 0, targetX: 0, dir: -1, mode: 'float', timer: 99, phase: 2.8 },
      { id: 'cat_2L', role: 'station', roomId: '2L', body: 'tuxedo', hat: 'none', x: p2L.x, y: p2L.y, targetX: p2L.x, dir: 1, mode: 'idle', timer: 2.5, phase: 3.7 },
      { id: 'cat_2R', role: 'station', roomId: '2R', body: 'cream', hat: 'captain', x: p2R.x, y: p2R.y, targetX: p2R.x, dir: 1, mode: 'idle', timer: 4.0, phase: 4.4 },
      { id: 'cat_eva', role: 'eva', roomId: null, body: 'eva', hat: 'helmet', x: 88, y: 122, targetX: 88, dir: 1, mode: 'float', timer: 99, phase: 0.6 }
    ];
  }

  const rooms = createInitialRooms();
  const state = {
    time: 0,
    scrollY: 0,
    targetScrollY: 0,
    maxScrollY: 140,
    viewMode: 'diorama', // 'diorama' | 'gallery'
    selectedRoomId: null,
    rooms,
    cats: createInitialCats(rooms),
    stars: makeStars(),
    dust: makeDust(),
    elevator: {
      deck: 0,
      y: Render.DECK_START_Y + Render.ROOM_FLOOR_OFFSET - 46,
      targetY: Render.DECK_START_Y + Render.ROOM_FLOOR_OFFSET - 46,
      state: 'idle', // 'idle' | 'calling' | 'boarding' | 'moving' | 'alighting'
      passengerCatId: null,
      destRoomId: null,
      cooldown: 3.5
    }
  };

  // DOM refs
  const appShellEl = document.getElementById('app-shell');
  const canvas = document.getElementById('stage');
  const ctx = canvas.getContext('2d');
  const assetDotEl = document.getElementById('asset-dot');
  const assetCounterEl = document.getElementById('asset-counter');
  const toastEl = document.getElementById('toast');
  const drawerEl = document.getElementById('assembler-drawer');
  const drawerRoomNameEl = document.getElementById('drawer-room-name');
  const drawerRoomTagEl = document.getElementById('drawer-room-tag');
  const drawerRowsEl = document.getElementById('drawer-rows');
  const drawerCloseBtn = document.getElementById('drawer-close');
  const galleryEl = document.getElementById('kit-gallery');
  const galleryScrollEl = document.getElementById('gallery-scroll');
  const gallerySummaryEl = document.getElementById('gallery-summary');
  const bgDarkBtn = document.getElementById('bg-dark-btn');
  const bgLightBtn = document.getElementById('bg-light-btn');
  const btnRandomizeRooms = document.getElementById('btn-randomize-rooms');
  const btnRandomizeCats = document.getElementById('btn-randomize-cats');
  const btnToggleLights = document.getElementById('btn-toggle-lights');
  const btnKitGallery = document.getElementById('btn-kit-gallery');

  let toastTimer = null;
  function showToast(msg) {
    toastEl.textContent = msg;
    toastEl.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastEl.classList.remove('show');
    }, 1800);
  }

  function setupCanvas() {
    const dpr = 2;
    canvas.width = Render.LOGICAL_W * dpr;
    canvas.height = Render.LOGICAL_H * dpr;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
  }
  setupCanvas();

  function deckElevatorY(deck) {
    return Render.DECK_START_Y + deck * Render.DECK_STEP_Y + Render.ROOM_FLOOR_OFFSET - 46;
  }

  function getWalkableLitRooms() {
    return state.rooms.filter(
      (r) =>
        (r.kind === 'standard' || r.kind === 'pod_dome') &&
        r.shell !== 'wall_dark' &&
        r.lightUpProgress >= 0.95
    );
  }

  function updateLightUpSweeps(dt) {
    for (let i = 0; i < state.rooms.length; i++) {
      const room = state.rooms[i];
      if (room.lightingUp) {
        room.lightUpProgress = Math.min(1, room.lightUpProgress + dt / 1.05);
        if (room.lightUpProgress >= 1) {
          room.lightingUp = false;
        }
      }
    }
  }

  function updateCatsAndElevator(dt) {
    const elev = state.elevator;

    // 1. Update cats roaming inside their current room
    for (let i = 0; i < state.cats.length; i++) {
      const cat = state.cats[i];
      if (cat.role !== 'station') continue;

      const room = state.rooms.find((r) => r.id === cat.roomId);
      if (!room) continue;
      const rect = Render.getRoomRect(room);

      if (cat.mode === 'idle') {
        cat.y = rect.floorY;
        cat.timer -= dt;
        if (cat.timer <= 0) {
          const minX = rect.x + 22;
          const maxX = rect.x + rect.w - 22;
          cat.targetX = minX + Math.random() * (maxX - minX);
          cat.dir = cat.targetX >= cat.x ? 1 : -1;
          cat.mode = 'walking';
        }
      } else if (cat.mode === 'walking') {
        cat.y = rect.floorY;
        const speed = 22;
        const dx = cat.targetX - cat.x;
        if (Math.abs(dx) <= 1.5) {
          cat.x = cat.targetX;
          cat.mode = 'idle';
          cat.timer = 1.8 + Math.random() * 2.6;
        } else {
          cat.x += Math.sign(dx) * speed * dt;
          cat.dir = dx >= 0 ? 1 : -1;
        }
      } else if (cat.mode === 'to_elevator') {
        const doorX = Render.SPINE_X + Render.SPINE_W / 2;
        const dx = doorX - cat.x;
        if (Math.abs(dx) <= 2) {
          cat.x = doorX;
          cat.mode = 'riding';
          elev.state = 'moving';
          const destRoom = state.rooms.find((r) => r.id === elev.destRoomId);
          elev.targetY = deckElevatorY(destRoom ? destRoom.deck : 0);
        } else {
          cat.x += Math.sign(dx) * 30 * dt;
          cat.dir = dx >= 0 ? 1 : -1;
        }
      } else if (cat.mode === 'from_elevator') {
        const dx = cat.targetX - cat.x;
        if (Math.abs(dx) <= 2) {
          cat.x = cat.targetX;
          cat.mode = 'idle';
          cat.timer = 2.0 + Math.random() * 2.0;
          elev.passengerCatId = null;
          elev.destRoomId = null;
          elev.state = 'idle';
          elev.cooldown = 3.2 + Math.random() * 2.4;
        } else {
          cat.x += Math.sign(dx) * 28 * dt;
          cat.dir = dx >= 0 ? 1 : -1;
        }
      }
    }

    // 2. Elevator state machine
    if (elev.state === 'idle') {
      elev.cooldown -= dt;
      if (elev.cooldown <= 0) {
        const candidates = state.cats.filter((c) => {
          if (c.role !== 'station' || (c.mode !== 'idle' && c.mode !== 'walking')) return false;
          const r = state.rooms.find((rm) => rm.id === c.roomId);
          return r && r.shell !== 'wall_dark';
        });
        const litRooms = getWalkableLitRooms();
        if (candidates.length > 0 && litRooms.length > 1) {
          const traveler = candidates[Math.floor(Math.random() * candidates.length)];
          const otherRooms = litRooms.filter((r) => r.id !== traveler.roomId);
          const dest = otherRooms[Math.floor(Math.random() * otherRooms.length)];
          const srcRoom = state.rooms.find((r) => r.id === traveler.roomId);

          elev.passengerCatId = traveler.id;
          elev.destRoomId = dest.id;
          elev.targetY = deckElevatorY(srcRoom.deck);
          elev.state = 'calling';
        } else {
          elev.cooldown = 2.5;
        }
      }
    } else if (elev.state === 'calling') {
      const dy = elev.targetY - elev.y;
      if (Math.abs(dy) <= 1.5) {
        elev.y = elev.targetY;
        const cat = state.cats.find((c) => c.id === elev.passengerCatId);
        if (cat) {
          cat.mode = 'to_elevator';
          elev.state = 'boarding';
        } else {
          elev.state = 'idle';
          elev.cooldown = 2;
        }
      } else {
        elev.y += Math.sign(dy) * 52 * dt;
      }
    } else if (elev.state === 'moving') {
      const dy = elev.targetY - elev.y;
      if (Math.abs(dy) <= 1.5) {
        elev.y = elev.targetY;
        const cat = state.cats.find((c) => c.id === elev.passengerCatId);
        const destRoom = state.rooms.find((r) => r.id === elev.destRoomId);
        if (cat && destRoom) {
          const rect = Render.getRoomRect(destRoom);
          cat.roomId = destRoom.id;
          cat.y = rect.floorY;
          cat.x = Render.SPINE_X + Render.SPINE_W / 2;
          cat.targetX = rect.x + 28 + Math.random() * (rect.w - 56);
          cat.dir = cat.targetX >= cat.x ? 1 : -1;
          cat.mode = 'from_elevator';
          elev.deck = destRoom.deck;
          elev.state = 'alighting';
        } else {
          elev.state = 'idle';
          elev.cooldown = 2;
        }
      } else {
        elev.y += Math.sign(dy) * 46 * dt;
      }
    }
  }

  function syncLightToggleButton() {
    const anyLit = state.rooms.filter((r) => r.deck === 3).some((r) => r.shell !== 'wall_dark');
    btnToggleLights.classList.toggle('active', anyLit);
  }

  function lightUpRoom(room, targetLitShell) {
    room.shell = targetLitShell || room.litShell || 'wall_bright';
    room.lightUpProgress = 0.01;
    room.lightingUp = true;
    syncLightToggleButton();
  }

  function powerDownRoom(room) {
    room.shell = 'wall_dark';
    room.lightUpProgress = 0;
    room.lightingUp = false;
    syncLightToggleButton();
  }

  // Modular Room Assembler Drawer
  function buildChipRow(labelText, options, currentVal, onSelect) {
    const row = document.createElement('div');
    row.className = 'prop-row';

    const lbl = document.createElement('div');
    lbl.className = 'prop-label';
    lbl.textContent = labelText;
    row.appendChild(lbl);

    const strip = document.createElement('div');
    strip.className = 'chip-strip';

    options.forEach((opt) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip' + (opt.key === currentVal ? ' active' : '');
      btn.textContent = opt.label;
      btn.dataset.value = opt.key;
      btn.addEventListener('click', () => onSelect(opt.key));
      strip.appendChild(btn);
    });

    row.appendChild(strip);
    return row;
  }

  function renderAssemblerDrawer() {
    const room = state.rooms.find((r) => r.id === state.selectedRoomId);
    if (!room) {
      drawerEl.classList.remove('open');
      drawerEl.setAttribute('aria-hidden', 'true');
      appShellEl.classList.remove('drawer-open');
      return;
    }

    drawerRoomNameEl.textContent = room.label;
    drawerRowsEl.innerHTML = '';

    if (room.kind === 'standard') {
      drawerRoomTagEl.textContent = '空壳+独立家具装配';
      drawerRowsEl.appendChild(
        buildChipRow('舱室空壳', SHELL_OPTIONS, room.shell, (val) => {
          if (val === 'wall_dark') {
            powerDownRoom(room);
          } else {
            room.litShell = val;
            if (room.shell === 'wall_dark') {
              lightUpRoom(room, val);
            } else {
              room.shell = val;
              room.lightUpProgress = 1;
              room.lightingUp = false;
              syncLightToggleButton();
            }
          }
          renderAssemblerDrawer();
        })
      );

      drawerRowsEl.appendChild(
        buildChipRow('左侧家具', FLOOR_PROP_OPTIONS, room.props.leftFloor, (val) => {
          room.props.leftFloor = val;
          if (room.shell === 'wall_dark') lightUpRoom(room, room.litShell);
          renderAssemblerDrawer();
        })
      );

      drawerRowsEl.appendChild(
        buildChipRow('右侧家具', FLOOR_PROP_OPTIONS, room.props.rightFloor, (val) => {
          room.props.rightFloor = val;
          if (room.shell === 'wall_dark') lightUpRoom(room, room.litShell);
          renderAssemblerDrawer();
        })
      );

      drawerRowsEl.appendChild(
        buildChipRow('墙面挂件', WALL_PROP_OPTIONS, room.props.wall, (val) => {
          room.props.wall = val;
          if (room.shell === 'wall_dark') lightUpRoom(room, room.litShell);
          renderAssemblerDrawer();
        })
      );

      drawerRowsEl.appendChild(
        buildChipRow('吊顶挂件', CEILING_PROP_OPTIONS, room.props.ceiling, (val) => {
          room.props.ceiling = val;
          if (room.shell === 'wall_dark') lightUpRoom(room, room.litShell);
          renderAssemblerDrawer();
        })
      );
    } else if (room.kind === 'pod_dome') {
      drawerRoomTagEl.textContent = '奇观外挂舱 · 可换内饰';
      drawerRowsEl.appendChild(
        buildChipRow('舱内摆件', FLOOR_PROP_OPTIONS, room.props.rightFloor, (val) => {
          room.props.rightFloor = val;
          renderAssemblerDrawer();
        })
      );
      const domeCat = state.cats.find((c) => c.roomId === room.id);
      if (domeCat) {
        drawerRowsEl.appendChild(
          buildChipRow(
            '值班小猫',
            NORMAL_BODY_KEYS.map((k) => ({ key: k, label: (Loader.getBody(k) && Loader.getBody(k).meta.name) || k })),
            domeCat.body,
            (val) => {
              domeCat.body = val;
              renderAssemblerDrawer();
            }
          )
        );
        drawerRowsEl.appendChild(
          buildChipRow(
            '佩戴帽饰',
            HAT_KEYS.map((k) => ({
              key: k,
              label: k === 'none' ? '不戴帽' : ((Loader.getHat(k) && Loader.getHat(k).meta.name) || k)
            })),
            domeCat.hat,
            (val) => {
              domeCat.hat = val;
              renderAssemblerDrawer();
            }
          )
        );
      }
    } else if (room.kind === 'pod_sphere') {
      drawerRoomTagEl.textContent = '失重奇观舱 · 零重力猫';
      const zeroCat = state.cats.find((c) => c.roomId === room.id);
      if (zeroCat) {
        drawerRowsEl.appendChild(
          buildChipRow(
            '漂浮小猫',
            BODY_KEYS.map((k) => ({ key: k, label: (Loader.getBody(k) && Loader.getBody(k).meta.name) || k })),
            zeroCat.body,
            (val) => {
              zeroCat.body = val;
              renderAssemblerDrawer();
            }
          )
        );
        drawerRowsEl.appendChild(
          buildChipRow(
            '佩戴帽饰',
            HAT_KEYS.map((k) => ({
              key: k,
              label: k === 'none' ? '不戴帽' : ((Loader.getHat(k) && Loader.getHat(k).meta.name) || k)
            })),
            zeroCat.hat,
            (val) => {
              zeroCat.hat = val;
              renderAssemblerDrawer();
            }
          )
        );
      }
    }

    drawerEl.classList.add('open');
    drawerEl.setAttribute('aria-hidden', 'false');
    appShellEl.classList.add('drawer-open');
  }

  function selectRoom(roomId) {
    if (!roomId) {
      state.selectedRoomId = null;
      renderAssemblerDrawer();
      return;
    }
    const room = state.rooms.find((r) => r.id === roomId);
    if (!room) return;
    state.selectedRoomId = room.id;
    renderAssemblerDrawer();

    // Ensure the full selected room (including bottom border & floor) stays cleanly above #assembler-drawer
    const rect = Render.getRoomRect(room);
    const drawerH = drawerEl.offsetHeight || 180;
    const restingDrawerTop = Render.LOGICAL_H - 50 - drawerH;
    const visibleBottom = Math.min(Render.LOGICAL_H - 238, restingDrawerTop - 16);
    if (rect.y + rect.h - state.targetScrollY > visibleBottom) {
      state.targetScrollY = Math.min(state.maxScrollY, Math.max(0, rect.y + rect.h - visibleBottom + 8));
    }
  }

  // Quick Action 1: Randomize all base modular rooms (proving zero baked room stickers!)
  function randomizeRooms() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    const floorChoices = ['reactor', 'ramen_bar', 'planter', 'cardboard', 'workbench', 'telescope'];
    const litShellChoices = ['wall_bright', 'wall_glass'];
    const wallChoices = ['none', 'window', 'fish_sign', 'both'];
    const ceilChoices = ['none', 'hanging_pots'];

    state.rooms.forEach((room) => {
      if (room.kind === 'standard') {
        if (room.shell === 'wall_dark' && room.deck === 3) {
          // Still scramble its hidden interior props so when lit it reveals fresh combo
          room.props.leftFloor = pick(floorChoices);
          room.props.rightFloor = pick(floorChoices.filter((k) => k !== room.props.leftFloor));
          room.props.wall = pick(wallChoices);
          room.props.ceiling = pick(ceilChoices);
          return;
        }
        room.shell = pick(litShellChoices);
        room.litShell = room.shell;
        const left = pick(floorChoices);
        const rightPool = ['none', ...floorChoices.filter((k) => k !== left)];
        room.props.leftFloor = left;
        room.props.rightFloor = pick(rightPool);
        room.props.wall = pick(wallChoices);
        room.props.ceiling = pick(ceilChoices);
      } else if (room.kind === 'pod_dome') {
        room.props.rightFloor = pick(['telescope', 'planter', 'cardboard', 'reactor', 'workbench']);
      }
    });

    if (state.selectedRoomId) renderAssemblerDrawer();
    showToast('🎲 已随机重组全部舱壳与独立家具！');
  }

  // Quick Action 2: Randomize all cats across 6x6 body x hat combinations
  function randomizeCats() {
    const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
    state.cats.forEach((cat) => {
      if (cat.role === 'eva') {
        cat.body = Math.random() < 0.5 ? 'eva' : pick(BODY_KEYS);
        cat.hat = 'helmet';
      } else if (cat.role === 'zerog') {
        cat.body = pick(BODY_KEYS);
        cat.hat = pick(HAT_KEYS.filter((h) => h !== 'none'));
      } else {
        cat.body = pick(NORMAL_BODY_KEYS);
        cat.hat = pick(NORMAL_HAT_KEYS);
      }
    });
    if (state.selectedRoomId) renderAssemblerDrawer();
    showToast('🐱 已随机混搭全部 6×6 猫咪与帽饰！');
  }

  // Quick Action 3: Toggle Deck 3 dark/lit with 3-step warm light-up sweep
  function toggleDeck3Lights() {
    const d3Rooms = state.rooms.filter((r) => r.deck === 3);
    const anyDark = d3Rooms.some((r) => r.shell === 'wall_dark');
    if (anyDark) {
      d3Rooms.forEach((r, idx) => {
        setTimeout(() => {
          lightUpRoom(r, r.litShell || (idx === 0 ? 'wall_bright' : 'wall_glass'));
          if (state.selectedRoomId === r.id) renderAssemblerDrawer();
        }, idx * 240);
      });
      state.targetScrollY = Math.min(state.maxScrollY, 44);
      btnToggleLights.classList.add('active');
      showToast('💡 3F 沉睡暗舱逐格通电亮灯！');
    } else {
      d3Rooms.forEach((r) => powerDownRoom(r));
      syncLightToggleButton();
      if (state.selectedRoomId === '3L' || state.selectedRoomId === '3R') {
        renderAssemblerDrawer();
      }
      showToast('🌙 3F 舱室已切回停电待机暗舱');
    }
  }

  // Quick Action 4: Art Kit Sheet Gallery View
  function makeThumbNode(entry) {
    const drawable = Loader.getDrawable(entry);
    if (entry.img) {
      const img = document.createElement('img');
      img.src = entry.img.src;
      img.alt = entry.meta.name || entry.key;
      return img;
    }
    const c = document.createElement('canvas');
    c.width = drawable.width;
    c.height = drawable.height;
    const cctx = c.getContext('2d');
    cctx.imageSmoothingEnabled = false;
    cctx.drawImage(drawable, 0, 0);
    return c;
  }

  function renderKitGallery() {
    const status = Loader.getStatus();
    gallerySummaryEl.textContent = `7 空壳 · 11 家具 · 6 猫 · 6 帽 (${status.loadedCount}/${status.total})`;
    galleryScrollEl.innerHTML = '';

    const sections = [
      {
        title: '1. 建筑空壳与中央脊柱（无预烤家具）',
        gridClass: 'kit-grid shells',
        entries: Object.values(Loader.registry.shell)
      },
      {
        title: '2. 独立可装配家具与外设组件',
        gridClass: 'kit-grid',
        entries: Object.values(Loader.registry.props)
      },
      {
        title: '3. 二头身小猫素体（128×128 统一锚点）',
        gridClass: 'kit-grid',
        entries: Object.values(Loader.registry.bodies)
      },
      {
        title: '4. 零偏移模块化帽饰（128×128 叠层）',
        gridClass: 'kit-grid',
        entries: Object.values(Loader.registry.hats)
      }
    ];

    const slotNameMap = {
      shell: '舱壳',
      spine: '脊柱',
      elevator: '电梯',
      pod: '奇观舱',
      floor: '地面件',
      wall: '墙挂件',
      ceiling: '吊顶件',
      roof: '屋顶件',
      space: '深空件',
      bodies: '素体',
      hats: '帽饰'
    };

    sections.forEach((sec) => {
      const wrap = document.createElement('div');
      wrap.className = 'kit-section';

      const head = document.createElement('div');
      head.className = 'kit-section-title';
      head.innerHTML = `<span>${sec.title}</span><span class="kit-section-count">${sec.entries.length} 件</span>`;
      wrap.appendChild(head);

      const grid = document.createElement('div');
      grid.className = sec.gridClass;

      sec.entries.forEach((entry) => {
        const card = document.createElement('div');
        card.className = 'kit-card';

        const thumb = document.createElement('div');
        thumb.className = 'kit-thumb';
        thumb.appendChild(makeThumbNode(entry));
        card.appendChild(thumb);

        const nameEl = document.createElement('div');
        nameEl.className = 'kit-name';
        nameEl.textContent = entry.meta.name || entry.key;
        card.appendChild(nameEl);

        const w = entry.naturalWidth || entry.meta.w || 0;
        const h = entry.naturalHeight || entry.meta.h || 0;
        const slotTag = slotNameMap[entry.meta.slot || entry.category] || '';
        const metaEl = document.createElement('div');
        metaEl.className = 'kit-meta';
        metaEl.textContent = `${slotTag} · ${w}×${h}`;
        card.appendChild(metaEl);

        grid.appendChild(card);
      });

      wrap.appendChild(grid);
      galleryScrollEl.appendChild(wrap);
    });
  }

  function setViewMode(mode) {
    const next = mode === 'gallery' ? 'gallery' : 'diorama';
    state.viewMode = next;
    if (next === 'gallery') {
      selectRoom(null);
      renderKitGallery();
      galleryEl.classList.add('open');
      galleryEl.setAttribute('aria-hidden', 'false');
      btnKitGallery.classList.add('active');
      btnKitGallery.textContent = '🚀 回太空站';
    } else {
      galleryEl.classList.remove('open');
      galleryEl.setAttribute('aria-hidden', 'true');
      btnKitGallery.classList.remove('active');
      btnKitGallery.textContent = '📦 组件库';
    }
  }

  // Pointer & Scroll Handling on Stage Canvas
  let pointerDown = false;
  let dragMoved = false;
  let downX = 0;
  let downY = 0;
  let startScrollY = 0;

  function clientToLogical(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((clientX - rect.left) / rect.width) * Render.LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * Render.LOGICAL_H
    };
  }

  function hitTestRoom(lx, ly) {
    const worldY = ly + state.scrollY;
    for (let i = state.rooms.length - 1; i >= 0; i--) {
      const room = state.rooms[i];
      const r = Render.getRoomRect(room);
      if (lx >= r.x && lx <= r.x + r.w && worldY >= r.y && worldY <= r.y + r.h) {
        return room;
      }
    }
    return null;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (state.viewMode !== 'diorama') return;
    pointerDown = true;
    dragMoved = false;
    downX = e.clientX;
    downY = e.clientY;
    startScrollY = state.targetScrollY;
    try {
      canvas.setPointerCapture(e.pointerId);
    } catch (_) {}
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!pointerDown) return;
    const dy = e.clientY - downY;
    const dx = e.clientX - downX;
    if (Math.hypot(dx, dy) > 7) {
      dragMoved = true;
    }
    if (dragMoved) {
      const rect = canvas.getBoundingClientRect();
      const logicalDy = (dy / rect.height) * Render.LOGICAL_H;
      state.targetScrollY = Math.max(0, Math.min(state.maxScrollY, startScrollY - logicalDy));
    }
  });

  function finishPointer(e) {
    if (!pointerDown) return;
    pointerDown = false;
    if (!dragMoved) {
      const pt = clientToLogical(e.clientX, e.clientY);
      const room = hitTestRoom(pt.x, pt.y);
      if (room) {
        if (room.shell === 'wall_dark' && room.lightUpProgress < 0.35) {
          lightUpRoom(room, room.litShell || 'wall_bright');
          selectRoom(room.id);
          showToast(`💡 ${room.label} 通电点亮！可自由换家具`);
        } else {
          selectRoom(room.id);
        }
      } else {
        selectRoom(null);
      }
    }
  }

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', () => {
    pointerDown = false;
  });

  canvas.addEventListener(
    'wheel',
    (e) => {
      if (state.viewMode !== 'diorama') return;
      e.preventDefault();
      state.targetScrollY = Math.max(0, Math.min(state.maxScrollY, state.targetScrollY + e.deltaY * 0.35));
    },
    { passive: false }
  );

  // Wire UI buttons
  drawerCloseBtn.addEventListener('click', () => selectRoom(null));
  btnRandomizeRooms.addEventListener('click', () => {
    if (state.viewMode !== 'diorama') setViewMode('diorama');
    randomizeRooms();
  });
  btnRandomizeCats.addEventListener('click', () => {
    if (state.viewMode !== 'diorama') setViewMode('diorama');
    randomizeCats();
  });
  btnToggleLights.addEventListener('click', () => {
    if (state.viewMode !== 'diorama') setViewMode('diorama');
    toggleDeck3Lights();
  });
  btnKitGallery.addEventListener('click', () => {
    setViewMode(state.viewMode === 'gallery' ? 'diorama' : 'gallery');
  });

  bgDarkBtn.addEventListener('click', () => {
    galleryEl.classList.remove('light-cards');
    bgDarkBtn.classList.add('active');
    bgLightBtn.classList.remove('active');
  });

  bgLightBtn.addEventListener('click', () => {
    galleryEl.classList.add('light-cards');
    bgLightBtn.classList.add('active');
    bgDarkBtn.classList.remove('active');
  });

  // Main Animation Loop
  let lastTs = performance.now();
  function tick(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTs) / 1000));
    lastTs = now;
    state.time += dt;

    // Smooth vertical scroll easing
    state.scrollY += (state.targetScrollY - state.scrollY) * Math.min(1, dt * 12);

    updateLightUpSweeps(dt);
    updateCatsAndElevator(dt);

    if (state.viewMode === 'diorama') {
      Render.renderFrame(ctx, state);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  // Load manifests & PNG assets
  function updateAssetHud() {
    const s = Loader.getStatus();
    if (s.allPngLoaded) {
      assetDotEl.classList.add('ready');
      assetCounterEl.textContent = `${s.loadedCount}/${s.total} 实图就绪`;
    } else if (s.loadedCount > 0) {
      assetDotEl.classList.remove('ready');
      assetCounterEl.textContent = `${s.loadedCount}/${s.total} 已载入`;
    } else {
      assetDotEl.classList.remove('ready');
      assetCounterEl.textContent = `预览态 (${s.total}件)`;
    }
  }

  Loader.loadAll(() => {
    updateAssetHud();
  }).then(() => {
    updateAssetHud();
    if (state.viewMode === 'gallery') {
      renderKitGallery();
    }
  });

  // Expose strictly read-only inspection API for QA verification
  global.__ART_KIT_V5__ = Object.freeze({
    getAssetsStatus: () => Loader.getStatus(),
    getStateSummary: () => ({
      viewMode: state.viewMode,
      selectedRoomId: state.selectedRoomId,
      scrollY: Math.round(state.scrollY),
      deck3Lit: state.rooms.filter((r) => r.deck === 3).every((r) => r.shell !== 'wall_dark'),
      rooms: state.rooms.map((r) => ({
        id: r.id,
        deck: r.deck,
        side: r.side,
        kind: r.kind,
        shell: r.shell,
        lightUpProgress: Number(r.lightUpProgress.toFixed(2)),
        props: Object.assign({}, r.props)
      })),
      cats: state.cats.map((c) => ({
        id: c.id,
        role: c.role,
        roomId: c.roomId,
        body: c.body,
        hat: c.hat,
        mode: c.mode
      })),
      elevator: {
        deck: state.elevator.deck,
        state: state.elevator.state,
        y: Math.round(state.elevator.y)
      }
    })
  });
})(window);
