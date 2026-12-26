/** Steps (sixteenth notes) of one bar. */
export const BAR = 16;

/** Slowest and fastest tempo in beats per minute. */
export const TEMPO = [84, 152];

/** Steps of one section of a song. */
export const SECTION = BAR * 8;

/**
 * Structure of all built-in songs, eight bars each. `mask` says what plays: 1 drums, 2 bass, 4 chords, 8 melody.
 * `kind` is "build" for the tension before a drop and "drop" for the part after it.
 */
export const SECTIONS = [
  { mask: 3, kind: '' }, { mask: 7, kind: '' }, { mask: 12, kind: 'build' }, { mask: 15, kind: 'drop' }, { mask: 15, kind: '' },
  { mask: 6, kind: '' }, { mask: 12, kind: 'build' }, { mask: 15, kind: 'drop' }, { mask: 15, kind: '' }, { mask: 3, kind: '' },
];

/**
 * The built-in songs as recipes: browsers play them with their own synthesizer, so there are no audio files.
 * Rhythms have one character per step (`x` hit, `o` soft hit). Notes have one word per step: `.` is a rest, `-` holds
 * the note, numbers are semitones above the chord (bass) or above the key (melody). `chords` has one entry per bar.
 * `mix` balances bass, chords and melody against the drums.
 */
export const SONGS = [
  {
    name: 'Balkonien', style: 'Tropical House', color: '#ff9b3a', bpm: 114, root: 0, swing: 0.08, kit: 'house', mix: [0.9, 0.42, 1.3], chords: [[-4, 'M'], [-2, 'M'], [0, 'm'], [0, 'm']],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...xo', p: '...x..x....x..x.' },
    bass: ['sub', '0 - . . . . 0 . . 0 - . 7 . 5 .'], stab: ['marimba', 'x..x..x...x..x..', 2600],
    lead: ['flute', '12 - . 10 . . 7 - 10 - . . 7 . 5 . 3 - . 5 . . 7 - - - . . . . 3 5 7 - . 10 . . 12 - 15 - . . 12 . 10 . 7 - . 5 . . 3 - - - . . . . . .'],
  },
  {
    name: 'Schleudergang', style: 'Techno', color: '#8f9bb8', bpm: 130, root: -2, swing: 0, kit: 'techno', mix: [1, 2, 1.2], chords: [[0, 'm'], [0, 'm'], [0, 'm'], [-2, 'M']],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: 'o.xoo.xoo.xoo.xo', o: '..x...x...x...x.', p: 'x..x..x..x..x..x' },
    bass: ['reese', '. 0 0 0 . 0 0 0 . 0 0 0 . 0 0 3'], stab: ['super', '...x......x.....', 1500],
    lead: ['acid', '0 0 12 0 3 0 10 0 0 7 0 12 0 3 5 0 0 0 12 0 3 0 10 0 0 7 0 15 0 12 10 7'],
  },
  {
    name: 'Aufzug nach oben', style: 'Trance', color: '#5ab8ff', bpm: 134, root: 3, swing: 0, kit: 'house', mix: [1.35, 1.05, 1.4], chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '..x...x...x...x.' },
    bass: ['saw', '. . 0 . . . 0 . . . 0 . . . 0 0'], stab: ['super', 'x.xx.xx.x.xx.xx.', 2200],
    lead: ['super', '12 - - 15 - - 12 - 19 - - - 17 - 15 - 12 - - 15 - - 12 - 8 - - - 10 - 12 - 15 - - 19 - - 15 - 22 - - - 19 - 17 - 14 - - 17 - - 14 - 10 - - - 12 - 14 -'],
  },
  {
    name: 'Kellertrap', style: 'Trap', color: '#b06bff', bpm: 124, root: -4, swing: 0, kit: 'trap', mix: [0.36, 0.7, 0.85], chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
    drums: { k: 'x.....x...x.....', s: '........x.......', h: 'x.x.x.xxx.x.xxxx', o: '..............x.' },
    bass: ['e808', '0 - - - - . 0 - . . 0 - - - 3 -'], stab: ['choir', 'x---------------', 1800],
    lead: ['bell', '12 . . . 15 . . . 14 . . . 7 . . . 12 . . . 15 . . . 19 . 17 . 15 . 14 .'],
  },
  {
    name: 'Pixelpudding', style: '8-Bit', color: '#5ae08a', bpm: 132, root: 2, swing: 0, kit: 'chip', mix: [1.4, 1.8, 2.3], chords: [[0, 'm'], [-4, 'M'], [-2, 'M'], [0, 'm']],
    drums: { k: 'x...x...x..xx...', s: '....x.......x..x', h: 'x.x.x.x.x.x.x.x.' },
    bass: ['square', '0 . 12 . 0 . 12 . 0 . 12 . 7 . 12 .'], stab: ['chip', 'xxxxxxxxxxxxxxxx', 4500],
    lead: ['chip', '24 . 22 . 19 . 15 . 17 . 19 . 22 . 19 . 24 . 27 . 24 . 22 . 19 - - - . . . . 15 . 17 . 19 . 22 . 19 . 17 . 15 . 12 . 15 . . 15 . . 17 . 19 - - - 24 - - -'],
  },
  {
    name: 'Nachtschicht', style: 'Synthwave', color: '#ff3d8b', bpm: 112, root: -3, swing: 0, kit: 'wave', mix: [1, 0.9, 1.35], chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M']],
    drums: { k: 'x...x...x...x...', s: '....x.......x...', h: 'x.x.x.x.x.x.x.xx', p: '..............xx' },
    bass: ['saw', '0 . 0 . 0 . 0 . 0 . 0 . 0 . 12 .'], stab: ['super', 'x---------------', 1300],
    lead: ['saw', '12 - - - - - 10 - 12 - - - 15 - - - 14 - - - 12 - - - 10 - - - - - - - 19 - - - - - 17 - 15 - - - 14 - - - 10 - - - 14 - - - 12 - - - - - . .'],
  },
  {
    name: 'Oma dreht auf', style: 'Polka House', color: '#ffd84a', bpm: 128, root: 5, swing: 0, kit: 'house', mix: [1.05, 2.2, 2.3], chords: [[0, 'm'], [5, 'm'], [-2, 'M'], [3, 'M']],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: '..x...x...x...x.', p: '......x.......xx' },
    bass: ['tuba', '0 - . . 7 - . . 0 - . . 7 - . .'], stab: ['accordion', '..x...x...x...x.', 3200],
    lead: ['accordion', '12 . 12 14 15 . 12 . 19 . 15 . 12 . . . 17 . 17 19 20 . 17 . 24 . 20 . 17 . . . 22 . 20 . 19 . 17 . 14 . 17 . 22 . . . 15 . 14 . 12 . 10 . 7 . 10 . 15 . . .'],
  },
  {
    name: 'Treppenhaus-Dub', style: 'Dub', color: '#39e0c8', bpm: 116, root: -5, swing: 0.14, kit: 'wave', mix: [0.7, 1.6, 1.4], chords: [[0, 'm'], [0, 'm'], [5, 'm'], [-2, 'M']],
    drums: { k: 'x.......x.......', s: '........x.....o.', h: 'x.xox.xox.xox.xo', p: '....x.......x...' },
    bass: ['sub', '0 - - . 0 . 3 - . . 7 - 5 - 3 .'], stab: ['organ', '....x.......x.x.', 1900],
    lead: ['flute', '. . . . 12 - 10 . 7 - - - . . . . . . . . 10 - 7 . 5 - 3 - . . . . . . . . 15 - 12 . 10 - - - . . . . 7 . 10 . 12 - - - - - - - . . . .'],
  },
  {
    name: 'Rauchmelder', style: 'Breakbeat', color: '#ff5454', bpm: 136, root: 1, swing: 0.05, kit: 'break', mix: [0.95, 0.58, 2.8], chords: [[0, 'm'], [0, 'm'], [-4, 'M'], [-2, 'M']],
    drums: { k: 'x.x.......xx....', s: '....x..o.o..x..o', h: 'x.x.x.x.x.x.x.x.', o: '..........x.....' },
    bass: ['reese', '0 - - - - . 0 . 3 - - . -2 - - .'], stab: ['piano', 'x..x..x.........', 4200],
    lead: ['beep', '24 . . . . . 24 . . . 27 . . . . . 24 . . . . . 24 . . . 22 . 19 . . .'],
  },
  {
    name: 'Discokugel brennt', style: 'Disco', color: '#ff7ad9', bpm: 120, root: -1, swing: 0.05, kit: 'house', mix: [0.38, 0.45, 1.85], chords: [[0, 'm'], [5, 'm'], [-2, 'M'], [3, 'M']],
    drums: { k: 'x...x...x...x...', c: '....x.......x...', h: 'x.xxx.xxx.xxx.xx', o: '..x...x...x...x.', p: '...x...x...x..xx' },
    bass: ['slap', '0 . 12 . 0 . 12 . 0 . 12 0 . 7 10 12'], stab: ['piano', 'x..x..x..x..x.x.', 3600],
    lead: ['super', '. . 12 . 15 . 12 - . . 12 . 10 . 12 - . . 17 . 20 . 17 - . . 17 . 15 . 17 - . . 14 . 17 . 14 - . . 14 . 12 . 10 - . . 15 . 19 . 22 - 19 . 15 . 12 . 10 .'],
  },
];
