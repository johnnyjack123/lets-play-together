/**
 * Browser part of the music game: menus, step grid, soundboard and stage show.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {(audio: BaseAudioContext, out: AudioNode, tools: any) => any} createBand - Synthesizer.
 * @param {any} tools - Result of `bandTools`.
 * @param {(tools: any) => any} bandGrips - Fingerings of the chords.
 * @param {any} sheet - Result of `drumNotes`.
 */
export function runBand(createKit, createBand, tools, bandGrips, sheet) {
  const TAU = Math.PI * 2;
  const { STEPS, STYLES, QUALITIES, SCALE, PROGRESSIONS, KEYS } = tools;
  const TRACKS = {
    beat: ['🥁', 'Beat', '#ff5a7a', ['Bumm', 'Tschak', 'Klatsch', 'Hi-Hat', 'Offen', 'Tom', 'Glocke', 'Rassel']],
    bass: ['🎸', 'Bass', '#ff9b3a', null],
    keys: ['🎹', 'Tasten', '#ffd84a', null],
    lead: ['🎺', 'Melodie', '#5ae08a', null],
    zoo: ['🐱', 'Zoo', '#5ab8ff', ['🐱', '🐶', '🐮', '🦆', '🤢', '🐦', '🐸', '💨']],
  };
  /** Pages next to the instruments. */
  const PAGES = { chords: ['🎼', 'Akkorde'], sound: ['🎛️', 'Klang'], mix: ['🎚️', 'Mischer'], song: ['📜', 'Song'], pads: ['📯', 'Board'] };
  const PADS = [
    ['📯', 'Tröte'], ['👏', 'Applaus'], ['💥', 'Bumm'], ['🚨', 'Sirene'], ['🔫', 'Laser'], ['💿', 'Scratch'],
    ['🥁', 'Ba-dum-tss'], ['😂', 'Gelächter'], ['🚗', 'Hupe'], ['🪟', 'Klirr'], ['👻', 'Huuu'], ['🆙', 'Power-up'],
  ];
  const PAD_COLORS = ['#ff5a7a', '#ff9b3a', '#ffd84a', '#5ae08a', '#5ab8ff', '#c78bff'];
  const VENUES = [
    ['Garage', '#241c3d', '#4a3a73'], ['Kindergeburtstag', '#4a1f4d', '#ff8ac0'], ['Dorfkneipe', '#3a1f12', '#d98a3a'], ['Hochzeit', '#2b2f52', '#ffd9e8'],
    ['Kellerclub', '#12062e', '#a03aff'], ['Stadion', '#0b2340', '#4ab8ff'], ['Festival', '#2e0f33', '#ff7a2f'], ['Auf dem Mond', '#07070f', '#e8e4d0'],
  ];

  let state = null;
  let patterns = null;
  /** Open page: a track or a key of `PAGES`. */
  let page = 'beat';
  let track = 'beat';
  let half = 0;
  let curving = false;
  let chosen = 0;
  let offset = null;
  let bestTrip = Infinity;
  let bestAt = 0;
  /** Own edits that the server may not have confirmed yet. */
  const pending = new Map();
  const filled = new Map();

  const net = {
    rtt: 0, wire: -1,
    reset() {
      state = null;
      offset = null;
      bestTrip = Infinity;
    },
    push(message) {
      const now = performance.now();
      const trip = message.ack ? Math.max(0, now - message.ack[0] - message.ack[1]) : 900;
      net.wire = message.ack ? message.ack[2] : -1;
      // The fastest round trip gives the most exact clock; old measurements expire because clocks drift.
      if (offset === null || trip <= bestTrip || now - bestAt > 15000) {
        offset = message.at + trip / 2 - now;
        bestTrip = trip;
        bestAt = now;
      }
      if (message.patterns) {
        patterns = message.whole ? message.patterns : { ...patterns, ...message.patterns };
      }
      state = message;
      message.e.forEach(handleEvent);
      renderHud();
    },
  };
  const kit = createKit({
    net,
    room: 'kapelle',
    champion: '',
    names: ['DJ Leberwurst', 'Triangel-Tina', 'Bass-Bernd', 'Schlagzeuch', 'MC Müsli', 'Tuba-Tim', 'Rassel-Rita', 'Orgel-Olaf'],
    onMessage(message) {
      if (message.t === 'song') {
        patterns = message.patterns;
      }
    },
    onInfo: () => render(),
    onJoin() {
      $('game').hidden = false;
      open(page);
    },
  });
  const { $, colorOf, nameOf } = kit;
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

  const ready = () => Boolean(patterns?.[kit.info.active] && kit.info.origin);

  /* ---------- Clock ---------- */

  const serverNow = () => performance.now() + (offset ?? 0);
  const stepLength = () => 15000 / (kit.info.bpm ?? 100);
  const position = () => (kit.info.origin ? kit.info.origin.step + (serverNow() - kit.info.origin.at) / stepLength() : 0);

  /* ---------- Sound ---------- */

  let band = null;

  function prepareAudio() {
    const audio = kit.audio.ctx;
    if (audio && !band) {
      band = createBand(audio, kit.audio.master, tools);
      band.set(kit.info);
    }
    return Boolean(audio);
  }

  const dropPhase = (step) => {
    const { drop } = kit.info;
    return !drop || step < drop.start || step >= drop.start + STEPS * 5 ? '' : step < drop.start + STEPS ? 'rise' : 'bang';
  };

  let scheduled = -Infinity;
  setInterval(() => {
    const audio = kit.audio.ctx;
    if (!kit.myId || !ready() || offset === null || !audio || audio.state !== 'running' || !prepareAudio()) {
      return;
    }
    const now = position();
    const ahead = 130 / stepLength();
    if (Math.abs(scheduled - now) > ahead + 4) {
      scheduled = Math.floor(now);
    }
    while (scheduled + 1 < now + ahead) {
      scheduled++;
      const swing = scheduled % 2 ? kit.info.sound.swing : 0;
      const wait = ((scheduled + swing - now) * stepLength()) / 1000 - Math.min(0.1, audio.outputLatency || 0);
      if (wait > -0.04 && kit.audio.on) {
        band.step({ ...kit.info, patterns }, scheduled, audio.currentTime + Math.max(0.003, wait));
      }
    }
  }, 25);

  // Steady traffic measures the clock and keeps the radio of phones awake.
  setInterval(() => {
    if (kit.myId) {
      kit.send({ t: 'i', x: 0, y: 0, n: Math.round(performance.now()) });
    }
  }, 400);

  function playPad(index) {
    if (kit.audio.on && kit.audio.ctx?.state === 'running' && prepareAudio()) {
      band.pad(index, kit.audio.ctx.currentTime + 0.003);
    }
  }

  /* ---------- Events ---------- */

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  let bannerTimer = 0;
  function announce(head, sub, time = 2200) {
    kit.banner(head, sub);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => kit.banner('', ''), time);
  }
  const effect = (name) => {
    if (kit.audio.on && kit.audio.ctx?.state === 'running' && prepareAudio()) {
      band.effect(name, kit.audio.ctx.currentTime + 0.01);
    }
  };

  function handleEvent([type, a, b]) {
    if (type === 'pad') {
      if (a !== kit.myId) {
        playPad(b);
      }
      throwEmoji(PADS[b][0], a);
    } else if (type === 'wish') {
      announce('Wunsch erfüllt!', `${a} neue Fans`);
      effect('yes');
      cheer = 1;
    } else if (type === 'boo') {
      announce('Buuuh!', a > 0 ? `${a} Fans gehen nach Hause` : 'Das wollten sie nicht hören');
      effect('no');
    } else if (type === 'venue') {
      announce(VENUES[a][0], 'Neue Bühne, mehr Publikum!', 3500);
      cheer = 1;
    } else if (type === 'drop') {
      announce('Achtung ...', 'Gleich knallt es', 1800);
    } else if (type === 'did') {
      kit.feed(`${nameOf(a)} ${b}`);
    }
  }

  function renderHud() {
    text($('fanCount'), `${state.fans.toLocaleString('de')} Fans`);
    text($('venue'), VENUES[state.venue][0] + (state.next ? `, ab ${state.next.toLocaleString('de')} geht’s weiter` : ''));
    $('fanMeter').firstElementChild.style.transform = `scaleX(${state.next ? Math.min(1, (state.fans - state.from) / (state.next - state.from)) : 1})`;
    const { wish } = state;
    $('wish').hidden = !wish;
    if (wish) {
      text($('wish').firstElementChild, wish[0]);
      $('wish').classList.toggle('ok', wish[3] > 0);
      $('wish').lastElementChild.firstElementChild.style.transform = `scaleX(${wish[3] > 0 ? Math.min(1, wish[3]) : wish[1] / wish[2]})`;
    }
    const votes = kit.info.votes ?? [];
    $('drop').hidden = state.hype < 1 || Boolean(kit.info.drop);
    text($('drop'), votes.length > 0 ? `DROP! ${votes.length}/${Math.floor(kit.info.players.length / 2) + 1}` : 'DROP!');
  }

  $('drop').addEventListener('click', () => {
    kit.send({ t: 'drop' });
    kit.vibrate(40);
    $('drop').blur();
  });

  /* ---------- Building blocks of the menus ---------- */

  /** Functions that bring the controls in line with the state of the server. */
  const refreshers = [];
  const refresh = (update) => {
    refreshers.push(update);
  };

  function make(tag, parent, className = '') {
    const node = document.createElement(tag);
    node.className = className;
    parent.append(node);
    return node;
  }

  /** Button with an optional small label and keyboard hint. */
  function button(parent, label, action, { small = '', key = '', name = '' } = {}) {
    const node = make('button', parent);
    node.type = 'button';
    node.append(kit.element('span', label));
    if (small) {
      node.append(kit.element('small', small));
    }
    if (key) {
      (node.querySelector('small') ?? node).append(kit.element('kbd', key));
    }
    if (name) {
      node.ariaLabel = node.title = name;
    }
    node.addEventListener('click', () => {
      action();
      node.blur();
    });
    return node;
  }

  const press = (node, on) => node.setAttribute('aria-pressed', on);
  const title = (parent, value) => make('h2', parent).append(value);

  /** Row of buttons of which one is chosen. */
  function choice(parent, options, columns, get, set) {
    const box = make('div', parent, 'tiles');
    box.style.setProperty('--n', columns);
    const buttons = options.map(([value, label, name]) => {
      const node = button(box, label, () => set(value), { name });
      refresh(() => press(node, get() === value));
      return node;
    });
    return { box, buttons };
  }

  const waiting = new Map();
  /** Limits messages of moving controls to about 14 per second. The last one always arrives. */
  function soon(key, action) {
    const entry = waiting.get(key) ?? { at: 0, timer: 0 };
    waiting.set(key, entry);
    clearTimeout(entry.timer);
    entry.timer = setTimeout(() => {
      entry.at = performance.now();
      action();
    }, Math.max(0, entry.at + 70 - performance.now()));
  }

  /** Slider with label and value. While somebody drags it, it does not listen to others. */
  function fader(parent, label, [low, high, step], get, set, show = String) {
    const box = make('label', parent, 'fader');
    box.append(kit.element('span', label));
    const value = make('b', box);
    const input = make('input', box);
    Object.assign(input, { type: 'range', min: low, max: high, step });
    let held = -1e9;
    const paint = () => {
      text(value, show(Number(input.value)));
      input.style.setProperty('--f', `${((input.value - low) / (high - low)) * 100}%`);
    };
    input.addEventListener('input', () => {
      held = performance.now();
      paint();
      set(Number(input.value));
    });
    input.addEventListener('change', () => input.blur());
    refresh(() => {
      if (performance.now() - held > 600) {
        input.value = get();
        paint();
      }
    });
    return box;
  }
  const percent = (value) => `${Math.round(value * 100)} %`;

  /* ---------- Pages ---------- */

  function open(name) {
    page = name;
    if (TRACKS[name]) {
      track = name;
    }
    kit.send({ t: 'track', track: name });
    render();
    layout();
  }

  const wide = matchMedia('(min-width: 1100px) and (min-height: 520px)');
  wide.addEventListener('change', () => open(wide.matches && page === 'mix' ? track : page));

  /** Why nobody hears a track: muted, silent in the mixer, or because another one plays solo. */
  function silence(name) {
    const { muted, solo, volume } = kit.info;
    if (muted.includes(name) || volume[name] === 0) {
      return 'muted';
    }
    return solo.length > 0 && !solo.includes(name) ? 'solo' : '';
  }

  for (const [name, [icon, label, color]] of Object.entries(TRACKS)) {
    const node = button($('menu').firstElementChild, icon, () => open(name), { small: label });
    node.style.setProperty('--c', color);
    refresh(() => {
      press(node, page === name);
      node.classList.toggle('silent', silence(name) !== '');
    });
  }
  const pageKeys = { chords: 'H', sound: 'J', mix: '', song: 'K', pads: 'L' };
  for (const [name, [icon, label]] of Object.entries(PAGES)) {
    const node = button($('menu').lastElementChild, icon, () => open(name), { small: label, key: pageKeys[name] });
    node.dataset.page = name;
    node.style.setProperty('--c', '#39e0c8');
    refresh(() => press(node, page === name));
  }

  /** Shows only the open page and brings all controls up to date. */
  function render() {
    if (!kit.info.sound) {
      return;
    }
    band?.set(kit.info);
    const pages = { notes: Boolean(TRACKS[page]), chords: page === 'chords', sound: page === 'sound', songPage: page === 'song', pads: page === 'pads', mix: wide.matches || page === 'mix' };
    for (const [id, visible] of Object.entries(pages)) {
      $(id).hidden = !visible;
    }
    refreshers.forEach((update) => update());
  }

  /* ---------- Parts ---------- */

  const own = () => kit.roster.get(kit.myId);
  const PARTS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
  for (const id of PARTS) {
    const node = button($('partList'), id, () => kit.send({ t: 'part', id }), { name: `Teil ${id}` });
    refresh(() => {
      node.hidden = !kit.info.parts.some((part) => part.id === id);
      press(node, kit.info.active === id);
    });
  }
  const copyButton = button($('partList'), '+', () => kit.send({ t: 'copy' }), { name: 'Neuer Teil als Kopie von diesem' });
  copyButton.id = 'copy';
  refresh(() => {
    copyButton.hidden = kit.info.parts.length >= PARTS.length;
  });
  $('undo').append(kit.element('span', '↶ Rückgängig'), kit.element('kbd', 'Z'));
  const undo = () => kit.send({ t: 'undo' });
  $('undo').addEventListener('click', () => {
    undo();
    $('undo').blur();
  });
  refresh(() => {
    const label = own()?.undo ?? '';
    $('undo').disabled = !label;
    $('undo').title = label ? `Nimmt zurück: ${label}` : 'Nichts zurückzunehmen';
  });

  /* ---------- Instrument ---------- */

  /** Notes of a track as they will be once the server has received everything. */
  function stepsOf(name) {
    const own = filled.get(name);
    const base = own && own.part === kit.info.active && performance.now() - own.at < 500 ? own.steps : patterns[kit.info.active][name];
    return base.map((mask, s) => {
      let result = mask;
      for (let r = 0; r < 8; r++) {
        const edit = pending.get(`${name} ${s} ${r}`);
        if (edit && performance.now() - edit.at < 500) {
          result = edit.on ? result | (1 << r) : result & ~(1 << r);
        }
      }
      return result;
    });
  }

  /** Replaces a whole pattern. */
  function fill(name, how, steps) {
    pending.clear();
    filled.set(name, { steps, part: kit.info.active, at: performance.now() });
    const { active } = kit.info;
    soon(`fill ${name}`, () => kit.send({ t: 'fill', track: name, how, steps, part: active }));
  }

  const random = Math.random;
  const nextSpeed = () => ({ 0.5: 1, 1: 2, 2: 0.5 })[kit.info.speed[track]];
  function mute() {
    if (silence(track) === 'solo') {
      kit.send({ t: 'solo' });
    } else if (kit.info.volume[track] === 0) {
      kit.send({ t: 'volume', track, v: 0.8 });
    } else {
      kit.send({ t: 'mute', track });
    }
  }
  /** Buttons of the instruments: label, name, key and action. */
  const MOVES = {
    dice: ['🎲', 'Neu', 'N', () => {
      filled.clear();
      kit.send({ t: 'dice', track });
    }],
    vary: ['✨', 'Variieren', 'B', () => fill(track, 'vary', tools.vary(track, stepsOf(track), random))],
    fewer: ['−', 'weniger', '-', () => fill(track, 'fewer', tools.fewer(stepsOf(track), random))],
    more: ['+', 'mehr', '+', () => fill(track, 'more', tools.more(track, stepsOf(track), kit.info.sound, random))],
    curve: ['〰️', 'Kurve', 'X', () => {
      curving = !curving;
      render();
      layout();
    }],
    mute: ['🔇', 'Stumm', 'M', mute],
    half: ['1–8', 'Schritte', '', () => {
      half = 1 - half;
      render();
    }],
    left: ['◀', 'früher', '←', () => fill(track, 'shift', tools.shift(stepsOf(track), -1))],
    right: ['▶', 'später', '→', () => fill(track, 'shift', tools.shift(stepsOf(track), 1))],
    speed: ['1×', 'Spurtempo', '', () => kit.send({ t: 'speed', track, v: nextSpeed() })],
    clear: ['🧹', 'Leeren', 'Entf', () => {
      filled.clear();
      kit.send({ t: 'clear', track });
    }],
  };
  for (const [name, [icon, small, key, action]] of Object.entries(MOVES)) {
    button($('moves'), icon, action, { small, key }).dataset.act = name;
  }
  const move = (name) => $('moves').querySelector(`[data-act=${name}]`);
  refresh(() => {
    const quiet = silence(track);
    $('notes').style.setProperty('--c', TRACKS[track][2]);
    $('notes').classList.toggle('curving', curving);
    $('moves').hidden = curving;
    $('curve').hidden = !curving;
    press(move('mute'), quiet !== '');
    text(move('mute').lastElementChild.firstChild, quiet === 'solo' ? 'Solo aus' : 'Stumm');
    text(move('half').firstElementChild, half ? '9–16' : '1–8');
    text(move('speed').firstElementChild, { 0.5: '½×', 1: '1×', 2: '2×' }[kit.info.speed[track]]);
    press(move('speed'), kit.info.speed[track] !== 1);
  });

  /* ---------- Curve ---------- */

  const curves = Object.fromEntries(Object.keys(TRACKS).map((name) => [name, { ...tools.CURVE }]));
  let section = 'rhythm';
  function bend(change) {
    Object.assign(curves[track], change);
    fill(track, 'curve', tools.fromCurve(curves[track]));
    render();
  }
  {
    const top = make('div', $('curve'), 'tiles');
    top.style.setProperty('--n', 6);
    const glyphs = { line: 'M2 7h22', sine: 'M2 7q5.500-12 11 0t11 0', tri: 'M2 12L8 2l11 10 5-8', saw: 'M2 12L12 2v10L22 2v10', sq: 'M2 12V2h10v10h10V2', sh: 'M2 9h5V3h5v7h5V5h7' };
    const names = { line: 'Gerade', sine: 'Sinus', tri: 'Dreieck', saw: 'Sägezahn', sq: 'Rechteck', sh: 'Stufen' };
    top.classList.add('waves');
    for (const form of tools.FORMS) {
      const node = button(top, '', () => bend({ form }), { name: names[form] });
      node.innerHTML = `<svg viewBox="0 0 26 14"><path d="${glyphs[form]}"/></svg>`;
      refresh(() => press(node, curves[track].form === form));
    }
    const tabs = make('div', $('curve'), 'tiles');
    const fields = {};
    const labels = { rhythm: 'Rhythmus', wave: 'Welle', shape: 'Verlauf', rules: 'Regeln' };
    for (const [name, label] of Object.entries(labels)) {
      const node = button(tabs, label, () => {
        section = name;
        render();
      });
      fields[name] = make('div', $('curve'), 'fields');
      refresh(() => {
        const now = section === 'rules' && track !== 'beat' ? 'rhythm' : section;
        node.hidden = name === 'rules' && track !== 'beat';
        press(node, now === name);
        fields[name].hidden = now !== name;
      });
    }
    refresh(() => tabs.style.setProperty('--n', track === 'beat' ? 6 : 5));
    const rules = () => section === 'rules' && track === 'beat';
    refresh(() => {
      top.hidden = rules();
    });
    button(tabs, '🎲 Neu', () => (rules() ? MOVES.dice[3]() : bend(tools.randomCurve(stepsOf(track), random))), { name: 'Neu würfeln' });
    button(tabs, 'Fertig', MOVES.curve[3], { key: 'X' });
    const field = (box, key, label, show) => fader(fields[box], label, tools.CURVE_RANGES[key], () => curves[track][key], (value) => bend({ [key]: value }), show);
    field('rhythm', 'hits', 'Anzahl');
    field('rhythm', 'rot', 'Verschiebung');
    field('rhythm', 'thick', 'Stimmen');
    field('wave', 'len', 'Länge in Schritten');
    field('wave', 'amp', 'Ausschlag');
    field('wave', 'mid', 'Mitte');
    field('wave', 'tilt', 'Steigung');
    field('wave', 'phase', 'Versatz', percent);
    field('wave', 'jit', 'Streuung');
    const effect = choice(fields.shape, [['off', 'Aus'], ['amp', 'auf Ausschlag'], ['dens', 'auf Dichte']], 3, () => curves[track].env, (env) => bend({ env }));
    effect.box.classList.add('wide');
    field('shape', 'a', 'Anstieg');
    field('shape', 'd', 'Abfall');
    field('shape', 's', 'Halten', percent);
    field('shape', 'r', 'Ausklang');
    for (const [key, label] of [['hat', 'Hi-Hats'], ['clap', 'Klatschen'], ['open', 'Offene Hi-Hat'], ['tom', 'Tom am Ende']]) {
      soundFader(fields.rules, key, label, percent);
    }
    const kick = make('div', fields.rules, 'tiles wide');
    kick.style.setProperty('--n', 8);
    for (let s = 0; s < STEPS; s++) {
      const node = button(kick, String(s + 1), () => kit.send({ t: 'kick', s }), { name: `Bumm auf ${s + 1}` });
      refresh(() => press(node, kit.info.sound.kick.includes(s)));
    }
  }

  /* ---------- Chords ---------- */

  const part = () => kit.info.parts.find(({ id }) => id === kit.info.active);
  const setChords = (prog, bars = part().bars) => kit.send({ t: 'chords', part: kit.info.active, prog, bars });
  const change = (value) => setChords(part().prog.map((x, i) => (i === chosen ? { ...x, ...value } : x)));

  /** Below the progression: how to play its chords on real instruments. Everybody chooses their own, so it stays in the browser. */
  function gripRows(box) {
    const { INSTRUMENTS, gripOf, gripText, gripPicture } = bandGrips(tools);
    const [state, ...saved] = (kit.store.get('localStorage', 'rs-grips') || 'off ukulele').split(' ');
    let showing = state === 'on';
    const wanted = new Set(saved.filter((name) => name === 'drums' || Object.hasOwn(INSTRUMENTS, name)));
    const bar = make('div', box, 'tiles');
    bar.id = 'gripBar';
    const toggle = (action) => () => {
      action();
      kit.store.set('localStorage', 'rs-grips', [showing ? 'on' : 'off', ...wanted].join(' '));
      render();
    };
    const opener = button(bar, '', toggle(() => {
      showing = !showing;
      if (wanted.size === 0) {
        wanted.add('ukulele');
      }
    }));
    refresh(() => {
      text(opener.firstElementChild, showing ? 'Tabs ausblenden' : 'Tabs anzeigen');
      press(opener, showing);
    });
    for (const [name, [icon, label]] of Object.entries(INSTRUMENTS)) {
      const node = button(bar, `${icon} ${label}`, toggle(() => (wanted.has(name) ? wanted.delete(name) : wanted.add(name))));
      const heading = make('h2', box);
      heading.append(label);
      const row = make('div', box, 'tiles grips');
      const cells = Array.from({ length: 8 }, () => {
        const cell = make('figure', row);
        cell.append(kit.element('b', ''), kit.element('div', ''), kit.element('small', ''));
        return cell;
      });
      refresh(() => {
        node.hidden = !showing;
        press(node, wanted.has(name));
        heading.hidden = row.hidden = !showing || !wanted.has(name);
        if (row.hidden) {
          return;
        }
        const { prog } = part();
        cells.forEach((cell, i) => {
          cell.hidden = i >= prog.length;
          if (!prog[i]) {
            return;
          }
          const grip = gripOf(name, kit.info.key + prog[i].d, prog[i].q);
          const [chord, picture, frets] = cell.children;
          text(chord, tools.chordName(prog[i], kit.info.key));
          if (frets.textContent !== gripText(grip)) {
            picture.innerHTML = gripPicture(name, grip);
            text(frets, gripText(grip));
          }
        });
      });
    }
    const node = button(bar, '🥁 Schlagzeug', toggle(() => (wanted.has('drums') ? wanted.delete('drums') : wanted.add('drums'))));
    const heading = make('h2', box);
    const notes = make('div', box, 'drumBox');
    notes.id = 'drumBox';
    const picture = make('div', notes);
    make('i', notes);
    const legend = make('small', notes);
    const VOICES = ['kick', 'snare', 'clap', 'hat', 'open', 'tom', 'bell', 'shaker'];
    let drawn = '';
    refresh(() => {
      node.hidden = !showing;
      press(node, wanted.has('drums'));
      heading.hidden = notes.hidden = !showing || !wanted.has('drums');
      if (notes.hidden) {
        return;
      }
      text(heading, `Schlagzeug${{ 0.5: ', halb so schnell gespielt', 2: ', doppelt so schnell gespielt' }[kit.info.speed.beat] ?? ''}`);
      const steps = stepsOf('beat');
      if (drawn !== steps.join()) {
        drawn = steps.join();
        const parts = Object.fromEntries(VOICES.map((voice, r) => [voice, steps.map((mask) => (mask >> r) & 1)]));
        picture.innerHTML = sheet.picture(parts);
        text(legend, sheet.legend(parts) || 'Der Beat ist noch leer');
      }
    });
  }
  {
    const box = $('chords');
    const slots = make('div', box, 'tiles');
    slots.id = 'slots';
    for (let i = 0; i < 8; i++) {
      const node = button(slots, '', () => {
        chosen = i;
        render();
      });
      refresh(() => {
        const { prog } = part();
        chosen = Math.min(chosen, prog.length - 1);
        node.hidden = i >= prog.length;
        text(node.firstElementChild, prog[i] ? tools.chordName(prog[i], kit.info.key) : '');
        press(node, i === chosen);
      });
    }
    const add = button(slots, '+', () => {
      const { prog } = part();
      const next = SCALE[kit.info.mode][tools.follows(kit.info.mode, prog[chosen])[0]];
      setChords([...prog.slice(0, chosen + 1), next, ...prog.slice(chosen + 1)]);
      chosen++;
    }, { name: 'Akkord einfügen' });
    refresh(() => {
      add.hidden = part().prog.length >= 8;
    });
    gripRows(box);
    const halves = make('div', box, 'split');
    const left = make('div', halves);
    const right = make('div', halves);
    title(left, 'Gewählter Akkord, gelb passt nach dem vorigen');
    const scale = make('div', left, 'tiles');
    scale.id = 'scale';
    scale.style.setProperty('--n', 7);
    for (let i = 0; i < 7; i++) {
      const node = button(scale, '', () => change(SCALE[kit.info.mode][i]));
      refresh(() => {
        const { prog } = part();
        const { key, mode } = kit.info;
        text(node.firstElementChild, tools.chordName(SCALE[mode][i], key));
        press(node, prog[chosen].d === SCALE[mode][i].d);
        node.classList.toggle('fits', tools.follows(mode, prog.at(chosen - 1)).includes(i));
      });
    }
    const kinds = choice(left, QUALITIES.map(([name], q) => [q, name]), 4, () => part().prog[chosen].q, (q) => change({ q }));
    kinds.box.style.setProperty('--n', 4);
    const acts = make('div', left, 'tiles');
    acts.style.setProperty('--n', 2);
    const drop = button(acts, 'Akkord weg', () => setChords(part().prog.filter((_, i) => i !== chosen)));
    refresh(() => {
      drop.disabled = part().prog.length < 2;
    });
    const length = button(acts, '', () => setChords(part().prog, 3 - part().bars));
    refresh(() => text(length.firstElementChild, part().bars === 1 ? 'je 1 Takt' : 'je 2 Takte'));
    title(right, 'Ganze Folge');
    const ready = make('div', right, 'tiles');
    ready.style.setProperty('--n', 5);
    button(ready, '🎲 Neu', () => setChords(tools.randomChords(kit.info.mode, random)));
    for (let i = 0; i < 4; i++) {
      const node = button(ready, '', () => setChords(PROGRESSIONS[kit.info.mode][i][1]));
      refresh(() => {
        const [name, prog] = PROGRESSIONS[kit.info.mode][i];
        text(node.firstElementChild, name);
        press(node, JSON.stringify(prog) === JSON.stringify(part().prog));
      });
    }
    title(right, 'Tonart, gilt für alle Teile');
    choice(right, KEYS.map((name, i) => [i, name]), 6, () => kit.info.key, (v) => kit.send({ t: 'key', v })).box.id = 'keyList';
    choice(right, [[0, 'Dur, fröhlich'], [1, 'Moll, ernst']], 2, () => kit.info.mode, (v) => kit.send({ t: 'mode', v }));
  }

  /* ---------- Sound ---------- */

  function soundFader(box, key, label, show) {
    return fader(box, label, tools.RANGES[key], () => kit.info.sound[key], (v) => soon(`sound ${key}`, () => kit.send({ t: 'sound', key, v })), show);
  }
  {
    const box = $('sound');
    title(box, 'Stil');
    const list = make('div', box, 'tiles');
    const dice = button(list, '🎲 Neu', () => kit.send({ t: 'restyle' }));
    let shown = '';
    refresh(() => {
      const names = [...STYLES.map((x) => x.name), ...kit.info.own.map((name) => `★ ${name}`)];
      if (shown !== names.join('\n')) {
        shown = names.join('\n');
        list.replaceChildren(dice);
        names.forEach((name, n) => button(list, name, () => kit.send({ t: 'style', n })));
      }
      [...list.children].slice(1).forEach((node, n) => press(node, kit.info.style === n));
    });
    list.style.setProperty('--n', 3);
    const halves = make('div', box, 'split');
    const left = make('div', halves);
    const right = make('div', halves);
    soundFader(left, 'bpm', 'Tempo', (value) => `${value} BPM`);
    const pair = make('div', left, 'fields');
    soundFader(pair, 'echo', 'Echo', percent);
    soundFader(pair, 'rev', 'Hall', percent);
    soundFader(pair, 'swing', 'Swing', percent);
    soundFader(pair, 'cut', 'Filter Bass', (value) => `${value} Hz`);
    soundFader(pair, 'ccut', 'Filter Tasten', (value) => `${value} Hz`);
    const shapes = { sine: ['weich', 'M2 7q5.500-12 11 0t11 0'], triangle: ['rund', 'M2 12L8 2l11 10 5-8'], square: ['hohl', 'M2 12V2h10v10h10V2'], sawtooth: ['scharf', 'M2 12L12 2v10L22 2v10'] };
    for (const [key, label] of [['bass', 'Bass'], ['keys', 'Tasten'], ['lead', 'Melodie']]) {
      const { box: line, buttons } = choice(right, tools.WAVES.map((wave) => [wave, '', `${label}: ${shapes[wave][0]}`]), 5, () => kit.info.sound[key], (v) => kit.send({ t: 'sound', key, v }));
      line.classList.add('waves');
      line.style.setProperty('--c', TRACKS[key][2]);
      line.prepend(kit.element('span', label));
      line.style.alignItems = 'center';
      buttons.forEach((node, i) => {
        node.innerHTML = `<svg viewBox="0 0 26 14"><path d="${shapes[tools.WAVES[i]][1]}"/></svg>`;
      });
    }
    const drums = choice(right, [[0, 'weich'], [1, 'normal'], [2, 'Chip']], 4, () => kit.info.sound.drums, (v) => kit.send({ t: 'sound', key: 'drums', v })).box;
    drums.prepend(kit.element('span', 'Beat'));
    drums.style.alignItems = 'center';
    drums.style.setProperty('--c', TRACKS.beat[2]);
    const form = make('form', box);
    form.id = 'keepForm';
    const name = make('input', form);
    Object.assign(name, { maxLength: 16, placeholder: 'Name für diesen Klang', ariaLabel: 'Name für diesen Klang', autocomplete: 'off' });
    const keep = make('button', form);
    keep.textContent = 'Speichern';
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      kit.send({ t: 'keep', name: name.value });
      name.value = '';
      name.blur();
      keep.blur();
    });
    const gone = button(form, 'Löschen', () => kit.send({ t: 'forget', n: kit.info.style }));
    gone.className = 'danger';
    refresh(() => {
      gone.hidden = kit.info.style < STYLES.length;
      name.placeholder = kit.info.own.length >= 12 ? 'Voll: erst einen löschen' : 'Name für diesen Klang';
    });
  }

  /* ---------- Mixer ---------- */

  const minis = {};
  const trackKeys = 'ASDFG';
  Object.entries(TRACKS).forEach(([name, [icon, label, color]], i) => {
    const strip = make('div', $('mix'), 'strip');
    strip.style.setProperty('--c', color);
    button(strip, `${icon} ${label}`, () => open(name), { key: trackKeys[i] }).classList.add('name');
    const mini = make('canvas', strip, 'mini');
    mini.ariaLabel = `${label}: hineinzeichnen`;
    minis[name] = { canvas: mini, key: '' };
    drawInto(mini, name);
    const knobs = make('div', strip, 'knobs');
    const mark = (sign, long, type, on) => {
      const node = button(knobs, sign, () => kit.send({ t: type, track: name }), { name: `${label}: ${long}` });
      refresh(() => press(node, on()));
    };
    mark('M', 'stumm für alle', 'mute', () => kit.info.muted.includes(name));
    mark('S', 'Solo für alle', 'solo', () => kit.info.solo.includes(name));
    mark('🔒', 'vor „Alles“ schützen', 'safe', () => kit.info.safe.includes(name));
    const volume = fader(knobs, '', [0, 1, 0.05], () => kit.info.volume[name], (v) => soon(`volume ${name}`, () => kit.send({ t: 'volume', track: name, v })));
    volume.replaceChildren(volume.querySelector('input'));
    volume.firstChild.ariaLabel = `Lautstärke ${label}`;
    refresh(() => {
      strip.classList.toggle('silent', silence(name) !== '');
      strip.classList.toggle('chosen', wide.matches && page === name);
    });
  });
  {
    const foot = make('div', $('mix'), 'tiles');
    foot.style.setProperty('--n', 2);
    button(foot, '🎲 Alles', () => {
      filled.clear();
      kit.send({ t: 'all' });
    }, { name: 'Würfelt alle Spuren ohne 🔒 und die Akkorde dieses Teils' });
    const end = button(foot, 'Solo aus', () => kit.send({ t: 'solo' }));
    refresh(() => {
      end.disabled = kit.info.solo.length === 0;
    });
  }

  /** Lets a finger or the mouse draw a wave into the small view of a track; the right mouse button erases. */
  function drawInto(node, name) {
    let last = null;
    let steps = null;
    let erase = false;
    const paint = (event) => {
      const box = node.getBoundingClientRect();
      const s = Math.max(0, Math.min(15, Math.floor(((event.clientX - box.left) / box.width) * STEPS)));
      const r = Math.max(0, Math.min(7, 7 - Math.floor(((event.clientY - box.top) / box.height) * 8)));
      const [fromS, fromR] = last ?? [s, r];
      const count = Math.abs(s - fromS);
      for (let i = 0; i <= count; i++) {
        const at = fromS + Math.sign(s - fromS) * i;
        const bit = 1 << Math.round(count ? fromR + ((r - fromR) * i) / count : r);
        // Drums and animals add up, a tune has one height at a time.
        steps[at] = erase ? 0 : name === 'beat' || name === 'zoo' ? steps[at] | bit : bit;
      }
      last = [s, r];
      fill(name, 'draw', [...steps]);
    };
    node.addEventListener('pointerdown', (event) => {
      if (ready() && (event.button === 0 || event.button === 2)) {
        node.setPointerCapture(event.pointerId);
        erase = event.button === 2;
        steps = stepsOf(name);
        last = null;
        paint(event);
      }
    });
    node.addEventListener('pointermove', (event) => {
      if (steps) {
        paint(event);
      }
    });
    for (const type of ['pointerup', 'pointercancel']) {
      node.addEventListener(type, () => {
        steps = null;
      });
    }
  }

  /* ---------- Song ---------- */

  {
    const box = $('songPage');
    choice(box, [[false, 'Nur diesen Teil'], [true, 'Ganzer Song']], 2, () => kit.info.now.song, (on) => kit.send({ t: 'song', on }));
    title(box, 'Ablauf, Antippen entfernt');
    const order = make('div', box, 'tiles');
    order.id = 'order';
    order.style.setProperty('--n', 8);
    let shown = null;
    refresh(() => {
      const list = kit.info.order;
      if (shown !== list.join('')) {
        shown = list.join('');
        order.replaceChildren();
        list.forEach((id, i) => button(order, id, () => kit.send({ t: 'order', cut: i }), { name: `Teil ${id} an Stelle ${i + 1} entfernen` }));
        if (list.length === 0) {
          order.append(kit.element('p', 'Noch leer. Bis hier etwas steht, spielt nur der gewählte Teil.'));
        }
      }
    });
    title(box, 'Teil anhängen');
    const add = make('div', box, 'tiles');
    add.style.setProperty('--n', 8);
    for (const id of PARTS) {
      const node = button(add, `+${id}`, () => kit.send({ t: 'order', add: id }), { name: `Teil ${id} anhängen` });
      refresh(() => {
        node.hidden = !kit.info.parts.some((x) => x.id === id);
        node.disabled = kit.info.order.length >= 16;
      });
    }
    const acts = make('div', box, 'tiles');
    acts.style.setProperty('--n', 2);
    const gone = button(acts, '', () => kit.send({ t: 'remove', id: kit.info.active }));
    gone.className = 'danger';
    refresh(() => {
      text(gone.firstElementChild, `Teil ${kit.info.active} löschen`);
      gone.disabled = kit.info.parts.length < 2;
    });
    const wav = button(acts, '', saveWav);
    wav.id = 'wav';
    refresh(() => text(wav.firstElementChild, kit.info.now.song && kit.info.order.length > 0 ? 'Song als WAV' : `Teil ${kit.info.active} als WAV`));
    const link = make('a', box);
    Object.assign(link, { href: '/kapelle/neues', target: '_blank', rel: 'noopener', textContent: 'Was ist neu in der KRACHKAPELLE?' });
  }

  let rendering = false;
  /** Renders what plays now, once from start to end, and offers it as a file. Nothing is uploaded. */
  async function saveWav() {
    const RATE = 44100;
    const song = structuredClone({ ...kit.info, patterns, drop: null, before: null, now: { at: 0, song: kit.info.now.song, part: kit.info.active } });
    const find = (id) => song.parts.find((x) => x.id === id);
    const bars = (song.now.song && song.order.length > 0 ? song.order : [song.active]).reduce((sum, id) => sum + tools.lengthOf(find(id)), 0);
    const step = 15 / song.sound.bpm;
    const seconds = bars * STEPS * step + 2.5;
    if (rendering || seconds > 420) {
      kit.feed(rendering ? 'Die WAV wird schon berechnet' : 'Der Song ist zu lang für eine WAV, höchstens 7 Minuten');
      return;
    }
    rendering = true;
    kit.feed('Die WAV wird berechnet …');
    try {
      const audio = new OfflineAudioContext(2, Math.ceil(seconds * RATE), RATE);
      const limiter = audio.createDynamicsCompressor();
      limiter.connect(audio.destination);
      const level = audio.createGain();
      level.gain.value = 0.7;
      level.connect(limiter);
      const copy = createBand(audio, level, tools);
      copy.set(song);
      for (let s = 0; s < bars * STEPS; s++) {
        copy.step(song, s, 0.01 + (s + (s % 2 ? song.sound.swing : 0)) * step);
      }
      const buffer = await audio.startRendering();
      const sides = [buffer.getChannelData(0), buffer.getChannelData(1)];
      const view = new DataView(new ArrayBuffer(44 + buffer.length * 4));
      const write = (at, value) => [...value].forEach((letter, i) => view.setUint8(at + i, letter.charCodeAt(0)));
      write(0, 'RIFF');
      view.setUint32(4, 36 + buffer.length * 4, true);
      write(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 2, true);
      view.setUint32(24, RATE, true);
      view.setUint32(28, RATE * 4, true);
      view.setUint16(32, 4, true);
      view.setUint16(34, 16, true);
      write(36, 'data');
      view.setUint32(40, buffer.length * 4, true);
      for (let i = 0; i < buffer.length; i++) {
        view.setInt16(44 + i * 4, Math.max(-1, Math.min(1, sides[0][i])) * 32767, true);
        view.setInt16(46 + i * 4, Math.max(-1, Math.min(1, sides[1][i])) * 32767, true);
      }
      const link = document.createElement('a');
      link.href = URL.createObjectURL(new Blob([view], { type: 'audio/wav' }));
      link.download = 'krachkapelle.wav';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    } catch {
      kit.feed('Die WAV ließ sich nicht berechnen');
    }
    rendering = false;
  }

  /* ---------- Soundboard ---------- */

  PADS.forEach(([icon, label], i) => {
    const node = kit.element('button', icon);
    node.append(kit.element('small', label));
    node.style.setProperty('--c', PAD_COLORS[i % PAD_COLORS.length]);
    node.addEventListener('pointerdown', () => {
      playPad(i);
      kit.send({ t: 'pad', n: i });
      kit.vibrate(15);
    });
    $('pads').append(node);
  });

  /* ---------- Grid ---------- */

  let grid = { x: 0, y: 0, w: 1, h: 1, stage: 1 };
  const columns = () => (curving || grid.w >= 560 ? STEPS : 8);

  function layout() {
    const low = innerHeight < 520;
    const stage = low ? 62 : Math.max(184, innerHeight * 0.24);
    const label = 48;
    $('desk').style.top = `${stage}px`;
    const box = $('pad').getBoundingClientRect();
    grid = { x: box.left + label, y: box.top, w: Math.max(1, box.width - label), h: box.height, stage, label };
    $('moves').classList.toggle('all', columns() === STEPS);
    $('wish').style.top = low ? '8px' : `${stage - 66}px`;
    $('drop').style.top = low ? '60px' : `${stage - 142}px`;
    // The chat would cover the notes, so it moves up to the stage.
    document.documentElement.style.setProperty('--chat-bottom', `${innerHeight - stage + 4}px`);
  }

  function cellAt(x, y) {
    const count = columns();
    const s = Math.floor(((x - grid.x) / grid.w) * count);
    const r = 7 - Math.floor(((y - grid.y) / grid.h) * 8);
    return s >= 0 && s < count && r >= 0 && r < 8 ? { s: s + (count === 8 ? half * 8 : 0), r } : null;
  }

  function setCell(s, r, on) {
    if (Boolean(stepsOf(track)[s] & (1 << r)) !== on) {
      pending.set(`${track} ${s} ${r}`, { on, at: performance.now() });
      const { active } = kit.info;
      kit.send({ t: 'cell', track, part: active, s, r, on });
      kit.vibrate(8);
    }
  }

  /** Paints one cell; the eraser of the right mouse button is three cells wide. */
  function brush(cell, on) {
    const wideness = on === 'erase' ? 1 : 0;
    for (let s = Math.max(0, cell.s - wideness); s <= Math.min(15, cell.s + wideness); s++) {
      for (let r = Math.max(0, cell.r - wideness); r <= Math.min(7, cell.r + wideness); r++) {
        setCell(s, r, on === true);
      }
    }
  }

  const brushes = new Map();
  $('pad').addEventListener('pointerdown', (event) => {
    const cell = kit.myId && ready() ? cellAt(event.clientX, event.clientY) : null;
    if (cell && (event.button === 0 || event.button === 2)) {
      $('pad').setPointerCapture(event.pointerId);
      const on = event.button === 2 ? 'erase' : !(stepsOf(track)[cell.s] & (1 << cell.r));
      brushes.set(event.pointerId, on);
      brush(cell, on);
    }
  });
  $('pad').addEventListener('pointermove', (event) => {
    const cell = brushes.has(event.pointerId) ? cellAt(event.clientX, event.clientY) : null;
    if (cell) {
      brush(cell, brushes.get(event.pointerId));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => brushes.delete(event.pointerId));
  }

  const act = (name) => () => {
    if (TRACKS[page]) {
      MOVES[name][3]();
    }
  };
  /** Letters follow the layout of the keyboard, so the hints on the buttons are right everywhere. C and V belong to the chat. */
  const SHORTCUTS = {
    a: () => open('beat'), s: () => open('bass'), d: () => open('keys'), f: () => open('lead'), g: () => open('zoo'),
    h: () => open('chords'), j: () => open('sound'), k: () => open('song'), l: () => open('pads'),
    n: act('dice'), b: act('vary'), x: act('curve'), m: mute, z: undo, '+': act('more'), '-': act('fewer'), arrowleft: act('left'), arrowright: act('right'), delete: act('clear'),
  };
  addEventListener('keydown', (event) => {
    if (!kit.myId || !ready() || event.target instanceof HTMLInputElement || event.altKey || event.metaKey || (event.ctrlKey && event.key !== 'z')) {
      return;
    }
    const index = '1234567890'.indexOf(event.key);
    const shortcut = Object.hasOwn(SHORTCUTS, event.key.toLowerCase()) ? SHORTCUTS[event.key.toLowerCase()] : null;
    if (index >= 0 && !event.repeat) {
      playPad(index);
      kit.send({ t: 'pad', n: index });
    } else if (shortcut && !event.repeat) {
      event.preventDefault();
      shortcut();
    }
  });

  const beatBar = make('div', $('chords'));
  beatBar.id = 'beatBar';
  beatBar.append(kit.element('b', ''), kit.element('div', ''), kit.element('span', ''));
  beatBar.children[1].append(kit.element('i', ''), ...Array.from({ length: 8 }, (_, i) => kit.element('span', String((i % 4) + 1))));

  /** Shows how far the playing chord is, on its button and in the bar below, and which one comes next. */
  function drawBeat(now, heard) {
    const { bars, prog } = heard.part;
    const into = (heard.bar % bars) * STEPS + (((now % STEPS) + STEPS) % STEPS);
    const length = bars * STEPS;
    const next = tools.locate(Math.floor(now - into + length + 0.5), kit.info);
    const [current, track, coming] = beatBar.children;
    $('chords').style.setProperty('--p', (into / length).toFixed(3));
    text(current, tools.chordName(prog[Math.floor(heard.bar / bars)], kit.info.key));
    text(coming, `→ ${tools.chordName(next.part.prog[Math.floor(next.bar / next.part.bars)], kit.info.key)}`);
    [...track.children].slice(1).forEach((node, i) => {
      node.hidden = i >= bars * 4;
      node.classList.toggle('on', i === Math.floor(into / 4));
    });
  }

  let marked = '';
  /** Draws what moves with the music: grid, small views, playing part and playing chord. */
  function drawDesk(now) {
    const step = Math.floor(now);
    const heard = tools.locate(step, kit.info);
    const here = heard.part.id === kit.info.active;
    // The place inside the pattern depends on the speed of the track.
    const placeOf = (name) => {
      const inside = heard.bar * STEPS + (((step % STEPS) + STEPS) % STEPS);
      return !here ? -1 : kit.info.speed[name] === 0.5 ? Math.floor(inside / 2) % STEPS : (inside * kit.info.speed[name] + (kit.info.speed[name] === 2 && now % 1 > 0.5 ? 1 : 0)) % STEPS;
    };
    if (TRACKS[page]) {
      drawGrid(placeOf(track), now % 1);
    }
    const chord = here ? Math.floor(heard.bar / heard.part.bars) : -1;
    const mark = `${heard.part.id} ${heard.entry} ${chord} ${kit.info.order.length} ${kit.info.parts.length}`;
    if (mark !== marked) {
      marked = mark;
      PARTS.forEach((id, i) => $('partList').children[i].classList.toggle('playing', id === heard.part.id));
      for (const row of [$('slots'), ...document.querySelectorAll('.grips')]) {
        [...row.children].forEach((node, i) => node.classList.toggle('now', i === chord));
      }
      [...$('order').children].forEach((node, i) => node.classList.toggle('now', i === heard.entry));
    }
    if (page === 'chords') {
      drawBeat(now, heard);
      const place = placeOf('beat');
      const cursor = $('drumBox').children[1];
      cursor.hidden = place < 0;
      cursor.style.left = `${sheet.placeOf(place + (kit.info.speed.beat === 2 ? (now * 2) % 1 : kit.info.speed.beat === 0.5 ? (now / 2) % 1 : now % 1)) * 100}%`;
    }
    if (!$('mix').hidden) {
      Object.keys(TRACKS).forEach((name) => drawMini(name, placeOf(name)));
    }
  }

  function drawMini(name, playing) {
    const mini = minis[name];
    const steps = stepsOf(name);
    const { clientWidth: w, clientHeight: h } = mini.canvas;
    const key = `${steps} ${playing} ${w} ${h}`;
    if (mini.key === key || w === 0) {
      return;
    }
    mini.key = key;
    mini.canvas.width = w * ratio;
    mini.canvas.height = h * ratio;
    const pen = mini.canvas.getContext('2d');
    pen.scale(ratio, ratio);
    for (let s = 0; s < STEPS; s++) {
      pen.fillStyle = s === playing ? '#ffffff38' : Math.floor(s / 4) % 2 ? '#ffffff08' : '#ffffff12';
      pen.fillRect((s * w) / STEPS, 0, w / STEPS - 1, h);
      pen.fillStyle = s === playing ? '#fff' : TRACKS[name][2];
      tools.rowsOf(steps[s]).forEach((r) => pen.fillRect((s * w) / STEPS, ((7 - r) * h) / 8, w / STEPS - 1, Math.max(3, h / 8 - 1)));
    }
  }

  function drawGrid(playing, beat) {
    const [, , color, names] = TRACKS[track];
    const steps = stepsOf(track);
    const count = columns();
    const from = count === 8 ? half * 8 : 0;
    const w = grid.w / count;
    const h = grid.h / 8;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < 8; r++) {
      const y = grid.y + (7 - r) * h;
      ctx.fillStyle = '#ffffffc0';
      const label = names ? names[r] : ['tief', '', '', '', '', '', '', 'hoch'][r];
      ctx.font = track === 'zoo' ? `${Math.min(24, h * 0.7)}px ${EMOJI}` : "600 12px Bahnschrift, 'Segoe UI', Roboto, sans-serif";
      ctx.fillText(label, grid.x - 6, y + h / 2);
      for (let c = 0; c < count; c++) {
        const s = c + from;
        const on = (steps[s] & (1 << r)) !== 0;
        const hit = on && playing === s;
        const grow = hit ? 2.5 * (1 - beat) : 0;
        const gap = Math.min(2, h * 0.07);
        ctx.fillStyle = on ? (hit ? '#ffffff' : color) : Math.floor(s / 4) % 2 ? '#231b52' : '#2f2568';
        ctx.beginPath();
        ctx.roundRect(grid.x + c * w + gap - grow, y + gap - grow, w - gap * 2 + grow * 2, h - gap * 2 + grow * 2, Math.min(10, w * 0.2, h * 0.3));
        ctx.fill();
      }
    }
    if (playing >= from && playing < from + count) {
      ctx.fillStyle = '#ffffff2b';
      ctx.fillRect(grid.x + (playing - from) * w, grid.y, w, grid.h);
    } else if (playing >= 0) {
      ctx.fillStyle = color;
      ctx.fillRect(half ? grid.x - 4 : grid.x + grid.w - 4, grid.y, 4, grid.h);
    }
    if (curving && !(track === 'beat' && section === 'rules')) {
      const curve = curves[track];
      ctx.strokeStyle = '#ffffffa0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i <= 160; i++) {
        ctx.lineTo(grid.x + (i / 160) * grid.w, grid.y + (7.5 - tools.curveAt(curve, i / 10 - 0.5)) * h);
      }
      ctx.stroke();
    }
    if (silence(track)) {
      ctx.fillStyle = '#0c0a1fa8';
      ctx.fillRect(grid.x, grid.y, grid.w, grid.h);
    }
  }

  /* ---------- Stage show ---------- */

  let cheer = 0;
  const flying = [];
  const crowd = Array.from({ length: 90 }, (_, i) => ({
    x: (i * 0.618034) % 1, row: i % 3, size: 0.8 + ((i * 37) % 40) / 100, phase: (i * 1.7) % TAU, arms: (i * 7) % 5 === 0, tint: (i * 47) % 360,
  }));

  function throwEmoji(icon, id) {
    if (flying.length < 40) {
      const spot = spotOf(id);
      flying.push({ icon, x: spot.x, y: spot.y - 50, vx: (Math.random() - 0.5) * 130, vy: -190 - Math.random() * 90, age: 0 });
    }
  }

  function spotOf(id) {
    const list = kit.info.players;
    const index = Math.max(0, list.findIndex((p) => p.id === id));
    const width = Math.min(innerWidth * 0.86, list.length * 110);
    return { x: innerWidth / 2 + ((index + 0.5) / Math.max(1, list.length) - 0.5) * width, y: grid.stage - 74, gap: width / Math.max(1, list.length) };
  }

  function drawMusician(p, now, bounce) {
    const { x, y, gap } = spotOf(p.id);
    const size = Math.min(54, gap * 0.62, grid.stage * 0.2);
    const busy = state?.busy.includes(p.id);
    const lift = bounce * size * (busy ? 0.4 : 0.16);
    ctx.save();
    ctx.translate(x, y - lift);
    ctx.rotate(Math.sin(now * Math.PI * 0.25 + p.id) * 0.09);
    ctx.fillStyle = colorOf(p.id);
    ctx.beginPath();
    ctx.roundRect(-size * 0.42, -size * (0.98 + bounce * 0.07), size * 0.84, size * (0.98 + bounce * 0.07), size * 0.38);
    ctx.fill();
    // Everybody in the band wears sunglasses.
    ctx.fillStyle = '#0c0a1f';
    ctx.beginPath();
    ctx.roundRect(-size * 0.33, -size * 0.74, size * 0.29, size * 0.2, size * 0.06);
    ctx.roundRect(size * 0.04, -size * 0.74, size * 0.29, size * 0.2, size * 0.06);
    ctx.rect(-size * 0.1, -size * 0.71, size * 0.2, size * 0.05);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(0, -size * 0.36, size * 0.13, size * (busy ? 0.13 : 0.04), 0, 0, TAU);
    ctx.fill();
    ctx.font = `${size * 0.62}px ${EMOJI}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(TRACKS[p.track]?.[0] ?? PAGES[p.track]?.[0] ?? '🎤', size * 0.36, -size * 0.12);
    ctx.restore();
    if (gap > 44) {
      ctx.font = "700 12px Bahnschrift, 'Segoe UI', Roboto, sans-serif";
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(p.name, x, y - size * 1.24 - lift);
    }
  }

  function drawStage(now, dt) {
    const [, back, light] = VENUES[state?.venue ?? 0];
    const h = grid.stage;
    const phase = dropPhase(Math.floor(now));
    const bounce = 1 - ((now / 4) % 1);
    const pulse = bounce ** 3;
    const wild = phase === 'bang' ? 1 : cheer;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, innerWidth, h);
    ctx.clip();
    ctx.fillStyle = phase === 'bang' && !kit.calm ? `hsl(${Math.floor(now / 2) * 67 % 360}, 70%, 24%)` : back;
    ctx.fillRect(0, 0, innerWidth, h);
    ctx.globalCompositeOperation = 'lighter';
    const lamps = 6;
    for (let i = 0; i < lamps; i++) {
      const x = ((i + 0.5) / lamps) * innerWidth;
      const swing = Math.sin(now * 0.12 * (phase ? 3 : 1) + i * 1.3) * 0.5;
      const beam = ctx.createLinearGradient(x, 0, x + swing * h, h);
      const color = i % 2 ? light : '#ff3d8b';
      const strength = Math.round(40 + 90 * pulse * (0.4 + (state?.hype ?? 0) * 0.6)).toString(16).padStart(2, '0');
      beam.addColorStop(0, color + strength);
      beam.addColorStop(1, `${color}00`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 5, 0);
      ctx.lineTo(x + 5, 0);
      ctx.lineTo(x + swing * h + 56, h);
      ctx.lineTo(x + swing * h - 56, h);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
    const floor = h - 74;
    ctx.fillStyle = '#0c0a1f';
    ctx.fillRect(0, floor, innerWidth, 80);
    ctx.fillStyle = light;
    ctx.fillRect(0, floor, innerWidth, 4);
    for (const p of kit.info.players) {
      drawMusician(p, now, pulse);
    }
    // The crowd grows with every venue and jumps on the beat.
    const visible = Math.min(crowd.length, 6 + (state?.venue ?? 0) * 12 + Math.floor((state?.hype ?? 0) * 10));
    for (let i = 0; i < visible; i++) {
      const c = crowd[i];
      const jump = Math.abs(Math.sin(now * Math.PI * 0.25 + c.phase * 0.25)) * (4 + (state?.hype ?? 0) * 12 + wild * 16);
      const x = c.x * innerWidth;
      const y = h - 34 + c.row * 15 - jump;
      const r = 12 * c.size;
      ctx.fillStyle = `hsl(${c.tint}, 32%, ${17 + c.row * 6}%)`;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, TAU);
      ctx.roundRect(x - r * 1.25, y + r * 0.8, r * 2.5, 50, r);
      ctx.fill();
      if (c.arms || wild > 0.3) {
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = r * 0.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const side of [-1, 1]) {
          ctx.moveTo(x + side * r, y + r * 1.4);
          ctx.lineTo(x + side * r * 1.5, y - r * 1.5);
        }
        ctx.stroke();
      }
    }
    ctx.fillStyle = '#0c0a1f99';
    ctx.fillRect(0, h - 5, innerWidth, 5);
    ctx.fillStyle = '#ff3d8b';
    ctx.fillRect(0, h - 5, innerWidth * (state?.hype ?? 0), 5);
    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.age += dt;
      f.vy += 320 * dt;
      f.x += f.vx * dt;
      f.y += f.vy * dt;
      if (f.age > 1.4) {
        flying.splice(i, 1);
        continue;
      }
      ctx.globalAlpha = Math.min(1, (1.4 - f.age) * 3);
      ctx.font = `34px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(f.icon, f.x, f.y);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
    cheer = Math.max(0, cheer - dt * 0.4);
  }

  let ratio = 1;
  function resize() {
    ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    layout();
  }
  addEventListener('resize', resize);
  new ResizeObserver(layout).observe($('pad'));
  resize();

  let last = performance.now();
  function frame() {
    requestAnimationFrame(frame);
    const time = performance.now();
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    const now = kit.info.origin && offset !== null ? position() : time / 170;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.fillStyle = '#0c0a1f';
    ctx.fillRect(0, 0, innerWidth, innerHeight);
    drawStage(now, dt);
    if (kit.myId && ready()) {
      drawDesk(now);
    }
  }
  frame();
}
