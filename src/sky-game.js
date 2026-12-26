import { Tally } from './tally.js';
import { Roster } from './roster.js';

const LEGS = 12;
const LEG_SECONDS = 42;
const BASE_THREAT = 0.18;
const MORE_THREAT = 0.042;
const DOCK_SECONDS = 45;
const STATIONS = ['ofen', 'angel', 'werk', 'kanone'];

/** Upgrades for one journey: icon, name, text, levels, price, station. Shared with the browser. */
export const UPGRADES = {
  balg: ['💨', 'Blasebalg', 'Der Ofen heizt 25 % besser', 3, 14, 'ofen'],
  daemm: ['🧣', 'Dicke Dämmung', '18 % weniger Wärmeverlust', 3, 15, 'ofen'],
  zone: ['🎯', 'Breite Anzeige', 'Der grüne Bereich wird größer', 2, 12, 'ofen'],
  turbine: ['🌀', 'Turbine', '12 % mehr Tempo', 3, 18, 'ofen'],
  netz: ['🕸️', 'Großes Netz', '20 % mehr Schrott beim Angeln', 3, 16, 'angel'],
  magnet: ['🧲', 'Magnet', 'Schrott ist leichter zu treffen', 2, 10, 'angel'],
  zange: ['✂️', 'Entschärfer', 'Bomben geben Schrott statt Schaden', 1, 16, 'angel'],
  holz: ['🪵', 'Dicke Bretter', '20 mehr maximaler Rumpf', 3, 16, 'werk'],
  tape: ['🩹', 'Panzertape', 'Reparaturen heilen 40 % mehr', 3, 13, 'werk'],
  plan: ['📐', 'Kurzer Bauplan', 'Reparaturen brauchen einen Griff weniger', 1, 18, 'werk'],
  loescher: ['🧯', 'Feuerlöscher', 'Lecks und Brände schaden 35 % weniger', 2, 14, 'werk'],
  kugel: ['💣', 'Dicke Kugeln', '50 % mehr Schaden mit der Kanone', 3, 18, 'kanone'],
  lader: ['⚡', 'Schnelllader', 'Die Kanone lädt 20 % schneller', 3, 15, 'kanone'],
  splitter: ['🎆', 'Schrapnell', 'Treffer verletzen auch einen zweiten Gegner', 2, 17, 'kanone'],
  kopf: ['🏴‍☠️', 'Kopfgeld', 'Schrott für jeden besiegten Gegner', 2, 14, 'kanone'],
  kaffee: ['☕', 'Kaffeemaschine', 'Alle werden 35 % langsamer müde', 2, 15, 'crew'],
  heizer: ['🤖', 'Heizroboter', 'Heizt langsam von allein', 2, 20, 'crew'],
  turm: ['🔭', 'Selbstschussanlage', 'Schießt langsam von allein', 3, 20, 'crew'],
  putz: ['🧽', 'Putzroboter', 'Repariert langsam von allein', 2, 20, 'crew'],
  schild: ['🫧', 'Seifenblasenschild', 'Fängt pro Etappe einen Treffer ab', 3, 16, 'crew'],
  polster: ['🛟', 'Notfallschirm', 'Rettet euch einmal vor dem Absturz', 1, 30, 'crew'],
};

/** Permanent team perks, one per journey: icon, name, text, levels. Shared with the browser. */
export const PERKS = {
  kasse: ['🐷', 'Volles Sparschwein', '10 mehr Schrott zum Start', 3],
  rumpf: ['🛡️', 'Gute Werft', '10 mehr maximaler Rumpf', 3],
  glut: ['🔥', 'Ewige Glut', '6 % weniger Wärmeverlust', 3],
  riecher: ['👃', 'Schrottriecher', '8 % mehr Schrott beim Angeln', 3],
  griff: ['🔧', 'Geübte Griffe', 'Reparaturen heilen 12 % mehr', 3],
  auge: ['👁️', 'Adlerauge', '10 % mehr Kanonenschaden', 3],
  schlaf: ['😴', 'Gut geschlafen', 'Alle werden 10 % langsamer müde', 3],
  koffer: ['🧳', 'Gepackter Koffer', 'Ein zufälliges Upgrade zum Start', 2],
};

/** Kinds of legs: icon, name, text, danger from 1 to 3. Shared with the browser. */
export const ROUTES = {
  ruhe: ['🌤️', 'Laues Lüftchen', 'Wenig Gefahr, wenig Schrott', 1],
  wolke: ['☁️', 'Schrottwolke', 'Viel mehr Schrott zu angeln, aber auch mehr Bomben', 2],
  wind: ['🍃', 'Rückenwind', 'Kurze Etappe, kleine Belohnung', 1],
  sturm: ['⛈️', 'Gewitter', 'Ständig Lecks und Brände, gute Belohnung', 3],
  moewen: ['🐦', 'Möwenschwarm', 'Sehr viele schwache Gegner', 2],
  piraten: ['🏴‍☠️', 'Piratengebiet', 'Zähe Gegner, fette Belohnung', 3],
  meteor: ['☄️', 'Meteoritenfeld', 'Es hagelt Steine und Edelschrott', 3],
  basar: ['🎪', 'Fliegender Basar', 'Danach alles 30 % billiger', 2],
  boss: ['👾', 'Endgegner', 'Hier kommt ihr nur mit Gewalt durch', 3],
};

/* threat, reward, loot, length, chances for bird / meteor / pirate / leak */
const RULES = {
  ruhe: [0.6, 5, 0.7, 1, [5, 0, 1, 4]],
  wolke: [0.95, 6, 1.5, 1, [4, 2, 1, 3]],
  wind: [0.95, 4, 0.9, 0.62, [5, 1, 1, 3]],
  sturm: [1.25, 17, 0.9, 1, [2, 0, 0, 8]],
  moewen: [1.2, 12, 1, 1, [10, 0, 0, 1]],
  piraten: [1.25, 20, 0.9, 1, [2, 0, 6, 2]],
  meteor: [1.25, 14, 1.25, 1, [1, 8, 0, 2]],
  basar: [0.9, 5, 1, 1, [4, 1, 1, 3]],
  boss: [0.35, 24, 1, 1, [4, 1, 0, 4]],
};

/* health, damage, seconds until it arrives, budget it uses up */
const ENEMIES = { bird: [1, 5, 9, 0.8], meteor: [3, 10, 9, 1.3], pirate: [6, 4, 8, 2.4], boss: [70, 6, 3, 0] };

/** Decisions during the flight. Every effect returns the text that tells what happened. */
const DILEMMAS = [
  ['Eine Ente bietet euch 12 Schrott für euren ganzen Kaffee.', ['Verkaufen', (g) => {
    g.scrap += 12;
    g.tireAll(0.45);
    return '12 Schrott, aber alle sind müde';
  }], ['Kaffee bleibt!', (g) => {
    g.tireAll(-1);
    return 'Alle sind hellwach';
  }]],
  ['An der Seite klebt ein glitzerndes Paket. Es tickt.', ['Aufmachen', (g) => (g.random() < 0.6 ? g.earn(18, 'Tickende Goldzähne! 18 Schrott') : g.suffer(12, 'Es war eine Bombe'))], ['Wegwerfen', () => 'Irgendwo unten macht es bumm']],
  ['Eine Oma auf einer Wolke braucht eine Mitfahrgelegenheit.', ['Mitnehmen', (g) => {
    g.heal(18);
    g.heat = Math.max(0, g.heat - 25);
    return 'Sie strickt Löcher zu, ist aber schwer';
  }], ['Weiterfliegen', (g) => {
    g.leak();
    return 'Sie wirft mit Stricknadeln';
  }]],
  ['Der Ofen hustet. Extrakohle nachlegen?', ['Volle Pulle', (g) => {
    g.heat = 100;
    g.leak();
    return 'Heiß! Leider brennt jetzt etwas';
  }], ['Lieber putzen', (g) => {
    g.heat = Math.max(0, g.heat - 15);
    g.heal(10);
    return 'Sauber und etwas kühler';
  }]],
  ['Ein Händler verkauft eine Überraschungskiste für 10 Schrott.', ['Kaufen', (g) => {
    if (g.scrap < 10) {
      return 'Dafür seid ihr zu pleite';
    }
    g.scrap -= 10;
    return g.gift();
  }], ['Nein danke', () => 'Er schmollt und fliegt weg']],
  ['Der Papagei will Kapitän sein.', ['Lass ihn', (g) => {
    g.progress = Math.min(0.9, g.progress + 0.18);
    g.leak();
    return 'Er kennt eine Abkürzung. Durch einen Baum';
  }], ['Kommt nicht infrage', (g) => g.earn(4, 'Er kündigt und lässt 4 Schrott da')]],
  ['Eine Ziege steht auf dem Ballon.', ['Streicheln', (g) => (g.random() < 0.5 ? g.gift() : g.suffer(8, 'Sie hat den Ballon angeknabbert'))], ['Runterlocken', (g) => {
    g.tireAll(0.25);
    return 'Geschafft, aber anstrengend';
  }]],
  ['Unter euch liegt ein Schrottplatz. Tiefer gehen?', ['Runter', (g) => {
    g.progress = Math.max(0, g.progress - 0.25);
    return g.earn(16, '16 Schrott, dafür ein Umweg');
  }], ['Kurs halten', () => 'Der Mond ruft']],
];

/** What the statistics count; `heat`, `scrap`, `repair` and `leaks` belong to the other stations. */
const COUNTERS = ['damage', 'kills', 'heat', 'scrap', 'repair', 'leaks', 'done'];

/**
 * Cooperative journey to the moon in a junk airship. Four stations with different tasks, one
 * shared purse and hard choices keep money scarce: a full journey pays for about half of all upgrades.
 */
export class SkyGame extends Roster {
  /**
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   */
  constructor(saved = null, random = Math.random) {
    super({ random, botNames: [], minimum: 0 });
    this.botsEnabled = false;
    /** Only every n-th broadcast is sent. @type {number} */
    this.every = 2;
    /** Set when there is something new to save. @type {boolean} */
    this.changed = false;
    const number = (value, fallback) => (Number.isFinite(value) && value >= 0 ? value : fallback);
    this.tier = Math.floor(number(saved?.tier, 0));
    this.best = Math.floor(number(saved?.best, 0));
    this.perks = this.clean(saved?.perks, PERKS);
    this.time = 0;
    this.events = [];
    this.nextThing = 1;
    /** Who has contributed what. @type {Tally} */
    this.tally = new Tally(COUNTERS, saved?.tally);
    const { run: counted } = this.tally;
    this.startJourney();
    const run = saved?.run;
    if (run && number(run.leg, -1) >= 0) {
      this.up = this.clean(run.up, UPGRADES);
      this.leg = Math.min(LEGS - 1, Math.floor(run.leg));
      this.scrap = number(run.scrap, this.scrap);
      this.maxHull = this.hullLimit();
      this.hull = Math.max(20, Math.min(this.maxHull, number(run.hull, this.maxHull)));
      this.saved = run.saved === true;
      this.journey = counted;
      this.route = Object.hasOwn(ROUTES, run.route) ? run.route : this.route;
      this.openDock();
      this.restoreHarbor(run);
    } else if (Array.isArray(saved?.prize)) {
      // Everybody left before the vote on the souvenir was over, so chance decides.
      const [id] = this.pick(saved.prize.filter((o) => Object.hasOwn(PERKS, o) && this.perk(o) < PERKS[o][3]), 1);
      if (id) {
        this.perks[id] = this.perk(id) + 1;
        this.startJourney();
      }
    }
    this.tally.begin(this.journey);
  }

  /**
   * Adds a player to the crew.
   *
   * @param {string} name - Display name.
   * @param {{token?: string}} [options] - Permanent token, so the statistics recognize the player.
   * @returns {any | null} The new player, or `null` if the ship is full.
   */
  addPlayer(name, { token = '' } = {}) {
    const p = this.createPlayer(name);
    if (p) {
      p.tally = this.tally.enter(token || `gast:${p.name}`, p.name);
      const free = STATIONS.find((s) => ![...this.players.values()].some((o) => o.station === s)) ?? 'angel';
      Object.assign(p, { station: free, tired: { ofen: 0, angel: 0, werk: 0, kanone: 0 }, wait: 0, active: 0, vote: null, ready: false, done: 0 });
    }
    return p;
  }

  /**
   * Removes a player; the journey waits if nobody is left.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    this.deletePlayer(id);
  }

  /** There are no bots in this game. */
  toggleBots() {}

  /** Holding a button is not used in this game. */
  action() {}

  /**
   * Handles the messages of the crew. Invalid ones are ignored.
   *
   * @param {number} id - Player id.
   * @param {any} message - Decoded message from the browser.
   */
  receive(id, message) {
    const p = this.players.get(id);
    if (!p) {
      return;
    }
    if (message.t === 'station' && STATIONS.includes(message.id)) {
      p.station = message.id;
      this.dirty = true;
    } else if (message.t === 'work' && this.phase === 'fly' && p.wait <= 0) {
      this.work(p, message.q, message.id);
    } else if (message.t === 'vote' && Number.isInteger(message.n)) {
      if (message.n >= 0 && message.n < (this.choices?.length ?? 0)) {
        p.vote = message.n;
        this.dirty = true;
      }
    } else if (message.t === 'buy' && this.phase === 'dock') {
      this.buy(p, message.id);
    } else if (message.t === 'ready' && this.phase === 'dock') {
      p.ready = !p.ready;
      this.dirty = true;
    } else if (message.t === 'grip' && this.event?.kind === 'grip') {
      p.vote = 0;
    }
  }

  /**
   * Advances the journey.
   *
   * @param {number} dt - Time step in seconds.
   */
  step(dt) {
    if (this.players.size === 0) {
      return;
    }
    this.time += dt;
    for (const p of this.players.values()) {
      p.wait = Math.max(0, p.wait - dt);
      p.active = Math.max(0, p.active - dt);
      for (const station of STATIONS) {
        const rate = station === p.station && p.active > 0 && this.phase === 'fly'
          ? 0.65 ** this.lv('kaffee') * 0.9 ** this.perk('schlaf') / 32 : -1 / 22;
        p.tired[station] = Math.max(0, Math.min(1, p.tired[station] + rate * dt));
      }
    }
    if (this.phase === 'fly') {
      this.stepFlight(dt);
      return;
    }
    this.timer -= dt;
    const everyone = [...this.players.values()];
    const decided = this.phase === 'dock' ? everyone.every((p) => p.ready) : everyone.every((p) => p.vote !== null) && this.timer < 14;
    if (this.timer <= 0 || (decided && this.timer < 43)) {
      if (this.phase === 'dock') {
        this.startLeg(this.choices[this.elected()]);
      } else {
        this.finishJourney();
      }
    }
  }

  /**
   * Rarely changing state: crew, stations, shop and votes.
   *
   * @returns {object} JSON-serializable message.
   */
  info() {
    return {
      t: 'info', bots: false, phase: this.phase, leg: this.leg, legs: LEGS, route: this.route, tier: this.tier, best: this.best,
      up: this.up, perks: this.perks, offers: this.offers.map((id) => [id, this.priceOf(id)]), choices: this.choices ?? [],
      dilemma: this.event?.kind === 'choice' ? [this.event.data[0], this.event.data[1][0], this.event.data[2][0]] : null,
      won: this.won, reached: this.leg, awards: this.phase === 'over' ? this.awards : [],
      players: [...this.players.values()].map((p) => ({
        id: p.id, name: p.name, color: p.color, bot: false, score: 0, station: p.station, vote: p.vote, ready: p.ready,
      })),
    };
  }

  /**
   * State for one broadcast. Clears the pending events.
   *
   * @returns {object} JSON-serializable message.
   */
  snapshot() {
    const round = (value) => Math.round(value * 100) / 100;
    const message = {
      t: 's', n: Math.round(this.time * 1000), hull: round(this.hull), max: this.maxHull, heat: round(this.heat), scrap: Math.floor(this.scrap),
      go: round(this.progress * 100), left: Math.max(0, round(this.timer)), shield: this.shield,
      enemies: this.enemies.map((e) => [e.id, e.type, round(e.hp), round(e.max), round(e.age), e.lane]),
      leaks: this.leaks.map((l) => [l.id, l.x, l.fire ? 1 : 0]),
      event: this.event ? [this.event.kind, round(this.event.left), this.event.time] : null,
      p: [...this.players.values()].map((p) => [p.id, p.active > 0 ? 1 : 0, STATIONS.map((s) => Math.round(p.tired[s] * 100))]),
      e: this.events,
    };
    this.events = [];
    return message;
  }

  /**
   * Progress for the save file. A journey continues at its last harbor.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    return { tier: this.tier, best: this.best, perks: this.perks, run: this.harbor, prize: this.phase === 'over' ? this.choices : null, tally: this.tally.save() };
  }

  /** The same goods and routes as before the break, otherwise leaving would be a way to shuffle them. */
  restoreHarbor({ offers, choices }) {
    const known = (list, table) => Array.isArray(list) && list.every((id) => typeof id === 'string' && Object.hasOwn(table, id));
    if (known(offers, UPGRADES)) {
      this.offers = offers.filter((id) => this.lv(id) < UPGRADES[id][3]);
    }
    if (known(choices, ROUTES) && choices.length > 0) {
      this.choices = choices;
    }
    Object.assign(this.harbor, { offers: this.offers, choices: this.choices });
  }

  clean(levels, known) {
    return Object.fromEntries(Object.entries(levels ?? {})
      .filter(([id, level]) => Object.hasOwn(known, id) && Number.isInteger(level) && level > 0)
      .map(([id, level]) => [id, Math.min(known[id][3], level)]));
  }

  lv(id) {
    return this.up[id] ?? 0;
  }

  perk(id) {
    return this.perks[id] ?? 0;
  }

  /** More hands can do more work, so dangers grow with the crew. */
  crowd() {
    return 0.52 + 0.78 * Math.max(0, this.players.size - 1) ** 0.9;
  }

  /** Income per catch shrinks with the crew; prices stay the same for everybody. */
  share() {
    return 1 / (0.1 + 0.9 * Math.max(1, this.players.size));
  }

  hullLimit() {
    return 100 + this.lv('holz') * 20 + this.perk('rumpf') * 10;
  }

  startJourney() {
    this.journey = `j${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    this.up = {};
    this.leg = 0;
    this.scrap = 20 + this.perk('kasse') * 10;
    this.saved = false;
    this.won = false;
    this.heat = 60;
    this.route = 'ruhe';
    this.maxHull = this.hullLimit();
    this.hull = this.maxHull;
    for (let i = 0; i < this.perk('koffer'); i++) {
      this.gift();
    }
    this.openDock();
  }

  openDock() {
    this.phase = 'dock';
    this.timer = DOCK_SECONDS;
    this.progress = 0;
    this.enemies = [];
    this.leaks = [];
    this.event = null;
    this.shield = 0;
    const discount = this.route === 'basar' && this.leg > 0;
    this.discount = discount ? 0.7 : 1;
    this.offers = this.pick(Object.keys(UPGRADES).filter((id) => this.lv(id) < UPGRADES[id][3]), discount ? 7 : 5);
    this.choices = this.leg % 4 === 3 ? ['boss']
      : this.pick(Object.keys(ROUTES).filter((id) => id !== 'boss' && (this.leg > 0 || RULES[id][0] < 1)), 3);
    this.clearVotes();
    this.harbor = { leg: this.leg, up: { ...this.up }, scrap: this.scrap, hull: this.hull, saved: this.saved, route: this.route, offers: this.offers, choices: this.choices };
    this.changed = true;
  }

  clearVotes() {
    for (const p of this.players.values()) {
      p.vote = null;
      p.ready = false;
    }
    this.dirty = true;
  }

  pick(list, count) {
    const rest = [...list];
    const result = [];
    while (result.length < count && rest.length > 0) {
      result.push(rest.splice(Math.floor(this.random() * rest.length), 1)[0]);
    }
    return result;
  }

  elected() {
    const votes = [...this.players.values()].map((p) => p.vote).filter((v) => v !== null && v < this.choices.length);
    if (votes.length === 0) {
      return Math.floor(this.random() * this.choices.length);
    }
    const count = (v) => votes.filter((o) => o === v).length;
    const most = Math.max(...votes.map(count));
    return this.pick(votes.filter((v) => count(v) === most), 1)[0];
  }

  priceOf(id) {
    const base = id === 'flick' ? 7 : UPGRADES[id][4] * (1 + 0.55 * this.lv(id));
    return Math.max(1, Math.round(base * this.discount));
  }

  buy(p, id) {
    const patch = id === 'flick';
    if (!patch && !this.offers.includes(id)) {
      return;
    }
    const price = this.priceOf(id);
    if (price > this.scrap || (patch && this.hull >= this.maxHull)) {
      return;
    }
    this.scrap -= price;
    if (patch) {
      this.heal(25);
    } else {
      this.up[id] = this.lv(id) + 1;
      this.offers = this.offers.filter((o) => o !== id);
      this.applyHull();
    }
    this.events.push(['buy', p.id, id]);
    this.harbor = { ...this.harbor, up: { ...this.up }, scrap: this.scrap, hull: this.hull, offers: this.offers };
    this.changed = true;
    this.dirty = true;
  }

  applyHull() {
    const limit = this.hullLimit();
    this.hull += Math.max(0, limit - this.maxHull);
    this.maxHull = limit;
  }

  startLeg(route) {
    this.route = route;
    this.phase = 'fly';
    this.progress = 0;
    this.budget = 0;
    this.shield = this.lv('schild');
    this.heat = Math.max(this.heat, 45);
    this.turret = 0;
    this.bossTimer = 4;
    this.eventAt = 0.3 + this.random() * 0.3;
    this.clearVotes();
    this.events.push(['leg', route]);
    if (route === 'boss') {
      this.spawn('boss');
    }
  }

  stepFlight(dt) {
    const [threat, reward, , length, chances] = RULES[this.route];
    const crowd = this.crowd();
    const loss = 3.4 * (0.7 + 0.3 * this.players.size) * 0.82 ** this.lv('daemm') * 0.94 ** this.perk('glut');
    this.heat = Math.max(0, Math.min(100, this.heat - loss * dt + this.lv('heizer') * 1.4 * dt));
    this.heal(this.lv('putz') * 0.45 * dt);
    const boss = this.enemies.find((e) => e.type === 'boss');
    const speed = (0.35 + this.heat * 0.01) * (1 + this.lv('turbine') * 0.12);
    this.progress = Math.min(boss ? 0.95 : 1, this.progress + (speed * dt) / (LEG_SECONDS * length));

    const hard = (1 + this.tier * 0.09) * [0.65, 1, 1.35, 1.75][this.difficulty];
    this.budget += threat * (BASE_THREAT + this.leg * MORE_THREAT) * crowd * hard * dt;
    while (this.budget > 0) {
      const kind = this.weighted(chances);
      if (kind === 'leak') {
        this.leak();
        this.budget -= 1.2;
      } else {
        this.spawn(kind);
        this.budget -= ENEMIES[kind][3];
      }
    }
    if (boss) {
      this.bossTimer -= dt;
      if (this.bossTimer <= 0) {
        this.bossTimer = 4.6 / Math.sqrt(crowd * hard);
        // A hot oven means speed, and speed means dodging.
        if (this.heat < 55) {
          this.hurt(ENEMIES.boss[1] * hard);
        } else if (this.random() < 0.5) {
          this.leak();
        } else {
          this.spawn('bird');
        }
      }
    }
    for (const enemy of [...this.enemies]) {
      enemy.age += dt;
      const [, damage, arrival] = ENEMIES[enemy.type];
      if (enemy.type === 'boss') {
        continue;
      }
      if (enemy.age >= arrival) {
        this.hurt(damage * hard, enemy.type);
        if (enemy.type === 'pirate') {
          enemy.age -= 4;
        } else {
          this.enemies.splice(this.enemies.indexOf(enemy), 1);
        }
      }
    }
    this.turret += this.lv('turm') * 0.55 * dt;
    if (this.turret >= 1 && this.enemies.length > 0) {
      this.turret--;
      this.events.push(['turret', this.enemies[0].id]);
      this.shoot(this.enemies[0], 1);
    }
    this.hull -= this.leaks.length * 0.6 * 0.65 ** this.lv('loescher') * dt;
    this.stepEvent(dt);
    if (this.hull <= 0) {
      if (this.lv('polster') && !this.saved) {
        this.saved = true;
        this.hull = 40;
        this.leaks = [];
        this.events.push(['saved']);
      } else {
        this.endJourney(false);
      }
    } else if (this.progress >= 1) {
      this.scrap += reward;
      this.leg++;
      this.events.push(['arrive', reward]);
      if (this.leg > this.best) {
        this.best = this.leg;
      }
      if (this.leg >= LEGS) {
        this.endJourney(true);
      } else {
        this.openDock();
      }
    }
  }

  weighted(chances) {
    const kinds = ['bird', 'meteor', 'pirate', 'leak'];
    let rest = this.random() * chances.reduce((a, b) => a + b, 0);
    const index = chances.findIndex((chance) => (rest -= chance) < 0);
    // Pirates need a trained crew, so they stay away from the first two legs.
    return this.leg < 2 && kinds[index] === 'pirate' ? 'bird' : kinds[Math.max(0, index)];
  }

  spawn(type) {
    const max = ENEMIES[type][0] * (1 + this.leg * 0.05) * (1 + this.tier * 0.07) * (type === 'boss' ? this.crowd() * (0.21 + this.leg * 0.093) : 1);
    const hp = type === 'bird' ? 1 : max;
    this.enemies.push({ id: this.nextThing++, type, hp, max: hp, age: 0, lane: Math.round(this.random() * 100) / 100 });
  }

  leak() {
    if (this.leaks.length < 8) {
      this.leaks.push({ id: this.nextThing++, x: Math.round(this.random() * 100) / 100, fire: this.random() < 0.5 });
      this.events.push(['leak']);
    }
  }

  hurt(amount, by = '') {
    if (this.shield > 0) {
      this.shield--;
      this.events.push(['shield']);
      return;
    }
    this.hull -= amount;
    this.events.push(['hurt', Math.round(amount), by]);
  }

  /** Repairs the ship and returns how much of it was needed. */
  heal(amount) {
    const before = this.hull;
    this.hull = Math.min(this.maxHull, this.hull + amount);
    return this.hull - before;
  }

  earn(amount, text) {
    this.scrap += amount;
    return text;
  }

  suffer(amount, text) {
    this.hurt(amount);
    return text;
  }

  gift() {
    const [id] = this.pick(Object.keys(UPGRADES).filter((o) => this.lv(o) < UPGRADES[o][3] && o !== 'polster'), 1);
    if (!id) {
      return this.earn(15, '15 Schrott');
    }
    this.up[id] = this.lv(id) + 1;
    this.applyHull();
    this.dirty = true;
    return `Geschenkt: ${UPGRADES[id][1]}!`;
  }

  tireAll(amount) {
    for (const p of this.players.values()) {
      for (const station of STATIONS) {
        p.tired[station] = Math.max(0, Math.min(1, p.tired[station] + amount));
      }
    }
  }

  /** Fresh hands work better, tired ones worse: changing stations pays off. */
  strength(p) {
    const tired = p.tired[p.station];
    return tired < 0.15 ? 1.2 : tired < 0.5 ? 1 : 1.4 - tired * 0.8;
  }

  work(p, quality, id) {
    const good = Number.isInteger(quality) ? Math.max(0, Math.min(4, quality)) : 0;
    const power = this.strength(p);
    p.active = 2.5;
    p.done++;
    this.tally.add(p.tally, 'done', 1);
    const { heat, scrap } = this;
    if (p.station === 'ofen') {
      p.wait = 0.4;
      this.heat = Math.max(0, Math.min(100, this.heat + (good === 0 ? -3 : (good === 1 ? 6 : 9.5) * power * (1 + this.lv('balg') * 0.25))));
    } else if (p.station === 'angel') {
      p.wait = 0.3;
      if (good === 4) {
        if (this.lv('zange')) {
          this.scrap += this.share();
        } else {
          this.hurt(4);
        }
      } else {
        this.scrap += good * 0.75 * this.share() * power * RULES[this.route][2] * (1 + this.lv('netz') * 0.2) * (1 + this.perk('riecher') * 0.08);
      }
    } else if (p.station === 'werk') {
      p.wait = 0.8;
      const fixed = this.leaks.shift();
      this.tally.add(p.tally, 'leaks', fixed ? 1 : 0);
      const repaired = this.heal((fixed ? 2 : 3.5) * power * (1 + this.lv('tape') * 0.4) * (1 + this.perk('griff') * 0.12));
      this.tally.add(p.tally, 'repair', repaired);
      this.events.push(['fix', p.id, fixed ? 1 : 0]);
    } else {
      p.wait = 0.5 * 0.8 ** this.lv('lader') - 0.03;
      const target = this.enemies.find((e) => e.id === id);
      if (target) {
        const damage = power * (1 + this.lv('kugel') * 0.5) * (1 + this.perk('auge') * 0.1);
        this.events.push(['shot', p.id, target.id]);
        this.shoot(target, damage, p);
        const second = this.enemies.find((e) => e.id !== id);
        if (this.lv('splitter') && second) {
          this.shoot(second, damage * 0.4 * this.lv('splitter'), p);
        }
      }
    }
    this.tally.add(p.tally, 'heat', this.heat - heat);
    this.tally.add(p.tally, 'scrap', this.scrap - scrap);
  }

  shoot(target, damage, p) {
    this.tally.add(p.tally, 'damage', Math.min(damage, target.hp));
    target.hp -= damage;
    if (target.hp <= 0) {
      this.tally.add(p.tally, 'kills', 1);
      this.enemies.splice(this.enemies.indexOf(target), 1);
      this.scrap += this.lv('kopf') * this.share();
      this.events.push(['kill', target.id, target.type]);
    }
  }

  stepEvent(dt) {
    if (!this.event) {
      if (this.progress >= this.eventAt) {
        this.eventAt = 9;
        const kind = this.random() < 0.35 ? 'grip' : 'choice';
        const time = kind === 'grip' ? 5 : 13;
        const open = DILEMMAS.filter((d) => d !== this.lastDilemma);
        this.lastDilemma = kind === 'choice' ? this.pick(open, 1)[0] : this.lastDilemma;
        this.event = { kind, time, left: time, data: this.lastDilemma };
        this.choices = [0, 1];
        this.clearVotes();
      }
      return;
    }
    const { event } = this;
    event.left -= dt;
    const everyone = [...this.players.values()];
    const all = everyone.every((p) => p.vote !== null);
    if (event.kind === 'grip') {
      if (all) {
        this.events.push(['told', 'Alle haben sich festgehalten!']);
        this.heat = Math.min(100, this.heat + 15);
      } else if (event.left <= 0) {
        this.hurt(10);
        this.events.push(['told', `${everyone.filter((p) => p.vote === null).map((p) => p.name).join(', ')} hat sich nicht festgehalten`]);
      } else {
        return;
      }
    } else if (event.left <= 0 || (all && event.left < event.time - 1)) {
      this.events.push(['told', event.data[1 + this.elected()][1](this)]);
    } else {
      return;
    }
    this.event = null;
    this.clearVotes();
  }

  endJourney(won) {
    this.phase = 'over';
    this.awards = [
      ...this.tally.award('damage', (name, n) => `💥 Kanonenkugel: ${name} mit ${n} Schaden`),
      ...this.tally.award('heat', (name, n) => `🔥 Heizer: ${name} mit ${n} Grad`),
      ...this.tally.award('scrap', (name, n) => `🎣 Schrottsammler: ${name} mit ${n} Schrott`),
      ...this.tally.award('repair', (name, n) => `🔧 Klebeband-Profi: ${name} mit ${n} Rumpf`),
    ];
    this.won = won;
    this.timer = 18;
    this.enemies = [];
    this.leaks = [];
    this.event = null;
    this.hull = Math.max(0, this.hull);
    this.harbor = null;
    if (won) {
      this.tier++;
    }
    // Three legs are the minimum for a souvenir, otherwise giving up early would pay.
    this.choices = this.leg >= 3 ? this.pick(Object.keys(PERKS).filter((id) => this.perk(id) < PERKS[id][3]), 3) : [];
    this.clearVotes();
    this.events.push([won ? 'won' : 'crash']);
    this.changed = true;
  }

  finishJourney() {
    if (this.choices.length > 0) {
      const id = this.choices[this.elected()];
      this.perks[id] = this.perk(id) + 1;
      this.events.push(['perk', id]);
    }
    this.startJourney();
    this.tally.begin(this.journey);
  }
}
