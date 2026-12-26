/**
 * Browser part of the airship game: the four stations, the ship and the harbor.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {(kit: any, options: any) => any} createStats - Window with the contributions of everybody.
 * @param {{UPGRADES: any, PERKS: any, ROUTES: any}} rules - Texts and prices shared with the server.
 */
export function runSky(createKit, createStats, { UPGRADES, PERKS, ROUTES }) {
  const TAU = Math.PI * 2;
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const FONT = "Bahnschrift, 'Segoe UI', Roboto, sans-serif";
  const STATIONS = { ofen: ['🔥', 'Ofen'], angel: ['🎣', 'Angeln'], werk: ['🔧', 'Reparieren'], kanone: ['💣', 'Kanone'] };
  const ENEMIES = { bird: ['🐦', 9, 'Möwe'], meteor: ['☄️', 9, 'Meteorit'], pirate: ['🏴‍☠️', 8, 'Pirat'], boss: ['👾', 1e9, 'Endgegner'] };
  const BOSSES = ['🐙', '🐲', '🌝'];
  const TOOLS = ['🔨', '🔩', '🩹', '🪣'];
  const LOOT = [['🔩', 1, 50], ['⚙️', 2, 27], ['📺', 3, 11], ['💣', 4, 12]];
  const SKIES = [['#ffb58a', '#ff7f7a'], ['#ff8f7a', '#a54b8c'], ['#7a4b9c', '#3b2a78'], ['#33276e', '#141034']];

  let state = null;
  let stateAt = 0;
  let station = 'ofen';
  let lastPhase = '';
  let shake = 0;
  let bannerTimer = 0;
  const particles = [];
  const notes = [];
  const dying = [];

  const net = {
    rtt: 0, wire: -1,
    reset() {
      state = null;
    },
    push(message) {
      net.wire = message.ack ? message.ack[2] : -1;
      state = message;
      stateAt = performance.now() / 1000;
      message.e.forEach(handleEvent);
      renderHud();
    },
  };
  const kit = createKit({
    net,
    room: 'hoeher',
    champion: '',
    names: ['Käpt’n Rost', 'Schraubi', 'Heißluft-Heidi', 'Propella', 'Zeppelina', 'Bruchpilot', 'Wolke 7', 'Ballonius'],
    onMessage: (message) => stats.onMessage(message),
    onInfo: () => renderInfo(),
    onJoin() {
      $('game').hidden = false;
      renderInfo();
    },
  });
  const { $, colorOf, nameOf } = kit;
  const stats = createStats(kit, {
    title: 'Wer schuftet hier eigentlich?', periods: ['Diese Reise', 'Reise davor', 'Gesamt'],
    metrics: [[0, 'Schaden'], [2, 'Heizen'], [3, 'Schrott'], [4, 'Reparatur']],
    describe: ([damage, kills, heat, scrap, repair, leaks, done], format) => [
      `Kanone: ${format(damage)} Schaden, ${format(kills)} Gegner abgeschossen`,
      `Ofen: ${format(heat)} Grad, Angel: ${format(scrap)} Schrott`,
      `Werkbank: ${format(repair)} Rumpf, ${format(leaks)} Lecks geflickt. Handgriffe: ${format(done)}`,
    ],
  });
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  Object.assign(kit.effects, {
    good: () => [523, 784].forEach((f, i) => kit.tone(f, f, 0.1, 'triangle', 0.25, i * 0.05)),
    great: () => [659, 988, 1319].forEach((f, i) => kit.tone(f, f, 0.11, 'triangle', 0.25, i * 0.05)),
    bad: () => kit.tone(170, 90, 0.2, 'sawtooth', 0.14),
    clank: () => {
      kit.tone(900, 700, 0.07, 'square', 0.08);
      kit.hiss('bandpass', 2600, 1800, 0.05, 0.25);
    },
    shot: () => {
      kit.hiss('lowpass', 1500, 120, 0.18, 0.5);
      kit.tone(190, 50, 0.15, 'sine', 0.5);
    },
    hurt: () => {
      kit.hiss('lowpass', 900, 60, 0.45, 0.7);
      kit.tone(95, 35, 0.4, 'sine', 0.5);
    },
    alarm: () => [0, 0.16, 0.32].forEach((d) => kit.tone(740, 560, 0.13, 'square', 0.09, d)),
  });

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  const mine = () => kit.info.players.find((p) => p.id === kit.myId);
  const level = (id) => kit.info.up?.[id] ?? 0;
  const tiredness = () => state?.p.find((p) => p[0] === kit.myId)?.[2] ?? [0, 0, 0, 0];

  function announce(head, sub, time = 2200) {
    kit.banner(head, sub);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => kit.banner('', ''), time);
  }

  function handleEvent([type, a, b]) {
    const g = geometry();
    if (type === 'hurt') {
      shake = Math.min(22, 7 + a);
      kit.play('hurt');
      kit.vibrate(70);
      note(`−${a}`, g.shipX, g.shipY, '#ff6b6b', 28);
      burst(g.shipX, g.shipY, '#ff8f5a', 18, 260);
    } else if (type === 'leak') {
      kit.play('alarm');
    } else if (type === 'fix') {
      note(b ? 'Geflickt!' : 'Poliert', spotOf(a).x, spotOf(a).y - 34, '#5ae0b0', 16);
    } else if (type === 'shot' || type === 'turret') {
      const target = state.enemies.find((e) => e[0] === (type === 'shot' ? b : a));
      if (target && a !== kit.myId) {
        const spot = enemySpot(target, g);
        shots.push({ x0: type === 'shot' ? spotOf(a).x : g.shipX, y0: g.shipY, x1: spot.x, y1: spot.y, age: 0 });
      }
    } else if (type === 'kill') {
      dying.push({ id: a, type: b, age: 0 });
      if (b === 'boss') {
        announce('Endgegner erledigt!', 'Jetzt schnell weiter');
        kit.play('win');
        shake = 18;
      }
    } else if (type === 'shield') {
      kit.feed('Der Seifenblasenschild hat gehalten');
    } else if (type === 'told') {
      announce('', a, 3200);
      kit.play('go');
    } else if (type === 'leg') {
      announce(ROUTES[a][1], ROUTES[a][2], 2600);
      kit.play('go');
    } else if (type === 'arrive') {
      announce('Hafen erreicht!', `${a} Schrott Belohnung`);
      kit.play('win');
    } else if (type === 'saved') {
      announce('Notfallschirm!', 'Das war knapp. Einen zweiten gibt es nicht', 3200);
    } else if (type === 'crash' || type === 'won') {
      kit.play(type === 'won' ? 'win' : 'hurt');
      shake = 20;
    } else if (type === 'buy') {
      kit.play('item');
      kit.feed(`${nameOf(a)} kauft ${b === 'flick' ? 'einen Flicken' : UPGRADES[b][1]}`);
    } else if (type === 'perk') {
      kit.feed(`Für immer: ${PERKS[a][1]}`);
    }
  }

  /* ---------- HUD, harbor and events ---------- */

  const scale = (node, value) => {
    node.style.transform = `scaleX(${Math.max(0, Math.min(1, value))})`;
  };

  function renderHud() {
    const { hull, max, heat, scrap, go, event } = state;
    text($('scrap'), `🔩 ${scrap}`);
    text($('legText'), `Etappe ${Math.min(kit.info.leg + 1, 12)}/12${kit.info.tier ? `, Reise ${kit.info.tier + 1}` : ''}`);
    scale($('hull').firstElementChild, hull / max);
    $('hull').classList.toggle('low', hull < max * 0.35);
    text($('hull').lastElementChild, `Rumpf ${Math.ceil(hull)}/${max}`);
    scale($('heat').firstElementChild, heat / 100);
    text($('heat').lastElementChild, heat < 25 ? 'Hitze: zu kalt!' : `Hitze ${Math.round(heat)}`);
    scale($('way').firstElementChild, go / 100);
    const tired = tiredness();
    [...$('tabs').children].forEach((button, i) => {
      scale(button.querySelector('i'), 1 - tired[i] / 100);
      button.querySelector('i').style.background = tired[i] > 50 ? '#ff5454' : '#5ae0b0';
      const count = { ofen: heat < 35 ? '!' : '', angel: '', werk: state.leaks.length || '', kanone: state.enemies.length || '' }[button.dataset.id];
      const badge = button.querySelector('b');
      badge.hidden = count === '';
      text(badge, String(count));
    });
    if (event) {
      scale($('eventCard').lastElementChild.firstElementChild, event[1] / event[2]);
    }
    const timer = $('dockTimer');
    if (timer) {
      text(timer, `${Math.ceil(state.left)} s`);
    }
    if (!state.event !== $('eventCard').hidden) {
      renderEvent();
    }
  }

  function renderEvent() {
    const kind = state?.event?.[0];
    $('eventCard').hidden = !kind;
    if (!kind) {
      return;
    }
    const { dilemma } = kit.info;
    text($('eventCard').firstElementChild, kind === 'grip' ? 'Turbulenzen! Alle festhalten!' : dilemma?.[0] ?? '');
    const labels = kind === 'grip' ? ['FESTHALTEN'] : dilemma?.slice(1) ?? [];
    const vote = mine()?.vote ?? null;
    $('eventButtons').replaceChildren(...labels.map((label, i) => {
      const votes = kit.info.players.filter((p) => p.vote === i).length;
      const button = kit.element('button', votes > 0 && kind !== 'grip' ? `${label} (${votes})` : label);
      button.className = vote === i ? 'mine' : '';
      button.addEventListener('click', () => {
        kit.send(kind === 'grip' ? { t: 'grip' } : { t: 'vote', n: i });
        button.className = 'mine';
        kit.vibrate(20);
      });
      return button;
    }));
  }

  function card(icon, name, sub, right, onClick, className = '') {
    const button = kit.element('button', '');
    button.className = `card ${className}`;
    const middle = kit.element('span', name);
    middle.append(kit.element('small', sub));
    button.append(kit.element('span', icon), middle, kit.element('b', right));
    button.addEventListener('click', onClick);
    button.disabled = !onClick;
    return button;
  }

  function votersOf(index) {
    return kit.info.players.filter((p) => p.vote === index).map((p) => p.name).join(', ');
  }

  function renderInfo() {
    if (!kit.myId) {
      return;
    }
    const { phase, offers, choices, leg, won, tier, perks } = kit.info;
    station = mine()?.station ?? station;
    for (const button of $('tabs').children) {
      button.setAttribute('aria-pressed', button.dataset.id === station);
      const others = kit.info.players.filter((p) => p.station === button.dataset.id).length;
      text(button.querySelector('small'), STATIONS[button.dataset.id][1] + (kit.info.players.length > 1 && others ? ` ${others}` : ''));
    }
    renderEvent();
    const sheet = $('dock');
    sheet.hidden = phase === 'fly';
    if (phase === 'fly') {
      lastPhase = phase;
      return;
    }
    const scroll = lastPhase === phase ? sheet.scrollTop : 0;
    lastPhase = phase;
    const parts = [];
    const vote = mine()?.vote ?? null;
    const scrap = state?.scrap ?? 0;
    if (phase === 'dock') {
      const head = kit.element('h2', leg === 0 ? 'Bereit zum Abheben' : `Hafen ${leg} von 11`);
      head.className = 'big';
      const time = kit.element('b', '');
      time.id = 'dockTimer';
      const intro = kit.element('p', leg === 0
        ? 'Haltet den Ofen heiß, angelt Schrott, flickt Lecks und schießt Gegner ab. Die Kasse gehört allen. Weiter in ' : 'Alles zahlt ihr aus der gemeinsamen Kasse, also sprecht euch ab. Weiter in ');
      intro.append(time);
      parts.push(head, intro, kit.element('h3', `Werkstatt: ihr habt ${scrap} Schrott`));
      for (const [id, price] of offers) {
        const [icon, name, sub, max] = UPGRADES[id];
        const now = level(id);
        parts.push(card(icon, name + (max > 1 ? ` ${now + 1}/${max}` : ''), sub, `🔩 ${price}`, price <= scrap ? () => kit.send({ t: 'buy', id }) : null));
      }
      const flick = kit.info.route === 'basar' && leg > 0 ? 5 : 7;
      const damaged = state && state.hull < state.max;
      parts.push(card('🧵', 'Rumpf flicken', damaged ? `25 Punkte, jetzt ${Math.ceil(state.hull)}/${state.max}` : 'Alles heil', `🔩 ${flick}`, damaged && scrap >= flick ? () => kit.send({ t: 'buy', id: 'flick' }) : null));
      parts.push(kit.element('h3', 'Wohin als Nächstes? Die Mehrheit entscheidet'));
      choices.forEach((id, i) => {
        const [icon, name, sub, danger] = ROUTES[id];
        parts.push(card(icon, name, votersOf(i) || sub, '⚠️'.repeat(danger), () => kit.send({ t: 'vote', n: i }), `${vote === i ? 'mine' : ''} ${danger === 3 ? 'danger' : ''}`));
      });
      const ready = kit.info.players.filter((p) => p.ready).length;
      const button = kit.element('button', mine()?.ready ? `Warte auf die anderen (${ready}/${kit.info.players.length})` : `Abflug! (${ready}/${kit.info.players.length} bereit)`);
      button.id = 'readyButton';
      button.className = mine()?.ready ? 'mine' : '';
      button.addEventListener('click', () => kit.send({ t: 'ready' }));
      parts.push(button);
    } else {
      const head = kit.element('h2', won ? 'Ihr seid auf dem Mond!' : `Abgestürzt in Etappe ${leg + 1}`);
      head.className = 'big';
      const time = kit.element('b', '');
      time.id = 'dockTimer';
      const intro = kit.element('p', won ? `Unfassbar. Reise ${tier + 1} wird etwas schwieriger. Neustart in ` : 'Aus den Trümmern baut ihr ein neues Schiff. Neustart in ');
      intro.append(time);
      parts.push(head, intro, ...kit.info.awards.map((line) => kit.element('p', line)));
      if (choices.length > 0) {
        parts.push(kit.element('h3', 'Sucht euch ein Andenken aus, es bleibt für immer'));
        choices.forEach((id, i) => {
          const [icon, name, sub] = PERKS[id];
          parts.push(card(icon, name, votersOf(i) || sub, '', () => kit.send({ t: 'vote', n: i }), vote === i ? 'mine' : ''));
        });
      } else {
        parts.push(kit.element('p', 'Ab 3 geschafften Etappen gibt es ein Andenken, das für immer bleibt.'));
      }
    }
    const owned = (list, source) => Object.entries(source ?? {}).map(([id, n]) => `${list[id][0]} ${list[id][1]}${n > 1 ? ` ${n}` : ''}`).join(', ');
    if (Object.keys(kit.info.up ?? {}).length > 0) {
      parts.push(kit.element('h3', 'An Bord'), kit.element('p', owned(UPGRADES, kit.info.up)));
    }
    if (Object.keys(perks ?? {}).length > 0) {
      parts.push(kit.element('h3', 'Andenken'), kit.element('p', owned(PERKS, perks)));
    }
    const counters = card('📊', 'Statistik', 'Wer hat wie viel Schaden gemacht, geheizt und geflickt?', '', stats.open);
    parts.splice(kit.info.phase === 'dock' ? parts.length : 2, 0, counters);
    sheet.replaceChildren(...parts);
    sheet.scrollTop = scroll;
    if (state) {
      renderHud();
    }
  }

  for (const [id, [icon, label]] of Object.entries(STATIONS)) {
    const button = kit.element('button', icon);
    button.append(kit.element('small', label), kit.element('b', ''), kit.element('i', ''));
    button.dataset.id = id;
    button.addEventListener('click', () => switchTo(id));
    $('tabs').append(button);
  }

  function switchTo(id) {
    station = id;
    kit.send({ t: 'station', id });
    for (const button of $('tabs').children) {
      button.setAttribute('aria-pressed', button.dataset.id === id);
      button.blur();
    }
  }

  // Regular traffic keeps the radio of phones awake and measures the network.
  setInterval(() => {
    if (kit.myId) {
      kit.send({ t: 'i', x: 0, y: 0, n: Math.round(performance.now()) });
    }
  }, 1000);

  /* ---------- Stations ---------- */

  const oven = { angle: 0, direction: 1, zone: 0.5, streak: 0, wait: 0, flash: 0, good: 0 };
  const rod = { items: [], next: 0, hook: null };
  const bench = { plan: [], done: 0, wait: 0, wrong: 0 };
  const gun = { wait: 0, aim: null };
  const shots = [];
  const time = () => performance.now() / 1000;

  function newPlan() {
    bench.plan = Array.from({ length: 4 - level('plan') }, () => Math.floor(Math.random() * 4));
    bench.done = 0;
  }
  newPlan();

  const zoneSize = () => 0.085 * (1 + level('zone') * 0.3);

  function tapOven(now) {
    if (now < oven.wait) {
      return;
    }
    const miss = Math.abs(oven.angle - oven.zone);
    const quality = miss < zoneSize() * 0.4 ? 2 : miss < zoneSize() ? 1 : 0;
    const g = geometry();
    oven.wait = now + 0.42;
    oven.flash = now;
    oven.good = quality;
    oven.streak = quality ? oven.streak + 1 : 0;
    kit.send({ t: 'work', q: quality });
    kit.play(['bad', 'good', 'great'][quality]);
    note(['Daneben', 'Gut!', 'Perfekt!'][quality], g.x + g.w / 2, g.y + g.h * 0.76, ['#ff8a8a', '#fff', '#ffd84a'][quality], 25);
    if (quality) {
      kit.vibrate(15);
      burst(g.x + g.w / 2, g.y + g.h * 0.72, '#ffb02e', quality * 10, 240);
      oven.zone = 0.12 + Math.random() * 0.76;
    }
  }

  function tapRod(x, y, now, g) {
    if (rod.hook) {
      return;
    }
    const radius = 40 * (1 + level('magnet') * 0.3);
    const item = rod.items.filter((i) => Math.hypot(i.x - x, i.y - y) < radius).sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y))[0];
    rod.hook = { x: item?.x ?? x, y: item?.y ?? y, from: now, item };
    if (item) {
      item.caught = true;
      const [, value] = LOOT[item.kind];
      const bomb = value === 4 && !level('zange');
      kit.send({ t: 'work', q: value });
      kit.play(bomb ? 'bad' : 'clank');
      note(bomb ? 'Bombe!' : ['', 'Schraube', 'Zahnrad', 'Fernseher!', 'Entschärft'][value], item.x, item.y - 24, bomb ? '#ff6b6b' : '#ffd84a', 17);
      burst(item.x, item.y, bomb ? '#ff5a3a' : '#cfd6e4', bomb ? 26 : 8, bomb ? 330 : 160);
    } else {
      kit.play('tick');
    }
    if (g && !item) {
      rod.hook.from = now - 0.06;
    }
  }

  function tapBench(x, y, now, g) {
    if (now < bench.wait) {
      return;
    }
    const index = toolSpots(g).findIndex((s) => Math.abs(s.x - x) < s.size * 0.56 && Math.abs(s.y - y) < s.size * 0.56);
    if (index < 0) {
      return;
    }
    if (bench.plan[bench.done] !== index) {
      bench.done = 0;
      bench.wrong = now;
      bench.wait = now + 0.35;
      kit.play('bad');
      return;
    }
    bench.done++;
    kit.play('clank');
    kit.vibrate(10);
    burst(x, y, '#ffd84a', 6, 160);
    if (bench.done >= bench.plan.length) {
      kit.send({ t: 'work', q: 1 });
      kit.play('great');
      note(state.leaks.length > 0 ? 'Geflickt!' : 'Schiff poliert', g.x + g.w / 2, g.y + g.h * 0.3, '#5ae0b0', 25);
      newPlan();
      bench.wait = now + 0.3;
    }
  }

  function tapGun(x, y, now, g) {
    if (now < gun.wait) {
      return;
    }
    const target = state.enemies.map((e) => ({ e, spot: enemySpot(e, g) }))
      .filter(({ spot }) => Math.hypot(spot.x - x, spot.y - y) < Math.max(36, spot.size * 0.75))
      .sort((a, b) => Math.hypot(a.spot.x - x, a.spot.y - y) - Math.hypot(b.spot.x - x, b.spot.y - y))[0];
    gun.wait = now + 0.5 * 0.8 ** level('lader');
    gun.aim = { x, y, at: now };
    kit.play('shot');
    shake = Math.max(shake, 3);
    shots.push({ x0: g.x + g.w / 2, y0: g.y + g.h - 34, x1: target?.spot.x ?? x, y1: target?.spot.y ?? y, age: 0 });
    if (target) {
      kit.send({ t: 'work', id: target.e[0] });
      kit.vibrate(12);
      burst(target.spot.x, target.spot.y, '#ffd84a', 12, 240);
    }
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (!kit.myId || !state || kit.info.phase !== 'fly') {
      return;
    }
    const g = geometry();
    const now = time();
    const { clientX: x, clientY: y } = event;
    if (station === 'kanone') {
      tapGun(x, y, now, g);
    } else if (y > g.y) {
      if (station === 'ofen') {
        tapOven(now);
      } else if (station === 'angel') {
        tapRod(x, y, now, g);
      } else {
        tapBench(x, y, now, g);
      }
    }
  });
  addEventListener('keydown', (event) => {
    if (event.target === $('name') || !kit.myId || event.repeat) {
      return;
    }
    const index = '1234'.indexOf(event.key);
    if (index >= 0) {
      switchTo(Object.keys(STATIONS)[index]);
    } else if (event.code === 'Space' && station === 'ofen' && kit.info.phase === 'fly') {
      event.preventDefault();
      tapOven(time());
    }
  });

  /* ---------- Drawing ---------- */

  function geometry() {
    const low = innerHeight < 560;
    const w = Math.min(innerWidth, 720);
    const top = low ? 60 : 118;
    const tabs = low ? 66 : 82;
    const y = low ? innerHeight * 0.42 : top + (innerHeight - top - tabs) * 0.46;
    return { x: (innerWidth - w) / 2, w, y, h: innerHeight - tabs - y, top, shipX: innerWidth / 2, shipY: y - (y - top) * 0.2, room: y - top };
  }

  function burst(x, y, color, count, speed) {
    for (let i = 0; i < count && particles.length < 260; i++) {
      const angle = Math.random() * TAU;
      const v = speed * (0.3 + Math.random());
      particles.push({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v - speed * 0.3, color, size: 3 + Math.random() * 5, life: 0.4 + Math.random() * 0.4 });
    }
  }

  function note(value, x, y, color, size) {
    notes.push({ value, x, y, color, size, age: 0 });
  }

  function emoji(icon, x, y, size) {
    ctx.font = `${size}px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';
    ctx.fillText(icon, x, y);
  }

  function label(value, x, y, size, color = '#fff', weight = 700) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#1d1638';
    ctx.strokeText(value, x, y);
    ctx.fillStyle = color;
    ctx.fillText(value, x, y);
  }

  function mix(a, b, t) {
    const part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
    return `rgb(${[0, 1, 2].map((i) => Math.round(part(a, i) + (part(b, i) - part(a, i)) * t)).join(',')})`;
  }

  /** Enemies fly from the edge towards the ship; the gunner sees them all over the lower half. */
  function enemySpot([id, type, , , age, lane], g) {
    const live = age + (time() - stateAt);
    const arrival = ENEMIES[type][1];
    const share = type === 'boss' ? 0.35 : Math.min(1, live / arrival);
    const wobble = Math.sin(time() * 2.2 + id) * 12;
    if (station === 'kanone' && kit.info.phase === 'fly') {
      const size = type === 'boss' ? Math.min(150, g.h * 0.42) : { bird: 40, meteor: 52, pirate: 60 }[type] * (0.75 + share * 0.5);
      const side = lane - 0.5;
      return { x: g.x + g.w / 2 + side * g.w * (0.86 - share * 0.3) + wobble, y: type === 'boss' ? g.y + g.h * 0.32 : g.y + 30 + share * (g.h - 130) + wobble * 0.4, size, share };
    }
    const left = id % 2 ? -1 : 1;
    const start = innerWidth * 0.5 + 30;
    return {
      x: g.shipX + left * (type === 'boss' ? Math.min(150, innerWidth * 0.33) : 60 + (1 - share) * start), y: g.shipY - g.room * (0.15 + lane * 0.4) + wobble,
      size: type === 'boss' ? 84 : 30, share,
    };
  }

  function spotOf(id) {
    const g = geometry();
    const p = kit.info.players.find((o) => o.id === id);
    const place = Object.keys(STATIONS).indexOf(p?.station ?? 'ofen');
    const same = kit.info.players.filter((o) => o.station === p?.station);
    return { x: g.shipX + (place - 1.5) * 44 + (same.indexOf(p) - (same.length - 1) / 2) * Math.min(18, 40 / same.length), y: g.shipY + 4 };
  }

  const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.618) % 1, y: (i * 0.377) % 1, s: 1 + (i % 3) }));
  const clouds = Array.from({ length: 9 }, (_, i) => ({ x: (i * 0.37) % 1, y: (i * 0.23) % 1, s: 0.6 + ((i * 7) % 10) / 12 }));

  function drawSky(now, g) {
    const height = ((kit.info.leg ?? 0) + (state?.go ?? 0) / 100) / 12;
    const at = Math.min(2.999, height * 3);
    const i = Math.floor(at);
    const sky = ctx.createLinearGradient(0, 0, 0, g.y);
    sky.addColorStop(0, mix(SKIES[i][1], SKIES[i + 1][1], at - i));
    sky.addColorStop(1, mix(SKIES[i][0], SKIES[i + 1][0], at - i));
    ctx.fillStyle = sky;
    ctx.fillRect(-30, -30, innerWidth + 60, innerHeight + 60);
    const speed = 0.35 + (state?.heat ?? 40) / 100;
    if (height > 0.4) {
      ctx.fillStyle = `rgba(255, 246, 220, ${Math.min(0.9, (height - 0.4) * 2)})`;
      for (const s of stars) {
        ctx.fillRect(s.x * innerWidth, ((s.y + now * 0.008 * speed) % 1) * g.y, s.s, s.s);
      }
      const size = 26 + height * 70;
      ctx.beginPath();
      ctx.arc(innerWidth * 0.82, g.top + 20 + (1 - height) * 60, size, 0, TAU);
      ctx.fillStyle = '#fff2c9';
      ctx.fill();
      ctx.fillStyle = '#e8d29a';
      for (const [x, y, r] of [[-0.3, -0.2, 0.2], [0.25, 0.25, 0.26], [0.2, -0.4, 0.13]]) {
        ctx.beginPath();
        ctx.arc(innerWidth * 0.82 + x * size, g.top + 20 + (1 - height) * 60 + y * size, r * size, 0, TAU);
        ctx.fill();
      }
    }
    const stormy = kit.info.phase === 'fly' && kit.info.route === 'sturm';
    ctx.fillStyle = stormy ? '#3d3557aa' : `rgba(255, 244, 236, ${Math.max(0.1, 0.55 - height * 0.5)})`;
    for (const c of clouds) {
      const x = c.x * innerWidth * 1.2 - 40;
      const y = ((c.y + now * 0.05 * speed * c.s) % 1.2 - 0.1) * g.y;
      const r = 26 * c.s;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.arc(x + r * 1.1, y - r * 0.35, r * 1.2, 0, TAU);
      ctx.arc(x + r * 2.3, y, r * 0.95, 0, TAU);
      ctx.fill();
    }
    if (stormy && !kit.calm && Math.sin(now * 1.7) * Math.sin(now * 5.3) > 0.88) {
      ctx.fillStyle = '#fff6';
      ctx.fillRect(0, 0, innerWidth, g.y);
    }
  }

  function drawShip(now, g) {
    const size = Math.min(1.15, g.room / 235);
    const x = g.shipX;
    const y = g.shipY + Math.sin(now * 1.3) * 5;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(Math.sin(now * 0.9) * 0.025);
    // Patchwork balloon
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, -112, 128, 62, 0, 0, TAU);
    ctx.clip();
    const patches = ['#ff6f61', '#ffd166', '#4ecdc4', '#ff9f5a', '#c77dff', '#5ab8ff', '#f7a1c4'];
    for (let i = 0; i < 7; i++) {
      ctx.fillStyle = patches[i];
      ctx.fillRect(-128 + i * 37, -176, 38, 130);
      ctx.fillStyle = patches[(i + 3) % 7];
      ctx.fillRect(-122 + i * 37, -150 + ((i * 29) % 60), 25, 22);
      ctx.strokeStyle = '#fff9';
      ctx.setLineDash([4, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-122 + i * 37, -150 + ((i * 29) % 60), 25, 22);
      ctx.setLineDash([]);
    }
    ctx.fillStyle = '#ffffff2e';
    ctx.beginPath();
    ctx.ellipse(-26, -146, 88, 20, -0.08, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#1d163838';
    ctx.beginPath();
    ctx.ellipse(0, -66, 128, 30, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#4a2f2a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    for (const side of [-1, -0.4, 0.4, 1]) {
      ctx.moveTo(side * 100, -72);
      ctx.lineTo(side * 92, 4);
    }
    ctx.stroke();
    // Propeller speed shows the heat
    ctx.save();
    ctx.translate(122, 22);
    ctx.scale(Math.cos(now * (4 + (state?.heat ?? 0) * 0.25)), 1);
    ctx.fillStyle = '#e9e4ee';
    ctx.beginPath();
    ctx.ellipse(0, -14, 5, 17, 0, 0, TAU);
    ctx.ellipse(0, 14, 5, 17, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.restore();

    for (const p of kit.info.players) {
      drawCrew(p, now, y - g.shipY, size);
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.rotate(Math.sin(now * 0.9) * 0.025);
    ctx.fillStyle = '#9a5b3c';
    ctx.beginPath();
    ctx.moveTo(-116, 0);
    ctx.lineTo(116, 0);
    ctx.quadraticCurveTo(104, 46, 62, 50);
    ctx.lineTo(-62, 50);
    ctx.quadraticCurveTo(-104, 46, -116, 0);
    ctx.fill();
    ctx.strokeStyle = '#6b3a28';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-110, 16);
    ctx.lineTo(110, 16);
    ctx.moveTo(-96, 33);
    ctx.lineTo(96, 33);
    ctx.stroke();
    ctx.fillStyle = '#c98652';
    ctx.fillRect(-120, -5, 240, 9);
    for (const [i, icon] of [[-66, '🔥'], [-22, '🎣'], [22, '🔧'], [66, '💣']]) {
      emoji(icon, i, 26, 18);
    }
    for (const [, lx, fire] of state?.leaks ?? []) {
      const px = -98 + lx * 196;
      emoji(fire ? '🔥' : '💨', px, (fire ? -8 : 40) + Math.sin(now * 9 + px) * 3, 26 + Math.sin(now * 7 + px) * 3);
    }
    ctx.restore();
    if (state?.shield > 0) {
      ctx.strokeStyle = `rgba(160, 225, 255, ${0.5 + Math.sin(now * 3) * 0.2})`;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.ellipse(x, y - 50 * size, 150 * size, 125 * size, 0, 0, TAU);
      ctx.stroke();
    }
  }

  function drawCrew(p, now, lift, size) {
    const spot = spotOf(p.id);
    const active = state?.p.find((o) => o[0] === p.id)?.[1];
    const x = geometry().shipX + (spot.x - geometry().shipX) * size;
    const jump = active ? Math.abs(Math.sin(now * 9 + p.id)) * 6 : 0;
    const y = spot.y + lift - jump - 4;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    ctx.fillStyle = colorOf(p.id);
    ctx.beginPath();
    ctx.roundRect(-11, -32, 22, 40, 10);
    ctx.fill();
    ctx.fillStyle = '#ffe0c2';
    ctx.beginPath();
    ctx.arc(0, -26, 9, 0, TAU);
    ctx.fill();
    // Pilot goggles
    ctx.fillStyle = '#4a2f2a';
    ctx.fillRect(-10, -31, 20, 7);
    ctx.fillStyle = '#9fe8ff';
    ctx.beginPath();
    ctx.arc(-4.5, -27.500, 3.600, 0, TAU);
    ctx.arc(4.5, -27.500, 3.600, 0, TAU);
    ctx.fill();
    ctx.restore();
    if (kit.info.players.length <= 6) {
      label(p.name, x, y - 46 * size, 11, colorOf(p.id));
    }
  }

  function drawEnemies(g) {
    for (const enemy of state.enemies) {
      const [, type, hp, max] = enemy;
      const { x, y, size, share } = enemySpot(enemy, g);
      const icon = type === 'boss' ? BOSSES[Math.min(2, Math.floor((kit.info.leg ?? 0) / 4))] : ENEMIES[type][0];
      if (share > 0.7 && type !== 'boss') {
        ctx.strokeStyle = '#ff3d5a';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(x, y, size * 0.78, -Math.PI / 2, -Math.PI / 2 + TAU * ((share - 0.7) / 0.3));
        ctx.stroke();
      }
      emoji(icon, x, y, size);
      if (max > 1) {
        const w = Math.max(36, size);
        ctx.fillStyle = '#1d1638';
        ctx.fillRect(x - w / 2, y - size * 0.72, w, 7);
        ctx.fillStyle = '#ff5a7a';
        ctx.fillRect(x - w / 2 + 1, y - size * 0.72 + 1, (w - 2) * Math.max(0, hp / max), 5);
      }
    }
  }

  function toolSpots(g) {
    const size = Math.min((g.w - 50) / 4, (g.h - 90) * 0.62, 118);
    return TOOLS.map((_, i) => ({ x: g.x + g.w / 2 + (i - 1.5) * (size + 9), y: g.y + g.h - size * 0.5 - 20, size }));
  }

  function drawOven(now, dt, g) {
    const pace = 0.62 + Math.min(oven.streak, 12) * 0.045;
    oven.angle += oven.direction * pace * dt;
    if (oven.angle > 1 || oven.angle < 0) {
      oven.direction = oven.angle > 1 ? -1 : 1;
      oven.angle = Math.max(0, Math.min(1, oven.angle));
    }
    const x = g.x + g.w / 2;
    const r = Math.min(g.w * 0.4, g.h * 0.66, 210);
    const y = g.y + g.h * 0.5 + r * 0.55;
    const arc = (from, to, color, width) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = width;
      ctx.beginPath();
      ctx.arc(x, y, r, Math.PI + from * Math.PI, Math.PI + to * Math.PI);
      ctx.stroke();
    };
    ctx.lineCap = 'butt';
    const z = zoneSize();
    arc(0, 1, '#1d1638', r * 0.3);
    arc(0.01, 0.99, '#5b4392', r * 0.24);
    arc(oven.zone - z, oven.zone + z, '#5ae0b0', r * 0.24);
    arc(oven.zone - z * 0.4, oven.zone + z * 0.4, '#ffd84a', r * 0.24);
    const angle = Math.PI + oven.angle * Math.PI;
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x + Math.cos(angle) * r * 0.45, y + Math.sin(angle) * r * 0.45);
    ctx.lineTo(x + Math.cos(angle) * r * 1.12, y + Math.sin(angle) * r * 1.12);
    ctx.stroke();
    const glow = Math.max(0, 1 - (now - oven.flash) * 3) * oven.good;
    emoji('🔥', x, y - r * 0.12, r * (0.34 + glow * 0.1 + Math.sin(now * 8) * 0.012));
    label(oven.streak > 2 ? `Serie ${oven.streak}` : 'Tippen, wenn der Zeiger im Grünen ist', x, g.y + 24, 15);
  }

  function drawRod(now, dt, g) {
    if (now > rod.next) {
      rod.next = now + 0.42 + Math.random() * 0.3;
      const rich = kit.info.route === 'wolke' ? 1.5 : 1;
      let roll = Math.random() * (100 + (rich - 1) * 14);
      const kind = Math.max(0, LOOT.findIndex(([, , weight]) => (roll -= weight) < 0));
      const direction = Math.random() < 0.5 ? 1 : -1;
      rod.items.push({ kind, x: direction > 0 ? g.x - 30 : g.x + g.w + 30, y0: g.y + 70 + Math.random() * (g.h - 120), y: 0, vx: direction * (75 + Math.random() * 85 + kind * 14), born: now });
    }
    for (let i = rod.items.length - 1; i >= 0; i--) {
      const item = rod.items[i];
      item.y = item.caught ? item.y : item.y0 + Math.sin((now - item.born) * 2.4) * 15;
      if (item.caught) {
        const pull = Math.min(1, (now - (rod.hook?.from ?? 0)) / 0.3);
        item.y += (g.y - item.y) * pull * 0.25;
        if (pull >= 1 || !rod.hook) {
          rod.items.splice(i, 1);
        }
      } else {
        item.x += item.vx * dt;
        if (item.x < g.x - 50 || item.x > g.x + g.w + 50) {
          rod.items.splice(i, 1);
        }
      }
      emoji(LOOT[item.kind][0], item.x, item.y, item.kind === 2 ? 46 : 40);
    }
    if (rod.hook) {
      if (now - rod.hook.from > 0.3) {
        rod.hook = null;
      } else {
        const target = rod.hook.item ?? rod.hook;
        ctx.strokeStyle = '#fff6e9';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(g.x + g.w / 2, g.y);
        ctx.lineTo(target.x, target.y);
        ctx.stroke();
      }
    }
    label(level('zange') ? 'Schrott antippen, Bomben sind entschärft' : 'Schrott antippen, Finger weg von Bomben', g.x + g.w / 2, g.y + 24, 15);
  }

  function drawBench(now, g) {
    const count = bench.plan.length;
    const size = Math.min(62, (g.w - 60) / count, g.h * 0.24);
    const y = g.y + 52 + size / 2;
    const off = now - bench.wrong < 0.3 ? Math.sin(now * 70) * 7 : 0;
    bench.plan.forEach((tool, i) => {
      const x = g.x + g.w / 2 + (i - (count - 1) / 2) * (size + 10) + off;
      ctx.fillStyle = i < bench.done ? '#5ae0b0' : i === bench.done ? '#fff6e9' : '#5b4392';
      ctx.beginPath();
      ctx.roundRect(x - size / 2, y - size / 2, size, size, 14);
      ctx.fill();
      emoji(TOOLS[tool], x, y + 2, size * 0.58);
    });
    for (const [i, s] of toolSpots(g).entries()) {
      ctx.fillStyle = '#7a4f2f';
      ctx.beginPath();
      ctx.roundRect(s.x - s.size / 2, s.y - s.size / 2 + 6, s.size, s.size, 18);
      ctx.fill();
      ctx.fillStyle = '#c98652';
      ctx.beginPath();
      ctx.roundRect(s.x - s.size / 2, s.y - s.size / 2, s.size, s.size, 18);
      ctx.fill();
      emoji(TOOLS[i], s.x, s.y + 2, s.size * 0.52);
    }
    label(state.leaks.length > 0 ? `${state.leaks.length === 1 ? 'Ein Schaden' : `${state.leaks.length} Schäden`}! Werkzeuge der Reihe nach` : 'Kein Leck. Werkzeuge der Reihe nach = Rumpf heilen', g.x + g.w / 2, g.y + 24, 15, state.leaks.length > 0 ? '#ff9d9d' : '#fff');
  }

  function drawGun(now, g) {
    const x = g.x + g.w / 2;
    const y = g.y + g.h - 14;
    const aim = gun.aim ? Math.atan2(gun.aim.y - y, gun.aim.x - x) : -Math.PI / 2;
    const kick = gun.aim ? Math.max(0, 1 - (now - gun.aim.at) * 6) * 12 : 0;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(aim + Math.PI / 2);
    ctx.fillStyle = '#4b4f66';
    ctx.beginPath();
    ctx.roundRect(-16, -66 + kick, 32, 70, 9);
    ctx.fill();
    ctx.fillStyle = '#6d7290';
    ctx.fillRect(-20, -68 + kick, 40, 12);
    ctx.restore();
    ctx.fillStyle = '#9a5b3c';
    ctx.beginPath();
    ctx.arc(x, y + 8, 32, Math.PI, TAU);
    ctx.fill();
    const wait = Math.max(0, (gun.wait - now) / (0.5 * 0.8 ** level('lader')));
    ctx.fillStyle = '#1d1638';
    ctx.fillRect(x - 45, g.y + g.h - 6, 90, 6);
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(x - 45, g.y + g.h - 6, 90 * (1 - wait), 6);
    label(state.enemies.length > 0 ? 'Gegner antippen!' : 'Alles ruhig. Hilf lieber woanders', x, g.y + 24, 15);
  }

  function drawPanel(now, dt, g) {
    ctx.fillStyle = station === 'kanone' ? '#2a3f78' : station === 'angel' ? '#3a5a9c' : '#30225c';
    ctx.fillRect(0, g.y, innerWidth, innerHeight);
    ctx.fillStyle = '#c98652';
    ctx.fillRect(0, g.y - 4, innerWidth, 8);
    if (kit.info.phase !== 'fly') {
      return;
    }
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, g.y + 4, innerWidth, g.h - 4);
    ctx.clip();
    if (station === 'ofen') {
      drawOven(now, dt, g);
    } else if (station === 'angel') {
      drawRod(now, dt, g);
    } else if (station === 'werk') {
      drawBench(now, g);
    } else {
      drawEnemies(g);
      drawGun(now, g);
    }
    ctx.restore();
    const tired = tiredness()[Object.keys(STATIONS).indexOf(station)];
    if (tired > 55) {
      label('Du wirst müde, wechsle die Station!', g.x + g.w / 2, g.y + 46, 14, '#ff9d9d');
    }
  }

  function drawEffects(dt, g) {
    for (let i = shots.length - 1; i >= 0; i--) {
      const s = shots[i];
      s.age += dt / 0.13;
      if (s.age > 1) {
        shots.splice(i, 1);
        continue;
      }
      ctx.fillStyle = '#ffd84a';
      ctx.beginPath();
      ctx.arc(s.x0 + (s.x1 - s.x0) * s.age, s.y0 + (s.y1 - s.y0) * s.age, 8, 0, TAU);
      ctx.fill();
    }
    for (let i = dying.length - 1; i >= 0; i--) {
      const d = dying[i];
      burst(g.shipX + (d.id % 2 ? -1 : 1) * 110, g.shipY - 70, '#ffd84a', d.type === 'boss' ? 70 : 14, 300);
      dying.splice(i, 1);
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life -= dt;
      if (p.life <= 0) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += 700 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      ctx.fillStyle = p.color;
      const size = p.size * Math.min(1, p.life * 4);
      ctx.fillRect(p.x - size / 2, p.y - size / 2, size, size);
    }
    for (let i = notes.length - 1; i >= 0; i--) {
      const n = notes[i];
      n.age += dt;
      if (n.age > 0.9) {
        notes.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (0.9 - n.age) * 4);
      label(n.value, n.x, n.y - n.age * 55, n.size, n.color, 800);
      ctx.globalAlpha = 1;
    }
  }

  let ratio = 1;
  function resize() {
    ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
  }
  addEventListener('resize', resize);
  resize();

  let last = time();
  function frame() {
    requestAnimationFrame(frame);
    const now = time();
    const dt = Math.min(0.05, now - last);
    last = now;
    const g = geometry();
    shake *= Math.exp(-dt * 8);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!kit.calm) {
      ctx.translate((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake);
    }
    drawSky(now, g);
    drawShip(now, g);
    if (!state || !kit.myId) {
      return;
    }
    if (station !== 'kanone' && kit.info.phase === 'fly') {
      drawEnemies(g);
    }
    drawPanel(now, dt, g);
    drawEffects(dt, g);
  }
  frame();
}
