/**
 * Sound of the DJ game: instruments, two decks with filters, effects, own files and the melody keyboard.
 * Works on any audio context, so it can be rendered offline for checks. The server sends this function as source text,
 * so it must not use anything from this module's scope.
 *
 * @param {BaseAudioContext} audio - Where to create the sound.
 * @param {AudioNode} out - Where to send it.
 * @param {{SONGS: any[], SECTIONS: any[], BAR: number, SECTION: number}} recipes - The built-in songs and their structure.
 * @returns {any} Functions that play a step, a note or an effect and that set the controls of the desk.
 */
export function createMixer(audio, out, { SONGS, SECTIONS, BAR, SECTION, follow }) {
  const { songStep, planned, harmony } = follow;
  const RATE = audio.sampleRate;
  const TAU = Math.PI * 2;
  const { min, max, sin, exp, tanh, random, floor } = Math;

  /* ---------- Sounds, calculated once ---------- */

  /** Correction that keeps the jumps of a wave from sounding harsh. */
  const blep = (p, d) => {
    if (p < d) {
      return 2 * (p / d) - (p / d) ** 2 - 1;
    }
    if (p > 1 - d) {
      return ((p - 1) / d) ** 2 + (2 * (p - 1)) / d + 1;
    }
    return 0;
  };
  const wrap = (p) => p - floor(p);
  const saw = (p, d) => 2 * p - 1 - blep(p, d);
  const pulse = (p, d, w) => saw(p, d) - saw(wrap(p + w), d) + (2 * w - 1);

  function buffer(seconds, channels, fill, level, loudness) {
    const length = floor(seconds * RATE);
    const made = audio.createBuffer(channels, length, RATE);
    let peak = 0;
    let sum = 0;
    for (let c = 0; c < channels; c++) {
      const data = made.getChannelData(c);
      const voice = fill(c);
      for (let i = 0; i < length; i++) {
        const value = voice(i / RATE, i);
        data[i] = value;
        peak = max(peak, Math.abs(value));
        sum += value * value;
      }
    }
    const scale = loudness ? level / Math.sqrt(sum / (length * channels)) : level / peak;
    for (let c = 0; c < channels; c++) {
      const data = made.getChannelData(c);
      for (let i = 0; i < length; i++) {
        data[i] *= scale;
      }
    }
    return made;
  }

  const drum = (seconds, voice) => ({ buffer: buffer(seconds, 1, voice, 0.9, false) });
  /** Endless sound of two seconds. All frequencies are multiples of half a hertz, so the loop has no seam. */
  const endless = (base, channels, fill) => ({ base, loop: true, buffer: buffer(2, channels, fill, 0.22, true) });
  const plucked = (base, seconds, voice) => ({ base, buffer: buffer(seconds, 1, voice, 0.2, true) });
  const stack = (frequencies, shape = saw) => () => {
    const phases = frequencies.map(() => random());
    return (t) => frequencies.reduce((sum, f, i) => sum + shape(wrap(phases[i] + f * t), f / RATE), 0);
  };
  /** Noise with a simple high-pass, which makes it bright. */
  const bright = (amount) => {
    let low = 0;
    return () => {
      const white = random() * 2 - 1;
      low += (white - low) * amount;
      return white - low;
    };
  };
  const resonant = (frequency, q) => {
    const g = Math.tan((Math.PI * frequency) / RATE);
    const k = 1 / q;
    let a = 0;
    let b = 0;
    return (x) => {
      const v = (a + g * (x - b)) / (1 + g * (g + k));
      const w = b + g * v;
      a = 2 * v - a;
      b = 2 * w - b;
      return v * k;
    };
  };
  const sweep = (from, to, speed) => {
    let phase = 0;
    return (t) => {
      phase += (to + (from - to) * exp(-t * speed)) / RATE;
      return sin(TAU * phase);
    };
  };
  const metal = (t) => [317, 431, 543, 689, 811, 1013].reduce((sum, f) => sum + (wrap(f * 8.1 * t) < 0.5 ? 1 : -1), 0) / 6;

  const RECIPES = {
    kick: () => drum(0.42, () => {
      const body = sweep(230, 49, 34);
      const click = bright(0.4);
      return (t) => tanh(body(t) * 2.1) * exp(-t * 7.5) * min(1, (0.42 - t) * 40) + click() * exp(-t * 420) * 0.5;
    }),
    kickHard: () => drum(0.4, () => {
      const body = sweep(320, 46, 40);
      return (t) => tanh(body(t) * 4.5) * exp(-t * 7) * min(1, (0.4 - t) * 40);
    }),
    kickTrap: () => drum(0.5, () => {
      const body = sweep(260, 42, 30);
      const click = bright(0.4);
      return (t) => tanh(body(t) * 1.6) * exp(-t * 6) * min(1, (0.5 - t) * 30) + click() * exp(-t * 500) * 0.35;
    }),
    kickChip: () => drum(0.2, () => {
      let phase = 0;
      return (t) => {
        phase += (40 + 420 * exp(-t * 32)) / RATE;
        return (wrap(phase) < 0.5 ? 1 : -1) * exp(-t * 14);
      };
    }),
    snare: () => drum(0.26, () => {
      const hiss = bright(0.22);
      const body = sweep(290, 185, 30);
      return (t) => hiss() * exp(-t * 17) + body(t) * exp(-t * 26) * 0.8;
    }),
    snareGate: () => drum(0.3, () => {
      const hiss = bright(0.12);
      const body = sweep(260, 160, 24);
      return (t) => tanh((hiss() * (t < 0.17 ? 0.85 : 0.85 * exp(-(t - 0.17) * 60)) + body(t) * exp(-t * 18)) * 1.4);
    }),
    snareTrap: () => drum(0.24, () => {
      const hiss = bright(0.45);
      const body = sweep(420, 230, 45);
      return (t) => hiss() * exp(-t * 20) * 1.1 + body(t) * exp(-t * 40) * 0.6;
    }),
    snareChip: () => drum(0.14, () => {
      let held = 0;
      return (t, i) => {
        held = i % 9 === 0 ? random() * 2 - 1 : held;
        return held * exp(-t * 22);
      };
    }),
    clap: () => drum(0.3, () => {
      const hiss = bright(0.2);
      const tone = resonant(1450, 1.1);
      return (t) => tone(hiss()) * (t < 0.033 ? exp(-(t % 0.011) * 160) : exp(-(t - 0.033) * 17));
    }),
    hat: () => drum(0.07, () => {
      const hiss = bright(0.72);
      return (t) => (hiss() + metal(t) * 0.35) * exp(-t * 75);
    }),
    open: () => drum(0.3, () => {
      const hiss = bright(0.7);
      return (t) => (hiss() + metal(t) * 0.35) * exp(-t * 12) * min(1, (0.3 - t) * 30);
    }),
    tom: () => drum(0.5, () => {
      const body = sweep(230, 118, 16);
      return (t) => tanh(body(t) * 1.8) * exp(-t * 7.5) * min(1, (0.5 - t) * 30) + (random() - 0.5) * exp(-t * 200) * 0.5;
    }),
    hatChip: () => drum(0.04, () => (t) => (random() * 2 - 1) * exp(-t * 110)),
    conga: () => drum(0.24, () => {
      const body = sweep(420, 290, 40);
      return (t) => body(t) * exp(-t * 20) + (random() - 0.5) * exp(-t * 300);
    }),
    rim: () => drum(0.09, () => (t) => (sin(TAU * 1720 * t) + sin(TAU * 610 * t)) * exp(-t * 85)),
    crash: () => drum(2.2, () => {
      const hiss = bright(0.6);
      return (t) => (hiss() + metal(t) * 0.3) * exp(-t * 2.1);
    }),
    boom: () => drum(1.8, () => {
      const body = sweep(110, 32, 5);
      let low = 0;
      return (t) => {
        low += (random() * 2 - 1 - low) * 0.06;
        return tanh(body(t) * 2.2) * exp(-t * 2.4) + low * exp(-t * 3.5) * 1.6;
      };
    }),
    noise: () => ({ loop: true, buffer: buffer(2, 1, () => () => random() * 2 - 1, 0.5, false) }),

    super: () => endless(220, 2, stack([217, 218, 219, 220, 221, 222, 223.5])),
    saw: () => endless(220, 2, stack([219.5, 220.5, 110])),
    acid: () => endless(220, 1, stack([220])),
    square: () => endless(220, 1, stack([220, 220.5], (p, d) => pulse(p, d, 0.5))),
    chip: () => endless(220, 1, stack([220], (p, d) => pulse(p, d, 0.25))),
    reese: () => endless(220, 2, stack([217, 220, 222.5, 110], (p, d) => saw(p, d))),
    sub: () => endless(220, 1, () => (t) => tanh((sin(TAU * 220 * t) + 0.28 * sin(TAU * 440 * t)) * 1.5)),
    tuba: () => endless(220, 1, stack([220, 221], (p) => tanh(sin(TAU * p) * 2.6 + 0.6 * sin(2 * TAU * p)))),
    organ: () => endless(220, 2, (c) => (t) => [[1, 1], [2, 0.7], [3, 0.4], [4, 0.35], [6, 0.12]].reduce((sum, [n, a]) => sum + a * sin(TAU * 220 * n * t + n * (c + 1)), 0) * (1 + 0.16 * sin(TAU * 6 * t + c * 1.5))),
    accordion: () => endless(220, 2, (c) => {
      const reeds = stack(c ? [219, 220.5, 440] : [221, 220, 441], (p, d) => pulse(p, d, 0.32))();
      return (t) => reeds(t) * (1 + 0.18 * sin(TAU * 5.5 * t));
    }),
    flute: () => endless(220, 1, () => {
      const air = resonant(880, 3);
      return (t) => sin(TAU * 220 * t + 0.35 * sin(TAU * 5 * t)) + 0.18 * sin(TAU * 440 * t) + 0.06 * sin(TAU * 660 * t) + air(random() * 2 - 1) * 0.25;
    }),
    choir: () => endless(220, 2, (c) => {
      const throat = stack(c ? [218.5, 220, 221.5] : [219, 220.5, 222])();
      const formants = [[780, 9, 1], [1180, 11, 0.6], [2850, 13, 0.28]].map(([f, q, a]) => [resonant(f, q), a]);
      const voice = (t) => {
        const x = throat(t);
        return formants.reduce((sum, [filter, a]) => sum + filter(x) * a, 0);
      };
      for (let i = 0; i < 4000; i++) {
        voice(i / RATE);
      }
      return voice;
    }),
    marimba: () => plucked(220, 1.1, () => (t) => sin(TAU * 220 * t) * exp(-t * 6) + 0.4 * sin(TAU * 880 * t) * exp(-t * 16) + 0.12 * sin(TAU * 2180 * t) * exp(-t * 40)),
    pluck: () => plucked(220, 1.2, () => {
      const string = stack([219.5, 220.5, 441])();
      let a = 0;
      let b = 0;
      return (t) => {
        const open = 0.02 + 0.5 * exp(-t * 13);
        a += (string(t) - a) * open;
        b += (a - b) * open;
        return b * exp(-t * 4);
      };
    }),
    slap: () => plucked(220, 0.8, () => {
      const string = stack([220, 220.5])();
      let a = 0;
      let b = 0;
      return (t) => {
        const open = 0.05 + 0.7 * exp(-t * 26);
        a += (string(t) - a) * open;
        b += (a - b) * open;
        return tanh(b * 1.8) * exp(-t * 4.5);
      };
    }),
    piano: () => plucked(220, 2.2, () => (t) => (sin(TAU * 220 * t + 1.7 * exp(-t * 5) * sin(TAU * 220 * t) + 0.5 * exp(-t * 22) * sin(TAU * 3080 * t)) + 0.3 * sin(TAU * 440.7 * t) * exp(-t * 3)) * exp(-t * 2.1)),
    bell: () => plucked(220, 2.4, () => (t) => (sin(TAU * 220 * t + 2.2 * exp(-t * 3) * sin(TAU * 770 * t)) + 0.4 * sin(TAU * 441 * t)) * exp(-t * 2.3)),
    e808: () => plucked(220, 0.9, () => {
      let phase = 0;
      // Played two octaves lower, so everything here is four times as fast as it will sound.
      return (t) => {
        phase += (220 + 700 * exp(-t * 110)) / RATE;
        return tanh(sin(TAU * phase) * 2.4) * exp(-t * 3.2);
      };
    }),
    beep: () => plucked(220, 0.5, () => (t) => (t < 0.11 || (t > 0.16 && t < 0.27) ? pulse(wrap(220 * t), 220 / RATE, 0.5) + 0.5 * sin(TAU * 663 * t) : 0)),
  };
  const sounds = {};
  const sound = (name) => {
    sounds[name] ??= RECIPES[name]();
    return sounds[name];
  };

  const KITS = {
    house: { k: 'kick', s: 'snare', c: 'clap', h: 'hat', o: 'open', p: 'conga' },
    techno: { k: 'kickHard', s: 'snare', c: 'clap', h: 'hat', o: 'open', p: 'rim' },
    trap: { k: 'kickTrap', s: 'snareTrap', c: 'clap', h: 'hat', o: 'open', p: 'rim' },
    chip: { k: 'kickChip', s: 'snareChip', c: 'snareChip', h: 'hatChip', o: 'hatChip', p: 'hatChip' },
    wave: { k: 'kick', s: 'snareGate', c: 'clap', h: 'hat', o: 'open', p: 'rim' },
    break: { k: 'kickTrap', s: 'snare', c: 'clap', h: 'hat', o: 'open', p: 'rim' },
  };
  const DRUM_LEVELS = { k: 1, s: 0.7, c: 0.66, h: 0.44, o: 0.4, p: 0.38 };

  /** Turns the note text of a recipe into notes by step. */
  function parse(text) {
    const words = text.split(' ');
    const notes = words.map(() => null);
    words.forEach((word, i) => {
      if (word !== '.' && word !== '-') {
        let length = 1;
        while (words[i + length] === '-') {
          length++;
        }
        notes[i] = [Number(word), length];
      }
    });
    return notes;
  }
  const scores = SONGS.map((song) => ({ bass: parse(song.bass[1]), lead: parse(song.lead[1]), stab: parse([...song.stab[1]].map((mark) => (mark === 'x' ? '0' : mark)).join(' ')) }));

  /* ---------- Desk ---------- */

  const gain = (value, ...targets) => {
    const node = audio.createGain();
    node.gain.value = value;
    targets.forEach((target) => node.connect(target));
    return node;
  };
  const filter = (type, frequency, target, q = 0.7) => {
    const node = audio.createBiquadFilter();
    node.type = type;
    node.frequency.value = frequency;
    node.Q.value = q;
    node.connect(target);
    return node;
  };
  const glide = (param, value, time = 0.02) => param.setTargetAtTime(value, audio.currentTime, time);

  const analyser = audio.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.72;
  analyser.connect(out);
  const glue = audio.createDynamicsCompressor();
  glue.threshold.value = -14;
  glue.ratio.value = 3;
  glue.attack.value = 0.006;
  glue.release.value = 0.16;
  glue.connect(analyser);
  const shine = audio.createBiquadFilter();
  shine.type = 'highshelf';
  shine.frequency.value = 4500;
  shine.gain.value = 5;
  shine.connect(glue);
  const main = gain(0.62, shine);
  /** Takes the bass away during a build-up. */
  const thin = filter('highpass', 18, main);
  const mix = gain(1, thin);

  const reverb = audio.createConvolver();
  reverb.normalize = true;
  reverb.buffer = buffer(1.9, 2, () => {
    let low = 0;
    return (t) => {
      low += (random() * 2 - 1 - low) * (0.5 * exp(-t * 1.4) + 0.05);
      return low * exp(-t * 3.4) * min(1, t * 60);
    };
  }, 0.7, false);
  reverb.connect(gain(0.55, mix));
  const room = filter('highpass', 320, reverb);

  const echo = audio.createDelay(1.5);
  const damp = filter('lowpass', 3800, echo);
  echo.connect(gain(0.46, damp));
  echo.connect(gain(0.5, mix, gain(0.3, room)));
  const echoIn = filter('highpass', 420, damp);

  const desks = [0, 1].map(() => {
    const level = gain(0, mix, gain(0.13, room));
    const throwEcho = gain(0, echoIn);
    level.connect(throwEcho);
    const high = filter('highpass', 18, level);
    const low = filter('lowpass', 20000, high);
    // Only the leading deck has the deep bass, otherwise two basslines turn to mud.
    const deep = filter('highpass', 18, low);
    const airy = gain(0, echoIn, gain(0.8, room));
    const pump = gain(1, deep);
    const stems = { 1: gain(1, deep), 2: gain(1, pump), 4: gain(1, pump), 8: gain(1, pump, airy) };
    stems[4].connect(airy);
    // Files have no separate tracks, so there the buttons cut the lows, mids and highs.
    const highs = filter('highshelf', 4200, deep);
    const mids = filter('peaking', 1100, highs, 0.5);
    const lows = filter('lowshelf', 190, mids);
    const bend = audio.createConstantSource();
    bend.offset.value = 0;
    bend.start();
    return { level, throwEcho, high, low, deep, airy, pump, stems, highs, mids, lows, bend, own: null, wanted: 0, muted: 15 };
  });
  const livePump = gain(1, mix, gain(0.3, room), gain(0.32, echoIn));
  const live = gain(0.95, livePump);
  const effects = gain(0.9, mix, gain(0.2, room));

  /* ---------- Playing ---------- */

  function start(name, at, { rate = 1, volume = 1, target, length = 0, cut = 0, open = 0, q = 1, attack = 0.003, release = 0.03, bend = null, hold = false }) {
    const { buffer: data, loop } = sound(name);
    const source = audio.createBufferSource();
    source.buffer = data;
    source.playbackRate.value = rate;
    if (bend && source.detune) {
      bend.connect(source.detune);
    }
    const envelope = gain(0, target);
    let node = envelope;
    let tone = null;
    if (cut) {
      tone = filter('lowpass', min(18000, cut), envelope, q);
      if (open) {
        tone.frequency.setValueAtTime(min(18000, cut * (1 + open)), at);
        tone.frequency.setTargetAtTime(min(18000, cut), at, 0.07);
      }
      node = tone;
    }
    source.connect(node);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(volume, at + attack);
    const natural = data.duration / rate;
    const end = at + (loop ? length || 1 : min(length || natural, natural));
    if (!hold) {
      envelope.gain.setValueAtTime(volume, max(at + attack, end - (loop || length ? 0 : 0.01)));
      envelope.gain.linearRampToValueAtTime(0, end + release);
    }
    if (loop) {
      source.loop = true;
    }
    source.start(at, loop ? random() * 1.9 : 0);
    if (!hold || !loop) {
      source.stop(max(at + 0.01, hold ? at + natural : end + release + 0.01));
    }
    return { source, envelope, tone, volume };
  }

  /** Plays one note, given in semitones above A in the third octave. */
  const tone = (name, semitones, at, options) => start(name, at, { ...options, rate: 2 ** (semitones / 12) });

  function hit(name, at, volume, target, bend = null, rate = 1) {
    start(name, at, { volume, target, rate, bend, attack: 0.0005, release: 0.002 });
  }

  function duck(param, at, depth, length) {
    param.setValueAtTime(depth, at);
    param.linearRampToValueAtTime(1, at + length);
  }

  /** Puts the three notes of a chord close to the previous ones, however the chord moves. */
  function voicing(root, [offset, quality]) {
    return [0, quality === 'M' ? 4 : 3, 7].map((interval) => {
      const semitones = offset + interval;
      return root + ((((semitones + 5) % 12) + 12) % 12) - 5;
    });
  }

  function playSong(d, song, score, at, position, state, { root, chord }, beat, building) {
    const desk = desks[d];
    const total = SECTION * SECTIONS.length;
    const s = ((position % total) + total) % total;
    const { mask, kind } = SECTIONS[floor(s / SECTION)];
    const inside = s % SECTION;
    const index = s % BAR;
    const last = inside >= SECTION - BAR;
    const plays = (bit) => (mask & bit) > 0 && (desk.muted & bit) > 0;
    const { bend } = desk.bend ? desk : {};
    const kit = KITS[song.kit];
    const target = desk.stems[1];
    // Build-ups open the filters slowly, drops leave them wide open.
    const opening = kind === 'build' ? 0.45 + 1.5 * (inside / SECTION) ** 1.5 : kind === 'drop' ? 1.55 : 1.1;

    if ((desk.muted & 1) > 0 && !building) {
      if (kind === 'build' && inside >= SECTION - BAR * 2 && (inside >= SECTION - BAR || inside % 2 === 0) && inside < SECTION - 2) {
        const grow = (inside - (SECTION - BAR * 2)) / (BAR * 2);
        hit(kit.s, at, 0.12 + grow * 0.34, target, bend, 1 + grow * 0.35);
      }
      if (kind === 'build' && inside === SECTION - BAR * 4) {
        riser(at, beat * BAR * 4 - beat * 2, 0.2, target);
      }
      if (inside === 0 && kind !== 'build') {
        hit('crash', at, kind === 'drop' ? 0.34 : 0.16, target, bend);
        if (kind === 'drop') {
          hit('boom', at, 0.5, target, bend);
        }
      }
    }
    if (plays(1) && !building) {
      for (const [key, pattern] of Object.entries(song.drums)) {
        const mark = pattern[index % pattern.length];
        // A small fill at the end of each section.
        if (mark === '.' || (last && index >= 12 && key === 'k')) {
          continue;
        }
        const accent = key === 'h' ? 0.75 + 0.25 * ((index % 4) / 2 === 1) : 1;
        hit(kit[key], at, DRUM_LEVELS[key] * (mark === 'o' ? 0.45 : 1) * accent, target, bend);
        if (key === 'k') {
          for (const desk2 of desks) {
            duck(desk2.pump.gain, at, desk2 === desk ? 0.22 : 0.45, beat * 3.2);
          }
          duck(livePump.gain, at, 0.6, beat * 3);
        }
      }
      if (last && index >= 12) {
        hit(kit.s, at, 0.2 + (index - 12) * 0.1, target, bend);
      }
    }
    const bass = score.bass[s % score.bass.length];
    if (bass && plays(2) && !building) {
      const [name] = song.bass;
      const deep = name === 'saw' || name === 'reese' || name === 'square';
      const offset = chord[0] > 4 ? chord[0] - 12 : chord[0];
      // Everything stays between about 40 and 110 hertz.
      const pitch = root + offset + bass[0] - 24;
      tone(name, pitch < -29 ? pitch + 12 : pitch, at, {
        volume: { sub: 1.9, e808: 2, reese: 1.25, saw: 1.5, square: 1.15, slap: 1.8, tuba: 1.7 }[name] * song.mix[0], length: beat * bass[1] * 0.92, target: desk.stems[2],
        cut: deep ? 420 * opening : 0, open: deep ? 2.4 : 0, q: 3, bend,
      });
    }
    const stab = score.stab[index];
    if (stab && plays(4)) {
      const [name, , cut] = song.stab;
      const notes = voicing(root, chord);
      const length = beat * stab[1] * (stab[1] > 4 ? 0.98 : 0.8);
      const common = { target: desk.stems[4], length, cut: cut * opening, open: stab[1] > 4 ? 0 : 1.2, attack: stab[1] > 4 ? 0.09 : 0.004, release: stab[1] > 4 ? 0.2 : 0.06, bend };
      if (name === 'chip') {
        tone(name, notes[index % 3] + 12 * (floor(index / 3) % 2), at, { ...common, volume: 0.42 * song.mix[1] });
      } else {
        const volume = { super: 0.5, marimba: 0.95, choir: 0.62, accordion: 0.4, organ: 0.6, piano: 0.8 }[name] * song.mix[1];
        notes.forEach((note) => tone(name, note, at, { ...common, volume }));
      }
    }
    const lead = score.lead[s % score.lead.length];
    if (lead && plays(8)) {
      const [name] = song.lead;
      const volume = { flute: 0.85, acid: 0.62, super: 0.62, bell: 0.75, chip: 0.4, saw: 0.62, accordion: 0.5, beep: 0.34 }[name] * song.mix[2];
      const acid = name === 'acid';
      tone(name, root + lead[0] - (acid ? 12 : 0), at, {
        volume, target: desk.stems[8], length: beat * lead[1] * 0.9, cut: (acid ? 620 : 3800) * opening, open: acid ? 3 : 0.6, q: acid ? 9 : 1, attack: 0.006, release: 0.07, bend,
      });
    }
  }

  function riser(at, length, volume, target = effects) {
    const { source, envelope, tone: sweepUp } = start('noise', at, { volume: 0.001, length, cut: 300, q: 4, target, release: 0.02 });
    sweepUp.frequency.setValueAtTime(260, at);
    sweepUp.frequency.exponentialRampToValueAtTime(9000, at + length);
    envelope.gain.cancelScheduledValues(at);
    envelope.gain.setValueAtTime(0.001, at);
    envelope.gain.exponentialRampToValueAtTime(volume, at + length);
    envelope.gain.linearRampToValueAtTime(0, at + length + 0.02);
    return source;
  }

  function stopOwn(desk, at) {
    if (desk.own) {
      desk.own.envelope.gain.setTargetAtTime(0, at, 0.004);
      desk.own.source.stop(at + 0.05);
      desk.own = null;
    }
  }

  function playOwn(d, own, data, at, position, bpm) {
    const desk = desks[d];
    const rate = bpm / own.bpm;
    const s = ((position % own.steps) + own.steps) % own.steps;
    const offset = own.beat + (s * 15) / own.bpm;
    const running = desk.own;
    if (running && running.id === own.id && running.rate === rate && Math.abs(running.offset + (at - running.at) * rate - offset) < 0.03) {
      return;
    }
    stopOwn(desk, at);
    if (offset >= data.duration) {
      return;
    }
    const source = audio.createBufferSource();
    source.buffer = data;
    source.playbackRate.value = rate;
    if (source.detune) {
      desk.bend.connect(source.detune);
    }
    const envelope = gain(0, desk.lows);
    envelope.gain.setValueAtTime(0, at);
    envelope.gain.linearRampToValueAtTime(data.level ?? 1, at + 0.006);
    source.connect(envelope);
    source.start(at, offset);
    desk.own = { source, envelope, id: own.id, rate, offset, at };
  }

  /* ---------- Melody keyboard ---------- */

  const SCALE = [0, 3, 5, 7, 10];
  const held = new Map();
  let playing = { root: 0, chord: [0, 'm'], beat: 0.12 };
  const pitchOf = (n) => SCALE[n % 5] + 12 * floor(n / 5);

  /** Settings of the six melodic instruments of the keyboard. The fourth one plays by itself in time as long as a key is held. */
  const VOICES = [
    ['super', { volume: 1.1, cut: 3400, open: 1, attack: 0.006, release: 0.16 }, 0],
    ['marimba', { volume: 1.7 }, 12],
    ['piano', { volume: 1.25 }, 0],
    ['pluck', { volume: 0.42 }, 0],
    ['choir', { volume: 1.05, attack: 0.03, release: 0.2 }, 0],
    ['reese', { volume: 1.5, cut: 700, q: 7, attack: 0.008, release: 0.08 }, -24],
  ];

  /** Synthesizer that a knob fades in: it plays the chord of the running record and opens up the further it is turned. */
  const sawLevel = gain(0, livePump);
  const sawFilter = filter('lowpass', 200, sawLevel, 6);
  let sawVoices = null;
  let sawOffAt = 0;

  /** Notes of the synthesizer: a deep root and the chord above it. */
  function sawNotes() {
    const { root, chord, bar } = playing;
    const [first, second, third] = voicing(root, chord);
    // If only the key of an own file is known, the third would often be wrong.
    return [first - 24, first - 12, bar < 0 ? first : second, third];
  }

  function setSaw(value) {
    const now = audio.currentTime;
    if (value > 0) {
      sawOffAt = now;
      sawVoices ??= sawNotes().map((note, i) => tone(i ? 'super' : 'saw', note, now, { volume: i ? 0.42 : 0.6, target: sawFilter, hold: true, attack: 0.03 }));
    } else if (sawVoices && now - sawOffAt > 0.5) {
      sawVoices.forEach(({ source }) => source.stop());
      sawVoices = null;
    }
    glide(sawLevel.gain, value > 0 ? 0.6 + 0.8 * value : 0, 0.04);
    glide(sawFilter.frequency, 160 * 45 ** value, 0.04);
  }

  /** Lets the synthesizer follow the chords and snarl in time. */
  function stepSaw(step, at, beat, gap) {
    if (!sawVoices) {
      return;
    }
    sawNotes().forEach((note, i) => sawVoices[i].source.playbackRate.setTargetAtTime(2 ** (note / 12), at, 0.012));
    sawFilter.detune.cancelScheduledValues(at);
    if (gap) {
      // Closed as far as possible right before a drop.
      sawFilter.detune.setValueAtTime(-9600, at);
    } else if (step % 2 === 0) {
      sawFilter.detune.setValueAtTime(1300, at);
      sawFilter.detune.linearRampToValueAtTime(-500, at + beat * 1.9);
    }
  }

  /** Drum kit on the keys, in the order of the labels in the browser: sound, volume and speed. */
  const DRUMS = 6;
  const DRUM_KEYS = [['kick', 1.15, 1], ['snare', 0.95, 1], ['clap', 0.95, 1], ['hat', 0.75, 1], ['open', 0.65, 1], ['tom', 1, 0.8], ['tom', 0.95, 1.3], ['rim', 2.4, 1], ['conga', 0.95, 1], ['crash', 0.5, 1]];
  const strike = (n, at) => {
    const [name, volume, rate] = DRUM_KEYS[n % DRUM_KEYS.length];
    hit(name, at, volume, live, null, rate);
  };

  function wobble(voice, at) {
    const lfo = audio.createOscillator();
    lfo.frequency.value = 1 / (playing.beat * 3);
    lfo.connect(gain(560, voice.tone.frequency));
    lfo.start(at);
    voice.lfo = lfo;
  }

  function release(key, at = audio.currentTime) {
    const voice = held.get(key);
    held.delete(key);
    if (voice?.envelope) {
      voice.envelope.gain.cancelScheduledValues(at);
      voice.envelope.gain.setTargetAtTime(0, at, voice.tail / 2.5);
      try {
        voice.source.stop(at + voice.tail * 3);
        voice.lfo?.stop(at + voice.tail * 3);
      } catch {
        // Some old browsers refuse to stop a sound that has already ended.
      }
    }
  }

  function press(key, n, k, at = audio.currentTime) {
    release(key, at);
    if (k === DRUMS) {
      // Drums ring out by themselves, however short the key is held.
      strike(n, at);
      return;
    }
    if (k === 3) {
      held.set(key, { n, since: at, count: 0 });
      arpeggio(held.get(key), at);
      return;
    }
    const [name, options, shift] = VOICES[k];
    const voice = tone(name, playing.root + pitchOf(n) + shift, at, { ...options, target: live, hold: true });
    voice.tail = options.release ?? 0.12;
    voice.since = at;
    voice.n = n;
    if (k === 5) {
      wobble(voice, at);
    }
    held.set(key, voice);
  }

  function arpeggio(voice, at) {
    const notes = voicing(playing.root, playing.chord).sort((a, b) => a - b);
    const run = voice.count % 6;
    const up = run < 3 ? notes[run] : notes[5 - run] + 12;
    tone('pluck', up + 12 * floor(voice.n / 5) + (voice.count % 8 === 7 ? 12 : 0), at, { ...VOICES[3][1], target: live });
    voice.count++;
  }

  function playLoop(loop, step, at, beat) {
    const index = ((step % (BAR * 2)) + BAR * 2) % (BAR * 2);
    for (const [s, n, k, length] of loop) {
      if (k === 3 && index >= s && index < s + length) {
        arpeggio({ n, count: index - s }, at);
      } else if (k === DRUMS) {
        if (s === index) {
          strike(n, at);
        }
      } else if (s === index && k !== 3) {
        const [name, options, shift] = VOICES[k];
        const voice = tone(name, playing.root + pitchOf(n) + shift, at, { ...options, target: live, length: beat * length * 0.95 });
        if (k === 5) {
          wobble(voice, at);
          voice.lfo.stop(at + beat * length + 0.2);
        }
      }
    }
  }

  /* ---------- Interface ---------- */

  const mixer = {
    analyser, press, release, pitchOf,

    /** Calculates all sounds bit by bit, so that nothing stutters later. */
    warm() {
      const missing = Object.keys(RECIPES).find((name) => !sounds[name]);
      if (missing) {
        sound(missing);
        setTimeout(mixer.warm, 12);
      }
    },

    /** Calculates all sounds at once. */
    prepare() {
      Object.keys(RECIPES).forEach(sound);
    },

    /** Whether all sounds are there. */
    ready: () => Object.keys(RECIPES).every((name) => sounds[name]),

    /**
     * Applies the controls of the desk.
     *
     * @param {{cross: number, filters: number[], stems: number[], lead: number, echo: number, saw: number, decks: any[]}} controls - Current state.
     */
    set({ cross, filters, stems, lead, echo: throwing, saw, decks }) {
      desks.forEach((desk, d) => {
        const volume = Math.cos(((d === 0 ? 1 + cross : 1 - cross) * Math.PI) / 4);
        desk.wanted = volume < 0.02 ? 0 : volume;
        const scratching = desk.scratchUntil > audio.currentTime ? 0.25 : 1;
        glide(desk.level.gain, desk.wanted * scratching);
        glide(desk.airy.gain, desk.wanted * scratching * 0.2);
        glide(desk.throwEcho.gain, 0.75 * throwing);
        const value = filters[d];
        glide(desk.low.frequency, value < -0.03 ? 18000 * 0.007 ** min(1, -value) : 20000);
        glide(desk.high.frequency, value > 0.03 ? 24 * 180 ** min(1, value) : 18);
        desk.low.Q.value = value < -0.03 ? 3.5 : 0.7;
        desk.high.Q.value = value > 0.03 ? 3 : 0.7;
        const both = decks[0].on && decks[1].on;
        glide(desk.deep.frequency, both && d !== lead ? 190 : 18, 0.08);
        desk.muted = stems[d];
        for (const bit of [1, 2, 4, 8]) {
          glide(desk.stems[bit].gain, stems[d] & bit ? 1 : 0);
        }
        glide(desk.lows.gain, stems[d] & 2 ? 0 : -40);
        glide(desk.mids.gain, stems[d] & 4 ? (stems[d] & 8 ? 0 : -9) : -26);
        glide(desk.highs.gain, stems[d] & 1 ? 0 : -34);
      });
      glide(main.gain, 0.62 - 0.12 * throwing);
      if (sounds.super && sounds.saw) {
        setSaw(saw);
      }
    },

    /**
     * Plays everything that belongs to one step.
     *
     * @param {number} step - Number of the step on the shared clock.
     * @param {number} at - When it sounds, in the time of the audio context.
     * @param {any} state - Decks, tempo, loop, build-up and drop as sent by the server.
     * @param {(id: number) => AudioBuffer | undefined} fileOf - Finds the decoded file of a song that a player brought along.
     */
    step(step, at, state, fileOf) {
      const beat = 15 / state.bpm;
      const { rise, drop } = state;
      playing = { ...harmony(state, step), beat };
      glide(echo.delayTime, min(1.4, beat * 3), 0.05);
      const building = Boolean(rise) && step >= rise.start && !(drop && step >= drop.at);
      const gap = Boolean(drop) && step >= drop.at - 2 && step < drop.at;
      if (drop && step === drop.at) {
        thin.frequency.cancelScheduledValues(at);
        thin.frequency.setValueAtTime(18, at);
        hit('boom', at, 1, effects);
        hit('crash', at, 0.55, effects);
      } else if (building) {
        const since = step - Math.ceil(rise.start);
        thin.frequency.setTargetAtTime(18 * 38 ** min(1, since / (BAR * 4)), at, beat);
        if (!gap) {
          if (since % BAR === 0) {
            riser(at, beat * BAR, 0.16 + 0.05 * min(4, since / BAR));
          }
          const bar = since / BAR;
          const every = bar < 1 ? 4 : bar < 2 ? 2 : 1;
          if (since % every === 0) {
            hit('snare', at, min(0.6, 0.24 + bar * 0.08), effects, null, 1 + min(0.6, bar * 0.12));
          }
        }
      } else if (!rise) {
        thin.frequency.setTargetAtTime(18, at, 0.03);
      }
      stepSaw(step, at, beat, gap);
      desks.forEach((desk, d) => {
        const deck = planned(state.decks[d], step);
        const own = state.crate.find(({ id }) => id === deck.song);
        const data = own && fileOf(own.id);
        if (!deck.on || !data || gap) {
          stopOwn(desk, at);
        }
        if (!deck.on || gap || at < (desk.brakeUntil ?? 0)) {
          return;
        }
        const position = songStep(deck, step);
        if (own) {
          if (data) {
            playOwn(d, own, data, at, position, state.bpm);
          }
        } else if (desk.wanted > 0) {
          const song = SONGS[deck.song];
          playSong(d, song, scores[deck.song], at + (step % 2 ? song.swing * beat : 0), position, state, playing, beat, building);
        }
      });
      if (!gap) {
        playLoop(state.loop, step, at, beat);
      }
      for (const [key, voice] of held) {
        if (at - voice.since > 6) {
          release(key);
        } else if (!voice.envelope && at > voice.since + beat * 0.5) {
          arpeggio(voice, at);
        }
      }
    },

    /** Stops the turntables like somebody pulled the plug, until the given time. */
    brake(seconds) {
      const now = audio.currentTime;
      for (const desk of desks) {
        desk.bend.offset.cancelScheduledValues(now);
        desk.bend.offset.setValueAtTime(0, now);
        desk.bend.offset.linearRampToValueAtTime(-4800, now + min(0.8, seconds));
        desk.bend.offset.setValueAtTime(0, now + seconds - 0.02);
        desk.brakeUntil = now + seconds - 0.03;
      }
      const record = start('acid', now, { volume: 0.3, length: min(0.8, seconds), cut: 1400, target: effects });
      record.source.playbackRate.setValueAtTime(0.8, now);
      record.source.playbackRate.exponentialRampToValueAtTime(0.04, now + min(0.8, seconds));
    },

    /** Moves the needle over a record; the sign of the speed is the direction. */
    scratch(d, speed) {
      const now = audio.currentTime;
      const desk = desks[d];
      desk.scratchUntil = now + 0.22;
      glide(desk.level.gain, desk.wanted * 0.25, 0.01);
      const fast = 0.5 + Math.abs(speed) * 1.6;
      const voice = start('choir', now, { volume: 0.9, length: 0.09, rate: fast, target: effects, release: 0.02 });
      voice.source.playbackRate.setValueAtTime(speed > 0 ? fast * 0.6 : fast * 1.5, now);
      voice.source.playbackRate.linearRampToValueAtTime(speed > 0 ? fast * 1.6 : fast * 0.5, now + 0.1);
      const dust = start('noise', now, { volume: 0.5, length: 0.08, cut: 2600, q: 3, target: effects, release: 0.02 });
      dust.tone.frequency.setValueAtTime(speed > 0 ? 900 : 3600, now);
      dust.tone.frequency.linearRampToValueAtTime(speed > 0 ? 3800 : 800, now + 0.09);
    },

    /** Horn, shout and laser. */
    pad(n) {
      const at = audio.currentTime + 0.003;
      if (n === 0) {
        [0, 0.17, 0.32].forEach((delay, i) => [0, 0.12, 7].forEach((shift) => {
          const voice = tone('saw', 13 + shift, at + delay, { volume: 0.5, length: i === 2 ? 0.75 : 0.11, target: effects, cut: 5200, release: 0.05 });
          voice.source.playbackRate.setValueAtTime(2 ** ((14 + shift) / 12), at + delay);
          voice.source.playbackRate.linearRampToValueAtTime(2 ** ((13 + shift) / 12), at + delay + 0.05);
        }));
      } else if (n === 2) {
        [-9, -5, -2, 3, 7].forEach((semitones, i) => {
          const voice = tone('choir', semitones, at + i * 0.004, { volume: 0.85, length: 0.17, target: effects, attack: 0.012, release: 0.09 });
          voice.source.playbackRate.linearRampToValueAtTime(2 ** ((semitones - 5) / 12), at + 0.25);
        });
        start('noise', at, { volume: 0.25, length: 0.12, cut: 2400, target: effects, release: 0.06 });
      } else {
        [0, 0.12, 0.24].forEach((delay) => {
          const voice = tone('square', 40, at + delay, { volume: 0.4, length: 0.1, target: effects });
          voice.source.playbackRate.exponentialRampToValueAtTime(0.7, at + delay + 0.1);
        });
      }
    },
  };
  return mixer;
}
