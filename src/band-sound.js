/**
 * Synthesizer of the music game. It works with a running audio context as well as with an offline one.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {BaseAudioContext} audio - Context that creates all nodes.
 * @param {AudioNode} out - Where the music goes.
 * @param {any} tools - Result of `bandTools`.
 * @returns {{set: (info: any) => void, step: (song: any, step: number, at: number) => void, pad: (index: number, at: number) => void,
 *   effect: (name: 'yes' | 'no', at: number) => void}} Applies settings, plays one step, a sound of the board, or an answer of the audience.
 */
export function createBand(audio, out, tools) {
  const { STEPS, TRACKS } = tools;
  const node = (value, ...targets) => {
    const gain = audio.createGain();
    gain.gain.value = value;
    targets.forEach((target) => gain.connect(target));
    return gain;
  };
  const hiss = audio.createBuffer(1, audio.sampleRate, audio.sampleRate);
  hiss.getChannelData(0).forEach((_, i, samples) => {
    samples[i] = Math.random() * 2 - 1;
  });
  const bus = audio.createBiquadFilter();
  bus.type = 'lowpass';
  bus.frequency.value = 18000;
  bus.connect(out);
  const echoLevel = node(0.3, bus);
  const echo = audio.createDelay(1);
  const feedback = node(0.32, echo);
  echo.connect(feedback);
  echo.connect(echoLevel);
  const hallLevel = node(0.3, bus);
  const hall = audio.createConvolver();
  const room = audio.createBuffer(2, audio.sampleRate * 1.6, audio.sampleRate);
  for (let side = 0; side < 2; side++) {
    room.getChannelData(side).forEach((_, i, samples) => {
      samples[i] = (Math.random() * 2 - 1) * (1 - i / samples.length) ** 3;
    });
  }
  hall.buffer = room;
  hall.connect(hallLevel);
  /** Channels: `dry` goes straight to the speakers, `wet` to echo and reverb. */
  const live = { dry: node(1, bus), wet: node(0.25, hall) };
  const channels = {
    beat: { dry: node(1, bus), wet: node(1, node(0.12, hall)) },
    bass: { dry: node(1, bus), wet: null },
    keys: { dry: node(1, bus), wet: node(1, echo, hall) },
    lead: { dry: node(1, bus), wet: node(1, echo, hall) },
    zoo: { dry: node(1, bus), wet: node(1, node(0.5, echo, hall)) },
  };
  /** Volume of each wave. Sharp ones lose more in the filter, soft ones carry less far, so they are balanced by measurement. */
  const LEVELS = {
    bass: { sine: 0.5, triangle: 0.55, square: 0.36, sawtooth: 0.6 },
    keys: { sine: 0.19, triangle: 0.26, square: 0.16, sawtooth: 0.22 },
    lead: { sine: 0.24, triangle: 0.3, square: 0.2, sawtooth: 0.3 },
  };
  let bpm = 100;
  const stepTime = () => 15 / bpm;
  const hz = (semitones, base = 110) => base * 2 ** (semitones / 12);

  /**
   * Plays one note. `pitch` is a frequency or a list of [time, frequency] points;
   * wobble modulates the pitch, chop the volume, `to` is the channel.
   */
  function voice(at, pitch, length, type, volume, { cutoff = 0, attack = 0.004, wobble = null, chop = 0, to = live } = {}) {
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
    gain.connect(to.dry);
    if (to.wet) {
      gain.connect(to.wet);
    }
    osc.start(at);
    osc.stop(at + length + 0.02);
  }

  function noise(at, length, volume, type, from, last = from, to = live) {
    const source = audio.createBufferSource();
    source.buffer = hiss;
    source.loop = true;
    const filter = audio.createBiquadFilter();
    filter.type = type;
    filter.Q.value = type === 'bandpass' ? 1.4 : 0.7;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(last, at + length);
    const gain = audio.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0006, at + length);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(to.dry);
    if (to.wet) {
      gain.connect(to.wet);
    }
    source.start(at, Math.random() * 0.5);
    source.stop(at + length + 0.02);
  }

  const DRUMS = [
    (t, drums, to) => {
      voice(t, [[0, drums === 2 ? 260 : 165], [0.09, 48], [0.3, 40]], drums === 0 ? 0.26 : 0.34, drums === 2 ? 'square' : 'sine', drums === 2 ? 0.4 : 0.95, { to });
      noise(t, 0.02, 0.2, 'highpass', 3000, 3000, to);
    },
    (t, drums, to) => {
      noise(t, drums === 0 ? 0.13 : 0.18, 0.42, 'highpass', 1400, 1400, to);
      voice(t, [[0, 230], [0.08, 150]], 0.11, 'triangle', 0.4, { to });
    },
    (t, drums, to) => [0, 0.012, 0.026].forEach((d, i) => noise(t + d, i === 2 ? 0.16 : 0.02, 0.45, 'bandpass', 1500, 1500, to)),
    (t, drums, to) => noise(t, 0.045, 0.2, 'highpass', drums === 2 ? 5000 : 8500, drums === 2 ? 5000 : 8500, to),
    (t, drums, to) => noise(t, 0.26, 0.18, 'highpass', 7500, 7500, to),
    (t, drums, to) => voice(t, [[0, 210], [0.25, 82]], 0.32, 'sine', 0.6, { to }),
    (t, drums, to) => {
      voice(t, 562, 0.2, 'square', 0.13, { to });
      voice(t, 845, 0.2, 'square', 0.13, { to });
    },
    (t, drums, to) => noise(t, 0.09, 0.2, 'bandpass', 5200, 5200, to),
  ];
  const ZOO = [
    (t, to) => voice(t, [[0, 480], [0.12, 880], [0.42, 430]], 0.45, 'sawtooth', 0.22, { cutoff: 1500, attack: 0.05, wobble: [7, 14], to }),
    (t, to) => {
      voice(t, [[0, 420], [0.09, 150]], 0.13, 'sawtooth', 0.4, { cutoff: 900, to });
      noise(t, 0.08, 0.2, 'bandpass', 700, 700, to);
    },
    (t, to) => voice(t, [[0, 105], [0.2, 150], [0.65, 98]], 0.7, 'sawtooth', 0.36, { cutoff: 480, attack: 0.07, to }),
    (t, to) => voice(t, [[0, 430], [0.16, 260]], 0.18, 'sawtooth', 0.28, { cutoff: 1400, chop: 55, to }),
    (t, to) => voice(t, [[0, 95], [0.14, 128], [0.42, 58]], 0.46, 'sawtooth', 0.5, { cutoff: 520, chop: 31, wobble: [23, 16], to }),
    (t, to) => {
      voice(t, 784, 0.14, 'sine', 0.3, { to });
      voice(t + 0.17, 622, 0.2, 'sine', 0.3, { to });
    },
    (t, to) => voice(t, [[0, 170], [0.09, 330], [0.2, 190]], 0.22, 'square', 0.2, { cutoff: 1000, chop: 38, to }),
    (t, to) => voice(t, [[0, 118], [0.3, 62]], 0.34, 'sawtooth', 0.42, { cutoff: 620, chop: 47, wobble: [11, 20], to }),
  ];
  const LIVE = [
    (t) => [0, 0.17, 0.3].forEach((d, i) => [466, 470, 700].forEach((f) => voice(t + d, [[0, f * 1.04], [0.05, f]], i === 2 ? 0.6 : 0.12, 'sawtooth', 0.17))),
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
      DRUMS[5](t, 0, live);
      voice(t + 0.2, [[0, 150], [0.2, 65]], 0.26, 'sine', 0.7);
      noise(t + 0.42, 0.7, 0.3, 'highpass', 5000);
    },
    (t) => [0, 1, 2, 3, 4, 5].forEach((i) => voice(t + i * 0.13, [[0, 420 - i * 28], [0.09, 270 - i * 18]], 0.11, 'sawtooth', 0.25, { cutoff: 1300 })),
    (t) => [0, 0.2].forEach((d) => [392, 494].forEach((f) => voice(t + d, f, d ? 0.35 : 0.12, 'square', 0.14, { cutoff: 1800 }))),
    (t) => {
      noise(t, 0.4, 0.45, 'highpass', 4200);
      [2100, 2900, 3700, 4600].forEach((f, i) => voice(t + i * 0.035, f, 0.35, 'sine', 0.12));
    },
    (t) => voice(t, [[0, 280], [0.4, 560], [1.2, 230]], 1.25, 'sine', 0.35, { wobble: [6, 22], attack: 0.15 }),
    (t) => [0, 4, 7, 12, 16, 19, 24].forEach((n, i) => voice(t + i * 0.055, hz(n, 330), 0.1, 'square', 0.15)),
  ];

  /** Tension before the drop, madness in it, or nothing special. */
  function dropPhase(drop, step) {
    if (!drop || step < drop.start || step >= drop.start + STEPS * 5) {
      return '';
    }
    return step < drop.start + STEPS ? 'rise' : 'bang';
  }

  /** Plays one note of the pattern. */
  function playNote(song, name, chord, row, at) {
    const { sound } = song;
    const to = channels[name];
    const beat = stepTime();
    if (name === 'beat') {
      DRUMS[row](at, sound.drums, to);
    } else if (name === 'zoo') {
      ZOO[row](at, to);
    } else if (name === 'lead') {
      const wave = sound.lead;
      voice(at, tools.rootHz(song.key) * 8 * 2 ** (tools.leadNote(song.mode, row) / 12), beat * 2.4, wave, LEVELS.lead[wave], { cutoff: 2600, to });
    } else {
      const pitch = tools.rootHz(song.key + chord.d) * 2 ** (tools.chordNote(chord, row) / 12);
      if (name === 'bass') {
        voice(at, pitch, beat * 1.9, sound.bass, LEVELS.bass[sound.bass], { cutoff: sound.cut, to });
      } else {
        voice(at, pitch * 4, beat * 3.4, sound.keys, LEVELS.keys[sound.keys], { cutoff: sound.ccut, attack: 0.012, to });
      }
    }
  }

  return {
    set({ sound, volume }) {
      bpm = sound.bpm;
      echo.delayTime.value = Math.min(0.9, stepTime() * 3);
      echoLevel.gain.value = sound.echo;
      hallLevel.gain.value = sound.rev * 0.5;
      for (const name of TRACKS) {
        // The middle position of the mixer is the loudness for which the instruments were tuned.
        const level = volume[name] / 0.8;
        channels[name].dry.gain.value = level;
        if (channels[name].wet) {
          channels[name].wet.gain.value = level;
        }
      }
    },
    step(song, step, at) {
      const index = ((step % STEPS) + STEPS) % STEPS;
      const bar = Math.floor(step / STEPS);
      const phase = dropPhase(song.drop, step);
      const beat = stepTime();
      const { part, bar: inside } = tools.locate(step, song);
      const chord = part.prog[Math.floor(inside / part.bars)] ?? part.prog[0];
      if (phase === 'rise') {
        if (index === 0) {
          noise(at, beat * 16, 0.28, 'bandpass', 300, 7000);
          voice(at, [[0, 110], [beat * 15.5, 880]], beat * 16, 'sawtooth', 0.12, { cutoff: 2400, attack: beat * 12 });
        }
        if (index < 8 ? index % 4 === 0 : index < 12 ? index % 2 === 0 : true) {
          DRUMS[1](at, 1, live);
        }
        return;
      }
      if (phase === 'bang') {
        if (index === 0 && bar * STEPS === song.drop.start + STEPS) {
          LIVE[2](at);
          noise(at, 2.2, 0.35, 'highpass', 4500);
        }
        if (index % 4 === 0) {
          DRUMS[0](at, 1, live);
        } else if (index % 4 === 2) {
          voice(at, tools.rootHz(song.key + chord.d), beat * 1.8, 'sawtooth', 0.42, { cutoff: 420, to: { dry: bus } });
          DRUMS[4](at, 1, live);
        }
      }
      const patterns = song.patterns[part.id];
      for (const name of patterns ? TRACKS : []) {
        if (song.muted.includes(name) || (song.solo.length > 0 && !song.solo.includes(name)) || !song.volume[name]) {
          continue;
        }
        // A track at half speed needs two bars for its pattern, so the bar matters.
        for (const [place, delay] of tools.hitsAt(song.speed[name], inside * STEPS + index)) {
          tools.rowsOf(patterns[name][place]).forEach((row) => playNote(song, name, chord, row, at + delay * beat));
        }
      }
    },
    pad: (index, at) => LIVE[index](at),
    effect(name, at) {
      if (name === 'yes') {
        [0, 4, 7, 12].forEach((n, i) => voice(at + i * 0.07, hz(n, 440), 0.25, 'triangle', 0.25));
        LIVE[1](at);
      } else {
        voice(at, [[0, 220], [0.7, 110]], 0.75, 'sawtooth', 0.25, { cutoff: 600, wobble: [5, 9] });
      }
    },
  };
}
