/**
 * Fingerings of chords on fretted instruments, and pictures of them.
 * The server also sends this function as source text, so it must not use anything from this module's scope.
 *
 * A grip is a list with one fret per string, the string that hangs on top first: 0 is open, -1 is not played.
 *
 * @param {any} tools - Result of `bandTools`.
 * @returns {any} Instruments and pure functions.
 */
export function bandGrips(tools) {
  /** Instruments: icon, name, names of the strings, and their pitches in semitones above C. */
  const INSTRUMENTS = {
    ukulele: ['🌺', 'Ukulele', 'GCEA', [7, 0, 4, 9]],
    baritone: ['🌴', 'Bariton-Ukulele', 'DGBE', [2, 7, 11, 4]],
    guitar: ['🎸', 'Gitarre', 'EADGBE', [4, 9, 2, 7, 11, 4]],
  };
  const X = -1;
  /** Common guitar grips that the forms below miss, by root and kind of chord as in `QUALITIES`. */
  const OPEN = {
    '0 0': [X, 3, 2, 0, 1, 0], '2 0': [X, X, 0, 2, 3, 2], '7 0': [3, 2, 0, 0, 0, 3], '2 1': [X, X, 0, 2, 3, 1], '0 2': [X, 3, 2, 3, 1, 0], '2 2': [X, X, 0, 2, 1, 2],
    '7 2': [3, 2, 0, 0, 0, 1], '11 2': [X, 2, 1, 2, 0, 2], '0 3': [X, 3, 2, 0, 0, 0], '2 3': [X, X, 0, 2, 2, 2], '5 3': [X, X, 3, 2, 1, 0], '7 3': [3, 2, 0, 0, 0, 2],
    '2 4': [X, X, 0, 2, 1, 1], '11 4': [X, 2, 0, 2, 0, 2], '0 5': [X, 3, 0, 0, 1, 3], '2 5': [X, X, 0, 2, 3, 0], '5 5': [X, X, 3, 0, 1, 3], '7 5': [3, 0, 0, 0, 3, 3],
    '0 6': [X, 3, 3, 0, 1, 1], '2 6': [X, X, 0, 2, 3, 3], '7 6': [3, 3, 0, 0, 1, 3], '2 7': [X, X, 0, 1, 3, 1],
    '4 5': [0, 2, 4, 4, 0, 0], '6 5': [X, X, 4, 1, 2, 4], '8 5': [X, X, 6, 3, 4, 6],
  };
  /** Ukulele grips that everybody learns, although the search finds shorter ones. */
  const USUAL = { '4 1': [0, 4, 3, 2], '1 7': [0, 1, 0, 4], '9 7': [2, 3, 5, 3], '5 3': [2, 4, 1, 3], '6 4': [2, 4, 2, 4] };
  /** Grips that work on every fret: root of the open form, then one form per kind of chord. */
  const FORMS = [
    [4, [[0, 2, 2, 1, 0, 0], [0, 2, 2, 0, 0, 0], [0, 2, 0, 1, 0, 0], [0, 2, 1, 1, 0, 0], [0, 2, 0, 0, 0, 0], null, [0, 2, 2, 2, 0, 0], [0, 1, 2, 0, X, X]]],
    [9, [[X, 0, 2, 2, 2, 0], [X, 0, 2, 2, 1, 0], [X, 0, 2, 0, 2, 0], [X, 0, 2, 1, 2, 0], [X, 0, 2, 0, 1, 0], [X, 0, 2, 2, 0, 0], [X, 0, 2, 2, 3, 0], [X, 0, 1, 2, 1, X]]],
  ];

  function onGuitar(root, q) {
    const moved = FORMS.flatMap(([base, forms]) => (forms[q] ? [{ by: (root - base + 12) % 12, form: forms[q] }] : [])).sort((a, b) => a.by - b.by)[0];
    return OPEN[`${root} ${q}`] ?? moved.form.map((fret) => (fret === X ? X : fret + moved.by));
  }

  /** Easiest grip on four strings that all sound: low on the neck, few fingers, short reach, and every note of the chord. */
  function onUkulele(root, q) {
    const notes = tools.QUALITIES[q][2].map((step) => (root + step) % 12);
    const places = INSTRUMENTS.ukulele[3].map((open) => Array.from({ length: 10 }, (_, fret) => fret).filter((fret) => notes.includes((open + fret) % 12)));
    let best = null;
    let least = Infinity;
    for (const g of places[0]) {
      for (const c of places[1]) {
        for (const e of places[2]) {
          for (const a of places[3]) {
            const grip = [g, c, e, a];
            const pressed = grip.filter(Boolean);
            const reach = pressed.length ? Math.max(...pressed) - Math.min(...pressed) : 0;
            const effort = pressed.reduce((sum, fret) => sum + fret, 0) + Math.max(...grip) + reach * 2;
            const sounding = new Set(grip.map((fret, i) => (INSTRUMENTS.ukulele[3][i] + fret) % 12));
            if (effort < least && reach <= 3 && sounding.size === notes.length) {
              best = grip;
              least = effort;
            }
          }
        }
      }
    }
    return best;
  }

  const known = new Map();
  /**
   * Fingering of a chord.
   *
   * @param {string} instrument - Key in `INSTRUMENTS`.
   * @param {number} root - Root in semitones above C.
   * @param {number} q - Kind of chord, index in `QUALITIES`.
   * @returns {number[]} One fret per string.
   */
  function gripOf(instrument, root, q) {
    // A baritone ukulele has the same distances between its strings, five semitones lower.
    const pitch = (((root + (instrument === 'baritone' ? 5 : 0)) % 12) + 12) % 12;
    const id = `${instrument === 'guitar'} ${pitch} ${q}`;
    if (!known.has(id)) {
      known.set(id, instrument === 'guitar' ? onGuitar(pitch, q) : USUAL[`${pitch} ${q}`] ?? onUkulele(pitch, q));
    }
    return known.get(id);
  }

  /** One finger across several strings: first and last string and the fret, or `null` if it is not needed. */
  function barreOf(grip) {
    const pressed = grip.filter((fret) => fret > 0);
    const fret = Math.min(...pressed);
    const from = grip.indexOf(fret);
    const to = grip.lastIndexOf(fret);
    return pressed.length > 3 && to > from && grip.slice(from, to + 1).every((other) => other > 0) ? { from, to, fret } : null;
  }

  /** The grip as text, for example `x32010`. */
  const gripText = (grip) => grip.map((fret) => (fret === X ? 'x' : fret)).join('');

  /**
   * Picture of a grip as SVG, seen from the front with the neck up.
   *
   * @param {string} instrument - Key in `INSTRUMENTS`.
   * @param {number[]} grip - One fret per string.
   * @returns {string} SVG source; it only contains numbers and the names of the strings.
   */
  function gripPicture(instrument, grip) {
    const names = INSTRUMENTS[instrument][2];
    const pressed = grip.filter((fret) => fret > 0);
    // Grips up to the fourth fret start at the nut, others at their lowest fret.
    const first = Math.max(...grip) <= 4 ? 1 : Math.min(...pressed);
    const rows = Math.max(4, Math.max(...grip) - first + 1);
    const gap = 11;
    const x = (string) => 16 + string * gap;
    const y = (fret) => 16 + (fret - first + 0.5) * 13;
    const right = x(grip.length - 1);
    const end = 16 + rows * 13;
    const barre = barreOf(grip);
    const line = (x1, y1, x2, y2, width) => `<path d="M${x1} ${y1}L${x2} ${y2}" stroke-width="${width}"/>`;
    return `<svg viewBox="0 0 ${right + 12} ${end + 14}" aria-hidden="true"><g stroke="currentColor" fill="none">${
      Array.from({ length: rows + 1 }, (_, i) => line(16, 16 + i * 13, right, 16 + i * 13, i === 0 && first === 1 ? 3 : 0.7)).join('')}${
      grip.map((_, i) => line(x(i), 16, x(i), end, 0.9)).join('')}</g>${
      first > 1 ? `<text x="7" y="${y(first) + 3}">${first}</text>` : ''}${
      barre ? `<rect class="dot" x="${x(barre.from) - 4.5}" y="${y(barre.fret) - 4.5}" width="${x(barre.to) - x(barre.from) + 9}" height="9" rx="4.500"/>` : ''}${
      grip.map((fret, i) => (fret > 0 ? `<circle class="dot" cx="${x(i)}" cy="${y(fret)}" r="4.500"/>` : fret ? `<text x="${x(i)}" y="11">×</text>` : `<circle class="open" cx="${x(i)}" cy="8" r="2.800"/>`)
        + `<text x="${x(i)}" y="${end + 11}">${names[i]}</text>`).join('')}</svg>`;
  }

  return { INSTRUMENTS, gripOf, barreOf, gripText, gripPicture };
}
