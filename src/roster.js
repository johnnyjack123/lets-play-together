import { NORMAL } from './difficulty.js';

const COLOR_COUNT = 16;

/**
 * Player bookkeeping shared by the snake and the racing game:
 * names, colors, bots, scores and reconnects.
 */
export class Roster {
  /**
   * @param {{random: () => number, botNames: string[], minimum: number}} options -
   *   Random source, bot names and the number of players that bots fill up to.
   */
  constructor({ random, botNames, minimum }) {
    this.random = random;
    this.botNames = botNames;
    this.minimum = minimum;
    /** Players by id, humans and bots alike. @type {Map<number, any>} */
    this.players = new Map();
    /** Whether bots fill up small groups. @type {boolean} */
    this.botsEnabled = true;
    /** Set when `info()` changed and must be sent again. @type {boolean} */
    this.dirty = true;
    this.savedScores = new Map();
    /** Chosen difficulty, an index in `DIFFICULTIES`. @type {number} */
    this.difficulty = NORMAL;
    this.nextId = 1;
  }

  /**
   * Adds a player with a free color; a bot gives way if all colors are taken.
   *
   * @param {string} name - Display name, sanitized and shortened.
   * @param {{bot?: boolean, token?: string}} [options] - Bot flag, or a reconnect token that restores the score.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  createPlayer(name, { bot = false, token = '' } = {}) {
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) {
      color++;
    }
    if (color >= COLOR_COUNT) {
      const spare = bot ? null : [...this.players.values()].find((p) => p.bot);
      if (!spare) {
        return null;
      }
      color = spare.color;
      this.players.delete(spare.id);
    }
    const clean = String(name).replace(/[\p{C}\s]+/gu, ' ').trim();
    const player = {
      id: this.nextId++,
      name: [...clean].slice(0, 14).join('') || 'Namenlos',
      color,
      bot,
      token,
      score: this.savedScores.get(token) ?? 0,
      ix: 0,
      iy: 0,
      think: 0,
    };
    this.savedScores.delete(token);
    this.players.set(player.id, player);
    this.dirty = true;
    return player;
  }

  /**
   * Removes a player and remembers their score for a reconnect.
   *
   * @param {number} id - Player id; unknown ids are ignored.
   * @returns {boolean} `true` if this was the last human and the game should reset.
   */
  deletePlayer(id) {
    const player = this.players.get(id);
    if (!player) {
      return false;
    }
    if (player.token && player.score > 0) {
      this.savedScores.set(player.token, player.score);
    }
    this.players.delete(id);
    this.dirty = true;
    if (this.humanCount() === 0) {
      this.players.clear();
      return true;
    }
    return false;
  }

  /**
   * Counts the human players.
   *
   * @returns {number} Number of connected humans.
   */
  humanCount() {
    let count = 0;
    for (const p of this.players.values()) {
      count += p.bot ? 0 : 1;
    }
    return count;
  }

  /**
   * Stores the control input of a player.
   *
   * @param {number} id - Player id.
   * @param {unknown} x - Horizontal input from -1 to 1.
   * @param {unknown} y - Vertical input from -1 to 1.
   */
  setInput(id, x, y) {
    const player = this.players.get(id);
    if (player && Number.isFinite(x) && Number.isFinite(y)) {
      player.ix = Math.min(1, Math.max(-1, x));
      player.iy = Math.min(1, Math.max(-1, y));
    }
  }

  /** Switches bots on or off; the game applies it at the next opportunity. */
  toggleBots() {
    this.botsEnabled = !this.botsEnabled;
    this.dirty = true;
  }

  /**
   * Adds or removes bots until the configured minimum is met.
   *
   * @param {(name: string) => void} add - Adds one bot with the given name.
   */
  syncBots(add) {
    const wanted = this.botsEnabled ? Math.max(0, this.minimum - this.humanCount()) : 0;
    const bots = [...this.players.values()].filter((p) => p.bot);
    while (bots.length > wanted) {
      this.players.delete(bots.pop().id);
      this.dirty = true;
    }
    const names = this.botNames.filter((name) => !bots.some((b) => b.name === name));
    for (let i = bots.length; i < wanted; i++) {
      add(names.splice(Math.floor(this.random() * names.length), 1)[0]);
    }
  }

  /**
   * Players sorted by score, best first.
   *
   * @param {(p: any) => string} [note] - Text below the name, for example about hits.
   * @returns {{id: number, name: string, color: number, score: number, note: string}[]} Serializable ranking.
   */
  ranking(note = () => '') {
    return [...this.players.values()]
      .sort((a, b) => b.score - a.score)
      .map((p) => ({ id: p.id, name: p.name, color: p.color, score: p.score, note: note(p) }));
  }

  /**
   * Finds the player with the highest value of a statistic.
   *
   * @param {string} key - Key in `player.stats`.
   * @param {(name: string, value: number) => string} format - Builds the award text.
   * @returns {string[]} The award text, or an empty list if nobody scored in this category.
   */
  award(key, format) {
    let best = null;
    for (const p of this.players.values()) {
      if (p.stats[key] > (best ? best.stats[key] : 0)) {
        best = p;
      }
    }
    return best ? [format(best.name, Math.round(best.stats[key]))] : [];
  }
}
