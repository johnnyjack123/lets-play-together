/*
 * Movement rules that server and browser must share, so that the browser can predict
 * the own player without waiting for the server. All functions are self-contained
 * because they are also sent to the browser as source text.
 */

/**
 * Determines where a blob wants to go, including reversed and drunk controls.
 *
 * @param {any} p - Blob with `id`, `ix`, `iy`, `bot` and `drunk`.
 * @param {{mod: string, playing: boolean, time: number}} env - Round rules and game time in seconds.
 * @returns {number[]} Direction vector, at most of length 1.
 */
export function steerBlob(p, env) {
  let x = p.ix;
  let y = p.iy;
  // Bots would not notice the inversion, so it only confuses humans.
  if (env.mod === 'invert' && !p.bot && env.playing) {
    x = -x;
    y = -y;
  }
  if (p.drunk > 0) {
    const sway = Math.sin(env.time * 4 + p.id) * 1.5;
    [x, y] = [x * Math.cos(sway) - y * Math.sin(sway), x * Math.sin(sway) + y * Math.cos(sway)];
  }
  return [x, y];
}

/**
 * Starts a dash in the steering direction, or straight ahead without input.
 *
 * @param {any} p - Blob, modified in place.
 * @param {number[]} direction - Result of `steerBlob`.
 * @param {string} mod - Active round modifier.
 */
export function dashBlob(p, [dx, dy], mod) {
  const length = Math.hypot(dx, dy);
  if (length > 0.15) {
    p.fx = dx / length;
    p.fy = dy / length;
  }
  p.vx += p.fx * 800;
  p.vy += p.fy * 800;
  p.dash = 0.28;
  p.cooldown = mod === 'turbo' ? 0.4 : 1.1;
}

/**
 * Accelerates and moves a blob.
 *
 * @param {any} p - Blob, modified in place.
 * @param {number[]} direction - Result of `steerBlob`.
 * @param {{mod: string, playing: boolean, spin: number, windAngle: number, others: any[]}} env -
 *   Round rules, floor rotation in rad/s and the other living blobs.
 * @param {number} dt - Time step in seconds.
 */
export function moveBlob(p, [sx, sy], env, dt) {
  const ice = env.mod === 'ice';
  const control = p.frozen > 0 ? 0 : p.stun > 0 ? 0.25 : 1;
  const accel = (ice ? 860 : 2500) * control;
  // Whoever was hit slides further than somebody who runs.
  const friction = ice || p.frozen > 0 ? 1.6 : p.stun > 0 ? 2.6 : 5.4;
  // Friction acts relative to the floor, so a spinning record carries everyone along.
  p.vx += (sx * accel - (p.vx + p.y * env.spin) * friction) * dt;
  p.vy += (sy * accel - (p.vy - p.x * env.spin) * friction) * dt;
  if (env.mod === 'wind' && env.playing) {
    p.vx += Math.cos(env.windAngle) * 500 * dt;
    p.vy += Math.sin(env.windAngle) * 500 * dt;
  }
  if (env.mod === 'magnet' && env.playing) {
    for (const other of env.others) {
      if (other.id !== p.id) {
        const distance = Math.hypot(other.x - p.x, other.y - p.y) || 1;
        p.vx += ((other.x - p.x) * 520 * dt) / distance;
        p.vy += ((other.y - p.y) * 520 * dt) / distance;
      }
    }
  }
  const speed = Math.hypot(p.vx, p.vy);
  if (speed > 1700) {
    p.vx *= 1700 / speed;
    p.vy *= 1700 / speed;
  }
  const steering = Math.hypot(sx, sy);
  if (steering > 0.15 && p.stun <= 0) {
    p.fx = sx / steering;
    p.fy = sy / steering;
  }
  p.x += p.vx * dt;
  p.y += p.vy * dt;
}

/**
 * Turns and moves the head of a snake.
 *
 * @param {any} p - Snake with position, `angle`, `length`, input, `boost` and `slow`; modified in place.
 * @param {number} dt - Time step in seconds.
 */
export function moveSnake(p, dt) {
  if (Math.hypot(p.ix, p.iy) > 0.15) {
    const thickness = 11 + Math.min(15, p.length / 130);
    const limit = (6.4 - thickness * 0.08) * dt;
    const wanted = Math.atan2(p.iy, p.ix) - p.angle;
    p.angle += Math.min(limit, Math.max(-limit, Math.atan2(Math.sin(wanted), Math.cos(wanted))));
    p.angle = Math.atan2(Math.sin(p.angle), Math.cos(p.angle));
  }
  p.boosting = p.boost && p.length > 130;
  const speed = (p.boosting ? 345 : 195) * (p.slow > 0 ? 0.55 : 1);
  p.x += Math.cos(p.angle) * speed * dt;
  p.y += Math.sin(p.angle) * speed * dt;
}

/**
 * Drives a car in track coordinates. The steering sets the direction relative to the road, so letting go straightens
 * the car at once. Curves push it outwards. Holding the brake while steering starts a drift, which turns tighter and
 * charges a boost.
 *
 * @param {any} p - Car with `dist`, `d`, `psi`, `v`, `push`, `brake`, `boost`, `spin`, `drift` (side) and `charge`
 *   (seconds); modified in place. `release` is set to the stage 1 to 3 when a charged drift ends, otherwise to 0.
 * @param {{curve: number, slope: number}} road - Track data at the position of the car.
 * @param {number} steer - Steering from -1 (left) to 1 (right).
 * @param {number} top - Current top speed in m/s.
 * @param {number} dt - Time step in seconds.
 * @returns {number} Impact speed if the car just drove into the barrier, otherwise 0.
 */
export function moveCar(p, road, steer, top, dt) {
  const wall = 10.5;
  p.release = 0;
  if (p.spin > 0 || p.v < 13) {
    p.drift = 0;
    p.charge = 0;
  } else if (p.drift && !p.brake) {
    p.release = p.charge > 2.3 ? 3 : p.charge > 1.4 ? 2 : p.charge > 0.65 ? 1 : 0;
    p.drift = 0;
    p.charge = 0;
  } else if (!p.drift && p.brake && Math.abs(steer) > 0.3 && p.v > 17) {
    p.drift = Math.sign(steer);
    p.charge = 0;
  }
  if (p.spin > 0) {
    p.v *= 1 - 1.6 * dt;
  } else if (p.brake && !p.drift && Math.abs(steer) <= 0.3) {
    p.v = Math.max(9, p.v - 38 * dt);
  } else {
    const goal = p.drift ? top * 0.96 : top;
    p.v += (goal - p.v) * (p.v > goal ? 1.8 : p.boost > 0 ? 3.2 : 0.95) * dt;
  }
  p.v = Math.max(0, p.v - road.slope * 7 * dt);
  if (p.spin <= 0) {
    let aim = steer * 0.5;
    if (p.drift) {
      // Countersteering widens the drift, steering into it charges faster.
      const into = steer * p.drift;
      aim = p.drift * (0.34 + into * 0.28);
      p.charge += (0.75 + Math.max(0, into) * 0.45) * dt;
    }
    p.psi += (aim - p.psi) * Math.min(1, 7.5 * Math.min(1, p.v / 10) * dt);
  }
  const along = (p.v * Math.cos(p.psi)) / Math.max(0.4, 1 - road.curve * p.d);
  p.dist += along * dt;
  p.push *= 1 - Math.min(1, 5 * dt);
  p.d += (p.v * Math.sin(p.psi) + p.push - (p.spin > 0 ? 0 : road.curve * p.v * p.v * 0.22)) * dt;
  let impact = 0;
  if (Math.abs(p.d) > wall) {
    const side = Math.sign(p.d);
    p.d = side * wall;
    const into = Math.max(0, p.psi * side) + Math.max(0, -road.curve * side * p.v * 0.22);
    if (into > 0.12) {
      impact = into * p.v;
      // Scraping along the barrier slows down, but never to a crawl.
      p.v = Math.max(Math.min(p.v, 17), p.v * (1 - Math.min(0.3, into * 0.45)));
      p.psi = -side * 0.08;
      p.push = -side * 6;
      p.drift = 0;
      p.charge = 0;
    }
  }
  return impact;
}

/**
 * Moves a dungeon hero or monster through a map of tiles and stops it at walls.
 *
 * @param {any} p - Figure with x, y, vx, vy, speed, radius, dash, dx and dy; modified in place.
 * @param {number[]} direction - Wanted direction with a length from 0 to 1.
 * @param {{w: number, h: number, tile: number, cells: string, slip: boolean}} map - Tiles, see `WALKABLE` in `crypt-map.js`.
 * @param {number} dt - Time step in seconds.
 */
export function moveHero(p, [sx, sy], map, dt) {
  const cell = (x, y) => map.cells[Math.floor(y / map.tile) * map.w + Math.floor(x / map.tile)] ?? '#';
  if (p.dash > 0) {
    p.dash -= dt;
    p.vx = p.dx * 820;
    p.vy = p.dy * 820;
  } else {
    const follow = 1 - Math.exp(-(map.slip ? 2.6 : 17) * dt);
    // Sludge holds everybody back, only a roll gets through at full speed.
    const speed = p.speed * (cell(p.x, p.y) === '~' ? 0.55 : 1);
    p.vx += (sx * speed - p.vx) * follow;
    p.vy += (sy * speed - p.vy) * follow;
  }
  const solid = (x, y) => !'.=~^'.includes(cell(x, y));
  const r = p.radius;
  const blocked = (x, y) => solid(x - r, y - r) || solid(x + r, y - r) || solid(x - r, y + r) || solid(x + r, y + r);
  // One axis after the other, so figures slide along walls instead of sticking to them.
  const x = p.x + p.vx * dt;
  if (blocked(x, p.y)) {
    p.vx = 0;
  } else {
    p.x = x;
  }
  const y = p.y + p.vy * dt;
  if (blocked(p.x, y)) {
    p.vy = 0;
  } else {
    p.y = y;
  }
}
