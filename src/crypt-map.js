const CELL_W = 17;
const CELL_H = 15;
const GRID = 4;

/** Tiles figures can walk on: floor, bridge, sludge (slow) and spikes. The others are `#` wall, `O` pillar and `%` pit. */
export const WALKABLE = '.=~^';
/** Number of different regions; each lasts two floors and ends with its boss. */
export const BIOMES = 5;

/**
 * Region of a floor.
 *
 * @param {number} floor - Depth, starting at 1.
 * @returns {number} Index from 0 to `BIOMES - 1`.
 */
export function biomeOf(floor) {
  return Math.floor((floor - 1) / 2) % BIOMES;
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
  maze: (a, b, x) => (x % 4 === 2 && b > 0.3 && a > 0.2 ? 'O' : '.'),
};

/* Which outlines and furniture fit the region: cellar, sewer, mushroom cave, crypt, kitchen */
const STYLES = [
  { shapes: ['rect', 'corner', 'hall', 'rect'], patterns: ['pillars', 'gallery', 'maze', 'empty', 'pool'] },
  { shapes: ['rect', 'octagon', 'hall', 'cross'], patterns: ['pool', 'moat', 'chasm', 'swamp', 'gallery'] },
  { shapes: ['cave', 'round', 'cave', 'cross'], patterns: ['swamp', 'pool', 'pillars', 'empty', 'chasm'] },
  { shapes: ['octagon', 'cross', 'hall', 'rect'], patterns: ['gallery', 'lanes', 'pillars', 'moat', 'ring'] },
  { shapes: ['rect', 'octagon', 'corner', 'round'], patterns: ['chasm', 'chess', 'moat', 'lanes', 'pillars'] },
];
const SPECIALS = ['shop', 'altar', 'plates', 'ambush', 'elite', 'trap'];

/**
 * Builds a random floor. The ground plan grows room by room, so no two floors have the same outline.
 * Dead ends hold the special rooms, which makes detours worthwhile.
 *
 * @param {number} floor - Depth, starting at 1; deeper floors have more rooms.
 * @param {() => number} random - Random source in [0, 1).
 * @returns {{w: number, h: number, tile: number, biome: number, cells: string, torches: number[][],
 *   rooms: {x: number, y: number, w: number, h: number, kind: string, links: number[]}[]}}
 *   Tiles and rooms in tile units. Room 0 is the start, the farthest one holds the exit. Torches hang on wall tiles.
 */
export function digFloor(floor, random) {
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
