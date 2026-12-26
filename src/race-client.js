/**
 * Browser part of the racing game: tilt steering and a small WebGL renderer for low-poly worlds.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 * @param {(control: number[][]) => any} buildTrack - Shared circuit builder.
 */
export function runRace(createKit, createNetcode, motion, buildTrack) {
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
    city: { name: 'Neonstadt', top: '#0b0630', horizon: '#e0468f', ground: '#1c1145', road: '#2b2547', verge: '#3a2470', wall: '#2fe6d0', sun: '#ffcf6a', light: 1, night: 1, prop: 'tower' },
    desert: { name: 'Kaktuskurve', top: '#3a1a6e', horizon: '#ffb070', ground: '#c4683a', road: '#54414f', verge: '#e08a4c', wall: '#ff5a3c', sun: '#fff0b8', light: 0.98, night: 0, prop: 'cactus' },
    snow: { name: 'Eiszapfenring', top: '#17408a', horizon: '#cfeaff', ground: '#dcedfb', road: '#51617c', verge: '#f4faff', wall: '#ff3d8b', sun: '#ffffff', light: 0.95, night: 0, prop: 'pine' },
    candy: { name: 'Zuckerschock', top: '#48a8ff', horizon: '#ffdcee', ground: '#7fd99a', road: '#6d5a8c', verge: '#a9efb0', wall: '#ff7ab8', sun: '#fffbe0', light: 1, night: 0, prop: 'lolly' },
  };

  const net = createNetcode();
  const own = net.predictor({
    fields: { dist: [0.12, 6], d: [0.18, 2.5], psi: [0.18, 0.5], v: [0.18, 9] },
    jump: (a, b) => Math.abs(a.dist - b.dist) > 25,
  });

  const kit = createKit({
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
    mini: () => {
      kit.tone(300, 900, 0.22, 'square', 0.09);
      kit.hiss('bandpass', 700, 3600, 0.45, 0.3);
    },
    charge: () => kit.tone(720, 1080, 0.09, 'triangle', 0.16),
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
      Object.assign(own.state, { boost: p[5] & 1, spin: p[7], top: p[9], push: own.state.push ?? 0, drift: own.state.drift ?? 0, charge: own.state.charge ?? 0 });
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
      const raw = Math.max(-1, Math.min(1, lean / Math.sin((24 * Math.PI) / 180)));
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
      steer += Math.max(-0.18, Math.min(0.18, target - steer));
    } else {
      steer = gyro.active ? gyro.steer : thumb.value;
    }
    const brake = brakes.size > 0 || ['KeyS', 'ArrowDown', 'ShiftLeft', 'ShiftRight'].some((key) => keys.has(key));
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
    } else if (/^(Key[ADS]|Arrow|Shift)/.test(event.code)) {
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
      thumb.value = Math.max(-1, Math.min(1, (event.clientX - thumb.x0) / 55));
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

  /**
   * Smooth surface over rings with the same number of points, e.g. a car body. Its normals are averaged, so few
   * triangles look round. `color` may be a function of ring and point. A negative `glow` means glossy.
   */
  function skin(data, rings, color, glow = 0) {
    const count = rings[0].length;
    const centers = rings.map((ring) => [0, 1, 2].map((k) => ring.reduce((sum, p) => sum + p[k], 0) / count));
    const vertex = (i, j) => rings[i][((j % count) + count) % count];
    const normal = (i, j) => {
      const before = Math.max(0, i - 1);
      const after = Math.min(rings.length - 1, i + 1);
      const p = vertex(i, j);
      const along = vertex(after, j).map((v, k) => v - vertex(before, j)[k]);
      const around = vertex(i, j + 1).map((v, k) => v - vertex(i, j - 1)[k]);
      let n = cross(along, around);
      if (Math.hypot(...n) < 1e-6) {
        // A ring without size is a tip; it looks away from the rest.
        const inner = centers[i === 0 ? 1 : i - 1];
        return normalize(p.map((v, k) => v - inner[k]));
      }
      n = normalize(n);
      const out = p.map((v, k) => v - (centers[before][k] + centers[after][k]) / 2);
      return n[0] * out[0] + n[1] * out[1] + n[2] * out[2] < 0 ? n.map((v) => -v) : n;
    };
    const push = (i, j, tint) => data.push(...vertex(i, j), ...normal(i, j), ...tint, glow);
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < count; j++) {
        const tint = typeof color === 'function' ? color(i, j) : color;
        for (const [a, b] of [[i, j], [i + 1, j], [i + 1, j + 1], [i, j], [i + 1, j + 1], [i, j + 1]]) {
          push(a, b, tint);
        }
      }
    }
    for (const end of [0, rings.length - 1]) {
      const tint = typeof color === 'function' ? color(end, 0) : color;
      for (let j = 0; j < count; j++) {
        triangle(data, vertex(end, j), vertex(end, j + 1), centers[end], tint, glow, centers[Math.floor(rings.length / 2)]);
      }
    }
  }

  /** Round body from a profile of `[radius, height]`, turned around the axis `y` (standing) or `z` (wheels). */
  function lathe(data, [x, y, z], profile, color, glow = 0, sides = 12, axis = 'y') {
    skin(data, profile.map(([r, h]) => Array.from({ length: sides }, (_, i) => {
      const a = (i / sides) * TAU;
      return axis === 'y' ? [x + Math.cos(a) * r, y + h, z + Math.sin(a) * r] : [x + Math.cos(a) * r, y + Math.sin(a) * r, z + h];
    })), color, glow);
  }

  /** Smooth ellipsoid with the radii `size`. */
  function blob(data, [x, y, z], [rx, ry, rz], color, glow = 0, sides = 12) {
    const rows = Math.max(4, Math.round(sides * 0.6));
    skin(data, Array.from({ length: rows + 1 }, (_, i) => {
      const b = (i / rows) * Math.PI;
      return Array.from({ length: sides }, (__, j) => {
        const a = (j / sides) * TAU;
        return [x + rx * Math.sin(b) * Math.cos(a), y + ry * Math.cos(b), z + rz * Math.sin(b) * Math.sin(a)];
      });
    }), color, glow);
  }

  /** Car body from cross-sections `[x, middle, half height, half width]` with rounded corners. */
  function hull(data, sections, color, glow, sides = 16) {
    const bent = (v) => Math.sign(v) * Math.abs(v) ** 0.62;
    skin(data, sections.map(([x, y, h, w]) => Array.from({ length: sides }, (_, i) => {
      const a = ((i + 0.5) / sides) * TAU;
      return [x, y + bent(Math.sin(a)) * h, bent(Math.cos(a)) * w];
    })), color, glow);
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
      Object.values(world).forEach((mesh) => gl.deleteBuffer(mesh.buffer));
    }
    const { data, high } = buildLand(info);
    world = { land: upload(data), scene: upload(high), hills: upload(buildHills()) };
    skids.used = skids.next = 0;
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
    /* Everything that stands on the ground and casts shadows */
    const high = [];
    const random = seeded(Math.round(track.length * 100) + 1);
    const colors = Object.fromEntries(['ground', 'road', 'verge', 'wall'].map((k) => [k, rgb(theme[k])]));
    const white = [1, 1, 1];
    const black = [0.08, 0.07, 0.12];
    const { n } = track;
    /** Point at sample i, sideways offset d and height h above the road. */
    const at = (i, d, h) => {
      const part = i - Math.floor(i);
      if (part > 0) {
        return blend(at(Math.floor(i), d, h), at(Math.floor(i) + 1, d, h), part);
      }
      const k = ((i % n) + n) % n;
      return [track.x[k] - Math.sin(track.heading[k]) * d, track.y[k] + h, track.z[k] + Math.cos(track.heading[k]) * d];
    };
    const strip = (i, d0, h0, d1, h1, color, glow = 0, inside = null) =>
      quad(data, at(i, d0, h0), at(i, d1, h1), at(i + 1, d1, h1), at(i + 1, d0, h0), color, glow, inside);
    const slab = (i0, i1, d0, d1, h0, h1, color, glow = 0) =>
      hexahedron(high, [h0, h1].flatMap((h) => [at(i0, d0, h), at(i0, d1, h), at(i1, d1, h), at(i1, d0, h)]), color, glow);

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
      slab(0, 1, side * 11.8, side * 13, -4, 8.6, blend(colors.wall, black, 0.2), -0.6);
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
    buildTrackside({ data, high, at, random, slab, white, black });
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
        addProp(high, spot, random, black, white);
      }
    }
    return { data, high };
  }

  /** Lamps, arrow boards, arches, a grandstand and balloons, which make the circuit look like an event. */
  function buildTrackside({ high, at, random, slab, white, black }) {
    const { n } = track;
    const metal = [0.42, 0.42, 0.52];
    const accent = rgb(theme.wall);
    const party = () => rgb(kit.COLORS[Math.floor(random() * 8)]);
    for (let i = 14; i < n - 8; i += 13) {
      const side = (i / 13) % 2 < 1 ? 1 : -1;
      if (Math.abs(track.curve[i]) < 1 / 60) {
        const foot = at(i, side * 13, -1);
        lathe(high, foot, [[0.32, 0], [0.16, 0.8], [0.12, 7.6]], metal, -0.4, 6);
        const head = at(i, side * 10.6, 6.7);
        hexahedron(high, [0, 0.16].flatMap((h) => [at(i, side * 13, 6.6 + h), at(i, side * 10, 6.7 + h), at(i + 0.1, side * 10, 6.7 + h), at(i + 0.1, side * 13, 6.6 + h)]), metal, 0);
        blob(high, head, [0.75, 0.22, 0.75], [1, 0.93, 0.7], 1, 8);
      }
    }
    // Arrows on the outside of sharp curves show the way early.
    for (let i = 0; i < n; i += 5) {
      const bend = track.curve[i];
      if (Math.abs(bend) > 1 / 48) {
        const side = -Math.sign(bend);
        const d = side * 13;
        slab(i, i + 1.6, d, d + side * 0.3, 0.6, 3, [0.08, 0.06, 0.14], -0.5);
        const p = (k, h) => at(Math.floor(i), d - side * 0.12, h).map((v, axis) => v + (at(i + 2, d - side * 0.12, h)[axis] - v) * k);
        for (const offset of [0.08, 0.4]) {
          quad(high, p(offset, 0.9), p(offset + 0.16, 0.9), p(offset + 0.4, 1.8), p(offset + 0.24, 1.8), accent, 1);
          quad(high, p(offset + 0.24, 1.8), p(offset + 0.4, 1.8), p(offset + 0.16, 2.7), p(offset, 2.7), accent, 1);
        }
      }
    }
    // Inflatable arches over the item boxes.
    for (const part of [0.17, 0.42, 0.67, 0.9]) {
      const i = Math.round(part * n) + 2;
      const tone = party();
      skin(high, Array.from({ length: 19 }, (_, k) => {
        const angle = (k / 18) * Math.PI;
        const base = at(i, 0, 0);
        const across = at(i, 1, 0).map((v, axis) => v - base[axis]);
        return Array.from({ length: 10 }, (__, j) => {
          const a = (j / 10) * TAU;
          const reach = Math.cos(angle) * (13 + Math.cos(a) * 0.95);
          const along = Math.sin(a) * 0.95;
          return [base[0] + across[0] * reach + across[2] * along, base[1] - 1 + Math.sin(angle) * (9.4 + Math.cos(a) * 0.95), base[2] + across[2] * reach - across[0] * along];
        });
      }), (ring) => (ring % 4 < 2 ? tone : white), -0.35);
    }
    // Grandstand with a colorful crowd along the start.
    for (const side of [-1, 1]) {
      for (let row = 0; row < 4; row++) {
        const d = side * (15 + row * 1.7);
        slab(3, 17, d, d + side * 1.7, -3, 0.8 + row * 1.1, blend(accent, black, 0.62), 0);
        for (let seat = 0; seat < 24; seat++) {
          if (random() < 0.8) {
            const spot = at(3 + Math.floor(seat * 0.57), d + side * 0.8, 0.8 + row * 1.1);
            const shirt = party();
            blob(high, [spot[0], spot[1] + 0.45, spot[2]], [0.4, 0.55, 0.4], shirt, 0, 6);
            blob(high, [spot[0], spot[1] + 1.15, spot[2]], [0.27, 0.3, 0.27], [[1, 0.8, 0.62], [0.55, 0.36, 0.25], [0.86, 0.62, 0.45]][Math.floor(random() * 3)], 0, 6);
          }
        }
      }
      slab(3, 17, side * 14.6, side * 22, 8.2, 8.5, accent, -0.5);
      for (const i of [3, 10, 16]) {
        slab(i, i + 0.2, side * 21.4, side * 21.8, -3, 8.3, metal, 0);
      }
    }
    for (let k = 0; k < 7; k++) {
      const angle = (k / 7) * TAU + random();
      const radius = 190 + random() * 110;
      const spot = [Math.cos(angle) * radius, 52 + random() * 48, Math.sin(angle) * radius];
      const one = party();
      const two = random() < 0.5 ? white : party();
      lathe(high, spot, [[1.6, -11], [5, -6], [8.6, 0], [8.9, 4], [7, 8.4], [3.6, 10.8], [0, 11.6]],
        (_, j) => (j % 4 < 2 ? one : two), -0.2, 16);
      box(high, [spot[0], spot[1] - 14.5, spot[2]], [2.4, 1.8, 2.4], [0.5, 0.32, 0.18]);
    }
  }

  function addProp(data, [x, y, z], random, black, white) {
    const s = 0.8 + random() * 0.9;
    const party = () => rgb(kit.COLORS[Math.floor(random() * 8)]);
    if (theme.prop === 'tower') {
      const h = 12 + random() * 34;
      const w = 5 + random() * 6;
      const neon = party();
      const shell = blend([0.12, 0.09, 0.3], [0.2, 0.12, 0.38], random());
      const tiers = random() < 0.5 ? 1 : 2;
      for (let tier = 0; tier < tiers; tier++) {
        const width = w * (1 - tier * 0.35);
        const from = tier * h * 0.6;
        const to = tier === 0 && tiers === 2 ? h * 0.6 : h;
        box(data, [x, y + (from + to) / 2, z], [width, to - from, width], shell, -0.75);
        box(data, [x, y + to, z], [width + 0.5, 0.35, width + 0.5], neon, 1);
        for (let level = from + 2.4; level < to - 1.5; level += 2.4) {
          if (random() < 0.8) {
            const lit = random() < 0.6 ? [1, 0.82, 0.45] : random() < 0.5 ? neon : [0.55, 0.8, 1];
            box(data, [x, y + level, z], [width + 0.12, 0.75, width * (0.25 + random() * 0.6)], lit, 0.85);
            box(data, [x, y + level, z], [width * (0.25 + random() * 0.6), 0.75, width + 0.12], lit, 0.85);
          }
        }
      }
      lathe(data, [x, y + h, z], [[0.2, 0], [0.05, 5]], [0.4, 0.4, 0.5], 0, 5);
      blob(data, [x, y + h + 5, z], [0.3, 0.3, 0.3], [1, 0.25, 0.3], 1, 6);
    } else if (theme.prop === 'cactus') {
      const kind = random();
      if (kind < 0.25) {
        const base = rgb(theme.ground);
        const r = 5 * s;
        lathe(data, [x, y - 1, z], [[r * 1.15, 0], [r, r * 0.5], [r * 0.82, r * 0.55], [r * 0.8, r * 1.1], [r * 0.62, r * 1.18], [r * 0.58, r * 1.6], [0, r * 1.66]],
          (ring) => blend(base, ring % 2 ? white : black, ring % 2 ? 0.14 : 0.3), 0, 9);
      } else if (kind < 0.45) {
        for (let i = 0; i < 3; i++) {
          blob(data, [x + (i - 1) * 1.6 * s, y + 0.7, z + random() * 2], [1.3 * s, (0.8 + random()) * s, 1.1 * s], blend(rgb(theme.ground), black, 0.2 + random() * 0.2), 0, 7);
        }
      } else {
        const green = blend([0.16, 0.5, 0.3], [0.35, 0.62, 0.28], random());
        const ribbed = (_, j) => (j % 2 ? green : blend(green, black, 0.18));
        lathe(data, [x, y, z], [[0.75 * s, 0], [0.9 * s, 1.5 * s], [0.9 * s, 5.6 * s], [0.55 * s, 6.5 * s], [0, 6.8 * s]], ribbed, 0, 12);
        for (const side of [-1, 1]) {
          const lift = (1.8 + random() * 1.4) * s;
          blob(data, [x + side * 1.15 * s, y + lift, z], [1.1 * s, 0.45 * s, 0.45 * s], green, 0, 8);
          lathe(data, [x + side * 2 * s, y + lift - 0.2 * s, z], [[0.3 * s, -0.2 * s], [0.5 * s, 0.2 * s], [0.5 * s, 2 * s], [0, 2.6 * s]], ribbed, 0, 10);
        }
        blob(data, [x, y + 6.9 * s, z], [0.5 * s, 0.35 * s, 0.5 * s], [1, 0.35, 0.6], 0.3, 7);
      }
    } else if (theme.prop === 'pine') {
      if (random() < 0.1) {
        blob(data, [x, y + 1.3, z], [1.6, 1.5, 1.6], white, -0.1);
        blob(data, [x, y + 3.4, z], [1.1, 1.05, 1.1], white, -0.1);
        blob(data, [x, y + 5, z], [0.75, 0.72, 0.75], white, -0.1);
        lathe(data, [x, y + 5.5, z], [[1, 0], [1, 0.1], [0.6, 0.12], [0.6, 0.9], [0, 0.95]], black, 0, 10);
        blob(data, [x, y + 4.25, z], [0.95, 0.24, 0.95], party(), 0, 10);
      } else if (random() < 0.12) {
        for (let i = 0; i < 4; i++) {
          cone(data, [x + (random() - 0.5) * 4, y, z + (random() - 0.5) * 4], 0.9 * s, (3 + random() * 6) * s, [0.62, 0.88, 1], -0.9, 5);
        }
      } else {
        const green = blend([0.06, 0.34, 0.33], [0.1, 0.46, 0.36], random());
        lathe(data, [x, y, z], [[0.55 * s, 0], [0.4 * s, 2.4 * s]], [0.38, 0.25, 0.2], 0, 7);
        for (let i = 0; i < 4; i++) {
          const r = (3.3 - i * 0.72) * s;
          const from = (1.5 + i * 1.65) * s;
          lathe(data, [x, y + from, z], [[r * 0.2, 0.35 * s], [r, 0], [r * 0.62, 1 * s], [r * 0.22, 2.4 * s], [0, 2.7 * s]],
            (ring) => (ring > 1 ? white : green), 0, 9);
        }
      }
    } else {
      const kind = random();
      const color = party();
      if (kind < 0.45) {
        lathe(data, [x, y, z], [[0.3, 0], [0.3, 7 * s]], (ring) => (ring % 2 ? color : white), -0.4, 7);
        const turn = random() * Math.PI;
        const flat = [];
        lathe(flat, [0, 0, 0], [[0, -0.5 * s], [2.1 * s, -0.42 * s], [2.5 * s, 0], [2.1 * s, 0.42 * s], [0, 0.5 * s]], (_, j) => (j % 4 < 2 ? color : white), -0.7, 16, 'z');
        // Turn the finished disc to a random side.
        for (let i = 0; i < flat.length; i += 10) {
          for (const o of [0, 3]) {
            const [a, b] = [flat[i + o], flat[i + o + 2]];
            flat[i + o] = a * Math.cos(turn) - b * Math.sin(turn) + (o ? 0 : x);
            flat[i + o + 1] += o ? 0 : y + 8.6 * s;
            flat[i + o + 2] = a * Math.sin(turn) + b * Math.cos(turn) + (o ? 0 : z);
          }
          data.push(...flat.slice(i, i + 10));
        }
      } else if (kind < 0.75) {
        const soft = blend(color, white, 0.35);
        lathe(data, [x, y, z], [[2.4 * s, 0], [3.4 * s, 2.6 * s]], (_, j) => (j % 2 ? soft : blend(soft, black, 0.2)), 0, 16);
        lathe(data, [x, y + 2.6 * s, z], [[3.7 * s, 0], [3.8 * s, 0.7 * s], [2.9 * s, 1.5 * s], [2.6 * s, 2.1 * s], [1.6 * s, 2.7 * s], [1.2 * s, 3.3 * s], [0, 3.8 * s]], white, -0.25, 14);
        blob(data, [x, y + 6.8 * s, z], [0.9 * s, 0.9 * s, 0.9 * s], [0.95, 0.12, 0.25], -0.9);
      } else {
        lathe(data, [x, y, z], [[2.2 * s, 0], [2.4 * s, 0.5 * s], [1.9 * s, 2.2 * s], [1.1 * s, 3.2 * s], [0, 3.5 * s]], color, -0.6, 12);
      }
    }
  }

  function buildHills() {
    const data = [];
    const random = seeded(77);
    const far = rgb(theme.horizon);
    const near = blend(far, rgb(theme.top), 0.42);
    const cap = theme.prop === 'pine' ? [1, 1, 1] : null;
    for (let layer = 0; layer < 2; layer++) {
      for (let i = 0; i < 30; i++) {
        const angle = (i / 30) * TAU + random() * 0.15;
        const radius = 560 - layer * 110 + random() * 50;
        const h = (theme.prop === 'cactus' ? 45 : 70) * (0.5 + random()) * (1 - layer * 0.35);
        const r = 70 + random() * 60;
        const color = blend(near, far, (layer ? 0.1 : 0.5) + random() * 0.2);
        const profile = theme.prop === 'cactus' ? [[r, 0], [r * 0.75, h * 0.7], [r * 0.62, h], [0, h * 1.03]]
          : theme.prop === 'pine' ? [[r, 0], [r * 0.5, h * 0.55], [r * 0.24, h * 0.95], [0, h * 1.3]] : [[r, 0], [r * 0.85, h * 0.45], [r * 0.5, h * 0.85], [0, h]];
        lathe(data, [Math.cos(angle) * radius, GROUND - 6, Math.sin(angle) * radius], profile, cap ? (ring) => (ring > 1 ? blend(color, cap, 0.7) : color) : color, 0.7, 7);
      }
    }
    return data;
  }

  /* Body sections [x, middle, half height, half width], then wheels as [x, side, radius, width] */
  const MODELS = [
    { // Roadster
      body: [[-2.15, 0.66, 0.1, 0.5], [-2, 0.7, 0.24, 0.8], [-1.3, 0.76, 0.34, 0.96], [-0.5, 0.68, 0.28, 0.84], [0.5, 0.66, 0.27, 0.84], [1.25, 0.66, 0.28, 0.94], [1.85, 0.57, 0.2, 0.78], [2.2, 0.5, 0.08, 0.5]],
      wheels: [[-1.28, 0.95, 0.5, 0.42], [1.28, 0.94, 0.45, 0.36]], seat: -0.35, lift: 0,
    },
    { // Hot rod with a bare engine
      body: [[-2.1, 0.84, 0.12, 0.6], [-1.9, 0.86, 0.32, 0.8], [-0.9, 0.86, 0.36, 0.84], [-0.2, 0.7, 0.24, 0.66], [1.2, 0.66, 0.24, 0.5], [2, 0.64, 0.26, 0.42], [2.12, 0.64, 0.14, 0.3]],
      wheels: [[-1.3, 1.02, 0.62, 0.54], [1.5, 0.92, 0.42, 0.3]], seat: -0.75, lift: 0.18,
    },
    { // Buggy with a cage
      body: [[-1.8, 0.84, 0.1, 0.42], [-1.6, 0.86, 0.26, 0.62], [-0.6, 0.78, 0.26, 0.74], [0.6, 0.76, 0.24, 0.7], [1.5, 0.74, 0.2, 0.56], [2, 0.68, 0.08, 0.34]],
      wheels: [[-1.3, 1.02, 0.6, 0.44], [1.36, 1, 0.56, 0.38]], seat: -0.4, lift: 0.12,
    },
    { // Formula racer
      body: [[-2.1, 0.62, 0.14, 0.3], [-1.6, 0.74, 0.34, 0.44], [-0.7, 0.68, 0.3, 0.72], [0.2, 0.6, 0.24, 0.62], [1.1, 0.52, 0.17, 0.34], [2.3, 0.4, 0.07, 0.16]],
      wheels: [[-1.4, 0.98, 0.53, 0.5], [1.42, 0.96, 0.46, 0.4]], seat: -0.3, lift: -0.04,
    },
  ];

  const carMeshes = new Map();
  /** Body and wheels of the car with this color. Wheels are separate, so they can turn. */
  function carMesh(index) {
    if (!carMeshes.has(index)) {
      const data = [];
      const color = rgb(kit.COLORS[index] ?? kit.COLORS[0]);
      const model = MODELS[index % MODELS.length];
      const kind = index % MODELS.length;
      const dark = blend(color, [0.05, 0.02, 0.1], 0.6);
      const trim = [[1, 1, 1], [1, 0.8, 0.25], [0.12, 0.1, 0.18], [1, 1, 1]][(index >> 2) % 4];
      const black = [0.06, 0.05, 0.09];
      const chrome = [0.75, 0.77, 0.85];
      const paint = -0.9;
      // A stripe runs over the middle of the paint.
      hull(data, model.body, (_, j) => (j === 3 || j === 4 ? trim : j > 8 && j < 15 ? dark : color), paint);
      const tail = model.body[1];
      const nose = model.body[model.body.length - 2];
      const seat = model.seat;
      const top = 0.9 + model.lift;
      blob(data, [seat - 0.1, top + 0.02, 0], [0.72, 0.2, 0.5], black, 0, 12);
      if (kind !== 3) {
        // Fenders; the formula racer has none.
        for (const [x, side, r, w] of model.wheels) {
          for (const s of [-1, 1]) {
            if (kind !== 1 || x < 0) {
              blob(data, [x, r + 0.2, s * side], [r * 1.18, r * 0.72, w * 0.72], color, paint, 12);
            }
          }
        }
      }
      for (const s of [-1, 1]) {
        blob(data, [nose[0] - 0.05, nose[1] + nose[2] * 0.4, s * nose[3] * 0.72], [0.17, 0.12, 0.17], [1, 0.96, 0.78], 1, 8);
        blob(data, [tail[0] - 0.02, tail[1] + 0.05, s * tail[3] * 0.7], [0.1, 0.09, 0.2], [1, 0.1, 0.16], 1, 8);
        skin(data, [-0.32, 0.08].map((x) => Array.from({ length: 8 }, (_, j) => [tail[0] + x, 0.42 + Math.sin((j / 8) * TAU) * 0.12, s * 0.34 + Math.cos((j / 8) * TAU) * 0.12])), chrome, -1);
        blob(data, [tail[0] - 0.33, 0.42, s * 0.34], [0.02, 0.08, 0.08], [0.02, 0.01, 0.03], 0, 6);
      }
      if (kind === 0) {
        hull(data, [[-2.05, 1.3, 0.03, 0.9], [-1.62, 1.26, 0.04, 0.92]], trim, paint, 8);
        box(data, [-1.8, 1.12, 0.5], [0.12, 0.3, 0.08], black);
        box(data, [-1.8, 1.12, -0.5], [0.12, 0.3, 0.08], black);
        hull(data, [[0.34, 1.02, 0.02, 0.62], [0.12, 1.24, 0.03, 0.56]], [0.55, 0.85, 1], -1, 10);
      } else if (kind === 1) {
        box(data, [0.75, 0.98, 0], [0.9, 0.34, 0.5], chrome, -0.9);
        for (let i = 0; i < 4; i++) {
          for (const s of [-1, 1]) {
            skin(data, [[0, 0], [0.16, 0.24], [0.1, 0.5]].map(([out, up]) => Array.from({ length: 6 }, (_, j) => [0.42 + i * 0.22 + Math.cos((j / 6) * TAU) * 0.06 - up * 0.3, 1.02 + up * 0.6, s * (0.26 + out) + Math.sin((j / 6) * TAU) * 0.06])), chrome, -1);
          }
        }
        lathe(data, [0.75, 1.14, 0], [[0.2, 0], [0.3, 0.12], [0.3, 0.24], [0.1, 0.3]], trim, -0.9, 10);
      } else if (kind === 2) {
        for (const s of [-1, 1]) {
          const tube = [[0.5, 0.95], [0.2, 1.75], [-0.9, 1.95], [-1.5, 1.05]];
          skin(data, tube.map(([x, y]) => Array.from({ length: 6 }, (_, j) => [x + Math.cos((j / 6) * TAU) * 0.055, y + Math.cos((j / 6) * TAU) * 0.055, s * 0.6 + Math.sin((j / 6) * TAU) * 0.055])), trim, -0.8);
          blob(data, [0.12, 1.95, s * 0.32], [0.1, 0.15, 0.15], [1, 0.95, 0.75], 1, 8);
        }
        box(data, [0.2, 1.78, 0], [0.09, 0.09, 1.2], trim, -0.8);
        box(data, [-0.9, 1.95, 0], [0.09, 0.09, 1.2], trim, -0.8);
        lathe(data, [-1.72, 1.12, 0], [[0.44, -0.16], [0.52, 0], [0.44, 0.16]], black, 0, 12);
      } else {
        hull(data, [[-2.25, 1.3, 0.04, 0.95], [-1.85, 1.24, 0.05, 0.95]], trim, paint, 8);
        hull(data, [[1.95, 0.3, 0.03, 0.95], [2.35, 0.27, 0.03, 0.95]], color, paint, 8);
        for (const s of [-1, 1]) {
          box(data, [-2.05, 1.1, s * 0.93], [0.6, 0.6, 0.05], color, paint);
          hull(data, [[-1.1, 0.6, 0.08, 0.16], [-0.5, 0.62, 0.22, 0.24], [0.35, 0.58, 0.16, 0.12]].map(([x, y, h, w]) => [x, y, h, w]), black, 0, 8);
        }
        box(data, [-2, 0.95, 0], [0.3, 0.6, 0.08], black);
        blob(data, [-1.1, 1.22, 0], [0.6, 0.24, 0.2], color, paint, 10);
      }
      // The driver: suit, arms on the wheel and a helmet with the googly eyes that are a family tradition.
      const suit = blend(color, [1, 1, 1], 0.3);
      blob(data, [seat - 0.12, top + 0.28, 0], [0.32, 0.42, 0.42], suit, 0, 10);
      for (const s of [-1, 1]) {
        blob(data, [seat + 0.2, top + 0.32, s * 0.33], [0.34, 0.11, 0.11], suit, 0, 8);
        blob(data, [seat + 0.5, top + 0.32, s * 0.24], [0.11, 0.11, 0.11], [1, 1, 1], 0, 8);
        blob(data, [seat + 0.36, top + 0.98, s * 0.19], [0.13, 0.17, 0.16], [1, 1, 1], 0.25, 10);
        blob(data, [seat + 0.46, top + 0.98, s * 0.19], [0.06, 0.09, 0.08], [0.03, 0.02, 0.06], -0.8, 8);
      }
      blob(data, [seat + 0.6, top + 0.3, 0], [0.05, 0.2, 0.25], black, 0, 10);
      blob(data, [seat - 0.05, top + 0.92, 0], [0.5, 0.48, 0.48], (_, j) => (j === 0 || j === 7 || j === 8 || j === 15 ? trim : color), paint, 16);
      blob(data, [seat + 0.13, top + 0.93, 0], [0.38, 0.26, 0.42], black, -1, 12);

      const wheels = model.wheels.flatMap(([x, side, r, w]) => {
        const mesh = [];
        lathe(mesh, [0, 0, 0], [[r * 0.62, -w / 2], [r * 0.92, -w / 2], [r, -w * 0.32], [r, w * 0.32], [r * 0.92, w / 2], [r * 0.62, w / 2]], [0.08, 0.075, 0.1], 0, 16, 'z');
        lathe(mesh, [0, 0, 0], [[0, -w * 0.4], [r * 0.64, -w * 0.42], [r * 0.64, w * 0.42], [0, w * 0.4]], (_, j) => (j % 4 === 0 ? [0.12, 0.11, 0.16] : chrome), -0.9, 16, 'z');
        blob(mesh, [0, 0, 0], [r * 0.2, r * 0.2, w * 0.56], trim, -0.7, 8);
        const buffer = upload(mesh);
        return [-1, 1].map((s) => ({ mesh: buffer, x, r, side: s * side, front: x > 0 }));
      });
      carMeshes.set(index, { body: upload(data), wheels });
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
  let depth = null;
  let sky = null;
  let shapes = null;
  /* Shadows of the surroundings as seen from the sun; missing on browsers without depth textures */
  let shadows = null;

  /* Tire marks: a ring of quads that is overwritten from the oldest on */
  const skids = { limit: 420, next: 0, used: 0, dirty: false, mesh: null, data: null, last: new Map() };

  function setUpShadows() {
    if (!gl.getExtension('WEBGL_depth_texture')) {
      return;
    }
    const size = kit.touch ? 1024 : 2048;
    const texture = (format, type) => {
      const result = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, result);
      gl.texImage2D(gl.TEXTURE_2D, 0, format, size, size, 0, format, type, null);
      for (const [name, value] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) {
        gl.texParameteri(gl.TEXTURE_2D, name, value);
      }
      return result;
    };
    const color = texture(gl.RGBA, gl.UNSIGNED_BYTE);
    const map = texture(gl.DEPTH_COMPONENT, gl.UNSIGNED_INT);
    const target = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, map, 0);
    const works = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindTexture(gl.TEXTURE_2D, map);
    shadows = works ? { size, target, matrix: IDENTITY } : null;
  }

  function setUpGl() {
    solid = program(`
      attribute vec3 position; attribute vec3 normal; attribute vec3 color; attribute float glow;
      uniform mat4 view; uniform mat4 model; uniform mat4 sunView;
      varying vec3 world; varying vec3 facing; varying vec3 tint; varying float shine; varying vec3 lamp;
      void main() {
        vec4 p = model * vec4(position, 1.0);
        world = p.xyz;
        facing = mat3(model) * normal;
        tint = color;
        shine = glow;
        lamp = (sunView * vec4(p.xyz + normalize(facing) * 0.06, 1.0)).xyz * 0.5 + 0.5;
        gl_Position = view * p;
      }`, `
      precision highp float;
      varying vec3 world; varying vec3 facing; varying vec3 tint; varying float shine; varying vec3 lamp;
      uniform vec3 fogColor; uniform vec3 top; uniform vec3 bounce; uniform vec3 sunColor; uniform vec3 eye; uniform vec3 sun;
      uniform float alpha; uniform float light; uniform float haze; uniform float shaded;
      uniform sampler2D map;
      float seen(vec2 offset) { return step(lamp.z - 0.0012, texture2D(map, lamp.xy + offset * shaded).r); }
      void main() {
        vec3 n = normalize(facing);
        vec3 ray = normalize(world - eye);
        float glow = max(shine, 0.0);
        float gloss = max(-shine, 0.0);
        float open = 1.0;
        if (shaded > 0.0 && lamp.x > 0.0 && lamp.x < 1.0 && lamp.y > 0.0 && lamp.y < 1.0 && lamp.z < 1.0) {
          open = (seen(vec2(-0.7, -0.3)) + seen(vec2(0.3, -0.7)) + seen(vec2(0.7, 0.3)) + seen(vec2(-0.3, 0.7))) * 0.25;
          vec2 rim = abs(lamp.xy - 0.5) * 2.0;
          open = mix(open, 1.0, smoothstep(0.8, 1.0, max(rim.x, rim.y)));
        }
        vec3 heaven = mix(fogColor, top, 0.45) * 0.55 + 0.42;
        vec3 ambient = mix(bounce * 0.45 + 0.1, heaven, n.y * 0.5 + 0.5);
        float direct = max(dot(n, sun), 0.0) * open;
        vec3 shade = tint * light * (ambient * 0.72 + (sunColor * 0.6 + 0.4) * direct * 0.72);
        if (gloss > 0.0) {
          vec3 mirror = reflect(ray, n);
          vec3 around = mix(mix(bounce * 0.35, fogColor, smoothstep(-0.25, 0.05, mirror.y)), top * 0.8 + 0.2, smoothstep(0.05, 0.7, mirror.y));
          float edge = pow(1.0 - max(dot(-ray, n), 0.0), 3.0);
          shade = mix(shade, around, gloss * (0.1 + 0.55 * edge));
          shade += sunColor * open * gloss * (pow(max(dot(mirror, sun), 0.0), 70.0) * 0.9 + pow(max(dot(mirror, sun), 0.0), 9.0) * 0.12);
        }
        shade = mix(shade, tint * 1.08, glow);
        float d = distance(world, eye) * haze;
        float fog = (1.0 - exp(-d * d)) * (1.0 - glow * 0.35);
        vec3 mist = mix(fogColor, sunColor, pow(max(dot(ray, sun), 0.0), 6.0) * 0.4);
        gl_FragColor = vec4(mix(shade, mist, fog), alpha);
      }`);
    depth = program(`
      attribute vec3 position; uniform mat4 view; uniform mat4 model;
      void main() { gl_Position = view * model * vec4(position, 1.0); }`, `
      precision mediump float;
      void main() { gl_FragColor = vec4(1.0); }`);
    sky = program(`
      attribute vec2 position; varying vec2 screen;
      void main() { screen = position; gl_Position = vec4(position, 0.9999, 1.0); }`, `
      precision highp float;
      varying vec2 screen;
      uniform vec3 forward; uniform vec3 right; uniform vec3 up; uniform vec3 top; uniform vec3 horizon; uniform vec3 sunColor; uniform vec3 sun;
      uniform float night; uniform float time;
      float random(vec2 p) { p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
      float noise(vec2 p) {
        vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(random(i), random(i + vec2(1.0, 0.0)), f.x), mix(random(i + vec2(0.0, 1.0)), random(i + 1.0), f.x), f.y);
      }
      void main() {
        vec3 ray = normalize(forward + right * screen.x + up * screen.y);
        float h = clamp(ray.y * 1.9, 0.0, 1.0);
        vec3 color = mix(horizon, top, pow(h, 0.6));
        float d = distance(ray, sun);
        color += sunColor * 0.4 * exp(-d * 3.2);
        float stripe = step(0.35, fract((ray.y - sun.y) * 42.0)) + step(0.03, ray.y - sun.y);
        color = mix(color, sunColor, (1.0 - smoothstep(0.17, 0.176, d)) * min(1.0, stripe) * night);
        color += sunColor * (1.0 - smoothstep(0.05, 0.075, d)) * (1.0 - night);
        if (ray.y > 0.015) {
          vec2 plane = ray.xz / (ray.y + 0.12);
          if (night > 0.5) {
            vec2 cell = floor(ray.xz / (ray.y + 0.6) * 230.0);
            float star = random(cell);
            color += step(0.9925, star) * (0.5 + 0.5 * sin(time * 2.0 + star * 900.0)) * h;
          }
          vec2 drift = plane * 1.5 + time * 0.012;
          float cloud = noise(drift) * 0.55 + noise(drift * 2.3 + 7.0) * 0.28 + noise(drift * 5.1) * 0.17;
          float cover = smoothstep(0.52, 0.8, cloud) * smoothstep(0.015, 0.2, ray.y);
          vec3 fluff = mix(mix(vec3(1.0), sunColor, 0.25), mix(horizon, top, 0.55) * 1.15, night);
          color = mix(color, fluff, cover * mix(0.85, 0.45, night));
        }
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
      shadow: make((data) => flat(data, 2.4, 1.3, [0, 0, 0], 0)),
      oil: make((data) => {
        flat(data, 1.9, 1.7, [0.05, 0.02, 0.09], -0.9);
        flat(data, 1.2, 1, [0.35, 0.15, 0.6], -1, 0.02);
        flat(data, 0.5, 0.4, [0.2, 0.7, 0.75], -1, 0.04);
      }),
      crate: make((data) => {
        hull(data, [[-0.8, 0, 0.6, 0.6], [-0.72, 0, 0.76, 0.76], [0, 0, 0.8, 0.8], [0.72, 0, 0.76, 0.76], [0.8, 0, 0.6, 0.6]],
          (_, j) => rgb(['#ff5a8a', '#ffb02f', '#ffe45a', '#5ae0a0', '#5ab4ff', '#b48cff', '#ff5a8a', '#ffb02f'][j >> 1]), -1, 16);
        for (const axis of [0, 1, 2]) {
          const size = [0.4, 0.4, 0.4];
          size[axis] = 1.72;
          box(data, [0, 0, 0], size, [1, 1, 1], 0.95);
        }
      }),
      rocket: make((data) => {
        skin(data, [[-1, 0.2], [-0.8, 0.3], [0.5, 0.32], [1, 0.2], [1.35, 0]].map(([x, r]) => Array.from({ length: 12 }, (_, j) => [x, Math.sin((j / 12) * TAU) * r, Math.cos((j / 12) * TAU) * r])),
          (ring) => (ring > 1 ? [1, 0.2, 0.28] : [0.95, 0.95, 1]), -0.8);
        box(data, [-0.75, 0, 0], [0.5, 0.08, 1.3], [1, 0.2, 0.28], -0.6);
        box(data, [-0.75, 0, 0], [0.5, 1.3, 0.08], [1, 0.2, 0.28], -0.6);
        blob(data, [-1.25, 0, 0], [0.5, 0.26, 0.26], [1, 0.75, 0.2], 1, 8);
      }),
      flame: make((data) => {
        blob(data, [-0.55, 0, 0], [0.75, 0.17, 0.17], [1, 0.45, 0.12], 1, 8);
        blob(data, [-0.3, 0, 0], [0.42, 0.11, 0.11], [1, 0.95, 0.7], 1, 8);
      }),
    };
    skids.data = new Float32Array(skids.limit * 60);
    skids.mesh = { buffer: gl.createBuffer(), count: 0 };
    gl.bindBuffer(gl.ARRAY_BUFFER, skids.mesh.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, skids.data, gl.DYNAMIC_DRAW);
    setUpShadows();
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
  }

  /** Adds a piece of tire mark between the last and the current place of a wheel. */
  function skid(key, dist, d) {
    const last = skids.last.get(key);
    if (last && Math.abs(dist - last.dist) < 0.8) {
      return;
    }
    skids.last.set(key, { dist, d });
    if (!last || Math.abs(dist - last.dist) > 5) {
      return;
    }
    const corner = (at, side) => {
      const p = locate(at.dist, at.d + side * 0.17, 0.045);
      return [p.x, p.y, p.z];
    };
    const quadData = [];
    quad(quadData, corner(last, -1), corner(last, 1), corner({ dist, d }, 1), corner({ dist, d }, -1), [0.05, 0.04, 0.07]);
    skids.data.set(quadData, skids.next * 60);
    skids.next = (skids.next + 1) % skids.limit;
    skids.used = Math.min(skids.limit, skids.used + 1);
    skids.dirty = true;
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

  function drawDepth(mesh, model) {
    gl.bindBuffer(gl.ARRAY_BUFFER, mesh.buffer);
    const location = gl.getAttribLocation(depth.program, 'position');
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 3, gl.FLOAT, false, 40, 0);
    gl.uniformMatrix4fv(depth.uniforms.model, false, model);
    gl.drawArrays(gl.TRIANGLES, 0, mesh.count);
  }

  /** Matrices of the body and the four wheels of a car. */
  function carParts(car) {
    const mesh = carMesh(kit.roster.get(car.id)?.color ?? 9);
    const { look } = car;
    const body = multiply(place([car.spot.x, car.spot.y + look.hop, car.spot.z], car.heading, car.spot.pitch + look.dive, car.scale),
      place([0, 0, 0], 0, 0, 1));
    // Lean out of the curve around the long axis.
    const c = Math.cos(look.lean);
    const s = Math.sin(look.lean);
    const leaning = multiply(body, new Float32Array([1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]));
    const parts = [[mesh.body, leaning]];
    const root = place([car.spot.x, car.spot.y, car.spot.z], car.heading, car.spot.pitch, car.scale);
    for (const wheel of mesh.wheels) {
      const turn = wheel.front ? look.steer * 0.45 : 0;
      parts.push([wheel.mesh, multiply(multiply(root, place([wheel.x, wheel.r, wheel.side], turn)), place([0, 0, 0], 0, -look.roll / wheel.r))]);
    }
    return parts;
  }

  /** Renders everything that casts shadows around the camera as seen from the sun. */
  function renderShadows(center, sun, parts) {
    const reach = 46;
    const side = normalize(cross([0, 1, 0], sun));
    const upward = cross(sun, side);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // Moving in whole texels keeps the edges from flickering.
    const grain = (reach * 2) / shadows.size;
    const [u, v] = [side, upward].map((axis) => Math.round(dot(center, axis) / grain) * grain);
    const w = dot(center, sun);
    shadows.matrix = new Float32Array([
      side[0] / reach, upward[0] / reach, -sun[0] / 120, 0, side[1] / reach, upward[1] / reach, -sun[1] / 120, 0,
      side[2] / reach, upward[2] / reach, -sun[2] / 120, 0, -u / reach, -v / reach, w / 120, 1,
    ]);
    gl.bindFramebuffer(gl.FRAMEBUFFER, shadows.target);
    gl.viewport(0, 0, shadows.size, shadows.size);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.useProgram(depth.program);
    gl.uniformMatrix4fv(depth.uniforms.view, false, shadows.matrix);
    drawDepth(world.scene, IDENTITY);
    parts.forEach(([mesh, model]) => drawDepth(mesh, model));
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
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

  const SPARKS = ['#ffffff', '#5ad1ff', '#ffb02f', '#ff5ad1'];

  function puff(position, color, count, speed, size, spark = false) {
    for (let i = 0; i < count && particles.length < 260; i++) {
      particles.push({
        x: position.x, y: position.y + 0.6, z: position.z, color, spark, size: size * (0.5 + Math.random()),
        vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.7, vz: (Math.random() - 0.5) * speed, age: 0, life: 0.3 + Math.random() * 0.5,
      });
    }
  }

  const clouds = new Map();
  /** Soft round sprite for smoke and dust. */
  function cloud(color) {
    if (!clouds.has(color)) {
      const sprite = document.createElement('canvas');
      sprite.width = sprite.height = 64;
      const pen = sprite.getContext('2d');
      const fade = pen.createRadialGradient(32, 32, 2, 32, 32, 32);
      fade.addColorStop(0, `${color}dd`);
      fade.addColorStop(0.5, `${color}66`);
      fade.addColorStop(1, `${color}00`);
      pen.fillStyle = fade;
      pen.fillRect(0, 0, 64, 64);
      clouds.set(color, sprite);
    }
    return clouds.get(color);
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
    } else if (type === 'mini' && !mine) {
      puff(spot, SPARKS[b], 10, 8, 0.2, true);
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
      puff(spot, '#ffcf3a', 12, 12, 0.14, true);
      kit.play('bump');
      kit.vibrate(25);
      shake = Math.max(shake, 0.4);
    } else if (type === 'wall') {
      puff(spot, '#ffcf3a', 18, 14, 0.14, true);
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
      kit.hint(gyro.active ? 'Handy kippen = lenken. Links halten und lenken = Drift, loslassen = Turbo. Rechts tippen = Item'
        : kit.touch ? 'Links wischen = lenken. „Drift“ halten und lenken, loslassen = Turbo. Rechts tippen = Item' : 'A/D = lenken. Umschalt halten und lenken = Drift, loslassen = Turbo. Leertaste = Item');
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
      const noise = audio.ctx.createBufferSource();
      noise.buffer = audio.ctx.createBuffer(1, audio.ctx.sampleRate, audio.ctx.sampleRate);
      noise.buffer.getChannelData(0).forEach((_, i, samples) => {
        samples[i] = Math.random() * 2 - 1;
      });
      noise.loop = true;
      engine.squeal = audio.ctx.createBiquadFilter();
      engine.squeal.type = 'bandpass';
      engine.squeal.Q.value = 9;
      engine.slide = audio.ctx.createGain();
      engine.slide.gain.value = 0;
      noise.connect(engine.squeal);
      engine.squeal.connect(engine.slide);
      engine.slide.connect(audio.master);
      noise.start();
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
    const slides = me && racing && !document.hidden && me.drift;
    engine.squeal.frequency.setTargetAtTime(900 + v * 14 + (me?.charge ?? 0) * 190, at, 0.05);
    engine.slide.gain.setTargetAtTime(slides ? 0.3 : 0, at, 0.05);
    engine.gain.gain.setTargetAtTime(me && racing && !document.hidden ? 0.055 : 0, at, 0.1);
  }

  function moveCamera(target, snap, dt, time) {
    const road = track.at(target.dist);
    let yaw = road.heading + target.psi * 0.45 + road.curve * 6 + (target.look?.drift ?? 0) * 0.1;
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
    camera.tan = Math.max(0.58, 0.5 / aspect) * (1 + camera.wide * 0.16 + Math.min(0.1, (target.v ?? 0) * 0.002));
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
    const sunLight = normalize([0.62, 0.62, 0.42]);
    const bodies = cars.map(carParts);
    const cast = shadows && net.maxRatio > 1;
    if (cast) {
      const center = [camera.x + axes.f[0] * 30, camera.y - 4, camera.z + axes.f[2] * 30];
      renderShadows(center, sunLight, bodies.flat());
    }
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
    gl.uniform1f(sky.uniforms.night, theme.night);
    gl.uniform1f(sky.uniforms.time, time % 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.depthMask(true);

    gl.useProgram(solid.program);
    const { uniforms } = solid;
    gl.uniformMatrix4fv(uniforms.view, false, camera.matrix);
    gl.uniform3f(uniforms.eye, camera.x, camera.y, camera.z);
    gl.uniform3fv(uniforms.sun, sunLight);
    gl.uniform3fv(uniforms.sunColor, rgb(theme.sun));
    gl.uniform3fv(uniforms.top, rgb(theme.top));
    gl.uniform3fv(uniforms.bounce, rgb(theme.ground));
    gl.uniformMatrix4fv(uniforms.sunView, false, shadows ? shadows.matrix : IDENTITY);
    gl.uniform1f(uniforms.shaded, cast ? 1 / shadows.size : 0);
    gl.uniform3fv(uniforms.fogColor, rgb(theme.horizon));
    gl.uniform1f(uniforms.light, theme.light);
    gl.uniform1f(uniforms.haze, 0);
    draw(world.hills, IDENTITY);
    gl.uniform1f(uniforms.haze, 0.0042);
    draw(world.land, IDENTITY);
    draw(world.scene, IDENTITY);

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
    if (skids.used > 0) {
      if (skids.dirty) {
        gl.bindBuffer(gl.ARRAY_BUFFER, skids.mesh.buffer);
        gl.bufferSubData(gl.ARRAY_BUFFER, 0, skids.data);
        skids.dirty = false;
      }
      skids.mesh.count = skids.used * 6;
      draw(skids.mesh, IDENTITY, 0.42);
    }
    for (const car of cars) {
      draw(shapes.shadow, place([car.spot.x, car.spot.y + 0.05, car.spot.z], car.heading, car.spot.pitch, car.scale), cast ? 0.25 : 0.45);
    }
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    bodies.forEach((parts, i) => {
      parts.forEach(([mesh, model]) => draw(mesh, model));
      if (cars[i].flags & 1) {
        for (const side of [-1, 1]) {
          draw(shapes.flame, multiply(parts[0][1], place([-2.2, 0.42, side * 0.34], 0, 0, 0.8 + Math.random() * 0.7)));
        }
      }
    });
  }

  const looks = new Map();
  /** Adds everything about a car that is only for show: lean, wheels, drift angle, sparks and tire marks. */
  function dress(car, shown, dt, time) {
    if (!looks.has(car.id)) {
      looks.set(car.id, { drift: 0, lean: 0, steer: 0, roll: 0, hop: 0, dive: 0, v: car.v, stage: 0 });
    }
    const look = looks.get(car.id);
    const mine = car.id === kit.myId && own.state;
    if (!mine) {
      car.drift = Math.sign(shown);
    }
    const stage = mine ? (car.charge > 2.3 ? 3 : car.charge > 1.4 ? 2 : car.charge > 0.65 ? 1 : 0) : Math.max(0, Math.abs(shown) - 1);
    if (mine && stage > look.stage) {
      kit.play('charge');
      kit.vibrate(12);
    }
    look.stage = stage;
    const ease = (rate) => Math.min(1, dt * rate);
    const wanted = mine ? steer : Math.max(-1, Math.min(1, car.psi * 2));
    look.drift += ((car.drift ?? 0) * 0.42 - look.drift) * ease(9);
    look.steer += ((car.drift ? -car.drift * 0.5 : wanted) - look.steer) * ease(14);
    look.lean += (wanted * 0.05 * Math.min(1, car.v / 20) + (car.drift ?? 0) * 0.07 - look.lean) * ease(8);
    look.dive += (Math.max(-0.05, Math.min(0.05, (car.v - look.v) * 0.05)) - look.dive) * ease(7);
    look.v = car.v;
    look.roll = (look.roll + car.v * dt) % 1000;
    look.hop = Math.abs(Math.sin(time * 21 + car.id)) * 0.03 * Math.min(1, car.v / 20);
    car.look = look;
    car.stage = stage;
    const turned = car.psi + look.drift;
    car.heading = car.spot.heading + turned + car.spin * 11.42;
    for (const side of [-1, 1]) {
      const key = `${car.id}${side}`;
      if ((car.drift || car.spin > 0.2) && car.v > 8) {
        const dist = car.dist - 1.3 * Math.cos(turned) - side * 0.95 * Math.sin(turned);
        const d = car.d - 1.3 * Math.sin(turned) + side * 0.95 * Math.cos(turned);
        skid(key, dist, d);
        if (Math.random() < dt * 45) {
          const spot = locate(dist, d);
          if (stage > 0) {
            puff({ x: spot.x, y: spot.y - 0.45, z: spot.z }, SPARKS[stage], 1, 9, 0.14, true);
          }
          puff({ x: spot.x, y: spot.y - 0.4, z: spot.z }, '#e8e2f0', 1, 2, 0.32);
        }
      } else {
        skids.last.delete(key);
      }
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
        const size = Math.min(90, p.size * at.size * (p.spark ? 1 : 1.6 + p.age * 2));
        if (p.spark) {
          const tail = project(p.x - p.vx * 0.05, p.y - p.vy * 0.05, p.z - p.vz * 0.05) ?? at;
          ctx.globalCompositeOperation = 'lighter';
          ctx.strokeStyle = p.color;
          ctx.lineWidth = Math.max(1.5, size * 0.5);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          ctx.lineTo(at.x, at.y);
          ctx.stroke();
          ctx.globalCompositeOperation = 'source-over';
        } else {
          ctx.drawImage(cloud(p.color), at.x - size, at.y - size, size * 2, size * 2);
        }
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
      if (car.id !== kit.myId && at.size > 9) {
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

    // Speed with the charge of the drift below.
    const y = height - 30;
    ctx.fillStyle = 'rgba(26,13,40,.72)';
    ctx.beginPath();
    ctx.roundRect(width / 2 - 78, y - 30, 156, 48, 16);
    ctx.fill();
    ctx.font = '800 24px Bahnschrift, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = me.flags & 1 ? '#ffcf3a' : '#fff';
    ctx.fillText(`${Math.round(me.v * 4.2)}`, width / 2 - 14, y - 6);
    ctx.font = '700 12px Bahnschrift, "Segoe UI", Roboto, sans-serif';
    ctx.fillStyle = '#d9cfe6';
    ctx.fillText('km/h', width / 2 + 32, y - 6);
    const steps = [0, 0.65, 1.4, 2.3];
    for (let i = 0; i < 3; i++) {
      const full = me.drift ? Math.max(0, Math.min(1, ((me.charge ?? 0) - steps[i]) / (steps[i + 1] - steps[i]))) : 0;
      const x = width / 2 - 66 + i * 45;
      ctx.fillStyle = 'rgba(255,255,255,.16)';
      ctx.fillRect(x, y + 3, 42, 7);
      ctx.fillStyle = SPARKS[i + 1];
      ctx.fillRect(x, y + 3, 42 * full, 7);
    }
    if (thumb.pointer !== null) {
      ctx.fillStyle = 'rgba(255,255,255,.15)';
      ctx.fillRect(thumb.x0 - 75, height * 0.62, 150, 14);
      ctx.fillStyle = 'rgba(255,255,255,.75)';
      ctx.beginPath();
      ctx.arc(thumb.x0 + thumb.value * 55, height * 0.62 + 7, 21, 0, TAU);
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
      if (state.release) {
        // The boost comes from the server, but the reward has to be instant.
        kit.play('mini');
        kit.vibrate(20 * state.release);
        state.boost = 1;
      }
    });
    const lag = b.ph === 'race' ? net.lag() : 0;
    const cars = b.p.map((q) => {
      const old = before.get(q[0]);
      const p = old && Math.abs(old[1] - q[1]) < 20 ? old : q;
      const mix = (i) => p[i] + (q[i] - p[i]) * t;
      const car = { id: q[0], dist: mix(1), d: mix(2), psi: mix(3), v: mix(4), flags: q[5], item: q[6], spin: q[7], place: q[8] };
      if (car.id === kit.myId && own.state) {
        const { dist, d, psi, v, drift, charge } = own.state;
        Object.assign(car, { dist, d, psi, v, drift, charge });
      } else {
        // Show rivals where they are now, not where the delayed data has them.
        car.dist += car.v * Math.cos(car.psi) * lag;
        car.d = Math.max(-10.5, Math.min(10.5, car.d + car.v * Math.sin(car.psi) * lag * 0.6));
      }
      car.spot = locate(car.dist, car.d);
      dress(car, q[10] ?? 0, dt, time);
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
