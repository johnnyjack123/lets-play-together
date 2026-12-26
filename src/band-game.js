import { Roster } from './roster.js';

const STEPS = 16;
const TRACKS = ['beat', 'bass', 'keys', 'lead', 'zoo'];
const PADS = 12;
const HORN = 0;
const APPLAUSE = 1;
/** Tempo of each style in beats per minute; the sounds belong to the browser. */
const TEMPOS = [88, 118, 134, 150, 102];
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
  { text: 'Alle zusammen auf die Tröte!', live: true, check: (g) => [...g.players.values()].every((p) => g.clock() - p.hornAt < 3000) },
  { text: 'Eigenapplaus! 10-mal klatschen lassen', live: true, check: (g, w) => w.applause >= 10 },
  { text: 'Soundboard-Gewitter: 25 Geräusche', live: true, check: (g, w) => w.pads >= 25 },
  { text: 'Jeder setzt 3 neue Töne', live: true, check: (g) => [...g.players.values()].every((p) => p.placed >= 3) },
];

/**
 * Cooperative music making: a shared one-bar loop with five instruments, a live soundboard
 * and an audience that keeps asking for things. Browsers create the sound themselves
 * and follow the clock of the server, so everybody hears the same beat.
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
    this.tracks = Object.fromEntries(TRACKS.map((name) => [
      name, Array.from({ length: STEPS }, (_, s) => (Number.isInteger(saved?.tracks?.[name]?.[s]) ? saved.tracks[name][s] & 255 : 0)),
    ]));
    if (!saved) {
      // A plain beat to start with, so that nobody faces silence.
      this.tracks.beat = [1, 0, 8, 0, 3, 0, 8, 0, 1, 0, 9, 0, 3, 0, 8, 0];
    }
    this.muted = new Set();
    this.fans = Number.isFinite(saved?.fans) && saved.fans >= 0 ? saved.fans : 0;
    this.style = Number.isInteger(saved?.style) && TEMPOS[saved.style] ? saved.style : 0;
    this.origin = { at: clock(), step: 0 };
    this.hype = 0;
    this.drop = null;
    this.dropVotes = new Set();
    this.dropVoteAt = 0;
    this.wish = null;
    this.wishPause = 6;
    this.events = [];
    this.fresh = true;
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
      Object.assign(p, { hornAt: -1e9, placed: 0, padBudget: 10, track: 'beat', doing: 0 });
    }
    return p;
  }

  /**
   * Removes a player; the song stays.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    this.deletePlayer(id);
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
    if (!p) {
      return;
    }
    const known = TRACKS.includes(message.track);
    if (message.t === 'cell' && known && Number.isInteger(message.s) && Number.isInteger(message.r)
      && message.s >= 0 && message.s < STEPS && message.r >= 0 && message.r < 8) {
      const bit = 1 << message.r;
      const old = this.tracks[message.track][message.s];
      const next = message.on === true ? old | bit : old & ~bit;
      if (next !== old) {
        this.tracks[message.track][message.s] = next;
        p.placed += message.on === true ? 1 : 0;
        p.doing = this.clock();
        this.touch();
      }
    } else if (message.t === 'track' && known) {
      p.track = message.track;
      this.dirty = true;
    } else if (message.t === 'track' && message.track === 'pads') {
      p.track = 'pads';
      this.dirty = true;
    } else if (message.t === 'mute' && known) {
      if (!this.muted.delete(message.track)) {
        this.muted.add(message.track);
      }
      this.dirty = true;
    } else if (message.t === 'clear' && known) {
      this.tracks[message.track].fill(0);
      this.touch();
    } else if (message.t === 'dice' && known) {
      this.tracks[message.track] = this.invent(message.track);
      this.events.push(['dice', id, message.track]);
      this.touch();
    } else if (message.t === 'style') {
      this.setStyle((this.style + 1) % TEMPOS.length);
      this.events.push(['style', id]);
    } else if (message.t === 'pad' && Number.isInteger(message.n) && message.n >= 0 && message.n < PADS && p.padBudget >= 1) {
      p.padBudget--;
      p.doing = this.clock();
      this.hype = Math.min(1, this.hype + 0.004);
      this.events.push(['pad', id, message.n]);
      if (message.n === HORN) {
        p.hornAt = this.clock();
      }
      if (this.wish) {
        this.wish.pads++;
        this.wish.applause += message.n === APPLAUSE ? 1 : 0;
      }
    } else if (message.t === 'drop' && this.hype >= 1 && !this.drop) {
      if (this.dropVotes.size === 0) {
        this.dropVoteAt = this.clock();
      }
      this.dropVotes.add(id);
      this.dirty = true;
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
      if (this.dropVotes.size >= this.players.size) {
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
    this.stepWish(dt);
  }

  /**
   * Rarely changing state.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info', bots: false, style: this.style, bpm: TEMPOS[this.style], origin: this.origin,
      muted: [...this.muted], drop: this.drop, votes: [...this.dropVotes],
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: false, score: 0, track: p.track })),
    };
  }

  /**
   * Complete song for clients that just arrived.
   *
   * @returns {object} JSON-serializable message.
   */
  sync() {
    return { t: 'song', tracks: this.tracks };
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
      message.tracks = this.tracks;
      this.fresh = false;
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
    return { tracks: this.tracks, fans: this.fans, style: this.style };
  }

  /**
   * Notes of a track as the audience hears them.
   *
   * @param {string} name - Track name.
   * @returns {number[]} One bit mask per step; all zero if the track is muted.
   */
  live(name) {
    return this.muted.has(name) ? new Array(STEPS).fill(0) : this.tracks[name];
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
    return this.origin.step + ((this.clock() - this.origin.at) / 60000) * TEMPOS[this.style] * 4;
  }

  setStyle(style) {
    // The position continues, so the beat does not jump when the tempo changes.
    this.origin = { step: this.position(), at: this.clock() };
    this.style = style;
    this.dirty = true;
    this.changed = true;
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

  invent(name) {
    const result = new Array(STEPS).fill(0);
    const chance = (value) => this.random() < value;
    if (name === 'beat') {
      for (let s = 0; s < STEPS; s++) {
        const strong = s % 4 === 0;
        result[s] |= (s % 8 === 0 || chance(strong ? 0.5 : 0.1)) ? 1 : 0;
        result[s] |= s % 8 === 4 ? (chance(0.5) ? 2 : 4) : 0;
        result[s] |= chance(s % 2 === 0 ? 0.8 : 0.25) ? 8 : 0;
        result[s] |= chance(0.06) ? 1 << (4 + Math.floor(this.random() * 4)) : 0;
      }
      return result;
    }
    // Short motif, repeated with small variations: that is what makes random notes sound intended.
    const density = { bass: 0.45, keys: 0.22, lead: 0.42, zoo: 0.16 }[name];
    let row = name === 'bass' ? Math.floor(this.random() * 4) : 2 + Math.floor(this.random() * 4);
    const motif = Array.from({ length: 8 }, (_, s) => {
      if (!chance(density + (s % 4 === 0 ? 0.3 : 0))) {
        return 0;
      }
      const move = Math.floor(this.random() * 5) - 2;
      // Bouncing off the ends keeps the melody from getting stuck there.
      row = name === 'zoo' ? Math.floor(this.random() * 8) : row + move < 0 || row + move > 7 ? row - move : row + move;
      return name === 'keys' ? (21 << Math.min(3, row)) & 255 : 1 << row;
    });
    motif[0] ||= 1 << row;
    for (let s = 0; s < STEPS; s++) {
      result[s] = s >= 8 && chance(0.2) ? 0 : motif[s % 8];
    }
    return result;
  }
}
