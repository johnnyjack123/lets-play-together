/**
 * Browser part of the snake game: thumb steering, camera and neon canvas rendering.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(createQr: any, options: any) => any} createKit - Shared browser toolkit.
 * @param {(text: string) => boolean[][] | null} createQr - QR code generator.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 */
export function runSnake(createKit, createQr, createNetcode, motion) {
  const TAU = Math.PI * 2;
  const SPACING = 12;
  const ITEMS = {
    magnet: ['Magnet', '#ff5454', 'M6 4v8a6 6 0 0 0 12 0V4M4 8h4M16 8h4'],
    ghost: ['Geisterhaut', '#9fdcff', 'M6 20V10a6 6 0 0 1 12 0v10l-3-2-3 2-3-2zM10 10v1M14 10v1'],
    scissors: ['Schnippschnapp!', '#ffcf3a', 'M6 4l10 13M18 4L8 17M8 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0M20 19a2 2 0 1 1-4 0 2 2 0 1 1 4 0'],
    slow: ['Zeitlupe für alle', '#e05cff', 'M12 3a9 9 0 1 0 .1 0M12 7v5l4 2'],
  };
  const CRASH_LINES = [
    '{b} ist in {a} gekracht', '{a} serviert {b} als Häppchen', '{b} hat {a} übersehen', '{a} wickelt {b} ein',
  ];
  const WALL_LINES = ['{b} testet die Wand', '{b} wollte raus', 'Die Wand gewinnt gegen {b}'];

  const bodies = new Map();
  const orbs = new Map();
  const eaten = [];
  const particles = [];
  const words = [];
  const looks = new Map();
  let deadSince = 0;
  let shake = 0;
  let goUntil = 0;
  let lastPhase = '';

  const net = createNetcode();
  const own = net.predictor({
    fields: { x: [0.12, 60], y: [0.12, 60], angle: [0.12, 1] },
    angles: ['angle'],
    jump: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 160,
  });
  const input = { x: 0, y: 0 };

  const kit = createKit(createQr, {
    net,
    room: 'snake',
    champion: '{a} ist die fetteste Schlange!',
    names: ['Zischi', 'Nudelholz', 'Würgi', 'Gartenschlauch', 'Aal Capone', 'Lindwurm', 'Kobra Kai', 'Blindschleich'],
    onMessage(message) {
      if (message.t === 'sync') {
        orbs.clear();
        for (const [id, x, y, value, color] of message.orbs) {
          orbs.set(id, { x, y, value, color, born: 0 });
        }
        bodies.clear();
        for (const [id, serial, points] of message.snakes) {
          bodies.set(id, { serial, points });
        }
      } else if (message.t === 's') {
        applyChanges(message);
        correctOwn(message);
      }
    },
    onLost() {
      orbs.clear();
      bodies.clear();
    },
  });
  const { $, colorOf, nameOf } = kit;
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  Object.assign(kit.effects, {
    eat: () => kit.tone(500 + Math.random() * 250, 1100, 0.07, 'sine', 0.13),
    crash: (mine) => {
      kit.hiss('lowpass', 1600, 90, 0.4, mine ? 0.8 : 0.3);
      kit.tone(300, 45, 0.4, 'sawtooth', mine ? 0.3 : 0.1);
    },
    kill: () => [784, 988, 1175].forEach((f, i) => kit.tone(f, f, 0.12, 'square', 0.1, i * 0.07)),
  });

  /** Feeds the server's view of the own snake into the prediction. */
  function correctOwn(message) {
    const p = message.p.find((entry) => entry[0] === kit.myId);
    if (!p || !p[1] || message.ph !== 'play') {
      own.stop();
      return;
    }
    own.correct({ x: p[2], y: p[3], angle: p[4] }, message.at);
    if (own.state) {
      own.state.length = p[5];
      own.state.slow = p[6] & 8;
    }
  }

  function applyChanges(message) {
    for (const change of message.o) {
      if (change.length > 2) {
        orbs.set(change[0], { x: change[1], y: change[2], value: change[3], color: change[4], born: performance.now() });
      } else {
        const orb = orbs.get(change[0]);
        if (orb && change[1]) {
          eaten.push({ ...orb, by: change[1], age: 0 });
        }
        orbs.delete(change[0]);
      }
    }
    for (const p of message.p) {
      const serial = p[7];
      const fresh = p[8];
      let body = bodies.get(p[0]);
      const first = serial - fresh.length / 2 + 1;
      // A jump in the numbering means the snake was reborn somewhere else.
      if (!body || first > body.serial + 1) {
        body = { serial: first - 1, points: [] };
        bodies.set(p[0], body);
      }
      for (let i = 0; i < fresh.length; i += 2) {
        if (first + i / 2 > body.serial) {
          body.points.push(fresh[i], fresh[i + 1]);
          body.serial++;
        }
      }
      const limit = (Math.ceil(p[5] / SPACING) + 12) * 2;
      if (body.points.length > limit) {
        body.points.splice(0, body.points.length - limit);
      }
    }
    if (bodies.size > message.p.length) {
      const known = new Set(message.p.map((p) => p[0]));
      for (const id of bodies.keys()) {
        if (!known.has(id)) {
          bodies.delete(id);
        }
      }
    }
  }

  /* ---------- Input ---------- */

  const keys = new Set();
  const stick = { pointer: null, x0: 0, y0: 0, x: 0, y: 0, far: false };
  const mouse = { active: false, x: 0, y: 0 };
  const boosters = new Set();
  let lastBoost = false;
  const DIRECTIONS = {
    KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function sendInput() {
    if (!kit.myId) {
      lastBoost = false;
      return;
    }
    let x = 0;
    let y = 0;
    if (keys.size > 0) {
      for (const key of keys) {
        x += DIRECTIONS[key][0];
        y += DIRECTIONS[key][1];
      }
    } else if (kit.touch || stick.pointer !== null) {
      x = stick.x;
      y = stick.y;
    } else if (mouse.active) {
      x = mouse.x - innerWidth / 2;
      y = mouse.y - innerHeight / 2;
    }
    const length = Math.hypot(x, y);
    if (length > 0.01) {
      input.x = Math.round((x / length) * 100) / 100;
      input.y = Math.round((y / length) * 100) / 100;
    }
    kit.control(input.x, input.y);
    const boost = boosters.size > 0 || stick.far;
    if (boost !== lastBoost) {
      lastBoost = boost;
      kit.control(input.x, input.y, true);
      kit.send({ t: 'a', on: boost });
    }
  }
  setInterval(sendInput, 16);

  addEventListener('keydown', (event) => {
    if (!kit.myId || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (DIRECTIONS[event.code]) {
      keys.add(event.code);
      event.preventDefault();
    } else if (event.code === 'Space') {
      boosters.add('Space');
      event.preventDefault();
    }
  });
  addEventListener('keyup', (event) => {
    keys.delete(event.code);
    boosters.delete(event.code);
  });
  addEventListener('blur', () => {
    keys.clear();
    boosters.clear();
    stick.pointer = null;
    stick.far = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (!kit.myId) {
      return;
    }
    kit.startAudio();
    if (event.pointerType !== 'mouse' && stick.pointer === null) {
      Object.assign(stick, { pointer: event.pointerId, x0: event.clientX, y0: event.clientY, far: false });
    } else {
      boosters.add(event.pointerId);
    }
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerType === 'mouse') {
      Object.assign(mouse, { active: true, x: event.clientX, y: event.clientY });
    }
    if (event.pointerId !== stick.pointer) {
      return;
    }
    const dx = event.clientX - stick.x0;
    const dy = event.clientY - stick.y0;
    const length = Math.hypot(dx, dy);
    if (length > 5) {
      stick.x = dx / length;
      stick.y = dy / length;
      sendInput();
    }
    // Some slack between switching on and off avoids flickering at the limit.
    stick.far = length > (stick.far ? 62 : 78);
    if (length > 92) {
      // The anchor follows the thumb, so turning around never needs a long way back.
      stick.x0 = event.clientX - stick.x * 92;
      stick.y0 = event.clientY - stick.y * 92;
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (event) => {
      boosters.delete(event.pointerId);
      if (event.pointerId === stick.pointer) {
        stick.pointer = null;
        stick.far = false;
      }
    });
  }

  /* ---------- Events ---------- */

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count && particles.length < 350; i++) {
      const angle = Math.random() * TAU;
      const power = speed * (0.2 + Math.random() * 0.8);
      particles.push({ x, y, color, vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, age: 0, life: 0.4 + Math.random() * 0.6, size: 3 + Math.random() * 6 });
    }
  }

  const say = (text, x, y, color, size) => words.push({ text, x, y, color, size, age: 0 });

  function handleEvent([type, a, b, c, d]) {
    if (type === 'crash') {
      const mine = a === kit.myId;
      burst(c, d, colorOf(a), mine ? 60 : 30, 480);
      say(kit.pick(['KNACK', 'AUTSCH', 'KNOTEN!', 'KRACH']), c, d, colorOf(a), 40);
      kit.play('crash', mine);
      kit.feed(kit.pick(b ? CRASH_LINES : WALL_LINES).replace('{a}', nameOf(b)).replace('{b}', nameOf(a)));
      if (mine) {
        deadSince = performance.now();
        shake = 26;
        kit.vibrate([60, 40, 120]);
      }
      if (b === kit.myId) {
        say('+15', c, d - 50, '#ffcf3a', 46);
        kit.play('kill');
        kit.vibrate(40);
      }
    } else if (type === 'item') {
      burst(c, d, ITEMS[b][1], 24, 320);
      say(ITEMS[b][0], c, d - 30, ITEMS[b][1], 30);
      if (a === kit.myId) {
        kit.play('item');
      } else if (b === 'scissors' || b === 'slow') {
        kit.feed(`${nameOf(a)}: ${ITEMS[b][0]}`);
      }
    } else if (type === 'cut' && a === kit.myId) {
      shake = 14;
      kit.vibrate(80);
    }
  }

  /* ---------- Rendering ---------- */

  let width = 0;
  let height = 0;
  let ratio = 1;
  const camera = { x: 0, y: 0, scale: 0.5, ready: false };

  function resize() {
    ratio = Math.min(devicePixelRatio || 1, net.maxRatio);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
  }
  addEventListener('resize', resize);
  resize();

  function rgb(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const target = amount < 0 ? 0 : 255;
    const f = Math.abs(amount);
    const channel = (shift) => Math.round(((value >> shift) & 255) * (1 - f) + target * f);
    return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
  }

  const sprites = new Map();
  /** Pre-rendered glowing pellet; big ones look like little apples. */
  function orbSprite(color, value) {
    const key = color + value;
    let sprite = sprites.get(key);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 96;
      const g = sprite.getContext('2d');
      const core = value > 1 ? 17 : 11;
      const halo = g.createRadialGradient(48, 48, core * 0.5, 48, 48, 46);
      halo.addColorStop(0, `${color}cc`);
      halo.addColorStop(0.45, `${color}40`);
      halo.addColorStop(1, `${color}00`);
      g.fillStyle = halo;
      g.fillRect(0, 0, 96, 96);
      const ball = g.createRadialGradient(43, 42, 1, 48, 48, core);
      ball.addColorStop(0, '#ffffff');
      ball.addColorStop(0.35, rgb(color, 0.35));
      ball.addColorStop(1, color);
      g.fillStyle = ball;
      g.beginPath();
      g.arc(48, 48, core, 0, TAU);
      g.fill();
      if (value > 1) {
        g.fillStyle = '#7be04a';
        g.beginPath();
        g.ellipse(55, 28, 9, 4.5, -0.6, 0, TAU);
        g.fill();
      }
      sprites.set(key, sprite);
    }
    return sprite;
  }

  function drawArena(R, time, final) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#020c0a';
    ctx.fillRect(0, 0, width, height);
    useCamera();
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, R, 0, TAU);
    ctx.clip();
    const floor = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    floor.addColorStop(0, '#0d4238');
    floor.addColorStop(0.7, '#08291f');
    floor.addColorStop(1, '#0a1c1c');
    ctx.fillStyle = floor;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    // Scale pattern, limited to the visible area.
    const size = 64;
    const left = camera.x - width / 2 / camera.scale;
    const right = camera.x + width / 2 / camera.scale;
    const top = camera.y - height / 2 / camera.scale;
    const bottom = camera.y + height / 2 / camera.scale;
    ctx.strokeStyle = 'rgba(141,240,74,.09)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (let row = Math.floor(top / (size / 2)) - 1; row <= bottom / (size / 2) + 1; row++) {
      const shift = row & 1 ? size / 2 : 0;
      for (let col = Math.floor(left / size) - 1; col <= right / size + 1; col++) {
        const x = col * size + shift;
        const y = (row * size) / 2;
        ctx.moveTo(x + size / 2, y);
        ctx.arc(x, y, size / 2, 0, Math.PI);
      }
    }
    ctx.stroke();
    ctx.restore();
    const pulse = 0.6 + 0.4 * Math.sin(time * (final ? 9 : 2.5));
    const edge = final ? '255,84,84' : '141,240,74';
    for (const [w, a] of [[64, 0.1 * pulse], [34, 0.22 * pulse], [12, 1]]) {
      ctx.strokeStyle = `rgba(${edge},${a})`;
      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.arc(0, 0, R + 4, 0, TAU);
      ctx.stroke();
    }
  }

  function useCamera() {
    const jolt = kit.calm ? 0 : shake;
    const s = camera.scale * ratio;
    ctx.setTransform(s, 0, 0, s,
      (width / 2 + (Math.random() - 0.5) * jolt) * ratio - camera.x * s,
      (height / 2 + (Math.random() - 0.5) * jolt) * ratio - camera.y * s);
  }

  const isVisible = (x, y, margin) =>
    Math.abs(x - camera.x) * camera.scale < width / 2 + margin * camera.scale &&
    Math.abs(y - camera.y) * camera.scale < height / 2 + margin * camera.scale;

  /** Walks from the head along the recorded points until the length is used up. */
  function outline(p) {
    const body = bodies.get(p.id);
    const path = [p.x, p.y];
    if (!body) {
      return path;
    }
    // Points newer than the delayed head position must stay hidden.
    let i = body.points.length - 2 - (p.recent ? 0 : Math.max(0, body.serial - p.serial) * 2);
    let left = p.length;
    let x = p.x;
    let y = p.y;
    // The own neck consists of predicted positions the server has not confirmed yet.
    for (const [nx, ny] of p.recent ?? []) {
      const d = Math.hypot(nx - x, ny - y);
      if (d > 5) {
        path.push(nx, ny);
        left -= d;
        x = nx;
        y = ny;
      }
    }
    for (; i >= 0 && left > 0; i -= 2) {
      const nx = body.points[i];
      const ny = body.points[i + 1];
      const d = Math.hypot(nx - x, ny - y);
      if (d < 0.5) {
        continue;
      }
      const t = Math.min(1, left / d);
      x += (nx - x) * t;
      y += (ny - y) * t;
      path.push(x, y);
      left -= d;
    }
    return path;
  }

  function trace(path) {
    ctx.beginPath();
    ctx.moveTo(path[0], path[1]);
    for (let i = 2; i < path.length - 2; i += 2) {
      ctx.quadraticCurveTo(path[i], path[i + 1], (path[i] + path[i + 2]) / 2, (path[i + 1] + path[i + 3]) / 2);
    }
    ctx.lineTo(path[path.length - 2], path[path.length - 1]);
  }

  const patterns = [[1, 34], [22, 22], [6, 14], [40, 12], [1, 20], [14, 40]];

  function drawSnake(p, time, dt, leaderId) {
    const path = outline(p);
    let visible = false;
    for (let i = 0; i < path.length && !visible; i += 8) {
      visible = isVisible(path[i], path[i + 1], 60);
    }
    if (!visible) {
      return;
    }
    const color = colorOf(p.id);
    const r = 11 + Math.min(15, p.length / 130);
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (p.flags & 2) {
      ctx.globalAlpha = 0.45 + 0.15 * Math.sin(time * 10);
    }
    trace(path);
    const boost = p.flags & 1;
    ctx.strokeStyle = `${color}${boost ? '66' : '2b'}`;
    ctx.lineWidth = r * (boost ? 4 : 3.2);
    ctx.stroke();
    ctx.strokeStyle = rgb(color, -0.62);
    ctx.lineWidth = r * 2.25;
    ctx.stroke();
    ctx.strokeStyle = color;
    ctx.lineWidth = r * 1.8;
    ctx.stroke();
    ctx.setLineDash(patterns[p.id % patterns.length].map((v) => v * (r / 14)));
    ctx.strokeStyle = rgb(color, p.id % 2 ? 0.55 : -0.4);
    ctx.lineWidth = r * 0.85;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = r * 0.28;
    ctx.translate(-r * 0.3, -r * 0.42);
    ctx.stroke();
    ctx.translate(r * 0.3, r * 0.42);

    let look = looks.get(p.id);
    if (!look) {
      look = { angle: p.angle, lag: 0, blink: 2 };
      looks.set(p.id, look);
    }
    const turned = Math.atan2(Math.sin(p.angle - look.angle), Math.cos(p.angle - look.angle));
    look.angle = p.angle;
    look.lag = (look.lag + turned * 3) * (1 - Math.min(1, dt * 7));
    look.blink = look.blink < 0 ? 1.5 + Math.random() * 3 : look.blink - dt;

    ctx.translate(p.x, p.y);
    ctx.rotate(p.angle);
    if (Math.sin(time * 3 + p.id * 2) > 0.55) {
      ctx.strokeStyle = '#ff3d6e';
      ctx.lineWidth = r * 0.17;
      ctx.beginPath();
      ctx.moveTo(r, 0);
      ctx.lineTo(r * 1.9, 0);
      ctx.lineTo(r * 2.3, -r * 0.3);
      ctx.moveTo(r * 1.9, 0);
      ctx.lineTo(r * 2.3, r * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = rgb(color, -0.62);
    ctx.beginPath();
    ctx.ellipse(r * 0.18, 0, r * 1.5, r * 1.34, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgb(color, 0.14);
    ctx.beginPath();
    ctx.ellipse(r * 0.18, 0, r * 1.29, r * 1.13, 0, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(r * 0.45, side * r * 0.6, look.blink < 0.1 ? r * 0.08 : r * 0.5, r * 0.5, 0, 0, TAU);
      ctx.fill();
      if (look.blink >= 0.1) {
        ctx.fillStyle = '#04140f';
        ctx.beginPath();
        const swirl = p.flags & 8 ? time * 9 * side : 0;
        ctx.arc(r * (0.62 + (swirl ? Math.cos(swirl) * 0.2 - 0.15 : 0)), side * r * 0.6 + r * (swirl ? Math.sin(swirl) * 0.2 : Math.max(-0.22, Math.min(0.22, look.lag))), r * 0.27, 0, TAU);
        ctx.fill();
      }
    }
    if (p.id === leaderId) {
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      for (const [x, y] of [[-0.35, -0.7], [-1.1, -0.85], [-0.75, -0.35], [-1.3, 0], [-0.75, 0.35], [-1.1, 0.85], [-0.35, 0.7]]) {
        ctx.lineTo(x * r, y * r);
      }
      ctx.fill();
    }
    ctx.restore();
    if (p.flags & 4) {
      ctx.strokeStyle = `rgba(255,84,84,${0.35 + 0.2 * Math.sin(time * 8)})`;
      ctx.lineWidth = 4;
      ctx.setLineDash([14, 12]);
      ctx.lineDashOffset = -time * 60;
      ctx.beginPath();
      ctx.arc(p.x, p.y, r + 150, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (p.id !== kit.myId) {
      ctx.font = `700 ${14 / camera.scale}px Bahnschrift, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4 / camera.scale;
      ctx.strokeStyle = 'rgba(3,19,15,.85)';
      ctx.strokeText(nameOf(p.id), p.x, p.y - r * 2.1);
      ctx.fillStyle = rgb(color, 0.45);
      ctx.fillText(nameOf(p.id), p.x, p.y - r * 2.1);
    }
  }

  const icons = Object.fromEntries(Object.entries(ITEMS).map(([type, item]) => [type, new Path2D(item[2])]));

  function drawItem([id, type, x, y], time) {
    if (!isVisible(x, y, 70)) {
      return;
    }
    const color = ITEMS[type][1];
    ctx.save();
    ctx.translate(x, y + Math.sin(time * 3 + id) * 5);
    ctx.fillStyle = `${color}33`;
    ctx.beginPath();
    ctx.arc(0, 0, 40 + Math.sin(time * 5 + id) * 6, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#04140f';
    ctx.strokeStyle = color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.scale(1.45, 1.45);
    ctx.translate(-12, -12);
    ctx.lineWidth = 2.3;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.stroke(icons[type]);
    ctx.restore();
  }

  function drawMap(players, R) {
    const size = width < 620 ? 36 : 56;
    const x = width - size - 18;
    const y = height - size - 18;
    ctx.fillStyle = 'rgba(4,28,23,.8)';
    ctx.strokeStyle = 'rgba(141,240,74,.6)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x, y, size, 0, TAU);
    ctx.fill();
    ctx.stroke();
    for (const p of players) {
      ctx.fillStyle = p.id === kit.myId ? '#fff' : colorOf(p.id);
      ctx.beginPath();
      ctx.arc(x + (p.x / R) * size, y + (p.y / R) * size, p.id === kit.myId ? 4.5 : 3, 0, TAU);
      ctx.fill();
    }
  }

  function drawStick() {
    if (stick.pointer === null) {
      return;
    }
    ctx.strokeStyle = stick.far ? '#ffcf3a' : 'rgba(255,255,255,.25)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, 70, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = stick.far ? '#ffcf3a' : 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.arc(stick.x0 + stick.x * (stick.far ? 90 : 46), stick.y0 + stick.y * (stick.far ? 90 : 46), 22, 0, TAU);
    ctx.fill();
  }

  function updateHud(snap, me, now) {
    if (snap.ph !== lastPhase) {
      if (snap.ph === 'play' && lastPhase === 'ready') {
        goUntil = now + 700;
      }
      lastPhase = snap.ph;
    }
    const playing = snap.ph === 'play';
    const seconds = Math.max(0, Math.ceil(snap.pt));
    $('timer').textContent = playing ? `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` : '';
    $('timer').classList.toggle('hot', playing && seconds <= 30);
    if (!kit.myId) {
      kit.count('');
      return;
    }
    if (snap.ph === 'ready') {
      kit.banner('Bereit zum Fressen?', '2 Minuten, die meisten Punkte gewinnen');
      kit.count(String(Math.max(1, Math.ceil(snap.pt))));
      kit.hint(kit.touch ? 'Daumen ziehen = lenken. Weit ziehen = Turbo' : 'Maus oder WASD = lenken, Leertaste oder Klick = Turbo');
      return;
    }
    kit.count(playing && now < goUntil ? 'LOS!' : playing && seconds <= 5 ? String(seconds) : '');
    kit.hint('');
    if (playing && me && !me[1]) {
      kit.banner('Verknotet!', 'Gleich geht es weiter');
    } else if (playing && snap.pt < 30 && snap.pt > 27) {
      kit.banner('Endspurt!', 'Futter zählt jetzt doppelt');
    } else {
      kit.banner('', '');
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
    const time = now / 1000;
    shake = Math.max(0, shake - dt * 50);
    const view = net.sample(now, (passed) => passed.e.forEach(handleEvent));
    if (!view) {
      drawArena(1000, time, false);
      return;
    }
    const { a, b, t } = view;
    updateHud(b, b.p.find((p) => p[0] === kit.myId), now);
    const before = new Map(a.p.map((p) => [p[0], p]));
    const players = b.p.filter((p) => p[1]).map((q) => {
      let p = before.get(q[0]);
      if (!p || !p[1] || Math.hypot(p[2] - q[2], p[3] - q[3]) > 90) {
        p = q;
      }
      const mix = (i) => p[i] + (q[i] - p[i]) * t;
      const turn = Math.atan2(Math.sin(q[4] - p[4]), Math.cos(q[4] - p[4]));
      return { id: q[0], x: mix(2), y: mix(3), angle: p[4] + turn * t, length: mix(5), flags: q[6], serial: p[7] };
    });
    const R = a.R + (b.R - a.R) * t;
    own.advance(now, dt, (state, step) => {
      Object.assign(state, { ix: input.x, iy: input.y, boost: boosters.size > 0 || stick.far });
      motion.moveSnake(state, step);
    });
    const mine = players.find((p) => p.id === kit.myId);
    if (mine && own.state) {
      const { x, y, angle, length } = own.state;
      Object.assign(mine, { x, y, angle, length });
      if (own.state.boosting) {
        mine.flags |= 1;
      }
      mine.recent = own.history.filter((h) => h.time > own.at).reverse().map((h) => [h.x, h.y]);
      const reach = 11 + Math.min(15, length / 130) + 15;
      for (const orb of orbs.values()) {
        if (!orb.taken && Math.hypot(orb.x - x, orb.y - y) < reach) {
          // Looks eaten right away; it comes back if the server disagrees.
          orb.taken = now;
          kit.play('eat');
        }
      }
    }

    // Before joining, the camera shows the whole pit; dead players stay where they crashed.
    const me = players.find((p) => p.id === kit.myId);
    let scale = camera.scale;
    if (me) {
      scale = Math.sqrt(width * height) / (760 + Math.min(520, me.length * 0.24));
      const jump = Math.hypot(me.x - camera.x, me.y - camera.y) > 500 && now - deadSince > 1500;
      const ease = camera.ready && !jump ? Math.min(1, dt * 14) : 1;
      camera.x += (me.x + Math.cos(me.angle) * 45 - camera.x) * ease;
      camera.y += (me.y + Math.sin(me.angle) * 45 - camera.y) * ease;
      camera.ready = true;
    } else if (!kit.myId) {
      scale = Math.min(width, height) / (R * 2.1);
      camera.x = camera.y = 0;
      camera.ready = false;
    }
    camera.scale += (scale - camera.scale) * Math.min(1, dt * 3);

    drawArena(R, time, b.ph === 'play' && b.pt < 30);
    for (const [id, orb] of orbs) {
      if (orb.taken && now - orb.taken > 600) {
        orb.taken = 0;
      }
      if (!orb.taken && isVisible(orb.x, orb.y, 40)) {
        const grow = Math.min(1, (now - orb.born) / 250);
        const size = (orb.value > 1 ? 74 : 62) * grow * (1 + Math.sin(time * 4 + id) * 0.09);
        ctx.drawImage(orbSprite(kit.COLORS[orb.color], orb.value), orb.x - size / 2, orb.y - size / 2, size, size);
      }
    }
    b.i.forEach((item) => drawItem(item, time));
    const scores = [...kit.info.players].sort((p, q) => q.score - p.score);
    const leaderId = scores[0]?.score > 0 ? scores[0].id : 0;
    players.sort((p, q) => q.length - p.length).forEach((p) => drawSnake(p, time, dt, leaderId));

    for (let i = eaten.length - 1; i >= 0; i--) {
      const orb = eaten[i];
      const eater = players.find((p) => p.id === orb.by);
      if (orb.age === 0 && orb.by === kit.myId && !orb.taken) {
        kit.play('eat');
      }
      orb.age += dt;
      const f = orb.age / 0.16;
      if (f >= 1 || !eater) {
        eaten.splice(i, 1);
        continue;
      }
      const size = 60 * (1 - f * 0.7);
      ctx.drawImage(orbSprite(kit.COLORS[orb.color], orb.value), orb.x + (eater.x - orb.x) * f - size / 2, orb.y + (eater.y - orb.y) * f - size / 2, size, size);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
      ctx.globalAlpha = 1 - p.age / p.life;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (let i = words.length - 1; i >= 0; i--) {
      const word = words[i];
      word.age += dt;
      if (word.age > 1) {
        words.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (1 - word.age) * 3);
      ctx.font = `900 ${word.size}px "Arial Black", Roboto, sans-serif`;
      ctx.lineWidth = word.size * 0.25;
      ctx.strokeStyle = '#03130f';
      ctx.strokeText(word.text, word.x, word.y - word.age * 60);
      ctx.fillStyle = word.color;
      ctx.fillText(word.text, word.x, word.y - word.age * 60);
    }
    ctx.globalAlpha = 1;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (kit.myId) {
      drawMap(players, R);
      drawStick();
    }
  }
  requestAnimationFrame(frame);
}
