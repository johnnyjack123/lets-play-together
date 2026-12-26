/**
 * The songs of the dungeon crawler as plain data and the rule which notes belong to a step.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * Melodies and chords are written in steps of the scale: 0 is the root, 7 the root one octave higher.
 * A melody token lasts two steps; `-` holds the note, `.` is a rest and `|` separates the bars.
 *
 * @returns {{SONGS: any[], CAMP: number, notesAt: (song: any, step: number, energy: number, dark: boolean) => any[], tempoOf: (song: any, energy: number) => number}}
 *   The songs in the order of the regions, the index of the one for the camp, and the arranger.
 */
export function cryptScore() {
  const MINOR = [0, 2, 3, 5, 7, 8, 10];
  const HARMONIC = [0, 2, 3, 5, 7, 8, 11];
  const DORIAN = [0, 2, 3, 5, 7, 9, 10];
  const LYDIAN = [0, 2, 4, 6, 7, 9, 11];
  const MAJOR = [0, 2, 4, 5, 7, 9, 11];
  /* What is played in each group of four bars; the gaps keep the tune from getting on people's nerves */
  const FORM = ['', 'A', 'B', 'A', '', 'A', 'B', 'B'];

  const SONGS = [
    {
      name: 'Auf Zehenspitzen', bpm: 104, bar: 16, root: 50, scale: HARMONIC, lead: 'pluck', arp: 'pizz', bass: 'round', tone: 5200, echo: [0.28, 0.2],
      chords: { A: [0, 0, 3, 4], B: [5, 3, 4, 0] },
      A: '0 . 2 . 4 . 2 . | 0 . 2 4 2 . 0 . | 3 . 5 . 7 . 5 . | 4 . 6 . 4 - . .',
      B: '7 - 5 . 9 - 7 . | 7 . 5 . 3 . 5 . | 6 - 8 6 4 . 6 . | 7 - - . 4 . 0 .',
      run: '..1...2...1...2.', low: ['0.......5.......', '0...0.5.0...5.8.'],
      drums: [{ hat: '....x.......x...' }, { kick: 'x.....x.x.......', snare: '....x.......x...', hat: 'x.x.x.x.x.x.x.xx' }],
    },
    {
      name: 'Rohrpost', gain: 0.75, bpm: 88, bar: 16, root: 52, scale: DORIAN, lead: 'reed', arp: 'organ', bass: 'deep', tone: 3600, echo: [0.34, 0.42],
      chords: { A: [0, 0, 3, 0], B: [6, 3, 0, 0] },
      A: '4 - . 2 - . 0 . | . . 0 2 3 2 0 . | 5 - . 3 - . 5 . | 4 - - . . . . .',
      B: '6 - . 8 - . 6 . | 5 - 7 - 5 3 . . | 4 . 2 . 4 . 6 . | 4 - - - 2 . 0 .',
      run: '....2.......2...', low: ['0.....0...5.....', '0..0..5.0..0.85.'],
      drums: [{ kick: '........x.......', hat: '..x...x...x...x.' }, { kick: 'x.......x.x.....', snare: '....x.......x..x', hat: 'x.xxx.x.x.xxx.x.' }],
    },
    {
      name: 'Sporenwalzer', bpm: 100, bar: 12, root: 53, scale: LYDIAN, lead: 'bell', arp: 'harp', bass: 'round', tone: 6500, echo: [0.45, 0.4],
      chords: { A: [0, 1, 5, 1], B: [5, 1, 4, 0] },
      A: '4 - 2 - 4 - | 5 - - 3 - . | 7 - 5 - 4 - | 5 - - - - .',
      B: '9 - 7 - 5 - | 8 - 5 - 3 - | 6 - 4 - 6 - | 7 - - - . .',
      run: '0.1.2.3.2.1.', low: ['0...........', '0...5...5...'],
      drums: [{ hat: '....x...x...' }, { kick: 'x.....x.....', snare: '....x...x...', hat: 'x.x.x.x.x.xx' }],
    },
    {
      name: 'Gruftchoral', bpm: 84, bar: 16, root: 55, scale: HARMONIC, lead: 'organ', arp: 'pizz', bass: 'deep', tone: 4200, echo: [0.5, 0.45],
      chords: { A: [0, 5, 3, 4], B: [0, 3, 4, 0] },
      A: '4 - - - 2 - 3 - | 5 - - - 4 - 2 - | 3 - - 5 4 - 3 - | 4 - - - - - . .',
      B: '7 - - - 9 - 8 - | 7 - - - 5 - 3 - | 6 - - 8 6 - 4 - | 7 - - - - - . .',
      run: '0...1...2...1...', low: ['0...............', '0.0.0.0.5.5.8.5.'],
      drums: [{ tom: 'x...............' }, { kick: 'x.......x.......', snare: '....x.......x.x.', tom: '..........x...xx', hat: '..x...x...x...x.' }],
    },
    {
      name: 'Tarantella in der Pfanne', bpm: 138, bar: 12, root: 57, scale: HARMONIC, lead: 'reed', arp: 'pluck', bass: 'round', tone: 6500, echo: [0.18, 0.15],
      chords: { A: [0, 4, 4, 0], B: [3, 0, 4, 0] },
      A: '0 1 2 4 2 4 | 6 4 6 8 6 4 | 4 5 6 8 6 5 | 4 - 2 0 - .',
      B: '7 5 7 9 8 7 | 4 2 4 7 4 2 | 6 5 4 6 8 6 | 7 - - 7 - .',
      run: '..1.2...1.2.', low: ['0.....5.....', '0...8.5...8.'],
      drums: [{ hat: '..x.x...x.x.' }, { kick: 'x.....x.....', snare: '....x.....x.', hat: 'x.xxx.x.xxx.' }],
    },
    {
      name: 'Unter alten Kronen', bpm: 106, bar: 16, root: 57, scale: DORIAN, lead: 'flute', arp: 'harp', bass: 'round', tone: 6000, echo: [0.42, 0.3],
      chords: { A: [0, 6, 3, 0], B: [2, 6, 3, 0] },
      A: '4 - 2 3 4 - 7 - | 6 - 4 3 1 - . . | 3 - 5 - 7 6 5 3 | 4 - - - - - . .',
      B: '9 - 8 7 6 - 4 - | 8 - 6 - 3 4 6 - | 5 - 7 5 3 - 1 - | 0 - - - . . . .',
      run: '0.1.2.3.2.1.2.1.', low: ['0.......5.......', '0..0..5.0..0..8.'],
      drums: [{ tom: 'x.....x.........' }, { kick: 'x.....x...x.....', tom: 'x..x..x.x..x..x.', hat: '..x...x...x...x.' }],
    },
    {
      name: 'Versunkene Glocken', bpm: 80, bar: 12, root: 49, scale: MINOR, lead: 'bell', arp: 'harp', bass: 'deep', tone: 2400, echo: [0.56, 0.5],
      chords: { A: [0, 5, 2, 6], B: [3, 0, 5, 6] },
      A: '4 - - - 2 - | 7 - - - 5 - | 6 - - 4 - - | 3 - - 1 - -',
      B: '5 - - 7 - 5 | 4 - - - - . | 7 - 5 - 9 - | 8 - - 6 - -',
      run: '0.1.2.3.2.1.', low: ['0...........', '0.....5...8.'],
      drums: [{}, { kick: 'x.....x.....', snare: '......x.....', tom: '..x.......x.', hat: 'x.x.x.x.x.x.' }],
    },
    {
      name: 'Notruf aus Sektor 7', gain: 1.4, bpm: 112, bar: 16, root: 52, scale: MINOR, lead: 'theremin', arp: 'chip', bass: 'saw', tone: 5600, echo: [0.4, 0.35],
      chords: { A: [0, 5, 6, 0], B: [3, 5, 6, 4] },
      A: '0 - - 4 - - 3 - | 5 - - - 4 - 2 - | 3 - - 1 - - 3 - | 4 - - - - - . .',
      B: '7 - - 5 - - 3 - | 9 - - 7 - - 5 - | 8 - 6 - 10 - 8 - | 6 - - - 4 - - -',
      run: '0.2.1.3.0.2.1.3.', low: ['0.......0.......', '0.0.8.0.0.0.8.5.'],
      drums: [{ hat: '..x...x...x...x.' }, { kick: 'x...x...x...x...', snare: '....x.......x...', hat: '..x...x...x...xx' }],
    },
    {
      name: 'Licht an der Kellertür', bpm: 84, bar: 16, root: 58, scale: MAJOR, lead: 'bell', arp: 'harp', bass: 'round', tone: 5200, echo: [0.36, 0.3],
      chords: { A: [0, 5, 3, 4], B: [3, 0, 1, 4] },
      A: '4 - 2 - 4 7 - - | 9 - 7 - 5 - - - | 7 - 5 3 5 - - - | 4 - 6 - 8 - . .',
      B: '5 - 7 - 5 3 - - | 4 - 2 - 0 - - - | 3 - 5 - 3 1 - - | 4 - - - 1 - . .',
      run: '0...1...2...1...', low: ['0.......5.......', '0.......5.......'],
      drums: [{}, {}],
    },
  ];
  /* The bosses share a march, played in the key, the harmony and the melody of their region */
  const MARCH = {
    12: { kick: 'x...x.x...x.', snare: '....x.....x.', tom: 'x.x...x.x.xx', hat: 'x.x.x.x.x.x.' },
    16: { kick: 'x..x..x.x..x..x.', snare: '....x.......x..x', tom: 'x.....x...x.x.xx', hat: 'x.x.x.x.x.x.x.x.' },
  };
  /* Two heart beats, all that is left of the drums in the dark */
  const HEART = { kick: 'x..x............' };

  for (const song of SONGS) {
    for (const part of ['A', 'B']) {
      const tokens = song[part].split('|').flatMap((bar) => bar.trim().split(/\s+/));
      song[part] = tokens.map((token, i) => {
        if (token === '-' || token === '.') {
          return null;
        }
        let length = 1;
        while (tokens[i + length] === '-') {
          length++;
        }
        return [Number(token), length * 2];
      });
    }
  }

  const pitch = (song, degree) => song.root + song.scale[((degree % 7) + 7) % 7] + 12 * Math.floor(degree / 7);

  /**
   * Energy: 0 = exploring, 1 = fight, 2 to 4 = boss in its three phases.
   * A note is `[voice, midi, length in steps, volume]`; drums have no pitch.
   */
  function notesAt(song, step, energy, dark) {
    const notes = [];
    const bar = Math.floor(step / song.bar);
    const s = step % song.bar;
    const part = FORM[Math.floor(bar / 4) % FORM.length];
    const chord = song.chords[part || 'A'][bar % 4];
    const boss = energy >= 2;
    const add = (voice, degree, length, volume, octave = 0) => notes.push([voice, pitch(song, degree) + octave * 12, length, volume]);

    if (s === 0) {
      for (const third of [0, 2, 4]) {
        // Keep the chords in one register, otherwise they jump up and down.
        add('pad', (chord + third) % 7, song.bar, dark ? 0.6 : 0.8);
      }
    }
    const tune = part && song[part][(bar % 4) * (song.bar / 2) + s / 2];
    if (tune && !(dark && energy === 0 && part === 'B')) {
      add(song.lead, tune[0], tune[1], energy === 0 ? 0.8 : 1);
      if (boss) {
        add('brass', tune[0], tune[1], 0.8, -1);
      }
    }
    if (boss && !part && [0, 6].includes(s)) {
      [0, 2, 4].forEach((third) => add('brass', chord + third, s === 0 ? 4 : 2, 0.7, -1));
    }
    const run = song.run[s];
    if (run !== '.' && !(dark && energy === 0 && s % 4 !== 0)) {
      add(song.arp, chord + [0, 2, 4, 7][run], 2, energy === 0 ? 0.8 : 0.65);
    }
    if (energy === 4 && s % 2 === 1) {
      add('chip', chord + [0, 2, 4, 7][(s >> 1) % 4], 1, 0.6);
    }
    const low = boss ? (s % 2 === 0 ? (s % 8 === 6 ? '5' : '0') : '.') : song.low[Math.min(1, energy)][s];
    if (low !== '.') {
      // The fifth of the chord comes from the scale, so it always fits.
      add(song.bass, (chord > 4 ? chord - 7 : chord) + { 0: 0, 5: 4, 8: 7 }[low], energy === 0 ? 5 : 2, 1, -2);
    }
    const drums = boss ? MARCH[song.bar] : dark && energy === 0 ? HEART : song.drums[energy];
    for (const [drum, pattern] of Object.entries(drums)) {
      if (pattern[s] === 'x' && !(energy === 2 && drum === 'tom')) {
        notes.push([drum, 0, 1, energy === 0 ? 0.5 : 1]);
      }
    }
    return notes;
  }

  const tempoOf = (song, energy) => song.bpm * (energy < 2 ? 1 : energy === 4 ? 1.3 : 1.18);

  return { SONGS, CAMP: SONGS.length - 1, notesAt, tempoOf };
}

/**
 * Plays the songs in the browser. Everything is synthesized, there are no audio files.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {{ctx: any, master: any, noise: any, on: boolean, music: boolean}} audio - Sound state of the kit.
 * @param {ReturnType<typeof cryptScore>} score - Songs and arranger.
 * @returns {{update: (clock: number, scene: {song: number, energy: number, dark: boolean}) => void}}
 *   `update` belongs into the draw loop. `clock` is the time of the server in seconds, so all devices in a room play in time.
 */
export function createCryptMusic(audio, { SONGS, notesAt, tempoOf }) {
  const AHEAD = 0.3;
  const VOLUME = 0.5;
  const LEVELS = { pad: 0.05, pluck: 0.16, pizz: 0.09, harp: 0.09, bell: 0.13, flute: 0.13, reed: 0.075, organ: 0.07, theremin: 0.1, chip: 0.035, brass: 0.075, round: 0.26, deep: 0.3, saw: 0.13 };
  let stage = null;
  let next = 0;
  let offset = null;
  let lastClock = 0;
  let energy = 0;

  /** Every song gets its own output, so the old one can fade away with its echo while the new one starts. */
  function openStage(song, tempo) {
    const { ctx } = audio;
    const input = ctx.createGain();
    const filter = ctx.createBiquadFilter();
    const output = ctx.createGain();
    const delay = ctx.createDelay(1);
    const feedback = ctx.createGain();
    const wet = ctx.createGain();
    filter.type = 'lowpass';
    filter.frequency.value = SONGS[song].tone;
    delay.delayTime.value = SONGS[song].echo[0];
    feedback.gain.value = SONGS[song].echo[1];
    wet.gain.value = SONGS[song].echo[1] * 0.8;
    input.connect(filter);
    filter.connect(output);
    filter.connect(delay);
    delay.connect(feedback);
    feedback.connect(delay);
    delay.connect(wet);
    wet.connect(output);
    output.connect(audio.master);
    output.gain.setValueAtTime(0, ctx.currentTime);
    output.gain.linearRampToValueAtTime(VOLUME * (SONGS[song].gain ?? 1), ctx.currentTime + 0.8);
    return { song, tempo, input, filter, output, feedback };
  }

  function closeStage() {
    if (!stage) {
      return;
    }
    const { output, feedback } = stage;
    const { currentTime } = audio.ctx;
    output.gain.cancelScheduledValues(currentTime);
    output.gain.setTargetAtTime(0, currentTime, 0.3);
    setTimeout(() => {
      // A delay that feeds itself would otherwise stay in memory for good.
      feedback.disconnect();
      output.disconnect();
    }, 2500);
    stage = null;
  }

  /** One oscillator with its own volume curve. */
  function sing(type, frequency, at, attack, length, release, volume, { cutoff = 0, detune = 0, vibrato = 0 } = {}) {
    const { ctx } = audio;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const end = at + Math.max(attack, length);
    osc.type = type;
    osc.frequency.value = frequency;
    osc.detune.value = detune;
    gain.gain.setValueAtTime(0, at);
    gain.gain.linearRampToValueAtTime(volume, at + attack);
    gain.gain.setTargetAtTime(0, end, release / 4);
    if (vibrato > 0) {
      const wobble = ctx.createOscillator();
      const depth = ctx.createGain();
      wobble.frequency.value = 5.3;
      depth.gain.setValueAtTime(0, at);
      depth.gain.linearRampToValueAtTime(vibrato, at + 0.35);
      wobble.connect(depth);
      depth.connect(osc.detune);
      wobble.start(at);
      wobble.stop(end + release * 1.5);
    }
    if (cutoff > 0) {
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(cutoff, at);
      filter.frequency.exponentialRampToValueAtTime(cutoff * 0.4, end + release);
      osc.connect(filter);
      filter.connect(gain);
    } else {
      osc.connect(gain);
    }
    gain.connect(stage.input);
    osc.start(at);
    osc.stop(end + release * 1.5);
  }

  function noise(type, frequency, at, length, volume) {
    const { ctx } = audio;
    const source = ctx.createBufferSource();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    source.buffer = audio.noise;
    filter.type = type;
    filter.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(stage.input);
    source.start(at, Math.random() * 0.5);
    source.stop(at + length);
  }

  function thump(from, to, at, length, volume) {
    const { ctx } = audio;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length * 0.6);
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
    osc.connect(gain);
    gain.connect(stage.input);
    osc.start(at);
    osc.stop(at + length);
  }

  const DRUMS = {
    kick: (at, v) => thump(130, 44, at, 0.22, 0.5 * v),
    tom: (at, v) => thump(170, 82, at, 0.26, 0.26 * v),
    snare(at, v) {
      noise('bandpass', 1900, at, 0.15, 0.26 * v);
      thump(210, 140, at, 0.09, 0.14 * v);
    },
    hat: (at, v) => noise('highpass', 7500, at, 0.05, 0.08 * v),
  };
  const VOICES = {
    pad(f, at, length, v) {
      sing('sawtooth', f, at, length * 0.3, length * 0.9, 0.9, v, { cutoff: 900, detune: -7 });
      sing('sawtooth', f, at, length * 0.3, length * 0.9, 0.9, v, { cutoff: 900, detune: 7 });
    },
    pluck: (f, at, length, v) => sing('triangle', f, at, 0.005, 0.02, 0.45, v),
    pizz: (f, at, length, v) => sing('triangle', f, at, 0.004, 0.01, 0.25, v),
    harp: (f, at, length, v) => sing('triangle', f, at, 0.006, 0.03, 0.9, v),
    bell(f, at, length, v) {
      sing('sine', f, at, 0.004, 0.03, 1.5, v);
      sing('sine', f * 2.76, at, 0.003, 0.01, 0.35, v * 0.3);
    },
    flute(f, at, length, v) {
      sing('triangle', f, at, 0.06, length * 0.85, 0.2, v, { vibrato: 14 });
      sing('sine', f * 2, at, 0.05, length * 0.7, 0.15, v * 0.18);
    },
    reed(f, at, length, v) {
      sing('square', f, at, 0.03, length * 0.8, 0.12, v * 0.7, { cutoff: 2600, detune: -6 });
      sing('sawtooth', f, at, 0.03, length * 0.8, 0.12, v * 0.7, { cutoff: 2600, detune: 7 });
    },
    organ: (f, at, length, v) => [[1, 1], [2, 0.6], [3, 0.3], [0.5, 0.5]].forEach(([n, part]) => sing('sine', f * n, at, 0.04, length * 0.92, 0.25, v * part)),
    theremin: (f, at, length, v) => sing('sine', f, at, 0.09, length * 0.9, 0.35, v, { vibrato: 32 }),
    chip: (f, at, length, v) => sing('square', f, at, 0.004, length * 0.5, 0.1, v, { cutoff: 2400 }),
    brass: (f, at, length, v) => sing('sawtooth', f, at, 0.03, length * 0.8, 0.15, v, { cutoff: 1900 }),
    round: (f, at, length, v) => sing('triangle', f, at, 0.008, length * 0.6, 0.2, v),
    deep: (f, at, length, v) => sing('sine', f, at, 0.012, length * 0.8, 0.25, v),
    saw: (f, at, length, v) => sing('sawtooth', f, at, 0.006, length * 0.6, 0.12, v, { cutoff: 700 }),
  };

  function update(clock, scene) {
    const { ctx } = audio;
    if (!ctx || !audio.on || !audio.music || ctx.state !== 'running' || document.hidden) {
      if (ctx) {
        closeStage();
      }
      offset = null;
      return;
    }
    // While the connection hangs, the time of the server stands still; the music keeps its own time then.
    if (offset === null || clock !== lastClock) {
      const error = offset === null ? Infinity : clock - ctx.currentTime - offset;
      if (Math.abs(error) > 0.4) {
        offset = clock - ctx.currentTime;
        next = 0;
      } else {
        offset += error * 0.01;
      }
      lastClock = clock;
    }
    const tempo = tempoOf(SONGS[scene.song], scene.energy);
    if (stage?.song !== scene.song || stage.tempo !== tempo) {
      closeStage();
      stage = openStage(scene.song, tempo);
      ({ energy } = scene);
      next = 0;
    }
    const song = SONGS[scene.song];
    stage.filter.frequency.setTargetAtTime(scene.dark ? Math.min(song.tone, scene.energy > 0 ? 2600 : 1300) : song.tone, ctx.currentTime, 0.6);
    const length = 60 / tempo / 4;
    // After a break or a jump in time the missed steps are skipped, not made up for.
    next = Math.max(next, Math.ceil((ctx.currentTime + offset + 0.02) / length));
    while (next * length - offset < ctx.currentTime + AHEAD) {
      // More instruments may join on every beat, but they only leave at the end of a bar.
      if (next % (scene.energy > energy ? 4 : song.bar) === 0) {
        ({ energy } = scene);
      }
      const at = Math.max(ctx.currentTime, next * length - offset);
      for (const [voice, midi, steps, volume] of notesAt(song, next, energy, scene.dark)) {
        if (DRUMS[voice]) {
          DRUMS[voice](at, volume);
        } else {
          VOICES[voice](440 * 2 ** ((midi - 69) / 12), at, steps * length, LEVELS[voice] * volume);
        }
      }
      next++;
    }
  }

  return { update };
}
