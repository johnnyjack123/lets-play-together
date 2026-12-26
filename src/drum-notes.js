/**
 * Writes one bar of drums as sheet music, for the DJ game and the music game.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {any} Pure functions and the voices.
 */
export function drumNotes() {
  /** Voices: name, height in the staff, and shape of the head. */
  const VOICES = {
    kick: ['Kick', 58, 'oval'], snare: ['Snare', 42, 'oval'], clap: ['Klatschen', 38, 'cross'], tom: ['Tom', 34, 'oval'],
    hat: ['Hi-Hat', 26, 'cross'], open: ['Hi-Hat offen', 26, 'open'], bell: ['Percussion', 18, 'triangle'], shaker: ['Rassel', 66, 'cross'],
  };
  const LEFT = 26;
  const GAP = 22;
  const WIDTH = LEFT + 16 * GAP + 4;
  const TOP = 4;
  const BOTTOM = 80;
  const x = (step) => LEFT + 9 + step * GAP;

  /**
   * Splits the steps of one beat into notes and the rest before them.
   *
   * @param {number[]} hits - Steps from 0 to 3 with at least one hit, in order.
   * @returns {{rest: number, notes: {at: number, length: number}[]}} Lengths in sixteenths; together they fill the beat.
   */
  function splitBeat(hits) {
    return { rest: hits.length ? hits[0] : 4, notes: hits.map((at, i) => ({ at, length: (hits[i + 1] ?? 4) - at })) };
  }

  const line = (x1, y1, x2, y2, width) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke="currentColor" stroke-width="${width}" fill="none"/>`;

  function head(cx, cy, shape, soft) {
    const look = soft ? ' opacity=".55"' : '';
    if (shape === 'oval') {
      return `<ellipse cx="${cx}" cy="${cy}" rx="4.800" ry="3.500" transform="rotate(-20 ${cx} ${cy})" fill="currentColor"${look}/>`;
    }
    if (shape === 'triangle') {
      return `<path d="M${cx - 4.5} ${cy + 3.5}L${cx + 4.5} ${cy + 3.5}L${cx} ${cy - 4}Z" fill="currentColor"${look}/>`;
    }
    return `<path d="M${cx - 3.5} ${cy - 3.5}L${cx + 3.5} ${cy + 3.5}M${cx - 3.5} ${cy + 3.5}L${cx + 3.5} ${cy - 3.5}" stroke="currentColor" stroke-width="1.700"${look}/>`
      + (shape === 'open' ? `<circle cx="${cx}" cy="${cy - 9}" r="2.600" stroke="currentColor" fill="none"/>` : '');
  }

  /** Rest of a given length, drawn in the middle of the staff. */
  function rest(length, at) {
    const cx = x(at);
    const dot = length === 3 ? `<circle cx="${cx + 7}" cy="44" r="1.500" fill="currentColor"/>` : '';
    if (length === 4) {
      return `<path d="M${cx - 2} 34L${cx + 3} 41Q${cx - 2} 45 ${cx + 3} 51Q${cx - 4} 48 ${cx - 1} 56" stroke="currentColor" stroke-width="2" fill="none"/>`;
    }
    const hook = (y) => `<circle cx="${cx - 2}" cy="${y}" r="1.800" fill="currentColor"/><path d="M${cx - 2} ${y + 1}Q${cx + 2} ${y + 2} ${cx + 4} ${y - 2}" stroke="currentColor" fill="none"/>`;
    return `${hook(42)}${length === 1 ? hook(48) : ''}${line(cx + 4, 40, cx, length === 1 ? 57 : 53, 1.2)}${dot}`;
  }

  /** Stems, beams and flags of one beat; `side` is 1 for stems up and -1 for stems down. */
  function stems(notes, beat, ends, side) {
    const edge = side > 0 ? TOP : BOTTOM;
    const place = (at) => x(beat * 4 + at) + side * 4.4;
    let svg = notes.map(({ at }) => line(place(at), ends[at], place(at), edge, 1.1)).join('');
    svg += notes.filter(({ length }) => length === 3).map(({ at }) => `<circle cx="${x(beat * 4 + at) + 8.5}" cy="${ends[at] - 2}" r="1.400" fill="currentColor"/>`).join('');
    if (notes.length === 1) {
      const [{ at, length }] = notes;
      for (let n = 0; n < (length === 4 ? 0 : length === 1 ? 2 : 1); n++) {
        const y = edge + side * n * 6;
        svg += `<path d="M${place(at)} ${y}Q${place(at) + 1} ${y + side * 6} ${place(at) + 7} ${y + side * 11}" stroke="currentColor" stroke-width="1.600" fill="none"/>`;
      }
      return svg;
    }
    svg += line(place(notes[0].at) - 0.5, edge, place(notes.at(-1).at) + 0.5, edge, 3.2);
    const second = edge + side * 5.5;
    notes.forEach(({ at, length }, i) => {
      if (length !== 1) {
        return;
      }
      if (notes[i + 1]?.length === 1) {
        svg += line(place(at), second, place(notes[i + 1].at), second, 2.8);
      } else if (notes[i - 1]?.length !== 1) {
        // A single sixteenth next to longer notes gets a short beam towards its neighbour.
        svg += line(place(at), second, place(at) + (i === 0 ? 8 : -8), second, 2.8);
      }
    });
    return svg;
  }

  /**
   * One bar as SVG. Hands have stems up, the foot has stems down.
   *
   * @param {Record<string, number[]>} parts - For each voice 16 steps: 0 nothing, 1 hit, less than 1 soft hit.
   * @returns {string} SVG source, only made of numbers.
   */
  function picture(parts) {
    const used = Object.keys(parts).filter((voice) => VOICES[voice] && parts[voice].some(Boolean));
    let svg = [26, 34, 42, 50, 58].map((y) => line(4, y + 4, WIDTH - 3, y + 4, 0.7)).join('').replaceAll('stroke="currentColor"', 'stroke="currentColor" opacity=".55"');
    svg += `<path d="M10 38V54M15 38V54" stroke="currentColor" stroke-width="3"/>${line(WIDTH - 3, 30, WIDTH - 3, 62, 1.5)}`;
    for (const side of [1, -1]) {
      const voices = used.filter((voice) => (voice === 'kick') === (side < 0));
      for (let beat = 0; beat < 4; beat++) {
        const hits = [0, 1, 2, 3].filter((at) => voices.some((voice) => parts[voice][beat * 4 + at]));
        const { rest: pause, notes } = splitBeat(hits);
        if (pause && side > 0) {
          svg += rest(pause, beat * 4);
        }
        const ends = {};
        for (const at of hits) {
          const here = voices.filter((voice) => parts[voice][beat * 4 + at]);
          ends[at] = Math.max(...here.map((voice) => VOICES[voice][1]));
          svg += here.map((voice) => head(x(beat * 4 + at), VOICES[voice][1], VOICES[voice][2], parts[voice][beat * 4 + at] < 1)).join('');
          if (here.includes('bell')) {
            svg += line(x(beat * 4 + at) - 7, 22, x(beat * 4 + at) + 7, 22, 0.7);
          }
        }
        if (notes.length) {
          svg += stems(notes, beat, ends, side);
        }
      }
    }
    const counts = Array.from({ length: 8 }, (_, i) => `<text x="${x(i * 2)}" y="97"${i % 2 ? ' opacity=".6"' : ''}>${i % 2 ? '+' : i / 2 + 1}</text>`).join('');
    return `<svg viewBox="0 -10 ${WIDTH} 110" aria-hidden="true">${svg}${counts}</svg>`;
  }

  /** Names of the voices in use, for the line below the picture. */
  const legend = (parts) => Object.keys(VOICES).filter((voice) => parts[voice]?.some(Boolean)).map((voice) => VOICES[voice][0]).join(', ');

  /** Place of a step in the picture, from 0 to 1. */
  const placeOf = (step) => x(step) / WIDTH;

  return { VOICES, splitBeat, picture, legend, placeOf };
}
