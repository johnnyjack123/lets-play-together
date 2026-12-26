const CELL_W = 17;
const CELL_H = 15;
const GRID = 4;

/** Tiles figures can walk on: floor, bridge, sludge (slow) and spikes. The others are `#` wall, `O` pillar and `%` pit. */
export const WALKABLE = '.=~^';
/* Regions in the order in which the heroes meet them; the numbers are indexes in `STYLES`. */
const ORDER = [0, 5, 1, 6, 2, 7, 3, 4];
/** Number of different regions; each lasts two floors, the second one is the arena of its boss. */
export const BIOMES = ORDER.length;

/**
 * Whether a floor is a boss level: a short way to one big arena.
 *
 * @param {number} floor - Depth, starting at 1.
 * @returns {boolean} `true` for every second floor.
 */
export function isArena(floor) {
  return floor % 2 === 0;
}

/**
 * Region of a floor.
 *
 * @param {number} floor - Depth, starting at 1.
 * @returns {number} Index from 0 to `BIOMES - 1`, the same as in `THEMES` of the browser.
 */
export function biomeOf(floor) {
  return ORDER[Math.floor((floor - 1) / 2) % BIOMES];
}

/* Outlines; u and v run from -1 to 1. Each one contains the middle and hangs together. */
const SHAPES = {
  rect: () => true,
  round: (u, v) => u * u + v * v < 1.2,
  octagon: (u, v) => Math.abs(u) + Math.abs(v) < 1.5,
  cross: (u, v) => Math.abs(u) < 0.5 || Math.abs(v) < 0.5,
  corner: (u, v) => u < 0.25 || v > -0.25,
  cave: (u, v, noise) => u ** 4 + v ** 4 < 0.75 + noise * 0.7,
  hall: (u, v) => Math.abs(v) < 0.72 || Math.abs(Math.abs(u) - 0.5) < 0.2,
};

/* Symmetric furniture; a and b are the distances from the middle, 0 to 1, x and y the tile inside the room. */
const PATTERNS = {
  empty: () => '.',
  pillars: (a, b) => (a > 0.45 && a < 0.68 && b > 0.4 && b < 0.68 ? 'O' : '.'),
  gallery: (a, b, x) => (b > 0.42 && b < 0.62 && x % 3 === 1 ? 'O' : '.'),
  moat: (a, b) => (Math.max(a, b) > 0.42 && Math.max(a, b) < 0.72 ? '%' : '.'),
  chasm: (a, b) => (a > 0.28 && a < 0.62 && b < 0.72 ? '%' : '.'),
  pool: (a, b) => (a * a + b * b < 0.42 ? '~' : '.'),
  swamp: (a, b, x, y) => ((x * 5 + y * 3) % 7 < 3 && a + b > 0.35 ? '~' : '.'),
  lanes: (a, b, x) => (x % 4 === 1 && b < 0.8 ? '^' : '.'),
  ring: (a, b) => (Math.max(a, b) > 0.5 && Math.max(a, b) < 0.78 ? '^' : '.'),
  chess: (a, b, x, y) => ((x + y) % 2 === 0 && a > 0.2 && Math.max(a, b) < 0.85 ? '^' : '.'),
  grove: (a, b, x, y) => ((x * 7 + y * 11) % 9 === 0 && a + b > 0.45 ? 'O' : '.'),
  columns: (a, b) => (a > 0.42 && a < 0.54 && b > 0.4 && b < 0.62 ? 'O' : '.'),
  lakes: (a, b) => ((a - 0.6) ** 2 + (b - 0.62) ** 2 < 0.045 ? '~' : a > 0.28 && a < 0.36 && b > 0.5 && b < 0.68 ? 'O' : '.'),
  grill: (a, b, x) => (b > 0.72 && x % 3 !== 0 ? '^' : a > 0.5 && a < 0.62 && b > 0.25 && b < 0.45 ? 'O' : '.'),
  thicket: (a, b, x, y) => (a * a + b * b > 0.4 && (x * 7 + y * 5) % 11 === 0 ? 'O' : '.'),
  trenches: (a, b) => (a > 0.4 && a < 0.72 && b > 0.48 && b < 0.7 ? '%' : '.'),
  maze: (a, b, x) => (x % 4 === 2 && b > 0.3 && a > 0.2 ? 'O' : '.'),
};

/* Which outlines and furniture fit the region: cellar, sewer, mushroom cave, crypt, kitchen, forest, sea, spaceship */
const STYLES = [
  { shapes: ['rect', 'corner', 'hall', 'rect'], patterns: ['pillars', 'gallery', 'maze', 'empty', 'pool'] },
  { shapes: ['rect', 'octagon', 'hall', 'cross'], patterns: ['pool', 'moat', 'chasm', 'swamp', 'gallery'] },
  { shapes: ['cave', 'round', 'cave', 'cross'], patterns: ['swamp', 'pool', 'pillars', 'empty', 'chasm'] },
  { shapes: ['octagon', 'cross', 'hall', 'rect'], patterns: ['gallery', 'lanes', 'pillars', 'moat', 'ring'] },
  { shapes: ['rect', 'octagon', 'corner', 'round'], patterns: ['chasm', 'chess', 'moat', 'lanes', 'pillars'] },
  { shapes: ['cave', 'round', 'cave', 'corner'], patterns: ['grove', 'swamp', 'grove', 'pool', 'maze'] },
  { shapes: ['round', 'cave', 'octagon', 'cave'], patterns: ['chasm', 'swamp', 'pillars', 'moat', 'grove'] },
  { shapes: ['octagon', 'rect', 'cross', 'hall'], patterns: ['gallery', 'chess', 'chasm', 'lanes', 'ring'] },
];
/* Cover and dangers of the boss arenas, by region. Everything stays away from the middle, where the boss waits. */
const ARENAS = [
  { shape: 'rect', pattern: 'columns' }, { shape: 'octagon', pattern: 'lakes' }, { shape: 'round', pattern: 'lakes' }, { shape: 'octagon', pattern: 'columns' },
  { shape: 'rect', pattern: 'grill' }, { shape: 'round', pattern: 'thicket' }, { shape: 'octagon', pattern: 'trenches' }, { shape: 'octagon', pattern: 'trenches' },
];
const SPECIALS = ['shop', 'altar', 'plates', 'ambush', 'elite', 'trap'];

/**
 * Builds a random floor. The ground plan grows room by room, so no two floors have the same outline.
 * Dead ends hold the special rooms, which makes detours worthwhile. Every second floor is a boss arena instead.
 *
 * @param {number} floor - Depth, starting at 1; deeper floors have more rooms.
 * @param {() => number} random - Random source in [0, 1).
 * @returns {{w: number, h: number, tile: number, biome: number, cells: string, torches: number[][],
 *   rooms: {x: number, y: number, w: number, h: number, kind: string, links: number[]}[]}}
 *   Tiles and rooms in tile units. Room 0 is the start, the farthest one holds the exit. Torches hang on wall tiles.
 */
export function digFloor(floor, random) {
  if (isArena(floor)) {
    return digArena(floor, random);
  }
  const biome = biomeOf(floor);
  const whole = (from, to) => from + Math.floor(random() * (to - from + 1));
  const pick = (list) => list[Math.floor(random() * list.length)];
  const count = Math.min(12, 7 + Math.floor(floor / 2));

  // Grow the ground plan: mostly from the newest room (long ways), sometimes from any other (branches).
  const spots = [[whole(0, GRID - 1), whole(0, GRID - 1)]];
  const links = [[]];
  const at = (x, y) => spots.findIndex(([sx, sy]) => sx === x && sy === y);
  const around = ([x, y]) => [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].filter(([nx, ny]) => nx >= 0 && ny >= 0 && nx < GRID && ny < GRID);
  while (spots.length < count) {
    const from = random() < 0.6 ? spots.length - 1 : Math.floor(random() * spots.length);
    const free = around(spots[from]).filter(([x, y]) => at(x, y) < 0);
    if (free.length > 0) {
      spots.push(pick(free));
      links.push([from]);
      links[from].push(spots.length - 1);
    }
  }
  spots.forEach((spot, i) => {
    for (const [x, y] of around(spot)) {
      const n = at(x, y);
      if (n > i && !links[i].includes(n) && random() < 0.15) {
        links[i].push(n);
        links[n].push(i);
      }
    }
  });

  const far = [0];
  const distance = new Map([[0, 0]]);
  for (const i of far) {
    for (const n of links[i]) {
      if (!distance.has(n)) {
        distance.set(n, distance.get(i) + 1);
        far.push(n);
      }
    }
  }
  const kinds = spots.map(() => 'fight');
  kinds[0] = 'start';
  kinds[far.at(-1)] = 'exit';
  const open = spots.map((_, i) => i).filter((i) => kinds[i] === 'fight').sort((a, b) => links[a].length - links[b].length || random() - 0.5);
  const special = ['chest', 'well', ...SPECIALS.filter((kind) => floor > 1 || kind !== 'elite').sort(() => random() - 0.5)];
  // At least three ordinary fights remain, some floors need them for their goal.
  open.slice(0, Math.min(open.length - 3, 5)).forEach((i, n) => {
    kinds[i] = special[n];
  });

  const left = Math.min(...spots.map(([x]) => x));
  const top = Math.min(...spots.map(([, y]) => y));
  const w = (Math.max(...spots.map(([x]) => x)) - left + 1) * CELL_W + 2;
  const h = (Math.max(...spots.map(([, y]) => y)) - top + 1) * CELL_H + 3;
  const cells = new Array(w * h).fill('#');
  const style = STYLES[biome];
  const rooms = spots.map(([sx, sy], i) => {
    const kind = kinds[i];
    const small = ['chest', 'well', 'shop', 'altar', 'start'].includes(kind);
    const rw = kind === 'exit' ? 14 : small ? whole(8, 10) : whole(11, 14);
    const rh = kind === 'exit' ? 11 : small ? whole(7, 8) : whole(9, 11);
    const x0 = 1 + (sx - left) * CELL_W + whole(1, CELL_W - rw - 1);
    const y0 = 2 + (sy - top) * CELL_H + whole(1, CELL_H - rh - 1);
    const shape = SHAPES[kind === 'plates' ? 'rect' : kind === 'exit' ? pick(['rect', 'octagon']) : pick(style.shapes)];
    const pattern = PATTERNS[kind === 'trap' ? pick(['chess', 'lanes', 'ring']) : kind === 'exit' ? 'pillars' : kind === 'fight' || kind === 'elite' ? pick(style.patterns) : 'empty'];
    for (let y = 0; y < rh; y++) {
      for (let x = 0; x < rw; x++) {
        const u = ((x + 0.5) / rw) * 2 - 1;
        const v = ((y + 0.5) / rh) * 2 - 1;
        if (shape(u, v, random())) {
          cells[(y0 + y) * w + x0 + x] = pattern(Math.abs(u), Math.abs(v), x, y);
        }
      }
    }
    return { x: x0, y: y0, w: rw, h: rh, kind, links: links[i] };
  });

  return finish({ w, h, biome, cells, rooms }, random);
}

/**
 * Boss level: start, a hall with the trader, a well next to it, and then the arena.
 *
 * @param {number} floor - Depth of the floor.
 * @param {() => number} random - Random source in [0, 1).
 * @returns {any} The same as `digFloor`.
 */
function digArena(floor, random) {
  const biome = biomeOf(floor);
  const w = 56;
  const h = 24;
  const cells = new Array(w * h).fill('#');
  const { shape, pattern } = ARENAS[biome];
  const rooms = [
    { x: 2, y: 9, w: 9, h: 7, kind: 'start', links: [1] },
    { x: 14, y: 8, w: 10, h: 8, kind: 'shop', links: [0, 2, 3] },
    { x: 15, y: 2, w: 8, h: 4, kind: 'well', links: [1] },
    { x: 28, y: 3, w: 26, h: 18, kind: 'exit', links: [1] },
  ];
  for (const room of rooms) {
    const arena = room.kind === 'exit';
    for (let y = 0; y < room.h; y++) {
      for (let x = 0; x < room.w; x++) {
        const u = ((x + 0.5) / room.w) * 2 - 1;
        const v = ((y + 0.5) / room.h) * 2 - 1;
        if (!arena || SHAPES[shape](u, v, random())) {
          cells[(room.y + y) * w + room.x + x] = arena ? PATTERNS[pattern](Math.abs(u), Math.abs(v), x, y) : '.';
        }
      }
    }
  }
  return finish({ w, h, biome, cells, rooms }, random);
}

/** Connects the rooms, closes pockets nobody can reach and hangs up the torches. */
function finish({ w, h, biome, cells, rooms }, random) {
  // Corridors start in the middle of the rooms. They cut through everything solid, so every room can be reached.
  const center = (room) => [room.x + Math.floor(room.w / 2), room.y + Math.floor(room.h / 2)];
  const carve = (x0, y0, x1, y1) => {
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const cell = cells[y * w + x];
        cells[y * w + x] = cell === '%' || cell === '=' ? '=' : cell === '#' || cell === 'O' ? '.' : cell;
      }
    }
  };
  rooms.forEach((room, i) => {
    const [ax, ay] = center(room);
    carve(ax - 1, ay - 1, ax, ay);
    for (const n of room.links.filter((o) => o > i)) {
      const [bx, by] = center(rooms[n]);
      const [cx, cy] = random() < 0.5 ? [bx, ay] : [ax, by];
      carve(Math.min(ax, cx) - 1, Math.min(ay, cy) - 1, Math.max(ax, cx), Math.max(ay, cy));
      carve(Math.min(cx, bx) - 1, Math.min(cy, by) - 1, Math.max(cx, bx), Math.max(cy, by));
    }
  });

  // Rough outlines leave pockets nobody can reach. Fill them, so nothing important ever ends up there.
  const [sx, sy] = center(rooms[0]);
  const reached = new Set([sy * w + sx]);
  for (const cell of reached) {
    for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
      if (WALKABLE.includes(cells[next])) {
        reached.add(next);
      }
    }
  }
  cells.forEach((cell, i) => {
    if (WALKABLE.includes(cell) && !reached.has(i)) {
      cells[i] = '#';
    }
  });

  const torches = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, gap = 3; x < w - 1; x++, gap++) {
      if (cells[y * w + x] === '#' && cells[(y + 1) * w + x] === '.' && gap >= 4 && random() < 0.55) {
        torches.push([x, y]);
        gap = 0;
      }
    }
  }
  return { w, h, tile: 48, biome, cells: cells.join(''), rooms, torches };
}
