import { Tally } from './tally.js';
import { Roster } from './roster.js';
import { biomeOf, digFloor, isArena, WALKABLE } from './crypt-map.js';
import { moveHero } from './motion.js';

/** Playable classes. Shared with the browser. */
export const CLASSES = {
  ritter: { icon: '🛡️', name: 'Ritter', text: 'Haut alles in der Nähe. Fähigkeit: Wirbelwind', hp: 135, speed: 212, range: 84, damage: 17, rate: 0.5, skill: 9, skillName: 'Wirbel' },
  jaeger: { icon: '🏹', name: 'Jäger', text: 'Schießt weit und schnell. Fähigkeit: Pfeilhagel', hp: 88, speed: 232, range: 330, damage: 12, rate: 0.46, skill: 8, skillName: 'Hagel' },
  magier: { icon: '🔮', name: 'Magier', text: 'Explosive Feuerbälle. Fähigkeit: Frostnova', hp: 80, speed: 218, range: 280, damage: 17, rate: 0.85, skill: 10, skillName: 'Frost' },
  heiler: { icon: '💚', name: 'Heiler', text: 'Belebt schnell wieder. Fähigkeit: Heilwelle', hp: 96, speed: 222, range: 250, damage: 11, rate: 0.52, skill: 11, skillName: 'Heilen' },
};

/**
 * Cards for the current run: icon, name, text, maximum count, rarity (0 normal, 1 rare, 2 legendary) and the class
 * if only one can use it. Shared with the browser.
 */
export const CARDS = {
  kraft: ['💪', 'Muskeln', '+18 % Schaden', 9, 0],
  tempo: ['⚡', 'Zappelhände', '+14 % Angriffstempo', 7, 0],
  leben: ['❤️', 'Dickes Fell', '+25 Leben', 9, 0],
  beine: ['👟', 'Turnschuhe', '+8 % Lauftempo', 4, 0],
  krit: ['🎯', 'Falkenblick', '+10 % kritische Treffer', 6, 0],
  weite: ['📏', 'Lange Arme', '+15 % Reichweite', 4, 0],
  regen: ['🍲', 'Omas Suppe', 'Heilt 1 Leben pro Sekunde', 4, 0],
  panzer: ['🪖', 'Topfhelm', '−10 % erlittener Schaden', 4, 0],
  skill: ['🌀', 'Übung', 'Fähigkeiten laden 13 % schneller', 4, 0],
  drama: ['📣', 'Großes Drama', 'Fähigkeiten wirken 30 % stärker', 4, 0],
  dash: ['💨', 'Rutschige Socken', 'Rolle lädt 25 % schneller', 3, 0],
  schwung: ['🤸', 'Schwung', 'Nach der Rolle 2 Sekunden +35 % Schaden', 3, 0],
  gift: ['🧪', 'Giftige Sprüche', 'Treffer vergiften', 4, 0],
  eis: ['❄️', 'Kalte Hände', '12 % Chance einzufrieren', 3, 0],
  dornen: ['🌵', 'Kaktuskostüm', 'Angreifer verletzen sich selbst', 3, 0],
  zugabe: ['🥁', 'Zugabe', '15 % Chance auf einen zweiten Angriff', 4, 0],
  wut: ['😤', 'Schlechte Laune', 'Bis +50 % Schaden, je weniger Leben', 3, 0],
  ueber: ['🎁', 'Überraschung', '+50 % Schaden gegen unverletzte Gegner', 3, 0],
  henker: ['🪓', 'Feierabend', '+60 % Schaden gegen fast besiegte Gegner', 3, 0],
  uhr: ['⏰', 'Überstunden', 'Jeder Sieg lädt die Fähigkeiten auf', 3, 0],
  truhe: ['🧊', 'Kühltruhe', 'Gegner neben dir sind 20 % langsamer', 2, 0],
  team: ['🤝', 'Klassensprecher', '+8 % Schaden für alle neben dir', 3, 0],
  kuchen: ['🍰', 'Nachtisch', 'Herzen fallen öfter und heilen mehr', 3, 0],
  keks: ['🍀', 'Glückskeks', 'Bessere Karten zur Auswahl', 3, 0],
  mehr: ['✌️', 'Doppelt hält besser', '+1 Geschoss oder breiterer Hieb', 3, 1],
  vampir: ['🧛', 'Kleiner Vampir', 'Heilt 2 Leben pro Sieg', 4, 1],
  bombe: ['💥', 'Knallerbsen', 'Besiegte Gegner explodieren', 4, 1],
  blitz: ['🌩️', 'Steckdose', '15 % Chance auf Kettenblitz', 4, 1],
  kugel: ['🟣', 'Kreisende Kugel', 'Eine Kugel umkreist dich', 4, 1],
  spiess: ['🍢', 'Spießer', 'Geschosse durchbohren, Hiebe werfen eine Welle', 3, 1],
  blase: ['🫧', 'Luftpolster', 'Fängt alle 14 Sekunden einen Treffer ab', 3, 1],
  sohle: ['🔥', 'Heiße Sohlen', 'Deine Rolle endet mit einer Explosion', 3, 1],
  hamster: ['🐹', 'Kampfhamster', 'Ein Hamster wirft Nüsse für dich', 3, 1],
  dreh: ['🌪️', 'Drehwurm', 'Wirbel dauert 1 Sekunde länger', 2, 1, 'ritter'],
  haken: ['🥊', 'Kinnhaken', 'Jeder 3. Hieb trifft doppelt und schleudert weg', 2, 1, 'ritter'],
  adler: ['🦅', 'Adlerauge', '+25 % Schaden auf Entfernung', 3, 1, 'jaeger'],
  prall: ['🎱', 'Abpraller', 'Pfeile springen zum nächsten Gegner', 2, 1, 'jaeger'],
  zunder: ['🌋', 'Zu viel Zunder', 'Explosionen 30 % größer', 3, 1, 'magier'],
  brand: ['🕯️', 'Fettbrand', 'Feuerbälle setzen Gegner in Brand', 2, 1, 'magier'],
  licht: ['✨', 'Gute Besserung', 'Treffer heilen den Schwächsten im Team', 3, 1, 'heiler'],
  riese: ['🦣', 'Riesenwuchs', '+60 % Leben, +25 % Schaden, etwas langsamer', 1, 2],
  meteor: ['☄️', 'Falsche Adresse', 'Alle 5 Sekunden schlägt ein Meteorit ein', 1, 2],
  zeit: ['⏳', 'Zeitraffer', '+45 % Angriffstempo, +10 % Lauftempo', 1, 2],
  phoenix: ['🐔', 'Brathähnchen', 'Einmal mit einem Knall auferstehen', 1, 2],
  chaos: ['🎆', 'Silvester', 'Jeder 6. Angriff schießt in alle Richtungen', 1, 2],
  glas: ['🍷', 'Glasknochen', 'Doppelter Schaden, halbes Leben', 1, 2],
  engel: ['👼', 'Schutzengel', 'Heilwelle macht 2 Sekunden unverwundbar', 1, 2, 'heiler'],
};

/** Permanent upgrades bought with gold: icon, name, text, levels, price, growth. Shared with the browser. */
export const FOREVER = {
  leben: ['❤️', 'Gute Gene', '+6 % Leben', 10, 40, 1.45],
  kraft: ['💪', 'Training', '+5 % Schaden', 10, 45, 1.45],
  tempo: ['🥊', 'Schnelle Hände', '+3 % Angriffstempo', 6, 55, 1.5],
  krit: ['🎯', 'Zielwasser', '+3 % kritische Treffer', 5, 55, 1.55],
  panzer: ['🧥', 'Dicke Jacke', '−3 % erlittener Schaden', 6, 60, 1.6],
  beine: ['👟', 'Neue Sohlen', '+2 % Lauftempo', 5, 50, 1.6],
  skill: ['📖', 'Fachbuch', 'Fähigkeiten laden 3 % schneller', 6, 60, 1.55],
  pflege: ['🩹', 'Erste Hilfe', '+8 % Heilung', 5, 50, 1.5],
  gold: ['🪙', 'Spürnase', '+10 % Gold', 5, 70, 1.7],
  rabatt: ['🏷️', 'Stammkunde', '−10 % Preise beim Händler', 3, 90, 1.8],
  glueck: ['🍀', 'Sonntagskind', 'Bessere Karten zur Auswahl', 4, 110, 1.8],
  wuerfel: ['🎲', 'Neu mischen', '+1 Mal andere Karten pro Lauf', 3, 120, 2],
  start: ['🃏', 'Ass im Ärmel', '1 Karte zum Start', 3, 150, 2.4],
  wahl: ['🔍', 'Kleingedrucktes', '4 statt 3 Karten zur Auswahl', 1, 300, 1],
  rolle: ['🛼', 'Rollschuhe', 'Rolle lädt 30 % schneller', 1, 260, 1],
  leben2: ['🐈', 'Zweites Leben', 'Einmal pro Lauf von allein aufstehen', 1, 450, 1],
};

/** What the trader and the altar offer: icon, name, text, price on the first floor. Shared with the browser. */
export const DEALS = {
  trank: ['🧃', 'Heiltrunk', 'Volle Heilung', 20],
  karte: ['🎴', 'Seltene Karte', 'Mindestens selten', 55],
  wuerfel: ['🎲', 'Würfel', '1 Mal andere Karten', 15],
  blut: ['🩸', 'Blutopfer', '−20 Leben, dafür eine seltene Karte', 0],
  fluch: ['👹', 'Pakt', '+30 % Schaden, du steckst aber 25 % mehr ein', 0],
  gier: ['💰', 'Gier', 'Ein starker Gegner erscheint, dafür Gold für alle', 0],
};
const STOCK = { shop: ['trank', 'karte', 'wuerfel'], altar: ['blut', 'fluch', 'gier'] };

/** Peculiarities of a floor: name and text. Shared with the browser. */
export const QUIRKS = {
  '': ['', ''],
  dunkel: ['Finsternis', 'Fackeln brennen ab. Zündet Feuerschalen an, im Dunkeln sind Gegner stärker'],
  gold: ['Goldrausch', 'Doppeltes Gold'],
  horde: ['Gedränge', 'Viel mehr, aber schwächere Gegner'],
  bumm: ['Gärgase', 'Gegner explodieren, Abstand halten'],
  glatt: ['Frisch gewischt', 'Alles ist rutschig'],
  mond: ['Vollmond', 'Gegner sind schneller, geben aber doppelte Erfahrung'],
  markt: ['Glückstag', 'Bessere Karten zur Auswahl'],
};

/**
 * Further abilities of each class: icon, name, text, cooldown in seconds, price in gold. They are unlocked one after the
 * other and stay with the account; the first ability of a class is always there. Shared with the browser.
 */
export const ABILITIES = {
  ritter: [
    ['🔨', 'Bodenschlag', 'Großer Schaden rundherum, Gegner sind kurz benommen', 13, 120],
    ['🏰', 'Schildwall', 'Alle neben dir sind 2,5 Sekunden unverwundbar', 18, 320],
    ['📣', 'Kriegsschrei', 'Alle neben dir machen 6 Sekunden lang 40 % mehr Schaden', 24, 700],
  ],
  jaeger: [
    ['🎯', 'Querschläger', '5 Pfeile, die von Gegner zu Gegner springen', 9, 120],
    ['💣', 'Bombenteppich', 'Bomben auf bis zu 5 Gegner in der Nähe', 15, 320],
    ['🔥', 'Jagdfieber', '6 Sekunden lang fast doppelt so schnell schießen', 23, 700],
  ],
  magier: [
    ['🌩️', 'Kettenblitz', 'Ein Blitz trifft bis zu 8 Gegner in Sichtweite', 10, 120],
    ['☄️', 'Meteor', 'Riesiger Einschlag auf den stärksten Gegner', 16, 320],
    ['🕳️', 'Schwarzes Loch', 'Zieht Gegner zusammen und hält sie fest', 21, 700],
  ],
  heiler: [
    ['💧', 'Weihwasser', '12 Lichtgeschosse in alle Richtungen', 9, 120],
    ['🎶', 'Segen', 'Alle neben dir heilen 7 Sekunden lang und machen 30 % mehr Schaden', 22, 320],
    ['🪽', 'Wunder', 'Stellt alle Gefallenen sofort auf und heilt die anderen', 32, 700],
  ],
};

/* health, speed, damage, range, attack pause, radius, experience */
const MONSTERS = {
  ratte: [16, 172, 6, 34, 0.8, 13, 1],
  schleim: [36, 92, 9, 38, 1.1, 18, 2],
  mini: [12, 130, 5, 30, 0.9, 11, 0.5],
  spinne: [20, 128, 8, 36, 1.5, 15, 1.6],
  fledermaus: [13, 168, 6, 32, 1.1, 12, 1.2],
  skelett: [24, 102, 8, 290, 1.9, 15, 2],
  geist: [26, 118, 10, 36, 1.2, 16, 2],
  pilz: [28, 140, 20, 44, 9, 16, 2],
  hexe: [30, 98, 7, 300, 2.6, 16, 3],
  koch: [38, 88, 13, 330, 2.7, 18, 3],
  ruestung: [85, 74, 17, 52, 1.6, 21, 4],
  wolf: [22, 176, 8, 38, 1.2, 15, 1.6],
  eule: [17, 150, 7, 34, 1.3, 13, 1.4],
  stumpf: [74, 66, 16, 50, 1.7, 21, 4],
  fisch: [15, 182, 7, 34, 0.9, 13, 1.2],
  qualle: [30, 70, 12, 62, 2.4, 17, 2.2],
  krabbe: [70, 96, 14, 46, 1.4, 20, 3.5],
  drohne: [20, 116, 7, 280, 1.8, 13, 1.8],
  alien: [30, 156, 10, 38, 0.9, 16, 2],
  roboter: [80, 62, 9, 310, 2.5, 21, 4.5],
  schatten: [26, 128, 9, 36, 1.1, 15, 2.2],
  nest: [120, 0, 0, 0, 4.2, 26, 6],
  fass: [1, 0, 0, 0, 9, 15, 0],
  kiste: [8, 0, 0, 0, 9, 16, 0],
};
const BOSSES = {
  koenig: [330, 122, 15, 58, 1.3, 32, 14],
  glibber: [400, 76, 15, 60, 1.6, 38, 14],
  pilzmutter: [390, 52, 14, 320, 2.2, 36, 14],
  graf: [310, 108, 12, 380, 1.9, 28, 14],
  kuechenchef: [380, 104, 16, 62, 1.4, 34, 14],
  eiche: [430, 50, 17, 70, 1.7, 40, 14],
  krake: [390, 72, 14, 66, 1.5, 38, 14],
  hirn: [340, 88, 12, 380, 2, 34, 14],
};
const FLYING = new Set(['geist', 'fledermaus', 'eule', 'fisch', 'qualle', 'drohne', 'schatten', 'hirn']);
/* These jump at their victim from a distance */
const LEAPERS = new Set(['spinne', 'wolf']);
/* These shoot; the number of shots at once */
const SHOOTERS = { skelett: 1, hexe: 1, drohne: 1, roboter: 3, graf: 5, hirn: 5 };
/* A boss level is one long fight, so bosses endure more than their basic value says */
const BOSS_HEALTH = 1.35;
/* Below these shares of its health a boss starts its next phase */
const PHASES = [0.66, 0.33];
/* Dark floors: seconds a torch burns, sight with a fresh torch and without any, and light of a burning bowl */
const TORCH_TIME = 50;
const TORCH_LIGHT = 330;
const NO_LIGHT = 115;
const BOWL_LIGHT = 270;
/* Inhabitants of each region with their weights, in the order of `STYLES` in `crypt-map.js`, its boss, and the kind that comes as elite, guard or key bearer */
const REGIONS = [
  { crowd: { ratte: 10, spinne: 5, schleim: 5 }, boss: 'koenig', elite: 'spinne' },
  { crowd: { schleim: 8, ratte: 5, fledermaus: 6, hexe: 2 }, boss: 'glibber', elite: 'schleim' },
  { crowd: { pilz: 6, spinne: 7, geist: 3, hexe: 3 }, boss: 'pilzmutter', elite: 'hexe' },
  { crowd: { skelett: 8, geist: 6, fledermaus: 5, ruestung: 3 }, boss: 'graf', elite: 'ruestung' },
  { crowd: { koch: 6, ruestung: 4, ratte: 6, skelett: 4, pilz: 3 }, boss: 'kuechenchef', elite: 'koch' },
  { crowd: { wolf: 8, eule: 6, stumpf: 3, spinne: 4 }, boss: 'eiche', elite: 'stumpf' },
  { crowd: { fisch: 9, qualle: 5, krabbe: 4, schleim: 2 }, boss: 'krake', elite: 'krabbe' },
  { crowd: { alien: 8, drohne: 6, roboter: 3, schleim: 2 }, boss: 'hirn', elite: 'roboter' },
];
/* Fields of a monster and of a floor that are kept while a run is interrupted */
const MONSTER_NUMBERS = ['id', 'x', 'y', 'hp', 'max', 'speed', 'damage', 'range', 'pause', 'radius', 'xp', 'room'];
const MONSTER_FLAGS = ['boss', 'elite', 'goal', 'greedy', 'prop'];
/* Spikes come out for the first part of every period, in seconds. The browser draws the same rhythm. */
const SPIKE_PERIOD = 2.6;
const SPIKE_TIME = 0.8;
/* Unfinished runs remembered per player */
const HERO_LIMIT = 8;
/* Counters of a hero that belong to the run, next to the cards */
const RUN_FIELDS = ['picks', 'spare', 'dice', 'fine', 'blood', 'curse'];
/* Health and damage of monsters on a floor. Health keeps up with the cards of the heroes; damage has to grow
   much slower, because heroes gain far less health than damage. */
const healthOn = (floor) => 1.7 * 1.34 ** (floor - 1);
const damageOn = (floor) => 1.5 * 1.13 ** (floor - 1);
/* The most a single hit may take, as a share of the full health, and the pause after a hard one in seconds */
const HIT_LIMIT = 0.4;
const MERCY = 0.4;
/* Every ability blocks the others for this long, in seconds */
const LOCK = 1;
/* How much monsters endure, how hard they hit and how much gold there is, by difficulty */
const TOUGH = [0.75, 1, 1.18, 1.45];
const FIERCE = [0.7, 1, 1.18, 1.45];
const REWARD = [0.75, 1, 1.4, 2];
const RUN_PAUSE = 25;

/** What the statistics count; `best` is the strongest hit, `saves` are revived friends. */
const COUNTERS = ['damage', 'best', 'boss', 'kills', 'heal', 'taken', 'downs', 'saves'];

/**
 * Cooperative dungeon crawler: random floors, automatic attacks, cards for the current run and
 * permanent upgrades between the runs.
 */
export class CryptGame extends Roster {
  /**
   * @param {any} [saved] - Result of an earlier `save()`; anything unusable is ignored.
   * @param {() => number} [random] - Random source in [0, 1), replaceable for tests.
   * @param {CryptGame | null} [home] - For a lobby: the game that keeps the gold and permanent upgrades of everybody, shared by all lobbies.
   */
  constructor(saved = null, random = Math.random, home = null) {
    super({ random, botNames: ['Azubi Kevin', 'Tante Erna', 'Hausgeist'], minimum: 2 });
    /** Set when there is something new to save. @type {boolean} */
    this.changed = false;
    this.record = Number.isInteger(saved?.record) && saved.record > 0 ? saved.record : 0;
    this.home = home;
    this.profiles = home ? home.profiles : new Map();
    for (const profile of !home && Array.isArray(saved?.profiles) ? saved.profiles : []) {
      if (typeof profile?.token === 'string') {
        this.profiles.set(profile.token, {
          token: profile.token, name: String(profile.name ?? ''), gold: Number.isFinite(profile.gold) && profile.gold > 0 ? profile.gold : 0,
          kind: Object.hasOwn(CLASSES, profile.kind) ? profile.kind : 'ritter',
          forever: Object.fromEntries(Object.entries(profile.forever ?? {})
            .filter(([id, level]) => Object.hasOwn(FOREVER, id) && Number.isInteger(level) && level > 0)
            .map(([id, level]) => [id, Math.min(FOREVER[id][3], level)])),
          skills: Object.fromEntries(Object.entries(profile.skills ?? {})
            .filter(([kind, count]) => Object.hasOwn(ABILITIES, kind) && Number.isInteger(count) && count > 0)
            .map(([kind, count]) => [kind, Math.min(ABILITIES[kind].length, count)])),
          heroes: Object.fromEntries(Object.entries(profile.heroes ?? (profile.hero ? { [profile.hero.run]: profile.hero } : {})).slice(-HERO_LIMIT).map(([run, hero]) => [run, this.cleanHero(hero)])),
        });
      }
    }
    const run = saved?.run;
    /** An unfinished run to continue later, with the floor as the heroes left it in `place`. @type {any} */
    this.checkpoint = Number.isInteger(run?.floor) && run.floor > 0 && Number.isInteger(run.level) && run.level > 0
      ? { id: String(run.id), floor: run.floor, level: run.level, xp: Number(run.xp) || 0, kills: Number(run.kills) || 0, earned: Number(run.earned) || 0, place: this.cleanPlace(run.place) } : null;
    /** Who has contributed what. @type {Tally} */
    this.tally = new Tally(COUNTERS, saved?.tally);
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
    profile ??= { token: token || `guest-${Date.now()}-${p.id}`, name: p.name, gold: 0, kind: kinds[Math.floor(this.random() * kinds.length)], forever: {}, heroes: {}, skills: {} };
    if (!bot) {
      if (token && profile.token !== token && !this.profiles.has(token)) {
        this.profiles.delete(profile.token);
        profile.token = token;
      }
      this.profiles.set(profile.token, profile);
      profile.name = p.name;
    }
    const known = bot ? null : this.heroOf(profile);
    Object.assign(p, { profile, kind: known?.kind || profile.kind, returned: Boolean(known), torch: 1, cards: {}, picks: 0, offer: null, panel: '', used: {}, ready: bot, joined: this.time, touched: true, x: 0, y: 0, vx: 0, vy: 0, radius: 15 });
    p.tally = this.tally.enter(bot ? `bot:${p.name}` : profile.token, p.name);
    this.outfit(p);
    if (this.phase === 'run') {
      this.equip(p, this.floor);
      p.hp = p.returned ? p.max * Math.max(0.3, known.health || 1) : p.max;
      const friend = [...this.players.values()].find((o) => o !== p && o.hp > 0);
      Object.assign(p, friend ? { x: friend.x, y: friend.y } : this.startPoint(0));
      p.safe = 3;
      this.offerCards(p);
    }
    return p;
  }

  /**
   * Removes a player; gold, upgrades and the cards of the run stay in the profile.
   *
   * @param {number} id - Player id.
   */
  removePlayer(id) {
    this.changed = true;
    if (this.players.has(id)) {
      this.keepRun();
    }
    if (this.deletePlayer(id)) {
      this.openCamp();
    }
  }

  /**
   * Uses the skill or the dodge roll.
   *
   * @param {number} id - Player id.
   * @param {unknown} what - `skill`, `dash`, or `skill2` to `skill4` for unlocked abilities.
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
      p.swing = 2;
    } else if (what === 'skill' && p.skillWait <= 0 && p.lock <= 0) {
      this.useSkill(p);
    } else if (/^skill[2-4]$/.test(what)) {
      this.cast(p, Number(what[5]) - 2);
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
      && !p.returned && (this.phase === 'camp' || this.time - p.joined < 25)) {
      p.kind = message.id;
      p.profile.kind = message.id;
      this.outfit(p);
      this.changed = true;
      this.dirty = true;
    } else if (message.t === 'card' && p.offer && Number.isInteger(message.n) && p.offer[message.n]) {
      this.takeCard(p, p.offer[message.n]);
    } else if (message.t === 'reroll' && p.offer && p.dice > 0) {
      const { offer } = p;
      p.dice--;
      p.fine += offer.fine ? 1 : 0;
      p.offer = null;
      this.offerCards(p, offer);
      this.changed = true;
    } else if (message.t === 'deal' && p.panel && p.hp > 0 && typeof message.id === 'string') {
      this.makeDeal(p, message.id);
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
    } else if (message.t === 'unlock' && this.phase === 'camp') {
      const count = this.unlocked(p);
      const next = ABILITIES[p.kind][count];
      if (next && next[4] <= p.profile.gold) {
        p.profile.gold -= next[4];
        p.profile.skills = { ...p.profile.skills, [p.kind]: count + 1 };
        p.touched = true;
        this.changed = true;
      }
    } else if (message.t === 'fresh' && this.phase === 'camp' && this.checkpoint) {
      this.checkpoint = null;
      for (const o of this.players.values()) {
        o.returned = false;
        o.touched = true;
      }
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
    this.stepRooms(dt);
    this.stepDark(dt);
    for (const m of [...this.monsters]) {
      if (m.awake && !m.prop && m.hp > 0) {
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
      players: [...this.players.values()].map((p) => ({ id: p.id, name: p.name, color: p.color, bot: p.bot, score: 0, kind: p.kind, ready: p.ready, bound: p.returned })),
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
      const near = (m) => m.boss || heroes.some((p) => Math.abs(p.x - m.x) < 760 && Math.abs(p.y - m.y) < 760);
      Object.assign(message, {
        f: this.floor, l: this.level, xp: Math.min(1, r((this.xp / this.xpNeeded()) * 100) / 100), open: this.exitOpen ? 1 : 0, seen: this.seen,
        p: heroes.map((p) => [
          p.id, r(p.x * 10) / 10, r(p.y * 10) / 10, r(p.vx), r(p.vy), Math.ceil(p.hp), p.max,
          (p.spin > 0 ? 1 : 0) | (p.dash > 0 ? 2 : 0) | (p.safe > 0 ? 4 : 0) | (p.cards.blase && p.bubble <= 0 ? 8 : 0) | (p.cards.riese ? 16 : 0) | (p.swing > 0 && p.cards.schwung ? 32 : 0) | (p.rage > 0 ? 64 : 0) | (p.haste > 0 ? 128 : 0) | (p.bless > 0 ? 256 : 0), r(p.face * 100) / 100,
          r(Math.max(0, p.skillWait / p.skillPause, p.lock / LOCK) * 100) / 100, r((Math.max(0, p.dashWait) / p.dashPause) * 100) / 100, r(p.revive * 100) / 100, p.cards.kugel ?? 0, p.cards.hamster ?? 0,
          p.waits.slice(0, this.unlocked(p)).map((wait, i) => Math.ceil(Math.max(0, wait / this.pauseOf(p, i), p.lock / LOCK) * 100) / 100),
        ]),
        m: this.monsters.filter(near).map((m) => [
          m.id, m.type, r(m.x), r(m.y), r((m.hp / m.max) * 100) / 100,
          (m.awake ? 1 : 0) | (m.windup > 0 ? 2 : 0) | (m.frozen > 0 ? 4 : 0) | (m.poison > 0 ? 8 : 0) | (m.elite ? 16 : 0) | (m.goal ? 32 : 0) | (m.guard > 0 ? 64 : 0),
        ]),
        g: [this.goal.kind, this.goal.left, this.goal.total],
        pl: this.plates.map((o) => [o.x, o.y, o.until > this.time ? 1 : 0]),
        o: this.loot.map((o) => [o.id, o.kind, r(o.x), r(o.y)]),
      });
      if (this.dark) {
        message.d = [heroes.map((p) => r(p.torch * 100) / 100), this.bowls.map((o) => [o.x, o.y, o.lit ? 1 : 0])];
      }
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
      t: 'me', gold: Math.floor(p.profile.gold), forever: p.profile.forever, cards: p.cards, offer: p.offer, picks: p.picks, dice: p.dice ?? 0,
      panel: p.panel ? { kind: p.panel, deals: STOCK[p.panel].map((id) => [id, this.priceOf(p, id), p.used[id] ? 1 : 0]) } : null,
      speed: p.speed, range: p.range, kind: p.kind, dashPause: p.dashPause, skills: this.unlocked(p),
      kept: this.phase === 'camp' ? this.heroOf(p.profile)?.cards ?? null : null,
    };
  }

  /**
   * Gold and permanent upgrades for the save file.
   *
   * @returns {object} JSON-serializable data for the constructor.
   */
  save() {
    this.keepRun();
    return { record: this.record, run: this.checkpoint, tally: this.tally.save(), ...(!this.home && { profiles: [...this.profiles.values()] }) };
  }

  /* ---------- Interrupting and continuing a run ---------- */

  /** What a profile has collected in the current or interrupted run, or `null`. */
  heroOf(profile) {
    const id = this.phase === 'run' ? this.runId : this.checkpoint?.id;
    return id && Object.hasOwn(profile.heroes, id) ? profile.heroes[id] : null;
  }

  /** Keeps cards, level and the floor together. If only one of them went back in time, gold and cards would drift apart. */
  keepRun() {
    if (this.phase !== 'run') {
      return;
    }
    const heroes = [...this.players.values()];
    heroes.filter((p) => !p.bot).forEach((p) => this.remember(p));
    const at = heroes.find((p) => p.hp > 0) ?? heroes[0];
    const pick = (o, keys) => Object.fromEntries(keys.filter((key) => o[key]).map((key) => [key, o[key]]));
    this.checkpoint = {
      id: this.runId, floor: this.floor, level: this.level, xp: this.xp, kills: this.kills, earned: this.earned,
      place: at && {
        crowd: heroes.length, x: at.x, y: at.y, quirk: this.quirk, map: this.map, goal: this.goal, seen: this.seen, exitOpen: this.exitOpen,
        plates: this.plates, waves: this.waves, loot: this.loot, bowls: this.bowls,
        monsters: this.monsters.filter((m) => m.hp > 0).map((m) => ({ type: m.type, phase: m.phase, ...pick(m, [...MONSTER_NUMBERS, ...MONSTER_FLAGS, 'nest']) })),
      },
    };
  }

  /** Checks an interrupted floor from a save file. Without a usable one the floor is dug again. */
  cleanPlace(place) {
    const numbers = (o, keys) => keys.every((key) => o[key] === undefined || Number.isFinite(o[key]));
    const list = (value, valid) => Array.isArray(value) && value.every((o) => o && valid(o));
    const map = place?.map;
    const { goal } = place ?? {};
    const inside = (o) => Number.isFinite(o.x) && Number.isFinite(o.y) && o.x > 0 && o.y > 0 && o.x < map.w * map.tile && o.y < map.h * map.tile;
    const usable = map && Number.isInteger(map.w) && Number.isInteger(map.h) && map.tile === 48 && typeof map.cells === 'string' && map.cells.length === map.w * map.h
      && REGIONS[map.biome] && list(map.rooms, (o) => numbers(o, ['x', 'y', 'w', 'h']) && Array.isArray(o.links)) && map.rooms.some((o) => o.kind === 'exit') && Array.isArray(map.torches)
      && inside(place) && Object.hasOwn(QUIRKS, place.quirk) && goal && ['guard', 'keys', 'nests', 'boss'].includes(goal.kind) && Number.isInteger(goal.left) && Number.isInteger(goal.total)
      && Array.isArray(place.seen) && place.seen.every((n) => map.rooms[n]) && place.crowd > 0
      && [place.plates, place.waves, place.bowls].every((o) => list(o, (e) => map.rooms[e.room])) && list(place.loot, inside)
      && list(place.monsters, (m) => (Object.hasOwn(MONSTERS, m.type) || Object.hasOwn(BOSSES, m.type)) && inside(m) && map.rooms[m.room ?? 0] && m.hp > 0 && m.max > 0 && numbers(m, MONSTER_NUMBERS));
    return usable ? place : null;
  }

  /** Puts everybody back on the interrupted floor. The monsters fall asleep, so nobody is attacked while still loading. */
  returnTo(place) {
    this.floor++;
    this.map = structuredClone(place.map);
    this.region = REGIONS[this.map.biome];
    const { quirk, goal, seen, exitOpen, waves, loot, bowls, plates, monsters } = structuredClone(place);
    Object.assign(this, { quirk, goal, seen, exitOpen: exitOpen === true, waves, loot, bowls, dark: quirk === 'dunkel', plates: plates.map((o) => ({ ...o, until: 0 })), shots: [], zones: [], flowWait: 0, exitHold: 0 });
    // The group may have a different size now.
    const others = this.players.size - 1;
    const tough = (1 + 0.52 * others) / (1 + 0.52 * (place.crowd - 1));
    const fierce = (1 + 0.15 * others) / (1 + 0.15 * (place.crowd - 1));
    this.monsters = monsters.map((m) => {
      const [hp, speed, damage, range, pause, radius, xp] = MONSTERS[m.type] ?? BOSSES[m.type];
      return {
        max: hp, speed, damage, range, pause, radius, xp, room: 0, boss: false, phase: 0, ...m, hp: m.hp * (m.prop ? 1 : tough), ...(!m.prop && { max: m.max * tough }), damage: (m.damage ?? 0) * fierce, ...this.calm(),
      };
    });
    this.nextId = Math.max(this.nextId, ...[...monsters, ...loot].map((o) => (o.id ?? 0) + 1));
    let index = 0;
    for (const p of this.players.values()) {
      const turn = index * 2.4;
      const [x, y] = this.freeSpot(place.x + (index ? Math.cos(turn) * 34 : 0), place.y + (index ? Math.sin(turn) * 34 : 0), 15);
      index++;
      const hero = p.bot ? null : this.heroOf(p.profile);
      Object.assign(p, { x, y, vx: 0, vy: 0, dash: 0, safe: 3, revive: 0, spin: 0, panel: '', torch: 1, touched: true });
      p.hp = p.max * Math.max(0.3, hero?.health || 1);
    }
    this.events.push(['floor', this.floor, this.quirk, this.goal.kind, this.goal.total]);
    this.freshMap = true;
  }

  /** State of a monster that has not noticed anybody yet. */
  calm() {
    return { vx: 0, vy: 0, wait: 0.5 + this.random() * 0.8, awake: false, windup: 0, frozen: 0, poison: 0, poisonBy: null, dash: 0, mode: 0, special: 3, guard: 0 };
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
    this.dark = false;
    this.bowls = [];
    for (const p of this.players.values()) {
      p.returned = !p.bot && Boolean(this.heroOf(p.profile));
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
    const from = this.checkpoint ?? { id: `r${Date.now()}-${Math.floor(Math.random() * 1e6)}`, floor: 1, level: 1, xp: 0, kills: 0, earned: 0 };
    this.runId = from.id;
    this.tally.begin(this.runId);
    this.level = from.level;
    this.xp = from.xp;
    this.floor = from.floor - 1;
    this.kills = from.kills;
    this.earned = from.earned;
    for (const p of this.players.values()) {
      this.equip(p, from.floor);
      p.hp = p.max;
      this.offerCards(p);
    }
    if (from.place) {
      this.returnTo(from.place);
    } else {
      this.nextFloor();
    }
    this.dirty = true;
  }

  /** Dark floors come early enough to be seen, and the count has his arena without light. */
  chooseQuirk() {
    if (isArena(this.floor)) {
      return REGIONS[biomeOf(this.floor)].boss === 'graf' ? 'dunkel' : '';
    }
    if (this.floor === 3 || (this.floor > 3 && this.random() < 0.3)) {
      return 'dunkel';
    }
    const others = Object.keys(QUIRKS).filter((id) => id && id !== 'dunkel');
    return this.floor > 1 && this.random() < 0.6 ? others[Math.floor(this.random() * others.length)] : '';
  }

  nextFloor() {
    this.floor++;
    if (this.floor > this.record) {
      this.record = this.floor;
      this.changed = true;
    }
    this.quirk = this.chooseQuirk();
    this.dark = this.quirk === 'dunkel';
    this.bowls = [];
    this.map = digFloor(this.floor, this.random);
    this.region = REGIONS[biomeOf(this.floor)];
    this.plates = [];
    this.waves = [];
    this.goal = this.chooseGoal();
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
      Object.assign(p, this.startPoint(index++), { vx: 0, vy: 0, dash: 0, safe: 2, revive: 0, spin: 0, panel: '', used: {}, torch: 1, touched: true });
      p.hp = p.hp <= 0 ? p.max * 0.5 : Math.min(p.max, p.hp + p.max * 0.25);
    }
    this.map.rooms.forEach((room, i) => this.furnish(room, i));
    this.events.push(['floor', this.floor, this.quirk, this.goal.kind, this.goal.total]);
    this.freshMap = true;
    this.keepRun();
    this.changed = true;
  }

  /** Keeps the cards of a hero in the profile, so that they are still there after a break. */
  remember(p) {
    const { heroes } = p.profile;
    delete heroes[this.runId];
    heroes[this.runId] = {
      level: this.level, kind: p.kind, floor: this.floor, health: Math.max(0, p.hp / p.max), used: Object.keys(p.used), offer: p.offer ? [...p.offer] : null, offerFine: Boolean(p.offer?.fine), cards: { ...p.cards },
      ...Object.fromEntries(RUN_FIELDS.map((field) => [field, p[field] ?? 0])),
    };
    // Everybody can be in several unfinished runs, one per lobby. The oldest ones are forgotten.
    for (const run of Object.keys(heroes).slice(0, -HERO_LIMIT)) {
      delete heroes[run];
    }
  }

  /** Gives a hero the cards from earlier in this run; newcomers catch up with most of what the others have. */
  equip(p, floor) {
    const hero = Object.hasOwn(p.profile.heroes, this.runId) ? p.profile.heroes[this.runId] : null;
    const known = hero !== null;
    p.returned = known;
    p.kind = (known && hero.kind) || p.kind;
    p.cards = known ? { ...hero.cards } : {};
    p.offer = null;
    p.used = known && hero.floor === floor ? Object.fromEntries((hero.used ?? []).map((id) => [id, true])) : {};
    for (const field of RUN_FIELDS) {
      p[field] = known ? hero[field] ?? 0 : 0;
    }
    if (known) {
      p.picks += Math.max(0, this.level - hero.level);
      // The same cards as before the break, otherwise reloading the page would be a free shuffle.
      p.offer = hero.offer && p.picks > 0 ? Object.assign([...hero.offer], { fine: hero.offerFine }) : null;
    } else {
      const ever = p.profile.forever;
      Object.assign(p, { picks: Math.floor((this.level - 1) * 0.8) + (ever.start ?? 0), spare: ever.leben2 ?? 0, dice: ever.wuerfel ?? 0 });
    }
    this.outfit(p);
  }

  cleanHero(hero) {
    const count = (value) => (Number.isInteger(value) && value > 0 ? value : 0);
    const known = (list, table) => (Array.isArray(list) ? list.filter((id) => typeof id === 'string' && Object.hasOwn(table, id)) : []);
    const offer = known(hero?.offer, CARDS);
    return {
      level: count(hero?.level), kind: Object.hasOwn(CLASSES, hero?.kind) ? hero.kind : '', floor: count(hero?.floor), health: hero?.health > 0 && hero.health <= 1 ? hero.health : 0,
      used: known(hero?.used, DEALS), offer: offer.length > 0 ? offer : null, offerFine: hero?.offerFine === true, ...Object.fromEntries(RUN_FIELDS.map((field) => [field, count(hero?.[field])])),
      cards: Object.fromEntries(Object.entries(hero?.cards ?? {}).filter(([id, n]) => Object.hasOwn(CARDS, id) && count(n)).map(([id, n]) => [id, Math.min(CARDS[id][3], n)])),
    };
  }

  startPoint(index) {
    const [x, y] = this.middle(this.map.rooms[0]);
    return { x: x + Math.cos(index * 2.4) * (index ? 44 : 0), y: y + Math.sin(index * 2.4) * (index ? 44 : 0) };
  }

  middle(room) {
    return [(room.x + room.w / 2) * this.map.tile, (room.y + room.h / 2) * this.map.tile];
  }

  /** Even floors end with the boss of the region, on the others the way to the stairs varies. */
  chooseGoal() {
    if (isArena(this.floor)) {
      return { kind: 'boss', left: 1, total: 1 };
    }
    const kind = this.floor === 1 ? 'guard' : ['guard', 'keys', 'nests'][Math.floor(this.random() * 3)];
    const fights = this.map.rooms.filter((room) => room.kind === 'fight');
    if (kind === 'guard') {
      return { kind, left: 1, total: 1 };
    }
    fights.sort(() => this.random() - 0.5).slice(0, 3).forEach((room) => {
      room.goal = true;
    });
    const total = Math.min(3, fights.length);
    return { kind, left: total, total };
  }

  furnish(room, index) {
    const [x, y] = this.middle(room);
    const { kind } = this.goal;
    if (this.dark) {
      this.placeBowls(room, index);
    }
    if (room.kind !== 'start' && room.kind !== 'exit') {
      this.placeProps(room, index);
    }
    if (room.kind === 'start') {
      return;
    }
    if (['chest', 'well', 'shop', 'altar', 'trap', 'ambush'].includes(room.kind)) {
      this.loot.push({ id: this.nextId++, kind: { trap: 'chest', ambush: 'bell' }[room.kind] ?? room.kind, x, y, room: index });
    }
    if (room.kind === 'plates') {
      for (const [px, py] of [[1.5, 1.5], [room.w - 1.5, room.h - 1.5], [room.w - 1.5, 1.5], [1.5, room.h - 1.5]]) {
        this.plates.push({ x: (room.x + px) * this.map.tile, y: (room.y + py) * this.map.tile, until: 0, room: index });
      }
    }
    if (['shop', 'altar', 'well', 'plates', 'ambush'].includes(room.kind)) {
      return;
    }
    if (room.kind === 'exit') {
      if (kind === 'boss') {
        this.spawn(this.region.boss, x, y, index).goal = true;
        return;
      }
      if (kind === 'guard') {
        this.toughen(this.spawn(this.region.elite, x, y, index), 190, 9).goal = true;
      }
    }
    if (room.kind === 'elite') {
      this.toughen(this.spawn(this.region.elite, x, y, index), 130, 8);
    }
    if (room.goal) {
      // A key bearer or a nest, on top of the usual inhabitants.
      const m = kind === 'keys' ? this.toughen(this.spawn(this.region.elite, x, y, index), 85, 4) : this.spawn('nest', x, y, index);
      m.goal = true;
    }
    this.populate(room, index, { chest: 0.7, elite: 0.5, trap: 0.35, exit: 0.6 }[room.kind] ?? (room.goal ? 0.75 : 1), false);
  }

  /** Bowls to light on dark floors. The first one already burns, so everybody sees what they are for. */
  placeBowls(room, index) {
    const big = room.w * room.h > 300;
    const spots = room.kind === 'start' ? [[0.5, 0.2]] : big ? [[0.12, 0.5], [0.5, 0.12], [0.88, 0.5], [0.5, 0.88]] : [[0.25, 0.3], [0.75, 0.7]];
    for (const [u, v] of spots) {
      const [x, y] = this.freeSpot((room.x + room.w * u) * this.map.tile, (room.y + room.h * v) * this.map.tile, 16);
      this.bowls.push({ x: Math.round(x), y: Math.round(y), lit: room.kind === 'start', room: index });
    }
  }

  /** Torches burn down, bowls light them again and the other way round. */
  stepDark(dt) {
    if (!this.dark) {
      return;
    }
    for (const p of this.players.values()) {
      p.torch = Math.max(0, p.torch - dt / TORCH_TIME);
      const bowl = p.hp > 0 && this.bowls.find((o) => Math.hypot(o.x - p.x, o.y - p.y) < 74);
      if (bowl && !bowl.lit && p.torch > 0) {
        bowl.lit = true;
        this.events.push(['light', bowl.x, bowl.y]);
        this.earn(2 + this.floor * 0.4);
      }
      if (bowl?.lit) {
        p.torch = 1;
      }
    }
  }

  /** Whether a place is in the light. Without darkness it always is. */
  isLit(x, y) {
    return !this.dark || this.bowls.some((o) => o.lit && Math.hypot(o.x - x, o.y - y) < BOWL_LIGHT * 0.8)
      || [...this.players.values()].some((p) => p.hp > 0 && Math.hypot(p.x - x, p.y - y) < (p.torch > 0 ? NO_LIGHT + (TORCH_LIGHT - NO_LIGHT) * Math.sqrt(p.torch) : NO_LIGHT) * 0.8);
  }

  /** Fills a room with monsters of the region that suit the size of the group. */
  populate(room, index, share, awake) {
    const count = Math.min(26, Math.round((3.2 + this.floor * 0.5 + this.players.size * 1.5) * share * (this.quirk === 'horde' ? 1.9 : 1)));
    const crowd = Object.entries({ ...this.region.crowd, ...(this.dark && { schatten: 6 }) });
    for (let i = 0; i < count; i++) {
      let rest = this.random() * crowd.reduce((sum, [, weight]) => sum + weight, 0);
      const [type] = crowd.find(([, weight]) => (rest -= weight) < 0) ?? crowd[0];
      const [x, y] = this.spotIn(room);
      const m = this.spawn(type, x, y, index);
      if (awake) {
        m.awake = true;
        m.wait += 0.6;
        this.events.push(['puff', Math.round(x), Math.round(y)]);
      }
    }
  }

  /** Random walkable place inside a room. */
  spotIn(room) {
    for (let i = 0; i < 30; i++) {
      const x = (room.x + 0.8 + this.random() * (room.w - 1.6)) * this.map.tile;
      const y = (room.y + 0.8 + this.random() * (room.h - 1.6)) * this.map.tile;
      if (![-20, 20].some((d) => this.solid(x + d, y) || this.solid(x, y + d))) {
        return [x, y];
      }
    }
    return this.middle(room);
  }

  placeProps(room, index) {
    const barrels = room.kind === 'fight' || room.kind === 'elite' ? Math.floor(this.random() * 4) : 0;
    const crates = Math.floor(this.random() * 3);
    for (let i = 0; i < barrels + crates; i++) {
      const [x, y] = this.spotIn(room);
      const [cx, cy] = this.middle(room);
      if (Math.hypot(x - cx, y - cy) > 90) {
        const prop = this.spawn(i < barrels ? 'fass' : 'kiste', x, y, index);
        Object.assign(prop, { prop: true, max: 8, hp: 8 });
      }
    }
  }

  /** Turns an ordinary monster into a big one with fixed health for the first floor. */
  toughen(m, health, xp) {
    m.elite = true;
    m.max = health * TOUGH[this.difficulty] * healthOn(this.floor) * (1 + 0.75 * (this.players.size - 1));
    m.hp = m.max;
    m.radius *= 1.5;
    m.damage *= 1.4;
    m.xp = xp;
    return m;
  }

  spawn(type, x, y, room) {
    const [hp, speed, damage, range, pause, radius, xp] = MONSTERS[type] ?? BOSSES[type];
    const boss = Object.hasOwn(BOSSES, type);
    const others = this.players.size - 1;
    const crowd = boss ? 1 + 0.75 * others : 1 + 0.52 * others;
    const max = hp * (boss ? BOSS_HEALTH : 1) * TOUGH[this.difficulty] * healthOn(this.floor) * crowd * (this.quirk === 'horde' && !boss ? 0.6 : 1);
    const m = {
      id: this.nextId++, type, x, y, hp: max, max, speed: speed * (0.92 + this.random() * 0.16) * (this.quirk === 'mond' ? 1.25 : 1), damage: damage * FIERCE[this.difficulty] * (1 + others * 0.15) * damageOn(this.floor),
      range, pause, radius, xp, room, boss, phase: 0, ...this.calm(),
    };
    [m.x, m.y] = this.freeSpot(x, y, Math.min(radius, 20));
    this.monsters.push(m);
    return m;
  }

  cell(x, y) {
    return this.map.cells[Math.floor(y / this.map.tile) * this.map.w + Math.floor(x / this.map.tile)] ?? '#';
  }

  /** Nearest place where a figure of this size does not touch anything solid. */
  freeSpot(x, y, radius) {
    const { tile, w, h } = this.map;
    const r = radius + 1;
    if (![[-r, -r], [r, -r], [-r, r], [r, r]].some(([dx, dy]) => this.solid(x + dx, y + dy))) {
      return [x, y];
    }
    let best = null;
    let nearest = Infinity;
    for (let cy = 0; cy < h; cy++) {
      for (let cx = 0; cx < w; cx++) {
        const px = (cx + 0.5) * tile;
        const py = (cy + 0.5) * tile;
        const distance = Math.hypot(px - x, py - y);
        if (distance < nearest && !this.solid(px, py)) {
          nearest = distance;
          best = [px, py];
        }
      }
    }
    return best;
  }

  /** Puts something down where the heroes can pick it up, even if a ghost lost it inside a wall. */
  drop(kind, x, y) {
    const [fx, fy] = this.freeSpot(x, y, 14);
    this.loot.push({ id: this.nextId++, kind, x: fx, y: fy });
  }

  /** Whether nobody can stand there: walls, pillars and pits. */
  solid(x, y) {
    return !WALKABLE.includes(this.cell(x, y));
  }

  /** Whether sight and shots end there. They pass over pits. */
  opaque(x, y) {
    const cell = this.cell(x, y);
    return cell === '#' || cell === 'O';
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
          if (m.room === index && !m.awake && !m.prop) {
            m.awake = true;
            if (m.boss) {
              this.events.push(['boss', m.type]);
            }
          }
        }
      }
    }
  }

  /** Spikes, pressure plates, ambushes and the menus of trader and altar. */
  stepRooms(dt) {
    const spikes = this.time % SPIKE_PERIOD < SPIKE_TIME;
    const heroes = [...this.players.values()].filter((p) => p.hp > 0);
    if (spikes) {
      for (const p of heroes) {
        if (p.spiked <= 0 && this.cell(p.x, p.y) === '^') {
          p.spiked = 1;
          this.hurt(p, 9 * damageOn(this.floor));
        }
      }
      for (const m of this.monsters) {
        if (m.hp > 0 && !m.boss && !m.prop && !FLYING.has(m.type) && !(m.spiked > this.time) && this.cell(m.x, m.y) === '^') {
          m.spiked = this.time + 1;
          m.hp = Math.max(1, m.hp - 10 * healthOn(this.floor));
          this.events.push(['hit', Math.round(m.x), Math.round(m.y), Math.round(10 * healthOn(this.floor)), 0, 0]);
        }
      }
    }
    for (const plate of this.plates) {
      if (heroes.some((p) => Math.hypot(p.x - plate.x, p.y - plate.y) < 34)) {
        if (plate.until < this.time) {
          this.events.push(['plate', plate.x, plate.y]);
        }
        plate.until = this.time + 5;
      }
    }
    if (this.plates.length > 0 && this.plates.every((plate) => plate.until > this.time)) {
      const [x, y] = this.middle(this.map.rooms[this.plates[0].room]);
      this.plates = [];
      this.loot.push({ id: this.nextId++, kind: 'gem', x, y });
      this.events.push(['solved', Math.round(x), Math.round(y)]);
    }
    for (const trap of [...this.waves]) {
      if (this.monsters.some((m) => m.room === trap.room && !m.prop)) {
        continue;
      }
      trap.pause -= dt;
      if (trap.pause > 0) {
        continue;
      }
      if (trap.left > 0) {
        trap.left--;
        trap.pause = 0.8;
        this.populate(this.map.rooms[trap.room], trap.room, 0.7, true);
        this.events.push(['wave', trap.total - trap.left, trap.total]);
      } else {
        this.waves.splice(this.waves.indexOf(trap), 1);
        const [x, y] = this.middle(this.map.rooms[trap.room]);
        this.loot.push({ id: this.nextId++, kind: 'gem', x, y });
        this.events.push(['solved', Math.round(x), Math.round(y)]);
      }
    }
    for (const p of this.players.values()) {
      p.spiked -= dt;
      const place = p.hp > 0 ? this.loot.find((o) => STOCK[o.kind] && Math.hypot(o.x - p.x, o.y - p.y) < 105)?.kind ?? '' : '';
      if (place !== p.panel) {
        p.panel = place;
        p.touched = true;
      }
    }
  }

  priceOf(p, id) {
    return Math.round(DEALS[id][3] * (1 + 0.16 * (this.floor - 1)) * (1 - 0.1 * (p.profile.forever.rabatt ?? 0)));
  }

  /** One purchase of the trader or one bargain with the altar; each only once per floor. */
  makeDeal(p, id) {
    if (!STOCK[p.panel].includes(id) || p.used[id] || this.priceOf(p, id) > p.profile.gold) {
      return;
    }
    p.profile.gold -= this.priceOf(p, id);
    this.changed = true;
    // The altar grants a single wish.
    for (const other of p.panel === 'altar' ? STOCK.altar : [id]) {
      p.used[other] = true;
    }
    if (id === 'trank') {
      p.hp = p.max;
    } else if (id === 'wuerfel') {
      p.dice++;
    } else if (id === 'fluch') {
      p.curse++;
    } else if (id === 'gier') {
      const altar = this.loot.find((o) => o.kind === 'altar');
      const m = this.toughen(this.spawn(this.region.elite, altar.x, altar.y + 70, altar.room), 110, 6);
      m.awake = true;
      m.greedy = true;
      this.events.push(['puff', Math.round(m.x), Math.round(m.y)]);
    } else {
      p.blood += id === 'blut' ? 1 : 0;
      p.fine++;
      p.picks++;
      this.offerCards(p);
    }
    this.outfit(p);
    this.events.push(['deal', p.id, id]);
  }

  /** Distance of every tile to the nearest goal, so that everybody finds the way around corners. */
  flood(goals) {
    const { w, tile, cells } = this.map;
    const distance = new Int16Array(cells.length).fill(-1);
    const queue = [];
    for (const goal of goals) {
      const cell = Math.floor(goal.y / tile) * w + Math.floor(goal.x / tile);
      if (WALKABLE.includes(cells[cell]) && distance[cell] < 0) {
        distance[cell] = 0;
        queue.push(cell);
      }
    }
    for (const cell of queue) {
      for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
        if (WALKABLE.includes(cells[next]) && distance[next] < 0) {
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
      if (this.opaque(a.x + ((b.x - a.x) * i) / steps, a.y + ((b.y - a.y) * i) / steps)) {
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
    if (!this.exitOpen && this.goal.left <= 0) {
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
    for (const p of this.players.values()) {
      delete p.profile.heroes[this.runId];
    }
    const bonus = Math.round(this.floor * 10 * REWARD[this.difficulty]);
    for (const p of this.players.values()) {
      p.profile.gold += bonus;
    }
    this.summary = { floor: this.floor, kills: this.kills, gold: Math.round(this.earned) + bonus, level: this.level, awards: [
      ...this.tally.award('damage', (name, n) => `⚔️ Abrissbirne: ${name} mit ${n} Schaden`),
      ...this.tally.award('heal', (name, n) => `💚 Seelsorge: ${name} mit ${n} Heilung`),
      ...this.tally.award('taken', (name, n) => `🧱 Prellbock: ${name} hat ${n} Schaden eingesteckt`),
      ...this.tally.award('saves', (name, n) => `🚑 Rettungsdienst: ${name}, ${n} Mal wiederbelebt`),
      ...this.tally.award('downs', (name, n) => `😵 Bodenkontakt: ${name}, ${n} Mal umgefallen`),
    ] };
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
    p.max = Math.max(20, Math.round((base.hp + card('leben') * 25) * (1 + ever('leben') * 0.06) * (1 + card('riese') * 0.6) * 0.5 ** card('glas') - (p.blood ?? 0) * 20));
    p.hp = p.hp === undefined ? p.max : p.hp > 0 ? Math.max(1, Math.min(p.max, p.hp + Math.max(0, p.max - before))) : p.hp;
    p.damage = base.damage * (1 + card('kraft') * 0.18) * (1 + ever('kraft') * 0.05) * (1 + card('riese') * 0.25) * 2 ** card('glas') * 1.3 ** (p.curse ?? 0);
    p.rate = base.rate / ((1 + card('tempo') * 0.14 + card('zeit') * 0.45) * (1 + ever('tempo') * 0.03));
    p.speed = Math.round(base.speed * (1 + card('beine') * 0.08 + card('zeit') * 0.1 - card('riese') * 0.08) * (1 + ever('beine') * 0.02));
    p.range = Math.round(base.range * (1 + card('weite') * 0.15));
    p.armor = (1 - card('panzer') * 0.1) * (1 - ever('panzer') * 0.03) * 1.25 ** (p.curse ?? 0);
    p.care = 1 + ever('pflege') * 0.08;
    p.crit = 0.05 + card('krit') * 0.1 + ever('krit') * 0.03;
    p.power = 1 + card('drama') * 0.3;
    p.skillPause = base.skill * 0.87 ** card('skill') * 0.97 ** ever('skill');
    p.dashPause = 2.6 * 0.75 ** card('dash') * 0.7 ** ever('rolle');
    for (const [key, value] of Object.entries({ wait: 0, skillWait: 0, dashWait: 0, dash: 0, dx: 1, dy: 0, face: 0, safe: 0, spin: 0, revive: 0, orbit: 0, spare: 0, dice: 0, fine: 0, blood: 0, curse: 0, swing: 0, bubble: 0, spiked: 0, pet: 0, meteor: 3, swings: 0, rage: 0, rageBonus: 0, haste: 0, bless: 0, lock: 0 })) {
      p[key] ??= value;
    }
    p.waits ??= [0, 0, 0];
    p.touched = true;
  }

  offerCards(p, before = []) {
    if (p.offer || p.picks <= 0) {
      return;
    }
    const fine = p.fine > 0;
    p.fine -= fine ? 1 : 0;
    const luck = (p.cards.keks ?? 0) + (p.profile.forever.glueck ?? 0) * 0.7 + (this.quirk === 'markt' ? 3 : 0);
    const weights = [fine ? 0 : 70, 24 + luck * 7, 3 + luck * 1.6 + this.floor * 0.3];
    const usable = Object.keys(CARDS).filter((id) => (p.cards[id] ?? 0) < CARDS[id][3] && (!CARDS[id][5] || CARDS[id][5] === p.kind));
    // Shuffling promises other cards, so the old ones only come back if there is nothing else.
    const others = usable.filter((id) => !before.includes(id));
    const open = others.length > 3 ? others : usable;
    const offer = [];
    while (offer.length < 3 + (p.profile.forever.wahl ?? 0) && open.length > 0) {
      let rest = this.random() * weights.reduce((sum, weight) => sum + weight, 0);
      const rarity = weights.findIndex((weight) => (rest -= weight) < 0);
      // If a rarity is used up, any other card does.
      const pool = open.filter((id) => CARDS[id][4] === rarity);
      const id = (pool.length > 0 ? pool : open)[Math.floor(this.random() * (pool.length || open.length))];
      open.splice(open.indexOf(id), 1);
      offer.push(id);
    }
    p.offer = offer;
    p.offer.fine = fine;
    p.touched = true;
  }

  takeCard(p, id) {
    p.cards[id] = (p.cards[id] ?? 0) + 1;
    p.picks--;
    p.offer = null;
    p.spare += id === 'phoenix' ? 1 : 0;
    this.changed = true;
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
        const risen = p.revive < 1;
        for (const o of risen ? [] : helpers.length > 0 ? helpers : [p.rescuer]) {
          this.tally.add(o?.tally, 'saves', 1);
        }
        p.rescuer = null;
        p.spare -= risen ? 1 : 0;
        p.revive = 0;
        p.hp = p.max * 0.45;
        p.safe = 2;
        if (risen) {
          this.events.push(['boom', Math.round(p.x), Math.round(p.y), 200]);
          this.blast(p, p.x, p.y, 200, p.damage * 4);
        }
        this.events.push(['up', p.id]);
      }
      return;
    }
    if (p.bot) {
      this.think(p, dt);
    }
    p.wait -= dt;
    p.skillWait -= dt;
    p.lock = Math.max(0, p.lock - dt);
    p.dashWait -= dt;
    p.waits = p.waits.map((wait) => Math.max(0, wait - dt));
    p.rage = Math.max(0, p.rage - dt);
    p.haste = Math.max(0, p.haste - dt);
    p.wait -= p.haste > 0 ? dt * 0.9 : 0;
    if (p.bless > 0) {
      p.bless -= dt;
      this.heal(p, p.max * 0.04 * dt, p.blessedBy);
    }
    p.safe = Math.max(0, p.safe - dt);
    p.swing -= dt;
    p.bubble -= dt;
    this.heal(p, (p.cards.regen ?? 0) * dt, p);
    this.stepHelpers(p, dt);
    const rolling = p.dash > 0;
    const length = Math.hypot(p.ix, p.iy);
    moveHero(p, length > 1 ? [p.ix / length, p.iy / length] : [p.ix, p.iy], this.map, dt);
    if (rolling && p.dash <= 0 && p.cards.sohle) {
      this.events.push(['boom', Math.round(p.x), Math.round(p.y), 95]);
      this.blast(p, p.x, p.y, 95, p.damage * 1.5 * p.cards.sohle);
    }

    if (p.spin > 0) {
      p.spin -= dt;
      p.spinHit = (p.spinHit ?? 0) - dt;
      if (p.spinHit <= 0) {
        p.spinHit = 0.22;
        this.blast(p, p.x, p.y, 105, p.damage * 0.85 * p.power);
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
    } else {
      if (length > 0.1) {
        p.face = Math.atan2(p.iy, p.ix);
      }
      // Without enemies the hero smashes crates on the way, but never touches a barrel.
      const crate = p.wait <= 0 && this.monsters.find((m) => m.type === 'kiste' && Math.hypot(m.x - p.x, m.y - p.y) < 78);
      if (crate) {
        p.wait = p.rate;
        p.face = Math.atan2(crate.y - p.y, crate.x - p.x);
        this.attack(p);
      }
    }
  }

  /** Heals a hero. It counts for `by`; hearts and wells are nobody's merit. */
  heal(p, amount, by = null) {
    if (p.hp > 0) {
      const before = p.hp;
      p.hp = Math.min(p.max, p.hp + amount * p.care);
      this.tally.add(by?.tally, 'heal', p.hp - before);
    }
  }

  /** Takes health from a monster and counts it for a hero. More than the monster has left does not count. */
  wound(p, m, amount) {
    if (m.guard > 0) {
      return;
    }
    if (!m.prop) {
      const real = Math.min(amount, Math.max(0, m.hp));
      this.tally.add(p.tally, 'damage', real);
      this.tally.add(p.tally, 'boss', m.boss ? real : 0);
    }
    m.hp -= amount;
  }

  /** The hamster and the meteorites attack on their own. */
  stepHelpers(p, dt) {
    if (p.cards.hamster) {
      p.pet -= dt;
      if (p.pet <= 0) {
        p.pet = 0.9;
        const target = this.nearestMonster(p, 340);
        if (target) {
          this.shoot(p, Math.atan2(target.y - p.y, target.x - p.x + 26), 480, p.damage * 0.4 * p.cards.hamster, { x: p.x - 26, y: p.y + 8, look: 'nut', life: 0.8 });
        }
      }
    }
    if (p.cards.meteor) {
      p.meteor -= dt;
      if (p.meteor <= 0) {
        const target = this.monsters.filter((m) => m.awake && !m.prop && Math.hypot(m.x - p.x, m.y - p.y) < 440).sort((a, b) => b.hp - a.hp)[0];
        p.meteor = target ? 5 : 0.5;
        if (target) {
          this.zone(target.x, target.y, 105, 0.7, p.damage * 5, p);
        }
      }
    }
  }

  nearestMonster(p, range) {
    let best = null;
    let nearest = range;
    for (const m of this.monsters) {
      const distance = Math.hypot(m.x - p.x, m.y - p.y) - m.radius;
      if (m.hp > 0 && !m.prop && distance < nearest && (distance < NO_LIGHT || this.isLit(m.x, m.y)) && this.sees(p, m)) {
        nearest = distance;
        best = m;
      }
    }
    return best;
  }

  attack(p) {
    const more = p.cards.mehr ?? 0;
    p.swings++;
    if (this.random() < (p.cards.zugabe ?? 0) * 0.15) {
      p.wait = 0.09;
    }
    if (p.cards.chaos && p.swings % 6 === 0) {
      for (let i = 0; i < 10; i++) {
        this.shoot(p, (i / 10) * Math.PI * 2, 520, p.damage * 0.7, { look: 'nut', life: 0.5 });
      }
    }
    if (p.kind === 'ritter') {
      const hook = p.cards.haken && p.swings % 3 === 0 ? p.cards.haken : 0;
      if (p.cards.spiess) {
        this.shoot(p, p.face, 520, p.damage * 0.35 * p.cards.spiess, { look: 'wave', life: 0.42, pierce: 9 });
      }
      this.events.push(['slash', p.id, Math.round(p.face * 100) / 100, p.range]);
      const width = 1.05 + more * 0.5;
      for (const m of this.monsters) {
        const angle = Math.atan2(m.y - p.y, m.x - p.x) - p.face;
        if (Math.hypot(m.x - p.x, m.y - p.y) - m.radius < p.range && Math.abs(Math.atan2(Math.sin(angle), Math.cos(angle))) < width && this.sees(p, m)) {
          this.strike(p, m, p.damage * (1 + more * 0.12) * (1 + hook), false, 90 + hook * 260);
        }
      }
      return;
    }
    for (let i = 0; i <= more; i++) {
      const spread = (i - more / 2) * 0.17;
      this.shoot(p, p.face + spread, { jaeger: 640, magier: 400, heiler: 470 }[p.kind], p.damage * (more ? 0.78 : 1), {
        splash: p.kind === 'magier' ? 62 * (1 + 0.3 * (p.cards.zunder ?? 0)) : 0, pierce: p.cards.spiess ?? 0, bounce: p.cards.prall ?? 0,
      });
    }
  }

  shoot(owner, angle, speed, damage, { splash = 0, foe = false, pierce = 0, bounce = 0, look = foe ? 'foe' : owner.kind, x = owner.x, y = owner.y, life = foe ? 2.6 : (owner.range * 1.25) / speed, struck = [] } = {}) {
    const shot = {
      id: this.nextId++, owner, x: x + Math.cos(angle) * 16, y: y + Math.sin(angle) * 16, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
      damage, splash, foe, pierce, bounce, life, struck,
    };
    this.shots.push(shot);
    this.events.push(['shot', shot.id, Math.round(shot.x), Math.round(shot.y), Math.round(shot.vx), Math.round(shot.vy), look, Math.round(shot.life * 100) / 100]);
  }

  useSkill(p) {
    p.skillWait = p.skillPause;
    p.lock = LOCK;
    this.events.push(['skill', p.id, p.kind, Math.round(p.x), Math.round(p.y)]);
    if (p.kind === 'ritter') {
      p.spin = 1.7 + (p.cards.dreh ?? 0);
      p.safe = Math.max(p.safe, 0.5);
    } else if (p.kind === 'jaeger') {
      for (let i = 0; i < 16; i++) {
        this.shoot(p, p.face + (i / 16) * Math.PI * 2, 600, p.damage * 1.5 * p.power, { pierce: 1 });
      }
    } else if (p.kind === 'magier') {
      for (const m of this.monsters) {
        if (!m.prop && Math.hypot(m.x - p.x, m.y - p.y) < 240) {
          m.frozen = (m.boss ? 0.8 : 2.6) * p.power;
          this.strike(p, m, p.damage * 1.6 * p.power);
        }
      }
    } else {
      for (const o of this.players.values()) {
        if (Math.hypot(o.x - p.x, o.y - p.y) < 300) {
          if (o.hp > 0) {
            this.heal(o, (22 + o.max * 0.18) * p.power, p);
            o.safe = Math.max(o.safe, p.cards.engel ? 2 : 0);
          } else {
            o.revive += 0.5;
            o.rescuer = p;
          }
        }
      }
      this.blast(p, p.x, p.y, 170, p.damage * 1.6 * p.power);
    }
  }

  /** How many further abilities the class of a player has. Bots get along with the first one. */
  unlocked(p) {
    return p.bot ? 0 : p.profile.skills?.[p.kind] ?? 0;
  }

  /** Cooldown of a further ability; everything that speeds up the first one counts here, too. */
  pauseOf(p, index) {
    return (ABILITIES[p.kind][index][3] * p.skillPause) / CLASSES[p.kind].skill;
  }

  /** Uses a further ability. Without anything to aim at it stays ready. */
  cast(p, index) {
    if (index >= this.unlocked(p) || p.waits[index] > 0 || p.lock > 0) {
      return;
    }
    const near = (radius) => this.monsters.filter((m) => m.hp > 0 && !m.prop && Math.hypot(m.x - p.x, m.y - p.y) < radius + m.radius && (FLYING.has(m.type) || this.sees(p, m)))
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y));
    const friends = (radius) => [...this.players.values()].filter((o) => Math.hypot(o.x - p.x, o.y - p.y) < radius);
    const force = p.damage * p.power;
    const id = `${p.kind}${index}`;
    if (id === 'ritter0') {
      this.blast(p, p.x, p.y, 190, force * 2.5);
      near(190).forEach((m) => {
        m.frozen = Math.max(m.frozen ?? 0, m.boss ? 0.4 : 1.3);
      });
    } else if (id === 'ritter1') {
      friends(260).forEach((o) => {
        o.safe = Math.max(o.safe, o.hp > 0 ? 2.5 : 0);
      });
    } else if (id === 'ritter2') {
      friends(320).forEach((o) => Object.assign(o, { rage: 6, rageBonus: 0.4 * p.power }));
    } else if (id === 'jaeger0') {
      for (let i = -2; i <= 2; i++) {
        this.shoot(p, p.face + i * 0.16, 660, force * 1.6, { bounce: 4 });
      }
    } else if (id === 'jaeger1') {
      const targets = near(430).slice(0, 5);
      if (targets.length === 0) {
        return;
      }
      targets.forEach((m, i) => this.zone(m.x, m.y, 85, 0.45 + i * 0.1, force * 2.6, p));
    } else if (id === 'jaeger2') {
      p.haste = 6 * p.power;
    } else if (id === 'magier0') {
      const targets = near(350).slice(0, 8);
      if (targets.length === 0) {
        return;
      }
      this.events.push(['bolt', [p, ...targets].map((o) => [Math.round(o.x), Math.round(o.y)])]);
      targets.forEach((m) => this.strike(p, m, force * 2, true));
    } else if (id === 'magier1') {
      const [target] = near(460).sort((a, b) => b.hp - a.hp);
      if (!target) {
        return;
      }
      this.zone(target.x, target.y, 150, 0.8, force * 6, p);
    } else if (id === 'magier2') {
      const targets = near(340);
      if (targets.length === 0) {
        return;
      }
      for (const m of targets) {
        const distance = Math.hypot(m.x - p.x, m.y - p.y);
        // Along a free line of sight, so nobody ends up inside a wall.
        if (!m.boss && m.speed > 0 && distance > 95 && this.sees(p, m)) {
          m.x = p.x + ((m.x - p.x) / distance) * 95;
          m.y = p.y + ((m.y - p.y) / distance) * 95;
        }
        m.frozen = Math.max(m.frozen ?? 0, m.boss ? 0.6 : 2 * p.power);
        this.strike(p, m, force * 1.2, true);
      }
    } else if (id === 'heiler0') {
      for (let i = 0; i < 12; i++) {
        this.shoot(p, p.face + (i / 12) * Math.PI * 2, 500, force * 1.8, { pierce: 2 });
      }
    } else if (id === 'heiler1') {
      friends(320).forEach((o) => Object.assign(o, { rage: 7, rageBonus: 0.3 * p.power, bless: 7, blessedBy: p }));
    } else {
      for (const o of friends(600)) {
        if (o.hp <= 0) {
          Object.assign(o, { revive: 1, rescuer: p });
        } else {
          this.heal(o, o.max * 0.3 * p.power, p);
        }
      }
    }
    p.waits[index] = this.pauseOf(p, index);
    p.lock = LOCK;
    this.events.push(['cast', p.id, id, Math.round(p.x), Math.round(p.y)]);
  }

  blast(p, x, y, radius, damage) {
    for (const m of this.monsters) {
      if (m.hp > 0 && Math.hypot(m.x - x, m.y - y) < radius + m.radius) {
        this.strike(p, m, damage, true);
      }
    }
  }

  /** Bonus damage from cards that depend on the situation. */
  bonus(p, m) {
    const card = (id) => p.cards[id] ?? 0;
    if (m.type === 'schatten' && !this.isLit(m.x, m.y)) {
      return 0.25;
    }
    let factor = 1 + card('wut') * 0.5 * (1 - Math.max(0, p.hp) / p.max);
    factor += m.hp >= m.max ? card('ueber') * 0.5 : 0;
    factor += m.hp < m.max * 0.3 ? card('henker') * 0.6 : 0;
    factor += p.swing > 0 ? card('schwung') * 0.35 : 0;
    factor += p.rage > 0 ? p.rageBonus : 0;
    factor += Math.hypot(m.x - p.x, m.y - p.y) > 180 ? card('adler') * 0.25 : 0;
    for (const o of this.players.values()) {
      factor += o.cards.team && o.hp > 0 && Math.hypot(o.x - p.x, o.y - p.y) < 220 ? o.cards.team * 0.08 : 0;
    }
    return factor;
  }

  strike(p, m, damage, plain = false, shove = 90) {
    if (m.hp <= 0) {
      return;
    }
    const card = (id) => p.cards[id] ?? 0;
    if (m.guard > 0) {
      return;
    }
    const crit = this.random() < p.crit;
    const value = damage * this.bonus(p, m) * (crit ? 2.2 : 1) * (0.9 + this.random() * 0.2);
    this.wound(p, m, value);
    if (!m.prop) {
      this.tally.top(p.tally, 'best', value);
    }
    m.awake = !m.prop;
    this.events.push(['hit', Math.round(m.x), Math.round(m.y), Math.round(value), crit ? 1 : 0, p.id]);
    if (card('gift')) {
      m.poison = 3;
      m.poisonPower = p.damage * 0.12 * card('gift');
      m.poisonBy = p;
    }
    if (!plain) {
      if (card('brand') && m.poison < 3) {
        m.poison = 3;
        m.poisonPower = p.damage * 0.25 * card('brand');
        m.poisonBy = p;
      }
      if (card('licht')) {
        const weakest = [...this.players.values()].filter((o) => o.hp > 0).sort((a, b) => a.hp / a.max - b.hp / b.max)[0];
        if (weakest) {
          this.heal(weakest, card('licht'), p);
        }
      }
      if (this.random() < card('eis') * 0.12) {
        m.frozen = m.boss ? 0.4 : 1.3;
      }
      if (this.random() < card('blitz') * 0.15) {
        const near = this.monsters.filter((o) => o !== m && !o.prop && o.hp > 0 && Math.hypot(o.x - m.x, o.y - m.y) < 190).slice(0, 3);
        this.events.push(['bolt', [m, ...near].map((o) => [Math.round(o.x), Math.round(o.y)])]);
        near.forEach((o) => this.strike(p, o, damage * 0.7, true));
      }
      const push = m.boss || m.elite || m.prop || m.speed === 0 ? 0 : shove;
      const length = Math.hypot(m.x - p.x, m.y - p.y) || 1;
      m.vx += ((m.x - p.x) / length) * push;
      m.vy += ((m.y - p.y) / length) * push;
    }
    if (m.hp <= 0) {
      this.kill(p, m);
    }
  }

  /** Barrels hurt everybody around them, crates may hold something. */
  breakProp(p, m) {
    if (m.type === 'fass') {
      this.zone(m.x, m.y, 115, 0.28, 14 * damageOn(this.floor));
      this.zones.at(-1).blast = 48 * healthOn(this.floor);
      this.zones.at(-1).by = p;
    } else if (this.dark && this.random() < 0.5) {
      this.drop('fackel', m.x, m.y);
    } else if (this.random() < 0.25) {
      this.drop('heart', m.x, m.y);
    } else {
      this.earn(1.5 + this.floor * 0.3);
    }
  }

  kill(p, m) {
    if (m.dead) {
      return;
    }
    m.dead = true;
    m.hp = 0;
    if (m.prop) {
      this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
      this.breakProp(p, m);
      return;
    }
    this.kills++;
    this.tally.add(p.tally, 'kills', 1);
    this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
    this.heal(p, (p.cards.vampir ?? 0) * 2, p);
    p.skillWait -= (p.cards.uhr ?? 0) * 0.3;
    p.waits = p.waits.map((wait) => wait - (p.cards.uhr ?? 0) * 0.3);
    if (m.goal) {
      this.goal.left--;
      this.events.push(['goal', this.goal.kind, this.goal.left]);
    }
    if (m.greedy) {
      this.earn(18 + this.floor * 4);
    }
    if (m.boss) {
      this.endArena(m);
    }
    // Everybody gets the same gold and experience; crowds meet more monsters, so shares are smaller.
    const crowd = 1 + (this.players.size - 1) * 0.42;
    const gold = (m.boss ? 42 : m.xp * 0.8) * (1 + this.floor * 0.12) * (this.quirk === 'gold' ? 2 : 1) / (m.boss ? 1 : crowd);
    this.earn(gold);
    this.xp += m.boss ? 32 + this.floor * 6 : (m.xp * (this.quirk === 'mond' ? 2 : 1)) / crowd;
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
      const others = this.monsters.filter((o) => o.hp > 0 && !o.prop && Math.hypot(o.x - m.x, o.y - m.y) < 78 + o.radius);
      others.forEach((o) => {
        this.wound(p, o, p.damage * 0.35 * p.cards.bombe);
        if (o.hp <= 0) {
          // One explosion does not trigger the next one, otherwise a single hit would clear the room.
          this.kill({ ...p, cards: {}, profile: p.profile }, o);
        }
      });
    }
    if (m.boss || m.elite || this.random() < 0.06 + 0.03 * [...this.players.values()].reduce((sum, o) => sum + (o.cards.kuchen ?? 0), 0)) {
      this.drop('heart', m.x, m.y);
    }
  }

  earn(base) {
    const amount = base * REWARD[this.difficulty];
    this.earned += amount;
    for (const p of this.players.values()) {
      p.profile.gold += amount * (1 + (p.profile.forever.gold ?? 0) * 0.1);
      p.touched = true;
    }
    this.changed = true;
  }

  giveCards(fine = false) {
    for (const p of this.players.values()) {
      p.fine += fine ? 1 : 0;
      p.picks++;
      this.offerCards(p);
      p.touched = true;
    }
  }

  xpNeeded() {
    return 6 + this.level * 2.7;
  }

  hurt(p, amount, by = null) {
    if (p.hp <= 0 || p.safe > 0) {
      return;
    }
    if (p.cards.blase && p.bubble <= 0) {
      p.bubble = 14 * 0.72 ** (p.cards.blase - 1);
      p.safe = 0.4;
      this.events.push(['pop', p.id]);
      return;
    }
    const value = Math.min(p.max * HIT_LIMIT, amount * p.armor * (p.spin > 0 ? 0.5 : 1));
    // Several monsters at once must not end a run within a blink.
    p.safe = value > p.max * 0.15 ? MERCY : p.safe;
    this.tally.add(p.tally, 'taken', Math.min(value, p.hp));
    p.hp -= value;
    this.events.push(['ouch', p.id, Math.round(value)]);
    if (by && p.cards.dornen) {
      this.strike(p, by, p.damage * 0.8 * p.cards.dornen, true);
    }
    if (p.hp <= 0) {
      p.hp = 0;
      p.revive = 0;
      p.spin = 0;
      p.rescuer = null;
      this.tally.add(p.tally, 'downs', 1);
      this.events.push(['down', p.id]);
    }
  }

  /* ---------- Monsters ---------- */

  stepMonster(m, dt) {
    if (m.poison > 0) {
      m.poison -= dt;
      this.wound(m.poisonBy, m, m.poisonPower * dt * 2);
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
    if (m.guard > 0) {
      m.guard -= dt;
      return;
    }
    if (m.speed === 0) {
      this.stepNest(m);
      return;
    }
    const visible = (FLYING.has(m.type) && m.range < 200) || this.sees(m, target);
    if (LEAPERS.has(m.type) && visible && m.wait <= 0 && m.dash <= 0 && distance > 90 && distance < 230) {
      // Leaps at its victim; the bite follows with the normal attack.
      m.dx = ((target.x - m.x) / distance) * 0.65;
      m.dy = ((target.y - m.y) / distance) * 0.65;
      m.dash = 0.3;
      m.wait = 0.25;
    }
    if (m.boss) {
      this.stepPhase(m);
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
      m.windup = m.type === 'pilz' || m.type === 'koch' || m.type === 'qualle' ? 0.6 : m.boss ? 0.5 : 0.34;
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
    const chill = target.cards.truhe && distance < 140 ? 1 - 0.2 * target.cards.truhe : 1;
    // The light protects: monsters hesitate in it and get bold in the dark.
    const mood = !this.dark || m.boss ? 1 : this.isLit(m.x, m.y) ? 0.88 : 1.2;
    const direction = [(way[0] / length) * chill * mood, (way[1] / length) * chill * mood];
    if (FLYING.has(m.type)) {
      const sway = m.type === 'fledermaus' || m.type === 'eule' || m.type === 'fisch' ? Math.sin(this.time * 6 + m.id) * 0.9 : 0;
      m.x += (direction[0] - direction[1] * sway) * m.speed * dt;
      m.y += (direction[1] + direction[0] * sway) * m.speed * dt;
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
    if (m.type === 'hexe') {
      const hurt = this.monsters.filter((o) => o !== m && !o.prop && o.hp > 0 && o.hp < o.max * 0.95 && Math.hypot(o.x - m.x, o.y - m.y) < 260);
      if (hurt.length > 0) {
        this.events.push(['cure', Math.round(m.x), Math.round(m.y)]);
        hurt.forEach((o) => {
          o.hp = Math.min(o.max, o.hp + o.max * (o.boss || o.elite ? 0.05 : 0.3));
        });
        return;
      }
    }
    if (m.type === 'koch' || m.type === 'pilzmutter') {
      this.zone(target.x + target.vx * 0.3, target.y + target.vy * 0.3, 74, 0.95, m.damage);
      return;
    }
    if (m.type === 'qualle') {
      this.zone(m.x, m.y, 92, 0.35, m.damage);
      return;
    }
    if (SHOOTERS[m.type]) {
      const angle = Math.atan2(target.y - m.y, target.x - m.x);
      const count = SHOOTERS[m.type];
      for (let i = 0; i < count; i++) {
        this.shoot(m, angle + (i - (count - 1) / 2) * 0.22, m.boss ? 260 : 290, m.damage, { foe: true });
      }
    } else if (m.type === 'pilz') {
      m.hp = 0;
      m.dead = true;
      this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
      this.explode(m.x, m.y, 95, m.damage);
    } else if (distance < (m.range + target.radius) * 1.25) {
      this.hurt(target, m.damage * (!m.boss && !this.isLit(m.x, m.y) ? 1.2 : 1), m);
    }
  }

  stepNest(m) {
    if (m.wait > 0) {
      return;
    }
    m.wait = m.pause;
    const types = Object.keys(this.region.crowd);
    if (this.monsters.filter((o) => o.nest === m.id).length < 4) {
      const child = this.spawn(types[Math.floor(this.random() * 2)], m.x + (this.random() - 0.5) * 50, m.y + 34, m.room);
      Object.assign(child, { nest: m.id, awake: true, xp: child.xp * 0.3 });
      this.events.push(['puff', Math.round(child.x), Math.round(child.y)]);
    }
  }

  /** Two times during a fight the boss gets angry: untouchable for a moment, it calls for help and fights harder afterwards. */
  stepPhase(m) {
    const phase = PHASES.filter((share) => m.hp < m.max * share).length;
    if (phase <= m.phase) {
      return;
    }
    m.phase = phase;
    m.guard = 1.6;
    m.windup = 0;
    m.special = 2.4;
    this.events.push(['phase', m.type, phase, Math.round(m.x), Math.round(m.y)]);
    this.ring(m, 14, 170);
    if (this.monsters.filter((o) => o.room === m.room && !o.prop).length < 12) {
      this.populate(this.map.rooms[m.room], m.room, 0.3, true);
    }
    if (this.dark) {
      // The count blows out the lights; whoever still has a torch can bring them back.
      this.bowls.filter((o) => o.room === m.room).forEach((o) => {
        o.lit = false;
      });
      this.events.push(['gust']);
    }
  }

  /** The arena itself becomes dangerous in the later phases: it rains, or explosions cross the room. */
  hazard(m) {
    const room = this.map.rooms[m.room];
    const [cx, cy] = this.middle(room);
    const { tile } = this.map;
    if (m.mode % 2) {
      for (let i = 0; i < 1 + m.phase * 3; i++) {
        const [x, y] = this.spotIn(room);
        this.zone(x, y, 72, 1 + this.random() * 0.8, m.damage);
      }
      return;
    }
    const turn = this.random() * Math.PI;
    const reach = (room.w * tile) / 2 - 40;
    for (let along = -reach; along <= reach; along += 120) {
      const x = cx + Math.cos(turn) * along;
      const y = cy + Math.sin(turn) * along;
      if (!this.opaque(x, y)) {
        this.zone(x, y, 66, 0.9 + (along + reach) / 1500, m.damage);
      }
    }
  }

  /** The helpers vanish together with their boss, and everybody gets a reward. */
  endArena(boss) {
    for (const m of this.monsters) {
      if (m !== boss && m.room === boss.room && !m.prop && m.hp > 0) {
        m.hp = 0;
        m.dead = true;
        this.events.push(['kill', m.id, Math.round(m.x), Math.round(m.y), m.type]);
      }
    }
    this.zones = this.zones.filter((zone) => zone.friendly);
    this.events.push(['won', boss.type]);
    this.giveCards(true);
  }

  /** Calls helpers up to a limit, so that slow groups are not flooded. */
  callHelp(m, type, limit, distance = 60) {
    for (let i = this.monsters.filter((o) => o.type === type && o.hp > 0).length; i < limit; i++) {
      Object.assign(this.spawn(type, m.x + Math.cos(i * 1.6) * distance, m.y + Math.sin(i * 1.6) * distance, m.room), { awake: true, xp: 0.5 });
    }
  }

  stepBoss(m, target, dt) {
    m.special -= dt;
    if (m.special > 0) {
      return;
    }
    const angry = m.phase > 0;
    if (m.mode % 3 < m.phase && this.map.rooms[m.room].kind === 'exit') {
      this.hazard(m);
    }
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
    } else if (m.type === 'pilzmutter') {
      if (m.mode % 2) {
        this.callHelp(m, 'pilz', angry ? 6 : 4);
      } else {
        for (let i = 0; i < (angry ? 9 : 6); i++) {
          const angle = (i / (angry ? 9 : 6)) * Math.PI * 2 + m.mode;
          this.zone(target.x + Math.cos(angle) * 125, target.y + Math.sin(angle) * 125, 66, 1.1, m.damage);
        }
      }
    } else if (m.type === 'kuechenchef') {
      const length = Math.hypot(target.x - m.x, target.y - m.y) || 1;
      if (m.mode % 2) {
        // A line of burning pans towards the target
        for (let i = 1; i <= 5; i++) {
          this.zone(m.x + ((target.x - m.x) / length) * i * 95, m.y + ((target.y - m.y) / length) * i * 95, 62, 0.45 + i * 0.16, m.damage);
        }
      } else {
        this.ring(m, angry ? 16 : 11, 200);
      }
      if (angry) {
        Object.assign(m, { dx: ((target.x - m.x) / length) * 0.7, dy: ((target.y - m.y) / length) * 0.7, dash: 0.4 });
      }
    } else if (m.type === 'eiche') {
      if (m.mode % 3 === 0) {
        this.callHelp(m, 'stumpf', angry ? 3 : 2, 90);
      } else {
        // Roots run from the trunk towards every hero.
        for (const p of this.players.values()) {
          const length = Math.hypot(p.x - m.x, p.y - m.y) || 1;
          for (let i = 1; p.hp > 0 && i <= Math.min(7, Math.ceil(length / 80) + 1); i++) {
            this.zone(m.x + ((p.x - m.x) / length) * i * 80, m.y + ((p.y - m.y) / length) * i * 80, 52, 0.4 + i * 0.13, m.damage);
          }
        }
      }
    } else if (m.type === 'krake') {
      if (m.mode % 2) {
        // Tentacles strike all around, with a safe ring between them.
        const radius = m.mode % 4 === 1 ? 105 : 215;
        for (let i = 0; i < radius / 15; i++) {
          const angle = (i / Math.floor(radius / 15)) * Math.PI * 2;
          this.zone(m.x + Math.cos(angle) * radius, m.y + Math.sin(angle) * radius, 60, 0.95, m.damage * 1.1);
        }
      } else {
        this.events.push(['ink', 4]);
        this.ring(m, angry ? 14 : 9, 180);
      }
    } else if (m.type === 'hirn') {
      if (m.mode % 3 === 0) {
        this.callHelp(m, 'drohne', angry ? 4 : 2, 80);
      } else {
        this.ring(m, angry ? 16 : 11, 150);
        this.ring(m, angry ? 16 : 11, 230);
      }
    } else {
      this.ring(m, angry ? 18 : 12, 215);
      if (m.mode % 2 === 0) {
        const [x, y] = this.middle(this.map.rooms[m.room]);
        [m.x, m.y] = this.freeSpot(x + (this.random() - 0.5) * 160, y + (this.random() - 0.5) * 120, 20);
        this.events.push(['puff', Math.round(m.x), Math.round(m.y)]);
      }
    }
  }

  ring(m, count, speed) {
    const turn = this.random() * 6;
    for (let i = 0; i < count; i++) {
      this.shoot(m, turn + (i / count) * Math.PI * 2, speed, m.damage * 0.8, { foe: true });
    }
  }

  /** An explosion with advance warning; those of a hero (`by`) only hurt monsters. */
  zone(x, y, radius, delay, damage, by = null) {
    this.zones.push({ x, y, radius, left: delay, damage, by, friendly: Boolean(by) });
    this.events.push(['zone', Math.round(x), Math.round(y), radius, delay, by ? 1 : 0]);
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
        if (zone.friendly) {
          this.events.push(['boom', Math.round(zone.x), Math.round(zone.y), zone.radius]);
        } else {
          this.explode(zone.x, zone.y, zone.radius, zone.damage);
        }
        if (zone.by) {
          this.blast(zone.by, zone.x, zone.y, zone.radius, zone.blast ?? zone.damage);
        }
      }
    }
  }

  stepShots(dt) {
    this.shots = this.shots.filter((s) => {
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.life -= dt;
      let gone = s.life <= 0 || this.opaque(s.x, s.y);
      if (s.foe) {
        for (const p of this.players.values()) {
          if (!gone && p.hp > 0 && Math.hypot(p.x - s.x, p.y - s.y) < p.radius + 7) {
            this.hurt(p, s.damage);
            gone = true;
          }
        }
      } else {
        const m = gone ? null : this.monsters.find((o) => o.hp > 0 && !s.struck.includes(o.id) && Math.hypot(o.x - s.x, o.y - s.y) < o.radius + 9);
        if (m) {
          this.strike(s.owner, m, s.damage);
          s.struck.push(m.id);
          gone = s.pierce-- <= 0;
          const next = gone && s.bounce > 0 ? this.monsters.find((o) => o.hp > 0 && !o.prop && !s.struck.includes(o.id) && Math.hypot(o.x - s.x, o.y - s.y) < 230) : null;
          if (next) {
            this.shoot(s.owner, Math.atan2(next.y - s.y, next.x - s.x), 640, s.damage * 0.8, { x: s.x, y: s.y, life: 0.45, bounce: s.bounce - 1, struck: s.struck });
          }
        }
        if ((gone || m) && s.splash) {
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
      if (!finder || STOCK[o.kind] || (o.kind === 'heart' && finder.hp >= finder.max)) {
        continue;
      }
      this.loot.splice(this.loot.indexOf(o), 1);
      this.events.push(['loot', finder.id, o.kind, Math.round(o.x), Math.round(o.y)]);
      if (o.kind === 'heart') {
        this.heal(finder, finder.max * (0.25 + 0.1 * (finder.cards.kuchen ?? 0)));
      } else if (o.kind === 'well') {
        for (const p of this.players.values()) {
          this.heal(p, p.max * 0.5);
        }
      } else if (o.kind === 'fackel') {
        finder.torch = 1;
      } else if (o.kind === 'bell') {
        this.waves.push({ room: o.room, left: 3, total: 3, pause: 0.5 });
      } else {
        this.earn(8 + this.floor * 2);
        this.giveCards(o.kind === 'gem');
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
    p.prey = seen ?? (p.prey?.hp > 0 && this.monsters.includes(p.prey) && Math.hypot(p.prey.x - p.x, p.prey.y - p.y) < 900 ? p.prey : null);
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
    const awake = this.monsters.find((m) => m.awake && !m.prop);
    const item = this.loot.find((o) => !STOCK[o.kind] && (o.kind !== 'heart' || p.hp < p.max));
    if (awake || (item && this.seen.length > 1)) {
      return awake ?? item;
    }
    const [x, y] = this.middle(rooms[next >= 0 ? next : exit]);
    return { x, y };
  }
}
