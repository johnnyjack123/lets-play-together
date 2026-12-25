import { Roster } from './roster.js';
import { digFloor } from './crypt-map.js';
import { moveHero } from './motion.js';

/** Playable classes. Shared with the browser. */
export const CLASSES = {
  ritter: { icon: '🛡️', name: 'Ritter', text: 'Haut alles in der Nähe. Fähigkeit: Wirbelwind', hp: 135, speed: 212, range: 84, damage: 17, rate: 0.5, skill: 9, skillName: 'Wirbel' },
  jaeger: { icon: '🏹', name: 'Jäger', text: 'Schießt weit und schnell. Fähigkeit: Pfeilhagel', hp: 88, speed: 232, range: 330, damage: 12, rate: 0.46, skill: 8, skillName: 'Hagel' },
  magier: { icon: '🔮', name: 'Magier', text: 'Explosive Feuerbälle. Fähigkeit: Frostnova', hp: 80, speed: 218, range: 280, damage: 17, rate: 0.85, skill: 10, skillName: 'Frost' },
  heiler: { icon: '💚', name: 'Heiler', text: 'Belebt schnell wieder. Fähigkeit: Heilwelle', hp: 96, speed: 222, range: 250, damage: 11, rate: 0.52, skill: 11, skillName: 'Heilen' },
};

/** Cards for the current run: icon, name, text, maximum count. Shared with the browser. */
export const CARDS = {
  kraft: ['💪', 'Muskeln', '+18 % Schaden', 9],
  tempo: ['⚡', 'Zappelhände', '+14 % Angriffstempo', 7],
  leben: ['❤️', 'Dickes Fell', '+25 Leben', 9],
  beine: ['👟', 'Turnschuhe', '+8 % Lauftempo', 4],
  krit: ['🎯', 'Falkenblick', '+10 % kritische Treffer', 6],
  weite: ['📏', 'Lange Arme', '+15 % Reichweite', 4],
  mehr: ['✌️', 'Doppelt hält besser', '+1 Geschoss oder breiterer Hieb', 3],
  vampir: ['🧛', 'Kleiner Vampir', 'Heilt 2 Leben pro Sieg', 4],
  regen: ['🍲', 'Omas Suppe', 'Heilt 1 Leben pro Sekunde', 4],
  panzer: ['🪖', 'Topfhelm', '−10 % erlittener Schaden', 4],
  skill: ['🌀', 'Übung', 'Fähigkeit lädt 18 % schneller', 4],
  dash: ['💨', 'Rutschige Socken', 'Rolle lädt 25 % schneller', 3],
  bombe: ['💥', 'Knallerbsen', 'Besiegte Gegner explodieren', 4],
  gift: ['🧪', 'Giftige Sprüche', 'Treffer vergiften', 4],
  eis: ['❄️', 'Kalte Hände', '12 % Chance einzufrieren', 3],
  blitz: ['🌩️', 'Steckdose', '15 % Chance auf Kettenblitz', 4],
  kugel: ['🟣', 'Kreisende Kugel', 'Eine Kugel umkreist dich', 4],
  dornen: ['🌵', 'Kaktuskostüm', 'Angreifer verletzen sich selbst', 3],
};

/** Permanent upgrades bought with gold: icon, name, text, levels, price, growth. Shared with the browser. */
export const FOREVER = {
  leben: ['❤️', 'Gute Gene', '+6 % Leben', 10, 40, 1.45],
  kraft: ['💪', 'Training', '+5 % Schaden', 10, 45, 1.45],
  panzer: ['🧥', 'Dicke Jacke', '−3 % erlittener Schaden', 6, 60, 1.6],
  beine: ['👟', 'Neue Sohlen', '+2 % Lauftempo', 5, 50, 1.6],
  skill: ['📖', 'Fachbuch', 'Fähigkeit lädt 4 % schneller', 6, 60, 1.55],
  gold: ['🪙', 'Spürnase', '+10 % Gold', 5, 70, 1.7],
  start: ['🃏', 'Ass im Ärmel', '1 Karte zum Start', 3, 150, 2.4],
  wahl: ['🔍', 'Kleingedrucktes', '4 statt 3 Karten zur Auswahl', 1, 300, 1],
  leben2: ['🐈', 'Zweites Leben', 'Einmal pro Lauf von allein aufstehen', 1, 450, 1],
};

/** Peculiarities of a floor: name and text. Shared with the browser. */
export const QUIRKS = {
  '': ['', ''],
  dunkel: ['Stromausfall', 'Ihr seht kaum etwas'],
  gold: ['Goldrausch', 'Doppeltes Gold'],
  horde: ['Gedränge', 'Viel mehr, aber schwächere Gegner'],
  bumm: ['Gärgase', 'Gegner explodieren, Abstand halten'],
  glatt: ['Frisch gewischt', 'Alles ist rutschig'],
};

/* health, speed, damage, range, attack pause, radius, experience, first floor, weight */
const MONSTERS = {
  ratte: [16, 172, 6, 34, 0.8, 13, 1, 1, 10],
  schleim: [36, 92, 9, 38, 1.1, 18, 2, 1, 7],
  mini: [12, 130, 5, 30, 0.9, 11, 0.5, 99, 0],
  skelett: [24, 102, 8, 290, 1.9, 15, 2, 2, 6],
  geist: [26, 118, 10, 36, 1.2, 16, 2, 3, 5],
  pilz: [28, 140, 20, 44, 9, 16, 2, 4, 4],
  ruestung: [85, 74, 17, 52, 1.6, 21, 4, 5, 4],
};
const BOSSES = {
  koenig: [330, 122, 15, 58, 1.3, 32, 14],
  glibber: [400, 76, 15, 60, 1.6, 38, 14],
  graf: [310, 108, 12, 380, 1.9, 28, 14],
};
const HP_GROWTH = 1.32;
const DAMAGE_GROWTH = 1.19;
const RUN_PAUSE = 25;

/**
 * Cooperative dungeon crawler: random floors, automatic attacks, cards for the current run and
 * permanent upgrades between the runs.
 */
export class CryptGame extends Roster {
  /**
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   */
  constructor(saved = null, random = Math.random) {
    super({ random, botNames: ['Azubi Kevin', 'Tante Erna', 'Hausgeist'], minimum: 2 });
    /** Set when there is something new to save. @type {boolean} */
    this.changed = false;
    this.record = Number.isInteger(saved?.record) && saved.record > 0 ? saved.record : 0;
    this.profiles = new Map();
    for (const profile of Array.isArray(saved?.profiles) ? saved.profiles : []) {
      if (typeof profile?.token === 'string') {
        this.profiles.set(profile.token, {
          token: profile.token, name: String(profile.name ?? ''), gold: Number.isFinite(profile.gold) && profile.gold > 0 ? profile.gold : 0,
          kind: Object.hasOwn(CLASSES, profile.kind) ? profile.kind : 'ritter',
          forever: Object.fromEntries(Object.entries(profile.forever ?? {})
            .filter(([id, level]) => Object.hasOwn(FOREVER, id) && Number.isInteger(level) && level > 0)
            .map(([id, level]) => [id, Math.min(FOREVER[id][3], level)])),
          hero: this.cleanHero(profile.hero),
        });
      }
    }
    const run = saved?.run;
    /** Start of the deepest floor of an unfinished run, to continue later. @type {any} */
    this.checkpoint = Number.isInteger(run?.floor) && run.floor > 0 && Number.isInteger(run.level) && run.level > 0
      ? { id: String(run.id), floor: run.floor, level: run.level, xp: Number(run.xp) || 0, kills: Number(run.kills) || 0, earned: Number(run.earned) || 0 } : null;
    this.time = 0;
    this.events = [];
    this.floor = 0;
    this.summary = null;
    this.openCamp();
  }

  /**
   * Adds a player and restores their gold and permanent upgrades by token or name.
   * Progress that already belongs to an account (`user:` token) is never handed out by name.
   *
   * @param {string} name - Display name.
   * @param {{token?: string, bot?: boolean}} [options] - Permanent token of the device, or the bot flag.
   * @returns {any | null} The new player, or `null` if the game is full.
   */
  addPlayer(name, { token = '', bot = false } = {}) {
    const p = this.createPlayer(name, { bot });
    if (!p) {
      return null;
    }
    const used = new Set([...this.players.values()].map((o) => o.profile));
    let profile = bot ? null : this.profiles.get(token);
    if (!bot && (!profile || used.has(profile))) {
      profile = [...this.profiles.values()].find((o) => !used.has(o) && !o.token.startsWith('user:') && o.name.toLowerCase() === p.name.toLowerCase());
    }
    const kinds = Object.keys(CLASSES);
    profile ??= { token: token || `guest-${Date.now()}-${p.id}`, name: p.name, gold: 0, kind: kinds[Math.floor(this.random() * kinds.length)], forever: {}, hero: null };
    if (!bot) {
      if (token && profile.token !== token && !this.profiles.has(token)) {
        this.profiles.delete(profile.token);
        profile.token = token;
      }
      this.profiles.set(profile.token, profile);
      profile.name = p.name;
    }
    Object.assign(p, { profile, kind: profile.kind, cards: {}, picks: 0, offer: null, ready: bot, joined: this.time, touched: true, x: 0, y: 0, vx: 0, vy: 0, radius: 15 });
    this.outfit(p);
    if (this.phase === 'run') {
      this.equip(p);
      const friend = [...this.players.values()].find((o) => o !== p && o.hp > 0);
      Object.assign(p, friend ? { x: friend.x, y: friend.y } : this.startPoint(0));
      p.safe = 3;
      this.offerCards(p);
    }
    return p;
  }

  /**
   * Removes a player; gold and upgrades stay in the profile.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    this.changed = true;
    const p = this.players.get(id);
    if (p && this.phase === 'run' && this.humanCount() > 1) {
      this.remember(p);
    }
    if (this.deletePlayer(id)) {
      this.openCamp();
    }
  }

  /**
   * Uses the skill or the dodge roll.
   *
   * @param {number} id - Player id.
   * @param {unknown} what - `skill` or `dash`.
   */
  action(id, what) {
    const p = this.players.get(id);
    if (!p || this.phase !== 'run' || p.hp <= 0) {
      return;
    }
    if (what === 'dash' && p.dashWait <= 0) {
      const length = Math.hypot(p.ix, p.iy);
      p.dx = length > 0.1 ? p.ix / length : Math.cos(p.face);
      p.dy = length > 0.1 ? p.iy / length : Math.sin(p.face);
      p.dash = 0.17;
      p.safe = Math.max(p.safe, 0.3);
      p.dashWait = p.dashPause;
    } else if (what === 'skill' && p.skillWait <= 0) {
      this.useSkill(p);
    }
  }

  /**
   * Handles the menus: class, cards, permanent upgrades. Invalid messages are ignored.
   *
   * @param {number} id - Player id.
   * @param {any} message - Decoded message from the browser.
   */
  receive(id, message) {
    const p = this.players.get(id);
    if (!p) {
      return;
    }
    if (message.t === 'class' && typeof message.id === 'string' && Object.hasOwn(CLASSES, message.id)
      && (this.phase === 'camp' || this.time - p.joined < 25)) {
      p.kind = message.id;
      p.profile.kind = message.id;
      this.outfit(p);
      this.changed = true;
      this.dirty = true;
    } else if (message.t === 'card' && p.offer && Number.isInteger(message.n) && p.offer[message.n]) {
      this.takeCard(p, p.offer[message.n]);
    } else if (message.t === 'forever' && this.phase === 'camp' && typeof message.id === 'string' && Object.hasOwn(FOREVER, message.id)) {
      const [, , , levels, price, growth] = FOREVER[message.id];
      const level = p.profile.forever[message.id] ?? 0;
      const cost = Math.round(price * growth ** level);
      if (level < levels && cost <= p.profile.gold) {
        p.profile.gold -= cost;
        p.profile.forever[message.id] = level + 1;
        this.outfit(p);
        this.changed = true;
      }
    } else if (message.t === 'fresh' && this.phase === 'camp' && this.checkpoint) {
      this.checkpoint = null;
      this.changed = true;
      this.dirty = true;
    } else if (message.t === 'ready' && this.phase === 'camp') {
      p.ready = !p.ready;
      this.dirty = true;
    }
  }

  /**
   * Advances the dungeon.
   *
   * @param {number} dt - Time step in seconds.
   */
  step(dt) {
    if (this.humanCount() === 0) {
      return;
    }
    this.time += dt;
    this.syncBots((name) => this.addPlayer(name, { bot: true }));
    if (this.phase === 'camp') {
      const humans = [...this.players.values()].filter((p) => !p.bot);
      if (humans.some((p) => p.ready)) {
        this.wait -= dt;
      } else {
        this.wait = RUN_PAUSE;
      }
      if (humans.every((p) => p.ready) || this.wait <= 0) {
        this.startRun();
      }
      return;
    }
    this.flowWait -= dt;
    if (this.flowWait <= 0) {
      this.flowWait = 0.25;
      this.flow = this.flood([...this.players.values()].filter((p) => p.hp > 0));
    }
    for (const p of this.players.values()) {
      this.stepHero(p, dt);
    }
    this.wakeRooms();
    for (const m of [...this.monsters]) {
      if (m.awake && m.hp > 0) {
        this.stepMonster(m, dt);
      }
    }
    this.stepShots(dt);
    this.stepZones(dt);
    this.stepLoot();
    this.monsters = this.monsters.filter((m) => m.hp > 0);
    this.stepExit(dt);
  }

  /**
   * Rarely changing state.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info', bots: this.botsEnabled, phase: this.phase, record: this.record, summary: this.summary, resume: this.checkpoint?.floor ?? 0,
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, score: 0, kind: p.kind, ready: p.ready })),
    };
  }

  /**
   * Map of the current floor for clients that just arrived.
   *
   * @returns {object} JSON-serializable message.
   */
  sync() {
    return { t: 'map', floor: this.floor, quirk: this.quirk ?? '', map: this.map ?? null };
  }

  /**
   * State for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const r = Math.round;
    const message = { t: 's', n: r(this.time * 1000), ph: this.phase, wait: r(this.wait), e: this.events };
    this.events = [];
    if (this.freshMap) {
      message.map = this.sync();
      this.freshMap = false;
    }
    if (this.phase === 'run') {
      const heroes = [...this.players.values()];
      const near = (m) => heroes.some((p) => Math.abs(p.x - m.x) < 760 && Math.abs(p.y - m.y) < 760);
      Object.assign(message, {
        f: this.floor, l: this.level, xp: Math.min(1, r((this.xp / this.xpNeeded()) * 100) / 100), open: this.exitOpen ? 1 : 0, seen: this.seen,
        p: heroes.map((p) => [
          p.id, r(p.x * 10) / 10, r(p.y * 10) / 10, r(p.vx), r(p.vy), Math.ceil(p.hp), p.max,
          (p.spin > 0 ? 1 : 0) | (p.dash > 0 ? 2 : 0) | (p.safe > 0 ? 4 : 0), r(p.face * 100) / 100,
          r((Math.max(0, p.skillWait) / p.skillPause) * 100) / 100, r((Math.max(0, p.dashWait) / p.dashPause) * 100) / 100, r(p.revive * 100) / 100, p.cards.kugel ?? 0,
        ]),
        m: this.monsters.filter(near).map((m) => [
          m.id, m.type, r(m.x), r(m.y), r((m.hp / m.max) * 100) / 100,
          (m.awake ? 1 : 0) | (m.windup > 0 ? 2 : 0) | (m.frozen > 0 ? 4 : 0) | (m.poison > 0 ? 8 : 0) | (m.elite ? 16 : 0),
        ]),
        o: this.loot.map((o) => [o.id, o.kind, r(o.x), r(o.y)]),
      });
    }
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
    return {
      t: 'me', gold: Math.floor(p.profile.gold), forever: p.profile.forever, cards: p.cards, offer: p.offer, picks: p.picks,
      speed: p.speed, range: p.range, kind: p.kind, dashPause: p.dashPause,
    };
  }

  /**
   * Gold and permanent upgrades for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    return { record: this.record, run: this.checkpoint, profiles: [...this.profiles.values()] };
  }

  /* ---------- Run and floors ---------- */

  openCamp() {
    this.phase = 'camp';
    this.wait = RUN_PAUSE;
    this.floor = 0;
    this.monsters = [];
    this.shots = [];
    this.zones = [];
    this.loot = [];
    for (const p of this.players.values()) {
      p.ready = p.bot;
      p.cards = {};
      p.picks = 0;
      p.offer = null;
      p.touched = true;
    }
    this.dirty = true;
  }

  startRun() {
    this.phase = 'run';
    const from = this.checkpoint ?? { id: `${Date.now()}`, floor: 1, level: 1, xp: 0, kills: 0, earned: 0 };
    this.runId = from.id;
    this.level = from.level;
    this.xp = from.xp;
    this.floor = from.floor - 1;
    this.kills = from.kills;
    this.earned = from.earned;
    for (const p of this.players.values()) {
      this.equip(p);
      p.hp = p.max;
      this.offerCards(p);
    }
    this.nextFloor();
    this.dirty = true;
  }

  nextFloor() {
    this.floor++;
    if (this.floor > this.record) {
      this.record = this.floor;
      this.changed = true;
    }
    const quirks = Object.keys(QUIRKS).filter(Boolean);
    this.quirk = this.floor > 1 && this.random() < 0.6 ? quirks[Math.floor(this.random() * quirks.length)] : '';
    this.map = digFloor(this.floor, this.random);
    this.map.slip = this.quirk === 'glatt';
    this.seen = [0];
    this.monsters = [];
    this.shots = [];
    this.zones = [];
    this.loot = [];
    this.flowWait = 0;
    this.exitOpen = false;
    this.exitHold = 0;
    let index = 0;
    for (const p of this.players.values()) {
      Object.assign(p, this.startPoint(index++), { vx: 0, vy: 0, dash: 0, safe: 2, revive: 0, spin: 0 });
      p.hp = p.hp <= 0 ? p.max * 0.5 : Math.min(p.max, p.hp + p.max * 0.25);
    }
    this.map.rooms.forEach((room, i) => this.furnish(room, i));
    this.events.push(['floor', this.floor, this.quirk]);
    this.freshMap = true;
    this.checkpoint = { id: this.runId, floor: this.floor, level: this.level, xp: this.xp, kills: this.kills, earned: this.earned };
    for (const p of this.players.values()) {
      this.remember(p);
    }
    this.changed = true;
  }

  /** Keeps the cards of a hero in the profile, so that they are still there after a break. */
  remember(p) {
    p.profile.hero = { run: this.runId, level: this.level, cards: { ...p.cards }, picks: p.picks, spare: p.spare };
  }

  /** Gives a hero the cards from earlier in this run; newcomers catch up with most of what the others have. */
  equip(p) {
    const { hero } = p.profile;
    const known = hero?.run === this.runId;
    p.cards = known ? { ...hero.cards } : {};
    p.offer = null;
    p.picks = known ? hero.picks + Math.max(0, this.level - hero.level) : Math.floor((this.level - 1) * 0.8) + (p.profile.forever.start ?? 0);
    p.spare = known ? hero.spare : p.profile.forever.leben2 ?? 0;
    this.outfit(p);
  }

  cleanHero(hero) {
    const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
    return hero && typeof hero === 'object' ? {
      run: String(hero.run), level: count(hero.level), picks: count(hero.picks), spare: count(hero.spare),
      cards: Object.fromEntries(Object.entries(hero.cards ?? {}).filter(([id, n]) => Object.hasOwn(CARDS, id) && count(n)).map(([id, n]) => [id, Math.min(CARDS[id][3], n)])),
    } : null;
  }

  startPoint(index) {
    const [x, y] = this.middle(this.map.rooms[0]);
    return { x: x + Math.cos(index * 2.4) * (index ? 44 : 0), y: y + Math.sin(index * 2.4) * (index ? 44 : 0) };
  }

  middle(room) {
    return [(room.x + room.w / 2) * this.map.tile, (room.y + room.h / 2) * this.map.tile];
  }

  furnish(room, index) {
    const [x, y] = this.middle(room);
    const crowd = this.players.size;
    if (room.kind === 'start') {
      return;
    }
    if (room.kind === 'chest' || room.kind === 'well') {
      this.loot.push({ id: this.nextId++, kind: room.kind, x, y });
    }
    if (room.kind === 'exit') {
      const names = Object.keys(BOSSES);
      const type = names[(this.floor - 1) % names.length];
      const boss = this.spawn(type, x, y, index);
      if (this.floor % 3 !== 0) {
        // The guard of a normal floor is a lighter version of the real boss.
        boss.max *= 0.55;
        boss.hp = boss.max;
      }
      return;
    }
    if (room.kind === 'elite') {
      const elite = this.spawn(this.floor > 4 ? 'ruestung' : 'schleim', x, y, index);
      elite.elite = true;
      elite.max *= 4;
      elite.hp = elite.max;
      elite.radius *= 1.5;
      elite.damage *= 1.4;
      elite.xp = 8;
    }
    const share = { chest: 0.7, well: 0.5, elite: 0.5 }[room.kind] ?? 1;
    const count = Math.round((3.2 + this.floor * 0.5 + crowd * 1.5) * share * (this.quirk === 'horde' ? 1.9 : 1));
    const open = Object.entries(MONSTERS).filter(([, m]) => m[7] <= this.floor);
    for (let i = 0; i < Math.min(count, 26); i++) {
      let rest = this.random() * open.reduce((sum, [, m]) => sum + m[8], 0);
      const [type] = open.find(([, m]) => (rest -= m[8]) < 0) ?? open[0];
      this.spawn(type, (room.x + 1 + this.random() * (room.w - 2)) * this.map.tile, (room.y + 1 + this.random() * (room.h - 2)) * this.map.tile, index);
    }
  }

  spawn(type, x, y, room) {
    const [hp, speed, damage, range, pause, radius, xp] = MONSTERS[type] ?? BOSSES[type];
    const boss = Object.hasOwn(BOSSES, type);
    const others = this.players.size - 1;
    const crowd = boss ? 1 + 0.75 * others : 1 + 0.46 * others;
    const max = hp * HP_GROWTH ** (this.floor - 1) * crowd * (this.quirk === 'horde' && !boss ? 0.6 : 1);
    const m = {
      id: this.nextId++, type, x, y, vx: 0, vy: 0, hp: max, max, speed: speed * (0.92 + this.random() * 0.16), damage: damage * 1.25 * (1 + others * 0.13) * DAMAGE_GROWTH ** (this.floor - 1),
      range, pause, wait: 0.5 + this.random() * 0.8, radius, xp, room, boss, awake: false, windup: 0, frozen: 0, poison: 0, poisonBy: null, dash: 0, mode: 0, special: 3,
    };
    // Never start inside a pillar.
    if (this.solid(x, y)) {
      const [cx, cy] = this.middle(this.map.rooms[room]);
      m.x = cx + (this.random() - 0.5) * 60;
      m.y = cy + (this.random() - 0.5) * 60;
    }
    this.monsters.push(m);
    return m;
  }

  solid(x, y) {
    return this.map.cells[Math.floor(y / this.map.tile) * this.map.w + Math.floor(x / this.map.tile)] !== '.';
  }

  wakeRooms() {
    const { tile, rooms } = this.map;
    for (const p of this.players.values()) {
      const index = rooms.findIndex((r) => p.x > r.x * tile && p.x < (r.x + r.w) * tile && p.y > r.y * tile && p.y < (r.y + r.h) * tile);
      if (index >= 0 && !this.seen.includes(index)) {
        this.seen.push(index);
      }
      if (index > 0 && p.hp > 0) {
        for (const m of this.monsters) {
          if (m.room === index && !m.awake) {
            m.awake = true;
            if (m.boss) {
              this.events.push(['boss', m.type]);
            }
          }
        }
      }
    }
  }

  /** Distance of every tile to the nearest goal, so that everybody finds the way around corners. */
  flood(goals) {
    const { w, tile, cells } = this.map;
    const distance = new Int16Array(cells.length).fill(-1);
    const queue = [];
    for (const goal of goals) {
      const cell = Math.floor(goal.y / tile) * w + Math.floor(goal.x / tile);
      if (cells[cell] === '.' && distance[cell] < 0) {
        distance[cell] = 0;
        queue.push(cell);
      }
    }
    for (const cell of queue) {
      for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
        if (cells[next] === '.' && distance[next] < 0) {
          distance[next] = distance[cell] + 1;
          queue.push(next);
        }
      }
    }
    return distance;
  }

  /** Direction from a position down the distance field. */
  downhill(field, x, y) {
    const { w, tile } = this.map;
    const cx = Math.floor(x / tile);
    const cy = Math.floor(y / tile);
    let best = field[cy * w + cx];
    let to = null;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const value = field[(cy + dy) * w + cx + dx];
      if (value >= 0 && (best < 0 || value < best)) {
        best = value;
        to = [(cx + dx + 0.5) * tile - x, (cy + dy + 0.5) * tile - y];
      }
    }
    return to;
  }

  sees(a, b) {
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    const steps = Math.ceil(length / 20);
    for (let i = 1; i < steps; i++) {
      if (this.solid(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) {
        return false;
      }
    }
    return true;
  }

  stepExit(dt) {
    const alive = [...this.players.values()].filter((p) => p.hp > 0);
    if (alive.length === 0) {
      this.endRun();
      return;
    }
    if (!this.exitOpen && !this.monsters.some((m) => m.boss)) {
      this.exitOpen = true;
      this.events.push(['open']);
    }
    if (this.exitOpen) {
      const [x, y] = this.middle(this.map.rooms.find((room) => room.kind === 'exit'));
      const humans = alive.filter((p) => !p.bot);
      const there = (humans.length > 0 ? humans : alive).every((p) => Math.hypot(p.x - x, p.y - y) < 80);
      this.exitHold = there ? this.exitHold + dt : 0;
      if (this.exitHold > 1) {
        this.nextFloor();
      }
    }
  }

  endRun() {
    this.checkpoint = null;
    const bonus = this.floor * 10;
    for (const p of this.players.values()) {
      p.profile.gold += bonus;
    }
    this.summary = { floor: this.floor, kills: this.kills, gold: Math.round(this.earned) + bonus, level: this.level };
    this.events.push(['lost', this.floor]);
    this.changed = true;
    this.openCamp();
  }

  /* ---------- Heroes ---------- */

  outfit(p) {
    const base = CLASSES[p.kind];
    const card = (id) => p.cards[id] ?? 0;
    const ever = (id) => p.profile.forever[id] ?? 0;
    const before = p.max ?? 0;
    p.max = Math.round((base.hp + card('leben') * 25) * (1 + ever('leben') * 0.06));
    p.hp = p.hp === undefined ? p.max : p.hp > 0 ? Math.max(1, Math.min(p.max, p.hp + Math.max(0, p.max - before))) : p.hp;
    p.damage = base.damage * (1 + card('kraft') * 0.18) * (1 + ever('kraft') * 0.05);
    p.rate = base.rate / (1 + card('tempo') * 0.14);
    p.speed = Math.round(base.speed * (1 + card('beine') * 0.08) * (1 + ever('beine') * 0.02));
    p.range = Math.round(base.range * (1 + card('weite') * 0.15));
    p.armor = (1 - card('panzer') * 0.1) * (1 - ever('panzer') * 0.03);
    p.skillPause = base.skill * 0.82 ** card('skill') * 0.96 ** ever('skill');
    p.dashPause = 2.6 * 0.75 ** card('dash');
    for (const [key, value] of Object.entries({ wait: 0, skillWait: 0, dashWait: 0, dash: 0, dx: 1, dy: 0, face: 0, safe: 0, spin: 0, revive: 0, orbit: 0, spare: 0 })) {
      p[key] ??= value;
    }
    p.touched = true;
  }

  offerCards(p) {
    if (p.offer || p.picks <= 0) {
      return;
    }
    const open = Object.keys(CARDS).filter((id) => (p.cards[id] ?? 0) < CARDS[id][3]);
    p.offer = [];
    while (p.offer.length < 3 + (p.profile.forever.wahl ?? 0) && open.length > 0) {
      p.offer.push(open.splice(Math.floor(this.random() * open.length), 1)[0]);
    }
    p.touched = true;
  }

  takeCard(p, id) {
    p.cards[id] = (p.cards[id] ?? 0) + 1;
    p.picks--;
    p.offer = null;
    this.outfit(p);
    this.offerCards(p);
  }

  stepHero(p, dt) {
    if (p.hp <= 0) {
      p.vx = 0;
      p.vy = 0;
      const helpers = [...this.players.values()].filter((o) => o.hp > 0 && Math.hypot(o.x - p.x, o.y - p.y) < 70);
      const speed = helpers.reduce((sum, o) => sum + (o.kind === 'heiler' ? 0.9 : 0.4), 0);
      p.revive = Math.max(0, p.revive + (speed > 0 ? speed : -0.15) * dt);
      if (p.revive >= 1 || p.spare > 0) {
        if (p.revive < 1) {
          p.spare--;
        }
        p.revive = 0;
        p.hp = p.max * 0.45;
        p.safe = 2;
        this.events.push(['up', p.id]);
      }
      return;
    }
    if (p.bot) {
      this.think(p, dt);
    }
    p.wait -= dt;
    p.skillWait -= dt;
    p.dashWait -= dt;
    p.safe = Math.max(0, p.safe - dt);
    p.hp = Math.min(p.max, p.hp + (p.cards.regen ?? 0) * dt);
    const length = Math.hypot(p.ix, p.iy);
    moveHero(p, length > 1 ? [p.ix / length, p.iy / length] : [p.ix, p.iy], this.map, dt);

    if (p.spin > 0) {
      p.spin -= dt;
      p.spinHit = (p.spinHit ?? 0) - dt;
      if (p.spinHit <= 0) {
        p.spinHit = 0.22;
        this.blast(p, p.x, p.y, 105, p.damage * 0.85);
      }
    }
    const orbs = p.cards.kugel ?? 0;
    if (orbs > 0) {
      p.orbit -= dt;
      if (p.orbit <= 0) {
        p.orbit = 0.3;
        for (let i = 0; i < orbs; i++) {
          const angle = this.time * 3.2 + (i * Math.PI * 2) / orbs;
          this.blast(p, p.x + Math.cos(angle) * 74, p.y + Math.sin(angle) * 74, 26, p.damage * 0.5);
        }
      }
    }
    const target = this.nearestMonster(p, p.range);
    if (target) {
      p.face = Math.atan2(target.y - p.y, target.x - p.x);
      if (p.wait <= 0) {
        p.wait = p.rate;
        this.attack(p);
      }
    } else if (length > 0.1) {
      p.face = Math.atan2(p.iy, p.ix);
    }
  }

  nearestMonster(p, range) {
    let best = null;
    let nearest = range;
    for (const m of this.monsters) {
      const distance = Math.hypot(m.x - p.x, m.y - p.y) - m.radius;
      if (m.hp > 0 && distance < nearest && this.sees(p, m)) {
        nearest = distance;
        best = m;
      }
    }
    return best;
  }

  attack(p) {
    const more = p.cards.mehr ?? 0;
    if (p.kind === 'ritter') {
      this.events.push(['slash', p.id, Math.round(p.face * 100) / 100, p.range]);
      const width = 1.05 + more * 0.5;
      for (const m of this.monsters) {
        const angle = Math.atan2(m.y - p.y, m.x - p.x) - p.face;
        if (Math.hypot(m.x - p.x, m.y - p.y) - m.radius < p.range && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < width && this.sees(p, m)) {
          this.strike(p, m, p.damage * (1 + more * 0.12));
        }
      }
      return;
    }
    for (let i = 0; i <= more; i++) {
      const spread = (i - more / 2) * 0.17;
      this.shoot(p, p.face + spread, { jaeger: 640, magier: 400, heiler: 470 }[p.kind], p.damage * (more ? 0.78 : 1), p.kind === 'magier' ? 62 : 0);
    }
  }

  shoot(owner, angle, speed, damage, splash = 0, foe = false) {
    const shot = {
      id: this.nextId++, owner, x: owner.x + Math.cos(angle) * 16, y: owner.y + Math.sin(angle) * 16, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      damage, splash, foe, life: foe ? 2.6 : (owner.range * 1.25) / speed,
    };
    this.shots.push(shot);
    this.events.push(['shot', shot.id, Math.round(shot.x), Math.round(shot.y), Math.round(shot.vx), Math.round(shot.vy), foe ? 'foe' : owner.kind, Math.round(shot.life * 100) / 100]);
  }

  useSkill(p) {
    p.skillWait = p.skillPause;
    this.events.push(['skill', p.id, p.kind, Math.round(p.x), Math.round(p.y)]);
    if (p.kind === 'ritter') {
      p.spin = 1.7;
      p.safe = Math.max(p.safe, 0.5);
    } else if (p.kind === 'jaeger') {
      for (let i = 0; i < 16; i++) {
        this.shoot(p, p.face + (i / 16) * Math.PI * 2, 600, p.damage * 1.5);
      }
    } else if (p.kind === 'magier') {
      for (const m of this.monsters) {
        if (Math.hypot(m.x - p.x, m.y - p.y) < 240) {
          m.frozen = m.boss ? 0.8 : 2.6;
          m.awake = true;
          this.strike(p, m, p.damage * 1.6);
        }
      }
    } else {
      for (const o of this.players.values()) {
        if (Math.hypot(o.x - p.x, o.y - p.y) < 300) {
          if (o.hp > 0) {
            o.hp = Math.min(o.max, o.hp + 22 + o.max * 0.18);
          } else {
            o.revive += 0.5;
          }
        }
      }
      this.blast(p, p.x, p.y, 170, p.damage * 1.6);
    }
  }

  blast(p, x, y, radius, damage) {
    for (const m of this.monsters) {
      if (m.hp > 0 && Math.hypot(m.x - x, m.y - y) < radius + m.radius) {
        this.strike(p, m, damage, true);
      }
    }
  }

  strike(p, m, damage, plain = false) {
    if (m.hp <= 0) {
      return;
    }
    const card = (id) => p.cards[id] ?? 0;
    const crit = this.random() < 0.05 + card('krit') * 0.1;
    const value = damage * (crit ? 2.2 : 1) * (0.9 + this.random() * 0.2);
    m.hp -= value;
    m.awake = true;
    this.events.push(['hit', Math.round(m.x), Math.round(m.y), Math.round(value), crit ? 1 : 0, p.id]);
    if (card('gift')) {
      m.poison = 3;
      m.poisonPower = p.damage * 0.12 * card('gift');
      m.poisonBy = p;
    }
    if (!plain) {
      if (this.random() < card('eis') * 0.12) {
        m.frozen = m.boss ? 0.4 : 1.3;
      }
      if (this.random() < card('blitz') * 0.15) {
        const near = this.monsters.filter((o) => o !== m && o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < 190).slice(0, 3);
        this.events.push(['bolt', [m, ...near].map((o) => [Math.round(o.x), Math.round(o.y)])]);
        near.forEach((o) => this.strike(p, o, damage * 0.7, true));
      }
      const push = m.boss || m.elite ? 0 : 90;
      const length = Math.hypot(m.x - p.x, m.y - p.y) || 1;
      m.vx += ((m.x - p.x) / length) * push;
      m.vy += ((m.y - p.y) / length) * push;
    }
    if (m.hp <= 0) {
      this.kill(p, m);
    }
  }

  kill(p, m) {
    this.kills++;
    this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
    p.hp = Math.min(p.max, p.hp + (p.cards.vampir ?? 0) * 2);
    // Everybody gets the same gold and experience; crowds meet more monsters, so shares are smaller.
    const crowd = 1 + (this.players.size - 1) * 0.42;
    const gold = (m.boss ? 14 : m.xp * 0.8) * (1 + this.floor * 0.12) * (this.quirk === 'gold' ? 2 : 1) / (m.boss ? 1 : crowd);
    this.earn(gold);
    this.xp += m.xp / (m.boss ? 1 : crowd);
    while (this.xp >= this.xpNeeded()) {
      this.xp -= this.xpNeeded();
      this.level++;
      this.giveCards();
      this.events.push(['level', this.level]);
    }
    if (m.type === 'schleim') {
      for (let i = 0; i < 2; i++) {
        const mini = this.spawn('mini', m.x + (i ? 14 : -14), m.y, m.room);
        mini.awake = true;
      }
    }
    if (this.quirk === 'bumm' && !m.boss) {
      this.zone(m.x, m.y, 70, 0.7, m.damage);
    }
    if (p.cards.bombe) {
      this.events.push(['boom', Math.round(m.x), Math.round(m.y), 78]);
      const others = this.monsters.filter((o) => o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < 78 + o.radius);
      others.forEach((o) => {
        o.hp -= p.damage * 0.35 * p.cards.bombe;
        if (o.hp <= 0) {
          // One explosion does not trigger the next one, otherwise a single hit would clear the room.
          this.kill({ ...p, cards: {} }, o);
        }
      });
    }
    if (m.boss || m.elite || this.random() < 0.07) {
      this.loot.push({ id: this.nextId++, kind: 'heart', x: m.x, y: m.y });
    }
  }

  earn(amount) {
    this.earned += amount;
    for (const p of this.players.values()) {
      p.profile.gold += amount * (1 + (p.profile.forever.gold ?? 0) * 0.1);
      p.touched = true;
    }
    this.changed = true;
  }

  giveCards() {
    for (const p of this.players.values()) {
      p.picks++;
      this.offerCards(p);
      p.touched = true;
    }
  }

  xpNeeded() {
    return 6 + this.level * 3;
  }

  hurt(p, amount, by = null) {
    if (p.hp <= 0 || p.safe > 0) {
      return;
    }
    const value = amount * p.armor * (p.spin > 0 ? 0.5 : 1);
    p.hp -= value;
    this.events.push(['ouch', p.id, Math.round(value)]);
    if (by && p.cards.dornen) {
      this.strike(p, by, p.damage * 0.8 * p.cards.dornen, true);
    }
    if (p.hp <= 0) {
      p.hp = 0;
      p.revive = 0;
      p.spin = 0;
      this.events.push(['down', p.id]);
    }
  }

  /* ---------- Monsters ---------- */

  stepMonster(m, dt) {
    if (m.poison > 0) {
      m.poison -= dt;
      m.hp -= m.poisonPower * dt * 2;
      if (m.hp <= 0) {
        this.kill(m.poisonBy, m);
        return;
      }
    }
    if (m.frozen > 0) {
      m.frozen -= dt;
      return;
    }
    let target = null;
    let distance = Infinity;
    for (const p of this.players.values()) {
      const d = Math.hypot(p.x - m.x, p.y - m.y);
      if (p.hp > 0 && d < distance) {
        distance = d;
        target = p;
      }
    }
    if (!target) {
      return;
    }
    m.wait -= dt;
    const visible = m.type === 'geist' || this.sees(m, target);
    if (m.boss) {
      this.stepBoss(m, target, dt);
    }
    if (m.windup > 0) {
      m.windup -= dt;
      if (m.windup <= 0) {
        this.bite(m, target, distance);
      }
      return;
    }
    if (m.dash <= 0 && visible && m.wait <= 0 && distance < m.range + target.radius) {
      m.windup = m.type === 'pilz' ? 0.6 : m.boss ? 0.5 : 0.34;
      m.wait = m.pause;
      return;
    }
    const ranged = m.range > 200;
    let way = [target.x - m.x, target.y - m.y];
    m.detour = Math.max(0, (m.detour ?? 0) - dt);
    if (!visible || m.detour > 0) {
      way = this.downhill(this.flow, m.x, m.y) ?? way;
    } else if (ranged && distance < m.range * 0.6) {
      way = [-way[0], -way[1]];
    } else if (ranged && distance < m.range * 0.85) {
      way = [-way[1], way[0]];
    }
    for (const o of this.monsters) {
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const gap = Math.hypot(dx, dy);
      if (o !== m && gap > 0 && gap < m.radius + o.radius) {
        way[0] += (dx / gap) * 60;
        way[1] += (dy / gap) * 60;
      }
    }
    const length = Math.hypot(...way) || 1;
    const direction = [way[0] / length, way[1] / length];
    if (m.type === 'geist') {
      m.x += direction[0] * m.speed * dt;
      m.y += direction[1] * m.speed * dt;
    } else {
      // Big monsters use a small body for walls, so they never get stuck in corridors.
      const { radius } = m;
      m.radius = Math.min(radius, 20);
      moveHero(m, direction, { ...this.map, slip: false }, dt);
      m.radius = radius;
      if (m.dash <= 0 && Math.hypot(m.vx, m.vy) < 8) {
        // In sight but caught on a corner: follow the middle of the tiles for a moment.
        m.detour = 0.7;
      }
    }
  }

  bite(m, target, distance) {
    if (m.type === 'skelett' || m.type === 'graf') {
      const angle = Math.atan2(target.y - m.y, target.x - m.x);
      const count = m.boss ? 5 : 1;
      for (let i = 0; i < count; i++) {
        this.shoot(m, angle + (i - (count - 1) / 2) * 0.22, m.boss ? 260 : 290, m.damage, 0, true);
      }
    } else if (m.type === 'pilz') {
      m.hp = 0;
      this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
      this.explode(m.x, m.y, 95, m.damage);
    } else if (distance < (m.range + target.radius) * 1.25) {
      this.hurt(target, m.damage, m);
    }
  }

  stepBoss(m, target, dt) {
    m.special -= dt;
    if (m.special > 0) {
      return;
    }
    const angry = m.hp < m.max * 0.5;
    m.special = angry ? 3.4 : 4.8;
    m.mode++;
    if (m.type === 'koenig') {
      if (m.mode % 2) {
        const count = this.monsters.filter((o) => o.type === 'ratte').length;
        for (let i = 0; i < Math.min(3 + (angry ? 2 : 0), 14 - count); i++) {
          const rat = this.spawn('ratte', m.x + Math.cos(i * 1.7) * 44, m.y + Math.sin(i * 1.7) * 44, m.room);
          rat.awake = true;
          rat.xp = 0.3;
        }
      } else {
        const length = Math.hypot(target.x - m.x, target.y - m.y) || 1;
        m.dx = ((target.x - m.x) / length) * 0.75;
        m.dy = ((target.y - m.y) / length) * 0.75;
        m.dash = 0.5;
        this.zone(target.x, target.y, 70, 0.5, m.damage);
      }
    } else if (m.type === 'glibber') {
      const heroes = [...this.players.values()].filter((p) => p.hp > 0);
      heroes.forEach((p) => this.zone(p.x, p.y, 88, 0.95, m.damage * 1.2));
      if (angry) {
        this.ring(m, 12, 190);
      }
    } else {
      this.ring(m, angry ? 18 : 12, 215);
      if (m.mode % 2 === 0) {
        const [x, y] = this.middle(this.map.rooms[m.room]);
        m.x = x + (this.random() - 0.5) * 160;
        m.y = y + (this.random() - 0.5) * 120;
        this.events.push(['puff', Math.round(m.x), Math.round(m.y)]);
      }
    }
  }

  ring(m, count, speed) {
    const turn = this.random() * 6;
    for (let i = 0; i < count; i++) {
      this.shoot(m, turn + (i / count) * Math.PI * 2, speed, m.damage * 0.8, 0, true);
    }
  }

  zone(x, y, radius, delay, damage) {
    this.zones.push({ x, y, radius, left: delay, damage });
    this.events.push(['zone', Math.round(x), Math.round(y), radius, delay]);
  }

  explode(x, y, radius, damage) {
    this.events.push(['boom', Math.round(x), Math.round(y), radius]);
    for (const p of this.players.values()) {
      if (Math.hypot(p.x - x, p.y - y) < radius + p.radius * 0.5) {
        this.hurt(p, damage);
      }
    }
  }

  stepZones(dt) {
    for (const zone of [...this.zones]) {
      zone.left -= dt;
      if (zone.left <= 0) {
        this.zones.splice(this.zones.indexOf(zone), 1);
        this.explode(zone.x, zone.y, zone.radius, zone.damage);
      }
    }
  }

  stepShots(dt) {
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      let gone = s.life <= 0 || this.solid(s.x, s.y);
      if (s.foe) {
        for (const p of this.players.values()) {
          if (!gone && p.hp > 0 && Math.hypot(p.x - s.x, p.y - s.y) < p.radius + 7) {
            this.hurt(p, s.damage);
            gone = true;
          }
        }
      } else {
        const m = gone ? null : this.monsters.find((o) => o.hp > 0 && Math.hypot(o.x - s.x, o.y - s.y) < o.radius + 9);
        if (m) {
          this.strike(s.owner, m, s.damage);
          gone = true;
        }
        if (gone && s.splash) {
          this.events.push(['boom', Math.round(s.x), Math.round(s.y), s.splash]);
          for (const o of this.monsters) {
            if (o !== m && o.hp > 0 && Math.hypot(o.x - s.x, o.y - s.y) < s.splash + o.radius) {
              this.strike(s.owner, o, s.damage * 0.6, true);
            }
          }
        }
      }
      if (gone) {
        this.events.push(['gone', s.id]);
      }
      return !gone;
    });
  }

  stepLoot() {
    for (const o of [...this.loot]) {
      const finder = [...this.players.values()].find((p) => p.hp > 0 && Math.hypot(p.x - o.x, p.y - o.y) < 42);
      if (!finder || (o.kind === 'heart' && finder.hp >= finder.max)) {
        continue;
      }
      this.loot.splice(this.loot.indexOf(o), 1);
      this.events.push(['loot', finder.id, o.kind, Math.round(o.x), Math.round(o.y)]);
      if (o.kind === 'heart') {
        finder.hp = Math.min(finder.max, finder.hp + finder.max * 0.25);
      } else if (o.kind === 'well') {
        for (const p of this.players.values()) {
          if (p.hp > 0) {
            p.hp = Math.min(p.max, p.hp + p.max * 0.5);
          }
        }
      } else {
        this.earn(8 + this.floor * 2);
        this.giveCards();
      }
    }
  }

  /* ---------- Bots ---------- */

  think(p, dt) {
    p.think -= dt;
    if (p.offer) {
      this.takeCard(p, p.offer[Math.floor(this.random() * p.offer.length)]);
    }
    if (p.think > 0) {
      return;
    }
    p.think = 0.12;
    // Once chosen, a target stays the target, otherwise bots waver at every corner.
    const seen = this.nearestMonster(p, 420);
    p.prey = seen ?? (p.prey?.hp > 0 && this.monsters.includes(p.prey) && Math.hypot(p.prey.x - p.x, p.prey.y - p.y) < 520 ? p.prey : null);
    const close = p.prey;
    const stuck = Math.hypot(p.ix, p.iy) > 0.5 && Math.hypot(p.vx, p.vy) < 12;
    p.detour = stuck ? 5 : Math.max(0, (p.detour ?? 0) - 1);
    const danger = this.zones.find((z) => Math.hypot(z.x - p.x, z.y - p.y) < z.radius + 24);
    const fallen = [...this.players.values()].find((o) => o.hp <= 0 && Math.hypot(o.x - p.x, o.y - p.y) < 500);
    let way = null;
    if (danger) {
      way = [p.x - danger.x + 1, p.y - danger.y];
      if (Math.hypot(...way) < danger.radius * 0.5) {
        this.action(p.id, 'dash');
      }
    } else if (close) {
      const distance = Math.hypot(close.x - p.x, close.y - p.y) - close.radius;
      const wanted = p.range > 200 ? p.range * 0.7 : p.range * 0.6;
      way = distance > wanted ? [close.x - p.x, close.y - p.y] : p.range > 200 ? [p.x - close.x + (p.y - close.y) * 0.8, p.y - close.y - (p.x - close.x) * 0.8] : [0, 0];
      if (distance < 150 || p.kind === 'heiler') {
        const hurt = [...this.players.values()].some((o) => o.hp < o.max * 0.65);
        if (p.kind !== 'heiler' || hurt) {
          this.action(p.id, 'skill');
        }
      }
    }
    if (!danger && close && (!seen || p.detour > 0)) {
      way = this.downhill(this.flood([close]), p.x, p.y) ?? way;
    }
    if (!danger && (!close || (fallen && p.hp > p.max * 0.4))) {
      const goal = fallen ?? this.goalFor(p);
      way = this.downhill(this.flood([goal]), p.x, p.y) ?? [goal.x - p.x, goal.y - p.y];
    }
    const length = Math.hypot(...(way ?? [0, 0]));
    p.ix = length > 4 ? way[0] / length : 0;
    p.iy = length > 4 ? way[1] / length : 0;
  }

  /** Bots stay with the humans; without any they explore on their own, which the balance test uses. */
  goalFor(p) {
    const human = [...this.players.values()].find((o) => !o.bot && o.hp > 0);
    if (human) {
      return Math.hypot(human.x - p.x, human.y - p.y) > 110 ? human : p;
    }
    const { rooms } = this.map;
    const exit = rooms.findIndex((room) => room.kind === 'exit');
    const next = rooms.findIndex((_, i) => i !== exit && !this.seen.includes(i));
    const awake = this.monsters.find((m) => m.awake);
    const item = this.loot.find((o) => o.kind !== 'heart' || p.hp < p.max);
    if (awake || (item && this.seen.length > 1)) {
      return awake ?? item;
    }
    const [x, y] = this.middle(rooms[next >= 0 ? next : exit]);
    return { x, y };
  }
}
