/**
 * Browser part of the digging game: tapping, the hole, the skill tree and all menus.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {Record<string, any>} TREE - All skills by id.
 * @param {(entry: any, level: number, discount: number) => number} skillCost - Price of the next level.
 */
export function runDig(createKit, TREE, skillCost) {
  const TAU = Math.PI * 2;
  /* Name, wall, block, block shadow, edge, things stuck in the ground, boss */
  const BIOMES = [
    ['Vorgarten', '#2c1a1c', '#a8623a', '#6b3524', '#7ed64a', '🥕🪱🥔🌷⚽', 'Gartenzwerg Günther'],
    ['Verlorene Socken', '#1c2140', '#6c7fd8', '#3b4796', '#f2b8d8', '🧦🧦🧤👕🔑', 'Der Sockenkönig'],
    ['Käseschicht', '#3a2408', '#ffc53d', '#c97a12', '#fff0a8', '🧀🐭🍕🥨🧀', 'Gouda der Große'],
    ['Kabelsalat', '#10262b', '#2f9c93', '#175a5c', '#ff7a5c', '🔌🎧📼💾🕹️', 'Die Kabelkrake'],
    ['Dino-Friedhof', '#2b2118', '#d8c39a', '#8f744c', '#fff6dc', '🦴🦕💀🥚🦖', 'T-Rex im Ruhestand'],
    ['Pudding', '#360f2b', '#ff7fae', '#c23a78', '#ffe0ec', '🍒🍓🍭🧁🍩', 'Wackel-Walter'],
    ['Steuerunterlagen', '#22262c', '#b9c2c9', '#6d7883', '#ff6b6b', '📎🧾📠🗂️🖇️', 'Das Finanzamt'],
    ['Atlantis', '#07253d', '#25a4d9', '#125a94', '#8ff5e2', '🐚🐙🔱🦀⚓', 'Käpt’n Kalamari'],
    ['Alien-Müllhalde', '#1b1036', '#8a5cf0', '#4c2ba3', '#a8ff5c', '👽🛸🍔🚀🪐', 'Zorp vom Müllplaneten'],
    ['Magma', '#2b0a08', '#f0532d', '#8f1d14', '#ffd23a', '🔥🌶️💎🌋🧯', 'Magma-Manfred'],
  ];
  const QUESTS = {
    taps: 'Schläge verteilen', weak: 'Schwachstellen treffen', crits: 'Kritisch treffen',
    blocks: 'Blöcke knacken', fever: 'Fieber auslösen', boss: 'Boss besiegen',
  };
  const ABILITIES = { dynamite: '🧨 Dynamit', cheer: '🎉 Anfeuern', swarm: '🐝 Schwarm' };
  const PLUS = ['crit', 'comboMax', 'drone'];
  const PLAIN = ['tap', 'comboMax', 'drone', 'dynamite', 'swarm', 'cheer', 'startLayer', 'startGold', 'auto', 'hold'];

  let state = null;
  let me = { gold: 0, cores: 0, tap: 1, hold: 0, comboMax: 20, discount: 0, abilities: {} };
  let meAt = 0;
  let levels = {};
  const net = {
    rtt: 0, wire: -1,
    reset() {
      state = null;
    },
    push(message) {
      net.wire = message.ack ? message.ack[2] : -1;
      applyState(message);
    },
  };
  const kit = createKit({
    net,
    room: 'tiefer',
    champion: '',
    // The number keeps two people with untouched names from sharing one save.
    names: ['Maulwurf', 'Baggerlady', 'Schaufler', 'Erdnuss', 'Grubengold', 'Wühlmaus', 'Stollen', 'Buddel']
      .map((name) => `${name} ${10 + Math.floor(Math.random() * 90)}`),
    onMessage(message) {
      if (message.t === 'me') {
        applyPersonal(message);
      }
    },
    onInfo: () => renderMenus(),
    onJoin() {
      $('game').hidden = false;
    },
  });
  const { $, colorOf, nameOf } = kit;
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const treeCanvas = $('treeStage');
  const tctx = treeCanvas.getContext('2d');
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

  Object.assign(kit.effects, {
    hit: (combo) => {
      kit.tone(130 + combo * 2 + Math.random() * 25, 55, 0.08, 'triangle', 0.4);
      kit.hiss('highpass', 2400, 900, 0.035, 0.1);
    },
    weak: () => [880, 1320].forEach((f, i) => kit.tone(f, f, 0.09, 'square', 0.08, i * 0.04)),
    crumble: (boss) => {
      kit.hiss('lowpass', boss ? 1800 : 1100, 70, boss ? 0.9 : 0.35, boss ? 0.9 : 0.45);
      kit.tone(boss ? 150 : 190, 35, boss ? 0.8 : 0.25, 'sine', 0.5);
    },
    buy: () => [784, 1175].forEach((f, i) => kit.tone(f, f * 1.02, 0.1, 'square', 0.07, i * 0.06)),
    fever: () => [330, 440, 554, 659, 880].forEach((f, i) => kit.tone(f, f * 1.5, 0.2, 'sawtooth', 0.07, i * 0.06)),
    boom: () => {
      kit.hiss('lowpass', 3000, 50, 1.1, 1);
      kit.tone(110, 25, 1, 'sine', 0.8);
    },
    boss: () => [98, 92, 87].forEach((f, i) => kit.tone(f, f, 0.3, 'sawtooth', 0.16, i * 0.22)),
    fail: () => [300, 240, 180].forEach((f, i) => kit.tone(f, f * 0.9, 0.2, 'square', 0.08, i * 0.16)),
  });

  /** Short German notation for the very large numbers of this game. */
  function short(value) {
    if (value < 1000) {
      return value < 10 && value % 1 > 0.05 ? value.toFixed(1).replace('.', ',') : String(Math.floor(value));
    }
    const names = ['', 'k', 'Mio', 'Mrd', 'Bio', 'Brd', 'Tri', 'Trd', 'Qua', 'Qrd', 'Qui', 'Qid'];
    let group = Math.floor(Math.log10(value) / 3);
    let head = value / 10 ** (group * 3);
    if (head >= 999.5) {
      head /= 1000;
      group++;
    }
    const digits = head < 10 ? 2 : head < 100 ? 1 : 0;
    const letters = group - names.length;
    const unit = names[group] ?? String.fromCharCode(97 + Math.floor(letters / 26), 97 + (letters % 26));
    return `${head.toFixed(digits).replace('.', ',')} ${unit}`;
  }

  /* ---------- State from the server ---------- */

  let blockKey = -1;
  let fallAt = -9;
  let shownHp = 1;
  let shownGold = 0;
  let shake = 0;
  let squash = 0;
  let hurt = 0;
  let beetleAt = 0;
  let lastFever = 0;
  const swings = new Map();
  const particles = [];
  const floats = [];
  const chunks = [];
  const caught = new Set();

  const biomeIndex = (layer) => Math.floor((layer - 1) / 10);
  const biomeOf = (layer) => BIOMES[biomeIndex(layer) % BIOMES.length];
  const isBoss = (layer) => layer % 10 === 0;

  function biomeName(layer) {
    const round = Math.floor(biomeIndex(layer) / BIOMES.length);
    return biomeOf(layer)[0] + (round > 0 ? ` ${round + 1}` : '');
  }

  function applyState(message) {
    const now = performance.now() / 1000;
    const first = !state;
    const old = state;
    state = message;
    state.at = now;
    if (message.b !== blockKey) {
      blockKey = message.b;
      fallAt = first ? -9 : now;
      shownHp = 1;
      if (isBoss(message.L) && !first) {
        kit.banner(biomeOf(message.L)[6], 'Boss! Alle draufhauen!');
        setTimeout(() => kit.banner('', ''), 1900);
        kit.play('boss');
      }
    }
    if (message.beetle && message.beetle[0] !== old?.beetle?.[0]) {
      beetleAt = now - message.beetle[1];
    }
    const g = geometry();
    for (const [id, taps, , , , , crits, critValue] of message.p) {
      if (taps > 0 && id !== kit.myId) {
        swings.set(id, now);
        burst(g.x + g.w * (0.15 + Math.random() * 0.7), g.y + g.h * (0.2 + Math.random() * 0.6), colorOf(id), 3, 120);
        squash = Math.max(squash, 0.4);
      }
      if (crits > 0 && id === kit.myId) {
        float(`${short(critValue)}!`, g.x + g.w * (0.3 + Math.random() * 0.4), g.y + g.h * 0.25, '#ffcf3a', 30);
        shake = Math.max(shake, 5);
      }
    }
    message.e.forEach((event) => handleEvent(event, g));
    if (message.fever >= 0 && lastFever < 0) {
      kit.banner('', '');
    }
    lastFever = message.fever;
    renderHud();
    if (first) {
      renderMenus();
    }
  }

  function handleEvent([type, a, b, c], g) {
    if (type === 'break') {
      shatter(a, b === 1, g);
      kit.play('crumble', b === 1);
      if (b === 1) {
        kit.vibrate([40, 40, 90]);
        shake = 16;
        kit.banner('Boss platt!', 'Fette Beute für alle');
        setTimeout(() => kit.banner('', ''), 1700);
      }
      for (const id of c) {
        if (id === kit.myId) {
          float('Goldklumpen!', g.x + g.w / 2, g.y - 90, '#ffcf3a', 26);
          kit.play('item');
        } else {
          kit.feed(`${nameOf(id)} findet einen Goldklumpen`);
        }
      }
    } else if (type === 'fever') {
      kit.banner('FIEBER!', `Alle graben ${short(state.feverPower)}-mal so stark`);
      setTimeout(() => kit.banner('', ''), 1500);
      kit.play('fever');
      kit.vibrate(60);
    } else if (type === 'use') {
      if (b === 'dynamite') {
        kit.play('boom');
        shake = 18;
        burst(g.x + g.w / 2, g.y + g.h * 0.4, '#ffcf3a', 60, 620);
        burst(g.x + g.w / 2, g.y + g.h * 0.4, '#ff5a2e', 50, 460);
      } else {
        kit.play('go');
      }
      if (a !== kit.myId || b === 'cheer') {
        kit.feed(`${nameOf(a)}: ${ABILITIES[b]}!`);
      }
    } else if (type === 'beetle') {
      kit.play('win');
      kit.feed(`${nameOf(a)} fängt den Goldkäfer. Gold für alle!`);
    } else if (type === 'quest') {
      kit.play('item');
      kit.feed(`Auftrag geschafft: ${QUESTS[a]}`);
    } else if (type === 'escape') {
      kit.banner('Boss entwischt!', 'Upgraden und noch mal versuchen');
      setTimeout(() => kit.banner('', ''), 2300);
      kit.play('fail');
    } else if (type === 'learn') {
      kit.feed(`${nameOf(a)} lernt ${TREE[b].name}!`);
    } else if (type === 'prestige') {
      kit.banner('Tief genug!', 'Ihr könnt jetzt durch den Erdkern');
      setTimeout(() => kit.banner('', ''), 3000);
      kit.play('win');
    } else if (type === 'reborn') {
      $('rebirth').hidden = true;
      kit.banner('Einmal durch!', 'Neues Loch, neue Kerne: ab in den Skilltree');
      setTimeout(() => kit.banner('', ''), 3500);
      kit.play('win');
      shake = 20;
    }
  }

  function applyPersonal(message) {
    if (message.levels) {
      levels = message.levels;
    }
    if (message.welcome) {
      const { gold, minutes, cores } = message.welcome;
      const time = minutes < 90 ? `${minutes} Minuten` : `${Math.round(minutes / 60)} Stunden`;
      if (cores) {
        kit.banner(`+${short(cores)} Kerne`, 'Die anderen haben ohne dich neu angefangen. Deine Skills wurden dafür in Kerne getauscht');
      } else {
        kit.banner(`+${short(gold)} Gold`, `Deine Drohnen haben ${time} weitergegraben`);
      }
      setTimeout(() => kit.banner('', ''), cores ? 7000 : 3500);
    }
    if (message.stats) {
      stats = message.stats;
      renderStats();
    }
    me = message;
    meAt = performance.now() / 1000;
    renderMenus();
  }

  /* ---------- Menus ---------- */

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  const bar = (node, value) => {
    node.style.transform = `scaleX(${Math.max(0, Math.min(1, value))})`;
  };
  const levelOf = (id) => levels[id] ?? 0;
  const isOpen = (entry) => entry.needs.length === 0 || entry.needs.some((need) => levelOf(need) > 0);
  const costOf = (entry, level = levelOf(entry.id)) => skillCost(entry, level, me.discount);
  const purse = (entry) => (entry.core ? me.cores : me.gold);
  const canBuy = (entry) => isOpen(entry) && levelOf(entry.id) < entry.max && costOf(entry) <= purse(entry);
  let quickId = '';

  function renderHud() {
    const { L, hp, max, boss, bossMax, fever, quest, goal, best, farm } = state;
    text($('layer'), isBoss(L) ? biomeOf(L)[6] : `${L}. ${biomeName(L)}`);
    text($('goal'), best >= goal ? `Rekord ${state.record}` : `Ziel: Schicht ${goal}`);
    text($('hp').lastElementChild, boss >= 0 ? `${short(Math.max(0, hp))}  ·  noch ${Math.ceil(boss)} s` : short(Math.max(0, hp)));
    $('hp').firstElementChild.style.filter = boss >= 0 && boss < bossMax * 0.3 ? 'brightness(1.5)' : '';
    bar($('hp').firstElementChild, hp / max);
    bar($('fever').firstElementChild, fever < 0 ? 1 : fever);
    text($('fever').lastElementChild, fever < 0 ? `Fieber: noch ${Math.ceil(-fever)} s` : 'Fieber');
    text($('quest'), quest ? `Auftrag: ${QUESTS[quest.type]} ${quest.have}/${quest.goal}` : '');
    $('bossButton').hidden = !farm;
    $('rebirthButton').hidden = best < goal;
  }

  function renderMenus() {
    if (!state) {
      return;
    }
    let next = null;
    let affordable = 0;
    for (const entry of Object.values(TREE)) {
      if (!isOpen(entry) || levelOf(entry.id) >= entry.max) {
        continue;
      }
      affordable += canBuy(entry) ? 1 : 0;
      if (!entry.core && (!next || costOf(entry) < costOf(next))) {
        next = entry;
      }
    }
    quickId = next?.id ?? '';
    if (next) {
      const [fill, name, price] = $('quick').children;
      text(name, `${next.icon} ${next.name}`);
      text(price, `Stufe ${levelOf(next.id) + 1} für ${short(costOf(next))}`);
      bar(fill, me.gold / costOf(next));
      $('quick').classList.toggle('ready', canBuy(next));
    }
    text($('treeButton').lastElementChild, affordable > 0 ? `${affordable} kaufbar` : 'weitersparen');
    $('coreCount').hidden = !(me.cores > 0 || state.record >= 60);
    text($('coreCount'), short(me.cores));
    const { votes = 0, needed = 1, players } = kit.info;
    text($('rebirthButton'), `Durch den Erdkern (${votes}/${needed})`);
    text($('rebirthText'), `Ihr fallt einmal durch die Erde und grabt auf der anderen Seite neu. Gold und normale Skills sind dann weg. `
      + `Dafür bekommt jeder ${state.cores} Kerne für die lila Skills im äußeren Ring, und die bleiben für immer. Je tiefer ihr seid, desto mehr Kerne gibt es. `
      + `Es braucht ${needed} von ${players.length} Stimmen.`);
    text($('voteButton'), players.find((p) => p.id === kit.myId)?.voted ? `Stimme zurücknehmen (${votes}/${needed})` : `Ich bin dabei (${votes}/${needed})`);
    renderAbilities();
    renderSheet();
  }

  function renderAbilities() {
    const known = Object.keys(ABILITIES).filter((key) => me.abilities[key]);
    const node = $('abilities');
    if (node.children.length !== known.length) {
      node.replaceChildren(...known.map((key) => {
        const button = kit.element('button', '');
        button.append(kit.element('i', ''), kit.element('span', ABILITIES[key]));
        button.dataset.key = key;
        button.addEventListener('click', () => {
          kit.send({ t: 'use', id: key });
          button.blur();
        });
        return button;
      }));
    }
    const passed = performance.now() / 1000 - meAt;
    for (const button of node.children) {
      const [left, total] = me.abilities[button.dataset.key] ?? [0, 1];
      bar(button.firstElementChild, (left - passed) / total);
    }
  }

  function buy(id, count) {
    if (canBuy(TREE[id])) {
      kit.send({ t: 'buy', id, n: count });
      kit.play('buy');
      kit.vibrate(12);
      return true;
    }
    return false;
  }

  $('quick').addEventListener('click', () => {
    if (quickId) {
      buy(quickId, 1);
    }
    $('quick').blur();
  });
  $('bossButton').addEventListener('click', () => {
    kit.send({ t: 'boss' });
    $('bossButton').blur();
  });
  $('rebirthButton').addEventListener('click', () => {
    $('rebirth').hidden = false;
  });
  $('rebirthClose').addEventListener('click', () => {
    $('rebirth').hidden = true;
  });
  $('voteButton').addEventListener('click', () => kit.send({ t: 'vote' }));

  /* ---------- Contribution statistics ---------- */

  let stats = [];
  let statsKey = 'run';

  function renderStats() {
    for (const button of $('statsTabs').children) {
      button.setAttribute('aria-pressed', button.dataset.key === statsKey);
    }
    const list = stats.map((entry) => ({ ...entry, values: entry[statsKey] })).sort((a, b) => b.values[0] - a.values[0]);
    const all = list.reduce((sum, entry) => sum + entry.values[0], 0) || 1;
    $('statsList').replaceChildren(...list.map(({ name, id, values }, i) => {
      const [share, hands, drones, damage, strongest, taps, weak, crits, beetles, gold] = values;
      const box = kit.element('div', '');
      box.className = `stat ${id ? '' : 'away'}`;
      const head = kit.element('header', `${i + 1}. ${name}`);
      head.append(kit.element('span', `${Math.round((share / all) * 100)} %`));
      const track = kit.element('div', '');
      track.className = 'bar';
      const fill = kit.element('i', '');
      fill.style.background = id ? colorOf(id) : '#8b7782';
      bar(fill, share / all);
      track.append(fill);
      const byHand = share > 0 ? Math.round((hands / (hands + drones || 1)) * 100) : 0;
      box.append(head, track,
        kit.element('p', `${short(share)} Blöcke geschafft, davon ${byHand} % von Hand und ${share > 0 ? 100 - byHand : 0} % mit Drohnen`),
        kit.element('p', `Schaden ${short(damage)}, stärkster Schlag ${short(strongest)}, Gold ${short(gold)}`),
        kit.element('p', `${short(taps)} Schläge, ${short(weak)} Schwachstellen, ${short(crits)} kritisch, ${short(beetles)} Käfer`));
      return box;
    }));
  }

  $('statsButton').addEventListener('click', () => {
    $('statsPanel').hidden = false;
    $('statsButton').blur();
    renderStats();
    kit.send({ t: 'stats' });
  });
  $('statsClose').addEventListener('click', () => {
    $('statsPanel').hidden = true;
  });
  for (const button of $('statsTabs').children) {
    button.addEventListener('click', () => {
      statsKey = button.dataset.key;
      renderStats();
    });
  }
  setInterval(() => {
    if (!$('statsPanel').hidden && kit.myId) {
      kit.send({ t: 'stats' });
    }
  }, 1000);

  /* ---------- Digging ---------- */

  let hits = 0;
  let weakHit = false;
  let combo = 0;
  let comboAt = 0;
  let weakSpot = { x: 0.5, y: 0.5, at: 0 };
  const fingers = new Map();

  function moveWeakSpot(now) {
    weakSpot = { x: 0.14 + Math.random() * 0.72, y: 0.2 + Math.random() * 0.6, at: now + 0.35 };
  }

  function beetlePosition(now) {
    const [id] = state.beetle;
    const age = now - beetleAt;
    const g = geometry();
    const way = id % 2 ? age / 9 : 1 - age / 9;
    return { x: innerWidth * (way * 1.2 - 0.1), y: g.y - 120 + Math.sin(age * 3 + id) * 34, way: id % 2 ? 1 : -1, age };
  }

  function strike(x, y, held = false) {
    const now = performance.now() / 1000;
    if (!kit.myId || !state) {
      return;
    }
    if (state.beetle && !caught.has(state.beetle[0])) {
      const beetle = beetlePosition(now);
      if (Math.hypot(beetle.x - x, beetle.y - y) < 48) {
        caught.add(state.beetle[0]);
        kit.send({ t: 'beetle', id: state.beetle[0] });
        burst(beetle.x, beetle.y, '#ffcf3a', 40, 380);
        return;
      }
    }
    const g = geometry();
    if (y < g.y - 130) {
      return;
    }
    const px = Math.max(g.x + 12, Math.min(g.x + g.w - 12, x));
    const py = Math.max(g.y + 10, Math.min(g.y + g.h - 10, y));
    const weak = !held && now > weakSpot.at && Math.hypot(g.x + weakSpot.x * g.w - x, g.y + weakSpot.y * g.h - y) < 40;
    hits++;
    combo = Math.min(me.comboMax, now - comboAt < 1.6 ? combo + 1 : 1);
    comboAt = now;
    swings.set(kit.myId, now);
    squash = 1;
    hurt = now;
    const [, , color, , edge] = biomeOf(state.L);
    burst(px, py, weak ? '#fff3a0' : color, weak ? 22 : 7, weak ? 340 : 210);
    burst(px, py, edge, 3, 170);
    float(short(me.tap * (weak ? me.weakMul : 1)), px, py - 14, weak ? '#fff3a0' : '#fff', weak ? 28 : 19);
    if (weak) {
      weakHit = true;
      moveWeakSpot(now);
      shake = Math.max(shake, 6);
      kit.play('weak');
      kit.vibrate(18);
    }
    kit.play('hit', combo);
  }

  function flushHits() {
    if (hits > 0 && kit.myId) {
      kit.send({ t: 'hit', n: Math.min(12, hits), w: weakHit });
    }
    hits = 0;
    weakHit = false;
  }

  canvas.addEventListener('pointerdown', (event) => {
    fingers.set(event.pointerId, { x: event.clientX, y: event.clientY, due: performance.now() / 1000 + 0.3 });
    strike(event.clientX, event.clientY);
    flushHits();
  });
  canvas.addEventListener('pointermove', (event) => {
    const finger = fingers.get(event.pointerId);
    if (finger) {
      finger.x = event.clientX;
      finger.y = event.clientY;
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => fingers.delete(event.pointerId));
  }
  addEventListener('blur', () => fingers.clear());
  addEventListener('keydown', (event) => {
    if (event.target === $('name') || !kit.myId || event.repeat) {
      return;
    }
    if (event.code === 'Space' && $('tree').hidden) {
      event.preventDefault();
      const g = geometry();
      strike(g.x + g.w * (0.3 + Math.random() * 0.4), g.y + g.h * (0.3 + Math.random() * 0.4));
      flushHits();
    } else if (event.code === 'KeyT' || (event.code === 'Escape' && !$('tree').hidden)) {
      showTree($('tree').hidden);
    }
  });

  // Regular traffic keeps the radio of phones awake and measures the network.
  setInterval(() => {
    if (kit.myId) {
      kit.send({ t: 'i', x: 0, y: 0, n: Math.round(performance.now()) });
    }
  }, 1000);

  /* ---------- Drawing the hole ---------- */

  function geometry() {
    const low = innerHeight < 560;
    const w = Math.min(low ? innerWidth * 0.3 : innerWidth - 44, 520);
    const y = low ? innerHeight * 0.5 : Math.max(330, innerHeight * 0.46);
    return { w, x: (innerWidth - w) / 2, y, h: Math.max(130, low ? innerHeight * 0.44 : innerHeight - y - 178) };
  }

  function burst(x, y, color, count, speed) {
    if (particles.length > 350) {
      return;
    }
    for (let i = 0; i < (kit.calm ? count / 3 : count); i++) {
      const angle = Math.random() * TAU;
      const v = speed * (0.3 + Math.random() * 0.8);
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.5, size: 3 + Math.random() * 6, color, life: 0.5 + Math.random() * 0.4, turn: Math.random() * 6 });
    }
  }

  function float(value, x, y, color, size) {
    if (floats.length > 24) {
      floats.shift();
    }
    floats.push({ value, x: x + (Math.random() - 0.5) * 24, y, color, size, age: 0 });
  }

  function shatter(layer, boss, g) {
    const [, , color, dark, edge] = biomeOf(layer);
    const columns = 6;
    for (let i = 0; i < columns * 4; i++) {
      const x = g.x + ((i % columns) + 0.5) * (g.w / columns);
      const y = g.y + (Math.floor(i / columns) + 0.5) * (g.h / 4);
      chunks.push({
        x, y, vx: (x - innerWidth / 2) * 2.2 + (Math.random() - 0.5) * 160, vy: -260 - Math.random() * 330, turn: Math.random() * 6, spin: (Math.random() - 0.5) * 11,
        size: (g.w / columns) * (0.4 + Math.random() * 0.35), color: Math.random() < 0.3 ? dark : i < columns ? edge : color, life: 1.1,
      });
    }
    if (boss) {
      burst(g.x + g.w / 2, g.y + g.h / 2, '#ffcf3a', 80, 700);
    }
  }

  const textures = new Map();

  /** Paints a layer once; afterwards it is only copied, which keeps slow phones fluid. */
  function textureOf(layer, serial, w, h) {
    const key = `${layer} ${serial} ${w} ${h}`;
    if (textures.has(key)) {
      return textures.get(key);
    }
    if (textures.size > 5) {
      textures.delete(textures.keys().next().value);
    }
    let seed = (layer * 7919 + serial * 104729) % 2147483647 || 1;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const [, , color, dark, edge, things] = biomeOf(layer);
    const scale = Math.min(2, devicePixelRatio || 1);
    const image = document.createElement('canvas');
    image.width = w * scale;
    image.height = h * scale;
    const g = image.getContext('2d');
    g.scale(scale, scale);
    const blend = g.createLinearGradient(0, 0, 0, h);
    blend.addColorStop(0, color);
    blend.addColorStop(1, dark);
    g.fillStyle = blend;
    g.fillRect(0, 0, w, h);
    const wave = (y, height, phase) => {
      g.beginPath();
      g.moveTo(0, y);
      for (let x = 0; x <= w + 12; x += 12) {
        g.lineTo(x, y + Math.sin(x / 38 + phase) * 7 + Math.sin(x / 17 + phase * 2) * 3);
      }
      g.lineTo(w + 12, y + height);
      g.lineTo(0, y + height);
      g.fill();
    };
    for (let i = 1; i < 5; i++) {
      g.fillStyle = i % 2 ? '#00000014' : '#ffffff12';
      wave((h / 5) * i, h / 7, random() * 9);
    }
    for (let i = 0; i < 26; i++) {
      const r = 3 + random() * 11;
      g.fillStyle = random() < 0.5 ? '#00000024' : '#ffffff1f';
      g.beginPath();
      g.ellipse(random() * w, 24 + random() * h, r, r * 0.7, random() * 3, 0, TAU);
      g.fill();
    }
    if (!isBoss(layer)) {
      const list = [...new Intl.Segmenter().segment(things)].map((part) => part.segment);
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      for (let i = 0; i < 7; i++) {
        g.save();
        g.translate(((i % 4) + 0.3 + random() * 0.5) * (w / 4), (i < 4 ? 0.36 : 0.76) * h + (random() - 0.5) * h * 0.16);
        g.rotate((random() - 0.5) * 1.8);
        g.font = `${26 + random() * 20}px ${EMOJI}`;
        g.fillStyle = '#000';
        g.fillText(list[Math.floor(random() * list.length)], 0, 0);
        g.restore();
      }
    }
    g.fillStyle = edge;
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(w, 0);
    for (let x = w; x >= -14; x -= 14) {
      g.quadraticCurveTo(x - 3, 25 + random() * 12, x - 14, 13);
    }
    g.fill();
    const cracks = Array.from({ length: 12 }, (_, i) => {
      let angle = (i / 12) * TAU + random() * 0.4;
      let x = 0.5 + (random() - 0.5) * 0.25;
      let y = 0.5 + (random() - 0.5) * 0.25;
      const line = [[x, y]];
      for (let s = 0; s < 6; s++) {
        angle += (random() - 0.5) * 1.1;
        x += Math.cos(angle) * 0.1;
        y += Math.sin(angle) * 0.13;
        line.push([Math.max(0, Math.min(1, x)), Math.max(0.06, Math.min(1, y))]);
      }
      return line;
    });
    const texture = { image, cracks };
    textures.set(key, texture);
    return texture;
  }

  function drawBackground(now, g, fall) {
    const [, wall, , , edge] = biomeOf(state.L);
    ctx.fillStyle = wall;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    const hot = state.fever < 0;
    const glow = ctx.createRadialGradient(innerWidth / 2, g.y - 60, 20, innerWidth / 2, g.y - 60, Math.max(300, innerHeight * 0.55));
    glow.addColorStop(0, hot ? `hsla(${(now * 160) % 360}, 95%, 60%, .6)` : `${edge}55`);
    glow.addColorStop(1, '#0000');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    if (hot && !kit.calm) {
      ctx.save();
      ctx.translate(innerWidth / 2, g.y - 60);
      ctx.rotate(now * 0.5);
      ctx.fillStyle = '#ffffff12';
      for (let i = 0; i < 10; i++) {
        ctx.rotate(TAU / 10);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(innerHeight, -innerHeight * 0.13);
        ctx.lineTo(innerHeight, innerHeight * 0.13);
        ctx.fill();
      }
      ctx.restore();
    }
    // Shaft walls scroll upwards while everybody falls.
    const step = 74;
    const scroll = (state.L * g.h - fall) % step;
    for (const side of [0, 1]) {
      const inner = side ? g.x + g.w : g.x;
      ctx.fillStyle = '#0000005c';
      ctx.beginPath();
      ctx.moveTo(side ? innerWidth : 0, -step);
      for (let y = -step; y < innerHeight + step * 2; y += step) {
        const bump = (side ? 1 : -1) * 4;
        ctx.quadraticCurveTo(inner + bump * 4, y - scroll + step / 2, inner + bump, y - scroll + step);
      }
      ctx.lineTo(side ? innerWidth : 0, innerHeight + step);
      ctx.fill();
    }
  }

  function drawBlock(layer, serial, g, top, front, now) {
    const h = Math.round(g.h);
    const w = Math.round(g.w);
    const { image, cracks } = textureOf(layer, serial, w, h);
    const press = front && !kit.calm ? squash : 0;
    ctx.save();
    ctx.translate(g.x + w / 2, top + h);
    ctx.scale(1 + press * 0.018, 1 - press * 0.03);
    ctx.translate(-w / 2, -h);
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h + 1, front ? 20 : 8);
    ctx.clip();
    ctx.drawImage(image, 0, 0, w, h);
    if (front) {
      if (isBoss(layer)) {
        drawFace(w, h, now);
      }
      const damage = (1 - shownHp) * cracks.length;
      ctx.lineJoin = 'round';
      for (const [color, width, shift] of [['#ffffff3a', 5, 2], ['#1a0a10', 4, 0]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        cracks.forEach((line, i) => {
          const part = Math.max(0, Math.min(1, damage - i * 0.85)) * (line.length - 1);
          if (part > 0) {
            ctx.moveTo(line[0][0] * w + shift, line[0][1] * h + shift);
            for (let s = 1; s <= Math.ceil(part); s++) {
              const share = Math.min(1, part - s + 1);
              ctx.lineTo((line[s - 1][0] + (line[s][0] - line[s - 1][0]) * share) * w + shift, (line[s - 1][1] + (line[s][1] - line[s - 1][1]) * share) * h + shift);
            }
          }
        });
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#00000073';
      ctx.fillRect(0, 0, w, h + 1);
    }
    ctx.restore();
  }

  function drawFace(w, h, now) {
    const size = Math.min(w, h * 1.5);
    const cx = w / 2;
    const cy = h * 0.44;
    const pain = now - hurt < 0.12;
    const angry = 1 - shownHp;
    for (const side of [-1, 1]) {
      const x = cx + side * size * 0.2;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(x, cy, size * 0.115, pain ? size * 0.03 : size * 0.125, 0, 0, TAU);
      ctx.fill();
      if (!pain) {
        const angle = Math.atan2(weakSpot.y * h - cy, weakSpot.x * w - x);
        ctx.fillStyle = '#1a0a10';
        ctx.beginPath();
        ctx.arc(x + Math.cos(angle) * size * 0.045, cy + Math.sin(angle) * size * 0.05, size * 0.052, 0, TAU);
        ctx.fill();
      }
      ctx.strokeStyle = '#1a0a10';
      ctx.lineCap = 'round';
      ctx.lineWidth = size * 0.045;
      ctx.beginPath();
      ctx.moveTo(x + side * size * 0.13, cy - size * (0.17 + angry * 0.03));
      ctx.lineTo(x - side * size * 0.1, cy - size * (0.13 - angry * 0.04));
      ctx.stroke();
    }
    const open = pain ? 0.11 : 0.055 + Math.sin(now * 4) * 0.012;
    ctx.fillStyle = '#1a0a10';
    ctx.beginPath();
    ctx.ellipse(cx, cy + size * 0.27, size * 0.17, size * open, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(cx + side * size * 0.1, cy + size * (0.275 - open * 0.8));
      ctx.lineTo(cx + side * size * 0.05, cy + size * (0.27 - open * 0.96));
      ctx.lineTo(cx + side * size * 0.07, cy + size * 0.275);
      ctx.fill();
    }
  }

  function drawMole(x, y, size, color, swing, name, now, seed) {
    const bob = Math.sin(now * 3 + seed) * size * 0.02;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.fillStyle = '#00000040';
    ctx.beginPath();
    ctx.ellipse(0, 2 - bob, size * 0.42, size * 0.09, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#5b4351';
    ctx.beginPath();
    ctx.roundRect(-size * 0.33, -size * 0.78, size * 0.66, size * 0.78, size * 0.32);
    ctx.fill();
    ctx.fillStyle = '#8b6b78';
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.2, size * 0.2, size * 0.2, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#fff';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * size * 0.13, -size * 0.52, size * 0.075, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#1a0a10';
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(side * size * 0.13 + size * 0.02, -size * 0.5, size * 0.038, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#ff9db5';
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.4, size * 0.09, size * 0.065, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -size * 0.64, size * 0.34, Math.PI, TAU);
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-size * 0.41, -size * 0.67, size * 0.82, size * 0.085, size * 0.04);
    ctx.fill();
    ctx.fillStyle = '#fff8c4';
    ctx.beginPath();
    ctx.arc(0, -size * 0.78, size * 0.085, 0, TAU);
    ctx.fill();
    // Pickaxe: up at rest, down right after a hit.
    ctx.translate(size * 0.3, -size * 0.28);
    ctx.rotate(0.25 + Math.max(0, 1 - (now - swing) / 0.16) * 1.5);
    ctx.strokeStyle = '#b97b45';
    ctx.lineWidth = size * 0.075;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, size * 0.08);
    ctx.lineTo(0, -size * 0.52);
    ctx.stroke();
    ctx.strokeStyle = '#dfe6ee';
    ctx.lineWidth = size * 0.09;
    ctx.beginPath();
    ctx.arc(0, -size * 0.24, size * 0.3, -Math.PI * 0.78, -Math.PI * 0.22);
    ctx.stroke();
    ctx.restore();
    if (name) {
      ctx.font = `700 ${Math.max(10, Math.min(13, size * 0.2))}px Bahnschrift, 'Segoe UI', Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 3;
      ctx.strokeStyle = '#140b12';
      ctx.strokeText(name, x, y - size * 1.12);
      ctx.fillStyle = color;
      ctx.fillText(name, x, y - size * 1.12);
    }
  }

  function drawTeam(now, g) {
    const list = state.p;
    const size = Math.min(72, (g.w / list.length) * 0.92, g.y * 0.24);
    let drones = 0;
    list.forEach(([id, , , , swarm, count], i) => {
      const x = g.x + ((i + 0.5) / list.length) * g.w;
      const color = colorOf(id);
      drawMole(x, g.y + 5, size, color, swings.get(id) ?? -9, size > 34 ? nameOf(id) : '', now, id);
      for (let d = 0; d < count && drones < 26; d++, drones++) {
        const speed = swarm ? 4.5 : 1.2;
        const angle = now * speed + id * 1.7 + (d * TAU) / count;
        const dx = x + Math.cos(angle) * (size * 0.75 + (d % 3) * 13);
        const dy = g.y - size * 1.42 - (d % 3) * 17 + Math.sin(angle) * 12;
        if (Math.sin(now * (swarm ? 26 : 9) + d * 2.1 + id) > 0.55) {
          ctx.strokeStyle = color;
          ctx.globalAlpha = 0.75;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(dx, dy + 5);
          ctx.lineTo(dx + Math.sin(d * 5 + now) * 30, g.y + 20 + ((d * 37) % 70));
          ctx.stroke();
          ctx.globalAlpha = 1;
        }
        ctx.fillStyle = '#e9e4ee';
        ctx.fillRect(dx - 9, dy - 8, 18, 2);
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.roundRect(dx - 6, dy - 6, 12, 10, 4);
        ctx.fill();
        ctx.fillStyle = '#140b12';
        ctx.fillRect(dx - 3, dy - 3, 6, 3);
      }
    });
  }

  function drawWeakSpot(now, g) {
    if (now < weakSpot.at) {
      return;
    }
    const x = g.x + weakSpot.x * g.w;
    const y = g.y + weakSpot.y * g.h;
    const size = 21 + Math.sin(now * 7) * 3;
    ctx.strokeStyle = '#fff3a0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(x, y, size + 8, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#ffdf4a';
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const r = i % 2 ? size * 0.55 : size;
      const angle = (i / 16) * TAU + now;
      ctx.lineTo(x + Math.cos(angle) * r, y + Math.sin(angle) * r);
    }
    ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.arc(x, y, size * 0.35, 0, TAU);
    ctx.fill();
  }

  function drawBeetle(now) {
    if (!state.beetle || caught.has(state.beetle[0])) {
      return;
    }
    const { x, y, way, age } = beetlePosition(now);
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#ffcf3a33';
    ctx.beginPath();
    ctx.arc(0, 0, 38 + Math.sin(age * 8) * 5, 0, TAU);
    ctx.fill();
    ctx.scale(way, 1);
    ctx.fillStyle = '#fff9';
    ctx.beginPath();
    ctx.ellipse(-6, -17, 9, 17 * Math.abs(Math.sin(age * 30)) + 3, -0.5, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#7a3f08';
    ctx.beginPath();
    ctx.arc(17, 0, 9, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#ffcf3a';
    ctx.beginPath();
    ctx.ellipse(0, 0, 21, 15, 0, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#c9780c';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-20, -1);
    ctx.lineTo(12, -1);
    ctx.stroke();
    ctx.restore();
  }

  function drawEffects(dt) {
    for (const list of [chunks, particles]) {
      for (let i = list.length - 1; i >= 0; i--) {
        const p = list[i];
        p.life -= dt;
        if (p.life <= 0) {
          list.splice(i, 1);
          continue;
        }
        p.vy += 1500 * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.turn += (p.spin ?? 6) * dt;
        const size = p.size * Math.min(1, p.life * 3);
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.turn);
        ctx.fillStyle = p.color;
        ctx.fillRect(-size / 2, -size / 2, size, size * 0.8);
        ctx.restore();
      }
    }
    ctx.textAlign = 'center';
    ctx.lineJoin = 'round';
    for (let i = floats.length - 1; i >= 0; i--) {
      const f = floats[i];
      f.age += dt;
      if (f.age > 0.8) {
        floats.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (0.8 - f.age) * 4);
      ctx.font = `900 ${f.size * Math.min(1, 0.6 + f.age * 6)}px 'Arial Black', Roboto, sans-serif`;
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#140b12';
      ctx.strokeText(f.value, f.x, f.y - f.age * 80);
      ctx.fillStyle = f.color;
      ctx.fillText(f.value, f.x, f.y - f.age * 80);
    }
    ctx.globalAlpha = 1;
  }

  function drawCombo(g) {
    const now = performance.now() / 1000;
    if (combo < 5 || now - comboAt > 1.6) {
      return;
    }
    ctx.font = "900 20px 'Arial Black', Roboto, sans-serif";
    ctx.textAlign = 'right';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#140b12';
    ctx.fillStyle = combo >= me.comboMax ? '#ffcf3a' : '#fff';
    const label = combo >= me.comboMax ? `Kombo ${combo} MAX` : `Kombo ${combo}`;
    ctx.strokeText(label, g.x + g.w - 10, g.y + g.h - 12);
    ctx.fillText(label, g.x + g.w - 10, g.y + g.h - 12);
  }

  /* ---------- Skill tree ---------- */

  const view = { x: 0, y: 0, zoom: 0.8 };
  const treeFingers = new Map();
  let selected = 'f1';
  let travel = 0;
  let pinch = 0;

  function showTree(open) {
    $('tree').hidden = !open;
    fingers.clear();
    treeFingers.clear();
    if (open) {
      if (quickId) {
        select(quickId);
      }
      renderMenus();
    }
  }

  function select(id) {
    selected = id;
    renderSheet();
  }

  function effect(entry, level) {
    if (level === 0) {
      return entry.times ? '×1' : '0';
    }
    if (entry.times) {
      const value = entry.value ** level;
      return `×${value < 100 ? value.toFixed(2).replace(/\.?0+$/, '').replace('.', ',') : short(value)}`;
    }
    const value = entry.value * level;
    const number = String(Math.round(value * 100) / 100).replace('.', ',');
    const sign = PLUS.includes(entry.stat) ? '+' : '';
    if (PLAIN.includes(entry.stat)) {
      return sign + number;
    }
    if (['bossTime', 'feverTime'].includes(entry.stat)) {
      return `${number} s`;
    }
    return `${sign}${Math.round(value * 100)} %`;
  }

  function renderSheet() {
    if ($('tree').hidden) {
      return;
    }
    const entry = TREE[selected];
    const level = levelOf(selected);
    const full = level >= entry.max;
    text($('treeWallet'), `${short(me.gold)} Gold${me.cores > 0 || state?.record >= 60 ? `, ${short(me.cores)} Kerne` : ''}`);
    text($('sheetName'), `${entry.icon} ${entry.name}`);
    text($('sheetLevel'), `${entry.group}, Stufe ${level}${entry.max < 9999 ? `/${entry.max}` : ''}`);
    let line = entry.text.replace('{v}', effect(entry, Math.max(1, level)));
    if (level > 0 && !full && entry.text.includes('{v}')) {
      line += ` (nächste Stufe: ${effect(entry, level + 1)})`;
    }
    text($('sheetText'), `${line}.`);
    const unit = entry.core ? 'Kerne' : 'Gold';
    const label = full ? 'Fertig ausgebaut'
      : isOpen(entry) ? `${short(costOf(entry))} ${unit}`
        : `Erst ${entry.needs.map((need) => TREE[need].name).join(' oder ')}`;
    text($('buyOne'), label);
    $('buyOne').disabled = !canBuy(entry);
    $('buyMany').hidden = entry.max === 1;
    $('buyMany').disabled = !canBuy(entry);
  }

  function zoomAt(x, y, factor) {
    const zoom = Math.max(0.2, Math.min(1.6, view.zoom * factor));
    const cx = x - innerWidth / 2;
    const cy = y - innerHeight * 0.42;
    view.x += cx / view.zoom - cx / zoom;
    view.y += cy / view.zoom - cy / zoom;
    view.zoom = zoom;
  }

  const spread = () => {
    const [a, b] = [...treeFingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  treeCanvas.addEventListener('pointerdown', (event) => {
    treeCanvas.setPointerCapture(event.pointerId);
    treeFingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (treeFingers.size === 1) {
      travel = 0;
    } else {
      travel = 99;
      pinch = spread();
    }
  });
  treeCanvas.addEventListener('pointermove', (event) => {
    const finger = treeFingers.get(event.pointerId);
    if (!finger) {
      return;
    }
    const dx = event.clientX - finger.x;
    const dy = event.clientY - finger.y;
    travel += Math.abs(dx) + Math.abs(dy);
    finger.x = event.clientX;
    finger.y = event.clientY;
    view.x = Math.max(-1300, Math.min(1300, view.x - dx / view.zoom / treeFingers.size));
    view.y = Math.max(-1300, Math.min(1300, view.y - dy / view.zoom / treeFingers.size));
    if (treeFingers.size === 2) {
      const [a, b] = [...treeFingers.values()];
      zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, spread() / pinch);
      pinch = spread();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    treeCanvas.addEventListener(type, (event) => {
      if (treeFingers.delete(event.pointerId) && type === 'pointerup' && travel < 12) {
        const x = (event.clientX - innerWidth / 2) / view.zoom + view.x;
        const y = (event.clientY - innerHeight * 0.42) / view.zoom + view.y;
        const nearest = Object.values(TREE).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
        if (Math.hypot(nearest.x - x, nearest.y - y) < Math.max(52, 30 / view.zoom)) {
          select(nearest.id);
        }
      }
    });
  }
  treeCanvas.addEventListener('wheel', (event) => zoomAt(event.clientX, event.clientY, Math.exp(-event.deltaY * 0.0012)), { passive: true });
  $('treeButton').addEventListener('click', () => {
    $('treeButton').blur();
    showTree(true);
  });
  $('treeClose').addEventListener('click', () => showTree(false));
  $('buyOne').addEventListener('click', () => buy(selected, 1));
  $('buyMany').addEventListener('click', () => buy(selected, 10));

  function drawTree(now) {
    const c = tctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.scale(ratio, ratio);
    c.fillStyle = '#0d0813';
    c.fillRect(0, 0, innerWidth, innerHeight);
    c.translate(innerWidth / 2, innerHeight * 0.42);
    c.scale(view.zoom, view.zoom);
    c.translate(-view.x, -view.y);
    for (const [angle, color] of [[-90, '#ff5a5a'], [0, '#45b4ff'], [90, '#ffcf3a'], [180, '#8df04a']]) {
      const a = (angle * Math.PI) / 180;
      const x = Math.cos(a) * 520;
      const y = Math.sin(a) * 520;
      const glow = c.createRadialGradient(x, y, 0, x, y, 520);
      glow.addColorStop(0, `${color}2e`);
      glow.addColorStop(1, `${color}00`);
      c.fillStyle = glow;
      c.fillRect(x - 520, y - 520, 1040, 1040);
    }
    c.lineCap = 'round';
    for (const entry of Object.values(TREE)) {
      const roots = entry.needs.length > 0 ? entry.needs.map((need) => TREE[need]) : entry.core ? [] : [{ x: 0, y: 0, id: '' }];
      for (const from of roots) {
        const active = from.id === '' || levelOf(from.id) > 0;
        c.strokeStyle = active ? entry.color : '#3a2c42';
        c.globalAlpha = active && levelOf(entry.id) === 0 ? 0.5 : 1;
        c.lineWidth = active ? 7 : 4;
        c.beginPath();
        c.moveTo(from.x, from.y);
        c.lineTo(entry.x, entry.y);
        c.stroke();
      }
    }
    c.globalAlpha = 1;
    c.fillStyle = '#24121d';
    c.beginPath();
    c.arc(0, 0, 58, 0, TAU);
    c.fill();
    c.strokeStyle = '#ffb02e';
    c.lineWidth = 6;
    c.stroke();
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = `54px ${EMOJI}`;
    c.fillStyle = '#fff';
    c.fillText('⛏️', 0, 4);
    const reachX = innerWidth / 2 / view.zoom + 70;
    const reachY = innerHeight * 0.6 / view.zoom + 70;
    for (const entry of Object.values(TREE)) {
      if (Math.abs(entry.x - view.x) > reachX || Math.abs(entry.y - view.y) > reachY) {
        continue;
      }
      const level = levelOf(entry.id);
      const open = isOpen(entry);
      const radius = entry.big ? 47 : 36;
      if (canBuy(entry)) {
        c.fillStyle = `${entry.color}40`;
        c.beginPath();
        c.arc(entry.x, entry.y, radius + 11 + Math.sin(now * 5) * 4, 0, TAU);
        c.fill();
      }
      c.fillStyle = level > 0 ? '#3d2435' : '#1c121f';
      c.beginPath();
      c.arc(entry.x, entry.y, radius, 0, TAU);
      c.fill();
      c.lineWidth = 6;
      c.strokeStyle = '#4b3a50';
      c.stroke();
      if (level > 0) {
        c.strokeStyle = entry.color;
        c.beginPath();
        c.arc(entry.x, entry.y, radius, -Math.PI / 2, -Math.PI / 2 + TAU * Math.min(1, level / Math.min(entry.max, 50)));
        c.stroke();
      }
      c.globalAlpha = open ? 1 : 0.45;
      c.font = `${radius * 0.95}px ${EMOJI}`;
      c.fillStyle = '#fff';
      c.fillText(entry.icon, entry.x, entry.y + 2);
      c.globalAlpha = 1;
      if (view.zoom > 0.45 && open) {
        c.font = "700 15px Bahnschrift, 'Segoe UI', Roboto, sans-serif";
        c.fillStyle = level >= entry.max ? entry.color : '#fff6e9';
        c.fillText(level >= entry.max ? 'MAX' : level > 0 ? `Stufe ${level}` : entry.name, entry.x, entry.y + radius + 18);
      }
      if (entry.id === selected) {
        c.strokeStyle = '#fff';
        c.lineWidth = 3;
        c.beginPath();
        c.arc(entry.x, entry.y, radius + 9, 0, TAU);
        c.stroke();
      }
    }
  }

  /* ---------- Main loop ---------- */

  let ratio = 1;
  function resize() {
    ratio = Math.min(2, devicePixelRatio || 1);
    for (const node of [canvas, treeCanvas]) {
      node.width = innerWidth * ratio;
      node.height = innerHeight * ratio;
    }
    textures.clear();
  }
  addEventListener('resize', resize);
  resize();

  let last = performance.now() / 1000;
  let lastMenu = 0;
  function frame() {
    requestAnimationFrame(frame);
    const now = performance.now() / 1000;
    const dt = Math.min(0.05, now - last);
    last = now;
    if (!state) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.fillStyle = '#2c1a1c';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      return;
    }
    shownGold += (me.gold - shownGold) * Math.min(1, dt * 9);
    text($('gold'), short(Math.abs(me.gold - shownGold) < 1 ? me.gold : shownGold));
    shownHp += (Math.max(0, state.hp / state.max) - shownHp) * Math.min(1, dt * 14);
    if (me.hold > 0) {
      for (const finger of fingers.values()) {
        if (now > finger.due) {
          finger.due = Math.max(now - 0.1, finger.due) + 1 / me.hold;
          strike(finger.x, finger.y, true);
        }
      }
      flushHits();
    }
    if (now - lastMenu > 0.25) {
      lastMenu = now;
      renderMenus();
    }
    if (!$('tree').hidden) {
      drawTree(now);
      return;
    }
    const g = geometry();
    shake *= Math.exp(-dt * 9);
    squash *= Math.exp(-dt * 16);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!kit.calm) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    // The team drops one block height; ease-in makes it feel like falling.
    const progress = Math.min(1, (now - fallAt) / 0.32);
    const fall = (1 - progress * progress) * g.h;
    drawBackground(now, g, fall);
    const next = state.farm ? state.L : state.L + 1;
    for (let i = 2; i >= 0; i--) {
      const top = g.y + g.h * i + fall;
      if (top < innerHeight) {
        drawBlock(i === 0 ? state.L : next + i - 1, state.b + i, g, top, i === 0, now);
      }
    }
    if (progress >= 1) {
      drawWeakSpot(now, g);
    }
    drawTeam(now, g);
    drawBeetle(now);
    drawEffects(dt);
    drawCombo(g);
  }
  frame();
}
