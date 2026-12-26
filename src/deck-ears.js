/**
 * Finds tempo, first beat and key of a piece of music, so that own files can be mixed with everything else.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {Float32Array} samples - One channel of the music.
 * @param {number} rate - Samples per second.
 * @returns {{bpm: number, beat: number, root: number}} Beats per minute, time of the first beat of a bar in seconds, and the
 *   root of the minor key (or of the relative minor key) in semitones above A.
 */
export function listenTo(samples, rate) {
  const FRAMES = 200;
  const hop = Math.floor(rate / FRAMES);
  const perSecond = rate / hop;
  const count = Math.floor(samples.length / hop);
  const onset = new Float32Array(count);
  const bass = new Float32Array(count);
  const kick = new Float32Array(count);
  const smooth = 1 - Math.exp((-2 * Math.PI * 160) / rate);
  let low = 0;
  let lastAll = -9;
  let lastLow = -9;
  for (let f = 0; f < count; f++) {
    let all = 0;
    let deep = 0;
    for (let i = f * hop; i < (f + 1) * hop; i++) {
      low += (samples[i] - low) * smooth;
      all += samples[i] ** 2;
      deep += low * low;
    }
    const loudAll = Math.log(1e-4 + Math.sqrt(all / hop));
    const loudLow = Math.log(1e-4 + Math.sqrt(deep / hop));
    bass[f] = Math.sqrt(deep / hop);
    onset[f] = Math.max(0, loudAll - lastAll) + 1.5 * Math.max(0, loudLow - lastLow);
    // Linear, because a bass drum is by far the strongest push down there.
    kick[f] = Math.max(0, bass[f] - (bass[f - 2] ?? 0));
    lastAll = loudAll;
    lastLow = loudLow;
  }
  const mean = onset.reduce((sum, value) => sum + value, 0) / Math.max(1, count);

  // Rough tempo: how well the music fits to itself when it is moved by a few beats.
  const likeness = (lag) => {
    let sum = 0;
    const whole = Math.round(lag);
    for (let f = whole; f < count; f++) {
      sum += (onset[f] - mean) * (onset[f - whole] - mean);
    }
    return sum / Math.max(1, count - whole);
  };
  let best = { score: -Infinity, bpm: 120 };
  for (let bpm = 72; bpm < 176; bpm += 0.5) {
    const beat = (60 * perSecond) / bpm;
    const taste = Math.exp(-0.5 * (Math.log2(bpm / 122) / 0.55) ** 2);
    const score = (likeness(beat) + likeness(beat * 2) + likeness(beat * 4) + 0.6 * likeness(beat / 2) + 0.6 * likeness(beat / 4)) * taste;
    if (score > best.score) {
      best = { score, bpm };
    }
  }

  // Exact tempo: folds the whole piece into one beat; the sharper the peak, the better.
  const BINS = 48;
  const fold = (bpm, push = onset) => {
    const bins = new Float32Array(BINS);
    const step = bpm / 60 / perSecond;
    for (let f = 0; f < count; f++) {
      const phase = f * step;
      bins[Math.floor((phase - Math.floor(phase)) * BINS)] += push[f];
    }
    let peak = 0;
    let at = 0;
    for (let b = 0; b < BINS; b++) {
      const value = bins[b] + 0.6 * (bins[(b + 1) % BINS] + bins[(b + BINS - 1) % BINS]);
      if (value > peak) {
        peak = value;
        at = b;
      }
    }
    return { peak, at };
  };
  let { bpm } = best;
  for (const [range, width] of [[1.5, 0.05], [0.06, 0.005]]) {
    const center = bpm;
    let peak = 0;
    for (let tried = center - range; tried <= center + range; tried += width) {
      const found = fold(tried);
      if (found.peak > peak) {
        peak = found.peak;
        bpm = tried;
      }
    }
  }
  const nearest = Math.round(bpm);
  if (Math.abs(bpm - nearest) < 0.06) {
    // Music from a computer nearly always has a whole number here.
    bpm = nearest;
  }
  const length = 60 / bpm;
  const loudest = fold(bpm).at;
  // Hi-hats between the beats can be stronger than the beat itself, so the bass drum decides which half it is.
  const drum = fold(bpm, kick).at;
  const apart = Math.abs(((drum - loudest + BINS * 1.5) % BINS) - BINS / 2);
  const phase = (((apart > BINS / 4 ? drum : loudest) + 0.5) / BINS) * length;

  // The first beat of a bar is usually where the bass changes most.
  const change = [0, 0, 0, 0];
  let before = 0;
  for (let n = 0; (phase + (n + 1) * length) * perSecond < count; n++) {
    let sum = 0;
    const from = Math.floor((phase + n * length) * perSecond);
    const to = Math.floor((phase + (n + 1) * length) * perSecond);
    for (let f = from; f < to; f++) {
      sum += bass[f];
    }
    change[n % 4] += Math.abs(sum - before);
    before = sum;
  }
  const beat = phase + change.indexOf(Math.max(...change)) * length;

  // Key: how strong the twelve notes are, compared with the usual pattern of minor and major keys.
  const thin = Math.max(1, Math.floor(rate / 5500));
  const size = 4096;
  const notes = new Array(12).fill(0);
  const windows = Math.min(48, Math.floor(samples.length / thin / size));
  const reduced = new Float32Array(size);
  for (let w = 0; w < windows; w++) {
    const start = Math.floor(((w + 0.5) / windows) * (samples.length - size * thin));
    for (let i = 0; i < size; i++) {
      let sum = 0;
      for (let k = 0; k < thin; k++) {
        sum += samples[start + i * thin + k] ?? 0;
      }
      reduced[i] = (sum / thin) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / size));
    }
    const strengths = [];
    for (let note = 0; note < 60; note++) {
      const turn = 2 * Math.cos((2 * Math.PI * 55 * 2 ** (note / 12) * thin) / rate);
      let a = 0;
      let b = 0;
      for (let i = 0; i < size; i++) {
        const c = reduced[i] + turn * a - b;
        b = a;
        a = c;
      }
      strengths.push(Math.sqrt(Math.max(0, a * a + b * b - turn * a * b)));
    }
    const strongest = Math.max(1e-6, ...strengths);
    strengths.forEach((value, note) => {
      notes[note % 12] += value / strongest;
    });
  }
  const MINOR = [6.33, 2.68, 3.52, 5.38, 2.6, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17];
  const MAJOR = [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88];
  const fit = (profile, root) => {
    const centered = (list) => {
      const middle = list.reduce((sum, value) => sum + value, 0) / 12;
      return list.map((value) => value - middle);
    };
    const wanted = centered(profile);
    const heard = centered(notes);
    return heard.reduce((sum, value, note) => sum + value * wanted[(note - root + 12) % 12], 0) / Math.hypot(...wanted);
  };
  let key = { score: -Infinity, root: 0 };
  for (let root = 0; root < 12; root++) {
    for (const [profile, shift] of [[MINOR, 0], [MAJOR, 9]]) {
      const score = fit(profile, root);
      if (score > key.score) {
        key = { score, root: (root + shift) % 12 };
      }
    }
  }
  return { bpm: Math.round(bpm * 1000) / 1000, beat: Math.round(beat * 1000) / 1000, root: key.root };
}
