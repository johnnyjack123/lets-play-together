import { NORMAL } from './difficulty.js';
import { dashBlob, moveBlob, steerBlob } from './motion.js';

const TAU = Math.PI * 2;
const BASE_RADIUS = 34;
const MIN_FIGHTERS = 4;
const TARGET_SCORE = 15;
const COLOR_COUNT = 16;
const MAPS = ['classic', 'hole', 'spin', 'bumper', 'arm'];
const MODS = ['ice', 'big', 'mini', 'invert', 'turbo', 'wind', 'dark', 'bombs', 'rubber', 'magnet', 'none'];
const ITEMS = ['grow', 'shock', 'swap', 'bomb', 'freeze', 'drunk', 'glove'];
const BOT_NAMES = [
  'DJ Pudding', 'Wackel-Peter', 'Gisela 3000', 'Disco-Dieter', 'Frau Schubs',
  'Kevin (Bot)', 'Bass-Tante', 'Uwe Unwucht', 'Glitzer-Gerd', 'Moni Moshpit',
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round1 = (value) => Math.round(value * 10) / 10;

/**
 * Authoritative simulation of the party game: players, bots, physics, rounds and scores.
 * It knows nothing about networking; the server feeds inputs and broadcasts `snapshot()`.
 */
export class Game {
  /**
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   */
  constructor(random = Math.random) {
    this.random = random;
    /** Players by id, humans and bots alike. @type {Map<number, any>} */
    this.players = new Map();
    /** Whether bots fill up small groups. @type {boolean} */
    this.botsEnabled = true;
    /** Set when `info()` changed and must be sent again. @type {boolean} */
    this.dirty = true;
    /** Current phase: `wait`, `ready`, `play`, `end` or `podium`. @type {string} */
    this.phase = 'wait';
    this.savedScores = new Map();
    /** Chosen difficulty, an index in `DIFFICULTIES`. @type {number} */
    this.difficulty = NORMAL;
    this.nextId = 1;
    this.time = 0;
    this.events = [];
    this.resetMatch();
    this.resetArena('classic', 'none');
  }

  /**
   * Adds a player. During a running round they start as a tomato-throwing ghost.
   *
   * @param {string} name - Display name, sanitized and shortened.
   * @param {{bot?: boolean, token?: string}} [options] - Bot flag, or a reconnect token that restores the score.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  addPlayer(name, { bot = false, token = '' } = {}) {
    const used = new Set([...this.players.values()].map((p) => p.color));
    let color = 0;
    while (used.has(color)) {
      color++;
    }
    if (color >= COLOR_COUNT) {
      // A bot gives way to a human.
      const spare = bot ? null : [...this.players.values()].find((p) => p.bot);
      if (!spare) {
        return null;
      }
      color = spare.color;
      this.removePlayer(spare.id);
    }
    const clean = String(name).replace(/[\p{C}\s]+/gu, ' ').trim();
    const player = {
      id: this.nextId++,
      name: [...clean].slice(0, 14).join('') || 'Namenlos',
      color,
      hat: Math.floor(this.random() * 6),
      bot,
      token,
      score: this.savedScores.get(token) ?? 0,
      stats: { kills: 0, lemming: 0, tomatoes: 0, dashes: 0 },
      ix: 0,
      iy: 0,
      think: 0,
      emoteAt: -9,
    };
    this.savedScores.delete(token);
    this.players.set(player.id, player);
    this.spawn(player, this.random() * TAU, 0.6);
    if (this.phase !== 'wait' && this.phase !== 'ready') {
      this.becomeGhost(player);
    }
    this.dirty = true;
    return player;
  }

  /**
   * Removes a player and remembers their score in case they reconnect during this match.
   *
   * @param {number} id - Player id; unknown ids are ignored.
   */
  removePlayer(id) {
    const player = this.players.get(id);
    if (!player) {
      return;
    }
    if (player.token && player.score > 0) {
      this.savedScores.set(player.token, player.score);
    }
    this.players.delete(id);
    this.dirty = true;
    if (this.humanCount() === 0) {
      this.players.clear();
      this.phase = 'wait';
      // A page reload of the only player keeps the score, a finished match does not.
      const saved = this.podium ? [] : [...this.savedScores];
      this.resetMatch();
      this.savedScores = new Map(saved);
      this.resetArena('classic', 'none');
    }
  }

  /**
   * Stores the movement input of a player.
   *
   * @param {number} id - Player id.
   * @param {unknown} x - Horizontal input; vectors longer than 1 are normalized.
   * @param {unknown} y - Vertical input, positive is towards the viewer.
   */
  setInput(id, x, y) {
    const player = this.players.get(id);
    if (!player || !Number.isFinite(x) || !Number.isFinite(y)) {
      return;
    }
    const length = Math.max(1, Math.hypot(x, y));
    player.ix = x / length;
    player.iy = y / length;
  }

  /**
   * Triggers the action button: a dash for living players, a tomato for ghosts.
   *
   * @param {number} id - Player id.
   */
  action(id) {
    const p = this.players.get(id);
    if (!p || p.cooldown > 0 || this.phase === 'ready' || this.phase === 'podium') {
      return;
    }
    if (p.state === 'ghost') {
      if (this.phase !== 'play') {
        return;
      }
      p.cooldown = 1.6;
      this.tomatoes.push({
        id: this.nextId++, owner: p.id, x: p.x, y: p.y,
        vx: -Math.cos(p.angle) * 640, vy: -Math.sin(p.angle) * 640, age: 0,
      });
      this.events.push(['throw', p.id]);
    } else if (p.state === 'alive' && p.frozen <= 0) {
      dashBlob(p, this.steer(p), this.mod);
      p.stats.dashes++;
      this.events.push(['dash', p.id]);
    }
  }

  /**
   * Shows an emote above a player, at most about twice per second.
   *
   * @param {number} id - Player id.
   * @param {unknown} index - Emote index from 0 to 3.
   */
  emote(id, index) {
    const p = this.players.get(id);
    if (p && Number.isInteger(index) && index >= 0 && index < 4 && this.time - p.emoteAt > 0.5) {
      p.emoteAt = this.time;
      this.events.push(['emote', id, index]);
    }
  }

  /** Switches bots on or off. Running rounds keep their bots until the next round. */
  toggleBots() {
    this.botsEnabled = !this.botsEnabled;
    this.dirty = true;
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
   * Advances the simulation. Does nothing while no human is playing.
   *
   * @param {number} dt - Time step in seconds, expected to be about 1/60.
   */
  step(dt) {
    this.time += dt;
    if (this.humanCount() === 0) {
      return;
    }
    this.phaseTime -= dt;
    if (this.phase === 'wait') {
      this.syncBots();
      if (this.players.size >= 2) {
        this.startRound();
      }
    } else if (this.phase === 'ready' && this.phaseTime <= 0) {
      this.phase = 'play';
      this.playTime = 0;
    } else if (this.phase === 'end' && this.phaseTime <= 0) {
      this.afterRound();
    } else if (this.phase === 'podium' && this.phaseTime <= 0) {
      this.resetMatch();
      this.startRound();
    }
    if (this.phase === 'play') {
      this.stepArena(dt);
    }
    this.spinAngle += this.spin * dt;
    for (const p of this.players.values()) {
      this.stepPlayer(p, dt);
    }
    if (this.phase !== 'ready') {
      this.collide();
      this.stepHazards(dt);
      this.checkFalls();
    }
  }

  /**
   * Rarely changing state: roster, round setup and podium.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info',
      round: this.round,
      map: this.map,
      mod: this.mod,
      spin: this.spin,
      bots: this.botsEnabled,
      target: TARGET_SCORE,
      winner: this.winner,
      podium: this.podium,
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, hat: p.hat, bot: p.bot, score: p.score,
      })),
    };
  }

  /**
   * Fast changing state for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const events = this.events;
    this.events = [];
    return {
      t: 's',
      n: Math.round(this.time * 1000),
      ph: this.phase,
      pt: Math.round(this.phaseTime * 100) / 100,
      R: round1(this.radius),
      H: round1(this.holeRadius()),
      A: Math.round(this.obstacleAngle * 1000) / 1000,
      S: Math.round(this.spinAngle * 1000) / 1000,
      W: Math.round(this.windAngle * 100) / 100,
      p: [...this.players.values()].map((p) => [
        p.id, p.state === 'alive' ? 0 : p.state === 'fall' ? 1 : 2,
        round1(p.x), round1(p.y), round1(p.z), round1(p.r),
        Math.round(p.vx), Math.round(p.vy),
        (p.dash > 0 ? 1 : 0) | (p.stun > 0 ? 2 : 0) | (p.glove > 0 ? 4 : 0) |
          (p.drunk > 0 ? 8 : 0) | (p.frozen > 0 ? 16 : 0),
        Math.round(Math.max(0, p.cooldown) * 100) / 100,
        Math.round(p.fx * 100) / 100, Math.round(p.fy * 100) / 100,
        Math.round(Math.max(p.stun, 0) * 100) / 100,
      ]),
      i: this.items.map((i) => [i.id, i.type, round1(i.x), round1(i.y)]),
      b: this.bombs.map((b) => [b.id, round1(b.x), round1(b.y), round1(b.fuse)]),
      m: this.tomatoes.map((m) => [m.id, round1(m.x), round1(m.y)]),
      e: events,
    };
  }

  resetMatch() {
    this.round = 0;
    this.podium = null;
    this.winner = 0;
    this.savedScores.clear();
    for (const p of this.players.values()) {
      p.score = 0;
      p.stats = { kills: 0, lemming: 0, tomatoes: 0, dashes: 0 };
    }
  }

  resetArena(map, mod) {
    this.map = map;
    this.mod = mod;
    this.startRadius = 500 + Math.max(0, this.players.size - 4) * 24;
    this.radius = this.startRadius;
    this.phaseTime = 0;
    this.playTime = 0;
    this.obstacleAngle = this.random() * TAU;
    this.direction = this.random() < 0.5 ? -1 : 1;
    this.spin = map === 'spin' ? 0.5 * this.direction : 0;
    this.spinAngle = 0;
    this.windAngle = this.random() * TAU;
    this.items = [];
    this.bombs = [];
    this.tomatoes = [];
    this.itemTimer = 3;
    this.bombTimer = 1.5;
  }

  holeRadius() {
    return this.map === 'hole' ? this.radius * 0.3 : 0;
  }

  syncBots() {
    const humans = this.humanCount();
    const wanted = this.botsEnabled ? Math.max(0, MIN_FIGHTERS - humans) : 0;
    const bots = [...this.players.values()].filter((p) => p.bot);
    while (bots.length > wanted) {
      this.removePlayer(bots.pop().id);
    }
    const names = BOT_NAMES.filter((name) => !bots.some((b) => b.name === name));
    while (bots.length < wanted) {
      const name = names.splice(Math.floor(this.random() * names.length), 1)[0];
      bots.push(this.addPlayer(name, { bot: true }));
    }
  }

  startRound() {
    this.syncBots();
    this.winner = 0;
    this.dirty = true;
    if (this.players.size < 2) {
      this.phase = 'wait';
      this.resetArena('classic', 'none');
    } else {
      this.round++;
      const pick = (list, last) => {
        const options = list.filter((entry) => entry !== last);
        return options[Math.floor(this.random() * options.length)];
      };
      const first = this.round === 1;
      this.resetArena(first ? 'classic' : pick(MAPS, this.map), first ? 'none' : pick(MODS, this.mod));
      this.phase = 'ready';
      this.phaseTime = first ? 4 : 4.5;
    }
    const order = [...this.players.values()].sort(() => this.random() - 0.5);
    order.forEach((p, i) => this.spawn(p, (i / order.length) * TAU, 0.72));
  }

  afterRound() {
    const ranking = [...this.players.values()].sort((a, b) => b.score - a.score);
    const [first, second] = ranking;
    // A tie at the top is settled by another round.
    if (first && first.score >= TARGET_SCORE && first.score > (second?.score ?? -1)) {
      const best = (key) => {
        const top = ranking.reduce((a, b) => (b.stats[key] > a.stats[key] ? b : a));
        return top.stats[key] > 0 ? { id: top.id, name: top.name, value: top.stats[key] } : null;
      };
      this.podium = {
        ranking: ranking.map((p) => ({
          id: p.id, name: p.name, color: p.color, score: p.score,
          note: `${p.stats.kills} ${p.stats.kills === 1 ? 'Rauswurf' : 'Rauswürfe'}, ${p.stats.tomatoes} Tomatentreffer, ${p.stats.lemming} Mal selbst gesprungen`,
        })),
        awards: {
          kills: best('kills'), lemming: best('lemming'),
          tomatoes: best('tomatoes'), dashes: best('dashes'),
        },
      };
      this.phase = 'podium';
      this.phaseTime = 11;
      this.dirty = true;
    } else {
      this.startRound();
    }
  }

  spawn(p, angle, distance) {
    Object.assign(p, {
      state: 'alive',
      x: Math.cos(angle) * this.radius * distance,
      y: Math.sin(angle) * this.radius * distance,
      z: 0, vx: 0, vy: 0, vz: 0,
      fx: -Math.cos(angle), fy: -Math.sin(angle),
      r: BASE_RADIUS, angle,
      cooldown: 0, dash: 0, stun: 0, grow: 0, glove: 0, drunk: 0, frozen: 0,
      hitBy: 0, hitAt: -99, fallTime: 0,
    });
  }

  becomeGhost(p) {
    p.state = 'ghost';
    p.angle = Math.atan2(p.y, p.x);
    p.z = 0;
    p.vx = 0;
    p.vy = 0;
    p.cooldown = 0.8;
    p.dash = p.stun = p.grow = p.glove = p.drunk = p.frozen = 0;
    p.r = BASE_RADIUS;
  }

  steer(p) {
    return steerBlob(p, this.environment());
  }

  environment() {
    return {
      mod: this.mod, playing: this.phase === 'play', time: this.time, spin: this.spin,
      windAngle: this.windAngle, others: this.mod === 'magnet' ? this.alive() : [],
    };
  }

  alive() {
    return [...this.players.values()].filter((p) => p.state === 'alive');
  }

  stepArena(dt) {
    this.playTime += dt;
    // Nobody wants to watch bots fight for long.
    const hurry = this.alive().every((p) => p.bot) ? 4 : 1;
    if (this.playTime > 7 || hurry > 1) {
      this.radius = Math.max(45, this.radius - (this.startRadius / 48) * hurry * dt);
    }
    const speed = this.map === 'arm' ? 0.95 + this.playTime * 0.018 : 0.5;
    this.obstacleAngle += speed * this.direction * dt;
    this.windAngle += 0.35 * dt;
    this.itemTimer -= dt;
    if (this.itemTimer <= 0) {
      this.itemTimer = 2.4 + this.random() * 2;
      if (this.items.length < 4) {
        const [x, y] = this.randomSpot();
        const type = ITEMS[Math.floor(this.random() * ITEMS.length)];
        this.items.push({ id: this.nextId++, type, x, y });
      }
    }
    if (this.mod === 'bombs') {
      this.bombTimer -= dt;
      if (this.bombTimer <= 0) {
        this.bombTimer = 0.9;
        const [x, y] = this.randomSpot();
        this.bombs.push({ id: this.nextId++, owner: 0, x, y, fuse: 1.7 });
      }
    }
  }

  randomSpot() {
    const angle = this.random() * TAU;
    const inner = this.holeRadius() + 40;
    const distance = inner + this.random() * Math.max(0, this.radius * 0.82 - inner);
    return [Math.cos(angle) * distance, Math.sin(angle) * distance];
  }

  stepPlayer(p, dt) {
    for (const key of ['cooldown', 'dash', 'stun', 'grow', 'glove', 'drunk', 'frozen']) {
      p[key] = Math.max(0, p[key] - dt);
    }
    if (p.state === 'fall') {
      p.fallTime += dt;
      p.vz -= 1500 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      if (p.fallTime > 1.1) {
        if (this.phase === 'wait') {
          this.spawn(p, this.random() * TAU, 0.3);
        } else {
          this.becomeGhost(p);
        }
      }
      return;
    }
    if (p.bot) {
      this.stepBot(p, dt);
    }
    if (p.state === 'ghost') {
      if (Math.hypot(p.ix, p.iy) > 0.2) {
        const wanted = Math.atan2(p.iy, p.ix);
        const turn = Math.atan2(Math.sin(wanted - p.angle), Math.cos(wanted - p.angle));
        p.angle += clamp(turn, -2.4 * dt, 2.4 * dt);
      }
      p.x = Math.cos(p.angle) * (this.radius + 120);
      p.y = Math.sin(p.angle) * (this.radius + 120);
      p.fx = -Math.cos(p.angle);
      p.fy = -Math.sin(p.angle);
      return;
    }

    const base = this.mod === 'big' ? 54 : this.mod === 'mini' ? 23 : BASE_RADIUS;
    p.r += (base * (p.grow > 0 ? 1.6 : 1) - p.r) * Math.min(1, dt * 9);
    if (this.phase === 'ready') {
      return;
    }
    moveBlob(p, this.steer(p), this.environment(), dt);
  }

  stepBot(p, dt) {
    p.think -= dt;
    if (p.think > 0) {
      return;
    }
    p.think = (0.1 + this.random() * 0.14) * [2.6, 1, 0.65, 0.4][this.difficulty];
    if (p.state === 'ghost') {
      if (this.random() < 0.15) {
        const angle = this.random() * TAU;
        p.ix = Math.cos(angle);
        p.iy = Math.sin(angle);
      }
      if (this.random() < 0.08) {
        this.action(p.id);
      }
      return;
    }
    let best = null;
    let bestDistance = Infinity;
    for (const other of this.players.values()) {
      const distance = Math.hypot(other.x - p.x, other.y - p.y);
      if (other !== p && other.state === 'alive' && distance < bestDistance) {
        best = other;
        bestDistance = distance;
      }
    }
    // Good bots aim at where somebody is going to be.
    const lead = [0, 0, 0.1, 0.18][this.difficulty];
    let goal = best ? { x: best.x + best.vx * lead, y: best.y + best.vy * lead } : { x: 0, y: 0 };
    const hunting = goal;
    for (const item of this.items) {
      if (Math.hypot(item.x - p.x, item.y - p.y) < Math.min(220, bestDistance)) {
        goal = item;
      }
    }
    let dx = goal.x - p.x;
    let dy = goal.y - p.y;
    let length = Math.hypot(dx, dy) || 1;
    dx /= length;
    dy /= length;
    const center = Math.hypot(p.x, p.y) || 1;
    const future = Math.hypot(p.x + p.vx * 0.3, p.y + p.vy * 0.3);
    const margin = Math.min(85, this.radius * 0.35);
    const hole = this.holeRadius();
    let safe = true;
    if (future > this.radius - margin) {
      dx = -p.x / center;
      dy = -p.y / center;
      safe = false;
    } else if (hole > 0 && future < hole + 60) {
      // Walk around the hole instead of across it.
      dx = p.x / center - (p.y / center) * 0.8;
      dy = p.y / center + (p.x / center) * 0.8;
      safe = false;
    }
    for (const bomb of this.bombs) {
      const distance = Math.hypot(p.x - bomb.x, p.y - bomb.y) || 1;
      if (distance < 190 && future < this.radius - margin) {
        dx = (p.x - bomb.x) / distance;
        dy = (p.y - bomb.y) / distance;
      }
    }
    const clumsy = [1.3, 0.5, 0.25, 0.08][this.difficulty];
    dx += (this.random() - 0.5) * clumsy;
    dy += (this.random() - 0.5) * clumsy;
    length = Math.max(1, Math.hypot(dx, dy));
    p.ix = dx / length;
    p.iy = dy / length;
    // Do not dash if missing the target would end beyond the edge or in the hole.
    const landing = Math.hypot(p.x + p.ix * 200, p.y + p.iy * 200);
    if (landing > this.radius - 15 || landing < hole + 20) {
      safe = safe && this.random() < [0.3, 0.12, 0.05, 0.02][this.difficulty];
    }
    if (safe && best && goal === hunting && bestDistance < 210 && this.random() < 0.3) {
      this.action(p.id);
    }
  }

  markHit(victim, byId) {
    if (byId && byId !== victim.id) {
      victim.hitBy = byId;
      victim.hitAt = this.time;
    }
  }

  collide() {
    const list = this.alive();
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        this.collidePair(list[i], list[j]);
      }
    }
    for (const p of list) {
      if (this.map === 'bumper') {
        this.collideBumpers(p);
      } else if (this.map === 'arm') {
        this.collideArm(p);
      }
    }
  }

  collidePair(a, b) {
    let nx = b.x - a.x;
    let ny = b.y - a.y;
    let distance = Math.hypot(nx, ny);
    const overlap = a.r + b.r - distance;
    if (overlap <= 0) {
      return;
    }
    if (distance < 0.01) {
      nx = 1;
      ny = 0;
      distance = 1;
    }
    nx /= distance;
    ny /= distance;
    const ma = (a.r / BASE_RADIUS) ** 2;
    const mb = (b.r / BASE_RADIUS) ** 2;
    const share = mb / (ma + mb);
    a.x -= nx * overlap * share;
    a.y -= ny * overlap * share;
    b.x += nx * overlap * (1 - share);
    b.y += ny * overlap * (1 - share);
    const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
    if (closing <= 0) {
      return;
    }
    const bounce = this.mod === 'rubber' ? 1.5 : 0.75;
    const impulse = ((1 + bounce) * closing) / (1 / ma + 1 / mb);
    a.vx -= (nx * impulse) / ma;
    a.vy -= (ny * impulse) / ma;
    b.vx += (nx * impulse) / mb;
    b.vy += (ny * impulse) / mb;
    const aDash = a.dash > 0;
    const bDash = b.dash > 0;
    if (aDash) {
      this.dashHit(a, b, nx, ny, mb);
    }
    if (bDash) {
      this.dashHit(b, a, -nx, -ny, ma);
    }
    this.markHit(a, b.id);
    this.markHit(b, a.id);
    if (closing > 130) {
      this.events.push([
        'hit', round1((a.x + b.x) / 2), round1((a.y + b.y) / 2),
        Math.round(closing + (aDash || bDash ? 350 : 0)),
      ]);
    }
  }

  dashHit(attacker, victim, nx, ny, mass) {
    const force = (attacker.glove > 0 ? 1000 : 260) / mass;
    victim.vx += nx * force;
    victim.vy += ny * force;
    victim.stun = 0.25;
    attacker.dash = 0;
    attacker.glove = 0;
    attacker.vx *= 0.6;
    attacker.vy *= 0.6;
  }

  collideBumpers(p) {
    const size = Math.min(40, this.radius * 0.13);
    for (let i = 0; i < 3; i++) {
      const angle = this.obstacleAngle + (i * TAU) / 3;
      const dx = p.x - Math.cos(angle) * this.radius * 0.5;
      const dy = p.y - Math.sin(angle) * this.radius * 0.5;
      const distance = Math.hypot(dx, dy) || 0.01;
      const overlap = size + p.r - distance;
      if (overlap > 0) {
        const nx = dx / distance;
        const ny = dy / distance;
        p.x += nx * overlap;
        p.y += ny * overlap;
        const inward = p.vx * nx + p.vy * ny;
        const kick = Math.max(640, -inward * 1.1) - inward;
        p.vx += nx * kick;
        p.vy += ny * kick;
        this.events.push(['bump', round1(p.x - nx * p.r), round1(p.y - ny * p.r), i]);
      }
    }
  }

  collideArm(p) {
    const ux = Math.cos(this.obstacleAngle);
    const uy = Math.sin(this.obstacleAngle);
    const along = clamp(p.x * ux + p.y * uy, 0, this.radius * 0.66);
    let nx = p.x - ux * along;
    let ny = p.y - uy * along;
    let distance = Math.hypot(nx, ny);
    const overlap = p.r + 12 - distance;
    if (overlap <= 0) {
      return;
    }
    if (distance < 0.01) {
      nx = -uy * this.direction;
      ny = ux * this.direction;
      distance = 1;
    }
    nx /= distance;
    ny /= distance;
    p.x += nx * overlap;
    p.y += ny * overlap;
    const omega = this.phase === 'play' ? (0.95 + this.playTime * 0.018) * this.direction : 0;
    const inward = (p.vx + uy * along * omega) * nx + (p.vy - ux * along * omega) * ny;
    if (inward < 0) {
      const kick = -1.6 * inward + 200;
      p.vx += nx * kick;
      p.vy += ny * kick;
      if (inward < -120) {
        this.events.push(['hit', round1(p.x - nx * p.r), round1(p.y - ny * p.r), 300]);
      }
    }
  }

  blast(x, y, range, force, owner, spareOwner) {
    for (const p of this.alive()) {
      const dx = p.x - x;
      const dy = p.y - y;
      const distance = Math.hypot(dx, dy) || 1;
      if (distance < range + p.r && !(spareOwner && p.id === owner)) {
        const power = (force * (1 - (distance / (range + p.r)) * 0.7)) / (p.r / BASE_RADIUS);
        p.vx += (dx / distance) * power;
        p.vy += (dy / distance) * power;
        p.stun = Math.max(p.stun, 0.35);
        this.markHit(p, owner);
      }
    }
  }

  useItem(p, item) {
    this.events.push(['item', p.id, item.type, round1(item.x), round1(item.y)]);
    const others = this.alive().filter((other) => other !== p);
    if (item.type === 'grow') {
      p.grow = 6;
    } else if (item.type === 'glove') {
      p.glove = 9;
    } else if (item.type === 'shock') {
      this.events.push(['shock', round1(p.x), round1(p.y)]);
      this.blast(p.x, p.y, 380, 1100, p.id, true);
    } else if (item.type === 'bomb') {
      this.bombs.push({ id: this.nextId++, owner: p.id, x: item.x, y: item.y, fuse: 1.3 });
    } else if (item.type === 'swap' && others.length > 0) {
      const other = others[Math.floor(this.random() * others.length)];
      this.events.push(['swap', round1(p.x), round1(p.y), round1(other.x), round1(other.y)]);
      for (const key of ['x', 'y', 'vx', 'vy']) {
        [p[key], other[key]] = [other[key], p[key]];
      }
      this.markHit(other, p.id);
    } else if (item.type === 'freeze' || item.type === 'drunk') {
      for (const other of others) {
        other[item.type === 'freeze' ? 'frozen' : 'drunk'] = item.type === 'freeze' ? 1.6 : 4.5;
        this.markHit(other, p.id);
      }
    }
  }

  stepHazards(dt) {
    if (this.phase === 'play') {
      for (const p of this.alive()) {
        const item = this.items.find((i) => Math.hypot(i.x - p.x, i.y - p.y) < p.r + 24);
        if (item) {
          this.items.splice(this.items.indexOf(item), 1);
          this.useItem(p, item);
        }
      }
    }
    const hole = this.holeRadius();
    this.items = this.items.filter((i) => {
      const distance = Math.hypot(i.x, i.y);
      return distance < this.radius - 8 && distance > hole;
    });
    for (const bomb of this.bombs) {
      bomb.fuse -= dt;
      if (bomb.fuse <= 0) {
        this.events.push(['boom', round1(bomb.x), round1(bomb.y)]);
        this.blast(bomb.x, bomb.y, 210, 1250, bomb.owner, false);
      }
    }
    this.bombs = this.bombs.filter((b) => b.fuse > 0);
    this.tomatoes = this.tomatoes.filter((m) => {
      m.age += dt;
      m.x += m.vx * dt;
      m.y += m.vy * dt;
      for (const p of this.alive()) {
        if (Math.hypot(p.x - m.x, p.y - m.y) < p.r + 14) {
          p.vx += m.vx * 0.7 / (p.r / BASE_RADIUS);
          p.vy += m.vy * 0.7 / (p.r / BASE_RADIUS);
          p.stun = Math.max(p.stun, 0.2);
          this.markHit(p, m.owner);
          const thrower = this.players.get(m.owner);
          if (thrower) {
            thrower.stats.tomatoes++;
          }
          this.events.push(['splat', round1(m.x), round1(m.y), p.id]);
          return false;
        }
      }
      return m.age < 2.6;
    });
  }

  checkFalls() {
    const hole = this.holeRadius();
    const fallen = [];
    for (const p of this.alive()) {
      const distance = Math.hypot(p.x, p.y);
      if (distance <= this.radius + 6 && (hole === 0 || distance >= hole - 4)) {
        continue;
      }
      p.state = 'fall';
      p.fallTime = 0;
      p.vz = 170;
      fallen.push(p);
      let killerId = 0;
      if (this.phase === 'play') {
        const killer = this.time - p.hitAt < 3.5 ? this.players.get(p.hitBy) : null;
        if (killer) {
          killerId = killer.id;
          killer.score++;
          killer.stats.kills++;
        } else {
          p.stats.lemming++;
        }
        this.dirty = true;
      }
      this.events.push(['out', p.id, killerId]);
    }
    if (this.phase !== 'play') {
      return;
    }
    const left = this.alive();
    if (left.length <= 1) {
      const winner = left[0] ?? (fallen.length === 1 ? fallen[0] : null);
      if (winner) {
        winner.score += 3;
      }
      this.winner = winner ? winner.id : 0;
      this.phase = 'end';
      this.phaseTime = 4;
      this.items = [];
      this.bombs = [];
      this.tomatoes = [];
      this.dirty = true;
      this.events.push(['win', this.winner]);
    }
  }
}
