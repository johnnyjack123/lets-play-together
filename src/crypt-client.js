/**
 * Browser part of the dungeon crawler: steering, prediction, lighting and menus.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {(kit: any, options: any) => any} createStats - Window with the contributions of everybody.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 * @param {{CLASSES: any, ABILITIES: any, CARDS: any, FOREVER: any, QUIRKS: any, DEALS: any}} rules - Texts and prices shared with the server.
 * @param {() => any} createCryptArt - Drawing functions for rooms and figures.
 * @param {any} score - Songs of the regions.
 * @param {(audio: any, score: any) => any} createCryptMusic - Player for the songs.
 */
export function runCrypt(createKit, createStats, createNetcode, motion, { CLASSES, ABILITIES, CARDS, FOREVER, QUIRKS, DEALS }, createCryptArt, score, createCryptMusic) {
  const TAU = Math.PI * 2;
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const FONT = "Bahnschrift, 'Segoe UI', Roboto, sans-serif";
  const art = createCryptArt();
  const { MONSTERS } = art;
  const BOSSES = { koenig: 'Der Rattenkönig', glibber: 'Onkel Glibber', pilzmutter: 'Mutter Morchel', graf: 'Graf Zahnweh', kuechenchef: 'Chefkoch Brutzel', eiche: 'Opa Eiche', krake: 'Tante Tentakel', hirn: 'Commander Blob' };
  const GOALS = {
    guard: ['Wächter besiegen', 'Der Wächter hat den Schlüssel zur Falltür'],
    keys: ['Schlüssel', 'Drei leuchtende Gegner tragen die Schlüssel'],
    nests: ['Nester zerstören', 'Drei Nester halten die Falltür zu'],
    boss: ['Boss besiegen', 'Deckt euch beim Händler ein, dann ab in die Arena'],
  };
  const PLACES = { chest: '🎁', well: '⛲', shop: '🦝', altar: '🗿', bell: '🔔', gem: '💎', heart: '❤️', fackel: '🔥' };

  let map = null;
  let floor = 0;
  let me = { cards: {}, forever: {}, offer: null, gold: 0, speed: 215, range: 200, picks: 0, dice: 0, panel: null };
  let shake = 0;
  let bannerTimer = 0;
  /* The octopus clouds the sight until this moment, in seconds */
  let inkUntil = 0;
  let torchWarned = false;
  const camera = { x: 0, y: 0 };
  const shots = new Map();
  const particles = [];
  const numbers = [];
  const rings = [];
  const zones = [];
  const slashes = [];
  const bolts = [];
  const stains = [];
  const flashes = new Map();
  const input = { x: 0, y: 0 };

  const net = createNetcode();
  const own = net.predictor({
    fields: { x: [0.12, 70], y: [0.12, 70], vx: [0.1, 900], vy: [0.1, 900] },
    jump: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 190,
  });
  const kit = createKit({
    net,
    room: 'keller',
    music: true,
    champion: '',
    names: ['Kellerassel', 'Fackel-Franz', 'Gruftine', 'Sir Socke', 'Moderich', 'Spinnweb', 'Dosenöffner', 'Waldschrat'],
    onMessage(message) {
      stats.onMessage(message);
      if (message.t === 'map' || (message.t === 's' && message.map)) {
        applyMap(message.t === 'map' ? message : message.map);
      }
      if (message.t === 'me') {
        me = message;
        renderExtras();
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
  const music = createCryptMusic(kit.audio, score);
  /* The fight music goes on until this moment, so it doesn't stop between two monsters */
  let fightUntil = 0;
  const stats = createStats(kit, {
    title: 'Wer hat hier aufgeräumt?', periods: ['Dieser Lauf', 'Lauf davor', 'Gesamt'],
    metrics: [[0, 'Schaden'], [3, 'Gegner'], [4, 'Heilung'], [5, 'Kassiert']],
    describe: ([damage, best, boss, kills, heal, taken, downs, saves], format) => [
      `Schaden ${format(damage)}, davon ${format(boss)} an Bossen, stärkster Treffer ${format(best)}`,
      `${format(kills)} Gegner erledigt, ${format(heal)} geheilt, ${format(taken)} kassiert`,
      `${format(downs)} Mal umgefallen, ${format(saves)} Mal andere wiederbelebt`,
    ],
  });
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
  const theme = () => art.THEMES[map?.biome ?? 0];

  function applyMap(message) {
    if (message.map) {
      ({ map, floor } = message);
      map.quirk = message.quirk;
      prepared = null;
      shots.clear();
      seenAt.clear();
      monsterHits.clear();
      zones.length = 0;
      stains.length = 0;
      inkUntil = 0;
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
      const shooter = net.snaps.at(-1)?.p?.find((p) => Math.hypot(p[1] - b, p[2] - c) < 60);
      if (shooter && f !== 'foe' && f !== 'nut') {
        lastSwing.set(shooter[0], now);
      }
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
      lastSwing.set(a, now);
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
      if (d !== 'kiste' && d !== 'fass') {
        stains.push({ x: b, y: c + 8, color: MONSTERS[d][0], blobs: Array.from({ length: 5 }, () => [(Math.random() - 0.5) * 44, (Math.random() - 0.5) * 26, 4 + Math.random() * 12]) });
        if (stains.length > 60) {
          stains.shift();
        }
      } else {
        kit.play('dash');
      }
      if (BOSSES[d]) {
        shake = 16;
        kit.play('boom');
      }
    } else if (type === 'boom') {
      rings.push({ x: a, y: b, r: c, color: '#ff9a4a', age: 0 });
      burst(a, b, '#ffb35a', 10, 230);
      kit.play('boom');
    } else if (type === 'zone') {
      zones.push({ x: a, y: b, r: c, time: d, friendly: Boolean(e), age: 0 });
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
    } else if (type === 'cast') {
      const [size, color, sound] = {
        ritter0: [190, '#ffb35a', 'boom'], ritter1: [260, '#9fd8ff', 'go'], ritter2: [320, '#ff7a5a', 'boss'],
        jaeger0: [60, '#ffd84a', 'arrow'], jaeger1: [70, '#ff9a4a', 'go'], jaeger2: [90, '#ff7a2f', 'go'],
        magier0: [80, '#cfe8ff', 'frost'], magier1: [80, '#ff9a4a', 'fire'], magier2: [340, '#b06bff', 'boom'],
        heiler0: [90, '#bff8ff', 'heal'], heiler1: [320, '#ffe08a', 'heal'], heiler2: [600, '#ffffff', 'heal'],
      }[b];
      rings.push({ x: c, y: d, r: size, color, age: 0 });
      burst(c, d, color, 16, 240);
      kit.play(sound);
      if (a !== kit.myId) {
        kit.feed(`${nameOf(a)}: ${ABILITIES[b.slice(0, -1)][b.at(-1)][1]}!`);
      }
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
      kit.play(b === 'chest' || b === 'gem' ? 'win' : b === 'bell' ? 'boss' : 'heal');
      burst(c, d, b === 'chest' ? '#ffd84a' : b === 'gem' ? '#8ad8ff' : '#ff6f8f', 26, 260);
      if (b === 'fackel') {
        kit.feed(`${nameOf(a)} findet eine frische Fackel`);
      } else if (b !== 'heart') {
        kit.feed(`${nameOf(a)} ${{ chest: 'öffnet eine Truhe: 1 Karte für alle', gem: 'nimmt den Kristall: seltene Karte für alle', bell: 'läutet die Glocke', well: 'findet den Brunnen: Heilung für alle' }[b]}`);
      }
    } else if (type === 'boss') {
      announce(BOSSES[a], 'Bewacht die Treppe');
      shake = 12;
      kit.play('boss');
    } else if (type === 'phase') {
      announce(b === 1 ? `${BOSSES[a]} wird wütend!` : `${BOSSES[a]} rastet aus!`, 'Kurz unverwundbar. Passt auf den Boden auf', 1900);
      rings.push({ x: c, y: d, r: 420, color: '#ff5a4a', age: 0 });
      burst(c, d, '#ffb35a', 40, 420);
      shake = 18;
      kit.play('boss');
    } else if (type === 'won') {
      announce(`${BOSSES[a]} ist besiegt!`, 'Seltene Karte für alle', 3000);
      kit.play('win');
    } else if (type === 'light') {
      rings.push({ x: a, y: b, r: 270, color: '#ffb35a', age: 0 });
      burst(a, b, '#ffc04a', 18, 200);
      kit.play('fire');
    } else if (type === 'gust') {
      kit.feed('Ein Windstoß bläst die Feuerschalen aus!');
      kit.play('dash');
    } else if (type === 'ink') {
      inkUntil = now + a;
      kit.feed('Tinte! Ihr seht kaum etwas');
      kit.play('frost');
    } else if (type === 'goal') {
      if (b > 0) {
        kit.feed(a === 'keys' ? `Schlüssel gefunden, noch ${b}` : `Nest zerstört, noch ${b}`);
        kit.play('win');
      }
    } else if (type === 'cure') {
      rings.push({ x: a, y: b, r: 240, color: '#8aff6a', age: 0 });
      kit.play('heal');
    } else if (type === 'pop') {
      kit.play('frost');
      if (a === kit.myId) {
        kit.feed('Dein Luftpolster hat den Treffer geschluckt');
      }
    } else if (type === 'plate') {
      burst(a, b, '#8affc0', 14, 160);
      kit.play('item');
    } else if (type === 'solved') {
      rings.push({ x: a, y: b, r: 200, color: '#8ad8ff', age: 0 });
      announce('Geschafft!', 'Holt euch den Kristall: seltene Karte für alle');
      kit.play('win');
    } else if (type === 'wave') {
      announce(`Welle ${a} von ${b}`, 'Zusammenbleiben!', 1500);
      kit.play('boss');
    } else if (type === 'deal') {
      kit.play(b === 'gier' ? 'boss' : 'item');
      if (a !== kit.myId && (b === 'gier' || b === 'fluch')) {
        kit.feed(`${nameOf(a)}: ${DEALS[b][1]} am Altar`);
      }
    } else if (type === 'open') {
      if (map?.rooms.length > 4) {
        announce('Treppe frei!', 'Alle zur Falltür', 3000);
      }
      kit.play('go');
    } else if (type === 'floor') {
      const [name, sub] = QUIRKS[b] ?? ['', ''];
      announce(c === 'boss' ? `Bosslevel ${a}: ${theme().name}` : `Ebene ${a}: ${theme().name}`, `${GOALS[c][1]}.${name ? ` ${name}: ${sub}.` : ''}`, 4200);
      kit.play('go');
    } else if (type === 'lost') {
      kit.play('down');
    }
  }

  const shotColor = (kind) => ({ wave: '#fff3c8', nut: '#c98652', foe: '#ff5a6a', jaeger: '#ffe9b0', magier: '#ff9a4a', heiler: '#7dffb0' }[kind]);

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
  $('reroll').addEventListener('click', () => {
    kit.send({ t: 'reroll' });
    kit.play('item');
    // Otherwise the space bar would press the button again instead of rolling.
    $('reroll').blur();
  });
  let extraKey = '';
  /** Buttons of the unlocked abilities. */
  function renderExtras() {
    const key = `${me.kind} ${me.skills ?? 0}`;
    if (key === extraKey) {
      return;
    }
    extraKey = key;
    $('extras').replaceChildren(...(ABILITIES[me.kind] ?? []).slice(0, me.skills ?? 0).map(([icon, name, sub], i) => {
      const button = kit.element('button', '');
      button.className = 'pad';
      button.title = `${name}: ${sub}`;
      button.ariaLabel = name;
      button.dataset.key = i + 2;
      button.append(kit.element('b', icon), kit.element('i', ''));
      button.addEventListener('pointerdown', (event) => {
        event.preventDefault();
        act(`skill${i + 2}`);
      });
      return button;
    }));
  }

  const CARD_KEYS = ['KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK'];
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
    } else if (event.code === 'KeyR' && !event.repeat) {
      kit.send({ t: 'reroll' });
    } else if (event.code === 'KeyE' && !event.repeat) {
      act('skill');
    } else if (/^(Digit|Numpad)[1-4]$/.test(event.code) && !event.repeat) {
      const slot = event.code.at(-1);
      act(slot === '1' ? 'skill' : `skill${slot}`);
    } else if (CARD_KEYS.includes(event.code) && !event.repeat) {
      if (!$('offer').hidden) {
        $('offerCards').children[CARD_KEYS.indexOf(event.code)]?.click();
      }
    }
  });
  addEventListener('keyup', (event) => keys.delete(event.code));
  addEventListener('blur', () => {
    keys.clear();
    stick.pointer = null;
  });

  /* ---------- Menus ---------- */

  const RARITY = ['', 'rare', 'epic'];
  let offerKey = '';

  function bigButton(icon, name, sub, price, onClick) {
    const button = kit.element('button', '');
    button.append(kit.element('b', icon), name, kit.element('small', sub));
    if (price) {
      button.append(kit.element('em', price));
    }
    button.addEventListener('click', () => {
      onClick();
      kit.play('item');
      kit.vibrate(20);
    });
    return button;
  }

  /** Cards to choose from; without any, the wares of the trader or the wishes of the altar. */
  function renderOffer() {
    const running = kit.info.phase === 'run';
    const { offer, panel } = me;
    const show = running && Boolean(offer || panel);
    const key = show ? JSON.stringify([offer, panel, me.picks, me.dice, me.cards, offer ? 0 : Math.floor(me.gold)]) : JSON.stringify([running, me.cards]);
    if (key === offerKey) {
      return;
    }
    offerKey = key;
    $('offer').hidden = !show;
    renderBuild();
    if (!show) {
      return;
    }
    if (offer) {
      text($('offerTitle'), me.picks > 1 ? `Such dir eine Karte aus (${me.picks} übrig)` : 'Such dir eine Karte aus');
      $('offerCards').replaceChildren(...offer.map((id, n) => {
        const [icon, name, sub, , rarity] = CARDS[id];
        const have = me.cards[id] ?? 0;
        const button = bigButton(icon, name + (have ? ` ${have + 1}` : ''), sub, rarity ? ['', 'selten', 'legendär'][rarity] : '', () => {
          kit.send({ t: 'card', n });
          $('offer').hidden = true;
        });
        button.className = RARITY[rarity];
        return button;
      }));
    } else {
      text($('offerTitle'), panel.kind === 'shop' ? `Waschbär Willi verkauft, du hast ${Math.floor(me.gold)} Gold` : 'Der Altar erfüllt dir genau einen Wunsch');
      $('offerCards').replaceChildren(...panel.deals.map(([id, price, used]) => {
        const [icon, name, sub] = DEALS[id];
        const button = bigButton(icon, name, sub, used ? 'weg' : price ? `🪙 ${price}` : '', () => kit.send({ t: 'deal', id }));
        button.disabled = Boolean(used) || price > me.gold;
        return button;
      }));
    }
    [...$('offerCards').children].forEach((button, n) => {
      button.dataset.key = CARD_KEYS[n]?.at(-1) ?? '';
    });
    $('reroll').hidden = !offer || me.dice < 1;
    text($('reroll'), `🎲 Andere Karten (${me.dice})`);
  }

  /** Small list of all cards collected in this run. */
  function renderBuild() {
    text($('build'), kit.info.phase === 'run' ? Object.entries(me.cards).map(([id, n]) => CARDS[id][0] + (n > 1 ? n : '')).join(' ') : '');
  }

  function renderCamp() {
    const { phase, players, summary, record, resume } = kit.info;
    const mine = players.find((p) => p.id === kit.myId);
    const camp = $('camp');
    camp.hidden = phase !== 'camp' || !mine;
    $('controls').hidden = phase !== 'run';
    renderOffer();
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
    const intro = kit.element('p', resume ? 'Ihr macht genau da weiter, wo ihr aufgehört habt: mit Karten, Stufe und Gold. Bis zum Ende des Laufs bleibt jeder bei seiner Klasse.' : summary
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
      button.disabled = mine.bound && mine.kind !== id;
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
    const unlocks = kit.element('div', '');
    unlocks.className = 'shelf';
    const first = kit.element('button', '');
    const about = kit.element('div', `${CLASSES[mine.kind].text.split('Fähigkeit: ')[1]}. Lädt ${CLASSES[mine.kind].skill} s`);
    about.prepend(kit.element('strong', `1: ${CLASSES[mine.kind].skillName}`));
    first.append(kit.element('span', CLASSES[mine.kind].icon), about, kit.element('b', '✓'));
    first.disabled = true;
    first.className = 'have';
    unlocks.append(first, ...ABILITIES[mine.kind].map(([icon, name, sub, pause, price], i) => {
      const count = me.kind === mine.kind ? me.skills ?? 0 : 0;
      const button = kit.element('button', '');
      const middle = kit.element('div', `${sub}. Lädt ${pause} s`);
      middle.prepend(kit.element('strong', `${i + 2}: ${name}`));
      button.append(kit.element('span', icon), middle, kit.element('b', i < count ? '✓' : i > count ? `🔒 ${price}` : `🪙 ${price}`));
      button.disabled = i !== count || price > me.gold;
      button.className = i < count ? 'have' : '';
      button.addEventListener('click', () => {
        kit.send({ t: 'unlock' });
        kit.play('win');
      });
      return button;
    }));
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
    const kept = Object.entries(me.kept ?? {});
    if (resume && kept.length > 0) {
      extra.unshift(kit.element('p', `Deine Karten: ${kept.map(([id, n]) => CARDS[id][0] + (n > 1 ? n : '')).join(' ')}`));
    }
    const board = kit.element('div', '');
    board.className = 'awards';
    board.append(...(resume ? [] : summary?.awards ?? []).map((line) => kit.element('p', line)));
    const counters = kit.element('button', '📊 Statistik: wer hat wie viel Schaden gemacht?');
    counters.className = 'wide';
    counters.addEventListener('click', stats.open);
    camp.replaceChildren(head, intro, board, counters, ...extra, kit.element('h3', 'Wer willst du sein?'), kit.element('p', CLASSES[mine.kind].text), classes,
      kit.element('h3', `Fähigkeiten als ${CLASSES[mine.kind].name} freischalten: du hast ${me.gold} Gold`), unlocks,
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
      text($('goal'), '');
      $('party').replaceChildren();
      return;
    }
    text($('floor'), `Ebene ${snap.f}`);
    const torch = snap.d ? Math.ceil((snap.d[0][snap.p.findIndex(([id]) => id === kit.myId)] ?? 0) * 100) : -1;
    text($('level'), `Stufe ${snap.l}${torch < 0 ? '' : torch > 0 ? `, 🔥 ${torch} %` : ', Fackel aus'}`);
    if (torch >= 0 && torch < 20 && !torchWarned) {
      kit.feed('Deine Fackel geht gleich aus. Such eine brennende Feuerschale!');
    }
    torchWarned = torch >= 0 && torch < 20;
    const [kind, left, total] = snap.g;
    text($('goal'), left <= 0 ? '✅ Zur Falltür!' : `🎯 ${GOALS[kind][0]}${total > 1 ? ` ${total - left}/${total}` : ''}`);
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
    snap.p.forEach(([id, , , , , hp, max, , , skill, dash, , , , more], i) => {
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
        [...$('extras').children].forEach((button, n) => {
          button.lastElementChild.style.transform = `scaleY(${more[n] ?? 0})`;
          button.classList.toggle('ok', more[n] === 0);
        });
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
    g.font = '15px sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    for (const [, kind, x, y] of snap.o) {
      const room = map.rooms.findIndex((o) => x > o.x * 48 && x < (o.x + o.w) * 48 && y > o.y * 48 && y < (o.y + o.h) * 48);
      if (kind !== 'heart' && snap.seen.includes(room)) {
        g.fillText(PLACES[kind], (x / 48) * s, (y / 48) * s);
      }
    }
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
  let prepared = null;
  function resize() {
    ratio = Math.min(devicePixelRatio || 1, net.maxRatio);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    zoom = Math.max(0.66, Math.min(1.75, Math.sqrt(innerWidth * innerHeight) / 660));
    dark.width = Math.ceil(innerWidth / 4);
    dark.height = Math.ceil(innerHeight / 4);
    prepared = null;
  }
  addEventListener('resize', resize);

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

  const lastSwing = new Map();

  function drawHero(p, now) {
    const { id, x, y, hp, max, flags, orbs, revive } = p;
    const color = colorOf(id);
    if (hp <= 0) {
      ctx.save();
      ctx.translate(x, y);
      for (const [stroke, turn] of [['#ffffff40', 1], ['#7dffb0', revive]]) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.arc(0, 0, 32, -Math.PI / 2, -Math.PI / 2 + TAU * turn);
        ctx.stroke();
      }
      ctx.font = `32px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('👻', 0, Math.sin(now * 3) * 4);
      ctx.restore();
      label(`${nameOf(id)}: HILFE!`, x, y - 46, 13, '#ff8f8f');
      return;
    }
    if (flags & 32) {
      ctx.globalAlpha = 0.55;
      ctx.drawImage(art.glow('#ffb35a'), x - 46, y - 46, 92, 92);
      ctx.globalAlpha = 1;
    }
    for (const [flag, glow] of [[64, '#ff6a4a'], [128, '#ffd23a'], [256, '#ffe9a0']]) {
      if (flags & flag) {
        ctx.globalAlpha = 0.4 + Math.sin(now * 9) * 0.12;
        ctx.drawImage(art.glow(glow), x - 50, y - 52, 100, 100);
        ctx.globalAlpha = 1;
      }
    }
    p.hurt = Math.max(0, 1 - (now - (flashes.get(id) ?? -9)) * 5);
    p.swing = Math.max(0, 1 - (now - (lastSwing.get(id) ?? -9)) * 6);
    art.drawHero(ctx, p, kit.roster.get(id)?.kind ?? 'ritter', color, now);
    if (p.torch > 0) {
      const side = Math.cos(p.face) < 0 ? 1 : -1;
      ctx.fillStyle = '#6a4326';
      ctx.fillRect(x + side * 17 - 2, y - 12, 4, 18);
      art.flame(ctx, x + side * 17, y - 11, 5 + p.torch * 6, now);
    }
    if (flags & 8) {
      ctx.strokeStyle = '#bff0ff';
      ctx.fillStyle = '#8ae4ff26';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - 6, 31 + Math.sin(now * 4) * 1.5, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    if (flags & 1) {
      ctx.lineCap = 'round';
      for (const [width, alpha] of [[17, 0.25], [7, 0.9]]) {
        ctx.globalAlpha = alpha;
        ctx.strokeStyle = '#fff0c0';
        ctx.lineWidth = width;
        for (const turn of [0, TAU / 3, (TAU * 2) / 3]) {
          ctx.beginPath();
          ctx.arc(x, y, 88, now * 17 + turn, now * 17 + turn + 1.3);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    for (let i = 0; i < orbs; i++) {
      const angle = now * 3.2 + (i * TAU) / orbs;
      const ox = x + Math.cos(angle) * 74;
      const oy = y + Math.sin(angle) * 74;
      ctx.drawImage(art.glow('#c79bff'), ox - 24, oy - 24, 48, 48);
      ctx.beginPath();
      ctx.arc(ox, oy, 8, 0, TAU);
      art.ink(ctx, '#e6d0ff', 2);
    }
    if (p.pets) {
      art.shadow(ctx, x - 28, y + 17, 9);
      ctx.font = `${19 + p.pets * 3}px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('🐹', x - 28, y + 8 - (p.moving ? Math.abs(Math.sin(now * 14)) * 6 : 0));
    }
    const top = y - (flags & 16 ? 78 : 60);
    label(nameOf(id), x, top - 8, 12, color);
    ctx.fillStyle = '#000b';
    ctx.beginPath();
    ctx.roundRect(x - 23, top, 46, 7, 3);
    ctx.fill();
    ctx.fillStyle = hp / max < 0.35 ? '#ff5454' : '#5ae08a';
    ctx.fillRect(x - 21, top + 1.5, 42 * (hp / max), 4);
  }

  const seenAt = new Map();
  const monsterHits = new Map();

  function drawMonster(m, now, heroes) {
    const { id, type, x, y, hp, flags } = m;
    const target = heroes.reduce((best, p) => (Math.hypot(p.x - x, p.y - y) < Math.hypot(best.x - x, best.y - y) ? p : best), heroes[0]);
    if (!seenAt.has(id)) {
      seenAt.set(id, now);
    }
    const old = monsterHits.get(id);
    if (!old || old.hp > hp) {
      monsterHits.set(id, { hp, time: old ? now : -9 });
    } else {
      old.hp = hp;
    }
    m.hurt = Math.max(0, 1 - (now - monsterHits.get(id).time) * 7);
    m.age = now - seenAt.get(id);
    art.drawMonster(ctx, m, target ? Math.atan2(target.y - y, target.x - x) : 0, now);
    const r = MONSTERS[type][1] * (flags & 16 ? 1.5 : 1);
    if (flags & 8) {
      ctx.fillStyle = '#7dff5a';
      for (let i = 0; i < 2; i++) {
        ctx.beginPath();
        ctx.arc(x + Math.sin(now * 5 + id + i * 2) * r * 0.7, y - r - ((now * 30 + id * 7 + i * 9) % 18), 3.5, 0, TAU);
        ctx.fill();
      }
    }
    if (flags & 32 && kit.net.snaps.at(-1).g?.[0] === 'keys') {
      ctx.font = `22px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText('🔑', x, y - r * 2.4 + Math.sin(now * 4) * 3);
    }
    if (!BOSSES[type] && hp < 1 && type !== 'kiste' && type !== 'fass') {
      const w = r * 2.2;
      ctx.fillStyle = '#000b';
      ctx.fillRect(x - w / 2 - 1.5, y - r * 1.9 - 1.5, w + 3, 7);
      ctx.fillStyle = flags & 48 ? '#ffb02e' : '#ff5a6a';
      ctx.fillRect(x - w / 2, y - r * 1.9, w * Math.max(0, hp), 4);
    }
  }

  /** The boss gets a wide bar at the top of the screen. */
  function drawBossBar(monsters) {
    const boss = monsters.find((m) => BOSSES[m.type] && m.flags & 1);
    if (!boss) {
      return;
    }
    const w = Math.min(380, innerWidth * 0.62);
    const x = (innerWidth - w) / 2;
    const y = innerWidth < 700 ? 192 : 74;
    label(BOSSES[boss.type], innerWidth / 2, y - 13, 17, '#ffd0c0');
    ctx.fillStyle = '#000c';
    ctx.beginPath();
    ctx.roundRect(x - 3, y - 3, w + 6, 17, 8);
    ctx.fill();
    ctx.fillStyle = boss.flags & 64 ? '#ffe08a' : '#ff4a5a';
    ctx.beginPath();
    ctx.roundRect(x, y, Math.max(8, w * boss.hp), 11, 5);
    ctx.fill();
    // Here the next phase begins.
    ctx.fillStyle = '#000a';
    for (const share of [0.33, 0.66]) {
      ctx.fillRect(x + w * share - 1, y, 2.5, 11);
    }
    ctx.fillStyle = '#fff5';
    ctx.fillRect(x + 5, y + 2, Math.max(0, w * boss.hp - 10), 2.5);
  }

  function drawExit(snap, now) {
    const room = map.rooms.find((r) => r.kind === 'exit');
    const x = (room.x + room.w / 2) * map.tile;
    const y = (room.y + room.h / 2) * map.tile;
    ctx.beginPath();
    ctx.roundRect(x - 42, y - 36, 84, 72, 8);
    art.ink(ctx, '#3a261a', 4);
    if (snap.open) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = ['#9a8ac4', '#6c5e94', '#43385f', '#1c152c'][i];
        ctx.fillRect(x - 34 + i * 2, y - 29 + i * 14.5, 68 - i * 4, 14.5);
      }
      ctx.globalAlpha = 0.5 + Math.sin(now * 4) * 0.15;
      ctx.drawImage(art.glow('#5ae0b0'), x - 130, y - 130, 260, 260);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#5ae0b0';
      ctx.lineWidth = 4;
      ctx.setLineDash([16, 12]);
      ctx.lineDashOffset = -now * 30;
      ctx.beginPath();
      ctx.arc(x, y, 78, 0, TAU);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.fillStyle = '#96643c';
      ctx.fillRect(x - 35, y - 29, 70, 58);
      ctx.fillStyle = '#7a4f2e';
      ctx.fillRect(x - 12, y - 29, 3, 58);
      ctx.fillRect(x + 11, y - 29, 3, 58);
      ctx.fillStyle = '#5a5470';
      ctx.fillRect(x - 40, y - 15, 80, 8);
      ctx.fillRect(x - 40, y + 9, 80, 8);
      ctx.font = `24px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('🔒', x, y + 1);
    }
  }

  function drawPlaces(snap, now) {
    for (const [x, y, lit] of snap.d?.[1] ?? []) {
      art.drawBowl(ctx, x, y, lit, now);
    }
    for (const [x, y, lit] of snap.pl) {
      ctx.beginPath();
      ctx.roundRect(x - 26, y - 22 + (lit ? 3 : 0), 52, 44, 8);
      art.ink(ctx, lit ? '#8affc0' : '#8a86a0', 4);
      ctx.fillStyle = lit ? '#fff' : '#5a566e';
      ctx.beginPath();
      ctx.arc(x, y + (lit ? 3 : 0), 10, 0, TAU);
      ctx.fill();
    }
    for (const [id, kind, x, y] of snap.o) {
      const float = Math.sin(now * 3 + id) * 4;
      const color = { heart: '#ff6f8f', chest: '#ffd84a', gem: '#8ad8ff', well: '#7ac8ff', shop: '#ffd84a', altar: '#c77aff', bell: '#ffb04a', fackel: '#ff9a4a' }[kind];
      const small = kind === 'heart' || kind === 'fackel';
      const size = small ? 60 : 120;
      ctx.globalAlpha = 0.45 + Math.sin(now * 3 + id) * 0.12;
      ctx.drawImage(art.glow(color), x - size, y - size, size * 2, size * 2);
      ctx.globalAlpha = 1;
      art.shadow(ctx, x, y + 20, small ? 11 : 22);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (kind === 'shop') {
        // Market stall with a striped awning
        ctx.font = `36px ${EMOJI}`;
        ctx.fillStyle = '#fff';
        ctx.fillText('🦝', x, y - 12 + float * 0.4);
        ctx.beginPath();
        ctx.roundRect(x - 48, y + 4, 96, 24, 5);
        art.ink(ctx, '#a8693c');
        ctx.font = `17px ${EMOJI}`;
        ctx.fillText('🧃 🎴 🎲', x, y + 13);
        for (let i = 0; i < 6; i++) {
          ctx.beginPath();
          ctx.roundRect(x - 54 + i * 18, y - 56, 18, 22, [0, 0, 8, 8]);
          art.ink(ctx, i % 2 ? '#fff' : '#ff5a6a', 2);
        }
      } else {
        ctx.font = `${small ? 27 : 46}px ${EMOJI}`;
        ctx.fillStyle = '#fff';
        ctx.fillText(PLACES[kind], x, y + (kind === 'altar' || kind === 'well' ? 0 : float));
      }
      const text = { shop: 'Händler', altar: 'Wunschaltar', bell: 'Läuten: 3 Wellen, seltene Karte', well: 'Brunnen' }[kind];
      if (text) {
        label(text, x, y - 72, 13, color);
      }
    }
  }

  function drawLight(heroes, snap, now, torches) {
    const s = 0.25;
    const dim = map.quirk === 'dunkel';
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.globalCompositeOperation = 'source-over';
    dctx.globalAlpha = 1;
    dctx.clearRect(0, 0, dark.width, dark.height);
    dctx.fillStyle = dim ? '#040309fa' : '#0b0716cc';
    dctx.fillRect(0, 0, dark.width, dark.height);
    dctx.globalCompositeOperation = 'destination-out';
    const at = (x, y) => [((x - camera.x) * zoom + innerWidth / 2) * s, ((y - camera.y) * zoom + innerHeight / 2) * s];
    const hole = (x, y, r, power) => {
      const [px, py] = at(x, y);
      const pr = r * zoom * s;
      if (px > -pr && py > -pr && px < dark.width + pr && py < dark.height + pr) {
        dctx.globalAlpha = power;
        dctx.drawImage(art.glow('#000000'), px - pr, py - pr, pr * 2, pr * 2);
      }
    };
    for (const p of heroes) {
      // The same distances as `isLit` on the server
      const sight = dim ? 115 + 215 * Math.sqrt(p.torch) : 430;
      const reach = sight * (now < inkUntil ? 0.42 : 1) + Math.sin(now * 8 + p.id) * (dim && p.torch > 0 ? 9 : 4);
      hole(p.x, p.y, reach, 1);
      hole(p.x, p.y, reach * 0.75, 0.8);
    }
    const fires = (snap.d?.[1] ?? []).filter(([, , lit]) => lit);
    for (const [x, y] of fires) {
      hole(x, y, 270 + Math.sin(now * 10 + x) * 8, 1);
      hole(x, y, 180, 0.8);
    }
    for (const [tx, ty] of torches) {
      hole((tx + 0.5) * 48, (ty + 0.8) * 48, 230 + Math.sin(now * 11 + tx) * 8, now < inkUntil ? 0.4 : 0.85);
    }
    for (const shot of shots.values()) {
      hole(shot.x, shot.y, 90, 0.7);
    }
    for (const o of snap.o) {
      hole(o[2], o[3], dim ? 60 : 130, dim ? 0.6 : 0.85);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(dark, 0, 0, innerWidth, innerHeight);
    // Colored light on top of the darkness
    ctx.globalCompositeOperation = 'lighter';
    const shine = (x, y, r, color, power) => {
      const [px, py] = at(x, y).map((value) => value / s);
      const pr = r * zoom;
      ctx.globalAlpha = power;
      ctx.drawImage(art.glow(color), px - pr, py - pr, pr * 2, pr * 2);
    };
    const { light } = theme();
    for (const [tx, ty] of torches) {
      shine((tx + 0.5) * 48, (ty + 0.7) * 48, 150, light, 0.24 + Math.sin(now * 11 + tx) * 0.03);
    }
    for (const [x, y] of fires) {
      shine(x, y, 170, '#ff9a4a', 0.3 + Math.sin(now * 10 + x) * 0.04);
    }
    for (const p of dim ? heroes : []) {
      if (p.torch > 0 && p.hp > 0) {
        shine(p.x, p.y, 60 + 90 * p.torch, '#ff9a4a', 0.22);
      }
    }
    for (const shot of shots.values()) {
      shine(shot.x, shot.y, 46, shotColor(shot.kind), 0.5);
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  /** In the dark only the eyes of the monsters give them away. */
  function drawEyes(monsters, now) {
    for (const m of monsters) {
      if (m.flags & 1 && m.type !== 'nest' && Math.sin(now * 1.3 + m.id) > -0.96) {
        const r = MONSTERS[m.type][1];
        ctx.fillStyle = m.type === 'schatten' ? '#d06aff' : BOSSES[m.type] ? '#ff3a3a' : '#ffd84a';
        ctx.globalAlpha = 0.8;
        for (const side of [-1, 1]) {
          ctx.beginPath();
          ctx.arc((m.x + side * r * 0.35 - camera.x) * zoom + innerWidth / 2, (m.y - r * 0.4 - camera.y) * zoom + innerHeight / 2, Math.max(1.6, r * 0.12) * zoom, 0, TAU);
          ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  }

  /* Dust, spores, embers, fireflies or bubbles, depending on the region */
  const motes = Array.from({ length: 34 }, () => ({ x: Math.random(), y: Math.random(), z: 0.4 + Math.random() * 0.9, t: Math.random() * 9 }));
  function drawMotes(now, dt) {
    const { dust } = theme();
    const rise = map.biome === 4 || map.biome === 6 ? -0.05 : map.biome === 1 ? 0.045 : -0.008;
    ctx.fillStyle = dust;
    for (const mote of motes) {
      mote.y = (mote.y + rise * mote.z * dt + 1) % 1;
      const x = (((mote.x * innerWidth - camera.x * zoom * mote.z * 0.6 + Math.sin(now * 0.7 + mote.t) * 22) % innerWidth) + innerWidth) % innerWidth;
      const y = (((mote.y * innerHeight - camera.y * zoom * mote.z * 0.6) % innerHeight) + innerHeight) % innerHeight;
      ctx.globalAlpha = 0.2 + Math.sin(now * 1.6 + mote.t) * 0.16;
      ctx.beginPath();
      ctx.arc(x, y, (map.biome === 6 ? 2.4 : 1.3) + mote.z * 1.3, 0, TAU);
      if (map.biome === 6) {
        ctx.strokeStyle = dust;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  function drawStains() {
    for (const s of stains) {
      ctx.globalAlpha = 0.38;
      ctx.fillStyle = s.color;
      ctx.beginPath();
      for (const [dx, dy, r] of s.blobs) {
        ctx.moveTo(s.x + dx + r, s.y + dy);
        ctx.ellipse(s.x + dx, s.y + dy, r, r * 0.6, 0, 0, TAU);
      }
      ctx.fill();
    }
    ctx.globalAlpha = 1;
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
    age(slashes, 0.2, (s) => {
      const p = heroes.find((o) => o.id === s.id);
      if (p) {
        // Crescent that gets thinner towards the start of the swing
        const from = s.angle - 1.15;
        const to = from + 2.3 * Math.min(1, s.age * 2.4);
        ctx.globalAlpha = 1 - s.age;
        for (const [inner, color] of [[0.52, '#ffd98a'], [0.72, '#ffffff']]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, s.range, from, to);
          ctx.quadraticCurveTo(p.x + Math.cos((from + to) / 2) * s.range * inner, p.y + Math.sin((from + to) / 2) * s.range * inner, p.x + Math.cos(from) * s.range, p.y + Math.sin(from) * s.range);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }
    });
    age(rings, 0.42, (r) => {
      const size = r.r * (0.3 + 0.7 * Math.sqrt(r.age));
      ctx.globalAlpha = (1 - r.age) * 0.7;
      ctx.drawImage(art.glow(r.color), r.x - size, r.y - size, size * 2, size * 2);
      ctx.globalAlpha = 1 - r.age;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 10 * (1 - r.age) + 1;
      ctx.beginPath();
      ctx.arc(r.x, r.y, size, 0, TAU);
      ctx.stroke();
      ctx.globalAlpha = 1;
    });
    age(bolts, 0.2, (b) => {
      const [x0, y0] = b.points[0];
      const kinks = b.points.slice(1).map(([x, y]) => [x, y, (x0 + x) / 2 + (Math.random() - 0.5) * 38, (y0 + y) / 2 + (Math.random() - 0.5) * 38]);
      for (const [width, color] of [[11, '#6ab8ff55'], [3.5, '#f0faff']]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        for (const [x, y, kx, ky] of kinks) {
          ctx.moveTo(x0, y0);
          ctx.lineTo(kx, ky);
          ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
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
      const size = p.size * Math.min(1, p.life * 5);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.7, 0, TAU);
      ctx.fill();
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
      const color = z.friendly ? '#5ac8ff' : '#ff3a4a';
      ctx.fillStyle = `${color}30`;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.fill();
      ctx.fillStyle = `${color}66`;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r * z.age, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(z.x, z.y, z.r, 0, TAU);
      ctx.stroke();
      if (z.friendly) {
        ctx.beginPath();
        ctx.arc(z.x, z.y - (1 - z.age) * 420, 15, 0, TAU);
        art.ink(ctx, '#ff9a4a');
      }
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
      const color = shotColor(s.kind);
      if (s.kind === 'jaeger') {
        ctx.fillStyle = '#ffffff30';
        ctx.fillRect(-46, -1.5, 32, 3);
        ctx.beginPath();
        ctx.rect(-15, -2, 24, 4);
        art.ink(ctx, '#d8a066', 2);
        ctx.beginPath();
        ctx.moveTo(18, 0);
        ctx.lineTo(8, -5);
        ctx.lineTo(8, 5);
        ctx.closePath();
        art.ink(ctx, '#eaf1fb', 2);
        ctx.fillStyle = '#ff6a5a';
        ctx.fillRect(-18, -4.5, 7, 9);
      } else if (s.kind === 'wave') {
        ctx.fillStyle = '#fff3c8cc';
        ctx.beginPath();
        ctx.arc(-14, 0, 32, -0.95, 0.95);
        ctx.quadraticCurveTo(8, 0, -14 + Math.cos(0.95) * 32, -Math.sin(0.95) * 32);
        ctx.fill();
      } else if (s.kind === 'nut') {
        ctx.beginPath();
        ctx.ellipse(0, 0, 7, 5, 0, 0, TAU);
        art.ink(ctx, '#c98652', 2);
      } else {
        const r = s.kind === 'magier' ? 11 : s.kind === 'foe' ? 8 : 7;
        ctx.fillStyle = `${color}66`;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.lineTo(-r * 3.6, Math.sin(now * 40) * 3);
        ctx.lineTo(0, r);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, r, 0, TAU);
        art.ink(ctx, color, s.kind === 'foe' ? 2.5 : 0.1);
        ctx.fillStyle = '#fff';
        ctx.beginPath();
        ctx.arc(1.5, -1, r * 0.48, 0, TAU);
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
  /** Chooses the music for what is happening. It only looks at what all devices know, so all of them play the same. */
  function playMusic(time, now) {
    const snap = net.snaps.at(-1);
    if (!snap || net.clock === null) {
      return;
    }
    let scene = { song: score.CAMP, energy: 0, dark: false };
    if (snap.ph === 'run' && map) {
      const boss = snap.m.find(([, type, , , , flags]) => BOSSES[type] && flags & 1);
      if (snap.m.some(([, type, , , , flags]) => flags & 1 && type !== 'nest')) {
        fightUntil = now + 3;
      }
      const energy = boss ? (boss[4] > 0.66 ? 2 : boss[4] > 0.33 ? 3 : 4) : now < fightUntil ? 1 : 0;
      scene = { song: map.biome, energy, dark: Boolean(snap.d) };
    }
    music.update((time + net.clock) / 1000, scene);
  }

  function frame() {
    requestAnimationFrame(frame);
    const time = performance.now();
    const now = time / 1000;
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    if (net.pace(time)) {
      resize();
    }
    playMusic(time, now);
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
    const heroes = b.p.map((p, i) => {
      const q = before.get(p[0]) ?? p;
      const jump = Math.hypot(p[1] - q[1], p[2] - q[2]) > 150;
      const mine = p[0] === kit.myId && own.state;
      return {
        id: p[0], x: mine ? own.state.x : jump ? p[1] : mixIn(q[1], p[1], t), y: mine ? own.state.y : jump ? p[2] : mixIn(q[2], p[2], t),
        hp: p[5], max: p[6], flags: p[7] | (mine && own.state.dash > 0 ? 2 : 0), face: p[8], revive: p[11], orbs: p[12], pets: p[13], torch: b.d?.[0][i] ?? 0,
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
    if (!prepared) {
      prepared = map;
      art.setMap(map, zoom * ratio);
    }
    const reachX = innerWidth / 2 / zoom + 30;
    const reachY = innerHeight / 2 / zoom + 30;
    const area = [camera.x - reachX, camera.y - reachY, camera.x + reachX, camera.y + reachY];
    // On dark floors nobody has lit the lamps on the walls.
    const torches = map.quirk === 'dunkel' ? [] : map.torches.filter(([x, y]) => Math.abs(x * 48 - camera.x) < reachX + 120 && Math.abs(y * 48 - camera.y) < reachY + 120);
    art.drawFloor(ctx, ...area);
    drawStains();
    art.drawSpikes(ctx, ...area, (a.n + (b.n - a.n) * t) / 1000);
    torches.forEach((torch) => art.drawTorch(ctx, torch, now));
    drawExit(b, now);
    drawZones(dt);
    drawPlaces(b, now);
    const figures = [...monsters.map((m) => [m.y, () => drawMonster(m, now, heroes)]), ...heroes.map((p) => [p.y, () => drawHero(p, now)])];
    figures.sort((m, n) => m[0] - n[0]).forEach(([, draw]) => draw());
    drawShots(now, dt);
    drawEffects(dt, heroes);
    ctx.save();
    drawLight(heroes, b, now, torches);
    ctx.restore();
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (b.d) {
      drawEyes(monsters, now);
    }
    drawMotes(now, dt);
    drawBossBar(monsters);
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
