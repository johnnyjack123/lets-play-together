/**
 * Turns control points into an evenly sampled closed racing line.
 * The function is self-contained because it is also sent to the browser as source text.
 *
 * @param {number[][]} control - Control points `[x, height, z]` in meters.
 * @returns {{n: number, step: number, length: number, x: number[], y: number[], z: number[], heading: number[], curve: number[],
 *   at: (distance: number) => {x: number, y: number, z: number, heading: number, curve: number, slope: number}}}
 *   Samples and a lookup by distance. A positive curve value turns right.
 */
export function buildTrack(control) {
  const count = control.length;
  const dense = [];
  for (let i = 0; i < count; i++) {
    const [a, b, c, d] = [-1, 0, 1, 2].map((o) => control[(i + o + count) % count]);
    for (let j = 0; j < 40; j++) {
      const t = j / 40;
      dense.push([0, 1, 2].map((k) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t +
        (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)));
    }
  }
  const lengths = [0];
  for (let i = 1; i <= dense.length; i++) {
    const p = dense[i - 1];
    const q = dense[i % dense.length];
    lengths.push(lengths[i - 1] + Math.hypot(q[0] - p[0], q[2] - p[2]));
  }
  const length = lengths[dense.length];
  const n = Math.round(length / 2);
  const step = length / n;
  let points = [];
  for (let i = 0, j = 0; i < n; i++) {
    while (lengths[j + 1] < i * step) {
      j++;
    }
    const t = (i * step - lengths[j]) / (lengths[j + 1] - lengths[j]);
    const p = dense[j];
    const q = dense[(j + 1) % dense.length];
    points.push([0, 1, 2].map((k) => p[k] + (q[k] - p[k]) * t));
  }
  const turn = (a, b) => Math.atan2(Math.sin(b - a), Math.cos(b - a));
  const headings = (list) => list.map((p, i) => {
    const q = list[(i + 1) % n];
    const o = list[(i + n - 1) % n];
    return Math.atan2(q[2] - o[2], q[0] - o[0]);
  });
  let heading = headings(points);
  const smooth = (i) => {
    let sum = 0;
    for (let k = -3; k < 3; k++) {
      sum += turn(heading[(i + k + n) % n], heading[(i + k + 1 + n) % n]);
    }
    return sum / (6 * step);
  };
  let curve = heading.map((_, i) => smooth(i));

  // Put the start line on the straightest stretch.
  let start = 0;
  let straightest = Infinity;
  for (let i = 0; i < n; i++) {
    let bend = 0;
    for (let k = -18; k < 22; k++) {
      bend += Math.abs(curve[(i + k + n) % n]);
    }
    if (bend < straightest) {
      straightest = bend;
      start = i;
    }
  }
  const rotate = (list) => list.slice(start).concat(list.slice(0, start));
  points = rotate(points);
  heading = rotate(heading);
  curve = rotate(curve);

  const at = (distance) => {
    const position = ((distance % length) + length) % length / step;
    const i = Math.floor(position) % n;
    const j = (i + 1) % n;
    const t = position - Math.floor(position);
    const mix = (k) => points[i][k] + (points[j][k] - points[i][k]) * t;
    return {
      x: mix(0), y: mix(1), z: mix(2),
      heading: heading[i] + turn(heading[i], heading[j]) * t,
      curve: curve[i] + (curve[j] - curve[i]) * t,
      slope: (points[j][1] - points[i][1]) / step,
    };
  };
  return {
    n, step, length, heading, curve, at,
    x: points.map((p) => p[0]), y: points.map((p) => p[1]), z: points.map((p) => p[2]),
  };
}

/**
 * Invents a random circuit without crossings or curves that are too tight to drive.
 *
 * @param {() => number} random - Random source in [0, 1).
 * @returns {number[][]} Control points for `buildTrack`.
 */
export function inventTrack(random) {
  for (let attempt = 0; ; attempt++) {
    // Every failed attempt gets a bit rounder, so this always terminates.
    const wildness = Math.max(0, 0.95 - attempt * 0.012);
    const count = 10 + Math.floor(random() * 4);
    const mirror = random() < 0.5 ? -1 : 1;
    const control = Array.from({ length: count }, (_, i) => {
      const angle = ((i + (random() - 0.5) * 0.4 * wildness) / count) * Math.PI * 2;
      const radius = 128 * (1 + (random() - 0.5) * wildness);
      return [Math.cos(angle) * radius, 1 + random() * 9, Math.sin(angle) * radius * mirror]
        .map((value) => Math.round(value * 10) / 10);
    });
    const track = buildTrack(control);
    if (track.curve.every((k) => Math.abs(k) < 1 / 21) && !hasNarrowGap(track)) {
      return control;
    }
  }
}

function hasNarrowGap(track) {
  const stride = 4;
  for (let i = 0; i < track.n; i += stride) {
    for (let j = i + stride; j < track.n; j += stride) {
      const along = Math.min(j - i, track.n - j + i) * track.step;
      const gap = Math.hypot(track.x[i] - track.x[j], track.z[i] - track.z[j]);
      if (along > 60 && gap < 40) {
        return true;
      }
    }
  }
  return false;
}
