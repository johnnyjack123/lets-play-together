/**
 * Browser part of the music game: synthesizer, step grid, soundboard and stage show.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(options: any) => any} createKit - Shared browser toolkit.
 */
export function runBand(createKit) {
  const TAU = Math.PI * 2;
  const STEPS = 16;
  const TRACKS = {
    beat: ['🥁', 'Beat', '#ff5a7a', ['Bumm', 'Tschak', 'Klatsch', 'Hi-Hat', 'Offen', 'Tom', 'Glocke', 'Rassel']],
    bass: ['🎸', 'Bass', '#ff9b3a', null],
    keys: ['🎹', 'Tasten', '#ffd84a', null],
    lead: ['🎺', 'Melodie', '#5ae08a', null],
    zoo: ['🐱', 'Zoo', '#5ab8ff', ['🐱', '🐶', '🐮', '🦆', '🤢', '🐦', '🐸', '💨']],
  };
  const PADS = [
    ['📯', 'Tröte'], ['👏', 'Applaus'], ['💥', 'Bumm'], ['🚨', 'Sirene'], ['🔫', 'Laser'], ['💿', 'Scratch'],
    ['🥁', 'Ba-dum-tss'], ['😂', 'Gelächter'], ['🚗', 'Hupe'], ['🪟', 'Klirr'], ['👻', 'Huuu'], ['🆙', 'Power-up'],
  ];
  const PAD_COLORS = ['#ff5a7a', '#ff9b3a', '#ffd84a', '#5ae08a', '#5ab8ff', '#c78bff'];
  const VENUES = [
    ['Garage', '#241c3d', '#4a3a73'], ['Kindergeburtstag', '#4a1f4d', '#ff8ac0'], ['Dorfkneipe', '#3a1f12', '#d98a3a'], ['Hochzeit', '#2b2f52', '#ffd9e8'],
    ['Kellerclub', '#12062e', '#a03aff'], ['Stadion', '#0b2340', '#4ab8ff'], ['Festival', '#2e0f33', '#ff7a2f'], ['Auf dem Mond', '#07070f', '#e8e4d0'],
  ];
  /* name, swing, bass wave, key wave, lead wave, bass cutoff, chords as root and triad */
  const minor = [0, 3, 7];
  const major = [0, 4, 7];
  const STYLES = [
    ['Lo-Fi', 0.16, 'triangle', 'sine', 'triangle', 700, [[0, minor], [-4, major], [3, major], [-2, major]]],
    ['Disco', 0.04, 'sawtooth', 'sawtooth', 'square', 1100, [[0, minor], [5, minor], [-2, major], [3, major]]],
    ['Techno', 0, 'sawtooth', 'square', 'sawtooth', 600, [[0, minor], [0, minor], [-4, major], [-2, major]]],
    ['8-Bit', 0, 'square', 'square', 'square', 3000, [[0, minor], [-4, major], [-2, major], [0, minor]]],
    ['Dschungel', 0.1, 'sine', 'triangle', 'sine', 900, [[0, minor], [-2, major], [-4, major], [-2, major]]],
  ];
  const PENTATONIC = [0, 3, 5, 7, 10, 12, 15, 17];

  let state = null;
  let tracks = null;
  let track = 'beat';
  let half = 0;
  let offset = null;
  let bestTrip = Infinity;
  let bestAt = 0;
  const pending = new Map();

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
      if (message.tracks) {
        tracks = message.tracks;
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
        tracks = message.tracks;
      }
    },
    onInfo: () => renderControls(),
    onJoin() {
      $('game').hidden = false;
      kit.send({ t: 'track', track });
      layout();
    },
  });
  const { $, colorOf, nameOf } = kit;
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';

  /* ---------- Clock ---------- */

  const serverNow = () => performance.now() + (offset ?? 0);
  const stepLength = () => 15000 / (kit.info.bpm ?? 100);
  const position = () => (kit.info.origin ? kit.info.origin.step + (serverNow() - kit.info.origin.at) / stepLength() : 0);

  /* ---------- Synthesizer ---------- */

  let bus = null;
  let echo = null;

  function prepareAudio() {
    const audio = kit.audio.ctx;
    if (!audio || bus) {
      return Boolean(audio);
    }
    bus = audio.createBiquadFilter();
    bus.type = 'lowpass';
    bus.frequency.value = 18000;
    bus.connect(kit.audio.master);
    echo = audio.createDelay(1);
    const feedback = audio.createGain();
    feedback.gain.value = 0.32;
    const wet = audio.createGain();
    wet.gain.value = 0.3;
    echo.connect(feedback);
    feedback.connect(echo);
    echo.connect(wet);
    wet.connect(bus);
    return true;
  }

  /**
   * Plays one note. `pitch` is a frequency or a list of [time, frequency] points;
   * wobble modulates the pitch, chop the volume.
   */
  function voice(at, pitch, length, type, volume, { cutoff = 0, space = false, attack = 0.004, wobble = null, chop = 0, out = bus } = {}) {
    const audio = kit.audio.ctx;
    const osc = audio.createOscillator();
    osc.type = type;
    if (Array.isArray(pitch)) {
      osc.frequency.setValueAtTime(pitch[0][1], at);
      pitch.slice(1).forEach(([t, f]) => osc.frequency.exponentialRampToValueAtTime(f, at + t));
    } else {
      osc.frequency.setValueAtTime(pitch, at);
    }
    const gain = audio.createGain();
    gain.gain.setValueAtTime(0.0001, at);
    gain.gain.exponentialRampToValueAtTime(volume, at + attack);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + length);
    let node = osc;
    const modulate = (rate, depth, target, shape) => {
      const lfo = audio.createOscillator();
      const amount = audio.createGain();
      lfo.type = shape;
      lfo.frequency.value = rate;
      amount.gain.value = depth;
      lfo.connect(amount);
      amount.connect(target);
      lfo.start(at);
      lfo.stop(at + length);
    };
    if (wobble) {
      modulate(wobble[0], wobble[1], osc.frequency, 'sine');
    }
    if (chop) {
      const gate = audio.createGain();
      gate.gain.value = 0.5;
      modulate(chop, 0.5, gate.gain, 'square');
      node.connect(gate);
      node = gate;
    }
    if (cutoff) {
      const filter = audio.createBiquadFilter();
      filter.type = 'lowpass';
      filter.Q.value = 5;
      filter.frequency.setValueAtTime(cutoff * 2.2, at);
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.6, at + length);
      node.connect(filter);
      node = filter;
    }
    node.connect(gain);
    gain.connect(out);
    if (space) {
      gain.connect(echo);
    }
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  function noise(at, length, volume, type, from, to = from, out = bus) {
    const audio = kit.audio.ctx;
    const source = audio.createBufferSource();
    source.buffer = kit.audio.noise;
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.Q.value = type === 'bandpass' ? 1.4 : 0.7;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + length);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    source.start(at, Math.random() * 0.5);
    source.stop(at + length + 0.02);
  }

  const hz = (semitones, base = 110) => base * 2 ** (semitones / 12);

  const DRUMS = [
    (t, style) => {
      voice(t, [[0, style === 3 ? 260 : 165], [0.09, 48], [0.3, 40]], style === 0 ? 0.26 : 0.34, style === 3 ? 'square' : 'sine', style === 3 ? 0.4 : 0.95);
      noise(t, 0.02, 0.2, 'highpass', 3000);
    },
    (t, style) => {
      noise(t, style === 0 ? 0.13 : 0.18, 0.42, 'highpass', 1400);
      voice(t, [[0, 230], [0.08, 150]], 0.11, 'triangle', 0.4);
    },
    (t) => [0, 0.012, 0.026].forEach((d, i) => noise(t + d, i === 2 ? 0.16 : 0.02, 0.45, 'bandpass', 1500)),
    (t, style) => noise(t, 0.045, 0.2, 'highpass', style === 3 ? 5000 : 8500),
    (t) => noise(t, 0.26, 0.18, 'highpass', 7500),
    (t) => voice(t, [[0, 210], [0.25, 82]], 0.32, 'sine', 0.6),
    (t) => {
      voice(t, 562, 0.2, 'square', 0.13);
      voice(t, 845, 0.2, 'square', 0.13);
    },
    (t) => noise(t, 0.09, 0.2, 'bandpass', 5200),
  ];
  const ZOO = [
    (t) => voice(t, [[0, 480], [0.12, 880], [0.42, 430]], 0.45, 'sawtooth', 0.22, { cutoff: 1500, attack: 0.05, wobble: [7, 14] }),
    (t) => {
      voice(t, [[0, 420], [0.09, 150]], 0.13, 'sawtooth', 0.4, { cutoff: 900 });
      noise(t, 0.08, 0.2, 'bandpass', 700);
    },
    (t) => voice(t, [[0, 105], [0.2, 150], [0.65, 98]], 0.7, 'sawtooth', 0.36, { cutoff: 480, attack: 0.07 }),
    (t) => voice(t, [[0, 430], [0.16, 260]], 0.18, 'sawtooth', 0.28, { cutoff: 1400, chop: 55 }),
    (t) => voice(t, [[0, 95], [0.14, 128], [0.42, 58]], 0.46, 'sawtooth', 0.5, { cutoff: 520, chop: 31, wobble: [23, 16] }),
    (t) => {
      voice(t, 784, 0.14, 'sine', 0.3, { space: true });
      voice(t + 0.17, 622, 0.2, 'sine', 0.3, { space: true });
    },
    (t) => voice(t, [[0, 170], [0.09, 330], [0.2, 190]], 0.22, 'square', 0.2, { cutoff: 1000, chop: 38 }),
    (t) => voice(t, [[0, 118], [0.3, 62]], 0.34, 'sawtooth', 0.42, { cutoff: 620, chop: 47, wobble: [11, 20] }),
  ];
  const LIVE = [
    (t) => [0, 0.17, 0.3].forEach((d, i) => [466, 470, 700].forEach((f) => voice(t + d, [[0, f * 1.04], [0.05, f]], i === 2 ? 0.6 : 0.12, 'sawtooth', 0.17, { out: kit.audio.master }))),
    (t) => {
      for (let i = 0; i < 34; i++) {
        noise(t + Math.random() * 1.1, 0.03, 0.16, 'bandpass', 900 + Math.random() * 1400);
      }
    },
    (t) => {
      noise(t, 1, 0.9, 'lowpass', 1600, 50);
      voice(t, [[0, 120], [0.8, 28]], 0.9, 'sine', 0.9);
    },
    (t) => voice(t, [[0, 500], [0.25, 1000], [0.5, 500], [0.75, 1000], [1, 500]], 1.05, 'square', 0.12),
    (t) => [0, 0.1, 0.2].forEach((d) => voice(t + d, [[0, 2200], [0.09, 180]], 0.1, 'square', 0.17)),
    (t) => {
      noise(t, 0.11, 0.5, 'bandpass', 500, 3200);
      noise(t + 0.12, 0.09, 0.5, 'bandpass', 3200, 700);
      noise(t + 0.24, 0.13, 0.5, 'bandpass', 600, 3800);
    },
    (t) => {
      DRUMS[5](t, 0);
      voice(t + 0.2, [[0, 150], [0.2, 65]], 0.26, 'sine', 0.7);
      noise(t + 0.42, 0.7, 0.3, 'highpass', 5000);
    },
    (t) => [0, 1, 2, 3, 4, 5].forEach((i) => voice(t + i * 0.13, [[0, 420 - i * 28], [0.09, 270 - i * 18]], 0.11, 'sawtooth', 0.25, { cutoff: 1300 })),
    (t) => [0, 0.2].forEach((d) => [392, 494].forEach((f) => voice(t + d, f, d ? 0.35 : 0.12, 'square', 0.14, { cutoff: 1800 }))),
    (t) => {
      noise(t, 0.4, 0.45, 'highpass', 4200);
      [2100, 2900, 3700, 4600].forEach((f, i) => voice(t + i * 0.035, f, 0.35, 'sine', 0.12));
    },
    (t) => voice(t, [[0, 280], [0.4, 560], [1.2, 230]], 1.25, 'sine', 0.35, { wobble: [6, 22], attack: 0.15, space: true }),
    (t) => [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => voice(t + i * 0.055, hz(n, 330), 0.1, 'square', 0.15)),
  ];

  function chordNote(style, bar, row, base) {
    const [root, triad] = STYLES[style][6][bar % 4];
    return hz(root + triad[row % 3] + 12 * Math.floor(row / 3), base);
  }

  /** Plays everything that belongs to one step of the loop. */
  function playStep(step, at) {
    const { style, muted } = kit.info;
    const index = ((step % STEPS) + STEPS) % STEPS;
    const bar = Math.floor(step / STEPS);
    const phase = dropPhase(step);
    const beat = stepLength() / 1000;
    if (phase === 'rise') {
      if (index === 0) {
        noise(at, beat * 16, 0.28, 'bandpass', 300, 7000);
        voice(at, [[0, 110], [beat * 15.5, 880]], beat * 16, 'sawtooth', 0.12, { cutoff: 2400, attack: beat * 12 });
      }
      if (index < 8 ? index % 4 === 0 : index < 12 ? index % 2 === 0 : true) {
        DRUMS[1](at, style);
      }
      return;
    }
    if (phase === 'bang') {
      if (index === 0 && bar * STEPS === kit.info.drop.start + STEPS) {
        LIVE[2](at);
        noise(at, 2.2, 0.35, 'highpass', 4500);
      }
      if (index % 4 === 0) {
        DRUMS[0](at, 2);
      } else if (index % 4 === 2) {
        voice(at, chordNote(style, bar, 0, 55), beat * 1.8, 'sawtooth', 0.42, { cutoff: 420 });
        DRUMS[4](at);
      }
    }
    const [, , bassWave, keyWave, leadWave, cutoff] = STYLES[style];
    for (const [name, steps] of Object.entries(tracks)) {
      const mask = steps[index];
      if (!mask || muted.includes(name)) {
        continue;
      }
      for (let row = 0; row < 8; row++) {
        if (!(mask & (1 << row))) {
          continue;
        }
        if (name === 'beat') {
          DRUMS[row](at, style);
        } else if (name === 'zoo') {
          ZOO[row](at);
        } else if (name === 'bass') {
          voice(at, chordNote(style, bar, row, 55), beat * 1.9, bassWave, bassWave === 'square' ? 0.24 : 0.5, { cutoff });
        } else if (name === 'keys') {
          voice(at, chordNote(style, bar, row, 220), beat * 3.4, keyWave, keyWave === 'sine' ? 0.17 : 0.075, { cutoff: 1500, attack: 0.012, space: true });
        } else {
          voice(at, hz(PENTATONIC[row], 440), beat * 2.4, leadWave, leadWave === 'square' ? 0.09 : 0.15, { cutoff: 2600, space: true });
        }
      }
    }
  }

  function dropPhase(step) {
    const { drop } = kit.info;
    if (!drop || step < drop.start || step >= drop.start + STEPS * 5) {
      return '';
    }
    return step < drop.start + STEPS ? 'rise' : 'bang';
  }

  let scheduled = -Infinity;
  setInterval(() => {
    const audio = kit.audio.ctx;
    if (!kit.myId || !tracks || offset === null || !audio || audio.state !== 'running' || !prepareAudio()) {
      return;
    }
    const now = position();
    const ahead = 130 / stepLength();
    if (Math.abs(scheduled - now) > ahead + 4) {
      scheduled = Math.floor(now);
    }
    echo.delayTime.value = Math.min(0.9, (stepLength() * 3) / 1000);
    while (scheduled + 1 < now + ahead) {
      scheduled++;
      const swing = scheduled % 2 ? STYLES[kit.info.style][1] : 0;
      const wait = ((scheduled + swing - now) * stepLength()) / 1000 - Math.min(0.1, audio.outputLatency || 0);
      if (wait > -0.04 && kit.audio.on) {
        playStep(scheduled, audio.currentTime + Math.max(0.003, wait));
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
      LIVE[index](kit.audio.ctx.currentTime + 0.003);
    }
  }

  /* ---------- Events and controls ---------- */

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
      const t = kit.audio.ctx.currentTime + 0.01;
      if (name === 'yes') {
        [0, 4, 7, 12].forEach((n, i) => voice(t + i * 0.07, hz(n, 440), 0.25, 'triangle', 0.25, { space: true }));
        LIVE[1](t);
      } else {
        voice(t, [[0, 220], [0.7, 110]], 0.75, 'sawtooth', 0.25, { cutoff: 600, wobble: [5, 9] });
      }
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
    } else if (type === 'dice') {
      kit.feed(`${nameOf(a)} würfelt: ${TRACKS[b][1]}`);
    } else if (type === 'style') {
      kit.feed(`${nameOf(a)} wechselt den Stil`);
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
    text($('drop'), votes.length > 0 ? `DROP! ${votes.length}/${kit.info.players.length}` : 'DROP!');
  }

  for (const [name, [icon, label, color]] of [...Object.entries(TRACKS), ['pads', ['🎛️', 'Board', '#c78bff']]]) {
    const button = kit.element('button', icon);
    button.append(kit.element('small', label));
    button.dataset.track = name;
    button.style.setProperty('--c', color);
    button.addEventListener('click', () => {
      track = name;
      kit.send({ t: 'track', track });
      renderControls();
      layout();
      button.blur();
    });
    $('tabs').append(button);
  }
  PADS.forEach(([icon, label], i) => {
    const button = kit.element('button', icon);
    button.append(kit.element('small', label));
    button.style.setProperty('--c', PAD_COLORS[i % PAD_COLORS.length]);
    button.addEventListener('pointerdown', () => {
      playPad(i);
      kit.send({ t: 'pad', n: i });
      kit.vibrate(15);
    });
    $('pads').append(button);
  });

  function renderControls() {
    for (const button of $('tabs').children) {
      button.setAttribute('aria-pressed', button.dataset.track === track);
      button.classList.toggle('muted', kit.info.muted?.includes(button.dataset.track) ?? false);
    }
    const muted = kit.info.muted?.includes(track) ?? false;
    text($('mute'), muted ? 'Ist stumm' : 'Stumm');
    $('mute').classList.toggle('on', muted);
    text($('half'), half ? 'Teil 2' : 'Teil 1');
    text($('style'), `♪ ${STYLES[kit.info.style ?? 0][0]}`);
    for (const id of ['dice', 'mute', 'clear']) {
      $(id).hidden = track === 'pads';
    }
    $('half').hidden = track === 'pads' || columns() === STEPS;
  }
  $('half').addEventListener('click', () => {
    half = 1 - half;
    renderControls();
  });
  for (const id of ['dice', 'mute', 'clear', 'style']) {
    $(id).addEventListener('click', () => {
      kit.send({ t: id, track });
      $(id).blur();
    });
  }
  $('drop').addEventListener('click', () => {
    kit.send({ t: 'drop' });
    kit.vibrate(40);
    $('drop').blur();
  });

  /* ---------- Grid ---------- */

  const columns = () => (innerWidth >= 700 ? STEPS : 8);
  let grid = { x: 0, y: 0, w: 1, h: 1, stage: 1 };

  function layout() {
    const low = innerHeight < 520;
    const stage = low ? 62 : Math.max(210, innerHeight * 0.36);
    const label = 52;
    const w = Math.min(innerWidth, 920) - 20 - label;
    const bottom = innerHeight - (low ? 118 : 124);
    grid = { x: (innerWidth - w - label) / 2 + label, y: stage + 4, w, h: bottom - stage - 8, stage, label };
    $('bar').style.top = `${bottom + 2}px`;
    $('wish').style.top = low ? '8px' : `${stage - 66}px`;
    $('drop').style.top = low ? '60px' : `${stage - 142}px`;
    // The chat would cover the notes, so it moves up to the stage unless there is space beside the grid.
    document.documentElement.style.setProperty('--chat-bottom', innerWidth > 1500 ? '0px' : `${innerHeight - stage + 4}px`);
    $('pads').hidden = track !== 'pads';
    $('pads').style.top = `${grid.y}px`;
    $('pads').style.height = `${grid.h - 6}px`;
  }

  function cellAt(x, y) {
    const count = columns();
    const s = Math.floor(((x - grid.x) / grid.w) * count);
    const r = 7 - Math.floor(((y - grid.y) / grid.h) * 8);
    return s >= 0 && s < count && r >= 0 && r < 8 ? { s: s + (count === 8 ? half * 8 : 0), r } : null;
  }

  function isSet(name, s, r) {
    const edit = pending.get(`${name} ${s} ${r}`);
    if (edit && performance.now() - edit.at < 500) {
      return edit.on;
    }
    return Boolean(tracks && tracks[name][s] & (1 << r));
  }

  function setCell({ s, r }, on) {
    if (isSet(track, s, r) !== on) {
      pending.set(`${track} ${s} ${r}`, { on, at: performance.now() });
      kit.send({ t: 'cell', track, s, r, on });
      kit.vibrate(8);
    }
  }

  const brushes = new Map();
  canvas.addEventListener('pointerdown', (event) => {
    const cell = track !== 'pads' && kit.myId ? cellAt(event.clientX, event.clientY) : null;
    if (cell) {
      const on = !isSet(track, cell.s, cell.r);
      brushes.set(event.pointerId, on);
      setCell(cell, on);
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    const cell = brushes.has(event.pointerId) ? cellAt(event.clientX, event.clientY) : null;
    if (cell) {
      setCell(cell, brushes.get(event.pointerId));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    addEventListener(type, (event) => brushes.delete(event.pointerId));
  }
  addEventListener('keydown', (event) => {
    const index = '1234567890'.indexOf(event.key);
    if (kit.myId && event.target !== $('name') && !event.repeat && index >= 0) {
      playPad(index);
      kit.send({ t: 'pad', n: index });
    }
  });

  function drawGrid(now) {
    const [, , color, names] = TRACKS[track];
    const count = columns();
    const from = count === 8 ? half * 8 : 0;
    const w = grid.w / count;
    const h = grid.h / 8;
    const playing = Math.floor(((now % STEPS) + STEPS) % STEPS);
    const beat = now % 1;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    for (let r = 0; r < 8; r++) {
      const y = grid.y + (7 - r) * h;
      ctx.fillStyle = '#ffffffc0';
      const label = names ? names[r] : ['tief', '', '', '', '', '', '', 'hoch'][r];
      ctx.font = track === 'zoo' ? `${Math.min(24, h * 0.7)}px ${EMOJI}` : "600 12px Bahnschrift, 'Segoe UI', Roboto, sans-serif";
      ctx.fillText(label, grid.x - 7, y + h / 2);
      for (let c = 0; c < count; c++) {
        const s = c + from;
        const on = isSet(track, s, r);
        const hit = on && playing === s;
        const grow = hit ? 2.5 * (1 - beat) : 0;
        ctx.fillStyle = on ? (hit ? '#ffffff' : color) : Math.floor(s / 4) % 2 ? '#231b52' : '#2f2568';
        ctx.beginPath();
        ctx.roundRect(grid.x + c * w + 2 - grow, y + 2 - grow, w - 4 + grow * 2, h - 4 + grow * 2, Math.min(10, w * 0.2));
        ctx.fill();
      }
    }
    if (playing >= from && playing < from + count) {
      ctx.fillStyle = '#ffffff2b';
      ctx.fillRect(grid.x + (playing - from) * w, grid.y, w, grid.h);
    } else {
      ctx.fillStyle = color;
      ctx.fillRect(half ? grid.x - 4 : grid.x + grid.w, grid.y, 4, grid.h);
    }
    if (kit.info.muted?.includes(track)) {
      ctx.fillStyle = '#0c0a1f99';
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
    ctx.fillText(p.track === 'pads' ? '🎛️' : TRACKS[p.track]?.[0] ?? '🎤', size * 0.36, -size * 0.12);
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
    renderControls();
  }
  addEventListener('resize', resize);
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
    if (kit.myId && track !== 'pads') {
      drawGrid(now);
    }
  }
  frame();
}
