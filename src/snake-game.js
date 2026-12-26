import { moveSnake } from './motion.js';
import { Roster } from './roster.js';

const TAU = Math.PI * 2;
const SPACING = 12;
const START_LENGTH = 170;
const MIN_LENGTH = 120;
const MAX_LENGTH = 3200;
const ROUND_TIME = 120;
const FINAL_TIME = 30;
const KILL_POINTS = 15;
const ITEMS = ['magnet', 'ghost', 'scissors', 'slow'];
const BOT_NAMES = [
  'Zischka', 'Kaa-Bernd', 'Nudel', 'Schlangela', 'Python-Paul', 'Gürtel-Gabi', 'Natter-Lie', 'Spaghetto',
];

const wrap = (angle) => Math.atan2(Math.sin(angle), Math.cos(angle));

/**
 * Multiplayer snake with free movement. Everybody eats, grows and tries to make others
 * crash into their body. Crashed snakes come back after two seconds.
 */
export class SnakeGame extends Roster {
  /**
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   */
  constructor(random = Math.random) {
    super({ random, botNames: BOT_NAMES, minimum: 6 });
    /** Current phase: `wait`, `ready`, `play` or `podium`. @type {string} */
    this.phase = 'wait';
    this.phaseTime = 0;
    this.time = 0;
    this.podium = null;
    this.radius = 1000;
    this.orbs = new Map();
    this.items = [];
    this.itemTimer = 4;
    this.botTimer = 0;
    this.events = [];
    this.orbChanges = [];
  }

  /**
   * Adds a player, who may start right away.
   *
   * @param {string} name - Display name.
   * @param {{bot?: boolean, token?: string}} [options] - See `Roster.createPlayer`.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  addPlayer(name, options) {
    const p = this.createPlayer(name, options);
    if (p) {
      p.stats = { kills: 0, deaths: 0, longest: 0 };
      p.serial = 0;
      this.spawn(p);
    }
    return p;
  }

  /**
   * Removes a player; the game resets when the last human leaves.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    if (this.deletePlayer(id)) {
      this.phase = 'wait';
      if (this.podium) {
        this.podium = null;
        this.savedScores.clear();
      }
    }
  }

  /**
   * Switches the boost of a player.
   *
   * @param {number} id - Player id.
   * @param {unknown} on - Whether the boost is held.
   */
  action(id, on) {
    const p = this.players.get(id);
    if (p) {
      p.boost = on === true;
    }
  }

  /**
   * Advances the simulation. Does nothing while no human is playing.
   *
   * @param {number} dt - Time step in seconds, expected to be about 1/60.
   */
  step(dt) {
    if (this.humanCount() === 0) {
      return;
    }
    this.time += dt;
    this.phaseTime -= dt;
    this.botTimer -= dt;
    if (this.botTimer <= 0) {
      this.botTimer = 1;
      this.syncBots((name) => this.addPlayer(name, { bot: true }));
    }
    if (this.phase === 'wait') {
      this.startRound();
    } else if (this.phase === 'ready' && this.phaseTime <= 0) {
      this.phase = 'play';
      this.phaseTime = ROUND_TIME;
    } else if (this.phase === 'play' && this.phaseTime <= 0) {
      this.finish();
    } else if (this.phase === 'podium' && this.phaseTime <= 0) {
      this.savedScores.clear();
      for (const p of this.players.values()) {
        p.score = 0;
        p.stats = { kills: 0, deaths: 0, longest: 0 };
      }
      this.startRound();
    }
    if (this.phase !== 'play') {
      return;
    }
    this.radius += (this.targetRadius() - this.radius) * dt * 0.5;
    for (const p of this.players.values()) {
      if (p.alive) {
        this.move(p, dt);
      } else {
        p.respawn -= dt;
        if (p.respawn <= 0) {
          this.spawn(p);
        }
      }
    }
    this.eat();
    this.checkCrashes();
    this.refill(dt);
  }

  /**
   * Rarely changing state: roster and podium.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info',
      bots: this.botsEnabled,
      podium: this.podium,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, score: p.score })),
    };
  }

  /**
   * Fast changing state since the previous call: heads plus new body points and orb changes.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const message = {
      t: 's',
      n: Math.round(this.time * 1000),
      ph: this.phase,
      pt: Math.round(this.phaseTime * 10) / 10,
      R: Math.round(this.radius),
      p: [...this.players.values()].map((p) => [
        p.id, p.alive ? 1 : 0, Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10,
        Math.round(p.angle * 100) / 100, Math.round(p.length),
        (p.boosting ? 1 : 0) | (p.ghost > 0 ? 2 : 0) | (p.magnet > 0 ? 4 : 0) | (p.slow > 0 ? 8 : 0),
        p.serial, p.fresh,
      ]),
      i: this.items.map((i) => [i.id, i.type, i.x, i.y]),
      o: this.orbChanges,
      e: this.events,
    };
    for (const p of this.players.values()) {
      p.fresh = [];
    }
    this.orbChanges = [];
    this.events = [];
    return message;
  }

  /**
   * Complete bodies and orbs for clients that are new or missed a snapshot.
   * Snapshots contain only changes, so it must be sent before the next one.
   *
   * @returns {object} JSON-serializable message.
   */
  sync() {
    return {
      t: 'sync',
      snakes: [...this.players.values()].map((p) => [p.id, p.serial, p.points]),
      orbs: [...this.orbs.values()].map((o) => [o.id, o.x, o.y, o.value, o.color]),
    };
  }

  targetRadius() {
    return 780 + this.players.size * 55;
  }

  startRound() {
    this.phase = 'ready';
    this.phaseTime = 3;
    this.podium = null;
    this.dirty = true;
    for (const id of this.orbs.keys()) {
      this.orbChanges.push([id]);
    }
    this.orbs.clear();
    this.items = [];
    this.radius = this.targetRadius();
    for (const p of this.players.values()) {
      p.alive = false;
    }
    for (const p of this.players.values()) {
      this.spawn(p);
    }
    this.refill(0);
  }

  finish() {
    this.phase = 'podium';
    this.phaseTime = 11;
    this.podium = {
      ranking: this.ranking(({ stats }) => `${stats.kills} erledigt, ${stats.deaths} Mal verheddert`),
      awards: [
        ...this.award('kills', (name, n) => `Würgeschlange: ${name} (${n} erledigt)`),
        ...this.award('longest', (name, n) => `Längstes Elend: ${name} (${(n / 100).toFixed(1).replace('.', ',')} Meter)`),
        ...this.award('deaths', (name, n) => `Knotenkönig: ${name} (${n} Mal verheddert)`),
      ],
    };
    this.dirty = true;
  }

  spawn(p) {
    let best = null;
    let bestRoom = -1;
    for (let i = 0; i < 12; i++) {
      const angle = this.random() * TAU;
      const distance = Math.sqrt(this.random()) * this.radius * 0.72;
      const x = Math.cos(angle) * distance;
      const y = Math.sin(angle) * distance;
      let room = Infinity;
      for (const other of this.players.values()) {
        if (other !== p && other.alive) {
          room = Math.min(room, Math.hypot(other.x - x, other.y - y));
        }
      }
      if (room > bestRoom) {
        bestRoom = room;
        best = [x, y];
      }
    }
    const [x, y] = best;
    Object.assign(p, {
      alive: true, x, y, angle: Math.atan2(-y, -x), length: START_LENGTH,
      points: [], fresh: [], serial: p.serial + 1000,
      boost: p.bot ? false : (p.boost ?? false), boosting: false, burn: 0,
      ghost: 2.5, magnet: 0, slow: 0, respawn: 0,
    });
    for (let i = 4; i >= 0; i--) {
      this.addPoint(p, x - Math.cos(p.angle) * i * SPACING, y - Math.sin(p.angle) * i * SPACING);
    }
  }

  addPoint(p, x, y) {
    p.serial++;
    p.points.push(Math.round(x), Math.round(y));
    p.fresh.push(Math.round(x), Math.round(y));
    const limit = (Math.ceil(p.length / SPACING) + 2) * 2;
    if (p.points.length > limit) {
      p.points.splice(0, p.points.length - limit);
    }
  }

  thickness(p) {
    return 11 + Math.min(15, p.length / 130);
  }

  move(p, dt) {
    for (const key of ['ghost', 'magnet', 'slow']) {
      p[key] = Math.max(0, p[key] - dt);
    }
    if (p.bot) {
      this.think(p, dt);
    }
    moveSnake(p, dt);
    if (p.boosting) {
      p.length -= 34 * dt;
      p.burn += dt;
      if (p.burn > 0.22) {
        p.burn = 0;
        this.addOrb(p.points[0], p.points[1], 1, p.color);
      }
    }
    const n = p.points.length;
    if (Math.hypot(p.x - p.points[n - 2], p.y - p.points[n - 1]) >= SPACING) {
      this.addPoint(p, p.x, p.y);
    }
  }

  addOrb(x, y, value, color) {
    if (this.orbs.size < 900 && Math.hypot(x, y) < this.radius - 15) {
      const orb = { id: this.nextId++, x: Math.round(x), y: Math.round(y), value, color };
      this.orbs.set(orb.id, orb);
      this.orbChanges.push([orb.id, orb.x, orb.y, value, color]);
    }
  }

  eat() {
    const bonus = this.phaseTime < FINAL_TIME ? 2 : 1;
    for (const p of this.players.values()) {
      if (!p.alive) {
        continue;
      }
      const reach = this.thickness(p) + (p.magnet > 0 ? 150 : 17);
      for (const orb of this.orbs.values()) {
        const dx = orb.x - p.x;
        const dy = orb.y - p.y;
        if (dx * dx + dy * dy < reach * reach) {
          this.orbs.delete(orb.id);
          this.orbChanges.push([orb.id, p.id]);
          p.length = Math.min(MAX_LENGTH, p.length + orb.value * 9);
          p.score += orb.value * bonus;
          this.dirty = true;
        }
      }
      p.stats.longest = Math.max(p.stats.longest, p.length);
      const item = this.items.find((i) => Math.hypot(i.x - p.x, i.y - p.y) < this.thickness(p) + 26);
      if (item) {
        this.items.splice(this.items.indexOf(item), 1);
        this.useItem(p, item);
      }
    }
  }

  useItem(p, item) {
    this.events.push(['item', p.id, item.type, item.x, item.y]);
    if (item.type === 'magnet') {
      p.magnet = 8;
    } else if (item.type === 'ghost') {
      p.ghost = 7;
    } else {
      for (const other of this.players.values()) {
        if (other === p || !other.alive) {
          continue;
        }
        if (item.type === 'slow') {
          other.slow = 4;
        } else if (other.length > START_LENGTH) {
          const cut = Math.max(START_LENGTH, other.length * 0.6);
          const lost = Math.floor((other.length - cut) / SPACING);
          for (let i = 0; i < lost && i * 2 + 1 < other.points.length; i += 2) {
            this.addOrb(other.points[i * 2], other.points[i * 2 + 1], 2, other.color);
          }
          other.length = cut;
          this.events.push(['cut', other.id]);
        }
      }
    }
  }

  checkCrashes() {
    const crashed = [];
    for (const p of this.players.values()) {
      if (!p.alive) {
        continue;
      }
      const size = this.thickness(p);
      if (Math.hypot(p.x, p.y) > this.radius - size * 0.6) {
        crashed.push([p, null]);
        continue;
      }
      if (p.ghost > 0) {
        continue;
      }
      for (const other of this.players.values()) {
        if (other === p || !other.alive || other.ghost > 0) {
          continue;
        }
        const limit = (size * 0.75 + this.thickness(other) * 0.85) ** 2;
        const headOn = (other.x - p.x) ** 2 + (other.y - p.y) ** 2 < limit;
        // In a head-on crash the shorter snake loses.
        if (headOn ? other.length >= p.length : this.touches(other, p.x, p.y, limit)) {
          crashed.push([p, other]);
          break;
        }
      }
    }
    for (const [p, killer] of crashed) {
      this.crash(p, killer);
    }
  }

  touches(snake, x, y, limit) {
    const points = snake.points;
    // The oldest entries are spare points beyond the visible tail.
    const first = Math.max(0, points.length - Math.ceil(snake.length / SPACING) * 2);
    for (let i = first; i < points.length; i += 2) {
      const dx = points[i] - x;
      const dy = points[i + 1] - y;
      if (dx * dx + dy * dy < limit) {
        return true;
      }
    }
    return false;
  }

  crash(p, killer) {
    p.alive = false;
    p.respawn = 2;
    p.stats.deaths++;
    for (let i = 0; i < p.points.length; i += 4) {
      this.addOrb(p.points[i] + (this.random() - 0.5) * 24, p.points[i + 1] + (this.random() - 0.5) * 24, 2, p.color);
    }
    if (killer) {
      killer.score += KILL_POINTS;
      killer.stats.kills++;
    }
    this.dirty = true;
    this.events.push(['crash', p.id, killer ? killer.id : 0, Math.round(p.x), Math.round(p.y)]);
  }

  refill(dt) {
    const wanted = 110 + this.players.size * 14;
    for (let i = 0; i < 6 || (dt === 0 && this.orbs.size < wanted); i++) {
      if (this.orbs.size < wanted) {
        const angle = this.random() * TAU;
        const distance = Math.sqrt(this.random()) * (this.radius - 40);
        this.addOrb(Math.cos(angle) * distance, Math.sin(angle) * distance, 1, Math.floor(this.random() * 16));
      }
    }
    this.itemTimer -= dt;
    if (this.itemTimer <= 0) {
      this.itemTimer = 5;
      if (this.items.length < 4) {
        const angle = this.random() * TAU;
        const distance = Math.sqrt(this.random()) * this.radius * 0.8;
        this.items.push({
          id: this.nextId++, type: ITEMS[Math.floor(this.random() * ITEMS.length)],
          x: Math.round(Math.cos(angle) * distance), y: Math.round(Math.sin(angle) * distance),
        });
      }
    }
  }

  think(p, dt) {
    p.think -= dt;
    if (p.think > 0) {
      return;
    }
    p.think = (0.09 + this.random() * 0.08) * [2.4, 1, 0.75, 0.55][this.difficulty];
    let goal = p.angle;
    let best = 0;
    const consider = (x, y, value) => {
      const distance = Math.hypot(x - p.x, y - p.y);
      const turn = Math.abs(wrap(Math.atan2(y - p.y, x - p.x) - p.angle));
      const appeal = value / (distance + 40 + turn * 60);
      if (distance < 520 && appeal > best) {
        best = appeal;
        goal = Math.atan2(y - p.y, x - p.x);
      }
    };
    for (const orb of this.orbs.values()) {
      consider(orb.x, orb.y, orb.value);
    }
    for (const item of this.items) {
      consider(item.x, item.y, 4);
    }
    const size = this.thickness(p);
    let choice = goal;
    let lowest = Infinity;
    for (let i = -4; i <= 4; i++) {
      const angle = p.angle + i * 0.38;
      let cost = Math.abs(wrap(goal - angle));
      for (const reach of [45, 95, 160]) {
        const x = p.x + Math.cos(angle) * reach;
        const y = p.y + Math.sin(angle) * reach;
        if (this.isBlocked(p, x, y, size)) {
          cost += 900 / reach;
        }
      }
      if (cost < lowest) {
        lowest = cost;
        choice = angle;
      }
    }
    choice += (this.random() - 0.5) * [0.8, 0.25, 0.15, 0.05][this.difficulty];
    p.ix = Math.cos(choice);
    p.iy = Math.sin(choice);
    p.boost = p.length > 320 && lowest < 1 && this.random() < 0.18;
  }

  isBlocked(p, x, y, size) {
    if (Math.hypot(x, y) > this.radius - size - 12) {
      return true;
    }
    for (const other of this.players.values()) {
      if (other !== p && other.alive && p.ghost <= 0.5) {
        const gap = size + this.thickness(other) + 8;
        if (this.touches(other, x, y, gap * gap)) {
          return true;
        }
      }
    }
    return false;
  }
}
