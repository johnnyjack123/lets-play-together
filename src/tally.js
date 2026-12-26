const LIMIT = 30;
const PERIODS = ['run', 'last', 'total'];

/** Counts what everybody contributes in a cooperative game: in the current run, in the one before and altogether. */
export class Tally {
  /**
   * @param {string[]} keys - Names of the counters, in the order in which browsers get them.
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   */
  constructor(keys, saved = null) {
    this.keys = keys;
    /** Id of the run that is being counted. @type {string} */
    this.run = typeof saved?.run === 'string' ? saved.run : '';
    /** Counters by permanent token. @type {Map<string, any>} */
    this.entries = new Map();
    for (const entry of Array.isArray(saved?.entries) ? saved.entries.slice(0, LIMIT) : []) {
      if (typeof entry?.token === 'string') {
        this.entries.set(entry.token, { token: entry.token, name: String(entry.name ?? '').slice(0, 14), ...Object.fromEntries(PERIODS.map((period) => [period, this.clean(entry[period])])) });
      }
    }
  }

  clean(values) {
    return Object.fromEntries(this.keys.map((key) => [key, Number.isFinite(values?.[key]) && values[key] > 0 ? values[key] : 0]));
  }

  /**
   * Finds or creates the counters of a player.
   *
   * @param {string} token - Permanent token of the player.
   * @param {string} name - Display name.
   * @returns {any} Counters to pass to `add` and `top`; they stay valid after the player has left.
   */
  enter(token, name) {
    const entry = this.entries.get(token) ?? { token, name, ...Object.fromEntries(PERIODS.map((period) => [period, this.clean()])) };
    entry.name = name;
    // The latest players are at the end, so the first ones are those who have been away the longest.
    this.entries.delete(token);
    this.entries.set(token, entry);
    for (const old of [...this.entries.keys()].slice(0, -LIMIT)) {
      this.entries.delete(old);
    }
    return entry;
  }

  /**
   * Starts counting a new run. Continuing the same run keeps its counters.
   *
   * @param {string} id - Id of the run.
   */
  begin(id) {
    if (this.run === id) {
      return;
    }
    this.run = id;
    for (const entry of this.entries.values()) {
      entry.last = entry.run;
      entry.run = this.clean();
    }
  }

  /**
   * Adds to a counter.
   *
   * @param {any} entry - Counters from `enter`; nothing happens without them.
   * @param {string} key - Name of the counter.
   * @param {number} amount - What to add; negative amounts are ignored.
   */
  add(entry, key, amount) {
    if (entry && amount > 0) {
      entry.run[key] += amount;
      entry.total[key] += amount;
    }
  }

  /**
   * Keeps the highest value, for example of the strongest hit.
   *
   * @param {any} entry - Counters from `enter`; nothing happens without them.
   * @param {string} key - Name of the counter.
   * @param {number} value - New value.
   */
  top(entry, key, value) {
    if (entry) {
      entry.run[key] = Math.max(entry.run[key], value);
      entry.total[key] = Math.max(entry.total[key], value);
    }
  }

  /**
   * Who was the best in the current run.
   *
   * @param {string} key - Name of the counter.
   * @param {(name: string, value: string) => string} format - Builds the text.
   * @returns {string[]} The text, or an empty list if nobody has contributed.
   */
  award(key, format) {
    const [best] = [...this.entries.values()].sort((a, b) => b.run[key] - a.run[key]);
    return best && Math.round(best.run[key]) > 0 ? [format(best.name, Math.round(best.run[key]).toLocaleString('de-DE'))] : [];
  }

  /**
   * All counters for the browser.
   *
   * @param {Iterable<any>} players - Players who are there now, with their counters as `tally`.
   * @returns {{name: string, id: number, run: number[], last: number[], total: number[]}[]} `id` is 0 for absent players.
   */
  list(players) {
    const ids = new Map([...players].map((p) => [p.tally, p.id]));
    const round = (values) => this.keys.map((key) => Math.round(values[key] * 10) / 10);
    return [...this.entries.values()].map((entry) => ({ name: entry.name, id: ids.get(entry) ?? 0, run: round(entry.run), last: round(entry.last), total: round(entry.total) }));
  }

  /**
   * Counters for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    return { run: this.run, entries: [...this.entries.values()] };
  }
}
