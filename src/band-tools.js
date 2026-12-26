/**
 * Music theory and pattern tools of the music game, used by the server and by the browser.
 * The server also sends this function as source text, so it must not use anything from this module's scope.
 *
 * A pattern is a list of 16 bit masks, one per step; bit `r` is row `r`, row 0 is the lowest.
 *
 * @returns {any} Constants and pure functions; everything random takes a source in [0, 1) as `random`.
 */
export function bandTools() {
  const STEPS = 16;
  const ROWS = 8;
  const TRACKS = ['beat', 'bass', 'keys', 'lead', 'zoo'];
  const KEYS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
  /** Kinds of chords: name, sign after the root, intervals, and how many of them make up one octave of rows. */
  const QUALITIES = [
    ['Dur', '', [0, 4, 7], 3], ['Moll', 'm', [0, 3, 7], 3], ['7', '7', [0, 4, 7, 10], 4], ['maj7', 'maj7', [0, 4, 7, 11], 4],
    ['m7', 'm7', [0, 3, 7, 10], 4], ['sus2', 'sus2', [0, 2, 7], 3], ['sus4', 'sus4', [0, 5, 7], 3], ['dim', 'dim', [0, 3, 6], 3],
  ];
  const chord = (d, q) => ({ d, q });
  /** The seven chords that belong to major (0) and minor (1), as semitones above the key and kind of chord. */
  const SCALE = [
    [chord(0, 0), chord(2, 1), chord(4, 1), chord(5, 0), chord(7, 0), chord(9, 1), chord(11, 7)],
    [chord(0, 1), chord(2, 7), chord(3, 0), chord(5, 1), chord(7, 1), chord(8, 0), chord(10, 0)],
  ];
  /** Chords that follow well, best first, as indexes in `SCALE` for each of the seven chords. */
  const NEXT = [
    [[3, 4, 5], [4, 3], [5, 3], [4, 0, 1], [0, 5], [3, 1, 4], [0]],
    [[5, 3, 6], [4, 0], [5, 3], [4, 6, 0], [0, 5], [2, 6, 3], [2, 0]],
  ];
  const PROGRESSIONS = [
    [['Pop', [chord(0, 0), chord(7, 0), chord(9, 1), chord(5, 0)]], ['50er', [chord(0, 0), chord(9, 1), chord(5, 0), chord(7, 0)]],
      ['Jazz', [chord(2, 4), chord(7, 2), chord(0, 3), chord(0, 3)]], ['Lo-Fi', [chord(5, 3), chord(4, 4), chord(2, 4), chord(0, 3)]]],
    [['Episch', [chord(0, 1), chord(8, 0), chord(3, 0), chord(10, 0)]], ['Traurig', [chord(0, 1), chord(5, 1), chord(7, 1), chord(0, 1)]],
      ['Flamenco', [chord(0, 1), chord(10, 0), chord(8, 0), chord(7, 0)]], ['Neo-Soul', [chord(0, 4), chord(5, 4), chord(8, 3), chord(7, 2)]]],
  ];
  const WAVES = ['sine', 'triangle', 'square', 'sawtooth'];
  /** Limits of the numbers in a sound: lowest, highest, step. */
  const RANGES = {
    bpm: [60, 170, 1], swing: [0, 0.4, 0.02], cut: [200, 4000, 100], ccut: [300, 6000, 100], echo: [0, 1, 0.05], rev: [0, 1, 0.05],
    hat: [0, 1, 0.1], clap: [0, 1, 0.1], open: [0, 1, 0.1], tom: [0, 1, 0.1],
  };
  const style = (name, bpm, swing, drums, bass, keys, lead, cut, ccut, echo, rev, open, kick) => ({
    name, sound: { bpm, swing, drums, bass, keys, lead, cut, ccut, echo, rev, hat: 0.8, clap: 0.5, open, tom: 0.2, kick },
  });
  const STYLES = [
    style('Lo-Fi', 88, 0.16, 0, 'triangle', 'sine', 'triangle', 700, 1500, 0.3, 0.4, 0, [0, 7, 10]),
    style('Disco', 118, 0.04, 1, 'sawtooth', 'sawtooth', 'square', 1100, 1800, 0.3, 0.25, 0.8, [0, 4, 8, 12]),
    style('Techno', 134, 0, 1, 'sawtooth', 'square', 'sawtooth', 600, 1500, 0.35, 0.3, 0.8, [0, 4, 8, 12]),
    style('8-Bit', 150, 0, 2, 'square', 'square', 'square', 3000, 3000, 0.15, 0, 0, [0, 6, 8]),
    style('Dschungel', 102, 0.1, 1, 'sine', 'triangle', 'sine', 900, 1500, 0.35, 0.45, 0, [0, 3, 6, 10, 12]),
  ];
  const FORMS = ['line', 'sine', 'tri', 'saw', 'sq', 'sh'];
  /** Settings of the curve generator and their limits. */
  const CURVE = { form: 'sine', hits: 8, rot: 0, thick: 1, len: 16, amp: 3, mid: 3.5, tilt: 0, phase: 0, jit: 0, env: 'off', a: 0.25, d: 0.25, s: 0.6, r: 0.25 };
  const CURVE_RANGES = {
    hits: [0, 16, 1], rot: [0, 15, 1], thick: [1, 3, 1], len: [2, 32, 1], amp: [0, 3.5, 0.5], mid: [0, 7, 0.5], tilt: [-7, 7, 1],
    phase: [0, 1, 0.05], jit: [0, 4, 0.5], a: [0, 1, 0.05], d: [0, 1, 0.05], s: [0, 1, 0.05], r: [0, 1, 0.05],
  };

  const mod = (value, size) => ((value % size) + size) % size;
  const pick = (list, random) => list[Math.floor(random() * list.length)];
  const rowsOf = (mask) => [0, 1, 2, 3, 4, 5, 6, 7].filter((r) => mask & (1 << r));
  const empty = () => new Array(STEPS).fill(0);
  const chordName = ({ d, q }, key) => KEYS[(key + d) % 12] + QUALITIES[q][1];
  const lengthOf = (part) => part.prog.length * part.bars;

  /** Semitones above the root of the chord for a row of bass or keys. */
  function chordNote({ q }, row) {
    const [, , intervals, size] = QUALITIES[q];
    return intervals[row % size] + 12 * Math.floor(row / size);
  }

  /** Lowest useful frequency of a note given in semitones above C: from E1 to Eb2, so that small speakers still play it. */
  const rootHz = (semitones) => 32.703 * 2 ** ((mod(semitones - 4, 12) + 4) / 12);

  /** Semitones above the root of the key for a row of the melody; both scales have only five notes, so nothing clashes. */
  const leadNote = (mode, row) => [[0, 2, 4, 7, 9, 12, 14, 16], [0, 3, 5, 7, 10, 12, 15, 17]][mode][row];

  /** Which notes of a track start within a step: list of [index in the pattern, delay in steps]. */
  function hitsAt(speed, step) {
    if (speed === 2) {
      return [[mod(step * 2, STEPS), 0], [mod(step * 2 + 1, STEPS), 0.5]];
    }
    if (speed === 0.5) {
      return step % 2 ? [] : [[mod(step / 2, STEPS), 0]];
    }
    return [[mod(step, STEPS), 0]];
  }

  /**
   * Finds what sounds at a step: `now` counts from its first step on, before that still `before`.
   * Both are `{at, song, part}`. Returns the part, the bar inside of it and the position in the song (-1 without song).
   */
  function locate(step, { now, before, parts, order }) {
    const play = step >= now.at || !before ? now : before;
    const bar = Math.floor((step - play.at) / STEPS);
    const find = (id) => parts.find((part) => part.id === id) ?? parts[0];
    if (!play.song || order.length === 0) {
      const part = find(play.part);
      return { part, bar: mod(bar, lengthOf(part)), entry: -1 };
    }
    let rest = mod(bar, order.reduce((sum, id) => sum + lengthOf(find(id)), 0));
    let entry = 0;
    while (rest >= lengthOf(find(order[entry]))) {
      rest -= lengthOf(find(order[entry]));
      entry++;
    }
    return { part: find(order[entry]), bar: rest, entry };
  }

  /* ---------- Random patterns ---------- */

  /** Creates a new pattern that follows the habits of the instrument. */
  function invent(track, sound, random) {
    const chance = (value) => random() < value;
    if (track === 'beat') {
      return empty().map((_, s) => (sound.kick.includes(s) ? 1 : 0) | (s % 8 === 4 ? (chance(sound.clap) ? 4 : 2) : 0)
        | (chance(s % 2 ? sound.hat * sound.hat * 0.25 : sound.hat) ? 8 : 0) | (s % 4 === 2 && chance(sound.open) ? 16 : 0)
        | (s > 12 && chance(sound.tom) ? 32 : 0) | (chance(0.03) ? 64 << Math.floor(random() * 2) : 0));
    }
    // Short motif, repeated with small variations: that is what makes random notes sound intended.
    let row = 1 + Math.floor(random() * 5);
    const density = { bass: 0.4, keys: 0.22, lead: 0.42, zoo: 0.16 }[track];
    const motif = Array.from({ length: 8 }, (_, s) => {
      if (!chance(density + (s % 4 === 0 ? 0.35 : 0))) {
        return 0;
      }
      if (track === 'bass') {
        return 1 << (s === 0 ? 0 : pick([0, 0, 1, 3], random));
      }
      if (track === 'keys') {
        return 7 << pick([0, 1, 2], random);
      }
      const move = Math.floor(random() * 5) - 2;
      // Bouncing off the ends keeps the melody from getting stuck there.
      row = track === 'zoo' ? Math.floor(random() * ROWS) : row + move < 0 || row + move >= ROWS ? row - move : row + move;
      return 1 << row;
    });
    motif[0] ||= track === 'keys' ? 7 : 1 << (track === 'bass' ? 0 : row);
    return empty().map((_, s) => (s > 8 && chance(0.2) ? 0 : motif[s % 8]));
  }

  /** Adds two notes that a new pattern of this instrument could have, on empty steps if possible. */
  function more(track, steps, sound, random) {
    const result = [...steps];
    const ideas = [];
    for (let i = 0; i < 4; i++) {
      invent(track, sound, random).forEach((mask, s) => rowsOf(mask & ~steps[s]).forEach((r) => ideas.push([s, r, (steps[s] && track !== 'beat' ? 1 : 0) + random() * 0.9])));
    }
    ideas.sort((a, b) => a[2] - b[2]);
    let added = 0;
    for (const [s, r] of ideas) {
      if (added < 2 && !(result[s] & (1 << r))) {
        result[s] |= 1 << r;
        added++;
      }
    }
    return result;
  }

  /** Removes two notes; the ones on strong beats stay longest. */
  function fewer(steps, random) {
    const result = [...steps];
    const notes = steps.flatMap((mask, s) => rowsOf(mask).map((r) => [s, r, (s % 4 === 0 ? 0.7 : s % 2 === 0 ? 0.3 : 0) + random()]));
    notes.sort((a, b) => a[2] - b[2]).slice(0, 2).forEach(([s, r]) => {
      result[s] &= ~(1 << r);
    });
    return result;
  }

  /** Moves two notes a little and leaves the rest alone. */
  function vary(track, steps, random) {
    const result = [...steps];
    for (let n = 0; n < 2; n++) {
      const full = result.flatMap((mask, s) => (mask ? [s] : []));
      if (full.length === 0) {
        break;
      }
      const from = pick(full, random);
      const r = pick(rowsOf(result[from]), random);
      const pitched = track !== 'beat' && track !== 'zoo';
      const row = pitched && random() < 0.5 ? Math.min(ROWS - 1, Math.max(0, r + pick([-2, -1, 1, 2], random))) : r;
      const free = result.flatMap((mask, s) => (mask & (1 << row) ? [] : [s]));
      if (free.length > 0) {
        const to = row !== r && free.includes(from) ? from : pick(free, random);
        result[from] &= ~(1 << r);
        result[to] |= 1 << row;
      }
    }
    return result;
  }

  /** Moves a pattern in time; what leaves on one side comes back on the other. */
  const shift = (steps, by) => steps.map((_, s) => steps[mod(s - by, STEPS)]);

  /* ---------- Curves ---------- */

  const scatter = (n) => {
    const x = Math.sin(n * 127.1 + 311.7) * 43758.5;
    return x - Math.floor(x);
  };

  function envelope({ a, d, s, r }, i) {
    const t = (i + 0.5) / STEPS;
    const size = Math.max(1, a + d + r);
    if (t < a / size) {
      return (t / a) * size;
    }
    if (t < (a + d) / size) {
      return 1 - (1 - s) * ((t - a / size) / d) * size;
    }
    return t > 1 - r / size ? (s * (1 - t) * size) / r : s;
  }

  /** Height of the curve at a step, from 0 to 7. */
  function curveAt(g, i) {
    const x = i / g.len + g.phase;
    const f = x - Math.floor(x);
    const wave = { line: 0, sine: Math.sin(x * 2 * Math.PI), tri: 1 - 4 * Math.abs(f - 0.5), saw: 2 * f - 1, sq: f < 0.5 ? 1 : -1, sh: scatter(Math.floor(x)) * 2 - 1 }[g.form];
    const y = g.mid + g.amp * wave * (g.env === 'amp' ? envelope(g, i) : 1) + g.tilt * (i / 15 - 0.5);
    return Math.max(0, Math.min(ROWS - 1, y));
  }

  /** Spreads the notes evenly over the bar (Euclidean rhythm). */
  const curveHits = (g, i) => ((i + g.rot) * g.hits) % STEPS < g.hits && (g.env !== 'dens' || envelope(g, i) > scatter(i + 0.5) * 0.95);

  /** Pattern of a curve. The scatter depends only on the step, so that moving one control does not reshuffle everything. */
  function fromCurve(g) {
    return empty().map((_, i) => {
      if (!curveHits(g, i)) {
        return 0;
      }
      const row = Math.round(curveAt(g, i) + (scatter(i + 40) * 2 - 1) * g.jit);
      let mask = 0;
      for (let n = 0; n < g.thick; n++) {
        mask |= 1 << Math.max(0, Math.min(ROWS - 1, row + n * 2));
      }
      return mask;
    });
  }

  /** Random curve whose pattern has at least four notes and differs clearly from the old one. */
  function randomCurve(old, random) {
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    let g = CURVE;
    for (let attempt = 0; attempt < 20; attempt++) {
      g = {
        form: pick(FORMS, random), hits: int(5, 12), rot: int(0, 15), thick: int(0, 4) ? 1 : 2, len: int(3, 24), amp: int(2, 7) / 2, mid: int(4, 10) / 2,
        tilt: int(-4, 4), phase: int(0, 19) / 20, jit: int(0, 2) / 2, env: pick(['off', 'off', 'off', 'amp', 'dens'], random), a: int(0, 8) / 20, d: int(0, 8) / 20, s: int(8, 20) / 20, r: int(0, 8) / 20,
      };
      const steps = fromCurve(g);
      const count = (list) => list.reduce((sum, mask) => sum + rowsOf(mask).length, 0);
      if (count(steps) >= 4 && count(steps.map((mask, s) => mask ^ old[s])) >= 6) {
        break;
      }
    }
    return g;
  }

  /* ---------- Chords and sounds ---------- */

  /** Indexes in `SCALE` that sound good after a chord. */
  const follows = (mode, { d }) => NEXT[mode][Math.max(0, SCALE[mode].findIndex((x) => x.d === d))];

  /** Four chords, each of which follows well on the one before. */
  function randomChords(mode, random) {
    let index = random() < 0.75 ? 0 : pick([3, 4, 5], random);
    return Array.from({ length: 4 }, (_, n) => {
      if (n) {
        index = pick(NEXT[mode][index], random);
      }
      const { d, q } = SCALE[mode][index];
      const rich = [d === 7 ? 2 : 3, 4][q];
      if (rich !== undefined && random() < 0.3) {
        return chord(d, rich);
      }
      return chord(d, (d === 0 || d === 7) && random() < 0.1 ? pick([5, 6], random) : q);
    });
  }

  /** Moves chords from one mode to the other: the fifth chord of the scale stays the fifth. */
  function toMode(prog, from, to) {
    return prog.map(({ d, q }) => {
      const index = SCALE[from].findIndex((x) => x.d === d);
      if (index < 0) {
        return chord(d, q);
      }
      const plain = SCALE[to][index];
      return chord(plain.d, q === SCALE[from][index].q ? plain.q : { 3: plain.q === 1 ? 4 : 3, 4: plain.q === 0 ? 3 : 4 }[q] ?? q);
    });
  }

  function randomSound(random) {
    const int = (a, b) => a + Math.floor(random() * (b - a + 1));
    const wave = () => pick(WAVES, random);
    return {
      bpm: int(16, 32) * 5, swing: int(0, 10) / 50, drums: int(0, 2), bass: wave(), keys: wave(), lead: wave(), cut: int(4, 25) * 100, ccut: int(8, 40) * 100,
      echo: int(0, 12) / 20, rev: int(2, 14) / 20, hat: int(4, 10) / 10, clap: int(0, 10) / 10, open: int(0, 10) / 10, tom: int(0, 5) / 10,
      kick: [0, ...[3, 4, 6, 7, 8, 10, 11, 12, 14].filter(() => random() < 0.3)],
    };
  }

  return {
    STEPS, ROWS, TRACKS, KEYS, QUALITIES, SCALE, PROGRESSIONS, WAVES, RANGES, STYLES, FORMS, CURVE, CURVE_RANGES,
    rowsOf, empty, chordName, chordNote, rootHz, leadNote, lengthOf, hitsAt, locate, invent, more, fewer, vary, shift,
    curveAt, curveHits, fromCurve, randomCurve, follows, randomChords, toMode, randomSound,
  };
}
