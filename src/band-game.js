import { bandTools } from './band-tools.js';
import { Roster } from './roster.js';

const tools = bandTools();
const { STEPS, TRACKS, STYLES, RANGES, QUALITIES } = tools;
const PADS = 12;
const HORN = 0;
const APPLAUSE = 1;
/** Names of the tracks in messages to the players. */
const LABELS = { beat: 'Beat', bass: 'Bass', keys: 'Tasten', lead: 'Melodie', zoo: 'Zoo' };
const LETTERS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
const MAX_ORDER = 16;
const MAX_CHORDS = 8;
const MAX_OWN = 12;
const MAX_UNDO = 30;
/** Changes of the same thing within this time in milliseconds are undone together. */
const SAME_MOVE = 1500;
/** Chords of the styles before version 2.4.0, for old saved songs. All of them were in A minor. */
const OLD_CHORDS = [
  [[0, 1], [8, 0], [3, 0], [10, 0]], [[0, 1], [5, 1], [10, 0], [3, 0]], [[0, 1], [0, 1], [8, 0], [10, 0]],
  [[0, 1], [8, 0], [10, 0], [0, 1]], [[0, 1], [10, 0], [8, 0], [10, 0]],
];
/** Ways to replace a whole pattern, with the text for the other players. */
const FILLS = { curve: 'malt eine Kurve', vary: 'variiert', more: 'füllt auf', fewer: 'dünnt aus', shift: 'verschiebt', draw: 'zeichnet' };
/** Fans needed for each venue. */
const VENUES = [0, 25, 80, 200, 450, 1000, 2200, 5000];

const bits = (mask) => mask.toString(2).replaceAll('0', '').length;

/** Wishes of the audience. `check` sees only tracks that are not muted; `live` wishes count actions since they appeared. */
const WISHES = [
  { text: 'Mehr Kuhglocke! Mindestens 4', check: (g) => g.count('beat', 6) >= 4 },
  { text: 'Bass-Drum auf 1, 5, 9 und 13', check: (g) => [0, 4, 8, 12].every((s) => g.has('beat', s, 0)) },
  { text: 'Klatschen auf 5 und 13', check: (g) => [4, 12].every((s) => g.has('beat', s, 2)) },
  { text: 'Zappelige Hi-Hats, mindestens 8', check: (g) => g.count('beat', 3) >= 8 },
  { text: 'Eine Basslinie mit 6 Tönen', check: (g) => g.notes('bass') >= 6 },
  { text: 'Fetter Akkord: 3 Tasten auf einmal', check: (g) => g.live('keys').some((mask) => bits(mask) >= 3) },
  { text: 'Eine Melodie, die 4 Töne hochklettert', check: (g) => g.climbs(1) },
  { text: 'Eine Melodie, die 4 Töne runterpurzelt', check: (g) => g.climbs(-1) },
  { text: 'Streichelzoo: 3 verschiedene Tiere', check: (g) => bits(g.live('zoo').reduce((a, b) => a | b, 0)) >= 3 },
  { text: 'Eine Katze genau auf die 1', check: (g) => g.has('zoo', 0, 0) },
  { text: 'Ein Rülpser auf die 13', check: (g) => g.has('zoo', 12, 4) },
  { text: 'Weniger ist mehr: höchstens 12 Töne (Tipp: stumm)', check: (g) => g.total() >= 3 && g.total() <= 12 },
  { text: 'Volles Brett: 36 Töne insgesamt', check: (g) => g.total() >= 36 },
  { text: 'Nur Beat und Bass, Rest stumm', check: (g) => g.notes('beat') > 2 && g.notes('bass') > 2 && g.total() === g.notes('beat') + g.notes('bass') },
  { text: 'A cappella: nur noch Tiere!', check: (g) => g.notes('zoo') >= 3 && g.total() === g.notes('zoo') },
  { text: 'Kunstpause: 14, 15 und 16 leer', check: (g) => g.total() >= 6 && [13, 14, 15].every((s) => TRACKS.every((t) => g.live(t)[s] === 0)) },
  { text: 'Alle fünf Instrumente gleichzeitig', check: (g) => TRACKS.every((t) => g.notes(t) >= 2) },
  { text: 'Wir wollen einen anderen Stil!', check: (g, w) => g.style !== w.style },
  { text: 'Was Fröhliches! Spielt in Dur', check: (g) => g.mode === 0 },
  { text: 'Was Trauriges! Spielt in Moll', check: (g) => g.mode === 1 },
  { text: 'Schneller! Mindestens 140 BPM', check: (g) => g.sound.bpm >= 140 },
  { text: 'Kuschelrunde: höchstens 90 BPM', check: (g) => g.sound.bpm <= 90 },
  { text: 'Klingt wie in der Kirche: viel Hall', check: (g) => g.sound.rev >= 0.7 },
  { text: 'Etwas Jazz: ein Akkord mit 7', check: (g) => g.heard().prog.some(({ q }) => q >= 2 && q <= 4) },
  { text: 'Solo für die Melodie!', check: (g) => g.solo.size === 1 && g.solo.has('lead') && g.notes('lead') >= 3 },
  { text: 'Doppeltes Tempo beim Bass', check: (g) => g.speed.bass === 2 && g.notes('bass') >= 2 },
  { text: 'Ein zweiter Teil, der anders klingt', check: (g) => new Set(g.parts.map((part) => JSON.stringify(part.tracks))).size >= 2 },
  { text: 'Alle zusammen auf die Tröte!', live: true, check: (g) => [...g.players.values()].every((p) => g.clock() - p.hornAt < 3000) },
  { text: 'Eigenapplaus! 10-mal klatschen lassen', live: true, check: (g, w) => w.applause >= 10 },
  { text: 'Soundboard-Gewitter: 25 Geräusche', live: true, check: (g, w) => w.pads >= 25 },
  { text: 'Jeder setzt 3 neue Töne', live: true, check: (g) => [...g.players.values()].every((p) => p.placed >= 3) },
];

const steps = (value) => Array.from({ length: STEPS }, (_, s) => (Number.isInteger(value?.[s]) ? value[s] & 255 : 0));
const isChord = (x) => Number.isInteger(x?.d) && x.d >= 0 && x.d < 12 && Boolean(QUALITIES[x.q]) && Number.isInteger(x.q);
const chords = (value) => (Array.isArray(value) ? value.slice(0, MAX_CHORDS).filter(isChord).map(({ d, q }) => ({ d, q })) : []);
const isStep = (value) => Number.isInteger(value) && value >= 0 && value < STEPS;
const inside = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;

/** Cleans up one value of a sound; returns `undefined` if it is unusable. */
function soundValue(key, value) {
  if (Object.hasOwn(RANGES, key)) {
    const [low, high] = RANGES[key];
    return Number.isFinite(value) ? Math.round(Math.min(high, Math.max(low, value)) * 100) / 100 : undefined;
  }
  if (['bass', 'keys', 'lead'].includes(key)) {
    return tools.WAVES.includes(value) ? value : undefined;
  }
  if (key === 'drums') {
    return inside(value, 0, 2) ? value : undefined;
  }
  return key === 'kick' && Array.isArray(value) ? [...new Set(value.filter(isStep))] : undefined;
}

/** Complete sound from untrusted data; what is missing comes from `base`. */
const cleanSound = (raw, base) => Object.fromEntries(Object.keys(base).map((key) => [key, soundValue(key, raw?.[key]) ?? structuredClone(base[key])]));
const cleanName = (raw) => [...String(raw ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 16).join('');

/**
 * Cooperative music making: shared one-bar patterns with five instruments and a chord progression, up to eight
 * of them arranged to a song, a live soundboard and an audience that keeps asking for things.
 * Browsers create the sound themselves and follow the clock of the server, so everybody hears the same beat.
 */
export class BandGame extends Roster {
  /**
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   * @param {() => number} [clock] - Steady clock in milliseconds.
   */
  constructor(saved = null, random = Math.random, clock = () => performance.now()) {
    super({ random, botNames: [], minimum: 0 });
    this.clock = clock;
    this.botsEnabled = false;
    /** Set when there is something new to save. @type {boolean} */
    this.changed = false;
    /** Own sounds of the group with their names. @type {{name: string, sound: any}[]} */
    this.own = (Array.isArray(saved?.own) ? saved.own : []).slice(0, MAX_OWN).map((x) => ({ name: cleanName(x?.name) || 'Mein Stil', sound: cleanSound(x?.sound, STYLES[0].sound) }));
    /** Index of the chosen style, own ones follow after the built-in ones; -1 for a random sound. @type {number} */
    this.style = inside(saved?.style, -1, STYLES.length + this.own.length - 1) ? saved.style : 0;
    this.sound = cleanSound(saved?.sound, this.styles()[this.style]?.sound ?? STYLES[0].sound);
    this.key = inside(saved?.key, 0, 11) ? saved.key : 9;
    this.mode = saved?.mode === 0 ? 0 : 1;
    const old = saved?.tracks ? OLD_CHORDS[this.style] : null;
    const start = { id: 'A', prog: old?.map(([d, q]) => ({ d, q })) ?? structuredClone(tools.PROGRESSIONS[this.mode][0][1]), bars: 1, tracks: this.patterns(saved?.tracks) };
    if (!saved) {
      // A plain beat to start with, so that nobody faces silence.
      start.tracks.beat = [1, 0, 8, 0, 3, 0, 8, 0, 1, 0, 9, 0, 3, 0, 8, 0];
    }
    /** Patterns with their chords, by letter. @type {{id: string, prog: {d: number, q: number}[], bars: number, tracks: Record<string, number[]>}[]} */
    this.parts = [];
    for (const raw of Array.isArray(saved?.parts) ? saved.parts : []) {
      const prog = chords(raw?.prog);
      if (LETTERS.includes(raw?.id) && prog.length > 0 && !this.parts.some((part) => part.id === raw.id)) {
        this.parts.push({ id: raw.id, prog, bars: raw.bars === 2 ? 2 : 1, tracks: this.patterns(raw.tracks) });
      }
    }
    if (this.parts.length === 0) {
      this.parts.push(start);
    }
    /** Letter of the part that everybody works on. @type {string} */
    this.active = this.parts.some((part) => part.id === saved?.active) ? saved.active : this.parts[0].id;
    /** The song as a list of letters. @type {string[]} */
    this.order = this.cleanOrder(saved?.order);
    this.muted = new Set();
    this.solo = new Set();
    /** Tracks that the dice for everything must not touch. @type {Set<string>} */
    this.safe = new Set((Array.isArray(saved?.safe) ? saved.safe : []).filter((name) => TRACKS.includes(name)));
    this.speed = Object.fromEntries(TRACKS.map((name) => [name, [0.5, 1, 2].includes(saved?.speed?.[name]) ? saved.speed[name] : 1]));
    this.volume = Object.fromEntries(TRACKS.map((name) => [name, saved?.volume?.[name] >= 0 && saved.volume[name] <= 1 ? saved.volume[name] : 0.8]));
    this.fans = Number.isFinite(saved?.fans) && saved.fans >= 0 ? saved.fans : 0;
    this.origin = { at: clock(), step: 0 };
    /** What plays from which step on, and what played before that. */
    this.now = { at: 0, song: false, part: this.active };
    this.before = null;
    this.hype = 0;
    this.drop = null;
    this.dropVotes = new Set();
    this.dropVoteAt = 0;
    this.wish = null;
    this.wishPause = 6;
    this.events = [];
    this.fresh = true;
    this.whole = false;
  }

  /**
   * Patterns of the part that everybody works on.
   *
   * @returns {Record<string, number[]>} 16 bit masks per track.
   */
  get tracks() {
    return this.current.tracks;
  }

  /**
   * Adds a player.
   *
   * @param {string} name - Display name.
   * @returns {any | null} The new player, or `null` if the band is full.
   */
  addPlayer(name) {
    const p = this.createPlayer(name);
    if (p) {
      Object.assign(p, { hornAt: -1e9, placed: 0, padBudget: 10, track: 'beat', doing: 0, undo: [] });
    }
    return p;
  }

  /**
   * Removes a player; the song stays.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    if (this.deletePlayer(id)) {
      // Nobody should come back to a silent song and wonder why.
      this.solo.clear();
    }
    this.dropVotes.delete(id);
  }

  /** There are no bots in this game. */
  toggleBots() {}

  /** Holding a button is not used in this game. */
  action() {}

  /**
   * Handles the messages of the band. Invalid ones are ignored.
   *
   * @param {number} id - Player id.
   * @param {any} message - Decoded message from the browser.
   */
  receive(id, message) {
    const p = this.players.get(id);
    const handler = p && typeof message.t === 'string' && Object.hasOwn(HANDLERS, message.t) ? HANDLERS[message.t] : null;
    if (handler) {
      handler(this, p, message, TRACKS.includes(message.track));
    }
  }

  /**
   * Advances wishes, hype and drops.
   *
   * @param {number} dt - Time step in seconds.
   */
  step(dt) {
    if (this.players.size === 0) {
      return;
    }
    for (const p of this.players.values()) {
      p.padBudget = Math.min(10, p.padBudget + dt * 8);
    }
    const position = this.position();
    if (this.drop && position >= this.drop.start + STEPS * 5) {
      this.drop = null;
    }
    if (this.dropVotes.size > 0) {
      // More than half is enough, otherwise one forgotten phone would block the drop.
      if (this.dropVotes.size * 2 > this.players.size) {
        // One bar of tension from the next bar line on, then four bars of madness.
        this.drop = { start: (Math.floor(position / STEPS) + 1) * STEPS };
        this.hype = 0.15;
        this.dropVotes.clear();
        this.gain(0.35);
        this.events.push(['drop']);
        this.dirty = true;
      } else if (this.clock() - this.dropVoteAt > 6000) {
        this.dropVotes.clear();
        this.dirty = true;
      }
    }
    if (this.hype < 1) {
      this.hype = Math.max(0, this.hype - dt * 0.002);
    }
    if (this.now.song && this.order.length > 0) {
      // During the concert the audience just listens. It likes songs with more than one part.
      this.hype = Math.min(1, this.hype + (new Set(this.order).size > 1 ? dt * 0.008 : 0));
    } else {
      this.stepWish(dt);
    }
  }

  /**
   * Rarely changing state.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info', bots: false, bpm: this.sound.bpm, style: this.style, sound: this.sound, own: this.own.map((x) => x.name), key: this.key, mode: this.mode,
      origin: this.origin, now: this.now, before: this.before, active: this.active, order: this.order,
      parts: this.parts.map(({ id, prog, bars }) => ({ id, prog, bars })),
      muted: [...this.muted], solo: [...this.solo], safe: [...this.safe], speed: this.speed, volume: this.volume, drop: this.drop, votes: [...this.dropVotes],
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: false, score: 0, track: p.track, undo: p.undo.at(-1)?.label ?? '' })),
    };
  }

  /**
   * Complete song for clients that just arrived.
   *
   * @returns {object} JSON-serializable message.
   */
  sync() {
    return { t: 'song', patterns: this.allPatterns() };
  }

  /**
   * State for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const now = this.clock();
    const next = VENUES[this.venue() + 1] ?? null;
    const message = {
      t: 's', at: now, hype: Math.round(this.hype * 1000) / 1000, fans: this.fans, venue: this.venue(), from: VENUES[this.venue()], next,
      wish: this.wish ? [this.wish.text, Math.round(this.wish.left * 10) / 10, this.wish.time, Math.round(this.wish.held * 100) / 100] : null,
      busy: [...this.players.values()].filter((p) => now - p.doing < 350).map((p) => p.id),
      e: this.events,
    };
    if (this.fresh) {
      // Usually only the notes of one part change.
      message.patterns = this.whole ? this.allPatterns() : { [this.active]: this.tracks };
      message.whole = this.whole;
      this.fresh = false;
      this.whole = false;
    }
    this.events = [];
    return message;
  }

  /**
   * Song and fans for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    const { parts, active, order, key, mode, style, sound, own, speed, volume, fans } = this;
    return { parts, active, order, key, mode, style, sound, own, speed, volume, safe: [...this.safe], fans };
  }

  /**
   * Notes of a track as the audience hears them.
   *
   * @param {string} name - Track name.
   * @returns {number[]} One bit mask per step; all zero if the track is muted.
   */
  live(name) {
    const silent = this.muted.has(name) || (this.solo.size > 0 && !this.solo.has(name)) || this.volume[name] === 0;
    return silent ? tools.empty() : this.heard().tracks[name];
  }

  /**
   * Part that is playing right now, which can differ from the one everybody works on.
   *
   * @returns {any} One of `parts`.
   */
  heard() {
    return tools.locate(this.position(), this).part;
  }

  /**
   * Checks for a single audible note.
   *
   * @param {string} name - Track name.
   * @param {number} step - Step from 0 to 15.
   * @param {number} row - Row from 0 to 7.
   * @returns {boolean} Whether the note is set.
   */
  has(name, step, row) {
    return (this.live(name)[step] & (1 << row)) !== 0;
  }

  /**
   * Counts the notes in one row of a track.
   *
   * @param {string} name - Track name.
   * @param {number} row - Row from 0 to 7.
   * @returns {number} Number of audible notes.
   */
  count(name, row) {
    return this.live(name).filter((mask) => mask & (1 << row)).length;
  }

  /**
   * Counts all notes of a track.
   *
   * @param {string} name - Track name.
   * @returns {number} Number of audible notes.
   */
  notes(name) {
    return this.live(name).reduce((sum, mask) => sum + bits(mask), 0);
  }

  /**
   * Counts all notes of the song.
   *
   * @returns {number} Number of audible notes.
   */
  total() {
    return TRACKS.reduce((sum, name) => sum + this.notes(name), 0);
  }

  /**
   * Checks whether the melody moves four notes in a row in one direction.
   *
   * @param {number} direction - 1 for up, -1 for down.
   * @returns {boolean} Whether there is such a run.
   */
  climbs(direction) {
    let run = 1;
    let last = null;
    for (const mask of this.live('lead')) {
      if (mask) {
        const row = 31 - Math.clz32(mask);
        run = last !== null && (row - last) * direction > 0 ? run + 1 : 1;
        last = row;
        if (run >= 4) {
          return true;
        }
      }
    }
    return false;
  }

  venue() {
    return VENUES.findLastIndex((fans) => this.fans >= fans);
  }

  position() {
    return this.origin.step + ((this.clock() - this.origin.at) / 60000) * this.sound.bpm * 4;
  }

  /**
   * Part that everybody works on.
   *
   * @returns {any} One of `parts`.
   */
  get current() {
    return this.part(this.active);
  }

  /**
   * Finds a part.
   *
   * @param {string} id - Letter, may be untrusted.
   * @returns {any | undefined} One of `parts`.
   */
  part(id) {
    return this.parts.find((part) => part.id === id);
  }

  /**
   * Built-in styles followed by the own ones.
   *
   * @returns {{name: string, sound: any}[]} All styles.
   */
  styles() {
    return [...STYLES, ...this.own];
  }

  /**
   * Cleans up the patterns of a saved part.
   *
   * @param {any} raw - Untrusted data.
   * @returns {Record<string, number[]>} 16 bit masks per track.
   */
  patterns(raw) {
    return Object.fromEntries(TRACKS.map((name) => [name, steps(raw?.[name])]));
  }

  /**
   * Patterns of all parts for the browsers.
   *
   * @returns {Record<string, Record<string, number[]>>} Patterns by letter and track.
   */
  allPatterns() {
    return Object.fromEntries(this.parts.map((part) => [part.id, part.tracks]));
  }

  /**
   * Removes entries of a song that do not exist.
   *
   * @param {any} list - Untrusted list of letters.
   * @returns {string[]} At most 16 letters of existing parts.
   */
  cleanOrder(list) {
    return (Array.isArray(list) ? list : []).filter((id) => this.part(id)).slice(0, MAX_ORDER);
  }

  /**
   * Replaces the sound including the tempo.
   *
   * @param {any} sound - Complete, checked sound.
   * @param {number} [style] - Index of the style it comes from.
   */
  setSound(sound, style = this.style) {
    // The position continues, so the beat does not jump when the tempo changes.
    this.origin = { step: this.position(), at: this.clock() };
    this.sound = sound;
    this.style = style;
    this.mark();
  }

  /**
   * Switches what plays at the next bar line.
   *
   * @param {{song?: boolean, part?: string}} change - What becomes different.
   */
  play(change) {
    const position = this.position();
    if (position >= this.now.at) {
      this.before = this.now;
    }
    this.now = { ...this.now, ...change, at: (Math.floor(position / STEPS) + 1) * STEPS };
    this.dirty = true;
  }

  /**
   * Works on another part. Without a running song it also becomes the one that plays.
   *
   * @param {string} id - Letter of an existing part.
   */
  open(id) {
    this.active = id;
    if (this.now.song && this.order.length > 0) {
      this.now.part = id;
    } else {
      this.play({ part: id });
    }
    this.mark();
  }

  /** Notes that the settings changed and have to be sent and saved. */
  mark() {
    this.dirty = true;
    this.changed = true;
  }

  /**
   * Tells everybody what somebody did.
   *
   * @param {any} p - The player.
   * @param {string} text - Goes on after the name.
   */
  say(p, text) {
    this.events.push(['did', p.id, text]);
  }

  /**
   * Opens the undo entry for a change. The same kind of change shortly afterwards joins the last entry.
   *
   * @param {any} p - Player who changes something.
   * @param {string} key - Identifies what is changed.
   * @param {string} label - Name for the player.
   * @param {(() => void) | null} [back] - Restores the state from before the change.
   * @returns {any} The entry.
   */
  remember(p, key, label, back = null) {
    const now = this.clock();
    let entry = p.undo.at(-1);
    if (!entry || entry.key !== key || now - entry.at > SAME_MOVE) {
      entry = { key, label, back, at: now, notes: new Map() };
      p.undo.push(entry);
      p.undo.splice(0, p.undo.length - MAX_UNDO);
      this.dirty = true;
    }
    entry.at = now;
    return entry;
  }

  /**
   * Replaces the pattern of a track. Notes which bits this player changed, so that undo leaves the notes of others alone.
   *
   * @param {any} p - Player who changes it.
   * @param {any} entry - Undo entry from `remember`.
   * @param {string} track - Track name.
   * @param {number[]} next - The new pattern.
   * @param {string} [id] - Letter of the part.
   */
  write(p, entry, track, next, id = this.active) {
    const current = this.part(id).tracks[track];
    const key = `${id} ${track}`;
    const note = entry.notes.get(key) ?? { id, track, changed: tools.empty(), old: tools.empty() };
    let added = 0;
    for (let s = 0; s < STEPS; s++) {
      const difference = current[s] ^ next[s];
      note.old[s] |= current[s] & difference & ~note.changed[s];
      note.changed[s] |= difference;
      added += bits(difference & next[s]);
      current[s] = next[s];
    }
    entry.notes.set(key, note);
    p.placed += added;
    p.doing = this.clock();
    this.touch();
  }

  /**
   * Takes back the last change of a player.
   *
   * @param {any} p - The player.
   */
  undo(p) {
    const entry = p.undo.pop();
    if (!entry) {
      return;
    }
    for (const { id, track, changed, old } of entry.notes.values()) {
      const current = this.part(id)?.tracks[track];
      if (current) {
        changed.forEach((mask, s) => {
          current[s] = (current[s] & ~mask) | (old[s] & mask);
        });
      }
    }
    entry.back?.();
    // The notes may belong to a part that is not open at the moment.
    this.whole = true;
    this.touch();
    this.mark();
    this.say(p, `nimmt zurück: ${entry.label}`);
  }

  touch() {
    this.fresh = true;
    this.changed = true;
  }

  gain(share) {
    const before = this.venue();
    const gap = (VENUES[before + 1] ?? VENUES.at(-1) * 2) - VENUES[before];
    const amount = Math.max(1, Math.round(gap * share));
    this.fans += amount;
    this.changed = true;
    if (this.venue() > before) {
      this.events.push(['venue', this.venue()]);
    }
    return amount;
  }

  stepWish(dt) {
    if (!this.wish) {
      this.wishPause -= dt;
      if (this.wishPause <= 0) {
        // Never ask for something that is already playing or was wanted a moment ago.
        const open = WISHES.filter((w) => w !== this.lastWish && (w.live || !w.check(this, { style: this.style })));
        const chosen = open[Math.floor(this.random() * open.length)];
        const time = Math.round((chosen.live ? 35 : 50) * [1.6, 1, 0.75, 0.55][this.difficulty]);
        this.wish = { ...chosen, time, left: time, held: 0, pads: 0, applause: 0, style: this.style };
        this.lastWish = chosen;
        for (const p of this.players.values()) {
          p.placed = 0;
        }
      }
      return;
    }
    const { wish } = this;
    wish.left -= dt;
    // The loop has to be heard for a moment before it counts.
    wish.held = wish.check(this, wish) ? wish.held + dt / (wish.live ? 0.05 : 2.5) : 0;
    if (wish.held >= 1) {
      const amount = this.gain((0.12 + 0.08 * (wish.left / wish.time)) * [0.8, 1, 1.3, 1.7][this.difficulty]);
      this.hype = Math.min(1, this.hype + 0.28);
      this.events.push(['wish', amount]);
    } else if (wish.left <= 0) {
      const lost = Math.min(this.fans - VENUES[this.venue()], Math.ceil(this.fans * [0, 0.03, 0.05, 0.08][this.difficulty]));
      this.fans -= lost;
      this.events.push(['boo', lost]);
    } else {
      return;
    }
    this.wish = null;
    this.wishPause = 5;
  }
}

/** Swaps a member of a set in or out. */
const flip = (set, value) => {
  if (!set.delete(value)) {
    set.add(value);
  }
};

/** What the messages do. Every handler checks its own fields; `known` says that `m.track` is a real track. */
const HANDLERS = {
  cell(g, p, m, known) {
    // Somebody else may have opened another part while this message was on its way.
    if (known && isStep(m.s) && inside(m.r, 0, 7) && (m.part === undefined || m.part === g.active)) {
      const next = [...g.tracks[m.track]];
      next[m.s] = m.on === true ? next[m.s] | (1 << m.r) : next[m.s] & ~(1 << m.r);
      if (next[m.s] !== g.tracks[m.track][m.s]) {
        g.write(p, g.remember(p, `cell ${g.active} ${m.track}`, `Töne ${LABELS[m.track]}`), m.track, next);
      }
    }
  },
  fill(g, p, m, known) {
    if (known && Object.hasOwn(FILLS, m.how) && Array.isArray(m.steps) && m.steps.length === STEPS && m.steps.every((mask) => inside(mask, 0, 255)) && m.part === g.active) {
      const text = `${FILLS[m.how]}: ${LABELS[m.track]}`;
      const last = p.undo.at(-1);
      const entry = g.remember(p, `${m.how} ${g.active} ${m.track}`, text);
      if (entry !== last) {
        g.say(p, text);
      }
      g.write(p, entry, m.track, m.steps);
    }
  },
  clear(g, p, m, known) {
    if (known && g.tracks[m.track].some(Boolean)) {
      g.write(p, g.remember(p, `clear ${g.clock()}`, `${LABELS[m.track]} leeren`), m.track, tools.empty());
      g.say(p, `leert ${LABELS[m.track]}`);
    }
  },
  dice(g, p, m, known) {
    if (known) {
      g.write(p, g.remember(p, `dice ${g.clock()}`, `${LABELS[m.track]} würfeln`), m.track, tools.invent(m.track, g.sound, g.random));
      g.say(p, `würfelt ${LABELS[m.track]}`);
    }
  },
  all(g, p) {
    const part = g.current;
    const { prog } = part;
    const entry = g.remember(p, `all ${g.clock()}`, 'Alles würfeln', () => {
      part.prog = prog;
    });
    for (const track of TRACKS) {
      if (!g.safe.has(track)) {
        g.write(p, entry, track, tools.invent(track, g.sound, g.random));
      }
    }
    part.prog = tools.randomChords(g.mode, g.random);
    g.mark();
    g.say(p, 'würfelt alles');
  },
  undo(g, p) {
    g.undo(p);
  },
  track(g, p, m, known) {
    if (known || ['chords', 'sound', 'mix', 'song', 'pads'].includes(m.track)) {
      p.track = m.track;
      g.dirty = true;
    }
  },
  mute(g, p, m, known) {
    if (known) {
      flip(g.muted, m.track);
      g.dirty = true;
    }
  },
  solo(g, p, m, known) {
    if (known) {
      flip(g.solo, m.track);
      g.say(p, g.solo.has(m.track) ? `Solo: ${LABELS[m.track]}` : `beendet Solo: ${LABELS[m.track]}`);
    } else if (m.track === undefined) {
      g.solo.clear();
    }
    g.dirty = true;
  },
  safe(g, p, m, known) {
    if (known) {
      flip(g.safe, m.track);
      g.mark();
    }
  },
  volume(g, p, m, known) {
    if (known && m.v >= 0 && m.v <= 1) {
      g.volume[m.track] = Math.round(m.v * 100) / 100;
      g.mark();
    }
  },
  speed(g, p, m, known) {
    if (known && [0.5, 1, 2].includes(m.v)) {
      g.speed[m.track] = m.v;
      g.mark();
    }
  },
  /** Chords of the open part and their length. */
  chords(g, p, m) {
    const prog = chords(m.prog);
    const part = g.current;
    if (prog.length > 0 && inside(m.bars, 1, 2) && m.part === g.active) {
      const { prog: oldProg, bars } = part;
      g.remember(p, `chords ${part.id} ${g.clock()}`, 'Akkorde', () => Object.assign(part, { prog: oldProg, bars }));
      Object.assign(part, { prog, bars: m.bars });
      g.mark();
    }
  },
  key(g, p, m) {
    if (inside(m.v, 0, 11) && m.v !== g.key) {
      const { key } = g;
      g.remember(p, 'key', 'Tonart', () => {
        g.key = key;
      });
      g.key = m.v;
      g.mark();
      g.say(p, `wechselt die Tonart: ${tools.KEYS[m.v]}`);
    }
  },
  mode(g, p, m) {
    if (inside(m.v, 0, 1) && m.v !== g.mode) {
      const { mode } = g;
      const old = g.parts.map((part) => [part, part.prog]);
      g.remember(p, `mode ${g.clock()}`, 'Dur/Moll', () => {
        g.mode = mode;
        old.forEach(([part, prog]) => {
          part.prog = prog;
        });
      });
      g.parts.forEach((part) => {
        part.prog = tools.toMode(part.prog, mode, m.v);
      });
      g.mode = m.v;
      g.mark();
      g.say(p, `wechselt nach ${m.v ? 'Moll' : 'Dur'}`);
    }
  },
  /** Chooses a style, or the next one without a number. */
  style(g, p, m) {
    const all = g.styles();
    const index = m.n === undefined ? (g.style + 1) % all.length : m.n;
    if (inside(index, 0, all.length - 1)) {
      const { sound, style } = g;
      g.remember(p, 'style', 'Stil', () => g.setSound(sound, style < g.styles().length ? style : -1));
      g.setSound(structuredClone(all[index].sound), index);
      g.say(p, `Stil: ${all[index].name}`);
    }
  },
  restyle(g, p) {
    const { sound, style } = g;
    g.remember(p, `restyle ${g.clock()}`, 'Klang würfeln', () => g.setSound(sound, style < g.styles().length ? style : -1));
    g.setSound(tools.randomSound(g.random), -1);
    g.say(p, 'würfelt den Klang');
  },
  sound(g, p, m) {
    const value = typeof m.key === 'string' ? soundValue(m.key, m.v) : undefined;
    if (value !== undefined) {
      const old = g.sound[m.key];
      g.remember(p, `sound ${m.key}`, 'Klang', () => g.setSound({ ...g.sound, [m.key]: old }));
      g.setSound({ ...g.sound, [m.key]: value });
    }
  },
  /** Switches one step of the kick drum in the rules for random beats. */
  kick(g, p, m) {
    if (isStep(m.s)) {
      const { kick } = g.sound;
      HANDLERS.sound(g, p, { key: 'kick', v: kick.includes(m.s) ? kick.filter((s) => s !== m.s) : [...kick, m.s] });
    }
  },
  keep(g, p, m) {
    const name = cleanName(m.name) || `Mein Stil ${g.own.length + 1}`;
    const found = g.own.findIndex((x) => x.name === name);
    if (found >= 0 || g.own.length < MAX_OWN) {
      const index = found >= 0 ? found : g.own.length;
      g.own[index] = { name, sound: structuredClone(g.sound) };
      g.style = STYLES.length + index;
      g.mark();
      g.say(p, `speichert den Stil „${name}“`);
    }
  },
  /** Deletes an own style; the sound stays as it is. */
  forget(g, p, m) {
    const index = m.n - STYLES.length;
    if (inside(index, 0, g.own.length - 1)) {
      const [gone] = g.own.splice(index, 1);
      g.style = g.style === m.n ? -1 : g.style > m.n ? g.style - 1 : g.style;
      g.mark();
      g.say(p, `löscht den Stil „${gone.name}“`);
      g.remember(p, `forget ${g.clock()}`, 'Stil löschen', () => {
        if (g.own.length < MAX_OWN) {
          g.own.push(gone);
        }
      });
    }
  },
  part(g, p, m) {
    if (g.part(m.id) && m.id !== g.active) {
      g.open(m.id);
      g.say(p, `wechselt zu Teil ${m.id}`);
    }
  },
  /** Copies the open part, because the next part of a song is usually a variation. */
  copy(g, p) {
    const id = LETTERS.find((letter) => !g.part(letter));
    if (id) {
      g.parts.push({ ...structuredClone(g.current), id });
      g.parts.sort((a, b) => (a.id < b.id ? -1 : 1));
      g.whole = true;
      g.touch();
      g.open(id);
      g.say(p, `legt Teil ${id} an`);
    }
  },
  remove(g, p, m) {
    const part = g.part(m.id);
    if (part && g.parts.length > 1) {
      const { order } = g;
      const index = g.parts.indexOf(part);
      g.parts.splice(index, 1);
      g.order = g.cleanOrder(order);
      g.whole = true;
      g.touch();
      if (g.active === part.id) {
        g.open(g.parts[Math.max(0, index - 1)].id);
      }
      g.mark();
      g.say(p, `löscht Teil ${part.id}`);
      g.remember(p, `remove ${g.clock()}`, `Teil ${part.id} löschen`, () => {
        if (!g.part(part.id)) {
          g.parts.push(part);
          g.parts.sort((a, b) => (a.id < b.id ? -1 : 1));
          g.order = g.cleanOrder(order);
        }
      });
    }
  },
  /** Appends a part to the song (`add`) or removes one entry (`cut`). Single steps, so that fast taps of several people add up. */
  order(g, p, m) {
    const { order } = g;
    if (m.add !== undefined ? g.part(m.add) && order.length < MAX_ORDER : inside(m.cut, 0, order.length - 1)) {
      g.remember(p, `order ${g.clock()}`, 'Ablauf', () => {
        g.order = g.cleanOrder(order);
      });
      g.order = m.add !== undefined ? [...order, m.add] : order.filter((_, i) => i !== m.cut);
      g.mark();
    }
  },
  /** Plays the song or only the open part. */
  song(g, p, m) {
    if (typeof m.on === 'boolean' && m.on !== g.now.song) {
      g.play({ song: m.on, part: g.active });
      g.say(p, m.on ? 'startet den Song' : `spielt nur Teil ${g.active}`);
    }
  },
  pad(g, p, m) {
    if (inside(m.n, 0, PADS - 1) && p.padBudget >= 1) {
      p.padBudget--;
      p.doing = g.clock();
      g.hype = Math.min(1, g.hype + 0.004);
      g.events.push(['pad', p.id, m.n]);
      if (m.n === HORN) {
        p.hornAt = g.clock();
      }
      if (g.wish) {
        g.wish.pads++;
        g.wish.applause += m.n === APPLAUSE ? 1 : 0;
      }
    }
  },
  drop(g, p) {
    if (g.hype >= 1 && !g.drop) {
      if (g.dropVotes.size === 0) {
        g.dropVoteAt = g.clock();
      }
      g.dropVotes.add(p.id);
      g.dirty = true;
    }
  },
};
