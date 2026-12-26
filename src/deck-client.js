/**
 * Browser part of the DJ game: desk, keyboard, shared clock, own files and the party on the roof.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 * @param {(kit: any, options: any) => any} createStats - Statistics window.
 * @param {(audio: BaseAudioContext, out: AudioNode, recipes: any) => any} createMixer - Synthesizer and effects.
 * @param {(samples: Float32Array, rate: number) => {bpm: number, beat: number, root: number, chords: string}} listenTo - Finds tempo, key and chords of a file.
 * @param {{SONGS: any[], SECTIONS: any[], BAR: number, SECTION: number}} recipes - The built-in songs.
 * @param {() => any} createShelf - Keeps own songs in this browser.
 */
export function runDeck(createKit, createStats, createMixer, listenTo, recipes, createGear, gear, deckHarmony, createChords, tools, bandGrips, sheet, deckLights, createLightShow, looks, createLightDesk, createShelf) {
  const TAU = Math.PI * 2;
  const { SONGS, SECTIONS, BAR, SECTION, TEMPO } = recipes;
  const follow = deckHarmony(recipes);
  const TOTAL = SECTION * SECTIONS.length;
  const DECK_COLORS = ['#ff9b3a', '#39e0c8'];
  const STEMS = [[1, 'Beat'], [2, 'Bass'], [4, 'Akkorde'], [8, 'Melodie']];
  const VOICES = ['⚡ Synth', '🪵 Marimba', '🎹 Piano', '✨ Arpeggio', '🎈 Helium', '🐸 Wobbel', '🥁 Drums'];
  const DRUMS = 6;
  const DRUM_NAMES = ['Kick', 'Snare', 'Clap', 'Hi-Hat', 'Offen', 'Tom tief', 'Tom hoch', 'Rim', 'Conga', 'Becken'];
  const VOICE_COLORS = ['#ff7ad9', '#ffb35a', '#ffe27a', '#8df0b0', '#8fd3ff', '#b79bff', '#ff8a7a'];
  const PLACES = ['Dachkante', 'WG-Party', 'Ganzes Treppenhaus', 'Innenhof', 'Ganze Straße', 'Wohngebiet', 'Flughafen meckert', 'Aus dem All sichtbar'];
  const SKIES = [['#1a1147', '#6b2f7a'], ['#15124a', '#8a3568'], ['#101a52', '#a03f78'], ['#0d2350', '#7a3fa8'], ['#240f4d', '#d0507a'], ['#2a0d45', '#ff6a5a'], ['#071b3f', '#2fa3a0'], ['#04030f', '#3b2a8f']];
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const FONT = "Bahnschrift, 'Segoe UI', Roboto, sans-serif";

  let state = null;
  let offset = null;
  let bestTrip = Infinity;
  let bestAt = 0;
  let mixer = null;
  let voice = 0;
  let octave = 0;
  /** Controls as this browser shows them; own changes count at once, those of others when they arrive. */
  const desk = { cross: -1, filters: [0, 0], stems: [15, 15], echo: false, echoKnob: 0, saw: 0 };
  const touched = new Map();
  const unsent = new Map();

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
      state = message;
      takeControls(message.m);
      message.e.forEach(handleEvent);
      renderHud();
    },
  };
  let stats = null;
  let lights = null;
  let lightDesk = null;
  const kit = createKit({
    net,
    room: 'platten',
    champion: '',
    names: ['DJ Aufzug', 'MC Müllraum', 'Platten-Paul', 'Bass-Tian', 'DJ Klingelstreich', 'Beate Beat', 'Knöpfchen-Dreher', 'DJ Etagenklo'],
    onMessage(message) {
      stats?.onMessage(message);
      lights?.onMessage(message);
    },
    onInfo() {
      renderDesk();
      fetchFiles();
    },
    onJoin() {
      $('game').hidden = false;
      layout();
    },
  });
  const { $, colorOf, nameOf } = kit;
  stats = createStats(kit, {
    title: 'Wer rockt das Dach?',
    periods: ['Heute', 'Letztes Mal', 'Insgesamt'],
    metrics: [[0, 'Töne'], [1, 'Übergänge'], [2, 'Drops'], [3, 'Wünsche'], [4, 'Effekte']],
    describe: ([tones, blends, drops, wishes, effects], format) => [`${format(tones)} Töne, ${format(blends)} Übergänge, ${format(drops)} Drops`, `${format(wishes)} Wünsche erfüllt, ${format(effects)} Effekte`],
  });
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');

  /* ---------- Clock and sound ---------- */

  const stepLength = () => 15000 / (kit.info.bpm ?? 114);
  const position = () => (kit.info.origin ? kit.info.origin.step + (performance.now() + (offset ?? 0) - kit.info.origin.at) / stepLength() : 0);
  const files = new Map();

  function sounding() {
    const { ctx: audio, on, master } = kit.audio;
    if (!audio || !on || audio.state !== 'running') {
      return false;
    }
    if (!mixer) {
      mixer = createMixer(audio, master, { ...recipes, follow });
      mixer.warm();
    }
    return true;
  }

  /** Loudest echo that anybody asks for, from 0 to 1. */
  const echoLevel = () => Math.max(Number(desk.echo), desk.echoKnob, state?.m[5] ?? 0);

  function applyControls() {
    if (mixer && kit.info.decks) {
      mixer.set({ ...desk, echo: echoLevel(), saw: Math.max(desk.saw, state?.m[6] ?? 0), lead: kit.info.lead, decks: kit.info.decks });
    }
  }

  let scheduled = -Infinity;
  setInterval(() => {
    if (!kit.myId || offset === null || !kit.info.decks || !sounding() || !mixer.ready()) {
      return;
    }
    const audio = kit.audio.ctx;
    const now = position();
    // Browsers wake hidden pages only once a second, so they get more in advance.
    const ahead = (document.hidden ? 1500 : 130) / stepLength();
    if (scheduled < now - 2 || scheduled > now + ahead + 4) {
      scheduled = Math.floor(now);
    }
    applyControls();
    while (scheduled + 1 < now + ahead) {
      scheduled++;
      const wait = ((scheduled - now) * stepLength()) / 1000 - Math.min(0.1, audio.outputLatency || 0);
      if (wait > -0.04) {
        mixer.step(scheduled, audio.currentTime + Math.max(0.004, wait), kit.info, (id) => files.get(id)?.data);
      }
    }
  }, 25);

  // Steady traffic measures the clock and keeps the radio of phones awake.
  setInterval(() => {
    if (kit.myId || lights.shown()) {
      kit.send({ t: 'i', x: 0, y: 0, n: Math.round(performance.now()) });
    }
  }, 400);

  /* ---------- Controls ---------- */

  function takeControls([cross, filterA, filterB, stemsA, stemsB]) {
    const now = performance.now();
    const free = (key) => now - (touched.get(key) ?? -1e9) > 450;
    if (free('cross')) {
      desk.cross = cross;
    }
    [filterA, filterB].forEach((value, d) => {
      if (free(`filter${d}`)) {
        desk.filters[d] = value;
      }
    });
    [stemsA, stemsB].forEach((value, d) => {
      if (free(`stems${d}`)) {
        desk.stems[d] = value;
      }
    });
    renderControls();
  }

  /** Changes a slider at once and tells the others at a moderate pace. */
  function turn(key, value) {
    const clean = Math.min(1, Math.max(-1, Math.abs(value) < 0.02 ? 0 : value));
    if (key === 'cross') {
      desk.cross = clean;
    } else {
      desk.filters[Number(key.at(-1))] = clean;
    }
    touched.set(key, performance.now());
    unsent.set(key, key === 'cross' ? { t: 'cross', v: clean } : { t: 'filter', d: Number(key.at(-1)), v: clean });
    applyControls();
    renderControls();
  }
  setInterval(() => {
    unsent.forEach((message) => kit.send(message));
    unsent.clear();
  }, 40);

  function toggleStem(d, bit) {
    desk.stems[d] ^= bit;
    touched.set(`stems${d}`, performance.now());
    kit.send({ t: 'stem', d, n: bit });
    applyControls();
    renderControls();
    kit.vibrate(10);
  }

  const rolling = [false, false];
  function roll(d, on) {
    if (rolling[d] !== on) {
      rolling[d] = on;
      kit.send({ t: 'roll', d, on });
    }
  }

  let rising = false;
  function rise(on) {
    if (rising !== on) {
      rising = on;
      kit.send({ t: 'rise', on });
      kit.vibrate(on ? 20 : 60);
    }
  }

  function throwEcho(on) {
    if (desk.echo !== on) {
      desk.echo = on;
      // Letting go of the button gives the echo back to the knob.
      kit.send(on ? { t: 'echo', on } : { t: 'echo', v: desk.echoKnob });
      applyControls();
      renderControls();
    }
  }

  function nextRecord(d) {
    const ids = [...SONGS.keys(), ...(kit.info.crate ?? []).map(({ id }) => id)];
    const current = (kit.info.decks[d].next ?? kit.info.decks[d]).song;
    const other = kit.info.decks[1 - d].song;
    let index = (ids.indexOf(current) + 1) % ids.length;
    if (ids[index] === other) {
      index = (index + 1) % ids.length;
    }
    kit.send({ t: 'deck', d, act: 'load', song: ids[index] });
  }

  const spin = [0, 0];
  let scratchedAt = -1e9;
  function scratch(d, speed) {
    const now = performance.now();
    if (now - scratchedAt > 85) {
      scratchedAt = now;
      if (sounding() && mixer.ready()) {
        mixer.scratch(d, speed);
      }
      kit.send({ t: 'scratch', d, v: speed });
    }
  }
  let autoScratch = 0;
  function holdScratch(on) {
    clearInterval(autoScratch);
    if (on) {
      let direction = 1;
      const move = () => {
        direction = -direction;
        spin[kit.info.lead] += direction * 0.7;
        scratch(kit.info.lead, direction * (0.4 + Math.random() * 0.6));
      };
      move();
      autoScratch = setInterval(move, Math.max(95, stepLength()));
    }
  }

  function pad(n) {
    if (n !== 1 && sounding() && mixer.ready()) {
      mixer.pad(n);
    }
    kit.send({ t: 'pad', n });
    kit.vibrate(20);
  }

  /* ---------- Melody ---------- */

  const down = new Map();
  /** Plays a tone as long as the source (key or finger) holds it. */
  function press(source, tone) {
    const before = down.get(source);
    if (before && before.tone === tone) {
      return;
    }
    lift(source);
    // Drums have one sound per key and no higher octave.
    const n = voice === DRUMS ? tone : Math.min(19, tone + octave * 5);
    if ([...down.values()].some((held) => held.n === n && held.k === voice)) {
      return;
    }
    down.set(source, { tone, n, k: voice });
    if (sounding() && mixer.ready()) {
      mixer.press(`me:${n}`, n, voice);
    }
    kit.send({ t: 'note', n, k: voice, on: true, s: Math.round(position() * 100) / 100 });
    kit.vibrate(8);
    renderTones();
  }

  function lift(source) {
    const held = down.get(source);
    if (held) {
      down.delete(source);
      mixer?.release(`me:${held.n}`);
      kit.send({ t: 'note', n: held.n, k: held.k, on: false, s: Math.round(position() * 100) / 100 });
      renderTones();
    }
  }

  function letGo() {
    [...down.keys()].forEach(lift);
    roll(0, false);
    roll(1, false);
    rise(false);
    throwEcho(false);
    holdScratch(false);
    arrows.clear();
  }

  function chooseVoice(next) {
    voice = (next + VOICES.length) % VOICES.length;
    renderVoices();
  }

  /* ---------- Keyboard ---------- */

  const TONE_KEYS = ['KeyA', 'KeyS', 'KeyD', 'KeyF', 'KeyG', 'KeyH', 'KeyJ', 'KeyK', 'KeyL', 'Semicolon'];
  const arrows = new Set();
  const deckAct = (d, act) => kit.send({ t: 'deck', d, act });
  const KEYS = {
    KeyQ: [() => deckAct(0, 'play')], KeyW: [() => nextRecord(0)], KeyE: [() => deckAct(0, 'jump')], KeyR: [() => roll(0, true), () => roll(0, false)],
    KeyP: [() => deckAct(1, 'play')], KeyO: [() => nextRecord(1)], KeyI: [() => deckAct(1, 'jump')], KeyU: [() => roll(1, true), () => roll(1, false)],
    KeyZ: [() => holdScratch(true), () => holdScratch(false)], KeyX: [() => pad(0)], KeyB: [() => throwEcho(true), () => throwEcho(false)], KeyN: [() => pad(1)],
    KeyM: [() => kit.send({ t: 'rec' })], Comma: [() => pad(2)], Period: [() => pad(3)], Slash: [() => kit.send({ t: 'wipe' })],
    BracketRight: [() => kit.send({ t: 'tempo', v: 1 })], Backslash: [() => kit.send({ t: 'tempo', v: -1 })],
    Space: [() => rise(true), () => rise(false)],
    Digit1: [() => toggleStem(0, 1)], Digit2: [() => toggleStem(0, 2)], Digit3: [() => toggleStem(0, 4)], Digit4: [() => toggleStem(0, 8)],
    Digit5: [() => chooseVoice(voice - 1)], Digit6: [() => chooseVoice(voice + 1)],
    Digit7: [() => toggleStem(1, 1)], Digit8: [() => toggleStem(1, 2)], Digit9: [() => toggleStem(1, 4)], Digit0: [() => toggleStem(1, 8)],
  };
  addEventListener('keydown', (event) => {
    const typing = event.target instanceof HTMLTextAreaElement || (event.target instanceof HTMLInputElement && event.target.type !== 'range');
    if (!kit.myId || !kit.info.decks || typing || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    const { code } = event;
    const tone = TONE_KEYS.indexOf(code);
    const arrow = code.startsWith('Arrow');
    if (tone < 0 && !arrow && !KEYS[code] && !code.startsWith('Shift')) {
      if (code === 'Escape') {
        $('crate').hidden = true;
      }
      return;
    }
    event.preventDefault();
    if (event.repeat) {
      return;
    }
    if (tone >= 0) {
      press(code, tone);
    } else if (arrow) {
      arrows.add(code);
    } else if (code.startsWith('Shift')) {
      octave = 1;
      renderTones();
    } else {
      KEYS[code][0]();
    }
  });
  addEventListener('keyup', ({ code }) => {
    if (TONE_KEYS.includes(code)) {
      lift(code);
    } else if (code.startsWith('Shift')) {
      octave = 0;
      renderTones();
    } else {
      arrows.delete(code);
      if (kit.myId) {
        KEYS[code]?.[1]?.();
      }
    }
  });
  addEventListener('blur', letGo);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      letGo();
    }
  });

  /** Filters that a key has moved; they jump back when the key is released. */
  const springs = [false, false];
  function moveByKeys(dt) {
    const side = (arrows.has('ArrowRight') ? 1 : 0) - (arrows.has('ArrowLeft') ? 1 : 0);
    if (side) {
      turn('cross', desk.cross + side * dt * 1.5);
    }
    const climb = (arrows.has('ArrowUp') ? 1 : 0) - (arrows.has('ArrowDown') ? 1 : 0);
    [0, 1].forEach((d) => {
      const value = desk.filters[d];
      if (climb && d === kit.info.lead) {
        springs[d] = true;
        turn(`filter${d}`, value + climb * dt * 1.1);
      } else if (springs[d]) {
        const next = Math.abs(value) < dt * 6 ? 0 : value - Math.sign(value) * dt * 6;
        springs[d] = next !== 0;
        turn(`filter${d}`, next);
      }
    });
  }

  /* ---------- Buttons ---------- */

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  const keycap = (letter) => kit.element('kbd', letter);
  /** A button that acts when it is pressed and, if wanted, when it is released. */
  function wire(button, start, stop) {
    button.addEventListener('pointerdown', (event) => {
      event.preventDefault();
      kit.audio.ctx?.resume();
      if (stop) {
        button.setPointerCapture(event.pointerId);
      }
      start();
    });
    if (stop) {
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
        button.addEventListener(type, stop);
      }
    }
  }
  const pressed = (button, on) => button.setAttribute('aria-pressed', String(Boolean(on)));

  const decks = [...document.querySelectorAll('.deck')].map((node, d) => {
    const find = (act) => node.querySelector(`[data-act=${act}]`);
    const stems = STEMS.map(([bit, label], i) => {
      const button = kit.element('button', label);
      button.append(keycap(d ? '7890'[i] : '1234'[i]));
      wire(button, () => toggleStem(d, bit));
      node.querySelector('.stems').append(button);
      return button;
    });
    find('crate').addEventListener('click', () => openCrate(d));
    wire(find('play'), () => deckAct(d, 'play'));
    wire(find('jump'), () => deckAct(d, 'jump'));
    wire(find('roll'), () => roll(d, true), () => roll(d, false));
    find('play').append(kit.element('span', '▶ Start'), keycap(d ? 'P' : 'Q'));
    find('jump').append(kit.element('span', '⏭ Sprung'), keycap(d ? 'I' : 'E'));
    find('roll').append(kit.element('span', '🔁 Loop'), keycap(d ? 'U' : 'R'));
    const filter = node.querySelector('input');
    filter.addEventListener('input', () => turn(`filter${d}`, filter.valueAsNumber));
    filter.addEventListener('dblclick', () => turn(`filter${d}`, 0));
    const disc = node.querySelector('.disc');
    let angle = null;
    const angleOf = (event) => {
      const box = disc.getBoundingClientRect();
      return Math.atan2(event.clientY - box.top - box.height / 2, event.clientX - box.left - box.width / 2);
    };
    disc.addEventListener('pointerdown', (event) => {
      disc.setPointerCapture(event.pointerId);
      angle = angleOf(event);
    });
    disc.addEventListener('pointermove', (event) => {
      if (angle !== null) {
        const next = angleOf(event);
        const change = Math.atan2(Math.sin(next - angle), Math.cos(next - angle));
        angle = next;
        spin[d] += change;
        if (Math.abs(change) > 0.03) {
          scratch(d, Math.max(-1, Math.min(1, change * 3.5)));
        }
      }
    });
    for (const type of ['pointerup', 'pointercancel']) {
      disc.addEventListener(type, () => {
        angle = null;
      });
    }
    return { node, stems, filter, disc: disc.getContext('2d'), title: find('crate'), play: find('play'), roll: find('roll') };
  });
  const cross = $('cross');
  cross.addEventListener('input', () => turn('cross', cross.valueAsNumber));
  for (const slider of document.querySelectorAll('#desk input')) {
    slider.addEventListener('change', () => slider.blur());
  }
  wire($('drop'), () => rise(true), () => rise(false));
  $('drop').children[1].append('DROP', keycap('Leertaste'));
  for (const button of $('tempo').querySelectorAll('button')) {
    wire(button, () => kit.send({ t: 'tempo', v: Number(button.dataset.v) }));
  }

  const PADS = [
    ['💿', 'Scratch', 'Y', () => holdScratch(true), () => holdScratch(false)], ['📯', 'Lufthorn', 'X', () => pad(0)], ['🗻', 'Echo', 'B', () => throwEcho(true), () => throwEcho(false)],
    ['🛑', 'Bremse', 'N', () => pad(1)], ['🗣️', 'Hey!', ',', () => pad(2)], ['🔫', 'Laser', '.', () => pad(3)],
  ].map(([icon, label, key, start, stop]) => {
    const button = document.createElement('button');
    button.append(kit.element('span', icon), ` ${label}`, keycap(key));
    wire(button, start, stop);
    $('pads').append(button);
    return button;
  });

  const voices = VOICES.map((label, index) => {
    const button = kit.element('button', label);
    wire(button, () => chooseVoice(index));
    return button;
  });
  const record = document.createElement('button');
  record.id = 'rec';
  record.append(kit.element('span', ''), keycap('M'));
  wire(record, () => kit.send({ t: 'rec' }));
  const wipe = kit.element('button', '🗑 Löschen');
  wipe.append(keycap('-'));
  wire(wipe, () => kit.send({ t: 'wipe' }));
  $('voices').append(...voices, record, wipe);
  function renderVoices() {
    voices.forEach((button, index) => pressed(button, index === voice));
    $('tones').style.setProperty('--c', VOICE_COLORS[voice]);
    tones.forEach((node, tone) => text(node.lastChild, voice === DRUMS ? DRUM_NAMES[tone] : ''));
  }
  const tones = 'ASDFGHJKLÖ'.split('').map((letter, tone) => {
    const node = kit.element('div', '');
    node.append(kit.element('b', kit.touch ? '♪' : letter), kit.element('small', ''));
    node.dataset.tone = tone;
    $('tones').append(node);
    return node;
  });
  function renderTones() {
    const active = new Set([...down.values()].map((held) => held.tone));
    tones.forEach((node, tone) => {
      node.classList.toggle('on', active.has(tone));
      node.style.opacity = octave ? 0.85 : 1;
    });
  }
  const toneAt = (event) => document.elementFromPoint(event.clientX, event.clientY)?.dataset?.tone;
  $('tones').addEventListener('pointerdown', (event) => {
    event.preventDefault();
    kit.audio.ctx?.resume();
    if (event.target.dataset.tone) {
      // Touch would otherwise keep all moves on the first key, and sliding over the keys should play.
      event.target.releasePointerCapture?.(event.pointerId);
      press(event.pointerId, Number(event.target.dataset.tone));
    }
  });
  addEventListener('pointermove', (event) => {
    if (down.has(event.pointerId)) {
      const tone = toneAt(event);
      if (tone !== undefined) {
        press(event.pointerId, Number(tone));
      }
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => lift(event.pointerId));
  }

  const tabs = [['decks', '🎚️ Decks'], ['keys', '🎹 Melodie'], ['pads', '💥 Effekte']].map(([page, label]) => {
    const button = kit.element('button', label);
    button.addEventListener('click', () => {
      letGo();
      $('desk').dataset.page = page;
      tabs.forEach((other) => pressed(other, other === button));
      layout();
    });
    $('tabs').append(button);
    return button;
  });
  pressed(tabs[0], true);

  const chords = createChords(kit, tools, bandGrips(tools), follow, sheet, recipes, () => desk.stems);

  /* ---------- Light show ---------- */

  const dropped = { at: -1e9, power: 0 };
  let coming = null;
  let dark = -1e9;
  const marks = [];
  /** Remembers something short that the lamps should show. */
  function mark(type, value = 0, color = 0) {
    marks.push({ type, at: position(), value, color });
    marks.splice(0, marks.length - 12);
  }
  /** Only one browser may measure the sound for everybody: the one of the host, at a computer. */
  const hearing = () => Boolean(!kit.touch && kit.info.players.find(({ id }) => id === kit.myId)?.host && sounding() && mixer.ready());
  const BANDS = [[1, 5], [6, 60], [90, 340]];
  const ranges = [0, 1, 2, 3].map(() => looks.autoLevel());
  const heardBins = new Uint8Array(512);
  let ear = null;
  let heard = null;
  setInterval(() => {
    const { lamps, strip } = kit.info;
    const listens = ({ mode, dim, hue, by }) => mode === 1 && ((dim > 1 && dim < 6) || (hue > 1 && by > 1 && by < 6));
    if (!strip || !(lightDesk.shown() || [strip, ...lamps].some(listens)) || !hearing()) {
      heard = null;
      return;
    }
    if (!ear) {
      ear = kit.audio.ctx.createAnalyser();
      ear.fftSize = 1024;
      ear.smoothingTimeConstant = 0;
      mixer.analyser.connect(ear);
    }
    ear.getByteFrequencyData(heardBins);
    const raw = BANDS.map(([from, to]) => heardBins.subarray(from, to).reduce((sum, value) => sum + value, 0) / (to - from) / 255);
    // The volume counts bass, mids and highs alike.
    raw.push((raw[0] + raw[1] + raw[2]) / 3);
    heard = raw.map((value, i) => Math.round(ranges[i](value, 0.033) * 100) / 100);
    kit.send({ t: 'levels', v: heard });
  }, 33);
  const levels = () => {
    const step = Math.floor(position());
    return [kit.info.decks && follow.harmony(kit.info, step).deck >= 0 ? 1 : 0, ...(heard ?? state?.l ?? [0, 0, 0, 0])];
  };
  lightDesk = createLightDesk(kit, looks, {
    wled: () => lights.wled, enter: () => lights.enter(), preview: (look, id) => lights.preview(look, id), levels, now: position, hearing,
  });
  lights = createLightShow(kit, deckLights(follow, recipes), looks, lightDesk.toggle, levels, (id) => state?.h?.[id] ?? 0, () => {
    if (!kit.info.decks || offset === null) {
      return null;
    }
    const now = position();
    const { drop } = kit.info;
    // The server forgets the drop when it happens, so it has to be noted before.
    coming = drop ?? coming;
    if (coming && now >= coming.at) {
      Object.assign(dropped, coming);
      coming = null;
    }
    return { info: kit.info, now, stems: desk.stems, hype: state?.hype ?? 0.5, dropped, marks, dark };
  });

  /* ---------- Arduino and Stream Deck ---------- */

  {
    const mine = () => kit.info.players.find((p) => p.id === kit.myId)?.rec;
    const actions = {
      drop: { icon: '💥', label: 'DROP', name: 'DROP (halten, loslassen)', color: '#ff3d8b', start: () => rise(true), stop: () => rise(false), on: () => Boolean(kit.info.rise || kit.info.drop), text: () => (kit.info.rise ? 'LOSLASSEN' : 'DROP') },
      scratch: { icon: '💿', label: 'Scratch', color: '#ffffff', start: () => holdScratch(true), stop: () => holdScratch(false) },
      horn: { icon: '📯', label: 'Horn', color: '#ffcf3a', start: () => pad(0) },
      echo: { icon: '🗻', label: 'Echo', color: '#8fd3ff', start: () => throwEcho(true), stop: () => throwEcho(false), on: () => echoLevel() > 0 },
      brake: { icon: '🛑', label: 'Bremse', color: '#ff5454', start: () => pad(1) },
      hey: { icon: '📣', label: 'Hey!', color: '#ffb35a', start: () => pad(2) },
      laser: { icon: '🔫', label: 'Laser', color: '#8df0b0', start: () => pad(3) },
      rec: { icon: '⏺', label: 'Aufnahme', color: '#ff5454', start: () => kit.send({ t: 'rec' }), on: () => Boolean(mine()) },
      wipe: { icon: '🗑', label: 'Löschen', name: 'Eigene Aufnahme löschen', color: '#b79bff', start: () => kit.send({ t: 'wipe' }), on: () => false },
      voice: { icon: '🎹', label: 'Instrument', name: 'Nächstes Instrument', color: '#ff7ad9', start: () => chooseVoice(voice + 1), text: () => VOICES[voice].split(' ')[1] },
      slower: { icon: '🐢', label: 'Tempo −', color: '#c86bff', start: () => kit.send({ t: 'tempo', v: -1 }) },
      light: { icon: '💡', label: 'Lichtpult', color: '#ffe27a', start: lightDesk.toggle, on: lightDesk.shown },
      black: { icon: '⬛', label: 'Blackout', name: 'Licht: Blackout', color: '#ffffff', start: lightDesk.black, on: () => kit.info.black },
      ...Object.fromEntries(Object.keys(looks.PRESETS).map((name, i) => {
        const [icon, ...words] = name.split(' ');
        return [`look${i}`, { icon, label: words.join(' '), name: `Licht: ${words.join(' ')}`, color: '#ffe27a', start: () => lightDesk.use(name) }];
      })),
      pace: { icon: '⏳', label: 'Akkordtempo', name: 'Akkorde über 1 oder 2 Takte', color: '#c86bff', start: () => kit.send({ t: 'pace', n: kit.info.pace === 2 ? 1 : 2 }), on: () => kit.info.pace === 2, text: () => (kit.info.pace === 2 ? '2 Takte' : '1 Takt') },
      chords: { icon: '🎼', label: 'Akkorde', name: 'Akkorde anzeigen', color: '#c86bff', start: chords.toggle, on: chords.shown },
      faster: { icon: '🐇', label: 'Tempo +', color: '#c86bff', start: () => kit.send({ t: 'tempo', v: 1 }) },
    };
    for (const d of [0, 1]) {
      const letter = 'AB'[d];
      const color = DECK_COLORS[d];
      const deck = () => kit.info.decks?.[d];
      Object.assign(actions, {
        [`play${d}`]: { icon: '⏯', label: `${letter} Start`, color, start: () => deckAct(d, 'play'), on: () => Boolean((deck()?.next ?? deck())?.on), text: () => `${letter} ${(deck()?.next ?? deck())?.on ? 'läuft' : 'Start'}` },
        [`next${d}`]: { icon: '💽', label: `${letter} Platte`, name: `${letter} nächste Platte`, color, start: () => nextRecord(d) },
        [`jump${d}`]: { icon: '⏭', label: `${letter} Sprung`, color, start: () => deckAct(d, 'jump') },
        [`roll${d}`]: { icon: '🔁', label: `${letter} Loop`, color, start: () => roll(d, true), stop: () => roll(d, false), on: () => Boolean(deck()?.roll) },
      });
      STEMS.forEach(([bit, label], i) => {
        actions[`stem${d}-${bit}`] = { icon: ['🥁', '🎸', '🎼', '🎺'][i], label: `${letter} ${label}`, color, start: () => toggleStem(d, bit), on: () => (desk.stems[d] & bit) !== 0 };
      });
    }
    let asked = 0;
    createGear(kit, gear, {
      actions,
      ready: () => Boolean(kit.myId && kit.info.decks),
      lead: () => kit.info.lead ?? 0,
      turn,
      tempo(value) {
        const bpm = Math.round(TEMPO[0] + value * (TEMPO[1] - TEMPO[0]));
        if (bpm !== asked) {
          asked = bpm;
          unsent.set('tempo', { t: 'tempo', bpm });
        }
      },
      light: lightDesk.bright,
      level(key, value) {
        // A little rest at the start, so that a knob turned down is really off.
        const v = Math.max(0, (value - 0.04) / 0.96);
        desk[key === 'saw' ? 'saw' : 'echoKnob'] = v;
        if (key === 'saw' || !desk.echo) {
          unsent.set(key, { t: key, v });
        }
        applyControls();
      },
      scratch(d, move) {
        spin[d] += move * 7;
        scratch(d, Math.max(-1, Math.min(1, move * 4.5)));
      },
    });
  }

  /* ---------- Records and own files ---------- */

  const songOf = (id) => SONGS[id] ?? (kit.info.crate ?? []).find((own) => own.id === id) ?? null;
  const OWN_COLOR = '#e8ecff';
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'audio/*,.mp3,.m4a,.ogg,.wav,.flac';
  let target = 0;
  let notice = '';
  const shelf = createShelf();
  /** Own songs that this browser keeps. */
  let kept = [];
  let forgetting = 0;
  let loading = false;
  async function readShelf() {
    // Without storage the game works as before, own songs are just gone after the round.
    kept = await shelf.list().catch(() => []);
    if (!$('crate').hidden) {
      renderCrate();
    }
  }
  readShelf();
  /** The server shortens names, so both sides have to look at the same part. */
  const titleOf = (name) => [...name.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 40).join('') || 'Ohne Namen';
  const same = (song, own) => song.name === own.name && Math.abs(song.bpm - own.bpm) < 0.001 && song.root === own.root;
  $('crate').addEventListener('click', (event) => {
    if (event.target === $('crate')) {
      $('crate').hidden = true;
    }
  });

  function openCrate(d) {
    target = d;
    notice = '';
    forgetting = 0;
    renderCrate();
    $('crate').hidden = false;
  }

  /** Button that takes a song off the shelf. It asks once more, because the file may not be at hand any longer. */
  function forgetButton(song) {
    const button = kit.element('button', forgetting === song.key ? 'Wirklich löschen?' : '🗑');
    button.ariaLabel = `${song.name} aus diesem Browser löschen`;
    button.addEventListener('click', async () => {
      if (forgetting !== song.key) {
        forgetting = song.key;
        renderCrate();
        return;
      }
      forgetting = 0;
      await shelf.remove(song.key).catch(() => {});
      readShelf();
    });
    return button;
  }

  function renderCrate() {
    const row = (id, name, detail, color, act) => {
      const button = document.createElement('button');
      button.style.setProperty('--c', color);
      button.append(kit.element('i', ''), kit.element('span', name), kit.element('small', detail));
      button.addEventListener('click', act ?? (() => {
        kit.send({ t: 'deck', d: target, act: 'load', song: id });
        $('crate').hidden = true;
      }));
      return button;
    };
    const own = (kit.info.crate ?? []).flatMap((song) => {
      const tune = kit.element('div', '');
      tune.className = 'tune';
      tune.append(...[['◀ Takt', -0.04], ['½ Schlag', 0.5], ['1 Schlag', 1], ['Takt ▶', 0.04]].map(([label, v]) => {
        const button = kit.element('button', label);
        button.addEventListener('click', () => kit.send({ t: 'tune', id: song.id, v }));
        return button;
      }));
      const mine = kept.find((entry) => same(entry, song));
      if (mine) {
        tune.append(forgetButton(mine));
      }
      return [row(song.id, song.name, `${Math.round(song.bpm)} BPM`, OWN_COLOR), tune];
    });
    const waiting = kept.filter((song) => !(kit.info.crate ?? []).some((entry) => same(song, entry))).sort((a, b) => a.name.localeCompare(b.name, 'de'));
    const shelved = waiting.map((song) => {
      const line = kit.element('div', '');
      line.className = 'kept';
      line.append(row(0, song.name, `${Math.round(song.bpm)} BPM`, OWN_COLOR, () => bringKept(song)), forgetButton(song));
      return line;
    });
    const add = kit.element('button', '📁 Eigene Musikdatei laden (MP3 und andere)');
    add.className = 'own';
    add.addEventListener('click', () => picker.click());
    const close = kit.element('button', 'Zurück');
    close.addEventListener('click', () => {
      $('crate').hidden = true;
    });
    const title = kit.element('h2', `Platte für Deck ${'AB'[target]}`);
    title.className = 'big';
    $('crate').firstElementChild.replaceChildren(
      title, ...own, ...shelved, add, kit.element('p', notice || 'Tempo, Tonart und Akkorde werden erkannt. Eigene Songs bleiben in diesem Browser gespeichert, hören können sie nur Leute in eurer Lobby. Klingt einer daneben, hilft „Takt“.'),
      ...SONGS.map((song, id) => row(id, song.name, `${song.style}, ${song.bpm} BPM`, song.color)), close,
    );
  }

  function tell(message) {
    notice = message;
    renderCrate();
  }

  /** Turns a file into sound. Phones get one channel, because long songs need a lot of memory. */
  async function decode(bytes) {
    const audio = kit.audio.ctx;
    const full = await audio.decodeAudioData(bytes);
    const mono = new Float32Array(full.length);
    for (let c = 0; c < full.numberOfChannels; c++) {
      const channel = full.getChannelData(c);
      for (let i = 0; i < mono.length; i++) {
        mono[i] += channel[i] / full.numberOfChannels;
      }
    }
    const hop = Math.floor(full.sampleRate / 50);
    const peaks = new Float32Array(Math.ceil(mono.length / hop));
    for (let i = 0; i < mono.length; i++) {
      peaks[Math.floor(i / hop)] = Math.max(peaks[Math.floor(i / hop)], Math.abs(mono[i]));
    }
    let data = full;
    if (kit.touch) {
      data = audio.createBuffer(1, mono.length, full.sampleRate);
      data.copyToChannel(mono, 0);
    }
    // Files are as loud as the built-in songs, whatever they come from.
    const power = mono.reduce((sum, value) => sum + value * value, 0) / mono.length;
    data.level = Math.min(3, Math.max(0.25, 0.26 / Math.sqrt(power + 1e-6)));
    return { data, mono, peaks };
  }

  /** Hands a file to everybody in the lobby and puts it on the deck. Returns whether that worked. */
  async function bring(bytes, { data, peaks }, song) {
    const deck = target;
    const lobby = new URLSearchParams(location.search).get('lobby') ?? '';
    const response = await fetch(`/song/platten~${encodeURIComponent(lobby)}`, { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: bytes });
    const answer = await response.json().catch(() => ({}));
    if (!response.ok || !answer.id) {
      tell(response.status === 409 ? 'Alle vier Plätze sind belegt und laufen gerade.' : `Der Server nimmt die Datei nicht an (${response.status}). Vielleicht ist sie zu groß.`);
      return false;
    }
    const { name, bpm, beat, first, root, chords, seconds } = song;
    files.set(answer.id, { data, peaks });
    kit.send({ t: 'own', id: answer.id, name, bpm, beat, first, root, chords, seconds });
    kit.send({ t: 'deck', d: deck, act: 'load', song: answer.id });
    $('crate').hidden = true;
    return true;
  }

  /** Puts a song from the shelf on the deck. */
  async function bringKept(song) {
    if (loading || !kit.audio.ctx) {
      return;
    }
    loading = true;
    try {
      tell(`Ich hole „${song.name}“ …`);
      const bytes = await shelf.bytes(song.key);
      await bring(bytes, await decode(bytes.slice(0)), song);
    } catch {
      tell('Der Song ließ sich nicht laden. Lösch ihn hier und wähl die Datei neu aus.');
    } finally {
      loading = false;
    }
  }

  picker.addEventListener('change', async () => {
    const [file] = picker.files;
    picker.value = '';
    if (!file || !kit.audio.ctx || loading) {
      return;
    }
    if (file.size > 25e6) {
      tell('Die Datei ist zu groß, mehr als 25 MB gehen nicht.');
      return;
    }
    loading = true;
    try {
      tell('Ich höre rein und suche Takt und Akkorde …');
      const bytes = await file.arrayBuffer();
      const { data, mono, peaks } = await decode(bytes.slice(0));
      if (data.duration < 8 || data.duration > 1190) {
        tell('Der Song muss zwischen 8 Sekunden und 20 Minuten lang sein.');
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 30));
      const heard = listenTo(mono, data.sampleRate);
      tell('Gefunden, ich schicke ihn an die anderen …');
      const song = { name: titleOf(file.name.replace(/\.\w+$/, '')), ...heard, first: heard.beat, seconds: data.duration, size: file.size };
      if (!kept.some((entry) => same(entry, song) && entry.size === song.size)) {
        await shelf.add(song, bytes).then(readShelf, () => kit.feed('Der Browser konnte den Song nicht speichern, er bleibt nur für diese Runde'));
      }
      await bring(bytes, { data, peaks }, song);
    } catch {
      tell('Damit kann der Browser nichts anfangen. Am sichersten sind MP3-Dateien ohne Kopierschutz.');
    } finally {
      loading = false;
    }
  });

  /** Gets the files that others have brought along. */
  function fetchFiles() {
    const wanted = (kit.info.crate ?? []).map(({ id }) => id);
    [...files.keys()].filter((id) => !wanted.includes(id) && files.get(id).known).forEach((id) => files.delete(id));
    for (const id of wanted) {
      const entry = files.get(id);
      if (entry) {
        entry.known = true;
      } else if (kit.myId && kit.audio.ctx) {
        files.set(id, { known: true });
        const lobby = new URLSearchParams(location.search).get('lobby') ?? '';
        fetch(`/song/platten~${encodeURIComponent(lobby)}/${id}`)
          .then((response) => (response.ok ? response.arrayBuffer() : Promise.reject(new Error('gone'))))
          .then(decode)
          .then(({ data, peaks }) => files.set(id, { data, peaks, known: true }))
          .catch(() => kit.feed('Ein Song ließ sich nicht laden'));
      }
    }
    // Corrections of the first beat are worth keeping as well.
    for (const own of kit.info.crate ?? []) {
      const mine = kept.find((entry) => same(entry, own));
      if (mine && mine.beat !== own.beat) {
        mine.beat = own.beat;
        shelf.update(mine).catch(() => {});
      }
    }
    if (!$('crate').hidden) {
      renderCrate();
    }
  }

  /* ---------- Events and display ---------- */

  let bannerTimer = 0;
  function announce(head, sub, time = 2200) {
    kit.banner(head, sub);
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => kit.banner('', ''), time);
  }

  function handleEvent([type, a, b, c, d]) {
    if (type === 'note' && d) {
      mark('note', b, c);
    } else if (type === 'pad' && ['horn', '', 'hey', 'laser'][b]) {
      mark(['horn', '', 'hey', 'laser'][b]);
    } else if (type === 'scratch') {
      mark('scratch', c);
    } else if (type === 'brake') {
      dark = b;
    }
    const audible = a !== kit.myId && sounding() && mixer.ready();
    if (type === 'note' && audible) {
      if (d) {
        mixer.press(`${a}:${b}`, b, c);
      } else {
        mixer.release(`${a}:${b}`);
      }
    } else if (type === 'pad' && audible) {
      mixer.pad(b);
    } else if (type === 'scratch' && a !== kit.myId) {
      spin[b] += c * 0.7;
      if (audible) {
        mixer.scratch(b, c);
      }
    } else if (type === 'brake') {
      if (sounding() && mixer.ready()) {
        mixer.brake(Math.max(0.3, ((b - position()) * stepLength()) / 1000));
      }
    } else if (type === 'off') {
      for (let n = 0; n < 20; n++) {
        mixer?.release(`${a}:${n}`);
      }
    } else if (type === 'load') {
      kit.feed(`${nameOf(a)} legt „${songOf(c)?.name ?? 'eine eigene Platte'}“ auf Deck ${'AB'[b]}`);
    } else if (type === 'own') {
      kit.feed(`${nameOf(a)} hat „${b}“ mitgebracht`);
    } else if (type === 'wipe') {
      kit.feed(`${nameOf(a)} löscht die Aufnahme`);
    } else if (type === 'drop') {
      party = 1;
      confetti(30 + b * 90);
      announce(b > 0.9 ? 'DROP!!!' : 'DROP!', b > 0.9 ? 'Das ganze Haus wackelt' : `${nameOf(a)} lässt es krachen`, 1500);
      kit.vibrate([60, 30, 120]);
    } else if (type === 'wish') {
      announce('Wunsch erfüllt!', `${a} neue Gäste`, 1800);
      confetti(26);
    } else if (type === 'boo') {
      announce('Buuuh!', 'Den Wunsch hat keiner erfüllt', 1600);
    } else if (type === 'level') {
      announce(PLACES[a], 'So viele Leute! Die Party wächst', 3200);
      confetti(80);
    }
  }

  function renderHud() {
    text($('guestCount'), `${state.guests.toLocaleString('de')} Gäste`);
    text($('place'), PLACES[state.level] + (state.to ? `, ab ${state.to.toLocaleString('de')} wird’s größer` : ''));
    $('mood').firstElementChild.style.transform = `scaleX(${state.hype})`;
    const { wish } = state;
    $('wish').hidden = !wish;
    if (wish) {
      text($('wish').firstElementChild, wish[0]);
      $('wish').classList.toggle('ok', wish[2] > 0);
      $('wish').lastElementChild.firstElementChild.style.transform = `scaleX(${wish[2] > 0 ? wish[2] : wish[1]})`;
    }
  }

  function renderControls() {
    if (document.activeElement !== cross && cross.valueAsNumber !== desk.cross) {
      cross.valueAsNumber = desk.cross;
    }
    decks.forEach(({ stems, filter }, d) => {
      stems.forEach((button, i) => pressed(button, desk.stems[d] & STEMS[i][0]));
      if (document.activeElement !== filter && filter.valueAsNumber !== desk.filters[d]) {
        filter.valueAsNumber = desk.filters[d];
      }
    });
    pressed(PADS[2], echoLevel() > 0);
  }

  function renderDesk() {
    if (!kit.info.decks) {
      return;
    }
    kit.info.decks.forEach((deck, d) => {
      const { title, play, roll: button } = decks[d];
      const { song: id, on } = deck.next ?? deck;
      const song = songOf(id);
      text(title.firstElementChild, song?.name ?? '…');
      text(title.lastElementChild, `${song?.style ?? 'Mitgebracht'}, ${kit.touch ? 'antippen zum Wechseln' : 'Klick: Plattenkiste'}`);
      pressed(play, on);
      text(play.firstElementChild, on ? '⏹ Stopp' : '▶ Start');
      pressed(button, deck.roll);
    });
    text($('tempo').children[1], `${kit.info.bpm} BPM`);
  }

  function renderRecording(now) {
    const mine = kit.info.players.find((p) => p.id === kit.myId)?.rec;
    record.classList.toggle('on', Boolean(mine));
    text(record.firstElementChild, !mine ? '⏺ Aufnahme' : now < mine.from ? `Gleich … ${Math.ceil((mine.from - now) / 4)}` : `Spiel! ${Math.max(1, Math.ceil((mine.to - now) / 4))}`);
    wipe.style.opacity = kit.info.loop?.length ? 1 : 0.45;
    const { rise: up, drop } = kit.info;
    const share = up ? Math.min(1, (now - up.start) / (BAR * 4)) : 0;
    $('drop').firstElementChild.style.transform = `scaleX(${share})`;
    text($('drop').children[1].firstChild, drop ? 'GLEICH …' : up ? (share >= 1 ? 'LOSLASSEN!' : 'HALTEN …') : 'DROP');
  }

  /* ---------- Wave display and records ---------- */

  const waves = $('waves');
  const waveCtx = waves.getContext('2d');
  /** Height of every step of a built-in song as [strength of the beat, strength of the rest]. */
  const shapes = SONGS.map((song) => {
    const lead = song.lead[1].split(' ');
    const bass = song.bass[1].split(' ');
    return Array.from({ length: TOTAL }, (_, s) => {
      const { mask } = SECTIONS[Math.floor(s / SECTION)];
      const drums = mask & 1 ? Math.max(...Object.entries(song.drums).map(([key, pattern]) => (pattern[s % 16] === '.' ? 0 : { k: 1, s: 0.8, c: 0.72, h: 0.3, o: 0.4, p: 0.35 }[key]))) : 0;
      const tonal = (mask & 2 && bass[s % bass.length] !== '.' ? 0.34 : 0) + (mask & 4 && song.stab[1][s % 16] !== '.' ? 0.2 : 0) + (mask & 8 && lead[s % lead.length] !== '.' ? 0.26 : 0);
      return [drums, tonal];
    });
  });

  function drawWaves(now) {
    const { width, height } = waves;
    const scale = height / (waves.clientHeight || 1);
    waveCtx.clearRect(0, 0, width, height);
    const middle = height / 2;
    const w = Math.max(5, Math.min(13, waves.clientWidth / 90)) * scale;
    const reach = Math.ceil(width / 2 / w) + 1;
    kit.info.decks.forEach((deck, d) => {
      const base = Math.floor(now);
      const loudness = Math.cos(((d === 0 ? 1 + desk.cross : 1 - desk.cross) * Math.PI) / 4);
      for (let i = -reach; i <= reach; i++) {
        const step = base + i;
        const plan = deck.next && step >= deck.next.at ? { ...deck.next, roll: null } : deck;
        const x = width / 2 + (step - now) * w;
        if (step % 4 === 0) {
          waveCtx.fillStyle = step % 16 === 0 ? '#ffffff55' : '#ffffff1c';
          waveCtx.fillRect(x, d ? middle : 0, scale, middle);
        }
        const place = follow.songStep(plan, step);
        const own = SONGS[plan.song] ? null : songOf(plan.song);
        waveCtx.globalAlpha = plan.on ? 0.3 + 0.7 * loudness : 0.16;
        if (own) {
          const peaks = files.get(own.id)?.peaks;
          if (peaks) {
            waveCtx.fillStyle = OWN_COLOR;
            for (let q = 0; q < 3; q++) {
              const s = (((place + q / 3) % own.steps) + own.steps) % own.steps;
              const strength = peaks[Math.floor((own.beat + (s * 15) / own.bpm) * 50)] ?? 0;
              waveCtx.fillRect(x + (q * w) / 3, d ? middle + scale : middle - scale - strength * middle * 0.9, w / 3 - scale * 0.5, strength * middle * 0.9);
            }
          }
        } else {
          const song = SONGS[plan.song];
          const s = ((place % TOTAL) + TOTAL) % TOTAL;
          const [beat, rest] = shapes[plan.song][s];
          const section = SECTIONS[Math.floor(s / SECTION)];
          const drums = desk.stems[d] & 1 ? beat : 0;
          const other = desk.stems[d] & 14 ? rest : 0;
          for (const [half, part] of [[0, 1], [0.5, 0.55]]) {
            const tall = Math.min(1, Math.max(drums * part, other)) * middle * 0.86;
            waveCtx.fillStyle = song.color;
            waveCtx.fillRect(x + half * w, d ? middle + scale : middle - scale - tall, w * 0.5 - scale * 0.7, tall);
            if (drums >= 1 && half === 0) {
              waveCtx.fillStyle = '#ffffff';
              waveCtx.fillRect(x, d ? middle + tall * 0.55 : middle - tall, w * 0.5 - scale * 0.7, tall * 0.45);
            }
          }
          if (s % SECTION === 0 && plan.on) {
            waveCtx.globalAlpha = 1;
            waveCtx.fillStyle = section.kind === 'drop' ? '#ff3d8b' : '#fff';
            waveCtx.fillRect(x, d ? middle : 0, 2 * scale, middle);
            waveCtx.font = `700 ${11 * scale}px ${FONT}`;
            waveCtx.textAlign = 'left';
            waveCtx.textBaseline = 'middle';
            waveCtx.fillText({ drop: 'DROP', build: 'Aufbau' }[section.kind] ?? 'Teil', x + 5 * scale, d ? height - 7 * scale : 7 * scale);
          }
        }
      }
      waveCtx.globalAlpha = 1;
      waveCtx.fillStyle = DECK_COLORS[d];
      waveCtx.fillRect(0, d ? middle + scale : 0, 4 * scale, middle - scale);
      if (deck.roll) {
        waveCtx.fillStyle = '#ffffff30';
        waveCtx.fillRect(width / 2 - w * 2, d ? middle : 0, w * 4, middle);
      }
    });
    waveCtx.fillStyle = '#fff';
    waveCtx.fillRect(width / 2 - scale, 0, 2 * scale, height);
  }

  function drawDisc(d, now) {
    const deck = kit.info.decks[d];
    const context = decks[d].disc;
    const song = songOf(deck.song);
    const r = 80;
    context.clearRect(0, 0, 160, 160);
    context.save();
    context.translate(r, r);
    context.fillStyle = '#0a0618';
    context.beginPath();
    context.arc(0, 0, r - 1, 0, TAU);
    context.fill();
    context.strokeStyle = '#ffffff14';
    context.lineWidth = 1.5;
    for (let ring = 38; ring < r - 4; ring += 6) {
      context.beginPath();
      context.arc(0, 0, ring, 0, TAU);
      context.stroke();
    }
    // Light on the grooves stands still while the record turns.
    for (const side of [0, Math.PI]) {
      context.fillStyle = '#ffffff17';
      context.beginPath();
      context.moveTo(0, 0);
      context.arc(0, 0, r - 3, side - 0.95, side - 0.45);
      context.fill();
    }
    if (deck.on) {
      spinning[d] = (now * TAU) / 32;
    }
    context.rotate(spinning[d] + spin[d]);
    context.fillStyle = song ? song.color ?? OWN_COLOR : '#888';
    context.beginPath();
    context.arc(0, 0, 31, 0, TAU);
    context.fill();
    context.fillStyle = '#0a061833';
    context.beginPath();
    context.moveTo(0, 0);
    context.arc(0, 0, 31, -0.5, 0.9);
    context.fill();
    context.fillStyle = '#0a0618';
    context.fillRect(8, -3, 18, 6);
    context.beginPath();
    context.arc(0, 0, 5, 0, TAU);
    context.fill();
    context.restore();
    context.strokeStyle = deck.on ? DECK_COLORS[d] : '#5a43a8';
    context.lineWidth = 5;
    context.beginPath();
    context.arc(r, r, r - 3, -Math.PI / 2, -Math.PI / 2 + TAU * (deck.on ? (((now / 16) % 1) + 1) % 1 : 1));
    context.stroke();
  }
  const spinning = [0, 0];

  /* ---------- The roof ---------- */

  let ground = 300;
  let party = 0;
  const bits = [];
  const spectrum = new Uint8Array(512);
  const towers = [
    { x: 0.02, columns: 6, rows: 15 }, { x: 0.17, columns: 5, rows: 10 }, { x: 0.3, columns: 6, rows: 13 }, { x: 0.55, columns: 6, rows: 12 }, { x: 0.71, columns: 5, rows: 15 }, { x: 0.85, columns: 6, rows: 11 },
  ];
  const stars = Array.from({ length: 70 }, (_, i) => ({ x: (i * 0.7548) % 1, y: ((i * 0.5698) % 1) * 0.6, r: 0.6 + ((i * 13) % 10) / 9 }));
  const crowd = Array.from({ length: 90 }, (_, i) => ({ x: (i * 0.618034) % 1, row: i % 3, size: 0.8 + ((i * 37) % 40) / 100, phase: (i * 1.7) % TAU, tint: (i * 47) % 360, wild: i % 4 === 0 }));

  function confetti(count) {
    if (kit.calm) {
      return;
    }
    for (let i = 0; i < count && bits.length < 220; i++) {
      bits.push({ x: Math.random() * innerWidth, y: ground * 0.2 * Math.random() - 20, vx: (Math.random() - 0.5) * 160, vy: 40 + Math.random() * 120, turn: Math.random() * TAU, color: `hsl(${Math.random() * 360}, 90%, 65%)`, age: 0 });
    }
  }

  function drawSky(now, beat, palette) {
    const sky = ctx.createLinearGradient(0, 0, 0, ground);
    sky.addColorStop(0, palette[0]);
    sky.addColorStop(1, palette[1]);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, innerWidth, ground);
    ctx.fillStyle = '#fff';
    for (const star of stars) {
      ctx.globalAlpha = 0.35 + 0.4 * Math.abs(Math.sin(now * 0.05 + star.x * 40));
      ctx.beginPath();
      ctx.arc(star.x * innerWidth, star.y * ground, star.r, 0, TAU);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // The moon is a disco ball, of course.
    const radius = Math.min(46, ground * 0.13);
    const x = innerWidth * 0.8;
    const y = radius + Math.max(10, ground * 0.06);
    const glow = ctx.createRadialGradient(x, y, radius * 0.6, x, y, radius * 3.4);
    glow.addColorStop(0, `rgba(205, 215, 255, ${0.3 + beat * 0.25})`);
    glow.addColorStop(1, 'rgba(205, 215, 255, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(x - radius * 4, y - radius * 4, radius * 8, radius * 8);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, TAU);
    ctx.clip();
    const rows = 9;
    for (let r = 0; r < rows; r++) {
      const v = (r + 0.5) / rows * 2 - 1;
      const half = Math.sqrt(1 - v * v) * radius;
      for (let c = 0; c < 11; c++) {
        const u = ((c + (now * 0.06) % 1) / 10.5) * 2 - 1;
        const shade = (r * 7 + (c - Math.floor(now * 0.06)) * 13) % 9;
        ctx.fillStyle = `hsl(${232 + ((shade + 9) % 9) * 6}, 45%, ${56 + ((shade + 9) % 9) * 4.5}%)`;
        ctx.fillRect(x + Math.sin((u * Math.PI) / 2) * half, y + v * radius - radius / rows, (half * 2) / 10 - 0.8, (radius * 2) / rows - 1.2);
      }
    }
    ctx.restore();
  }

  function drawTowers(roof, hype) {
    const size = Math.max(7, Math.min(15, innerWidth / 92));
    const lit = (state?.level ?? 0) / 8;
    let band = 0;
    towers.forEach((tower, t) => {
      const width = tower.columns * size * 1.5 + size;
      const x = tower.x * innerWidth;
      const rows = Math.floor(Math.min(tower.rows, (roof - 24) / (size * 1.6)));
      const top = roof - rows * size * 1.6 - size;
      ctx.fillStyle = t % 2 ? '#22164d' : '#1b113f';
      ctx.fillRect(x, top, width, roof - top + 40);
      ctx.fillStyle = '#0d0725';
      ctx.fillRect(x - 3, top - 5, width + 6, 6);
      ctx.fillRect(x + width * 0.3, top - 24, 2, 20);
      for (let c = 0; c < tower.columns; c++) {
        const bin = Math.floor(2 * 1.125 ** band);
        band++;
        const level = (spectrum[Math.min(500, bin)] / 255) ** 1.4 * rows * 1.05;
        for (let r = 0; r < rows; r++) {
          const wx = x + size * 0.75 + c * size * 1.5;
          const wy = roof - (r + 1) * size * 1.6;
          if (r < level) {
            ctx.fillStyle = `hsl(${165 - (r / rows) * 190 + (hype > 0.8 ? 30 : 0)}, 95%, ${58 + (r + 1 > level ? 22 : 0)}%)`;
          } else {
            ctx.fillStyle = (c * 7 + r * 13 + t * 5) % 17 < lit * 9 + 1 ? '#7d6a4e' : '#31235f';
          }
          ctx.fillRect(wx, wy, size, size);
        }
      }
    });
    if (state?.wish?.[0].includes('Kowalski')) {
      const x = towers[4].x * innerWidth + size * 2;
      ctx.fillStyle = '#ffe9a8';
      ctx.fillRect(x, roof - size * 7, size * 4, size * 4.6);
      ctx.font = `${size * 3.6}px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('👵', x + size * 2, roof - size * 4.6 + Math.sin(performance.now() / 90) * 2);
    }
  }

  function drawBeams(now, roof, beat, hype) {
    ctx.globalCompositeOperation = 'lighter';
    const wild = Math.max(party, kit.info.rise ? 0.6 : 0);
    for (let i = 0; i < 6; i++) {
      const x = innerWidth * (0.5 + (i - 2.5) * 0.075);
      const swing = Math.sin(now * (0.1 + wild * 0.14) + i * 1.25) * (0.55 + wild * 0.3) + (i - 2.5) * 0.12;
      const strength = (0.1 + 0.3 * hype * (0.45 + beat * 0.55) + wild * 0.25);
      const color = [332, 28, 170, 268, 200, 52][i];
      const length = ground * 1.3;
      const beam = ctx.createLinearGradient(x, roof, x + Math.sin(swing) * length, roof - Math.cos(swing) * length);
      beam.addColorStop(0, `hsla(${color}, 95%, 65%, ${strength})`);
      beam.addColorStop(1, `hsla(${color}, 95%, 65%, 0)`);
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(x - 4, roof);
      ctx.lineTo(x + 4, roof);
      ctx.lineTo(x + Math.sin(swing + 0.09) * length, roof - Math.cos(swing + 0.09) * length);
      ctx.lineTo(x + Math.sin(swing - 0.09) * length, roof - Math.cos(swing - 0.09) * length);
      ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  function drawDancer(x, y, r, color, arms, tilt) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(tilt);
    ctx.fillStyle = color;
    ctx.strokeStyle = color;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.roundRect(-r * 1.2, r * 0.75, r * 2.4, 60, r);
    ctx.fill();
    if (arms > 0.05) {
      ctx.lineWidth = r * 0.5;
      ctx.lineCap = 'round';
      ctx.beginPath();
      for (const side of [-1, 1]) {
        ctx.moveTo(side * r, r * 1.5);
        ctx.lineTo(side * r * (1.9 - arms * 0.5), r * 1.5 - arms * r * 3.2);
      }
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawDjs(now, roof, beat) {
    const people = kit.info.players;
    const size = Math.max(26, Math.min(56, ground * 0.17, (innerWidth * 0.8) / Math.max(1, people.length) * 0.7));
    const gap = Math.min(size * 1.7, (innerWidth * 0.86) / Math.max(1, people.length));
    const desk2 = Math.max(150, people.length * gap + 30);
    const table = roof + 6;
    people.forEach((p, i) => {
      const x = innerWidth / 2 + (i - (people.length - 1) / 2) * gap;
      const act = state?.act.find(([id]) => id === p.id);
      const jump = beat * size * (act ? 0.26 : 0.12) + party * Math.abs(Math.sin(now * 0.8 + i)) * size * 0.5;
      ctx.save();
      ctx.translate(x, table - size * 0.42 - jump);
      ctx.rotate(Math.sin((now * Math.PI) / 8 + i) * 0.1);
      ctx.fillStyle = colorOf(p.id);
      ctx.beginPath();
      ctx.roundRect(-size * 0.42, -size * 0.72, size * 0.84, size * 1.5, size * 0.38);
      ctx.fill();
      ctx.fillStyle = '#ffffff2e';
      ctx.beginPath();
      ctx.ellipse(-size * 0.17, -size * 0.52, size * 0.13, size * 0.08, -0.5, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#0c0820';
      ctx.beginPath();
      ctx.roundRect(-size * 0.34, -size * 0.42, size * 0.3, size * 0.2, size * 0.06);
      ctx.roundRect(size * 0.04, -size * 0.42, size * 0.3, size * 0.2, size * 0.06);
      ctx.rect(-size * 0.1, -size * 0.39, size * 0.2, size * 0.05);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(0, -size * 0.06, size * 0.12, size * (act ? 0.11 : 0.035), 0, 0, TAU);
      ctx.fill();
      // Headphones.
      ctx.strokeStyle = '#f4f0ff';
      ctx.lineWidth = size * 0.08;
      ctx.beginPath();
      ctx.arc(0, -size * 0.32, size * 0.46, Math.PI * 1.04, Math.PI * 1.96);
      ctx.stroke();
      ctx.fillStyle = '#f4f0ff';
      ctx.beginPath();
      ctx.roundRect(-size * 0.54, -size * 0.42, size * 0.17, size * 0.32, size * 0.07);
      ctx.roundRect(size * 0.37, -size * 0.42, size * 0.17, size * 0.32, size * 0.07);
      ctx.fill();
      ctx.restore();
      ctx.textAlign = 'center';
      ctx.textBaseline = 'alphabetic';
      if (act) {
        ctx.font = `${size * 0.5}px ${EMOJI}`;
        ctx.fillStyle = '#fff';
        ctx.fillText(act[1], x + size * 0.62, table - size * 0.95 - jump);
      }
      ctx.font = `700 12px ${FONT}`;
      ctx.fillStyle = '#fff';
      if (gap > 46) {
        ctx.fillText(p.name, x, table - size * 1.34 - jump);
      }
    });
    const left = innerWidth / 2 - desk2 / 2;
    ctx.fillStyle = '#0c0820';
    ctx.beginPath();
    ctx.roundRect(left, table, desk2, 60, 8);
    ctx.fill();
    ctx.fillStyle = `hsl(${280 + party * 60}, 90%, ${62 + beat * 18}%)`;
    ctx.fillRect(left + 6, table + 5, desk2 - 12, 4);
    for (const side of [-1, 1]) {
      // Loudspeakers whose membranes follow the bass.
      const x = innerWidth / 2 + side * (desk2 / 2 + 34);
      const kick = (spectrum[2] / 255) ** 2;
      ctx.fillStyle = '#0c0820';
      ctx.beginPath();
      ctx.roundRect(x - 25, table - 44, 50, 104, 6);
      ctx.fill();
      for (const [y, r] of [[-26, 10], [10, 17 + kick * 4]]) {
        ctx.fillStyle = '#4b3a8c';
        ctx.beginPath();
        ctx.arc(x, table + y, r, 0, TAU);
        ctx.fill();
        ctx.fillStyle = '#1a1140';
        ctx.beginPath();
        ctx.arc(x, table + y, r * 0.55, 0, TAU);
        ctx.fill();
      }
    }
  }

  function drawRoof(now, dt) {
    const hype = state?.hype ?? 0;
    const beat = (1 - (((now / 4) % 1) + 1) % 1) ** 2.5 * (state && (kit.info.decks[0].on || kit.info.decks[1].on) ? 1 : 0);
    const small = ground < 170;
    const roof = ground - (small ? 24 : Math.min(92, ground * 0.27));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, innerWidth, ground);
    ctx.clip();
    if (party > 0.4 && !kit.calm) {
      ctx.translate((Math.random() - 0.5) * party * 9, (Math.random() - 0.5) * party * 9);
    }
    drawSky(now, beat, SKIES[state?.level ?? 0]);
    drawTowers(roof, hype);
    drawBeams(now, roof, beat, hype);
    ctx.fillStyle = '#160e33';
    ctx.fillRect(-10, roof, innerWidth + 20, ground - roof + 10);
    ctx.fillStyle = '#3d2c78';
    ctx.fillRect(-10, roof, innerWidth + 20, 5);
    if (!small) {
      drawDjs(now, roof, beat);
      const visible = Math.min(crowd.length, 8 + (state?.level ?? 0) * 11 + Math.floor(hype * 10));
      const up = kit.info.rise ? Math.min(1, (now - kit.info.rise.start) / 40) : 0;
      for (let i = 0; i < visible; i++) {
        const c = crowd[i];
        const jump = Math.abs(Math.sin((now * Math.PI) / 4 + c.phase * 0.2)) * (3 + hype * 13 + party * 22) * (1 - up * 0.7);
        const arms = Math.max(up, party, c.wild && hype > 0.5 ? 0.8 : 0);
        drawDancer(c.x * innerWidth, ground - 40 + c.row * 17 - jump, 12 * c.size, `hsl(${c.tint}, 42%, ${22 + c.row * 7}%)`, arms, Math.sin(now * 0.4 + c.phase) * 0.12);
      }
    }
    for (let i = bits.length - 1; i >= 0; i--) {
      const bit = bits[i];
      bit.age += dt;
      bit.x += (bit.vx + Math.sin(bit.age * 6 + bit.turn) * 50) * dt;
      bit.y += bit.vy * dt;
      if (bit.y > ground || bit.age > 5) {
        bits.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(bit.x, bit.y);
      ctx.rotate(bit.turn + bit.age * 4);
      ctx.scale(1, Math.cos(bit.age * 9 + bit.turn));
      ctx.fillStyle = bit.color;
      ctx.fillRect(-5, -3, 10, 6);
      ctx.restore();
    }
    if (party > 0.75 && !kit.calm) {
      ctx.fillStyle = `rgba(255, 255, 255, ${(party - 0.75) * 1.6})`;
      ctx.fillRect(-10, -10, innerWidth + 20, ground + 20);
    }
    ctx.restore();
    party = Math.max(0, party - dt * 0.45);
  }

  /* ---------- Frame ---------- */

  let ratio = 1;
  function layout() {
    ratio = Math.min(2, devicePixelRatio || 1);
    canvas.width = innerWidth * ratio;
    canvas.height = innerHeight * ratio;
    const height = $('game').hidden ? 0 : $('desk').offsetHeight;
    ground = Math.max(40, innerHeight - height + 3);
    waves.width = waves.clientWidth * ratio;
    waves.height = waves.clientHeight * ratio;
    // The chat sits above the desk.
    document.documentElement.style.setProperty('--chat-bottom', `${height + 4}px`);
  }
  addEventListener('resize', layout);
  layout();
  renderVoices();

  let last = performance.now();
  function frame(time) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, (time - last) / 1000);
    last = time;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const now = position();
    if (mixer) {
      mixer.analyser.getByteFrequencyData(spectrum);
    } else {
      spectrum.fill(0);
    }
    if (lights.shown()) {
      // Nothing else is visible, and a lamp has to last the whole evening.
      lights.draw();
      return;
    }
    if (!kit.info.decks) {
      ctx.fillStyle = '#120a2e';
      ctx.fillRect(0, 0, innerWidth, innerHeight);
      return;
    }
    if (kit.myId) {
      moveByKeys(dt);
      renderRecording(now);
      chords.draw(now);
      lightDesk.draw();
      drawWaves(now);
      drawDisc(0, now);
      drawDisc(1, now);
    }
    drawRoof(now, dt);
  }
  requestAnimationFrame(frame);
}
