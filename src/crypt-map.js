const CELL_W = 16;
const CELL_H = 14;

/**
 * Builds a random floor: rooms on a coarse grid, all connected by corridors.
 *
 * @param {number} floor - Depth, starting at 1; deeper floors have more rooms.
 * @param {() => number} random - Random source in [0, 1).
 * @returns {{w: number, h: number, tile: number, cells: string, rooms: {x: number, y: number, w: number, h: number, kind: string, links: number[]}[]}}
 *   Tiles (`#` wall, `.` floor) and rooms in tile units. Room 0 is the start, the farthest one holds the exit.
 */
export function digFloor(floor, random) {
  const columns = 3;
  const rows = Math.min(4, 2 + Math.floor((floor + 1) / 3));
  const w = columns * CELL_W + 2;
  const h = rows * CELL_H + 2;
  const cells = new Array(w * h).fill('#');
  const whole = (from, to) => from + Math.floor(random() * (to - from + 1));
  const carve = (x0, y0, x1, y1) => {
    for (let y = Math.max(1, y0); y <= Math.min(h - 2, y1); y++) {
      for (let x = Math.max(1, x0); x <= Math.min(w - 2, x1); x++) {
        cells[y * w + x] = '.';
      }
    }
  };
  const rooms = [];
  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const rw = whole(9, 13);
      const rh = whole(8, 11);
      const x = 1 + column * CELL_W + whole(1, CELL_W - rw - 1);
      const y = 1 + row * CELL_H + whole(1, CELL_H - rh - 1);
      carve(x, y, x + rw - 1, y + rh - 1);
      rooms.push({ x, y, w: rw, h: rh, kind: 'fight', links: [] });
    }
  }
  const center = (room) => [room.x + Math.floor(room.w / 2), room.y + Math.floor(room.h / 2)];
  const connect = (a, b) => {
    const [ax, ay] = center(rooms[a]);
    const [bx, by] = center(rooms[b]);
    const sideways = random() < 0.5;
    const cx = sideways ? bx : ax;
    const cy = sideways ? ay : by;
    carve(Math.min(ax, cx), Math.min(ay, cy), Math.max(ax, cx) + 1, Math.max(ay, cy) + 1);
    carve(Math.min(cx, bx), Math.min(cy, by), Math.max(cx, bx) + 1, Math.max(cy, by) + 1);
    rooms[a].links.push(b);
    rooms[b].links.push(a);
  };
  const neighbors = (i) => [i % columns > 0 ? i - 1 : -1, i % columns < columns - 1 ? i + 1 : -1, i - columns, i + columns]
    .filter((n) => n >= 0 && n < rooms.length);
  // Random spanning tree, plus a few loops so that the way back is not always the same.
  const reached = new Set([0]);
  while (reached.size < rooms.length) {
    const from = [...reached][Math.floor(random() * reached.size)];
    const open = neighbors(from).filter((n) => !reached.has(n));
    if (open.length > 0) {
      const to = open[Math.floor(random() * open.length)];
      connect(from, to);
      reached.add(to);
    }
  }
  for (let i = 0; i < rooms.length; i++) {
    for (const n of neighbors(i)) {
      if (n > i && !rooms[i].links.includes(n) && random() < 0.18) {
        connect(i, n);
      }
    }
  }
  const far = [0];
  const distance = new Map([[0, 0]]);
  for (const i of far) {
    for (const n of rooms[i].links) {
      if (!distance.has(n)) {
        distance.set(n, distance.get(i) + 1);
        far.push(n);
      }
    }
  }
  rooms[0].kind = 'start';
  rooms[far.at(-1)].kind = 'exit';
  const others = rooms.filter((room) => room.kind === 'fight').sort(() => random() - 0.5);
  others[0].kind = 'chest';
  others[1].kind = 'well';
  if (floor > 1 && others.length > 3) {
    others[2].kind = 'elite';
  }
  // Pillars give cover, but never in the middle of a room or next to its walls.
  for (const room of rooms) {
    if (room.kind === 'fight' && random() < 0.7) {
      for (const [px, py] of [[2, 2], [room.w - 3, 2], [2, room.h - 3], [room.w - 3, room.h - 3]]) {
        cells[(room.y + py) * w + room.x + px] = '#';
      }
    }
  }
  return { w, h, tile: 48, cells: cells.join(''), rooms };
}
