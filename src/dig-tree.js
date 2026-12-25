const RING = 112;
const ENDLESS = 9999;

/*
 * One row per skill: id, icon, name, description, maximum level, base cost, cost growth, stat, value per level.
 * `{v}` shows the total effect. Stats starting with `*` multiply per level, all others add up.
 */
const ARMS = [
  {
    key: 'f', angle: -90, color: '#ff5a5a', name: 'Faust', rows: [
      ['👊', 'Kräftige Finger', 'Jeder Schlag macht mehr Schaden', 10, 5, 1.32, 'tap', 1],
      ['🧤', 'Hornhaut', 'Schlagschaden {v}', 10, 60, 1.55, '*tapMul', 1.25],
      ['👁️', 'Scharfes Auge', 'Chance auf kritische Treffer {v}', 10, 120, 1.65, 'crit', 0.03],
      ['💢', 'Volltreffer', 'Kritische Treffer {v} stärker', 10, 600, 1.75, 'critMul', 0.5],
      ['🎯', 'Rissforscher', 'Schwachstellen {v} stärker', 8, 400, 1.8, 'weakMul', 1.5],
      ['🥁', 'Rhythmusgefühl', 'Kombo-Limit {v}', 10, 1500, 1.7, 'comboMax', 10],
      ['✋', 'Dauerfeuer', 'Finger liegen lassen schlägt {v} Mal pro Sekunde', 6, 2500, 2.4, 'hold', 1.5],
      ['🧨', 'Dynamit', 'Fähigkeit: ein großer Knall, Stufe {v}', 10, 6000, 2.2, 'dynamite', 1],
      ['🙌', 'Zwei linke Hände', '{v} Chance, doppelt zuzuschlagen', 10, 25000, 2, 'double', 0.08],
      ['🔨', 'Presslufthammer', 'Schlagschaden {v}', 10, 2e5, 2.3, '*tapMul', 1.5],
      ['💥', 'Eskalation', 'Kritische Treffer {v} stärker', 10, 8e5, 2.2, 'critMul', 2],
      ['😡', 'Berserker', 'Die Kombo fällt nie unter die Hälfte des Limits', 1, 2e7, 1, 'berserk', 1],
      ['☄️', 'Faust Gottes', 'Schlagschaden {v}, endlos', ENDLESS, 5e7, 1.5, '*tapMul', 1.2],
    ],
  },
  {
    key: 'm', angle: 0, color: '#45b4ff', name: 'Maschine', rows: [
      ['🤖', 'Blechkumpel', 'Drohnen graben auch ohne dich', 10, 15, 1.33, 'drone', 2],
      ['🛢️', 'Ölwechsel', 'Drohnenschaden {v}', 10, 100, 1.55, '*droneMul', 1.25],
      ['🔋', 'Dicker Akku', 'Stärkere Drohnen: {v} Grundschaden', 10, 900, 1.5, 'drone', 15],
      ['📡', 'Zielhilfe', 'Drohnen treffen zu {v} kritisch', 10, 2500, 1.7, 'droneCrit', 0.04],
      ['🌙', 'Nachtschicht', 'Mehr Gold, während du weg bist: {v}', 5, 2000, 2.4, 'offline', 0.5],
      ['🔦', 'Laserbohrer', 'Drohnenschaden {v}', 10, 2e4, 2, '*droneMul', 1.5],
      ['🐝', 'Schwarm', 'Fähigkeit: Drohnen drehen durch, Stufe {v}', 10, 4e4, 2.2, 'swarm', 1],
      ['🚜', 'Riesenbohrer', 'Monsterdrohnen: {v} Grundschaden', 10, 1.2e5, 1.6, 'drone', 400],
      ['⏱️', 'Turbolader', 'Fähigkeiten laden {v} schneller', 10, 3e5, 2, 'haste', 0.08],
      ['🔧', 'Selbstreparatur', 'Drohnenschaden {v}', 10, 4e6, 2.4, '*droneMul', 1.6],
      ['🪖', 'Bossbohrer', 'Dein Schaden an Bossen {v}', 10, 1e6, 2.1, 'bossDamage', 0.25],
      ['🧠', 'KI mit Gefühlen', 'Drohnenschaden verdreifacht', 1, 5e7, 1, '*droneMul', 3],
      ['🌀', 'Singularität', 'Drohnenschaden {v}, endlos', ENDLESS, 8e7, 1.5, '*droneMul', 1.2],
    ],
  },
  {
    key: 'g', angle: 90, color: '#ffcf3a', name: 'Glück', rows: [
      ['👖', 'Tiefe Taschen', 'Gold {v}', 10, 20, 1.5, '*gold', 1.2],
      ['🪙', 'Goldader', '{v} Chance auf einen Goldklumpen pro Block', 10, 200, 1.65, 'nugget', 0.02],
      ['🤝', 'Feilschen', 'Alles kostet {v} weniger', 8, 800, 2, 'discount', 0.03],
      ['🪲', 'Käferfreund', 'Goldkäfer kommen {v} öfter', 5, 3000, 2.4, 'beetle', 0.3],
      ['🐷', 'Fette Beute', 'Goldklumpen {v} wertvoller', 10, 8000, 1.8, 'nuggetMul', 0.5],
      ['🔍', 'Finderlohn', 'Schwachstellen geben {v} des Blockgolds', 10, 3e4, 1.9, 'weakGold', 0.03],
      ['⚗️', 'Alchemie', 'Gold {v}', 10, 1e5, 2, '*gold', 1.35],
      ['💀', 'Kopfgeld', 'Bosse geben {v} mehr Gold', 10, 4e5, 1.9, 'bossGold', 0.5],
      ['📜', 'Streber', 'Aufträge geben {v} mehr Gold', 10, 1e6, 1.9, 'questGold', 0.5],
      ['🏦', 'Zinseszins', 'Gold {v}', 10, 1e7, 2.5, '*gold', 1.5],
      ['✨', 'Käferkönig', 'Goldkäfer {v} wertvoller', 10, 5e6, 2, 'beetleGold', 0.6],
      ['👑', 'Midas', 'Jeder kritische Schlag bringt Gold', 1, 6e7, 1, 'critGold', 0.01],
      ['🌧️', 'Geldregen', 'Gold {v}, endlos', ENDLESS, 1e8, 1.55, '*gold', 1.15],
    ],
  },
  {
    key: 't', angle: 180, color: '#8df04a', name: 'Team', rows: [
      ['📣', 'Motivationsposter', 'Alle im Team machen {v} mehr Schaden', 10, 30, 1.5, 'teamDamage', 0.06],
      ['🌡️', 'Heißlaufen', 'Fieber lädt {v} schneller', 10, 250, 1.65, 'feverGain', 0.15],
      ['🔥', 'Dauerfieber', 'Fieber dauert {v} länger', 10, 1500, 1.85, 'feverTime', 1],
      ['🎉', 'Anfeuern', 'Fähigkeit: Alle schlagen härter, Stufe {v}', 10, 4000, 2.2, 'cheer', 1],
      ['🍲', 'Kantine', 'Alle im Team bekommen {v} mehr Gold', 10, 1e4, 1.85, 'teamGold', 0.06],
      ['🤒', 'Fieberwahn', 'Fieber ist {v} stärker', 10, 4e4, 2, 'feverMul', 0.4],
      ['⏰', 'Stoppuhr', '{v} mehr Zeit für Bosse', 10, 8e4, 1.9, 'bossTime', 2],
      ['🫂', 'Zusammenhalt', 'Dein Schaden steigt pro Mitspieler um {v}', 10, 2e5, 2, 'together', 0.08],
      ['⚔️', 'Bossbesprechung', 'Alle machen {v} mehr Schaden an Bossen', 10, 6e5, 2, 'teamBoss', 0.12],
      ['✊', 'Betriebsrat', 'Alle im Team machen {v} mehr Schaden', 10, 3e6, 2.3, 'teamDamage', 0.15],
      ['🍰', 'Kuchen für alle', 'Alle im Team bekommen {v} mehr Gold', 10, 5e6, 2.2, 'teamGold', 0.12],
      ['🦸', 'Einer für alle', 'Im Fieber graben alle Drohnen doppelt so stark', 1, 5e7, 1, 'feverDrones', 1],
      ['🏆', 'Legende', 'Alle im Team machen {v} mehr Schaden, endlos', ENDLESS, 1e8, 1.6, 'teamDamage', 0.12],
    ],
  },
];

const BRIDGES = [
  ['x1', -45, '🦾', 'Cyborg', 'Schläge bekommen {v} des Drohnenschadens dazu', 10, 1e5, 1.9, 'tapFromDrone', 0.02, ['f9', 'm7']],
  ['x2', 45, '🧲', 'Metallsuchgerät', '{v} Chance auf einen Goldklumpen pro Block', 10, 1.5e5, 1.9, 'nugget', 0.015, ['m9', 'g7']],
  ['x3', 135, '💸', 'Trinkgeld', 'Alle im Team bekommen {v} mehr Gold', 10, 1.5e5, 1.9, 'teamGold', 0.05, ['g9', 't7']],
  ['x4', -135, '😈', 'Gruppenzwang', 'Fieber ist {v} stärker', 10, 1e5, 2, 'feverMul', 0.3, ['t9', 'f7']],
];

const CORES = [
  ['💎', 'Erinnerung', 'Gesamter Schaden {v}', 10, 1, 1.5, '*all', 1.6],
  ['💰', 'Sparbuch', 'Gold {v}', 10, 1, 1.5, '*gold', 1.5],
  ['🛗', 'Aufzug', 'Neue Durchgänge starten {v} Schichten tiefer', 10, 2, 1.5, 'startLayer', 5],
  ['🎁', 'Startkapital', 'Gold zum Start, Stufe {v}', 10, 2, 1.6, 'startGold', 1],
  ['🖐️', 'Geisterhand', '{v} Schläge pro Sekunde von allein', 5, 3, 1.9, 'auto', 1],
  ['🛰️', 'Orbitalbohrer', 'Drohnenschaden {v}', 10, 3, 1.6, '*droneMul', 2],
  ['🥊', 'Titanfaust', 'Schlagschaden {v}', 10, 3, 1.6, '*tapMul', 2],
  ['🍀', 'Vierblättrig', 'Chance auf kritische Treffer {v}', 5, 4, 1.8, 'crit', 0.05],
  ['🌋', 'Vulkanblut', 'Fieber lädt {v} schneller', 5, 4, 1.8, 'feverGain', 0.4],
  ['⌛', 'Zeitriss', '{v} mehr Zeit für Bosse', 5, 5, 1.8, 'bossTime', 4],
  ['🔮', 'Kernspaltung', 'Du bekommst {v} mehr Kerne', 10, 6, 1.7, 'coreGain', 0.15],
  ['♾️', 'Unendlichkeit', 'Gesamter Schaden {v}, endlos', ENDLESS, 8, 1.35, '*all', 1.35],
];

const SHAPE = [
  [1.25, 0, []], [2.4, -13, [1]], [2.4, 13, [1]], [3.6, -17, [2]], [3.6, 0, [2, 3]], [3.6, 17, [3]],
  [4.9, -15, [4, 5]], [4.9, 0, [5]], [4.9, 15, [5, 6]], [6.2, -8, [7, 8]], [6.2, 8, [8, 9]], [7.4, 0, [10, 11]], [8.6, 0, [12]],
];

function position(angle, radius) {
  const a = (angle * Math.PI) / 180;
  return { x: Math.round(Math.cos(a) * radius * RING), y: Math.round(Math.sin(a) * radius * RING) };
}

function skill(id, [icon, name, text, max, cost, growth, stat, value], extra) {
  return { id, icon, name, text, max, cost, growth, stat: stat.replace('*', ''), times: stat.startsWith('*'), value, ...extra };
}

/**
 * All skills of the digging game by id, including position, color and prerequisites.
 * A skill is available as soon as one of the skills in `needs` has at least one level.
 */
export const TREE = Object.fromEntries([
  ...ARMS.flatMap(({ key, angle, color, name, rows }) => rows.map((row, i) => {
    const [radius, turn, needs] = SHAPE[i];
    return skill(`${key}${i + 1}`, row, {
      ...position(angle + turn, radius), color, group: name, big: i === 11 || i === 12, needs: needs.map((n) => `${key}${n}`),
    });
  })),
  ...BRIDGES.map(([id, angle, icon, name, text, max, cost, growth, stat, value, needs]) =>
    skill(id, [icon, name, text, max, cost, growth, stat, value], { ...position(angle, 5.6), color: '#f5f0e6', group: 'Brücke', needs })),
  ...CORES.map((row, i) => skill(`k${i + 1}`, row, {
    ...position(-75 + i * 30, 10.6), color: '#e05cff', group: 'Kern', core: true, big: i === 0 || i === 11,
    // The ring is open at both ends of the first skill, so it can be followed in two directions.
    needs: i === 0 ? [] : [`k${i}`, ...(i === 11 ? ['k1'] : [`k${i + 2}`])],
  })),
].map((entry) => [entry.id, entry]));

/**
 * Price of the next level of a skill. Self-contained, because the browser uses it as well.
 *
 * @param {any} entry - Skill from `TREE`.
 * @param {number} level - Current level.
 * @param {number} discount - Discount from 0 to 1; does not apply to skills that cost cores.
 * @returns {number} Price in gold or cores.
 */
export function skillCost(entry, level, discount) {
  if (entry.core) {
    return Math.ceil(entry.cost * entry.growth ** level);
  }
  // The exponent stretches the whole price list, so that prices keep up with the growing income.
  return Math.ceil(5 * (entry.cost / 5) ** 1.7 * entry.growth ** (1.7 * level) * (1 - discount));
}

/**
 * Sums up the effects of all learned skills.
 *
 * @param {Record<string, number>} levels - Level by skill id.
 * @returns {Record<string, number>} All stats including their base values.
 */
export function sumStats(levels) {
  const stats = {
    tap: 1, tapMul: 1, crit: 0.03, critMul: 3, weakMul: 4, comboMax: 20, hold: 0, dynamite: 0, double: 0, berserk: 0,
    drone: 0, droneMul: 1, droneCrit: 0, offline: 1, swarm: 0, haste: 0, bossDamage: 0, gold: 1, nugget: 0.02, discount: 0,
    beetle: 0, nuggetMul: 1, weakGold: 0, bossGold: 1, questGold: 1, beetleGold: 1, critGold: 0, teamDamage: 0, feverGain: 1,
    feverTime: 10, cheer: 0, teamGold: 0, feverMul: 3, bossTime: 0, together: 0, teamBoss: 0, feverDrones: 0, tapFromDrone: 0,
    all: 1, startLayer: 0, startGold: 0, auto: 0, coreGain: 1,
  };
  for (const [id, level] of Object.entries(levels)) {
    const entry = TREE[id];
    if (entry && entry.times) {
      stats[entry.stat] *= entry.value ** level;
    } else if (entry) {
      stats[entry.stat] += entry.value * level;
    }
  }
  return stats;
}
