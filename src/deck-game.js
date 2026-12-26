import { lightLooks } from './deck-looks.js';
import { BAR, SECTION, SECTIONS, SONGS, TEMPO } from './deck-songs.js';
import { Roster } from './roster.js';
import { Tally } from './tally.js';

const LOOP = BAR * 2;
const NOTES = 20;
const INSTRUMENTS = 7;
const PADS = 4;
const MAX_LAMPS = 32;
const { PLAIN, PRESETS, clean, advance } = lightLooks();
/** Longest build-up in steps; then the drop comes by itself. */
const RISE_LIMIT = BAR * 8;
const FILES = 4;
/** First id of songs that players bring along. */
const OWN = 100;
const MAX_LOOP_NOTES = 96;
/** Guests needed for each stage of the party. */
const LEVELS = [0, 25, 80, 200, 500, 1200, 3000, 8000];
/** By difficulty: how fast the mood fades, how long wishes last, how many guests come. */
const PACE = [[0.6, 1.4, 0.8], [1, 1, 1], [1.4, 0.8, 1.35], [1.9, 0.62, 1.8]];
const DROP_SECTIONS = SECTIONS.flatMap(({ kind }, index) => (kind === 'drop' ? [index] : []));

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

/** First wishes of a new party; they explain the controls and have no time limit. */
const LESSONS = [
  { text: 'Deck B starten: ▶ rechts oder Taste P', check: (g) => g.decks[1].on || g.decks[1].next?.on },
  { text: 'Rüberblenden zu Deck B: Regler oder Pfeil rechts', check: (g) => g.lead === 1 },
  { text: 'Spiel eine Melodie: 8 Töne auf den Tasten A bis Ö', check: (g, w) => w.tones >= 8 },
  { text: 'DROP-Knopf oder Leertaste 2 Takte halten, dann loslassen', check: (g, w) => w.drops >= 1 },
];

/** Wishes of the guests. `hold` wishes have to be true for that many seconds. */
const WISHES = [
  { text: (g) => `Wir wollen Deck ${'BA'[g.lead]} hören!`, check: (g, w) => g.lead !== w.lead },
  { text: () => 'Neue Platte auflegen!', check: (g, w) => w.records >= 1 },
  { text: () => 'Frau Kowalski schläft: 5 Sekunden Bass raus!', hold: 5, check: (g) => g.loud() && !g.hears(2) },
  { text: () => 'Nur Beat, sonst nichts! 5 Sekunden', hold: 5, check: (g) => g.hears(1) && !g.hears(2) && !g.hears(4) && !g.hears(8) },
  { text: () => 'Kein Schlagzeug, wir wollen kuscheln! 5 Sekunden', hold: 5, check: (g) => g.loud() && !g.hears(1) },
  { text: () => 'Mashup: beide Decks gleich laut, 6 Sekunden', hold: 6, check: (g) => g.audible(0) && g.audible(1) && Math.abs(g.cross) < 0.3 },
  { text: () => 'Spielt was Eigenes: 16 Töne', check: (g, w) => w.tones >= 16 },
  { text: () => 'Drei verschiedene Instrumente auf den Tasten', check: (g, w) => w.instruments.size >= 3 },
  { text: () => 'DROP! DROP! DROP!', check: (g, w) => w.drops >= 1 },
  { text: () => 'Langer Aufbau: 4 Takte halten, dann Drop', check: (g, w) => w.longest >= BAR * 4 },
  { text: () => 'Nehmt eine Melodie auf (mindestens 6 neue Töne)', check: (g, w) => w.recorded >= 6 },
  { text: () => 'Schneller! 4 BPM mehr', check: (g, w) => g.bpm >= Math.min(150, w.bpm + 4) },
  { text: () => 'Oma kommt nicht mit: 4 BPM langsamer', check: (g, w) => g.bpm <= Math.max(85, w.bpm - 4) },
  { text: () => 'Filterfahrt! Einmal ganz zu', check: (g) => g.filters.some((value, d) => Math.abs(value) > 0.85 && g.audible(d)) },
  { text: () => 'Mehr Lufthorn! 5-mal', check: (g, w) => w.horns >= 5 },
  { text: () => 'Scratch, bis der Arzt kommt', check: (g, w) => w.scratches >= 12 },
  { text: () => 'Loop-Gewitter: 3-mal Loop halten', check: (g, w) => w.rolls >= 3 },
  { text: () => 'Jeder spielt 4 Töne!', check: (g) => [...g.players.values()].every((p) => p.tones >= 4) },
];

/**
 * DJ simulator on the roof of a tower block: two decks, a crossfader, effects and a keyboard for own melodies, all of it
 * shared. The server only keeps the state of the desk and the clock; every browser makes the sound itself.
 */
export class DeckGame extends Roster {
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
    this.bpm = SONGS[0].bpm;
    this.origin = { at: clock(), step: 0 };
    this.decks = [0, 5].map((song, d) => ({ song, start: 0, on: d === 0, next: null, roll: null }));
    this.stems = [15, 15];
    this.filters = [0, 0];
    /** Crossfader from -1 (deck A) to 1 (deck B). @type {number} */
    this.cross = -1;
    this.lead = 0;
    /** Bars per chord, 1 or 2. @type {number} */
    this.pace = saved?.pace === 2 ? 2 : 1;
    this.rise = null;
    this.drop = null;
    this.lastDrop = -1e9;
    /** Songs that players brought along, described by their browsers. @type {{id: number, name: string, bpm: number, beat: number, root: number, steps: number}[]} */
    this.crate = [];
    this.files = new Map();
    this.nextFile = OWN;
    this.loop = (Array.isArray(saved?.loop) ? saved.loop.slice(0, MAX_LOOP_NOTES) : []).filter((note) => Array.isArray(note) && note.length === 4
      && note.every(Number.isInteger) && note[0] >= 0 && note[0] < LOOP && note[1] >= 0 && note[1] < NOTES && note[2] >= 0 && note[2] < INSTRUMENTS && note[3] >= 1 && note[3] <= BAR);
    this.guests = Number.isFinite(saved?.guests) && saved.guests >= 0 ? saved.guests : 0;
    /** Counts what everybody contributes. @type {Tally} */
    this.tally = new Tally(['tones', 'blends', 'drops', 'wishes', 'effects'], saved?.tally);
    this.tally.begin(new Date().toISOString().slice(0, 10));
    this.hype = 0.3;
    this.boredom = 0;
    this.lesson = this.guests > 0 ? LESSONS.length : 0;
    this.wish = null;
    this.wishPause = 5;
    this.lastWish = -1;
    this.events = [];
    /** Devices that only give light. They are no players. @type {Map<number, any>} */
    this.lamps = new Map();
    /** Look of new lamps, see `deck-looks.js`. */
    this.lampAll = { ...PLAIN, ...clean(saved?.light?.all) };
    /** Look of the LED strips behind the WLED helper. */
    this.strip = { ...PLAIN, ...PRESETS['🥁 Beat + Burst'], ...clean(saved?.light?.strip) };
    /** Everything dark for a moment, without losing the looks. @type {boolean} */
    this.black = false;
    /** Bass, mids, highs and volume from 0 to 1, measured by the browser of the host. @type {number[]} */
    this.levels = [0, 0, 0, 0];
    this.levelsAt = -1e9;
    /** Where each light is on its way through the spectrum, by id; the strip has the id -1. */
    this.hues = new Map();
    /** Number and look of devices by their key, for when the connection breaks. */
    this.knownLamps = new Map();
    this.nextLamp = 1;
  }

  /**
   * Adds a device that serves as a lamp.
   *
   * @param {unknown} key - Random text by which the device is recognized after a lost connection.
   * @param {unknown} name - Display name.
   * @returns {number} Id of the lamp, or 0 if there are too many.
   */
  addLamp(key, name) {
    if (this.lamps.size >= MAX_LAMPS) {
      return 0;
    }
    const known = typeof key === 'string' && key.length <= 60 ? this.knownLamps.get(key) : null;
    const used = new Set([...this.lamps.values()].map(({ n }) => n));
    let n = known && !used.has(known.n) ? known.n : 1;
    while (used.has(n)) {
      n++;
    }
    const clean = [...String(name ?? '').replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 14).join('') || 'Lampe';
    const id = this.nextLamp++;
    this.lamps.set(id, { id, n, name: clean, key: typeof key === 'string' ? key.slice(0, 60) : '', find: 0, ...this.lampAll, ...known?.look });
    this.dirty = true;
    return id;
  }

  /**
   * Removes a lamp and remembers its settings for a while.
   *
   * @param {number} id - Id of the lamp; unknown ids are ignored.
   */
  removeLamp(id) {
    const lamp = this.lamps.get(id);
    if (!lamp) {
      return;
    }
    this.lamps.delete(id);
    this.hues.delete(id);
    this.dirty = true;
    if (lamp.key) {
      const { n } = lamp;
      this.knownLamps.delete(lamp.key);
      this.knownLamps.set(lamp.key, { n, look: clean(lamp) });
      if (this.knownLamps.size > MAX_LAMPS * 2) {
        this.knownLamps.delete(this.knownLamps.keys().next().value);
      }
    }
  }

  /** Changes one lamp, the LED strips with the id -1, or everything with the id 0. Only the host of the lobby may do that. */
  receiveLamps(p, message) {
    const { id, find, black } = message;
    const lamp = id === -1 ? this.strip : this.lamps.get(id);
    if (!p.host || (id !== 0 && !lamp)) {
      return;
    }
    const change = clean(message);
    if (id === 0) {
      Object.assign(this.lampAll, change);
      Object.assign(this.strip, change);
      this.black = typeof black === 'boolean' ? black : this.black;
      this.lamps.forEach((each) => Object.assign(each, change));
      this.knownLamps.forEach(({ look }) => Object.assign(look, change));
    } else {
      Object.assign(lamp, change);
      if (id > 0 && find === true) {
        lamp.find++;
      }
    }
    this.touch();
  }

  /** Moves the colors of all lights on. */
  stepLights(position, dt) {
    const fresh = this.clock() - this.levelsAt < 1000;
    const levels = [this.loud() ? 1 : 0, ...(fresh ? this.levels : [0, 0, 0, 0])];
    for (const [id, look] of [[-1, this.strip], ...this.lamps]) {
      if (!this.hues.has(id)) {
        this.hues.set(id, { phase: 0, over: false, rest: 0 });
      }
      advance(look, this.hues.get(id), levels, position, dt);
    }
  }

  /**
   * Adds a player.
   *
   * @param {string} name - Display name.
   * @param {{token?: string, host?: boolean}} [options] - Permanent token for the statistics, and whether the lobby belongs to this player.
   * @returns {any | null} The new player, or `null` if the roof is full.
   */
  addPlayer(name, { token = '', host = false } = {}) {
    const p = this.createPlayer(name, { token });
    if (p) {
      Object.assign(p, { host, budget: 20, tones: 0, playedAt: -1e9, echo: 0, saw: 0, held: new Map(), rec: null, act: '', actAt: -1e9 });
      p.tally = this.tally.enter(token || `gast:${p.name}`, p.name);
    }
    return p;
  }

  /**
   * Removes a player and releases everything they were holding; the music goes on.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    for (const deck of this.decks) {
      if (deck.roll?.by === id) {
        deck.roll = null;
      }
    }
    if (this.rise?.by === id && !this.drop) {
      this.rise = null;
    }
    this.events.push(['off', id]);
    this.deletePlayer(id);
  }

  /** There are no bots in this game. */
  toggleBots() {}

  /** Holding a button is not used in this game. */
  action() {}

  /**
   * Current position of the shared clock.
   *
   * @returns {number} Steps since the start, with fraction.
   */
  position() {
    return this.origin.step + ((this.clock() - this.origin.at) * this.bpm) / 15000;
  }

  /** Next bar line that all browsers can still reach in time. */
  nextBar() {
    return Math.ceil((this.position() + 2) / BAR) * BAR;
  }

  /** Volume of a deck from 0 to 1 according to the crossfader. */
  volume(d) {
    return Math.cos(((d === 0 ? 1 + this.cross : 1 - this.cross) * Math.PI) / 4);
  }

  /**
   * Whether the guests hear a deck.
   *
   * @param {number} d - Deck, 0 or 1.
   * @returns {boolean} `true` if it plays and is loud enough.
   */
  audible(d) {
    return this.decks[d].on && this.stems[d] > 0 && this.volume(d) > 0.2;
  }

  /**
   * Whether anything can be heard.
   *
   * @returns {boolean} `true` if at least one deck is audible.
   */
  loud() {
    return this.audible(0) || this.audible(1);
  }

  /**
   * Whether a part of the music is switched on at an audible deck.
   *
   * @param {number} bit - 1 drums, 2 bass, 4 chords, 8 melody.
   * @returns {boolean} `true` if at least one audible deck has it.
   */
  hears(bit) {
    return [0, 1].some((d) => this.audible(d) && (this.stems[d] & bit) > 0 && !(bit === 2 && this.filters[d] > 0.45));
  }

  /** Changes the tempo without a jump in the music. */
  setTempo(bpm) {
    this.origin = { at: this.clock(), step: this.position() };
    this.bpm = clamp(Math.round(bpm), ...TEMPO);
    this.dirty = true;
  }

  song(id) {
    return SONGS[id] ?? this.crate.find((own) => own.id === id);
  }

  /**
   * Keeps an audio file for the others in the lobby, in memory only. The oldest one that is not on a deck has to go.
   *
   * @param {Buffer} data - Content of the file.
   * @returns {number} Its id, or 0 if all places are in use.
   */
  addFile(data) {
    if (this.files.size >= FILES) {
      const used = this.decks.flatMap((deck) => [deck.song, deck.next?.song]);
      const old = [...this.files.keys()].find((id) => !used.includes(id));
      if (!old) {
        return 0;
      }
      this.files.delete(old);
      this.crate = this.crate.filter((own) => own.id !== old);
      this.dirty = true;
    }
    this.files.set(this.nextFile, data);
    return this.nextFile++;
  }

  /** Plans a change of a deck for the next bar line, so that it always fits. */
  plan(d, change) {
    const deck = this.decks[d];
    const at = this.nextBar();
    const { song, start, on } = deck.next ?? deck;
    deck.next = { song, start, on, ...change(at, { song, start, on }), at };
    this.dirty = true;
  }

  receiveDeck(p, { d, act, song }) {
    if (act === 'play') {
      const wasOn = (this.decks[d].next ?? this.decks[d]).on;
      if (!wasOn && !this.decks[1 - d].on) {
        this.setTempo(this.song(this.decks[d].song).bpm);
      }
      this.plan(d, (at) => (wasOn ? { on: false } : { on: true, start: at }));
    } else if (act === 'jump') {
      this.plan(d, (at, now) => ({ start: at - (Math.floor((at - now.start) / SECTION) + 1) * SECTION }));
    } else if (act === 'load' && this.song(song)) {
      this.plan(d, (at, now) => ({ song, start: at, on: now.on }));
      if (!this.decks[d].on) {
        // Nothing to wait for, so the new record is there at once.
        Object.assign(this.decks[d], { song, start: 0 });
      }
      if (this.wish) {
        this.wish.records++;
      }
      this.events.push(['load', p.id, d, song]);
    } else {
      return;
    }
    this.did(p, act === 'load' ? '💿' : '🎚️');
  }

  receiveNote(p, { n, k, on, s }) {
    if (!Number.isInteger(n) || n < 0 || n >= NOTES || !Number.isInteger(k) || k < 0 || k >= INSTRUMENTS) {
      return;
    }
    const now = this.position();
    // The browser knows best when the key was pressed, as long as that is plausible.
    const pressed = Number.isFinite(s) && Math.abs(s - now) < 4 ? s : now;
    if (on !== true) {
      const open = p.held.get(n);
      if (open !== undefined) {
        p.held.delete(n);
        if (open.note) {
          open.note[3] = clamp(Math.round(pressed - open.at), 1, BAR);
          this.touch();
        }
        this.events.push(['note', p.id, n, k, 0]);
      }
      return;
    }
    if (p.budget < 1 || p.held.size >= 10) {
      return;
    }
    p.budget--;
    p.tones++;
    p.playedAt = this.clock();
    this.tally.add(p.tally, 'tones', 1);
    const open = { at: pressed, note: null };
    if (p.rec && pressed >= p.rec.from - 0.6 && pressed < p.rec.to - 0.5 && this.loop.length < MAX_LOOP_NOTES) {
      const step = ((Math.round(pressed) % LOOP) + LOOP) % LOOP;
      this.loop = this.loop.filter((note) => note[0] !== step || note[1] !== n || note[2] !== k);
      open.note = [step, n, k, 2];
      this.loop.push(open.note);
      this.touch();
      if (this.wish) {
        this.wish.recorded++;
      }
    }
    p.held.set(n, open);
    if (this.wish) {
      this.wish.tones++;
      this.wish.instruments.add(k);
    }
    this.did(p, '🎹');
    this.events.push(['note', p.id, n, k, 1]);
  }

  /**
   * Handles the messages of the desk. Invalid ones are ignored.
   *
   * @param {number} id - Player id.
   * @param {any} message - Decoded message from the browser.
   */
  receive(id, message) {
    const p = this.players.get(id);
    if (!p) {
      return;
    }
    const { t, d, on } = message;
    const deck = d === 0 || d === 1 ? this.decks[d] : null;
    const value = Number.isFinite(message.v) ? clamp(message.v, -1, 1) : null;
    if (t === 'note') {
      this.receiveNote(p, message);
    } else if (t === 'cross' && value !== null) {
      this.cross = value;
      p.fadedAt = this.clock();
      this.did(p, '↔️');
    } else if (t === 'filter' && deck && value !== null) {
      this.filters[d] = value;
      this.did(p, '🌀');
    } else if (t === 'stem' && deck && [1, 2, 4, 8].includes(message.n)) {
      this.stems[d] ^= message.n;
      this.did(p, '🎛️');
    } else if (t === 'deck' && deck) {
      this.receiveDeck(p, message);
    } else if (t === 'roll' && deck) {
      if (on === true && !deck.roll) {
        deck.roll = { at: Math.floor(this.position() / 4) * 4, by: id };
        if (this.wish) {
          this.wish.rolls++;
        }
        this.did(p, '🔁');
      } else if (on !== true && deck.roll?.by === id) {
        deck.roll = null;
      }
      this.dirty = true;
    } else if (t === 'rise') {
      this.receiveRise(p, on === true);
    } else if (t === 'echo') {
      // A button sends `on`, a knob sends how much.
      p.echo = value === null ? Number(on === true) : Math.max(0, value);
      this.did(p, '🗻');
    } else if (t === 'saw' && value !== null) {
      p.saw = Math.max(0, value);
      this.did(p, '🪚');
    } else if (t === 'tempo' && (message.v === 1 || message.v === -1)) {
      this.setTempo(this.bpm + message.v);
    } else if (t === 'tempo' && Number.isFinite(message.bpm)) {
      this.setTempo(message.bpm);
      this.did(p, '⏱️');
    } else if (t === 'levels') {
      if (p.host && Array.isArray(message.v) && message.v.length === 4 && message.v.every(Number.isFinite)) {
        this.levels = message.v.map((level) => clamp(level, 0, 1));
        this.levelsAt = this.clock();
      }
    } else if (t === 'lamps') {
      this.receiveLamps(p, message);
    } else if (t === 'pace' && (message.n === 1 || message.n === 2)) {
      this.pace = message.n;
      this.did(p, '🎼');
      this.touch();
    } else if (t === 'rec') {
      p.rec = p.rec ? null : { from: this.nextBar(), to: this.nextBar() + LOOP };
      this.dirty = true;
    } else if (t === 'wipe' && this.loop.length > 0) {
      this.loop = [];
      this.touch();
      this.events.push(['wipe', id]);
    } else if (t === 'own') {
      this.receiveOwn(p, message);
    } else if (t === 'tune' && Number.isFinite(message.v) && Math.abs(message.v) <= 1) {
      // Corrects the first beat of a file by a part of a beat.
      const own = this.crate.find((entry) => entry.id === message.id);
      if (own) {
        const beat = own.beat + (message.v * 60) / own.bpm;
        own.beat = beat < 0 ? beat + 240 / own.bpm : beat % 6;
        this.dirty = true;
      }
    } else if (p.budget >= 1 && t === 'pad' && Number.isInteger(message.n) && message.n >= 0 && message.n < PADS) {
      p.budget--;
      this.receivePad(p, message.n);
    } else if (p.budget >= 1 && t === 'scratch' && deck && value !== null) {
      p.budget -= 0.5;
      if (this.wish) {
        this.wish.scratches++;
      }
      this.did(p, '💿');
      this.events.push(['scratch', id, d, Math.round(value * 100) / 100]);
    }
  }

  /** The pads are horn, brake, shout and laser. */
  receivePad(p, n) {
    this.tally.add(p.tally, 'effects', 1);
    if (n === 1) {
      const at = this.position();
      const until = Math.ceil((at + 6) / BAR) * BAR;
      if (at < (this.brakeUntil ?? 0) + BAR) {
        return;
      }
      this.brakeUntil = until;
      this.events.push(['brake', p.id, until]);
    } else {
      this.events.push(['pad', p.id, n]);
      if (this.wish && n === 0) {
        this.wish.horns++;
      }
    }
    this.did(p, ['📯', '🛑', '🗣️', '🔫'][n]);
  }

  receiveOwn(p, { id, name, bpm, beat, root, seconds, first, chords }) {
    const usable = this.files.has(id) && !this.song(id) && typeof name === 'string' && [bpm, beat, root, seconds].every(Number.isFinite)
      && bpm >= 50 && bpm <= 220 && beat >= 0 && beat < 6 && root >= 0 && root < 12 && seconds > 5 && seconds < 1200;
    if (usable) {
      const title = [...name.replace(/[\p{C}\s]+/gu, ' ').trim()].slice(0, 40).join('') || 'Ohne Namen';
      const heard = typeof chords === 'string' && /^[A-X]{1,1200}$/.test(chords);
      this.crate.push({
        id, name: title, bpm, beat, root, chords: heard ? chords : '',
        // Where the first of the chords starts. The first beat can be corrected later, this stays.
        first: Number.isFinite(first) && first >= 0 && first < 6 ? first : beat,
        steps: Math.max(BAR, Math.floor((((seconds - beat) * bpm) / 15) / BAR) * BAR),
      });
      this.events.push(['own', p.id, title]);
      this.dirty = true;
    }
  }

  receiveRise(p, on) {
    const now = this.position();
    if (on) {
      if (!this.rise && !this.drop && this.loud()) {
        this.rise = { start: now, by: p.id };
        this.did(p, '🚀');
        this.dirty = true;
      }
      return;
    }
    if (this.rise?.by !== p.id || this.drop) {
      return;
    }
    const held = now - this.rise.start;
    if (held < BAR * 0.6) {
      this.rise = null;
    } else {
      const at = this.nextBar();
      this.drop = { at, by: p.id, held, power: clamp(held / (BAR * 4), 0.2, 1) };
      const deck = this.decks[this.lead];
      if (deck.on && SONGS[deck.song]) {
        // The loudest song goes straight to its best part.
        const section = DROP_SECTIONS[Math.floor(this.random() * DROP_SECTIONS.length)];
        deck.next = { song: deck.song, on: true, start: at - section * SECTION, at };
      }
    }
    this.dirty = true;
  }

  /** Remembers what somebody has just done, for their figure on the roof. */
  did(p, icon) {
    p.act = icon;
    p.actAt = this.clock();
  }

  touch() {
    this.dirty = true;
    this.changed = true;
  }

  level() {
    return LEVELS.findLastIndex((needed) => this.guests >= needed);
  }

  /**
   * Advances decks, drops, mood and wishes.
   *
   * @param {number} dt - Time step in seconds.
   */
  step(dt) {
    if (this.players.size === 0) {
      return;
    }
    const position = this.position();
    for (const p of this.players.values()) {
      p.budget = Math.min(20, p.budget + dt * 16);
      if (p.rec && position >= p.rec.to) {
        p.rec = null;
        this.dirty = true;
      }
    }
    for (const deck of this.decks) {
      if (deck.next && position >= deck.next.at) {
        const { song, start, on } = deck.next;
        Object.assign(deck, { song, start, on, next: null, roll: null });
        this.dirty = true;
      }
    }
    if (this.rise && !this.drop && position - this.rise.start > RISE_LIMIT) {
      this.receiveRise(this.players.get(this.rise.by), false);
    }
    if (this.drop && position >= this.drop.at) {
      this.land(position);
    }
    this.stepLights(position, dt);
    this.stepLead();
    this.stepMood(dt);
    this.stepWish(dt);
  }

  land(position) {
    const { by, held, power } = this.drop;
    // Drop after drop wears off.
    const effect = position - this.lastDrop < BAR * 16 ? 0.3 : 1;
    this.lastDrop = position;
    this.hype = Math.min(1, this.hype + (0.12 + 0.28 * power) * effect);
    this.boredom = 0;
    this.tally.add(this.players.get(by)?.tally, 'drops', 1);
    if (this.wish) {
      this.wish.drops++;
      this.wish.longest = Math.max(this.wish.longest, held);
    }
    this.events.push(['drop', by, Math.round(power * 100) / 100]);
    this.rise = null;
    this.drop = null;
    this.dirty = true;
  }

  stepLead() {
    const other = 1 - this.lead;
    const wins = this.audible(other) && (!this.audible(this.lead) || this.volume(other) > this.volume(this.lead) + 0.08);
    if (wins) {
      const smooth = this.audible(this.lead);
      this.lead = other;
      this.boredom = 0;
      this.dirty = true;
      const by = [...this.players.values()].filter((p) => this.clock() - (p.fadedAt ?? -1e9) < 3000).sort((a, b) => b.fadedAt - a.fadedAt)[0];
      if (smooth && by) {
        this.tally.add(by.tally, 'blends', 1);
        this.hype = Math.min(1, this.hype + 0.06);
      }
    }
  }

  stepMood(dt) {
    const [fade, , crowd] = PACE[this.difficulty];
    const now = this.clock();
    const live = [...this.players.values()].some((p) => now - p.playedAt < 4000);
    // The same song for more than about a minute gets boring.
    this.boredom += dt / 60;
    const target = this.loud()
      ? clamp(0.55 + (this.audible(0) && this.audible(1) ? 0.15 : 0) + (live ? 0.2 : 0) + (this.loop.length > 3 ? 0.08 : 0) - Math.max(0, this.boredom - 1) * 0.35 * fade, 0.1, 1)
      : 0;
    this.hype += (target - this.hype) * Math.min(1, dt * (target > this.hype ? 0.08 : 0.035 * fade));
    const before = this.level();
    if (this.hype > 0.25) {
      this.guests += dt * crowd * this.hype ** 2 * (0.4 + 0.016 * this.guests ** 0.6);
    } else if (this.hype < 0.12) {
      this.guests = Math.max(LEVELS[before], this.guests * (1 - 0.01 * dt * fade));
    }
    this.celebrate(before);
    this.saveTimer = (this.saveTimer ?? 0) + dt;
    if (this.saveTimer > 10) {
      this.saveTimer = 0;
      this.changed = true;
    }
  }

  celebrate(before) {
    const level = this.level();
    if (level > before) {
      this.events.push(['level', level]);
      this.changed = true;
    }
  }

  stepWish(dt) {
    if (!this.wish) {
      this.wishPause -= dt;
      if (this.wishPause <= 0) {
        this.newWish();
      }
      return;
    }
    const { wish } = this;
    wish.left -= wish.lesson ? 0 : dt;
    const fine = Boolean(wish.check(this, wish));
    wish.held = fine ? wish.held + dt / (wish.hold || 0.01) : Math.max(0, wish.held - dt);
    if (wish.held >= 1) {
      const before = this.level();
      const bonus = Math.ceil((5 + 0.3 * this.guests ** 0.6) * PACE[this.difficulty][2]);
      this.guests += bonus;
      this.hype = Math.min(1, this.hype + 0.12);
      this.lesson += wish.lesson ? 1 : 0;
      const latest = [...this.players.values()].sort((a, b) => b.actAt - a.actAt)[0];
      this.tally.add(latest.tally, 'wishes', 1);
      this.events.push(['wish', bonus]);
      this.celebrate(before);
      this.changed = true;
      this.wish = null;
      this.wishPause = 6;
    } else if (wish.left <= 0) {
      this.hype = Math.max(0, this.hype - 0.08 * PACE[this.difficulty][0]);
      this.events.push(['boo']);
      this.wish = null;
      this.wishPause = 10;
    }
  }

  newWish() {
    const counters = { held: 0, tones: 0, drops: 0, longest: 0, records: 0, recorded: 0, horns: 0, scratches: 0, rolls: 0, instruments: new Set(), lead: this.lead, bpm: this.bpm };
    for (const p of this.players.values()) {
      p.tones = 0;
    }
    const lesson = LESSONS[this.lesson];
    if (lesson) {
      this.wish = { ...counters, text: lesson.text, check: lesson.check, hold: 0, lesson: true, time: 1, left: 1 };
      return;
    }
    const open = WISHES.map((entry, index) => index).filter((index) => index !== this.lastWish && !WISHES[index].check(this, counters));
    this.lastWish = open[Math.floor(this.random() * open.length)];
    const { text, check, hold = 0 } = WISHES[this.lastWish];
    const time = (28 + hold) * PACE[this.difficulty][1];
    this.wish = { ...counters, text: text(this), check, hold, lesson: false, time, left: time };
  }

  /**
   * Rarely changing state.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    const deck = ({ song, start, on, next, roll }) => ({ song, start, on, next, roll: roll && { at: roll.at } });
    return {
      t: 'info', bots: false, bpm: this.bpm, origin: this.origin, decks: this.decks.map(deck), crate: this.crate, loop: this.loop, lead: this.lead, pace: this.pace,
      rise: this.rise, drop: this.drop && { at: this.drop.at, power: this.drop.power },
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: false, score: 0, rec: p.rec, host: p.host })),
      lamps: [...this.lamps.values()].map(({ key, ...lamp }) => lamp), lampAll: this.lampAll, strip: this.strip, black: this.black,
    };
  }

  /**
   * State for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const now = this.clock();
    const round = (value) => Math.round(value * 1000) / 1000;
    const level = this.level();
    const { wish } = this;
    const message = {
      t: 's', at: now, m: [round(this.cross), round(this.filters[0]), round(this.filters[1]), this.stems[0], this.stems[1], round(Math.max(0, ...[...this.players.values()].map((p) => p.echo))), round(Math.max(0, ...[...this.players.values()].map((p) => p.saw)))],
      hype: round(this.hype), guests: Math.floor(this.guests), level, from: LEVELS[level], to: LEVELS[level + 1] ?? null,
      wish: wish && [wish.text, wish.lesson ? 1 : round(wish.left / wish.time), wish.hold ? round(Math.min(1, wish.held)) : 0],
      act: [...this.players.values()].filter((p) => now - p.actAt < 600).map((p) => [p.id, p.act]),
      e: this.events,
      l: this.levels.map((value) => Math.round(value * 100) / 100), h: Object.fromEntries([...this.hues].filter(([, { phase }]) => phase > 0).map(([id, { phase }]) => [id, round(phase)])),
    };
    this.events = [];
    return message;
  }

  /**
   * Guests, recorded melody and statistics for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    return { guests: Math.floor(this.guests), loop: this.loop, pace: this.pace, light: { all: this.lampAll, strip: this.strip }, tally: this.tally.save() };
  }
}
