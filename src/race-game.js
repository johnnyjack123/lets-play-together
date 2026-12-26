import { moveCar } from './motion.js';
import { Roster } from './roster.js';
import { buildTrack, inventTrack } from './track.js';

const LAPS = 3;
const RACES = 3;
const ROAD = 7;
const TOP_SPEED = 38;
/* Boost in seconds after a drift, by stage */
const DRIFT_BOOST = [0, 0.55, 1, 1.6];
const POINTS = [10, 8, 6, 5, 4, 3, 2, 1];
const THEMES = ['city', 'desert', 'snow', 'candy'];
const BOT_NAMES = [
  'Bleifuß-Bodo', 'Turbo-Trude', 'Kurven-Kurt', 'Lada-Lars', 'Gummi-Gundula', 'Vollgas-Vera', 'Standgas-Stan', 'TÜV-Theo',
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
const round2 = (value) => Math.round(value * 100) / 100;

/**
 * Arcade race on random circuits. Cars live in track coordinates: distance along the
 * center line, lateral offset and heading relative to the road.
 */
export class RaceGame extends Roster {
  /**
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   */
  constructor(random = Math.random) {
    super({ random, botNames: BOT_NAMES, minimum: 6 });
    /** Current phase: `wait`, `ready`, `race`, `end` or `podium`. @type {string} */
    this.phase = 'wait';
    this.phaseTime = 0;
    this.time = 0;
    this.race = 0;
    this.podium = null;
    this.theme = THEMES[0];
    this.events = [];
    this.loadTrack();
  }

  /**
   * Adds a player. During a race they join at the back of the field.
   *
   * @param {string} name - Display name.
   * @param {{bot?: boolean, token?: string}} [options] - See `Roster.createPlayer`.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  addPlayer(name, options) {
    const others = [...this.players.values()].filter((p) => !p.finished);
    const last = others.reduce((min, p) => Math.min(min, p.dist), Infinity);
    const p = this.createPlayer(name, options);
    if (p) {
      p.stats = { hits: 0, walls: 0, items: 0 };
      p.skill = 0.93 + this.random() * 0.06;
      p.line = (this.random() - 0.5) * 7;
      this.placeCar(p, last === Infinity ? -4 : last - 8, this.random() < 0.5 ? -3 : 3);
    }
    return p;
  }

  /**
   * Removes a player; the cup resets when the last human leaves.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    if (this.deletePlayer(id)) {
      this.phase = 'wait';
      this.race = 0;
      if (this.podium) {
        this.podium = null;
        this.savedScores.clear();
      }
    }
  }

  /**
   * Uses the collected item.
   *
   * @param {number} id - Player id.
   * @param {unknown} on - `true` when the button is pressed, releases are ignored.
   */
  action(id, on) {
    const p = this.players.get(id);
    if (!p || on !== true || !p.item || p.spin > 0 || p.finished || this.phase !== 'race') {
      return;
    }
    const type = p.item;
    p.item = '';
    p.stats.items++;
    this.events.push(['use', p.id, type]);
    if (type === 'turbo') {
      p.boost = 1.8;
    } else if (type === 'shield') {
      p.shield = 9;
    } else if (type === 'oil') {
      this.oils.push({ id: this.nextId++, owner: p.id, dist: p.dist - 4.5, d: p.d, age: 0 });
    } else if (type === 'rocket') {
      const ahead = this.standings().filter((o) => o.dist > p.dist && !o.finished).pop();
      this.rockets.push({ id: this.nextId++, owner: p.id, target: ahead?.id ?? 0, dist: p.dist + 4, d: p.d, age: 0 });
    } else if (type === 'bolt') {
      for (const other of this.players.values()) {
        if (other !== p && other.dist > p.dist && !other.finished) {
          if (other.shield > 0) {
            other.shield = 0;
          } else {
            other.small = 3.5;
          }
        }
      }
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
    if (this.phase === 'wait') {
      this.startRace();
    } else if (this.phase === 'ready' && this.phaseTime <= 0) {
      this.phase = 'race';
      this.phaseTime = 240;
    } else if (this.phase === 'race') {
      const waiting = [...this.players.values()].some((p) => !p.bot && !p.finished);
      if (!waiting || this.phaseTime <= 0) {
        this.finishRace();
      }
    } else if (this.phase === 'end' && this.phaseTime <= 0) {
      if (this.race >= RACES) {
        this.finishCup();
      } else {
        this.startRace();
      }
    } else if (this.phase === 'podium' && this.phaseTime <= 0) {
      this.race = 0;
      this.podium = null;
      this.savedScores.clear();
      for (const p of this.players.values()) {
        p.score = 0;
        p.stats = { hits: 0, walls: 0, items: 0 };
      }
      this.startRace();
    }
    if (this.phase !== 'race' && this.phase !== 'end') {
      return;
    }
    const order = this.standings();
    order.forEach((p, i) => {
      p.place = i + 1;
    });
    for (const p of order) {
      this.drive(p, order, dt);
    }
    this.collideCars(order);
    this.stepObjects(dt);
  }

  /**
   * Rarely changing state: roster, circuit and podium.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info',
      bots: this.botsEnabled,
      race: this.race,
      races: RACES,
      laps: LAPS,
      theme: this.theme,
      track: this.control,
      boxes: this.boxes.map((b) => [b.dist, b.d]),
      pads: this.pads.map((b) => [b.dist, b.d]),
      result: this.result,
      podium: this.podium,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, score: p.score })),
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
      pt: round2(this.phaseTime),
      p: [...this.players.values()].map((p) => [
        p.id, round2(p.dist), round2(p.d), round2(p.psi), round2(p.v),
        (p.boost > 0 ? 1 : 0) | (p.brake ? 2 : 0) | (Math.abs(p.d) > ROAD ? 4 : 0) | (p.shield > 0 ? 8 : 0) |
          (p.small > 0 ? 16 : 0) | (p.finished ? 32 : 0) | (p.draft ? 64 : 0),
        p.item, round2(p.spin), p.place, round2(p.top), p.drift * (1 + (p.charge > 2.3 ? 3 : p.charge > 1.4 ? 2 : p.charge > 0.65 ? 1 : 0)),
      ]),
      x: this.boxes.flatMap((b, i) => (b.away > 0 ? [i] : [])),
      o: this.oils.map((o) => [o.id, round2(o.dist), round2(o.d)]),
      k: this.rockets.map((r) => [r.id, round2(r.dist), round2(r.d)]),
      e: events,
    };
  }

  loadTrack() {
    this.control = inventTrack(this.random);
    this.track = buildTrack(this.control);
    this.boxes = [];
    this.pads = [];
    this.oils = [];
    this.rockets = [];
    const { length } = this.track;
    for (const part of [0.17, 0.42, 0.67, 0.9]) {
      for (const d of [-4.5, -1.5, 1.5, 4.5]) {
        this.boxes.push({ dist: Math.round(length * part), d, away: 0 });
      }
    }
    for (const part of [0.3, 0.55, 0.8]) {
      this.pads.push({ dist: Math.round(length * part), d: Math.round((this.random() - 0.5) * 8) });
    }
    this.result = [];
  }

  startRace() {
    this.syncBots((name) => this.addPlayer(name, { bot: true }));
    this.race++;
    this.theme = THEMES[(THEMES.indexOf(this.theme) + 1 + Math.floor(this.random() * 3)) % THEMES.length];
    this.loadTrack();
    this.phase = 'ready';
    this.phaseTime = 5;
    this.dirty = true;
    // The leader of the cup starts at the back.
    const grid = [...this.players.values()].sort((a, b) => a.score - b.score || this.random() - 0.5);
    grid.forEach((p, i) => {
      this.placeCar(p, -5 - i * 4, i % 2 === 0 ? -3 : 3);
      p.place = i + 1;
    });
  }

  placeCar(p, dist, d) {
    Object.assign(p, {
      dist, d, psi: 0, v: 0, push: 0, place: this.players.size, item: '', itemTimer: 0, brake: false, draft: false,
      top: TOP_SPEED, boost: 0, shield: 0, small: 0, spin: 0, safe: 0, wallTimer: 0, finished: 0, lap: 0, drift: 0, charge: 0, release: 0,
    });
  }

  finishRace() {
    this.phase = 'end';
    this.phaseTime = 7;
    this.result = this.standings().map((p, i) => {
      const points = POINTS[i] ?? 0;
      p.score += points;
      return { id: p.id, points };
    });
    this.dirty = true;
  }

  finishCup() {
    this.phase = 'podium';
    this.phaseTime = 12;
    this.podium = {
      ranking: this.ranking(({ stats }) => `${stats.hits} ${stats.hits === 1 ? 'Abschuss' : 'Abschüsse'}, ${stats.items} Items, ${stats.walls} Mal Leitplanke`),
      awards: [
        ...this.award('hits', (name, n) => `Verkehrsrowdy: ${name} (${n} Abschüsse)`),
        ...this.award('walls', (name, n) => `Leitplanken-Poet: ${name} (${n} Mal gestreichelt)`),
        ...this.award('items', (name, n) => `Knöpfchendrücker: ${name} (${n} Items)`),
      ],
    };
    this.dirty = true;
  }

  standings() {
    return [...this.players.values()].sort((a, b) => {
      if (a.finished || b.finished) {
        return (a.finished || Infinity) - (b.finished || Infinity);
      }
      return b.dist - a.dist;
    });
  }

  /** Signed distance along the track, ignoring how many laps are between both. */
  gap(a, b) {
    const { length } = this.track;
    const raw = (((a - b) % length) + length) % length;
    return raw > length / 2 ? raw - length : raw;
  }

  drive(p, order, dt) {
    for (const key of ['boost', 'shield', 'small', 'spin', 'safe', 'wallTimer']) {
      p[key] = Math.max(0, p[key] - dt);
    }
    const road = this.track.at(p.dist);
    let steer = p.ix;
    p.brake = p.iy > 0.5;
    if (p.bot || p.finished) {
      steer = this.autopilot(p, dt);
    }
    p.draft = false;
    for (const other of order) {
      const ahead = this.gap(other.dist, p.dist);
      if (other !== p && ahead > 4 && ahead < 16 && Math.abs(other.d - p.d) < 1.8) {
        p.draft = true;
      }
    }
    // Slower cars get a little help, so the field stays together.
    const leader = order[0].finished ? p.dist : order[0].dist;
    let top = TOP_SPEED * (1 + clamp((leader - p.dist) / 900, 0, 0.12));
    top *= (p.bot ? p.skill + [-0.13, 0, 0.055, 0.11][this.difficulty] : 1) * (p.draft ? 1.07 : 1) * (p.small > 0 ? 0.65 : 1);
    if (Math.abs(p.d) > ROAD && p.boost <= 0) {
      top *= 0.66;
    }
    if (p.boost > 0) {
      top *= 1.4;
    }
    if (p.finished) {
      top = 20;
    }
    p.top = top;
    const impact = moveCar(p, road, steer, top, dt);
    if (p.release && this.phase === 'race') {
      p.boost = Math.max(p.boost, DRIFT_BOOST[p.release]);
      this.events.push(['mini', p.id, p.release]);
    }
    if (impact > 4 && p.wallTimer <= 0) {
      p.wallTimer = 0.4;
      p.stats.walls++;
      this.events.push(['wall', p.id]);
    }
    const lap = Math.floor(p.dist / this.track.length);
    if (lap > p.lap && !p.finished && this.phase === 'race') {
      p.lap = lap;
      if (lap >= LAPS) {
        p.finished = this.time;
        p.item = '';
        this.events.push(['finish', p.id, order.filter((o) => o.finished).length]);
        this.phaseTime = Math.min(this.phaseTime, 20);
      } else {
        this.events.push(['lap', p.id, lap + 1]);
      }
    }
  }

  autopilot(p, dt) {
    const here = this.track.at(p.dist);
    const ahead = this.track.at(p.dist + 8 + p.v * 0.55);
    let goal = clamp(p.line + ahead.curve * 90, -5.2, 5.2);
    for (const oil of this.oils) {
      const distance = this.gap(oil.dist, p.dist);
      if (distance > 0 && distance < 30 && Math.abs(oil.d - goal) < 2.2) {
        goal = oil.d > 0 ? oil.d - 3.5 : oil.d + 3.5;
      }
    }
    if (p.item && !p.finished) {
      p.itemTimer -= dt;
      if (p.itemTimer <= 0) {
        this.action(p.id, true);
      }
    }
    // Direction that reaches the goal and makes up for the push of the curve, see `moveCar`.
    const pushed = (curve) => curve * p.v * 0.22;
    const aim = clamp((goal - p.d) * 1.1, -8, 8) / Math.max(8, p.v) + pushed(here.curve);
    const tight = !p.finished && Math.abs(pushed(ahead.curve)) > 0.17 && p.v > 24;
    if (p.drift) {
      p.brake = !p.finished && aim * p.drift > 0.02 && Math.abs(p.d) < 9;
      return clamp((aim * p.drift - 0.34) / 0.28, -1, 1) * p.drift;
    }
    p.brake = tight && Math.sign(ahead.curve) === Math.sign(aim) && Math.abs(aim) > 0.16 && this.difficulty > 0;
    return clamp(aim / 0.5, -1, 1);
  }

  collideCars(order) {
    for (let i = 0; i < order.length; i++) {
      for (let j = i + 1; j < order.length; j++) {
        const a = order[i];
        const b = order[j];
        const ds = this.gap(a.dist, b.dist);
        const dd = a.d - b.d;
        const deep = 4 - Math.abs(ds);
        const wide = 2.1 - Math.abs(dd);
        if (deep <= 0 || wide <= 0) {
          continue;
        }
        const side = dd >= 0 ? 1 : -1;
        if (wide < deep) {
          a.d += (side * wide) / 2;
          b.d -= (side * wide) / 2;
          const power = 4 + Math.abs(a.psi * a.v - b.psi * b.v) * 0.35;
          // A shrunken car gets shoved around a lot more.
          a.push = side * power * (a.small > 0 ? 2 : 1);
          b.push = -side * power * (b.small > 0 ? 2 : 1);
        } else {
          const front = ds >= 0 ? a : b;
          const rear = front === a ? b : a;
          front.dist += deep / 2;
          rear.dist -= deep / 2;
          if (rear.v > front.v) {
            [front.v, rear.v] = [rear.v * 0.98, front.v * 0.95];
          }
        }
        if (this.time - (a.bumpAt ?? -9) > 0.35) {
          a.bumpAt = this.time;
          this.events.push(['bump', a.id, b.id]);
        }
      }
    }
  }

  hit(p, ownerId) {
    if (p.shield > 0) {
      p.shield = 0;
      p.safe = 0.8;
      this.events.push(['block', p.id]);
    } else if (p.spin <= 0 && p.safe <= 0) {
      p.spin = 1.1;
      p.safe = 2.4;
      p.boost = 0;
      const owner = this.players.get(ownerId);
      if (owner && owner !== p) {
        owner.stats.hits++;
      }
      this.events.push(['spin', p.id, ownerId]);
    }
  }

  stepObjects(dt) {
    const near = (p, thing, long, wide) =>
      Math.abs(this.gap(p.dist, thing.dist)) < long && Math.abs(p.d - thing.d) < wide;
    const cars = [...this.players.values()].filter((p) => !p.finished);
    for (const box of this.boxes) {
      box.away -= dt;
      const taker = box.away <= 0 && cars.find((p) => near(p, box, 2.6, 1.9));
      if (taker) {
        box.away = 3;
        if (!taker.item) {
          taker.item = this.drawItem(taker);
          taker.itemTimer = 1 + this.random() * 4;
          this.events.push(['item', taker.id, taker.item]);
        }
      }
    }
    for (const pad of this.pads) {
      for (const p of cars) {
        if (near(p, pad, 3, 2.4) && p.boost < 0.6) {
          p.boost = 0.9;
          this.events.push(['pad', p.id]);
        }
      }
    }
    this.oils = this.oils.filter((oil) => {
      oil.age += dt;
      const victim = cars.find((p) => near(p, oil, 2.4, 1.9) && !(p.id === oil.owner && oil.age < 1));
      if (victim) {
        this.hit(victim, oil.owner);
      }
      return !victim && oil.age < 40;
    });
    this.rockets = this.rockets.filter((rocket) => {
      rocket.age += dt;
      rocket.dist += 72 * dt;
      const target = this.players.get(rocket.target);
      if (target) {
        rocket.d += clamp(target.d - rocket.d, -9 * dt, 9 * dt);
      }
      const victim = cars.find((p) => p.id !== rocket.owner && near(p, rocket, 3, 1.8));
      if (victim) {
        this.hit(victim, rocket.owner);
      }
      return !victim && rocket.age < 6;
    });
  }

  drawItem(p) {
    const share = this.players.size > 1 ? (p.place - 1) / (this.players.size - 1) : 0.5;
    let pool = ['turbo', 'rocket', 'rocket', 'oil', 'shield'];
    if (share < 0.25) {
      pool = ['oil', 'oil', 'shield', 'turbo'];
    } else if (share > 0.7) {
      pool = ['turbo', 'turbo', 'rocket', 'rocket', 'bolt'];
    }
    return pool[Math.floor(this.random() * pool.length)];
  }
}
