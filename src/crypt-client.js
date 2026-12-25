/**
 * Browser part of the dungeon crawler: steering, prediction, lighting and menus.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(createQr: any, options: any) => any} createKit - Shared browser toolkit.
 * @param {(text: string) => boolean[][] | null} createQr - QR code generator.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 * @param {{CLASSES: any, CARDS: any, FOREVER: any, QUIRKS: any}} rules - Texts and prices shared with the server.
 */
export function runCrypt(createKit, createQr, createNetcode, motion, { CLASSES, CARDS, FOREVER, QUIRKS }) {
  const TAU = Math.PI * 2;
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const FONT = "Bahnschrift, 'Segoe UI', Roboto, sans-serif";
  /* name, floor, floor shade, wall top, wall front, light, clutter */
  const THEMES = [
    ['Omas Keller', '#5b4a42', '#524239', '#2e2430', '#7a5a4a', '#ffcf8a', '🥫🧦📦'],
    ['Kanalisation', '#3f5a52', '#38524a', '#1b2b2e', '#4c7a6c', '#a8ffd8', '🐟🧻🦴'],
    ['Pilzhöhle', '#54406b', '#4b3860', '#23183a', '#8a5aa8', '#ffb0f0', '🍄🌱🪨'],
    ['Alte Gruft', '#4a4f66', '#42475c', '#1f2233', '#6d7596', '#b8d0ff', '💀🕯️🦴'],
    ['Höllenküche', '#663a33', '#5a322c', '#2b1213', '#a8482f', '#ffa05a', '🌶️🍳🔥'],
  ];
  const MONSTERS = {
    ratte: ['#a08a8f', 13], schleim: ['#6fe06a', 18], mini: ['#a8f08a', 11], skelett: ['#f0ead8', 15], geist: ['#cfe4ff', 16], pilz: ['#ff6a5a', 16],
    ruestung: ['#8f9ab8', 21], koenig: ['#8a6f78', 32], glibber: ['#45d68a', 38], graf: ['#e6d8f2', 28],
  };
  const BOSSES = { koenig: 'Der Rattenkönig', glibber: 'Onkel Glibber', graf: 'Graf Zahnweh' };

  let map = null;
  let floor = 0;
  let me = { cards: {}, forever: {}, offer: null, gold: 0, speed: 215, range: 200, picks: 0 };
  let shake = 0;
  let bannerTimer = 0;
  const camera = { x: 0, y: 0 };
  const shots = new Map();
  const particles = [];
  const numbers = [];
  const rings = [];
  const zones = [];
  const slashes = [];
  const bolts = [];
  const flashes = new Map();
  const input = { x: 0, y: 0 };

  const net = createNetcode();
  const own = net.predictor({
    fields: { x: [0.12, 70], y: [0.12, 70], vx: [0.1, 900], vy: [0.1, 900] },
    jump: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 190,
  });
  const kit = createKit(createQr, {
    net,
    room: 'keller',
    champion: '',
    names: ['Kellerassel', 'Fackel-Franz', 'Gruftine', 'Sir Socke', 'Moderich', 'Spinnweb', 'Dosenöffner', 'Waldschrat'],
    onMessage(message) {
      if (message.t === 'map' || (message.t === 's' && message.map)) {
        applyMap(message.t === 'map' ? message : message.map);
      }
      if (message.t === 'me') {
        me = message;
        renderOffer();
        renderCamp();
      } else if (message.t === 's') {
        correctOwn(message);
      }
    },
    onInfo: () => renderCamp(),
    onJoin() {
      $('game').hidden = false;
      renderCamp();
    },
    onLost: () => own.stop(),
  });
  const { $, colorOf, nameOf } = kit;
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const dark = document.createElement('canvas');
  const dctx = dark.getContext('2d');
  Object.assign(kit.effects, {
    slash: () => kit.hiss('bandpass', 900, 2600, 0.08, 0.22),
    arrow: () => kit.tone(900, 500, 0.05, 'triangle', 0.08),
    fire: () => kit.hiss('lowpass', 700, 1600, 0.12, 0.22),
    hit: () => kit.tone(200, 90, 0.06, 'square', 0.08),
    boom: () => {
      kit.hiss('lowpass', 1300, 70, 0.35, 0.5);
      kit.tone(120, 40, 0.25, 'sine', 0.35);
    },
    ouch: () => kit.tone(260, 90, 0.18, 'sawtooth', 0.2),
    down: () => [330, 262, 196, 131].forEach((f, i) => kit.tone(f, f * 0.95, 0.2, 'square', 0.1, i * 0.12)),
    heal: () => [523, 659, 784].forEach((f, i) => kit.tone(f, f, 0.15, 'sine', 0.2, i * 0.06)),
    frost: () => kit.tone(1800, 500, 0.4, 'sine', 0.16),
    boss: () => [82, 78, 73].forEach((f, i) => kit.tone(f, f, 0.35, 'sawtooth', 0.2, i * 0.26)),
    dash: () => kit.hiss('bandpass', 500, 1800, 0.12, 0.2),
  });

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  function announce(head, sub, time = 2400) {
    kit.banner(head, sub);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => kit.banner('', ''), time);
  }
  const theme = () => THEMES[Math.floor((Math.max(1, floor) - 1) / 3) % THEMES.length];

  function applyMap(message) {
    if (message.map) {
      ({ map, floor } = message);
      map.quirk = message.quirk;
      tiles = null;
      shots.clear();
      zones.length = 0;
      own.stop();
    }
  }

  function correctOwn(message) {
    const p = message.p?.find((entry) => entry[0] === kit.myId);
    if (!p || p[5] <= 0 || !map) {
      own.stop();
      return;
    }
    own.correct({ x: p[1], y: p[2], vx: p[3], vy: p[4] }, message.at);
    if (own.state) {
      own.state.speed = me.speed;
      own.state.radius = 15;
      own.state.dash ??= 0;
    }
  }

  /* ---------- Events ---------- */

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count && particles.length < 260; i++) {
      const angle = Math.random() * TAU;
      const v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, color, size: 2 + Math.random() * 5, life: 0.25 + Math.random() * 0.35 });
    }
  }
  const near = (x, y) => Math.abs(x - camera.x) < innerWidth && Math.abs(y - camera.y) < innerHeight;

  function handleEvent([type, a, b, c, d, e, f, g]) {
    const now = performance.now() / 1000;
    if (type === 'shot') {
      shots.set(a, { x: b, y: c, vx: d, vy: e, kind: f, until: now + g, from: now });
      if (near(b, c) && f !== 'foe') {
        kit.play(f === 'magier' ? 'fire' : 'arrow');
      }
    } else if (type === 'gone') {
      const shot = shots.get(a);
      if (shot) {
        burst(shot.x, shot.y, shotColor(shot.kind), 4, 120);
        shots.delete(a);
      }
    } else if (type === 'slash') {
      slashes.push({ id: a, angle: b, range: c, age: 0 });
      kit.play('slash');
    } else if (type === 'hit') {
      if (numbers.length < 40 && near(a, b)) {
        numbers.push({ x: a + (Math.random() - 0.5) * 18, y: b - 12, value: String(c), color: d ? '#ffd84a' : e === kit.myId ? '#fff' : '#d0c4e6', size: d ? 23 : e === kit.myId ? 16 : 12, age: 0 });
      }
      if (e === kit.myId) {
        kit.play('hit');
      }
    } else if (type === 'kill') {
      burst(b, c, MONSTERS[d][0], BOSSES[d] ? 60 : 12, BOSSES[d] ? 420 : 210);
      if (BOSSES[d]) {
        shake = 16;
        kit.play('boom');
      }
    } else if (type === 'boom') {
      rings.push({ x: a, y: b, r: c, color: '#ff9a4a', age: 0 });
      burst(a, b, '#ffb35a', 10, 230);
      kit.play('boom');
    } else if (type === 'zone') {
      zones.push({ x: a, y: b, r: c, time: d, age: 0 });
    } else if (type === 'ouch') {
      flashes.set(a, now);
      if (a === kit.myId) {
        shake = Math.max(shake, 7);
        kit.play('ouch');
        kit.vibrate(35);
      }
    } else if (type === 'skill') {
      const size = { magier: 240, heiler: 300, ritter: 105, jaeger: 60 }[b];
      rings.push({ x: c, y: d, r: size, color: { magier: '#9fe8ff', heiler: '#7dffb0', ritter: '#ffe0a0', jaeger: '#ffd84a' }[b], age: 0 });
      kit.play(b === 'magier' ? 'frost' : b === 'heiler' ? 'heal' : 'go');
    } else if (type === 'bolt') {
      bolts.push({ points: a, age: 0 });
    } else if (type === 'puff') {
      burst(a, b, '#b78bff', 24, 220);
    } else if (type === 'down') {
      announce(a === kit.myId ? 'Du liegst am Boden' : `${nameOf(a)} liegt am Boden`, a === kit.myId ? 'Halte durch, gleich kommt Hilfe' : 'Stell dich daneben zum Aufhelfen');
      kit.play('down');
    } else if (type === 'up') {
      kit.feed(`${nameOf(a)} steht wieder`);
      kit.play('heal');
    } else if (type === 'level') {
      kit.play('win');
      kit.feed(`Stufe ${a}!`);
    } else if (type === 'loot') {
      kit.play(b === 'chest' ? 'win' : 'heal');
      burst(c, d, b === 'chest' ? '#ffd84a' : '#ff6f8f', 26, 260);
      if (b !== 'heart') {
        kit.feed(b === 'chest' ? `${nameOf(a)} öffnet eine Truhe: 1 Karte für alle` : `${nameOf(a)} findet den Brunnen: Heilung für alle`);
      }
    } else if (type === 'boss') {
      announce(BOSSES[a], 'Bewacht die Treppe');
      kit.play('boss');
    } else if (type === 'open') {
      announce('Treppe frei!', 'Alle zur Falltür', 3000);
      kit.play('go');
    } else if (type === 'floor') {
      const [name, sub] = QUIRKS[b] ?? ['', ''];
      announce(`Ebene ${a}`, name ? `${theme()[0]}. ${name}: ${sub}` : theme()[0], 3000);
      kit.play('go');
    } else if (type === 'lost') {
      kit.play('down');
    }
  }

  const shotColor = (kind) => ({ foe: '#ff5a6a', jaeger: '#ffe9b0', magier: '#ff9a4a', heiler: '#7dffb0' }[kind]);

  /* ---------- Controls ---------- */

  const keys = new Set();
  const stick = { pointer: null, x0: 0, y0: 0, x: 0, y: 0 };
  const DIRECTIONS = {
    KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };

  function sendInput(force = false) {
    let { x, y } = stick.pointer === null ? { x: 0, y: 0 } : stick;
    for (const key of keys) {
      x += DIRECTIONS[key][0];
      y += DIRECTIONS[key][1];
    }
    const length = Math.max(1, Math.hypot(x, y));
    input.x = Math.round((x / length) * 100) / 100;
    input.y = Math.round((y / length) * 100) / 100;
    kit.control(input.x, input.y, force === true);
  }
  setInterval(sendInput, 16);

  let waits = [0, 0];
  let dashReady = 0;
  function act(what) {
    if (!kit.myId || kit.info.phase !== 'run') {
      return;
    }
    sendInput(true);
    kit.send({ t: 'a', on: what });
    const now = performance.now();
    if (what === 'dash' && waits[1] <= 0.02 && now > dashReady && own.state) {
      // Do not wait for the server: the roll has to feel instant.
      dashReady = now + 400;
      const length = Math.hypot(input.x, input.y);
      if (length > 0.1) {
        Object.assign(own.state, { dx: input.x / length, dy: input.y / length, dash: 0.17 });
      }
      kit.play('dash');
    }
    kit.vibrate(15);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!kit.myId) {
      return;
    }
    if (event.pointerType === 'mouse') {
      act('skill');
    } else if (stick.pointer === null) {
      Object.assign(stick, { pointer: event.pointerId, x0: event.clientX, y0: event.clientY, x: 0, y: 0 });
      canvas.setPointerCapture(event.pointerId);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === stick.pointer) {
      const dx = event.clientX - stick.x0;
      const dy = event.clientY - stick.y0;
      const length = Math.hypot(dx, dy);
      const power = length < 5 ? 0 : Math.min(1, 0.35 + length / 48);
      stick.x = length < 5 ? 0 : (dx / length) * power;
      stick.y = length < 5 ? 0 : (dy / length) * power;
      if (length > 48) {
        stick.x0 = event.clientX - (dx / length) * 48;
        stick.y0 = event.clientY - (dy / length) * 48;
      }
      sendInput();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId === stick.pointer) {
        stick.pointer = null;
        sendInput();
      }
    });
  }
  for (const id of ['skill', 'dash']) {
    $(id).addEventListener('pointerdown', (event) => {
      event.preventDefault();
      act(id);
    });
  }
  addEventListener('keydown', (event) => {
    if (!kit.myId || event.target === $('name') || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (DIRECTIONS[event.code]) {
      keys.add(event.code);
      event.preventDefault();
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        act('dash');
      }
    } else if (event.code === 'KeyE' && !event.repeat) {
      act('skill');
    } else if (/^Digit[1-4]$/.test(event.code) && !event.repeat) {
      kit.send({ t: 'card', n: Number(event.code[5]) - 1 });
    }
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => {
    keys.clear();
    stick.pointer = null;
  });

  /* ---------- Menus ---------- */

  let offerKey = '';
  function renderOffer() {
    const show = Boolean(me.offer) && kit.info.phase === 'run';
    $('offer').hidden = !show;
    const key = show ? `${me.offer.join()} ${me.picks} ${JSON.stringify(me.cards)}` : '';
    if (!show || key === offerKey) {
      offerKey = key;
      return;
    }
    offerKey = key;
    text($('offer').firstElementChild, me.picks > 1 ? `Such dir eine Karte aus (${me.picks} übrig)` : 'Such dir eine Karte aus');
    $('offerCards').replaceChildren(...me.offer.map((id, n) => {
      const [icon, name, sub] = CARDS[id];
      const button = kit.element('button', '');
      const have = me.cards[id] ?? 0;
      button.append(kit.element('b', icon), name + (have ? ` ${have + 1}` : ''), kit.element('small', sub));
      button.addEventListener('click', () => {
        kit.send({ t: 'card', n });
        kit.play('item');
        kit.vibrate(20);
        $('offer').hidden = true;
      });
      return button;
    }));
  }

  function renderCamp() {
    const { phase, players, summary, record, resume } = kit.info;
    const mine = players.find((p) => p.id === kit.myId);
    const camp = $('camp');
    camp.hidden = phase !== 'camp' || !mine;
    $('controls').hidden = phase !== 'run';
    if (phase !== 'run') {
      $('offer').hidden = true;
      offerKey = '';
    }
    if (mine) {
      text($('skill').children[0], CLASSES[mine.kind].icon);
      text($('skill').children[1], CLASSES[mine.kind].skillName);
    }
    if (camp.hidden) {
      return;
    }
    const scroll = camp.scrollTop;
    const head = kit.element('h2', resume ? `Weiter geht es auf Ebene ${resume}` : summary ? `Ebene ${summary.floor} geschafft? Fast.` : 'Vor der Kellertür');
    head.className = 'big';
    const intro = kit.element('p', resume ? 'Euer Lauf ist gespeichert, mit allen Karten. Die Ebene beginnt von vorn.' : summary
      ? `${summary.kills} Gegner erledigt, Stufe ${summary.level}, je ${summary.gold} Gold verdient. Euer Rekord: Ebene ${record}.`
      : `Räume absuchen, Wächter besiegen, tiefer gehen.${record ? ` Euer Rekord: Ebene ${record}.` : ''}`);
    const classes = kit.element('div', '');
    classes.id = 'classes';
    for (const [id, entry] of Object.entries(CLASSES)) {
      const button = kit.element('button', '');
      const who = players.filter((p) => p.kind === id).map((p) => p.name).join(', ');
      button.append(kit.element('strong', `${entry.icon} ${entry.name}`), who || entry.text);
      button.title = entry.text;
      button.className = mine.kind === id ? 'mine' : '';
      button.addEventListener('click', () => kit.send({ t: 'class', id }));
      classes.append(button);
    }
    const shop = kit.element('div', '');
    shop.id = 'shop';
    for (const [id, [icon, name, sub, levels, price, growth]] of Object.entries(FOREVER)) {
      const level = me.forever[id] ?? 0;
      const cost = Math.round(price * growth ** level);
      const full = level >= levels;
      const button = kit.element('button', '');
      const middle = kit.element('div', sub);
      middle.prepend(kit.element('strong', `${name} ${level}/${levels}`));
      button.append(kit.element('span', icon), middle, kit.element('b', full ? 'fertig' : `🪙 ${cost}`));
      button.disabled = full || cost > me.gold;
      button.addEventListener('click', () => {
        kit.send({ t: 'forever', id });
        kit.play('item');
      });
      shop.append(button);
    }
    const humans = players.filter((p) => !p.bot);
    const ready = kit.element('button', `${mine.ready ? 'Warte auf die anderen' : 'Ab in den Keller!'} (${humans.filter((p) => p.ready).length}/${humans.length})`);
    ready.id = 'ready';
    ready.className = mine.ready ? 'mine' : '';
    ready.addEventListener('click', () => kit.send({ t: 'ready' }));
    const extra = [];
    if (resume) {
      const fresh = kit.element('button', 'Stattdessen neuen Lauf anfangen');
      fresh.id = 'fresh';
      fresh.addEventListener('click', () => {
        // Everybody loses the run, so one accidental tap is not enough.
        if (fresh.dataset.sure) {
          kit.send({ t: 'fresh' });
        } else {
          fresh.dataset.sure = 'yes';
          fresh.textContent = `Sicher? Ebene ${resume} ist dann für alle weg. Noch mal tippen.`;
        }
      });
      extra.push(fresh);
    }
    camp.replaceChildren(head, intro, ...extra, kit.element('h3', 'Wer willst du sein?'), kit.element('p', CLASSES[mine.kind].text), classes,
      kit.element('h3', `Für immer stärker werden: du hast ${me.gold} Gold`), shop, ready);
    camp.scrollTop = scroll;
  }

  let lastHud = 0;
  function renderHud(now, snap) {
    if (now - lastHud < 0.1) {
      return;
    }
    lastHud = now;
    text($('gold'), `🪙 ${me.gold}`);
    if (snap.ph !== 'run') {
      text($('floor'), 'KELLERTÜR');
      text($('level'), '');
      $('party').replaceChildren();
      return;
    }
    text($('floor'), `Ebene ${snap.f}`);
    text($('level'), `Stufe ${snap.l}`);
    $('xp').firstElementChild.style.transform = `scaleX(${snap.xp})`;
    const party = $('party');
    while (party.children.length < snap.p.length) {
      const node = kit.element('div', '');
      node.className = 'mate';
      node.append(kit.element('span', ''), kit.element('div', ''));
      node.lastElementChild.append(kit.element('i', ''));
      party.append(node);
    }
    while (party.children.length > snap.p.length) {
      party.lastElementChild.remove();
    }
    snap.p.forEach(([id, , , , , hp, max, , , skill, dash], i) => {
      const node = party.children[i];
      text(node.firstElementChild, hp > 0 ? nameOf(id) : `${nameOf(id)} braucht Hilfe`);
      node.classList.toggle('down', hp <= 0);
      const fill = node.lastElementChild.firstElementChild;
      fill.style.background = colorOf(id);
      fill.style.transform = `scaleX(${hp / max})`;
      if (id === kit.myId) {
        waits = [skill, dash];
        for (const [name, wait] of [['skill', skill], ['dash', dash]]) {
          $(name).lastElementChild.style.transform = `scaleY(${wait})`;
          $(name).classList.toggle('ok', wait === 0);
        }
      }
    });
    drawMap(snap);
  }

  function drawMap(snap) {
    const node = $('map');
    if (!map) {
      return;
    }
    const s = 2;
    node.width = map.w * s;
    node.height = map.h * s;
    const g = node.getContext('2d');
    g.globalAlpha = 0.85;
    map.rooms.forEach((room, i) => {
      if (!snap.seen.includes(i)) {
        return;
      }
      g.strokeStyle = '#8a7ab0';
      g.lineWidth = 3;
      for (const n of room.links) {
        const o = map.rooms[n];
        g.beginPath();
        g.moveTo((room.x + room.w / 2) * s, (room.y + room.h / 2) * s);
        g.lineTo((o.x + o.w / 2) * s, (o.y + o.h / 2) * s);
        g.stroke();
      }
    });
    map.rooms.forEach((room, i) => {
      const known = snap.seen.includes(i);
      if (known || map.rooms.some((o, n) => snap.seen.includes(n) && o.links.includes(i))) {
        g.fillStyle = !known ? '#4a3d6b' : room.kind === 'exit' ? (snap.open ? '#5ae0b0' : '#ff6a6a') : '#b9a6e6';
        g.fillRect(room.x * s, room.y * s, room.w * s, room.h * s);
      }
    });
    for (const p of snap.p) {
      g.fillStyle = colorOf(p[0]);
      g.beginPath();
      g.arc((p[1] / map.tile) * s, (p[2] / map.tile) * s, p[0] === kit.myId ? 5 : 4, 0, TAU);
      g.fill();
    }
  }

  /* ---------- Drawing ---------- */

  let ratio = 1;
  let zoom = 1;
  let tiles = null;
  function resize() {
    ratio = Math.min(devicePixelRatio || 1, net.maxRatio);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    zoom = Math.max(0.62, Math.min(1.7, Math.sqrt(innerWidth * innerHeight) / 690));
    dark.width = Math.ceil(innerWidth / 4);
    dark.height = Math.ceil(innerHeight / 4);
    tiles = null;
  }
  addEventListener('resize', resize);

  /** Draws every kind of tile once; the map is then put together from these pictures. */
  function paintTiles() {
    const [, ground, shade, top, front, , clutter] = theme();
    const size = Math.ceil(map.tile * zoom * ratio) + 1;
    const make = (paint) => {
      const image = document.createElement('canvas');
      image.width = image.height = size;
      const g = image.getContext('2d');
      g.scale(size / 48, size / 48);
      paint(g);
      return image;
    };
    const icons = [...new Intl.Segmenter().segment(clutter)].map((part) => part.segment);
    tiles = {
      floor: Array.from({ length: 6 }, (_, i) => make((g) => {
        g.fillStyle = i % 2 ? ground : shade;
        g.fillRect(0, 0, 48, 48);
        g.strokeStyle = '#0000001f';
        g.lineWidth = 2;
        g.strokeRect(1, 1, i > 3 ? 23 : 46, 46);
        g.fillStyle = '#ffffff0a';
        g.fillRect(4, 4, 17 + i * 4, 3);
        g.fillStyle = '#0000001c';
        g.fillRect(9 + i * 5, 30 - i * 3, 5, 4);
      })),
      clutter: icons.map((icon) => make((g) => {
        g.font = `21px ${EMOJI}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.globalAlpha = 0.75;
        g.fillText(icon, 24, 26);
      })),
      top: make((g) => {
        g.fillStyle = top;
        g.fillRect(0, 0, 48, 48);
        g.fillStyle = '#ffffff08';
        g.fillRect(5, 7, 17, 10);
        g.fillRect(27, 26, 15, 11);
      }),
      front: make((g) => {
        g.fillStyle = front;
        g.fillRect(0, 0, 48, 48);
        g.fillStyle = '#0000002e';
        for (const [x, y, w] of [[0, 11, 48], [0, 26, 48], [0, 41, 48], [15, 0, 2], [36, 13, 2], [10, 28, 2], [30, 28, 2]]) {
          g.fillRect(x, y, w, w === 48 ? 2 : 13);
        }
        g.fillStyle = '#ffffff24';
        g.fillRect(0, 0, 48, 4);
        const fade = g.createLinearGradient(0, 24, 0, 48);
        fade.addColorStop(0, '#0000');
        fade.addColorStop(1, '#0006');
        g.fillStyle = fade;
        g.fillRect(0, 24, 48, 24);
      }),
    };
  }

  function drawFloor() {
    if (!tiles) {
      paintTiles();
    }
    const { w, h, tile, cells } = map;
    const reachX = innerWidth / 2 / zoom;
    const reachY = innerHeight / 2 / zoom;
    const x1 = Math.min(w - 1, Math.floor((camera.x + reachX) / tile));
    const y1 = Math.min(h - 1, Math.floor((camera.y + reachY) / tile));
    for (let y = Math.max(0, Math.floor((camera.y - reachY) / tile)); y <= y1; y++) {
      for (let x = Math.max(0, Math.floor((camera.x - reachX) / tile)); x <= x1; x++) {
        const hash = ((x * 7919) ^ (y * 104729)) >>> 0;
        const open = cells[y * w + x] === '.';
        const image = open ? tiles.floor[hash % 6] : cells[(y + 1) * w + x] === '.' ? tiles.front : tiles.top;
        ctx.drawImage(image, x * tile, y * tile, tile + 0.6, tile + 0.6);
        if (open && hash % 23 === 0) {
          ctx.drawImage(tiles.clutter[hash % tiles.clutter.length], x * tile, y * tile, tile, tile);
        }
      }
    }
  }

  function shadow(x, y, r) {
    ctx.fillStyle = '#0000004d';
    ctx.beginPath();
    ctx.ellipse(x, y + r * 0.85, r * 1.05, r * 0.42, 0, 0, TAU);
    ctx.fill();
  }

  function eyes(x, y, gap, size, angle, pupil = '#1a1020') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x + side * gap, y, size, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pupil;
      ctx.beginPath();
      ctx.arc(x + side * gap + Math.cos(angle) * size * 0.4, y + Math.sin(angle) * size * 0.4, size * 0.55, 0, TAU);
      ctx.fill();
    }
  }

  function drawHero(p, now) {
    const { id, x, y, hp, max, flags, face, revive, orbs, moving } = p;
    const kind = kit.roster.get(id)?.kind ?? 'ritter';
    const color = colorOf(id);
    const bob = moving ? Math.abs(Math.sin(now * 11)) * 4 : Math.sin(now * 3) * 1;
    if (hp <= 0) {
      ctx.save();
      ctx.translate(x, y);
      ctx.strokeStyle = '#ffffff40';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, 30, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = '#7dffb0';
      ctx.beginPath();
      ctx.arc(0, 0, 30, -Math.PI / 2, -Math.PI / 2 + TAU * revive);
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
      ctx.globalAlpha = 0.7;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-13, -16, 26, 34, 12);
      ctx.fill();
      ctx.restore();
      label('HILFE!', x, y - 42, 13, '#ff8f8f');
      return;
    }
    shadow(x, y + 6, 15);
    ctx.save();
    ctx.translate(x, y - bob);
    if (flags & 2) {
      ctx.rotate(now * 28);
    }
    if (flags & 4 && Math.floor(now * 14) % 2) {
      ctx.globalAlpha = 0.55;
    }
    // Cape, body and the hat that shows the class
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.roundRect(-14, -18, 28, 36, 13);
    ctx.fill();
    ctx.fillStyle = '#0003';
    ctx.beginPath();
    ctx.roundRect(-14, 5, 28, 13, [0, 0, 13, 13]);
    ctx.fill();
    ctx.fillStyle = '#ffe0c2';
    ctx.beginPath();
    ctx.ellipse(0, -7, 11, 9, 0, 0, TAU);
    ctx.fill();
    eyes(0, -8, 4.5, 3.4, face);
    if (kind === 'ritter') {
      ctx.fillStyle = '#c8d0e0';
      ctx.beginPath();
      ctx.arc(0, -13, 14, Math.PI, TAU);
      ctx.fill();
      ctx.fillRect(-14, -14, 28, 4);
      ctx.fillStyle = '#ff5a6a';
      ctx.fillRect(-2, -34, 4, 9);
    } else if (kind === 'magier') {
      ctx.fillStyle = '#5a3ad0';
      ctx.beginPath();
      ctx.moveTo(-17, -13);
      ctx.lineTo(17, -13);
      ctx.lineTo(5, -41);
      ctx.fill();
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(-11, -17, 22, 4);
    } else if (kind === 'jaeger') {
      ctx.fillStyle = '#3f8a4a';
      ctx.beginPath();
      ctx.moveTo(-17, -13);
      ctx.quadraticCurveTo(0, -36, 19, -13);
      ctx.fill();
      ctx.fillStyle = '#ff6a5a';
      ctx.fillRect(7, -31, 3, 13);
    } else {
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.roundRect(-12, -27, 24, 13, 4);
      ctx.fill();
      ctx.fillStyle = '#ff4a5a';
      ctx.fillRect(-2, -26, 4, 10);
      ctx.fillRect(-5, -23, 10, 4);
    }
    ctx.restore();
    ctx.save();
    ctx.translate(x + Math.cos(face) * 17, y - bob + Math.sin(face) * 15);
    ctx.rotate(face);
    ctx.lineCap = 'round';
    if (kind === 'ritter') {
      ctx.fillStyle = '#e9eef8';
      ctx.fillRect(0, -3, 25, 6);
      ctx.fillStyle = '#c98652';
      ctx.fillRect(-3, -7, 5, 14);
    } else if (kind === 'jaeger') {
      ctx.strokeStyle = '#c98652';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(-6, 0, 15, -1.1, 1.1);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#c98652';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-8, 0);
      ctx.lineTo(15, 0);
      ctx.stroke();
      ctx.fillStyle = kind === 'magier' ? '#ff9a4a' : '#7dffb0';
      ctx.beginPath();
      ctx.arc(18, 0, 6, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    if (flags & 1) {
      ctx.strokeStyle = '#ffe9b0';
      ctx.lineWidth = 9;
      ctx.globalAlpha = 0.75;
      for (const turn of [0, Math.PI]) {
        ctx.beginPath();
        ctx.arc(x, y, 92, now * 17 + turn, now * 17 + turn + 1.9);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < orbs; i++) {
      const angle = now * 3.2 + (i * TAU) / orbs;
      ctx.fillStyle = '#c79bff';
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * 74, y + Math.sin(angle) * 74, 10, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(x + Math.cos(angle) * 74 - 3, y + Math.sin(angle) * 74 - 3, 3, 0, TAU);
      ctx.fill();
    }
    label(nameOf(id), x, y - 50, 12, color);
    ctx.fillStyle = '#000a';
    ctx.fillRect(x - 21, y - 43, 42, 6);
    ctx.fillStyle = hp / max < 0.35 ? '#ff5454' : '#5ae08a';
    ctx.fillRect(x - 20, y - 42, 40 * (hp / max), 4);
  }

  function drawMonster(m, now, heroes) {
    const { id, type, x, y, hp, flags } = m;
    const [color, base] = MONSTERS[type];
    const r = base * (flags & 16 ? 1.5 : 1);
    const target = heroes.reduce((best, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best), heroes[0]);
    const angle = target ? Math.atan2(target.y - y, target.x - x) : 0;
    const awake = flags & 1;
    const wobble = awake ? Math.sin(now * 9 + id) : 0;
    shadow(x, y, r);
    ctx.save();
    ctx.translate(x, y);
    if (flags & 2) {
      ctx.scale(1.16, 0.88);
    }
    ctx.fillStyle = flags & 4 ? '#a8ecff' : flags & 2 ? '#ffffff' : color;
    if (type === 'schleim' || type === 'mini' || type === 'glibber') {
      const tall = 1 + wobble * 0.09;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.1, r * (2 - tall) * 1.05, r * tall * 0.95, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff5';
      ctx.beginPath();
      ctx.ellipse(-r * 0.4, -r * 0.45, r * 0.24, r * 0.13, -0.5, 0, TAU);
      ctx.fill();
      eyes(0, -r * 0.1, r * 0.36, r * 0.24, angle);
    } else if (type === 'ratte' || type === 'koenig') {
      ctx.save();
      ctx.rotate(angle);
      ctx.strokeStyle = '#e8a0a8';
      ctx.lineWidth = r * 0.18;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r, 0);
      ctx.quadraticCurveTo(-r * 1.6, wobble * r * 0.7, -r * 2.1, wobble * r * 0.3);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.2, r * 0.8, 0, 0, TAU);
      ctx.arc(r * 0.45, -r * 0.7, r * 0.35, 0, TAU);
      ctx.arc(r * 0.45, r * 0.7, r * 0.35, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff9db5';
      ctx.beginPath();
      ctx.arc(r * 1.2, 0, r * 0.18, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff3a4a';
      ctx.beginPath();
      ctx.arc(r * 0.75, -r * 0.3, r * 0.14, 0, TAU);
      ctx.arc(r * 0.75, r * 0.3, r * 0.14, 0, TAU);
      ctx.fill();
      ctx.restore();
      if (type === 'koenig') {
        ctx.fillStyle = '#ffd84a';
        ctx.beginPath();
        ctx.moveTo(-18, -20);
        for (const [px, py] of [[-22, -46], [-9, -32], [0, -50], [9, -32], [22, -46], [18, -20]]) {
          ctx.lineTo(px, py);
        }
        ctx.fill();
      }
    } else if (type === 'geist') {
      ctx.globalAlpha = 0.72;
      const lift = Math.sin(now * 4 + id) * 4;
      ctx.beginPath();
      ctx.arc(0, -5 + lift, r, Math.PI, TAU);
      for (let i = 0; i <= 4; i++) {
        ctx.lineTo(r - (i * r) / 2, r * (i % 2 ? 0.55 : 1) + lift);
      }
      ctx.fill();
      ctx.globalAlpha = 1;
      eyes(0, -5 + lift, r * 0.38, r * 0.25, angle);
    } else if (type === 'pilz') {
      ctx.fillStyle = '#f5e6d0';
      ctx.beginPath();
      ctx.roundRect(-r * 0.5, -r * 0.3, r, r * 1.2, r * 0.4);
      ctx.fill();
      ctx.fillStyle = flags & 2 ? '#fff' : color;
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r * 1.1, Math.PI, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      for (const [px, py] of [[-0.5, -0.6], [0.1, -0.95], [0.6, -0.5]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, r * 0.17, 0, TAU);
        ctx.fill();
      }
      eyes(0, r * 0.15, r * 0.25, r * 0.17, angle);
    } else if (type === 'ruestung') {
      ctx.beginPath();
      ctx.roundRect(-r * 0.9, -r * 0.9, r * 1.8, r * 1.9, r * 0.4);
      ctx.fill();
      ctx.fillStyle = '#1a1020';
      ctx.fillRect(-r * 0.6, -r * 0.45, r * 1.2, r * 0.35);
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(-r * 0.35 + Math.cos(angle) * 4, -r * 0.4, r * 0.2, r * 0.22);
      ctx.fillRect(r * 0.15 + Math.cos(angle) * 4, -r * 0.4, r * 0.2, r * 0.22);
    } else {
      // Skeleton and count
      if (type === 'graf') {
        ctx.fillStyle = '#7a1230';
        ctx.beginPath();
        ctx.moveTo(-r * 0.6, -r * 0.5);
        ctx.lineTo(-r * 1.5, -r * 0.9 + wobble * 4);
        ctx.lineTo(-r * 1.1, r * 1.1);
        ctx.lineTo(r * 1.1, r * 1.1);
        ctx.lineTo(r * 1.5, -r * 0.9 - wobble * 4);
        ctx.lineTo(r * 0.6, -r * 0.5);
        ctx.fill();
      }
      ctx.fillStyle = flags & 4 ? '#a8ecff' : flags & 2 ? '#fff' : color;
      ctx.beginPath();
      ctx.arc(0, -r * 0.4, r * 0.8, 0, TAU);
      ctx.roundRect(-r * 0.45, r * 0.1, r * 0.9, r * 0.8, 4);
      ctx.fill();
      ctx.fillStyle = type === 'graf' ? '#d01030' : '#1a1020';
      ctx.beginPath();
      ctx.arc(-r * 0.3, -r * 0.45, r * 0.2, 0, TAU);
      ctx.arc(r * 0.3, -r * 0.45, r * 0.2, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      if (type === 'graf') {
        ctx.fillRect(-r * 0.24, -r * 0.08, r * 0.12, r * 0.25);
        ctx.fillRect(r * 0.12, -r * 0.08, r * 0.12, r * 0.25);
      }
    }
    ctx.restore();
    if (flags & 8) {
      ctx.fillStyle = '#7dff5a';
      ctx.beginPath();
      ctx.arc(x + Math.sin(now * 5 + id) * r * 0.6, y - r - ((now * 30 + id * 7) % 16), 4, 0, TAU);
      ctx.fill();
    }
    if (hp < 1 || BOSSES[type]) {
      const w = BOSSES[type] ? 110 : r * 2.2;
      ctx.fillStyle = '#000b';
      ctx.fillRect(x - w / 2 - 1, y - r * 1.75 - 1, w + 2, BOSSES[type] ? 10 : 6);
      ctx.fillStyle = flags & 16 || BOSSES[type] ? '#ffb02e' : '#ff5a6a';
      ctx.fillRect(x - w / 2, y - r * 1.75, w * Math.max(0, hp), BOSSES[type] ? 8 : 4);
    }
  }

  function label(value, x, y, size, color) {
    ctx.font = `700 ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = '#0d0a16';
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function drawExit(snap, now) {
    const room = map.rooms.find((r) => r.kind === 'exit');
    const x = (room.x + room.w / 2) * map.tile;
    const y = (room.y + room.h / 2) * map.tile;
    ctx.fillStyle = '#2b1c14';
    ctx.beginPath();
    ctx.roundRect(x - 40, y - 34, 80, 68, 8);
    ctx.fill();
    if (snap.open) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#8a7ab0', '#65588a', '#443a63', '#231c38'][i];
        ctx.fillRect(x - 33, y - 28 + i * 14, 66, 14);
      }
      ctx.strokeStyle = '#5ae0b0';
      ctx.lineWidth = 4 + Math.sin(now * 5) * 2;
      ctx.beginPath();
      ctx.arc(x, y, 78, 0, TAU);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#8a5a35';
      ctx.fillRect(x - 34, y - 28, 68, 56);
      ctx.fillStyle = '#4a4458';
      ctx.fillRect(x - 38, y - 12, 76, 7);
      ctx.fillRect(x - 38, y + 8, 76, 7);
    }
  }

  function drawLight(heroes, snap, now) {
    const s = 0.25;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.globalCompositeOperation = 'source-over';
    dctx.clearRect(0, 0, dark.width, dark.height);
    dctx.fillStyle = map.quirk === 'dunkel' ? '#07050de8' : '#0d0a16b8';
    dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = 'destination-out';
    const hole = (x, y, r, power) => {
      const px = ((x - camera.x) * zoom + innerWidth / 2) * s;
      const py = ((y - camera.y) * zoom + innerHeight / 2) * s;
      const pr = r * zoom * s;
      if (px < -pr || py < -pr || px > dark.width + pr || py > dark.height + pr) {
        return;
      }
      const light = dctx.createRadialGradient(px, py, 0, px, py, pr);
      light.addColorStop(0, `rgba(0,0,0,${power})`);
      light.addColorStop(0.55, `rgba(0,0,0,${power * 0.8})`);
      light.addColorStop(1, 'rgba(0,0,0,0)');
      dctx.fillStyle = light;
      dctx.fillRect(px - pr, py - pr, pr * 2, pr * 2);
    };
    const reach = map.quirk === 'dunkel' ? 210 : 420;
    for (const p of heroes) {
      hole(p.x, p.y, reach + Math.sin(now * 8 + p.id) * 6, 1);
    }
    for (const shot of shots.values()) {
      hole(shot.x, shot.y, 80, 0.7);
    }
    for (const o of snap.o) {
      hole(o[2], o[3], 100, 0.8);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dark, 0, 0, innerWidth, innerHeight);
  }

  function drawEffects(dt, heroes) {
    const age = (list, life, draw) => {
      for (let i = list.length - 1; i >= 0; i--) {
        list[i].age += dt / life;
        if (list[i].age >= 1) {
          list.splice(i, 1);
        } else {
          draw(list[i]);
        }
      }
    };
    age(slashes, 0.16, (s) => {
      const p = heroes.find((o) => o.id === s.id);
      if (p) {
        ctx.strokeStyle = `rgba(255, 246, 214, ${1 - s.age})`;
        ctx.lineWidth = 13 * (1 - s.age * 0.6);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.arc(p.x, p.y, s.range * 0.82, s.angle - 1 + s.age * 0.7, s.angle - 0.3 + s.age * 1.3);
        ctx.stroke();
      }
    });
    age(rings, 0.38, (r) => {
      ctx.globalAlpha = 1 - r.age;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 9 * (1 - r.age) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, r.r * (0.3 + 0.7 * Math.sqrt(r.age)), 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    age(bolts, 0.18, (b) => {
      ctx.strokeStyle = '#d6f4ff';
      ctx.lineWidth = 4;
      ctx.beginPath();
      b.points.slice(1).forEach(([x, y]) => {
        const [x0, y0] = b.points[0];
        ctx.moveTo(x0, y0);
        ctx.lineTo((x0 + x) / 2 + (Math.random() - 0.5) * 34, (y0 + y) / 2 + (Math.random() - 0.5) * 34);
        ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 3 * dt;
      p.vy *= 1 - 3 * dt;
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
  }

  function drawZones(dt) {
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.age += dt / z.time;
      if (z.age >= 1) {
        zones.splice(i, 1);
        continue;
      }
      ctx.fillStyle = '#ff3a4a30';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff3a4a60';
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r * z.age, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = '#ff6a6a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.stroke();
    }
  }

  function drawShots(now, dt) {
    for (const [id, s] of shots) {
      if (now > s.until + 0.15) {
        shots.delete(id);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.vy, s.vx));
      ctx.fillStyle = shotColor(s.kind);
      if (s.kind === 'jaeger') {
        ctx.fillRect(-15, -2, 28, 4);
        ctx.fillStyle = '#ff6a5a';
        ctx.fillRect(-17, -4, 6, 8);
      } else {
        const r = s.kind === 'magier' ? 11 : 8;
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        ctx.moveTo(0, -r * 0.8);
        ctx.lineTo(-r * 2.6, 0);
        ctx.lineTo(0, r * 0.8);
        ctx.fill();
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(1, 0, r * 0.45, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawStick() {
    if (stick.pointer === null) {
      return;
    }
    ctx.strokeStyle = '#ffffff50';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, 48, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffffff60';
    ctx.beginPath();
    ctx.arc(stick.x0 + stick.x * 48, stick.y0 + stick.y * 48, 23, 0, TAU);
    ctx.fill();
  }

  const mixIn = (a, b, t) => a + (b - a) * t;
  resize();
  let last = performance.now();
  function frame() {
    requestAnimationFrame(frame);
    const time = performance.now();
    const now = time / 1000;
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    if (net.pace(time)) {
      resize();
    }
    const view = net.sample(time, (passed) => passed.e.forEach(handleEvent));
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#0d0a16';
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    if (!view) {
      return;
    }
    const { a, b, t } = view;
    const snap = b.ph === a.ph ? b : a;
    renderHud(now, net.snaps.at(-1));
    if (snap.ph !== 'run' || !map || a.f !== b.f) {
      return;
    }
    own.advance(time, dt, (state, step) => motion.moveHero(state, [input.x, input.y], { ...map, slip: map.quirk === 'glatt' }, step));
    const before = new Map(a.p.map((p) => [p[0], p]));
    const heroes = b.p.map((p) => {
      const q = before.get(p[0]) ?? p;
      const jump = Math.hypot(p[1] - q[1], p[2] - q[2]) > 150;
      const mine = p[0] === kit.myId && own.state;
      return {
        id: p[0], x: mine ? own.state.x : jump ? p[1] : mixIn(q[1], p[1], t), y: mine ? own.state.y : jump ? p[2] : mixIn(q[2], p[2], t),
        hp: p[5], max: p[6], flags: p[7] | (mine && own.state.dash > 0 ? 2 : 0), face: p[8], revive: p[11], orbs: p[12],
        moving: mine ? Math.hypot(own.state.vx, own.state.vy) > 25 : Math.hypot(p[3], p[4]) > 25,
      };
    });
    const old = new Map(a.m.map((m) => [m[0], m]));
    const monsters = b.m.map((m) => {
      const q = old.get(m[0]) ?? m;
      return { id: m[0], type: m[1], x: mixIn(q[2], m[2], t), y: mixIn(q[3], m[3], t), hp: m[4], flags: m[5] };
    });
    const focus = heroes.find((p) => p.id === kit.myId) ?? heroes[0];
    if (!focus) {
      return;
    }
    const follow = Math.hypot(focus.x - camera.x, focus.y - camera.y) > 700 ? 1 : 1 - Math.exp(-11 * dt);
    camera.x += (focus.x - camera.x) * follow;
    camera.y += (focus.y - camera.y) * follow;
    shake *= Math.exp(-dt * 9);
    ctx.translate(innerWidth / 2 + (kit.calm ? 0 : (Math.random() - 0.5) * shake), innerHeight / 2 + (kit.calm ? 0 : (Math.random() - 0.5) * shake));
    ctx.scale(zoom, zoom);
    ctx.translate(-camera.x, -camera.y);
    drawFloor();
    drawExit(b, now);
    drawZones(dt);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [id, kind, x, y] of b.o) {
      shadow(x, y + 8, 18);
      ctx.fillStyle = '#fff';
      ctx.font = `${kind === 'heart' ? 28 : 44}px ${EMOJI}`;
      ctx.fillText({ heart: '❤️', chest: '🎁', well: '⛲' }[kind], x, y + Math.sin(now * 3 + id) * 4);
    }
    const figures = [...monsters.map((m) => [m.y, () => drawMonster(m, now, heroes)]), ...heroes.map((p) => [p.y, () => drawHero(p, now)])];
    figures.sort((m, n) => m[0] - n[0]).forEach(([, draw]) => draw());
    drawShots(now, dt);
    drawEffects(dt, heroes);
    ctx.save();
    drawLight(heroes, b, now);
    ctx.restore();
    // Numbers stay readable above the darkness.
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    for (let i = numbers.length - 1; i >= 0; i--) {
      const n = numbers[i];
      n.age += dt / 0.6;
      if (n.age >= 1) {
        numbers.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (1 - n.age) * 3);
      label(n.value, (n.x - camera.x) * zoom + innerWidth / 2, (n.y - camera.y) * zoom + innerHeight / 2 - n.age * 32, n.size, n.color);
    }
    ctx.globalAlpha = 1;
    const pain = Math.max(0, 1 - (now - (flashes.get(kit.myId) ?? -9)) * 3.5);
    if (pain > 0 || focus.hp <= 0) {
      const red = ctx.createRadialGradient(innerWidth / 2, innerHeight / 2, Math.min(innerWidth, innerHeight) * 0.3, innerWidth / 2, innerHeight / 2, Math.max(innerWidth, innerHeight) * 0.62);
      red.addColorStop(0, '#ff203000');
      red.addColorStop(1, `rgba(255, 32, 48, ${Math.max(pain * 0.6, focus.hp <= 0 ? 0.4 : 0)})`);
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, innerWidth, innerHeight);
    }
    // Point the way when the stairs are open.
    if (b.open) {
      const room = map.rooms.find((r) => r.kind === 'exit');
      const dx = (room.x + room.w / 2) * map.tile - camera.x;
      const dy = (room.y + room.h / 2) * map.tile - camera.y;
      if (Math.hypot(dx, dy) > 230) {
        const angle = Math.atan2(dy, dx);
        ctx.save();
        ctx.translate(innerWidth / 2 + Math.cos(angle) * 120, innerHeight / 2 + Math.sin(angle) * 120);
        ctx.rotate(angle);
        ctx.fillStyle = '#5ae0b0';
        ctx.beginPath();
        ctx.moveTo(18 + Math.sin(now * 6) * 4, 0);
        ctx.lineTo(-10, -13);
        ctx.lineTo(-10, 13);
        ctx.fill();
        ctx.restore();
      }
    }
    drawStick();
  }
  frame();
}
