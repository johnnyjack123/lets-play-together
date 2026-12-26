import { Roster } from './roster.js';
import { TREE, skillCost, sumStats } from './dig-tree.js';

const BOSS_EVERY = 10;
const PRESTIGE_LAYER = 60;
const HP_GROWTH = 1.4;
const FEVER_NEED = 260;
const COOLDOWNS = { dynamite: 45, cheer: 60, swarm: 70 };
const QUESTS = {
  taps: { goal: 220, perPlayer: true },
  weak: { goal: 18, perPlayer: true },
  crits: { goal: 25, perPlayer: true },
  blocks: { goal: 15 },
  fever: { goal: 1 },
  boss: { goal: 1 },
};

/* Contribution counters. `share` counts whole blocks, so early layers weigh as much as late ones. */
const COUNTERS = ['share', 'hands', 'drones', 'damage', 'best', 'hits', 'weak', 'crits', 'beetles', 'gold'];

/**
 * Endless cooperative digging. The hole belongs to everybody, while gold and skills are personal.
 * Whoever digs earns for the whole team, so there is nothing to steal from each other.
 */
export class DigGame extends Roster {
  /**
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   * @param {() => number} [now] - Current time in milliseconds since 1970, for offline earnings.
   */
  constructor(saved = null, random = Math.random, now = Date.now) {
    super({ random, botNames: [], minimum: 0 });
    this.now = now;
    this.botsEnabled = false;
    /** Only every n-th broadcast is sent; this game needs no fast updates. @type {number} */
    this.every = 3;
    const world = saved?.world ?? {};
    const number = (value, fallback) => (Number.isFinite(value) && value >= 0 ? value : fallback);
    this.layer = Math.max(1, Math.floor(number(world.layer, 1)));
    this.best = Math.max(this.layer, number(world.best, 1));
    this.record = Math.max(this.best, number(world.record, 1));
    this.runs = number(world.runs, 0);
    this.blocks = number(world.blocks, 0);
    this.farming = world.farming === true;
    this.profiles = new Map();
    for (const profile of Array.isArray(saved?.profiles) ? saved.profiles : []) {
      if (typeof profile?.token === 'string') {
        this.profiles.set(profile.token, {
          token: profile.token,
          name: String(profile.name ?? ''),
          gold: number(profile.gold, 0),
          earned: number(profile.earned, 0),
          cores: number(profile.cores, 0),
          coresEarned: number(profile.coresEarned, 0),
          levels: this.cleanLevels(profile.levels),
          seen: number(profile.seen, now()),
          reborn: number(profile.reborn, 0),
          run: this.cleanCounters(profile.run),
          total: this.cleanCounters(profile.total),
        });
      }
    }
    this.time = 0;
    this.fever = 0;
    this.feverLeft = 0;
    this.feverPower = 3;
    this.beetle = null;
    this.beetleTimer = 25;
    this.events = [];
    this.votes = new Set();
    this.changed = false;
    this.quest = null;
    this.readyAt = 0;
    this.startBlock();
  }

  /**
   * Adds a player and restores their progress. The profile is found by its token or, because
   * phones forget the token when the address of the server changes, by the name. Progress that
   * already belongs to an account (`user:` token) is never handed out by name.
   *
   * @param {string} name - Display name.
   * @param {{token?: string}} [options] - Permanent token of the device.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  addPlayer(name, { token = '' } = {}) {
    const p = this.createPlayer(name);
    if (!p) {
      return null;
    }
    const online = new Set([...this.players.values()].map((o) => o.profile));
    let profile = this.profiles.get(token);
    if (!profile || online.has(profile)) {
      profile = [...this.profiles.values()].find((o) => !online.has(o) && !o.token.startsWith('user:') && o.name.toLowerCase() === p.name.toLowerCase());
    }
    const isNew = !profile;
    profile ??= this.createProfile(token || `guest-${this.now()}-${p.id}`);
    if (token && profile.token !== token && !this.profiles.has(token)) {
      this.profiles.delete(profile.token);
      profile.token = token;
      this.profiles.set(token, profile);
    }
    profile.name = p.name;
    Object.assign(p, {
      profile, combo: 0, comboAt: -9, budget: 20, weakAt: -9, fresh: true, touched: true,
      taps: 0, crits: 0, critValue: 0, recent: 0, cooldowns: { dynamite: 0, cheer: 0, swarm: 0 }, swarmLeft: 0, cheerLeft: 0, cheerPower: 1, autoTaps: 0,
    });
    this.refresh(p);
    const away = Math.min(12 * 3600, (this.now() - profile.seen) / 1000);
    if (!isNew && away > 60) {
      const perSecond = (this.droneDamage(p) / this.hpOf(this.layer)) * this.goldOf(this.layer);
      const amount = Math.floor(perSecond * p.stats.gold * p.stats.offline * 0.2 * away);
      if (amount > 0) {
        this.pay(p, amount);
        p.welcome = { gold: amount, minutes: Math.round(away / 60) };
      }
    }
    if (profile.reborn > 0) {
      p.welcome = { cores: profile.reborn };
      profile.reborn = 0;
    }
    this.nextQuest(false);
    this.changed = true;
    return p;
  }

  /**
   * Removes a player; their profile stays.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    const p = this.players.get(id);
    if (p) {
      p.profile.seen = this.now();
      // A new run costs everybody their skills. It must never start only because somebody takes a break and the majority shrinks.
      this.votes.clear();
      this.changed = true;
      this.deletePlayer(id);
    }
  }

  /** Movement input is not used in this game. */
  setInput() {}

  /** There are no bots in this game. */
  toggleBots() {}

  /** Holding a button is not used in this game. */
  action() {}

  /**
   * Handles the messages that only this game knows. Invalid ones are ignored.
   *
   * @param {number} id - Player id.
   * @param {any} message - Decoded message from the browser.
   */
  receive(id, message) {
    const p = this.players.get(id);
    if (!p) {
      return;
    }
    if (message.t === 'hit') {
      this.hit(p, message.n, message.w === true);
    } else if (message.t === 'buy') {
      this.buy(p, message.id, message.n);
    } else if (message.t === 'use') {
      this.useAbility(p, message.id);
    } else if (message.t === 'beetle' && this.beetle && message.id === this.beetle.id) {
      this.catchBeetle(p);
    } else if (message.t === 'stats') {
      p.wantsStats = true;
      p.touched = true;
    } else if (message.t === 'boss' && this.farming) {
      this.farming = false;
      this.advance();
    } else if (message.t === 'vote' && this.best >= this.goalLayer()) {
      if (this.votes.has(id)) {
        this.votes.delete(id);
      } else {
        this.votes.add(id);
      }
      this.dirty = true;
      this.checkVotes();
    }
  }

  /**
   * Advances the simulation. Nothing happens while nobody is digging.
   *
   * @param {number} dt - Time step in seconds.
   */
  step(dt) {
    if (this.players.size === 0) {
      return;
    }
    this.time += dt;
    if (this.feverLeft > 0) {
      this.feverLeft = Math.max(0, this.feverLeft - dt);
    }
    for (const p of this.players.values()) {
      p.budget = Math.min(25, p.budget + 18 * dt);
      p.swarmLeft = Math.max(0, p.swarmLeft - dt);
      p.cheerLeft = Math.max(0, p.cheerLeft - dt);
      p.recent *= 1 - Math.min(1, dt / 3);
      for (const key of Object.keys(p.cooldowns)) {
        p.cooldowns[key] = Math.max(0, p.cooldowns[key] - dt);
      }
      if (this.time - p.comboAt > 1.6 && p.combo > 0) {
        const floor = p.stats.berserk ? p.stats.comboMax / 2 : 0;
        p.combo = Math.max(Math.min(p.combo, floor), p.combo - 45 * dt);
      }
      p.autoTaps += p.stats.auto * dt;
      if (p.autoTaps >= 1) {
        p.autoTaps -= 1;
        this.strike(p, false);
      }
      this.damage(p, this.droneDamage(p) * dt, 'drones');
    }
    if (this.isBoss()) {
      this.bossLeft -= dt;
      if (this.bossLeft <= 0) {
        this.events.push(['escape']);
        this.layer = Math.max(1, this.layer - 1);
        this.farming = true;
        this.startBlock();
      }
    }
    this.stepBeetle(dt);
  }

  /**
   * Rarely changing state: who is here and the votes for a new run.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info',
      bots: false,
      runs: this.runs,
      votes: this.votes.size,
      needed: this.votesNeeded(),
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: false, score: 0, voted: this.votes.has(p.id) })),
    };
  }

  /**
   * Shared state of the hole for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const message = {
      t: 's',
      n: Math.round(this.time * 1000),
      L: this.layer,
      b: this.block,
      best: this.best,
      record: this.record,
      hp: this.hp,
      max: this.maxHp,
      boss: this.isBoss() ? Math.max(0, Math.round(this.bossLeft * 10) / 10) : -1,
      bossMax: this.bossMax,
      farm: this.farming,
      fever: this.feverLeft > 0 ? -this.feverLeft : Math.min(1, this.fever / this.feverNeed()),
      feverPower: this.feverPower,
      beetle: this.beetle ? [this.beetle.id, Math.round(this.beetle.age * 100) / 100] : null,
      quest: this.quest,
      goal: this.goalLayer(),
      cores: this.coresFor(this.best),
      p: [...this.players.values()].map((p) => [p.id, p.taps, Math.round(p.recent / 3), Math.floor(p.combo), p.swarmLeft > 0 ? 1 : 0, Math.min(12, Math.ceil(Math.sqrt(p.stats.drone))), p.crits, p.critValue]),
      e: this.events,
    };
    for (const p of this.players.values()) {
      p.taps = 0;
      p.crits = 0;
    }
    this.events = [];
    return message;
  }

  /**
   * Private state of one player if it changed since the last call.
   *
   * @param {number} id - Player id.
   * @returns {object | null} JSON-serializable message, or `null` if there is nothing new.
   */
  personal(id) {
    const p = this.players.get(id);
    if (!p || !p.touched) {
      return null;
    }
    p.touched = false;
    const message = {
      t: 'me',
      gold: p.profile.gold,
      cores: p.profile.cores,
      tap: this.tapDamage(p),
      dps: this.droneDamage(p),
      crit: p.stats.crit,
      critMul: p.stats.critMul,
      weakMul: p.stats.weakMul,
      hold: p.stats.hold,
      comboMax: p.stats.comboMax,
      discount: p.stats.discount,
      abilities: Object.fromEntries(Object.keys(COOLDOWNS).filter((key) => p.stats[key] > 0)
        .map((key) => [key, [Math.round(p.cooldowns[key] * 10) / 10, this.cooldownOf(p, key)]])),
    };
    if (p.fresh) {
      message.levels = p.profile.levels;
      p.fresh = false;
    }
    if (p.wantsStats) {
      message.stats = this.contributions();
      p.wantsStats = false;
    }
    if (p.welcome) {
      message.welcome = p.welcome;
      p.welcome = null;
    }
    return message;
  }

  /**
   * Complete progress for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    for (const p of this.players.values()) {
      p.profile.seen = this.now();
    }
    return {
      version: 1,
      world: { layer: this.layer, best: this.best, record: this.record, runs: this.runs, blocks: this.blocks, farming: this.farming },
      profiles: [...this.profiles.values()],
    };
  }

  /**
   * Who contributed how much, for everybody who ever dug here.
   *
   * @returns {{name: string, id: number, run: number[], total: number[]}[]} Counters in the order share, by hand,
   *   by drones, damage, strongest hit, hits, weak spots, critical hits, beetles, gold; `id` is 0 for absent players.
   */
  contributions() {
    const ids = new Map([...this.players.values()].map((p) => [p.profile, p.id]));
    return [...this.profiles.values()]
      .filter((profile) => profile.total.share > 0 || ids.has(profile))
      .sort((a, b) => b.total.share - a.total.share)
      .slice(0, 30)
      .map((profile) => ({
        name: profile.name, id: ids.get(profile) ?? 0,
        run: COUNTERS.map((key) => profile.run[key]), total: COUNTERS.map((key) => profile.total[key]),
      }));
  }

  cleanCounters(saved) {
    return Object.fromEntries(COUNTERS.map((key) => [key, Number.isFinite(saved?.[key]) && saved[key] > 0 ? saved[key] : 0]));
  }

  count(p, key, amount) {
    p.profile.run[key] += amount;
    p.profile.total[key] += amount;
  }

  cleanLevels(levels) {
    const result = {};
    for (const [id, level] of Object.entries(levels ?? {})) {
      if (Object.hasOwn(TREE, id) && Number.isInteger(level) && level > 0) {
        result[id] = Math.min(TREE[id].max, level);
      }
    }
    return result;
  }

  createProfile(token) {
    // Latecomers get half of what somebody else has, skills and gold alike. With gold alone they would have to buy everything first.
    const [model] = [...this.profiles.values()].sort((a, b) => b.earned - a.earned);
    const half = (value) => Math.floor((value ?? 0) * 0.5);
    const profile = {
      token, name: '', gold: half(model?.gold), earned: half(model?.earned), cores: half(model?.cores), coresEarned: half(model?.coresEarned),
      levels: Object.fromEntries(Object.entries(model?.levels ?? {}).map(([id, level]) => [id, Math.ceil(level / 2)])), seen: this.now(),
      run: this.cleanCounters(null), total: this.cleanCounters(null),
    };
    this.profiles.set(token, profile);
    return profile;
  }

  refresh(p) {
    p.stats = sumStats(p.profile.levels);
    p.fresh = true;
    p.touched = true;
  }

  isBoss() {
    return this.layer % BOSS_EVERY === 0;
  }

  hpOf(layer) {
    // Stays below the largest number that JSON can carry.
    return Math.min(1e290, 8 * HP_GROWTH ** (layer - 1));
  }

  goldOf(layer) {
    return Math.max(2, this.hpOf(layer) / 5);
  }

  startBlock() {
    this.block = (this.block ?? 0) + 1;
    const crowd = 1 + Math.max(0, this.players.size - 1) * 0.6;
    this.maxHp = this.hpOf(this.layer) * crowd * [0.6, 1, 1.6, 2.6][this.difficulty];
    this.bossMax = 0;
    if (this.isBoss()) {
      this.maxHp *= 3.5;
      this.bossMax = [40, 30, 26, 22][this.difficulty] + Math.max(0, ...[...this.players.values()].map((p) => p.stats.bossTime));
      this.bossLeft = this.bossMax;
    }
    this.hp = this.maxHp;
    // Everybody falls to the next layer first; this also limits the pace of very strong teams.
    this.readyAt = this.time + 0.45;
  }

  team(stat) {
    let sum = 0;
    for (const p of this.players.values()) {
      sum += p.stats[stat];
    }
    return sum;
  }

  /** Everything that multiplies both hits and drones of a player. */
  power(p) {
    let factor = p.stats.all * (1 + this.team('teamDamage')) * (1 + p.stats.together * (this.players.size - 1));
    if (this.feverLeft > 0) {
      factor *= this.feverPower;
    }
    if (this.isBoss()) {
      factor *= (1 + p.stats.bossDamage) * (1 + this.team('teamBoss'));
    }
    return factor;
  }

  droneDamage(p) {
    const { drone, droneMul, droneCrit, critMul, swarm } = p.stats;
    let value = drone * droneMul * (1 + droneCrit * (critMul - 1)) * this.power(p);
    if (p.swarmLeft > 0) {
      value *= 3 + swarm * 0.6;
    }
    if (this.feverLeft > 0 && this.team('feverDrones') > 0) {
      value *= 2;
    }
    return value;
  }

  tapDamage(p) {
    const { tap, tapMul, tapFromDrone } = p.stats;
    const hands = tap * tapMul * this.power(p) + this.droneDamage(p) * tapFromDrone;
    return hands * (1 + p.combo * 0.01) * (p.cheerLeft > 0 ? p.cheerPower : 1);
  }

  hit(p, count, weak) {
    if (!Number.isInteger(count) || count < 1) {
      return;
    }
    // More taps than ten fingers can manage are dropped.
    const taps = Math.min(count, 12, Math.floor(p.budget));
    p.budget -= taps;
    p.taps += taps;
    this.count(p, 'hits', taps);
    for (let i = 0; i < taps; i++) {
      const isWeak = weak && i === 0 && this.time - p.weakAt > 0.3;
      if (isWeak) {
        p.weakAt = this.time;
      }
      p.combo = Math.min(p.stats.comboMax, p.combo + 1);
      p.comboAt = this.time;
      this.strike(p, isWeak);
      this.progress('taps', 1);
      if (this.feverLeft <= 0) {
        this.fever += (isWeak ? 4 : 1) * p.stats.feverGain;
        if (this.fever >= this.feverNeed()) {
          this.startFever();
        }
      }
    }
    p.touched = true;
  }

  strike(p, weak) {
    let value = this.tapDamage(p);
    if (weak) {
      value *= p.stats.weakMul;
      this.progress('weak', 1);
      this.count(p, 'weak', 1);
      this.pay(p, this.goldOf(this.layer) * p.stats.weakGold * this.goldFactor(p));
    }
    if (this.random() < p.stats.crit) {
      value *= p.stats.critMul;
      p.crits++;
      p.critValue = value;
      this.progress('crits', 1);
      this.count(p, 'crits', 1);
      this.pay(p, this.goldOf(this.layer) * p.stats.critGold * this.goldFactor(p));
    }
    if (this.random() < p.stats.double) {
      value *= 2;
    }
    this.damage(p, value);
  }

  damage(p, value, source = 'hands') {
    if (value <= 0) {
      return;
    }
    p.recent += value;
    if (this.time < this.readyAt) {
      return;
    }
    // Only what the block could still take counts, otherwise the last hit would be worth too much.
    const real = Math.min(value, this.hp);
    this.count(p, 'share', real / this.maxHp);
    this.count(p, source, real / this.maxHp);
    this.count(p, 'damage', real);
    if (source === 'hands') {
      p.profile.run.best = Math.max(p.profile.run.best, value);
      p.profile.total.best = Math.max(p.profile.total.best, value);
    }
    this.hp -= value;
    if (this.hp <= 0) {
      this.breakBlock();
    }
  }

  goldFactor(p) {
    return p.stats.gold * (1 + this.team('teamGold'));
  }

  pay(p, amount) {
    if (amount > 0) {
      p.profile.gold += amount;
      p.profile.earned += amount;
      this.count(p, 'gold', amount);
      p.touched = true;
      this.changed = true;
    }
  }

  breakBlock() {
    const boss = this.isBoss();
    const base = this.goldOf(this.layer) * (boss ? 8 : 1) * [0.8, 1, 1.35, 1.9][this.difficulty];
    this.blocks++;
    const nuggets = [];
    for (const p of this.players.values()) {
      let amount = base * this.goldFactor(p) * (boss ? p.stats.bossGold : 1);
      if (this.random() < p.stats.nugget) {
        amount *= 10 * p.stats.nuggetMul;
        nuggets.push(p.id);
      }
      this.pay(p, Math.ceil(amount));
    }
    this.events.push(['break', this.layer, boss ? 1 : 0, nuggets]);
    this.progress('blocks', 1);
    if (boss) {
      this.progress('boss', 1);
    }
    this.advance();
  }

  advance() {
    // After a lost boss fight the team stays above it until somebody is ready to try again.
    if (!this.farming) {
      this.layer++;
      if (this.layer > this.best) {
        this.best = this.layer;
        this.record = Math.max(this.record, this.best);
        if (this.best === this.goalLayer()) {
          this.events.push(['prestige']);
        }
      }
    }
    this.changed = true;
    this.startBlock();
  }

  feverNeed() {
    return FEVER_NEED * Math.max(1, this.players.size) ** 0.75;
  }

  startFever() {
    const stats = [...this.players.values()].map((p) => p.stats);
    this.fever = 0;
    this.feverLeft = Math.max(...stats.map((s) => s.feverTime));
    // The strongest fever counts, everyone else's training still helps a bit.
    const extra = stats.map((s) => s.feverMul - 3).sort((a, b) => b - a);
    this.feverPower = 3 + extra[0] + extra.slice(1).reduce((sum, v) => sum + v * 0.4, 0);
    this.events.push(['fever']);
    this.progress('fever', 1);
    for (const p of this.players.values()) {
      p.touched = true;
    }
  }

  cooldownOf(p, key) {
    return Math.round((COOLDOWNS[key] / (1 + p.stats.haste)) * 10) / 10;
  }

  useAbility(p, key) {
    if (!Object.hasOwn(COOLDOWNS, key) || p.stats[key] < 1 || p.cooldowns[key] > 0) {
      return;
    }
    p.cooldowns[key] = this.cooldownOf(p, key);
    p.touched = true;
    this.events.push(['use', p.id, key]);
    const level = p.stats[key];
    if (key === 'dynamite') {
      this.damage(p, (this.tapDamage(p) * p.stats.critMul + this.droneDamage(p) * 2) * (8 + level * 3));
    } else if (key === 'swarm') {
      p.swarmLeft = 12;
    } else {
      for (const other of this.players.values()) {
        other.cheerLeft = 10;
        other.cheerPower = 1.6 + level * 0.2;
        other.touched = true;
      }
    }
  }

  buy(p, id, count) {
    if (typeof id !== 'string' || !Object.hasOwn(TREE, id)) {
      return;
    }
    const entry = TREE[id];
    const { levels } = p.profile;
    if (entry.needs.length > 0 && !entry.needs.some((need) => levels[need] > 0)) {
      return;
    }
    const wallet = entry.core ? 'cores' : 'gold';
    const wanted = Number.isInteger(count) ? Math.min(100, Math.max(1, count)) : 1;
    let bought = 0;
    while (bought < wanted) {
      const level = levels[id] ?? 0;
      const cost = skillCost(entry, level, p.stats.discount);
      if (level >= entry.max || !(cost <= p.profile[wallet])) {
        break;
      }
      p.profile[wallet] -= cost;
      levels[id] = level + 1;
      bought++;
    }
    if (bought > 0) {
      this.refresh(p);
      this.changed = true;
      if (entry.big && levels[id] === bought) {
        this.events.push(['learn', p.id, id]);
      }
    }
  }

  stepBeetle(dt) {
    if (this.beetle) {
      this.beetle.age += dt;
      if (this.beetle.age > 9) {
        this.beetle = null;
      }
      return;
    }
    this.beetleTimer -= dt * (1 + Math.max(...[...this.players.values()].map((p) => p.stats.beetle)));
    if (this.beetleTimer <= 0) {
      this.beetleTimer = 40 + this.random() * 30;
      this.beetle = { id: this.nextId++, age: 0 };
    }
  }

  catchBeetle(p) {
    this.beetle = null;
    this.count(p, 'beetles', 1);
    this.events.push(['beetle', p.id]);
    for (const other of this.players.values()) {
      this.pay(other, Math.ceil(this.goldOf(this.layer) * 12 * other.stats.beetleGold * this.goldFactor(other)));
    }
  }

  nextQuest(replace = true) {
    if (this.quest && !replace) {
      return;
    }
    const types = Object.keys(QUESTS).filter((type) => type !== this.quest?.type && !(type === 'boss' && this.farming));
    const type = types[Math.floor(this.random() * types.length)];
    const { goal, perPlayer } = QUESTS[type];
    this.quest = { type, have: 0, goal: Math.round(goal * (perPlayer ? Math.max(1, this.players.size) ** 0.85 : 1)) };
  }

  progress(type, amount) {
    if (this.quest?.type !== type) {
      return;
    }
    this.quest.have += amount;
    if (this.quest.have >= this.quest.goal) {
      this.events.push(['quest', type]);
      for (const p of this.players.values()) {
        this.pay(p, Math.ceil(this.goldOf(this.layer) * 20 * p.stats.questGold * this.goldFactor(p)));
      }
      this.nextQuest();
    }
  }

  votesNeeded() {
    return Math.floor(this.players.size / 2) + 1;
  }

  /** Every new run has to go deeper than the one before. */
  goalLayer() {
    return PRESTIGE_LAYER + Math.min(this.runs, 400) * 10;
  }

  coresFor(layer) {
    return layer < this.goalLayer() ? 0 : Math.floor(((layer - 40) / 10) ** 1.6);
  }

  checkVotes() {
    if (this.votes.size === 0 || this.players.size === 0 || this.votes.size < this.votesNeeded()) {
      return;
    }
    const cores = this.coresFor(this.best);
    const online = new Set([...this.players.values()].map((p) => p.profile));
    for (const profile of this.profiles.values()) {
      const amount = Math.floor(cores * sumStats(profile.levels).coreGain);
      // Whoever is away finds out about it when they come back.
      profile.reborn = online.has(profile) ? 0 : (profile.reborn ?? 0) + amount;
      profile.cores += amount;
      profile.coresEarned += amount;
      profile.levels = Object.fromEntries(Object.entries(profile.levels).filter(([id]) => TREE[id].core));
      const { startGold } = sumStats(profile.levels);
      profile.gold = startGold > 0 ? 100 * 8 ** startGold : 0;
      profile.earned = profile.gold;
      profile.run = this.cleanCounters(null);
    }
    let start = 0;
    for (const p of this.players.values()) {
      this.refresh(p);
      p.combo = 0;
      start = Math.max(start, p.stats.startLayer);
    }
    this.votes.clear();
    this.runs++;
    this.layer = 1 + start;
    this.best = this.layer;
    this.farming = false;
    this.fever = 0;
    this.feverLeft = 0;
    this.events.push(['reborn', cores]);
    this.dirty = true;
    this.changed = true;
    this.startBlock();
  }
}
