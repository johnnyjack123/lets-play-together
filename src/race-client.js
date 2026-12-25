/**
 * Browser part of the racing game: tilt steering and a small WebGL renderer for low-poly worlds.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(createQr: any, options: any) => any} createKit - Shared browser toolkit.
 * @param {(text: string) => boolean[][] | null} createQr - QR code generator.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 * @param {(control: number[][]) => any} buildTrack - Shared circuit builder.
 */
export function runRace(createKit, createQr, createNetcode, motion, buildTrack) {
  const TAU = Math.PI * 2;
  const GROUND = -3;
  const ITEMS = {
    turbo: ['Turbo', '#ffcf3a', 'M4 6l7 6-7 6zM13 6l7 6-7 6z'],
    rocket: ['Rakete', '#ff5454', 'M5 19c0-3 1-5 3-6M12 2c4 3 5 8 3 14H9C7 10 8 5 12 2zM19 19c0-3-1-5-3-6M12 19v3M12 9h.01'],
    oil: ['Ölfleck', '#b48cff', 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11z'],
    shield: ['Schutzschild', '#39b0ff', 'M12 3l8 3v6c0 5-4 8-8 9-4-1-8-4-8-9V6z'],
    bolt: ['Blitz', '#e05cff', 'M13 2L5 14h6l-1 8 8-12h-6z'],
  };
  const THEMES = {
    city: { name: 'Neonstadt', top: '#0b0630', horizon: '#e0468f', ground: '#1c1145', road: '#2b2547', verge: '#3a2470', wall: '#2fe6d0', sun: '#ffcf6a', light: 0.62, prop: 'tower' },
    desert: { name: 'Kaktuskurve', top: '#3a1a6e', horizon: '#ffb070', ground: '#c4683a', road: '#54414f', verge: '#e08a4c', wall: '#ff5a3c', sun: '#fff0b8', light: 0.8, prop: 'cactus' },
    snow: { name: 'Eiszapfenring', top: '#17408a', horizon: '#cfeaff', ground: '#dcedfb', road: '#51617c', verge: '#f4faff', wall: '#ff3d8b', sun: '#ffffff', light: 0.86, prop: 'pine' },
    candy: { name: 'Zuckerschock', top: '#48a8ff', horizon: '#ffdcee', ground: '#7fd99a', road: '#6d5a8c', verge: '#a9efb0', wall: '#ff7ab8', sun: '#fffbe0', light: 0.88, prop: 'lolly' },
  };

  const net = createNetcode();
  const own = net.predictor({
    fields: { dist: [0.12, 6], d: [0.18, 2.5], psi: [0.18, 0.5], v: [0.18, 9] },
    jump: (a, b) => Math.abs(a.dist - b.dist) > 25,
  });

  const kit = createKit(createQr, {
    net,
    room: 'rennen',
    champion: '{a} holt den Pokal!',
    names: ['Bleifuß', 'Kurvenkönig', 'Schaltknüppel', 'Raser-Ralf', 'Driftwood', 'Boxenluder', 'Gaspedalix', 'Hupe'],
    onInfo: loadWorld,
    beforeJoin: prepareDevice,
    onJoin: showControls,
    onMessage(message) {
      if (message.t === 'hi') {
        offerGyro(message);
      } else if (message.t === 's') {
        correctOwn(message);
      }
    },
  });
  const { $, colorOf, nameOf } = kit;
  const stage = $('stage');
  const ctx = stage.getContext('2d');
  const canvas = $('world');
  const gl = canvas.getContext('webgl', { antialias: true, alpha: false });

  Object.assign(kit.effects, {
    turbo: () => {
      kit.hiss('bandpass', 400, 3200, 0.7, 0.4);
      kit.tone(120, 500, 0.6, 'sawtooth', 0.1);
    },
    rocket: () => kit.hiss('bandpass', 2500, 500, 0.6, 0.5),
    oil: () => kit.tone(240, 90, 0.25, 'sine', 0.4),
    shield: () => kit.tone(500, 1000, 0.3, 'sine', 0.25),
    bolt: () => {
      kit.hiss('highpass', 5000, 900, 0.5, 0.5);
      kit.tone(1400, 60, 0.5, 'sawtooth', 0.2);
    },
    spin: () => {
      kit.tone(900, 350, 0.8, 'sawtooth', 0.12);
      kit.hiss('bandpass', 1400, 700, 0.8, 0.35);
    },
    bump: () => {
      kit.tone(170, 60, 0.12, 'triangle', 0.4);
      kit.hiss('lowpass', 1600, 300, 0.08, 0.3);
    },
    lap: () => [660, 990].forEach((f, i) => kit.tone(f, f, 0.14, 'square', 0.1, i * 0.12)),
  });

  /** Feeds the server's view of the own car into the prediction. */
  function correctOwn(message) {
    const p = message.p.find((entry) => entry[0] === kit.myId);
    // After the finish line the server drives.
    if (!p || message.ph !== 'race' || p[5] & 32) {
      own.stop();
      return;
    }
    own.correct({ dist: p[1], d: p[2], psi: p[3], v: p[4] }, message.at);
    if (own.state) {
      Object.assign(own.state, { boost: p[5] & 1, spin: p[7], top: p[9], push: own.state.push ?? 0 });
    }
  }

  /* ---------- Steering ---------- */

  const keys = new Set();
  const thumb = { pointer: null, x0: 0, value: 0 };
  const brakes = new Set();
  const gyro = { active: false, steer: 0, roll: 0, allowed: false };
  let steer = 0;
  let braking = false;

  function offerGyro({ httpsPort }) {
    if (!kit.touch || $('gyro')) {
      return;
    }
    if (!isSecureContext) {
      const box = kit.element('div', '');
      box.id = 'gyro';
      const link = kit.element('a', 'Mit Kippen lenken');
      link.href = `https://${location.hostname}:${httpsPort}/rennen${location.search}`;
      box.append(link, kit.element('span',
        'Den Bewegungssensor gibt es nur über HTTPS. Dein Browser warnt gleich, weil das Zertifikat von diesem Spiel selbst stammt. ' +
        'Android: „Erweitert“, dann „Weiter“. iPhone: „Details einblenden“, dann „Website öffnen“.'));
      $('joinForm').after(box);
      $('go').textContent = 'Mit Daumen lenken';
    }
  }

  function prepareDevice() {
    if (!kit.touch) {
      return;
    }
    // Both requests need the tap on the join button; not every phone supports them.
    document.documentElement.requestFullscreen?.()
      .then(() => screen.orientation.lock?.('landscape')).catch(() => {});
    if (!isSecureContext || !window.DeviceOrientationEvent) {
      return;
    }
    if (DeviceOrientationEvent.requestPermission) {
      DeviceOrientationEvent.requestPermission().then((state) => {
        if (state === 'granted') {
          listenToGyro();
        } else {
          kit.feed('Sensor abgelehnt, du lenkst mit dem Daumen');
        }
      }).catch(() => {});
    } else {
      listenToGyro();
    }
  }

  function listenToGyro() {
    if (gyro.allowed) {
      return;
    }
    gyro.allowed = true;
    addEventListener('deviceorientation', (event) => {
      if (event.beta === null || event.gamma === null) {
        return;
      }
      if (!gyro.active) {
        gyro.active = true;
        showControls();
      }
      // Gravity in device axes, then along the right edge of the rotated screen.
      const beta = (event.beta * Math.PI) / 180;
      const gamma = (event.gamma * Math.PI) / 180;
      const gx = Math.cos(beta) * Math.sin(gamma);
      const gy = -Math.sin(beta);
      const turn = ((screen.orientation?.angle ?? window.orientation ?? 0) * Math.PI) / 180;
      const lean = gx * Math.cos(turn) - gy * Math.sin(turn);
      gyro.roll = Math.asin(Math.max(-1, Math.min(1, lean)));
      const raw = Math.max(-1, Math.min(1, lean / Math.sin((27 * Math.PI) / 180)));
      gyro.steer = Math.abs(raw) < 0.04 ? 0 : Math.sign(raw) * Math.abs(raw) ** 1.15;
    });
  }

  function showControls() {
    if (!kit.myId) {
      return;
    }
    $('race').hidden = false;
    $('itemButton').hidden = false;
    $('brakeButton').hidden = !kit.touch;
    document.body.classList.toggle('thumb', kit.touch && !gyro.active);
    $('gyro')?.remove();
  }

  const useItem = () => kit.send({ t: 'a', on: true });

  function sendInput() {
    if (!kit.myId) {
      return;
    }
    const left = keys.has('KeyA') || keys.has('ArrowLeft');
    const right = keys.has('KeyD') || keys.has('ArrowRight');
    if (left || right || !kit.touch) {
      const target = (right ? 1 : 0) - (left ? 1 : 0);
      // Keys are digital; easing makes small corrections possible.
      steer += Math.max(-0.14, Math.min(0.14, target - steer));
    } else {
      steer = gyro.active ? gyro.steer : thumb.value;
    }
    const brake = brakes.size > 0 || keys.has('KeyS') || keys.has('ArrowDown');
    braking = brake;
    kit.control(Math.round(steer * 100) / 100, brake ? 1 : 0);
  }
  setInterval(sendInput, 16);

  addEventListener('keydown', (event) => {
    if (!kit.myId || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        useItem();
      }
    } else if (/^(Key[ADS]|Arrow)/.test(event.code)) {
      event.preventDefault();
      keys.add(event.code);
    }
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => {
    keys.clear();
    brakes.clear();
    thumb.pointer = null;
    thumb.value = 0;
  });
  stage.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (!kit.myId) {
      return;
    }
    kit.startAudio();
    stage.setPointerCapture(event.pointerId);
    if (event.pointerType === 'mouse' || event.clientX > innerWidth / 2) {
      useItem();
    } else if (gyro.active) {
      brakes.add(event.pointerId);
    } else {
      Object.assign(thumb, { pointer: event.pointerId, x0: event.clientX, value: 0 });
    }
  });
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerId === thumb.pointer) {
      thumb.value = Math.max(-1, Math.min(1, (event.clientX - thumb.x0) / 65));
    }
  });
  $('brakeButton').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    brakes.add(event.pointerId);
    $('brakeButton').setPointerCapture(event.pointerId);
  });
  $('itemButton').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    useItem();
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => {
      brakes.delete(event.pointerId);
      if (event.pointerId === thumb.pointer) {
        thumb.pointer = null;
        thumb.value = 0;
      }
    });
  }

  /* ---------- Vector helpers ---------- */

  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const blend = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const normalize = (v) => {
    const l = Math.hypot(...v) || 1;
    return v.map((x) => x / l);
  };
  const angleTo = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

  function multiply(a, b) {
    const out = new Float32Array(16);
    for (let c = 0; c < 4; c++) {
      for (let r = 0; r < 4; r++) {
        out[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
      }
    }
    return out;
  }

  /** Model matrix: x points forward, y up and z to the right. */
  function place(position, heading, pitch = 0, scale = 1) {
    const f = [Math.cos(heading) * Math.cos(pitch), Math.sin(pitch), Math.sin(heading) * Math.cos(pitch)];
    const r = [-Math.sin(heading), 0, Math.cos(heading)];
    const u = cross(r, f);
    return new Float32Array([...f.map((v) => v * scale), 0, ...u.map((v) => v * scale), 0, ...r.map((v) => v * scale), 0, ...position, 1]);
  }

  /* ---------- Meshes ---------- */

  /** Adds a flat shaded triangle. The normal points away from `inside`, or up without it. */
  function triangle(data, a, b, c, color, glow = 0, inside = null) {
    let n = normalize(cross([b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]));
    const facing = inside ? n.reduce((sum, v, i) => sum + v * ((a[i] + b[i] + c[i]) / 3 - inside[i]), 0) : n[1];
    if (facing < 0) {
      n = n.map((v) => -v);
    }
    for (const p of [a, b, c]) {
      data.push(...p, ...n, ...color, glow);
    }
  }

  function quad(data, a, b, c, d, color, glow, inside) {
    triangle(data, a, b, c, color, glow, inside);
    triangle(data, a, c, d, color, glow, inside);
  }

  /** Box from eight corners: four at the bottom, then four at the top, both in order around. */
  function hexahedron(data, p, color, glow) {
    const center = [0, 1, 2].map((k) => p.reduce((sum, v) => sum + v[k], 0) / 8);
    for (const [a, b, c, d] of [[0, 1, 2, 3], [4, 5, 6, 7], [0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]]) {
      quad(data, p[a], p[b], p[c], p[d], color, glow, center);
    }
  }

  function box(data, [x, y, z], [sx, sy, sz], color, glow = 0, taper = 1) {
    const corners = [];
    for (const [dy, f] of [[-sy / 2, 1], [sy / 2, taper]]) {
      for (const [ex, ez] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        corners.push([x + (ex * sx * f) / 2, y + dy, z + (ez * sz * f) / 2]);
      }
    }
    hexahedron(data, corners, color, glow);
  }

  function ball(data, [x, y, z], r, color, glow = 0, sides = 8) {
    const point = (i, j) => {
      const a = (i / sides) * TAU;
      const b = (j / (sides / 2)) * Math.PI;
      return [x + r * Math.sin(b) * Math.cos(a), y + r * Math.cos(b), z + r * Math.sin(b) * Math.sin(a)];
    };
    for (let i = 0; i < sides; i++) {
      for (let j = 0; j < sides / 2; j++) {
        quad(data, point(i, j), point(i + 1, j), point(i + 1, j + 1), point(i, j + 1), color, glow, [x, y, z]);
      }
    }
  }

  function cone(data, [x, y, z], r, h, color, glow = 0, sides = 6, tip = 0) {
    const ring = (i, radius, height) => [x + Math.cos((i / sides) * TAU) * radius, y + height, z + Math.sin((i / sides) * TAU) * radius];
    for (let i = 0; i < sides; i++) {
      quad(data, ring(i, r, 0), ring(i + 1, r, 0), ring(i + 1, r * tip, h), ring(i, r * tip, h), color, glow, [x, y, z]);
      if (tip > 0) {
        triangle(data, ring(i, r * tip, h), ring(i + 1, r * tip, h), [x, y + h, z], color, glow);
      }
    }
  }

  function wheel(data, [x, y, z], r, w) {
    const rim = (i, side) => [x + Math.cos((i / 10) * TAU) * r, y + Math.sin((i / 10) * TAU) * r, z + (side * w) / 2];
    for (let i = 0; i < 10; i++) {
      quad(data, rim(i, -1), rim(i + 1, -1), rim(i + 1, 1), rim(i, 1), [0.09, 0.08, 0.12], 0, [x, y, z]);
      for (const side of [-1, 1]) {
        triangle(data, rim(i, side), rim(i + 1, side), [x, y, z + (side * w) / 2], i % 2 ? [0.75, 0.75, 0.8] : [0.25, 0.24, 0.3], 0, [x, y, z]);
      }
    }
  }

  function upload(data) {
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    return { buffer, count: data.length / 10 };
  }

  /* ---------- World ---------- */

  let track = null;
  let theme = THEMES.city;
  let world = null;
  let loaded = '';

  function loadWorld(info) {
    const key = JSON.stringify([info.track, info.theme]);
    if (key === loaded || !gl) {
      return;
    }
    loaded = key;
    theme = THEMES[info.theme];
    track = buildTrack(info.track);
    if (world) {
      gl.deleteBuffer(world.land.buffer);
      gl.deleteBuffer(world.hills.buffer);
    }
    world = { land: upload(buildLand(info)), hills: upload(buildHills()) };
    camera.ready = false;
    particles.length = 0;
  }

  /** Repeatable pseudo random numbers, so scenery is the same for everybody. */
  function seeded(seed) {
    let state = seed;
    return () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
  }

  function buildLand(info) {
    const data = [];
    const random = seeded(Math.round(track.length * 100) + 1);
    const colors = Object.fromEntries(['ground', 'road', 'verge', 'wall'].map((k) => [k, rgb(theme[k])]));
    const white = [1, 1, 1];
    const black = [0.08, 0.07, 0.12];
    const { n } = track;
    /** Point at sample i, sideways offset d and height h above the road. */
    const at = (i, d, h) => {
      const k = ((i % n) + n) % n;
      return [track.x[k] - Math.sin(track.heading[k]) * d, track.y[k] + h, track.z[k] + Math.cos(track.heading[k]) * d];
    };
    const strip = (i, d0, h0, d1, h1, color, glow = 0, inside = null) =>
      quad(data, at(i, d0, h0), at(i, d1, h1), at(i + 1, d1, h1), at(i + 1, d0, h0), color, glow, inside);
    const slab = (i0, i1, d0, d1, h0, h1, color, glow = 0) =>
      hexahedron(data, [h0, h1].flatMap((h) => [at(i0, d0, h), at(i0, d1, h), at(i1, d1, h), at(i1, d0, h)]), color, glow);

    for (let i = 0; i < n; i++) {
      const band = Math.floor(i / 4) % 2;
      strip(i, -6.4, 0, 6.4, 0, blend(colors.road, white, band * 0.05));
      if (i % 8 < 3) {
        strip(i, -0.14, 0.03, 0.14, 0.03, white, 0.5);
      }
      for (const side of [-1, 1]) {
        strip(i, side * 6.4, 0.02, side * 7.2, 0.08, Math.floor(i / 2) % 2 ? white : [0.95, 0.22, 0.25], 0.15);
        strip(i, side * 7.2, 0.02, side * 11.4, 0, blend(colors.verge, black, band * 0.08));
        const outside = track.curve[i] * side < -1 / 60;
        const face = outside ? (Math.floor(i / 2) % 2 ? white : [0.95, 0.15, 0.2]) : blend(colors.wall, black, 0.55);
        const height = outside ? 1.5 : 0.8;
        strip(i, side * 11.4, 0, side * 11.4, height, face, outside ? 0.5 : 0, at(i, side * 12, 0.5));
        strip(i, side * 11.4, height, side * 11.8, height, colors.wall, 1);
        strip(i, side * 11.8, height, side * 11.8, 0, blend(colors.wall, black, 0.6), 0, at(i, 0, 0.5));
        const slope = (k) => {
          const drop = GROUND - 1 - track.y[((k % n) + n) % n];
          return at(k, side * (11.8 - drop * 1.3), drop);
        };
        quad(data, at(i, side * 11.8, 0), at(i + 1, side * 11.8, 0), slope(i + 1), slope(i), blend(colors.ground, black, 0.1 + band * 0.05));
      }
    }
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 16; col++) {
        const d = -6.4 + col * 0.8;
        quad(data, at(row, d, 0.05), at(row, d + 0.8, 0.05), at(row + 1, d + 0.8, 0.05), at(row + 1, d, 0.05), (row + col) % 2 ? white : black, 0.3);
      }
    }
    for (const side of [-1, 1]) {
      slab(0, 1, side * 11.8, side * 13, -4, 8.6, colors.wall, 0.25);
    }
    for (let col = 0; col < 20; col++) {
      for (let row = 0; row < 2; row++) {
        slab(0, 1, -12 + col * 1.2, -10.8 + col * 1.2, 6.4 + row * 1.1, 7.5 + row * 1.1, (row + col) % 2 ? white : black, 0.4);
      }
    }
    for (const [dist, d] of info.pads) {
      const i = Math.round(dist / track.step);
      for (let k = -1; k < 2; k++) {
        triangle(data, at(i + k, d - 2.1, 0.07), at(i + k, d + 2.1, 0.07), at(i + k + 1, d, 0.07), k === 0 ? white : [1, 0.75, 0.15], 1);
      }
    }

    const cells = 44;
    const cell = 20;
    const bump = Array.from({ length: (cells + 1) ** 2 }, () => GROUND - random() * 1.6);
    const corner = (ix, iz) => [(ix - cells / 2) * cell, bump[iz * (cells + 1) + ix], (iz - cells / 2) * cell];
    for (let iz = 0; iz < cells; iz++) {
      for (let ix = 0; ix < cells; ix++) {
        const color = blend(colors.ground, random() < 0.5 ? white : black, random() * 0.09);
        quad(data, corner(ix, iz), corner(ix + 1, iz), corner(ix + 1, iz + 1), corner(ix, iz + 1), color);
      }
    }
    for (let k = 0; k < 230; k++) {
      const i = Math.floor(random() * n);
      const side = random() < 0.5 ? -1 : 1;
      const spot = at(i, side * (26 + random() * 60), 0);
      spot[1] = GROUND - 1.2;
      let free = true;
      for (let j = 0; j < n && free; j += 3) {
        free = Math.hypot(track.x[j] - spot[0], track.z[j] - spot[2]) > 25;
      }
      if (free) {
        addProp(data, spot, random, black, white);
      }
    }
    return data;
  }

  function addProp(data, [x, y, z], random, black, white) {
    const s = 0.8 + random() * 0.9;
    if (theme.prop === 'tower') {
      const h = 10 + random() * 30;
      const w = 5 + random() * 6;
      const neon = rgb(kit.COLORS[Math.floor(random() * 8)]);
      box(data, [x, y + h / 2, z], [w, h, w], [0.13, 0.09, 0.28]);
      box(data, [x, y + h, z], [w + 0.5, 0.5, w + 0.5], neon, 1);
      for (let level = 3; level < h - 2; level += 3) {
        if (random() < 0.75) {
          const lit = random() < 0.5 ? [1, 0.85, 0.5] : neon;
          box(data, [x, y + level, z], [w + 0.15, 0.9, w * (0.3 + random() * 0.5)], lit, 0.9);
          box(data, [x, y + level, z], [w * (0.3 + random() * 0.5), 0.9, w + 0.15], lit, 0.9);
        }
      }
    } else if (theme.prop === 'cactus') {
      if (random() < 0.45) {
        cone(data, [x, y, z], 4 * s, 5 * s, blend(rgb(theme.ground), black, 0.25), 0, 6, 0.55);
      } else {
        const green = [0.2, 0.55, 0.32];
        cone(data, [x, y, z], 0.9 * s, 6.5 * s, green, 0, 7, 0.8);
        for (const side of [-1, 1]) {
          box(data, [x + side * 1.4 * s, y + 3.2 * s, z], [1.8 * s, 0.8 * s, 0.8 * s], green);
          box(data, [x + side * 2.1 * s, y + 4.3 * s, z], [0.8 * s, 2.4 * s, 0.8 * s], green);
        }
        ball(data, [x, y + 6.8 * s, z], 0.6 * s, [1, 0.35, 0.55], 0.4, 6);
      }
    } else if (theme.prop === 'pine') {
      cone(data, [x, y, z], 0.7 * s, 2.5 * s, [0.4, 0.26, 0.2], 0, 5, 0.8);
      for (let i = 0; i < 3; i++) {
        cone(data, [x, y + (1.8 + i * 2.1) * s, z], (3.3 - i * 0.8) * s, 3.3 * s, blend([0.1, 0.42, 0.4], white, i * 0.24), 0, 7);
      }
    } else if (random() < 0.6) {
      const color = rgb(kit.COLORS[Math.floor(random() * 8)]);
      box(data, [x, y + 3.5 * s, z], [0.5, 7 * s, 0.5], white, 0.2);
      ball(data, [x, y + 8 * s, z], 2.4 * s, color, 0.15, 10);
      box(data, [x, y + 8 * s, z], [5 * s, 0.5, 0.7], white, 0.3);
    } else {
      const color = blend(rgb(kit.COLORS[Math.floor(random() * 8)]), white, 0.35);
      cone(data, [x, y, z], 4 * s, 2.6 * s, color, 0, 9, 0.85);
      cone(data, [x, y + 2.6 * s, z], 3.6 * s, 2 * s, white, 0.1, 9, 0.7);
      ball(data, [x, y + 5.4 * s, z], 0.9 * s, [0.95, 0.15, 0.25], 0.2, 8);
    }
  }

  function buildHills() {
    const data = [];
    const random = seeded(77);
    const near = blend(rgb(theme.horizon), rgb(theme.top), 0.42);
    for (let i = 0; i < 46; i++) {
      const angle = (i / 46) * TAU + random() * 0.1;
      const radius = 470 + random() * 90;
      cone(data, [Math.cos(angle) * radius, GROUND - 6, Math.sin(angle) * radius], 60 + random() * 60, 35 + random() * 85,
        blend(near, rgb(theme.horizon), random() * 0.45), 0.72, 5, theme.prop === 'desert' ? 0.6 : 0.08);
    }
    return data;
  }

  const carMeshes = new Map();
  function carMesh(index) {
    if (!carMeshes.has(index)) {
      const data = [];
      const color = rgb(kit.COLORS[index]);
      const dark = blend(color, [0.05, 0.02, 0.1], 0.5);
      const white = [1, 1, 1];
      box(data, [0, 0.5, 0], [4, 0.42, 1.9], dark);
      box(data, [0.95, 0.83, 0], [2, 0.36, 1.75], color, 0.05, 0.86);
      box(data, [-1.35, 0.88, 0], [1.3, 0.46, 1.8], color, 0.05, 0.9);
      box(data, [-0.3, 0.75, 0], [1.2, 0.2, 1.5], [0.08, 0.06, 0.12]);
      box(data, [0.95, 1.03, 0], [1.75, 0.04, 0.42], white, 0.2);
      box(data, [0.2, 1.2, 0], [0.08, 0.5, 1.5], [0.6, 0.85, 1], 0.4, 0.92);
      box(data, [-1.9, 1.5, 0], [0.6, 0.09, 2.1], dark);
      for (const side of [-1, 1]) {
        box(data, [-1.85, 1.28, side * 0.7], [0.2, 0.42, 0.1], dark);
        box(data, [2, 0.72, side * 0.62], [0.12, 0.22, 0.4], [1, 0.95, 0.7], 1);
        box(data, [-2.02, 0.8, side * 0.62], [0.1, 0.2, 0.44], [1, 0.12, 0.15], 1);
        box(data, [-2.05, 0.4, side * 0.35], [0.24, 0.18, 0.18], [0.5, 0.5, 0.55]);
        for (const x of [-1.25, 1.3]) {
          wheel(data, [x, 0.42, side * 0.95], 0.44, 0.36);
        }
        // The googly eyes are a family tradition.
        ball(data, [0.16, 1.68, side * 0.24], 0.22, white, 0.3, 8);
        ball(data, [0.33, 1.7, side * 0.25], 0.11, [0.05, 0.02, 0.08], 0, 6);
      }
      ball(data, [-0.35, 1.42, 0], 0.62, blend(color, white, 0.25), 0.1, 10);
      carMeshes.set(index, upload(data));
    }
    return carMeshes.get(index);
  }

  /* ---------- WebGL ---------- */

  function program(vertex, fragment) {
    const result = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
        console.error(gl.getShaderInfoLog(shader));
      }
      gl.attachShader(result, shader);
    }
    gl.linkProgram(result);
    const uniforms = {};
    const count = gl.getProgramParameter(result, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(result, i);
      uniforms[name] = gl.getUniformLocation(result, name);
    }
    return { program: result, uniforms };
  }

  let solid = null;
  let sky = null;
  let shapes = null;

  function setUpGl() {
    solid = program(`
      attribute vec3 position; attribute vec3 normal; attribute vec3 color; attribute float glow;
      uniform mat4 view; uniform mat4 model; uniform vec3 eye; uniform vec3 sun; uniform float light; uniform float haze;
      varying vec3 shade; varying float fog;
      void main() {
        vec4 p = model * vec4(position, 1.0);
        vec3 n = normalize(mat3(model) * normal);
        float lit = light * (0.62 + 0.55 * max(dot(n, sun), 0.0) + 0.12 * n.y);
        shade = color * mix(lit, 1.0, glow);
        float d = distance(p.xyz, eye) * haze;
        fog = (1.0 - exp(-d * d)) * (1.0 - glow * 0.35);
        gl_Position = view * p;
      }`, `
      precision mediump float;
      varying vec3 shade; varying float fog;
      uniform vec3 fogColor; uniform float alpha;
      void main() { gl_FragColor = vec4(mix(shade, fogColor, fog), alpha); }`);
    sky = program(`
      attribute vec2 position; varying vec2 screen;
      void main() { screen = position; gl_Position = vec4(position, 0.9999, 1.0); }`, `
      precision highp float;
      varying vec2 screen;
      uniform vec3 forward; uniform vec3 right; uniform vec3 up; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sun;
      void main() {
        vec3 ray = normalize(forward + right * screen.x + up * screen.y);
        float h = clamp(ray.y * 1.9, 0.0, 1.0);
        vec3 color = mix(horizon, top, pow(h, 0.6));
        float d = distance(ray, sun);
        color += sunColor * 0.35 * exp(-d * 3.5);
        float stripe = step(0.35, fract((ray.y - sun.y) * 42.0)) + step(0.03, ray.y - sun.y);
        color = mix(color, sunColor, (1.0 - smoothstep(0.17, 0.176, d)) * min(1.0, stripe));
        gl_FragColor = vec4(color, 1.0);
      }`);
    const screen = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, screen);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);

    const make = (build) => {
      const data = [];
      build(data);
      return upload(data);
    };
    const flat = (data, rx, rz, color, glow, y = 0) => {
      for (let i = 0; i < 14; i++) {
        const p = (k) => [Math.cos((k / 14) * TAU) * rx, y, Math.sin((k / 14) * TAU) * rz];
        triangle(data, [0, y, 0], p(i), p(i + 1), color, glow);
      }
    };
    shapes = {
      screen,
      shadow: make((data) => flat(data, 2.5, 1.35, [0, 0, 0], 0)),
      oil: make((data) => {
        flat(data, 1.9, 1.7, [0.05, 0.02, 0.09], 0.6);
        flat(data, 1.2, 1, [0.35, 0.15, 0.6], 0.8, 0.02);
        flat(data, 0.5, 0.4, [0.2, 0.7, 0.75], 0.9, 0.04);
      }),
      crate: make((data) => {
        box(data, [0, 0, 0], [1.5, 1.5, 1.5], [1, 0.72, 0.15], 0.55);
        for (const axis of [0, 1, 2]) {
          const size = [0.42, 0.42, 0.42];
          size[axis] = 1.62;
          box(data, [0, 0, 0], size, [1, 1, 1], 0.95);
        }
      }),
      rocket: make((data) => {
        box(data, [0, 0, 0], [1.7, 0.5, 0.5], [0.95, 0.95, 1], 0.3);
        box(data, [1.05, 0, 0], [0.5, 0.36, 0.36], [1, 0.2, 0.25], 0.5);
        box(data, [-0.8, 0, 0], [0.5, 0.12, 1.3], [1, 0.2, 0.25], 0.3);
        box(data, [-0.8, 0, 0], [0.5, 1.3, 0.12], [1, 0.2, 0.25], 0.3);
        ball(data, [-1.3, 0, 0], 0.4, [1, 0.75, 0.2], 1, 6);
      }),
    };
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]);

  function draw(mesh, model, alpha = 1) {
    const { program: p, uniforms } = solid;
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    [['position', 3, 0], ['normal', 3, 12], ['color', 3, 24], ['glow', 1, 36]].forEach(([name, size, offset]) => {
      const location = gl.getAttribLocation(p, name);
      gl.enableVertexAttribArray(location);
      gl.vertexAttribPointer(location, size, gl.FLOAT, false, 40, offset);
    });
    gl.uniformMatrix4fv(uniforms.model, false, model);
    gl.uniform1f(uniforms.alpha, alpha);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  /* ---------- Frame ---------- */

  let width = 0;
  let height = 0;
  let ratio = 1;
  const camera = { ready: false, yaw: 0, x: 0, y: 0, z: 0, wide: 0, roll: 0, matrix: IDENTITY };
  const particles = [];
  let shake = 0;
  let flash = 0;
  let goUntil = 0;
  let lastPhase = '';
  let engine = null;
  let shownItem = null;

  function resize() {
    ratio = Math.min(devicePixelRatio || 1, net.maxRatio);
    width = innerWidth;
    height = innerHeight;
    for (const c of [stage, canvas]) {
      c.width = Math.round(width * ratio);
      c.height = Math.round(height * ratio);
    }
  }
  addEventListener('resize', resize);

  /** World position of a car or object in track coordinates. */
  function locate(dist, d, lift = 0) {
    const p = track.at(dist);
    return { x: p.x - Math.sin(p.heading) * d, y: p.y + lift, z: p.z + Math.cos(p.heading) * d, heading: p.heading, pitch: Math.atan(p.slope) };
  }

  function project(x, y, z) {
    const m = camera.matrix;
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    if (w < 1) {
      return null;
    }
    return {
      x: (((m[0] * x + m[4] * y + m[8] * z + m[12]) / w) * 0.5 + 0.5) * width,
      y: (0.5 - ((m[1] * x + m[5] * y + m[9] * z + m[13]) / w) * 0.5) * height,
      size: height / w / camera.tan / 2,
    };
  }

  function puff(position, color, count, speed, size) {
    for (let i = 0; i < count && particles.length < 260; i++) {
      particles.push({
        x: position.x, y: position.y + 0.6, z: position.z, color, size: size * (0.5 + Math.random()),
        vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.7, vz: (Math.random() - 0.5) * speed, age: 0, life: 0.3 + Math.random() * 0.5,
      });
    }
  }

  function handleEvent([type, a, b], snap) {
    const car = snap.p.find((p) => p[0] === a);
    if (!car || !track) {
      return;
    }
    const mine = a === kit.myId;
    const spot = locate(car[1], car[2]);
    if (type === 'use') {
      if (mine || b === 'bolt') {
        kit.play(b);
      }
      if (b === 'bolt') {
        flash = 1;
        kit.feed(`${nameOf(a)} schleudert einen Blitz`);
      }
    } else if (type === 'pad' && mine) {
      kit.play('turbo');
      kit.vibrate(30);
    } else if (type === 'item' && mine) {
      kit.play('item');
    } else if (type === 'spin') {
      puff(spot, '#f5f0e6', 22, 9, 0.8);
      if (mine) {
        shake = 1;
        kit.vibrate([80, 40, 80]);
      }
      if (mine || b === kit.myId) {
        kit.play('spin');
      }
      kit.feed(b === a ? `${nameOf(a)} rutscht auf eigenem Öl aus` : `${nameOf(b)} legt ${nameOf(a)} quer`);
    } else if (type === 'bump' && (mine || b === kit.myId)) {
      puff(spot, '#ffcf3a', 8, 9, 0.25);
      kit.play('bump');
      kit.vibrate(25);
      shake = Math.max(shake, 0.4);
    } else if (type === 'wall') {
      puff(spot, '#ffcf3a', 12, 10, 0.25);
      if (mine) {
        kit.play('bump');
        kit.vibrate(40);
        shake = Math.max(shake, 0.6);
      }
    } else if (type === 'block' && mine) {
      kit.play('shield');
    } else if (type === 'lap' && mine) {
      kit.play('lap');
      kit.feed(b === kit.info.laps ? 'Letzte Runde!' : `Runde ${b}`);
    } else if (type === 'finish') {
      kit.feed(`${nameOf(a)} ist als ${b}. im Ziel`);
      if (mine) {
        kit.play('win');
      }
    }
  }

  function updateHud(snap, me, now) {
    if (snap.ph !== lastPhase) {
      if (snap.ph === 'race' && lastPhase === 'ready') {
        goUntil = now + 900;
      }
      lastPhase = snap.ph;
    }
    if (!kit.myId || !me) {
      kit.count('');
      return;
    }
    const { info } = kit;
    const done = (me.flags & 32) !== 0;
    $('place').textContent = `${me.place}.`;
    $('lap').textContent = done ? 'Im Ziel' : `Runde ${Math.min(info.laps, Math.max(1, Math.floor(me.dist / track.length) + 1))}/${info.laps}`;
    if (me.item !== shownItem) {
      shownItem = me.item;
      const button = $('itemButton');
      button.classList.toggle('full', Boolean(me.item));
      button.textContent = me.item ? '' : 'Item';
      if (me.item) {
        button.style.setProperty('--item', ITEMS[me.item][1]);
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        svg.setAttribute('viewBox', '0 0 24 24');
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('d', ITEMS[me.item][2]);
        svg.append(path);
        button.append(svg);
      }
    }
    if (snap.ph === 'ready') {
      kit.banner(theme.name, `Rennen ${info.race} von ${info.races}, ${info.laps} Runden`);
      kit.count(snap.pt <= 3 ? String(Math.max(1, Math.ceil(snap.pt))) : '');
      kit.hint(gyro.active ? 'Handy kippen wie ein Lenkrad. Links halten = Bremse, rechts tippen = Item'
        : kit.touch ? 'Links wischen = lenken, rechts tippen = Item' : 'A/D = lenken, S = Bremse, Leertaste = Item');
      return;
    }
    kit.count(snap.ph === 'race' && now < goUntil ? 'LOS!' : '');
    kit.hint('');
    if (snap.ph === 'end' && info.result.length > 0) {
      const mine = info.result.findIndex((r) => r.id === kit.myId);
      kit.banner(mine < 0 ? 'Rennen vorbei' : `Platz ${mine + 1}, ${info.result[mine].points} Punkte`,
        info.result.slice(0, 3).map((r, i) => `${i + 1}. ${nameOf(r.id)} +${r.points}`).join('   '));
    } else if (snap.ph === 'race' && done) {
      kit.banner('Im Ziel!', `Noch ${Math.ceil(Math.min(20, snap.pt))} Sekunden für die anderen`);
    } else {
      kit.banner('', '');
    }
  }

  function updateEngine(me, racing) {
    const { audio } = kit;
    if (!audio.ctx || audio.ctx.state !== 'running') {
      return;
    }
    if (!engine) {
      engine = { osc: audio.ctx.createOscillator(), low: audio.ctx.createOscillator(), filter: audio.ctx.createBiquadFilter(), gain: audio.ctx.createGain() };
      engine.osc.type = 'sawtooth';
      engine.low.type = 'square';
      engine.gain.gain.value = 0;
      engine.osc.connect(engine.filter);
      engine.low.connect(engine.filter);
      engine.filter.connect(engine.gain);
      engine.gain.connect(audio.master);
      engine.osc.start();
      engine.low.start();
    }
    const v = me ? me.v : 0;
    // Three fake gears make the rising pitch more interesting.
    const pitch = 52 + (v % 14) * 5 + v * 1.4;
    const at = audio.ctx.currentTime;
    engine.osc.frequency.setTargetAtTime(pitch, at, 0.04);
    engine.low.frequency.setTargetAtTime(pitch / 2, at, 0.04);
    engine.filter.frequency.setTargetAtTime(300 + v * 28, at, 0.05);
    engine.gain.gain.setTargetAtTime(me && racing && !document.hidden ? 0.055 : 0, at, 0.1);
  }

  function moveCamera(target, snap, dt, time) {
    const road = track.at(target.dist);
    let yaw = road.heading + target.psi * 0.6 + road.curve * 5;
    let distance = 8.4;
    let lift = 3.5;
    if (snap.ph === 'ready' && snap.pt > 2) {
      // Opening shot: swing from the drivers' faces to the back of the own car.
      yaw += ((snap.pt - 2) / 3) ** 1.5 * Math.PI * 0.92;
      lift = 3;
    } else if (!kit.myId || snap.ph === 'podium') {
      yaw += time * 0.3;
      distance = 14;
      lift = 6;
    }
    const spot = locate(target.dist, target.d);
    const ease = camera.ready ? Math.min(1, dt * 8) : 1;
    camera.yaw += angleTo(camera.yaw, yaw) * ease;
    camera.lift = camera.ready ? camera.lift + (spot.y - camera.lift) * Math.min(1, dt * 10) : spot.y;
    camera.wide += ((target.flags & 1 ? 1 : 0) - camera.wide) * Math.min(1, dt * 5);
    // Lean against the phone, so the horizon stays level in the real world.
    const roll = gyro.active && !kit.calm ? -gyro.roll * 0.65 : steer * 0.04;
    camera.roll += (roll - camera.roll) * Math.min(1, dt * 14);
    camera.ready = true;
    const jolt = kit.calm ? 0 : shake * 0.35;
    camera.x = spot.x - Math.cos(camera.yaw) * distance + (Math.random() - 0.5) * jolt;
    camera.y = Math.max(camera.lift + lift, GROUND + 2) + (Math.random() - 0.5) * jolt;
    camera.z = spot.z - Math.sin(camera.yaw) * distance + (Math.random() - 0.5) * jolt;

    const pitch = -0.17;
    const f = [Math.cos(camera.yaw) * Math.cos(pitch), Math.sin(pitch), Math.sin(camera.yaw) * Math.cos(pitch)];
    const flatRight = [-Math.sin(camera.yaw), 0, Math.cos(camera.yaw)];
    const flatUp = cross(flatRight, f);
    const c = Math.cos(camera.roll);
    const s = Math.sin(camera.roll);
    const r = flatRight.map((v, i) => v * c - flatUp[i] * s);
    const u = flatUp.map((v, i) => v * c + flatRight[i] * s);
    const aspect = width / height;
    camera.tan = Math.max(0.58, 0.5 / aspect) * (1 + camera.wide * 0.16);
    const near = 0.4;
    const far = 900;
    const projection = new Float32Array([
      1 / (camera.tan * aspect), 0, 0, 0, 0, 1 / camera.tan, 0, 0,
      0, 0, (far + near) / (near - far), -1, 0, 0, (2 * far * near) / (near - far), 0,
    ]);
    const eye = [camera.x, camera.y, camera.z];
    const dot = (v) => -(v[0] * eye[0] + v[1] * eye[1] + v[2] * eye[2]);
    const view = new Float32Array([r[0], u[0], -f[0], 0, r[1], u[1], -f[1], 0, r[2], u[2], -f[2], 0, dot(r), dot(u), -dot(f), 1]);
    camera.matrix = multiply(projection, view);
    return { f, r: r.map((v) => v * camera.tan * aspect), u: u.map((v) => v * camera.tan) };
  }

  function renderWorld(axes, cars, snap, objects, time) {
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    const sunDirection = normalize([0.75, 0.16, 0.5]);

    gl.useProgram(sky.program);
    gl.depthMask(false);
    gl.bindBuffer(gl.ARRAY_BUFFER, shapes.screen);
    const location = gl.getAttribLocation(sky.program, 'position');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
    gl.uniform3fv(sky.uniforms.forward, axes.f);
    gl.uniform3fv(sky.uniforms.right, axes.r);
    gl.uniform3fv(sky.uniforms.up, axes.u);
    gl.uniform3fv(sky.uniforms.top, rgb(theme.top));
    gl.uniform3fv(sky.uniforms.horizon, rgb(theme.horizon));
    gl.uniform3fv(sky.uniforms.sunColor, rgb(theme.sun));
    gl.uniform3fv(sky.uniforms.sun, sunDirection);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    gl.useProgram(solid.program);
    const { uniforms } = solid;
    gl.uniformMatrix4fv(uniforms.view, false, camera.matrix);
    gl.uniform3f(uniforms.eye, camera.x, camera.y, camera.z);
    gl.uniform3fv(uniforms.sun, normalize([0.5, 0.75, 0.3]));
    gl.uniform3fv(uniforms.fogColor, rgb(theme.horizon));
    gl.uniform1f(uniforms.light, theme.light);
    gl.uniform1f(uniforms.haze, 0);
    draw(world.hills, IDENTITY);
    gl.uniform1f(uniforms.haze, 0.0042);
    draw(world.land, IDENTITY);

    const gone = new Set(snap.x);
    kit.info.boxes.forEach(([dist, d], i) => {
      if (!gone.has(i)) {
        const spot = locate(dist, d, 1.35 + Math.sin(time * 3 + i) * 0.15);
        draw(shapes.crate, place([spot.x, spot.y, spot.z], time * 1.8 + i, 0.4));
      }
    });
    for (const [, dist, d] of objects.oils) {
      const spot = locate(dist, d, 0.07);
      draw(shapes.oil, place([spot.x, spot.y, spot.z], spot.heading, spot.pitch));
    }
    for (const [, dist, d] of objects.rockets) {
      const spot = locate(dist, d, 1);
      draw(shapes.rocket, place([spot.x, spot.y, spot.z], spot.heading, spot.pitch));
      puff(spot, '#ff9a2f', 1, 2, 0.4);
    }
    gl.enable(gl.BLEND);
    gl.depthMask(false);
    for (const car of cars) {
      draw(shapes.shadow, place([car.spot.x, car.spot.y + 0.05, car.spot.z], car.heading, car.spot.pitch, car.scale), 0.4);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    for (const car of cars) {
      const hop = Math.abs(Math.sin(time * 21 + car.id)) * 0.035 * Math.min(1, car.v / 20);
      draw(carMesh(kit.roster.get(car.id)?.color ?? 9), place([car.spot.x, car.spot.y + hop, car.spot.z], car.heading, car.spot.pitch, car.scale));
    }
  }

  function drawOverlay(cars, me, dt) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age > p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const at = project(p.x, p.y, p.z);
      if (at) {
        ctx.globalAlpha = 1 - p.age / p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(at.x, at.y, Math.min(60, p.size * at.size), 0, TAU);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (const car of cars) {
      const at = project(car.spot.x, car.spot.y + 0.9, car.spot.z);
      if (!at) {
        continue;
      }
      if (car.flags & 8) {
        ctx.strokeStyle = 'rgba(120,205,255,.9)';
        ctx.fillStyle = 'rgba(57,176,255,.2)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(at.x, at.y, at.size * 2.3, 0, TAU);
        ctx.fill();
        ctx.stroke();
      }
      if (car.id !== kit.myId && at.size > 5) {
        const size = Math.max(11, Math.min(20, at.size * 0.6));
        const y = at.y - at.size * 1.7 * car.scale;
        ctx.font = `700 ${size}px Bahnschrift, "Segoe UI", Roboto, sans-serif`;
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(21,10,34,.8)';
        ctx.strokeText(`${car.place}. ${nameOf(car.id)}`, at.x, y);
        ctx.fillStyle = '#fff';
        ctx.fillText(`${car.place}. ${nameOf(car.id)}`, at.x, y);
      }
    }
    if (flash > 0) {
      flash -= dt * 3;
      ctx.fillStyle = `rgba(240,220,255,${Math.max(0, flash) * 0.7})`;
      ctx.fillRect(0, 0, width, height);
    }
    if (!me) {
      return;
    }
    if (!kit.calm && (me.flags & 1 || me.v > 41)) {
      ctx.strokeStyle = 'rgba(255,255,255,.35)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 16; i++) {
        const angle = Math.random() * TAU;
        const from = (0.36 + Math.random() * 0.2) * Math.hypot(width, height);
        ctx.moveTo(width / 2 + Math.cos(angle) * from, height / 2 + Math.sin(angle) * from);
        ctx.lineTo(width / 2 + Math.cos(angle) * from * 1.2, height / 2 + Math.sin(angle) * from * 1.2);
      }
      ctx.stroke();
    }

    // Circuit map below the buttons in the top right corner.
    const size = Math.min(130, Math.min(width, height) * 0.27);
    const cx = width - size / 2 - 22;
    const cy = 64 + size / 2;
    const scale = size / 370;
    ctx.beginPath();
    for (let i = 0; i < track.n; i += 4) {
      ctx.lineTo(cx + track.x[i] * scale, cy + track.z[i] * scale);
    }
    ctx.closePath();
    ctx.strokeStyle = 'rgba(21,10,34,.7)';
    ctx.lineWidth = 9;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)';
    ctx.lineWidth = 3;
    ctx.stroke();
    for (const car of [...cars.filter((c) => c !== me), me]) {
      ctx.fillStyle = car === me ? '#fff' : colorOf(car.id);
      ctx.strokeStyle = '#150a22';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx + car.spot.x * scale, cy + car.spot.z * scale, car === me ? 6 : 4.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }

    // Steering gauge with the speed.
    const y = height - 26;
    ctx.fillStyle = 'rgba(26,13,40,.7)';
    ctx.fillRect(width / 2 - 70, y, 140, 8);
    ctx.fillStyle = me.flags & 2 ? '#ff5454' : '#ffcf3a';
    ctx.fillRect(width / 2 + Math.min(0, steer * 70), y, Math.abs(steer * 70), 8);
    ctx.fillStyle = '#fff';
    ctx.fillRect(width / 2 - 1.5, y - 3, 3, 14);
    ctx.font = '700 17px Bahnschrift, "Segoe UI", Roboto, sans-serif';
    ctx.strokeStyle = 'rgba(21,10,34,.8)';
    ctx.lineWidth = 4;
    const speed = `${Math.round(me.v * 4.2)} km/h`;
    ctx.strokeText(speed, width / 2, y - 10);
    ctx.fillText(speed, width / 2, y - 10);
    if (thumb.pointer !== null) {
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      ctx.fillRect(thumb.x0 - 75, height * 0.62, 150, 14);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      ctx.arc(thumb.x0 + thumb.value * 65, height * 0.62 + 7, 21, 0, TAU);
      ctx.fill();
    }
  }

  let lastFrame = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    if (net.pace(now)) {
      resize();
    }
    const view = track && net.sample(now, (passed) => passed.e.forEach((event) => handleEvent(event, passed)));
    if (!view) {
      updateEngine(null, false);
      return;
    }
    const time = now / 1000;
    const { a, b, t } = view;
    shake = Math.max(0, shake - dt * 2.5);
    const before = new Map(a.p.map((p) => [p[0], p]));
    own.advance(now, dt, (state, step) => {
      state.brake = braking;
      motion.moveCar(state, track.at(state.dist), steer, state.top ?? 38, step);
    });
    const lag = b.ph === 'race' ? net.lag() : 0;
    const cars = b.p.map((q) => {
      const old = before.get(q[0]);
      const p = old && Math.abs(old[1] - q[1]) < 20 ? old : q;
      const mix = (i) => p[i] + (q[i] - p[i]) * t;
      const car = { id: q[0], dist: mix(1), d: mix(2), psi: mix(3), v: mix(4), flags: q[5], item: q[6], spin: q[7], place: q[8] };
      if (car.id === kit.myId && own.state) {
        const { dist, d, psi, v } = own.state;
        Object.assign(car, { dist, d, psi, v });
      } else {
        // Show rivals where they are now, not where the delayed data has them.
        car.dist += car.v * Math.cos(car.psi) * lag;
        car.d = Math.max(-10.5, Math.min(10.5, car.d + car.v * Math.sin(car.psi) * lag * 0.6));
      }
      car.spot = locate(car.dist, car.d);
      car.heading = car.spot.heading + car.psi + car.spin * 11.42;
      car.scale = car.flags & 16 ? 0.55 : 1;
      if (car.flags & 1) {
        puff({ x: car.spot.x - Math.cos(car.heading) * 2.3, y: car.spot.y, z: car.spot.z - Math.sin(car.heading) * 2.3 }, Math.random() < 0.5 ? '#ff7a2f' : '#ffcf3a', 1, 3, 0.35);
      } else if (car.flags & 4 && car.v > 12 && Math.random() < 0.3) {
        puff(car.spot, theme.verge, 1, 4, 0.4);
      }
      return car;
    });
    const slide = (key) => {
      const old = new Map(a[key].map((o) => [o[0], o]));
      return b[key].map((q) => {
        const p = old.get(q[0]) ?? q;
        return [q[0], p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
      });
    };
    const me = cars.find((car) => car.id === kit.myId);
    const target = me ?? cars.find((car) => car.place === 1) ?? { dist: 0, d: 0, psi: 0, flags: 0 };
    updateHud(b, me, now);
    updateEngine(me, b.ph === 'race');
    const axes = moveCamera(target, b, dt, time);
    renderWorld(axes, cars, b, { oils: slide('o'), rockets: slide('k') }, time);
    drawOverlay(cars, me, dt);
  }

  resize();
  if (gl) {
    setUpGl();
    canvas.addEventListener('webglcontextlost', () => location.reload());
    requestAnimationFrame(frame);
  } else {
    $('status').textContent = 'Dieser Browser kann leider kein WebGL.';
  }
}
