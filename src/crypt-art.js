/**
 * Everything the dungeon crawler draws in the world: rooms, light sources, heroes and monsters.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {any} Region descriptions and drawing functions; all of them expect world coordinates.
 */
export function createCryptArt() {
  const TAU = Math.PI * 2;
  const INK = '#140d1f';
  const EMOJI = '"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
  const CHUNK = 8;
  /* floor: two tones and joint; wall: top, rim, bricks, joint; pit and sludge colors; light; dust color */
  const THEMES = [
    { name: 'Omas Keller', floor: ['#6b5140', '#624a3a', '#4a372c'], top: '#251b2a', rim: '#a77c5a', brick: ['#8a5a44', '#7c4f3d', '#4d3029'], pit: ['#1a1018', '#0c070d'], pool: ['#8a5a2a', '#c98a45'], light: '#ffb45a', dust: '#ffe0b0', rug: ['#8c2f45', '#e0a24a'] },
    { name: 'Kanalisation', floor: ['#4a6159', '#435850', '#2f403c'], top: '#13211f', rim: '#7fc4a8', brick: ['#47705f', '#3e6354', '#243d36'], pit: ['#1f5f6b', '#0f3a49'], pool: ['#5f9a3a', '#a6e05a'], light: '#8affc8', dust: '#b8ffe6', rug: ['#2c5a70', '#8ad8e6'] },
    { name: 'Pilzhöhle', floor: ['#5a4670', '#523f68', '#3b2c4e'], top: '#1b1230', rim: '#c98aff', brick: ['#6f4a92', '#634185', '#3b2556'], pit: ['#1c0f38', '#0d0620'], pool: ['#b04a9a', '#ff9ae0'], light: '#ff8af0', dust: '#ffc8ff', rug: ['#3f7a4a', '#a8f08a'] },
    { name: 'Alte Gruft', floor: ['#555c78', '#4c536e', '#363b52'], top: '#141828', rim: '#9fb4e6', brick: ['#5f6a90', '#545e82', '#30374f'], pit: ['#0f1526', '#070a14'], pool: ['#3f6f8a', '#8ad0f0'], light: '#8ab8ff', dust: '#d0e4ff', rug: ['#4a2f7a', '#c0a0ff'] },
    { name: 'Höllenküche', floor: ['#7a3f36', '#e0b48a', '#4a231f'], top: '#260d10', rim: '#ff8a4a', brick: ['#9c3f2c', '#8a3626', '#541c16'], pit: ['#ff7a1f', '#d8380f'], pool: ['#a82a1a', '#ff6a3a'], light: '#ff7a3a', dust: '#ffb070', rug: ['#2a2a34', '#e8e8f0'] },
    { name: 'Wurzelwald', floor: ['#3f5a34', '#385230', '#2a3d24'], top: '#13230f', rim: '#7fc45a', brick: ['#5f4630', '#523b28', '#2f2116'], pit: ['#1a2a12', '#0b1408'], pool: ['#5a4a2a', '#9a8450'], light: '#d8ff7a', dust: '#e4ff8a', rug: ['#6a3f2a', '#e0b86a'] },
    { name: 'Versunkene Stadt', floor: ['#3a6f86', '#33657c', '#234a5e'], top: '#0c2236', rim: '#5ae0e6', brick: ['#d06a78', '#b9586c', '#5a2a44'], pit: ['#0a2a4a', '#041424'], pool: ['#2f8a5a', '#7ae0a0'], light: '#6af0ff', dust: '#c8f6ff', rug: ['#c8a84a', '#fff0b0'] },
    { name: 'Raumschiff', floor: ['#565e76', '#4d556c', '#343a4e'], top: '#10131f', rim: '#8ad0ff', brick: ['#78829e', '#6a748f', '#2c3246'], pit: ['#05060f', '#02030a'], pool: ['#3a8a2a', '#a0ff5a'], light: '#7ac8ff', dust: '#cfe6ff', rug: ['#2a3a6a', '#ffb02e'] },
  ];

  const glows = new Map();
  /** Soft round light, drawn once per color. */
  function glow(color) {
    let image = glows.get(color);
    if (!image) {
      image = document.createElement('canvas');
      image.width = image.height = 128;
      const g = image.getContext('2d');
      const fade = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      fade.addColorStop(0, color);
      fade.addColorStop(0.5, `${color}88`);
      fade.addColorStop(1, `${color}00`);
      g.fillStyle = fade;
      g.fillRect(0, 0, 128, 128);
      glows.set(color, image);
    }
    return image;
  }

  /* ---------- Rooms ---------- */

  let chunks = new Map();
  let scale = 1;
  let map = null;
  const cellAt = (x, y) => (x < 0 || y < 0 || x >= map.w || y >= map.h ? '#' : map.cells[y * map.w + x]);
  const wall = (x, y) => cellAt(x, y) === '#';

  function paintFloor(g, x, y, hash, theme) {
    const [a, b, joint] = theme.floor;
    g.fillStyle = map.biome === 4 ? ((x + y) % 2 ? a : '#8f5a48') : hash % 3 ? a : b;
    g.fillRect(0, 0, 48.5, 48.5);
    g.strokeStyle = joint;
    g.lineWidth = 2;
    if (map.biome === 0) {
      // Planks
      for (const py of [0, 16, 32]) {
        g.fillStyle = (hash + py) % 5 < 2 ? '#0000001c' : '#ffffff08';
        g.fillRect(0, py, 48, 15);
        g.fillStyle = joint;
        g.fillRect(0, py + 14.5, 48, 1.8);
        g.fillRect(((hash * 7 + py * 5) % 5) * 11, py, 1.8, 15);
      }
    } else if (map.biome === 2) {
      g.fillStyle = '#0000001f';
      for (let i = 0; i < 4; i++) {
        g.beginPath();
        g.ellipse((hash * (i + 3) * 13) % 48, (hash * (i + 5) * 7) % 48, 5 + (i % 3) * 3, 3 + (i % 2) * 2, i, 0, TAU);
        g.fill();
      }
      g.strokeStyle = '#8ae07a55';
      if (hash % 4 === 0) {
        g.beginPath();
        for (let i = 0; i < 4; i++) {
          g.moveTo(12 + i * 5, 34);
          g.lineTo(9 + i * 7, 24 + (i % 2) * 3);
        }
        g.stroke();
      }
    } else if (map.biome === 5) {
      // Grass, leaves and small flowers
      g.strokeStyle = '#6fa04a88';
      g.beginPath();
      for (let i = 0; i < 5; i++) {
        const gx = (hash * (i + 3) * 11) % 46;
        const gy = 8 + ((hash * (i + 2) * 17) % 38);
        g.moveTo(gx, gy);
        g.lineTo(gx - 2, gy - 6);
        g.moveTo(gx + 2, gy);
        g.lineTo(gx + 5, gy - 5);
      }
      g.stroke();
      if (hash % 6 === 0) {
        g.fillStyle = ['#ffd0e6', '#ffe27a', '#d0c0ff'][hash % 3];
        g.beginPath();
        g.arc(12 + (hash % 25), 12 + (hash % 21), 2.6, 0, TAU);
        g.fill();
      }
    } else if (map.biome === 6) {
      // Sand ripples over old tiles
      g.strokeStyle = '#ffffff12';
      g.beginPath();
      for (const py of [10, 25, 40]) {
        g.moveTo(0, py);
        g.bezierCurveTo(12, py - 5, 32, py + 5, 48, py);
      }
      g.stroke();
      if (hash % 5 === 0) {
        g.strokeStyle = joint;
        g.strokeRect(6, 6, 36, 36);
      }
    } else {
      g.strokeRect(0.5, 0.5, 48, 48);
      if (map.biome === 7) {
        g.fillStyle = '#0003';
        for (const [px, py] of [[6, 6], [42, 6], [6, 42], [42, 42]]) {
          g.fillRect(px - 1.5, py - 1.5, 3, 3);
        }
        if (hash % 8 === 0) {
          g.fillStyle = '#ffb02e66';
          for (let i = 0; i < 3; i++) {
            shape(g, [[8 + i * 12, 36], [14 + i * 12, 36], [20 + i * 12, 28], [14 + i * 12, 28]]);
            g.fill();
          }
        }
      } else if (map.biome !== 4 && hash % 4 === 0) {
        g.beginPath();
        g.moveTo(24, 0);
        g.lineTo(24, 48);
        g.stroke();
      }
      g.fillStyle = '#ffffff0f';
      g.fillRect(2, 2, 44, 3);
    }
    if (hash % 9 === 0) {
      g.strokeStyle = '#00000045';
      g.lineWidth = 1.6;
      g.beginPath();
      g.moveTo(8, 12);
      g.lineTo(20, 20);
      g.lineTo(18, 31);
      g.lineTo(31, 38);
      g.stroke();
    }
  }

  function paintSpecial(g, x, y, cell, theme) {
    if (cell === '%' || cell === '=') {
      const edge = !'%='.includes(cellAt(x, y - 1));
      const fade = g.createLinearGradient(0, 0, 0, 48);
      fade.addColorStop(0, theme.pit[0]);
      fade.addColorStop(1, theme.pit[1]);
      g.fillStyle = fade;
      g.fillRect(0, 0, 48.5, 48.5);
      if (map.biome === 7) {
        // A window into space
        for (let i = 0; i < 6; i++) {
          g.fillStyle = i % 3 ? '#ffffffaa' : '#8ad0ffcc';
          g.fillRect(((x * 31 + i * 17 + y * 7) * 13) % 46, ((y * 29 + i * 23 + x * 5) * 11) % 46, 1 + (i % 2), 1 + (i % 2));
        }
      }
      if (edge) {
        g.fillStyle = theme.floor[2];
        g.fillRect(0, 0, 48.5, 13);
        g.fillStyle = '#0006';
        g.fillRect(0, 9, 48.5, 8);
      }
    }
    if (cell === '=') {
      const across = '%'.includes(cellAt(x, y - 1)) || '%'.includes(cellAt(x, y + 1));
      for (let i = 0; i < 4; i++) {
        g.fillStyle = i % 2 ? '#a8754a' : '#97663f';
        if (across) {
          g.fillRect(i * 12 + 1, 1, 10.5, 46);
        } else {
          g.fillRect(1, i * 12 + 1, 46, 10.5);
        }
      }
      g.fillStyle = '#0004';
      g.fillRect(across ? 0 : 5, across ? 5 : 0, across ? 48 : 3, across ? 3 : 48);
      g.fillRect(across ? 0 : 40, across ? 40 : 0, across ? 48 : 3, across ? 3 : 48);
    } else if (cell === '~') {
      const round = (dx, dy, ex, ey) => (cellAt(x + dx, y + dy) !== '~' && cellAt(x + ex, y + ey) !== '~' ? 20 : 0);
      g.fillStyle = theme.pool[0];
      g.beginPath();
      g.roundRect(0, 0, 48.5, 48.5, [round(-1, 0, 0, -1), round(1, 0, 0, -1), round(1, 0, 0, 1), round(-1, 0, 0, 1)]);
      g.fill();
      g.fillStyle = `${theme.pool[1]}66`;
      g.beginPath();
      g.ellipse(14 + ((x * 7) % 18), 17 + ((y * 5) % 14), 11, 4, -0.2, 0, TAU);
      g.fill();
    } else if (cell === '^') {
      g.fillStyle = '#00000038';
      g.beginPath();
      g.roundRect(4, 4, 40, 40, 5);
      g.fill();
      g.fillStyle = '#0a0710';
      for (const [hx, hy] of [[14, 16], [34, 16], [24, 28], [14, 39], [34, 39]]) {
        g.beginPath();
        g.ellipse(hx, hy, 4, 2.4, 0, 0, TAU);
        g.fill();
      }
    }
  }

  function paintWall(g, x, y, hash, theme) {
    const [a, b, joint] = theme.brick;
    if (!wall(x, y + 1)) {
      g.fillStyle = joint;
      g.fillRect(0, 0, 48.5, 48.5);
      if (map.biome === 5) {
        // Trunks standing close together
        for (let i = 0; i < 3; i++) {
          g.fillStyle = (hash + i) % 2 ? a : b;
          g.beginPath();
          g.roundRect(i * 16 + 1, -2, 14, 52, 5);
          g.fill();
          g.fillStyle = '#0003';
          g.fillRect(i * 16 + 9, 4 + ((hash + i * 7) % 14), 2, 22);
        }
      } else if (map.biome === 6) {
        // Coral on dark rock
        for (let i = 0; i < 6; i++) {
          g.fillStyle = [a, b, '#e8a04a', '#8a6ad0'][(hash + i) % 4];
          g.beginPath();
          g.arc(4 + i * 8, 34 - ((hash * (i + 2)) % 18), 7 + ((hash + i) % 4), 0, TAU);
          g.fill();
        }
      } else if (map.biome === 7) {
        g.fillStyle = hash % 2 ? a : b;
        g.fillRect(2, 5, 44.5, 34);
        g.fillStyle = '#0004';
        g.fillRect(23, 5, 2, 34);
        g.fillStyle = ['#5ae0b0', '#ff5a6a', '#ffb02e', '#8ad0ff'][hash % 4];
        g.fillRect(8 + (hash % 3) * 10, 13, 9, 4);
        g.fillStyle = '#ffffff30';
        g.fillRect(2, 5, 44.5, 2);
      }
      for (let row = 0; map.biome < 5 && row < 4; row++) {
        for (let i = -1; i < 3; i++) {
          g.fillStyle = (hash + row * 3 + i) % 3 ? a : b;
          g.beginPath();
          g.roundRect(i * 24 + (row % 2 ? 12 : 0) + 1, row * 12 + 1, 22, 10, 2.5);
          g.fill();
        }
      }
      const fade = g.createLinearGradient(0, 0, 0, 48);
      fade.addColorStop(0, '#ffffff18');
      fade.addColorStop(0.4, '#0000');
      fade.addColorStop(1, '#0008');
      g.fillStyle = fade;
      g.fillRect(0, 0, 48.5, 48.5);
    } else {
      g.fillStyle = theme.top;
      g.fillRect(0, 0, 48.5, 48.5);
      g.fillStyle = '#ffffff07';
      g.beginPath();
      g.roundRect(4 + (hash % 9), 6 + (hash % 13), 20, 12, 4);
      g.fill();
      if (map.biome === 5) {
        // Treetops
        for (let i = 0; i < 3; i++) {
          g.fillStyle = ['#1d3a17', '#24471c', '#193314'][(hash + i) % 3];
          g.beginPath();
          g.arc(10 + i * 14, 14 + ((hash * (i + 3)) % 24), 13, 0, TAU);
          g.fill();
        }
      }
    }
    // Bright rim where the top of the wall ends
    g.fillStyle = theme.rim;
    if (!wall(x, y + 1)) {
      g.fillRect(0, -1, 48.5, 4);
    }
    if (!wall(x, y - 1)) {
      g.fillRect(0, 0, 48.5, 4);
    }
    const open = (dx) => !wall(x + dx, y) && !wall(x + dx, y + 1);
    if (wall(x, y + 1) && open(-1)) {
      g.fillRect(0, 0, 4, 48.5);
    }
    if (wall(x, y + 1) && open(1)) {
      g.fillRect(44.5, 0, 4, 48.5);
    }
  }

  function paintPillar(g, theme) {
    const [a, b, joint] = theme.brick;
    if (map.biome === 5) {
      // A tree
      shadow(g, 26, 42, 21);
      g.beginPath();
      g.roundRect(15, 10, 18, 34, 6);
      ink(g, a);
      for (const [px, py, size, color] of [[10, 4, 15, '#3f7a34'], [38, 4, 15, '#3f7a34'], [24, -10, 19, '#56983f']]) {
        g.beginPath();
        g.arc(px, py, size, 0, TAU);
        ink(g, color);
      }
      return;
    }
    if (map.biome === 6) {
      // A branch of coral
      shadow(g, 26, 42, 19);
      for (const [px, height, color] of [[10, 26, '#ff8a7a'], [34, 30, '#ff8a7a'], [20, 46, '#ff6f8f']]) {
        g.beginPath();
        g.roundRect(px, 44 - height, 11, height, 5.5);
        ink(g, color);
      }
      return;
    }
    g.fillStyle = '#0005';
    g.beginPath();
    g.ellipse(26, 42, 23, 9, 0, 0, TAU);
    g.fill();
    g.fillStyle = joint;
    g.beginPath();
    g.roundRect(4, -4, 40, 48, 9);
    g.fill();
    g.fillStyle = b;
    g.beginPath();
    g.roundRect(7, 4, 34, 37, 6);
    g.fill();
    g.fillStyle = '#ffffff1c';
    g.fillRect(11, 10, 7, 28);
    g.fillStyle = theme.rim;
    g.beginPath();
    g.roundRect(3, -8, 42, 17, 7);
    g.fill();
    g.fillStyle = a;
    g.beginPath();
    g.roundRect(6, -5, 36, 10, 5);
    g.fill();
  }

  function paintRug(g, room, theme) {
    const w = Math.min(5, room.w - 3) * 48;
    const h = Math.min(4, room.h - 3) * 48;
    g.save();
    g.translate((room.x + room.w / 2) * 48, (room.y + room.h / 2) * 48);
    g.fillStyle = theme.rug[0];
    g.strokeStyle = theme.rug[1];
    g.lineWidth = 5;
    g.beginPath();
    g.roundRect(-w / 2, -h / 2, w, h, 14);
    g.fill();
    g.beginPath();
    g.roundRect(-w / 2 + 10, -h / 2 + 10, w - 20, h - 20, 9);
    g.stroke();
    g.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.moveTo(i * 38, -13);
      g.lineTo(i * 38 + 11, 0);
      g.lineTo(i * 38, 13);
      g.lineTo(i * 38 - 11, 0);
      g.closePath();
      g.stroke();
    }
    g.restore();
  }

  const CLUTTER = [['🧦', '🥫', '📦', '🕸️', '🧹'], ['🐟', '🧻', '🦴', '🥾', '🐌'], ['🍄', '🌱', '🪨', '🌿', '🐛'], ['💀', '🦴', '🕸️', '⚱️', '🪦'], ['🌶️', '🍳', '🍖', '🧂', '🥄'], ['🍂', '🌰', '🪵', '🌼', '🐞'], ['🐚', '⚓', '🪸', '🏺', '🌿'], ['🔩', '🛰️', '🔋', '📡', '🧑‍🚀']];

  function paintChunk(cx, cy) {
    const theme = THEMES[map.biome];
    const image = document.createElement('canvas');
    image.width = image.height = Math.ceil(CHUNK * 48 * scale);
    const g = image.getContext('2d');
    g.scale(scale, scale);
    g.translate(-cx * CHUNK * 48, -cy * CHUNK * 48);
    // One extra row and column, because pillars and shadows reach over the border.
    const each = (paint) => {
      for (let y = cy * CHUNK - 1; y <= (cy + 1) * CHUNK; y++) {
        for (let x = cx * CHUNK - 1; x <= (cx + 1) * CHUNK; x++) {
          g.save();
          g.translate(x * 48, y * 48);
          paint(x, y, cellAt(x, y), (((x + 40) * 7919) ^ ((y + 40) * 104729)) >>> 0);
          g.restore();
        }
      }
    };
    each((x, y, cell, hash) => {
      if (cell !== '#') {
        paintFloor(g, x, y, hash, theme);
      }
    });
    for (const room of map.rooms) {
      if (['start', 'shop', 'altar', 'chest'].includes(room.kind)) {
        paintRug(g, room, theme);
      }
    }
    each((x, y, cell, hash) => {
      if (cell === '#') {
        return;
      }
      paintSpecial(g, x, y, cell, theme);
      const next = wall(x - 1, y) || wall(x + 1, y) || wall(x, y - 1);
      if (cell === '.' && hash % (next ? 7 : 41) === 0) {
        const list = CLUTTER[map.biome];
        g.save();
        g.translate(24, 26);
        g.rotate(((hash % 7) - 3) * 0.12);
        g.globalAlpha = 0.7;
        g.font = `${15 + (hash % 5)}px ${EMOJI}`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(list[hash % list.length], 0, 0);
        g.restore();
      }
      // Soft shadows next to the walls give the rooms depth.
      const shade = (x0, y0, x1, y1, rx, ry, rw, rh) => {
        const fade = g.createLinearGradient(x0, y0, x1, y1);
        fade.addColorStop(0, '#0009');
        fade.addColorStop(1, '#0000');
        g.fillStyle = fade;
        g.fillRect(rx, ry, rw, rh);
      };
      if (wall(x, y - 1)) {
        shade(0, 0, 0, 26, 0, 0, 48.5, 26);
      }
      if (wall(x - 1, y)) {
        shade(0, 0, 15, 0, 0, 0, 15, 48.5);
      }
      if (wall(x + 1, y)) {
        shade(48, 0, 33, 0, 33, 0, 15.5, 48.5);
      }
    });
    each((x, y, cell, hash) => {
      if (cell === '#') {
        paintWall(g, x, y, hash, theme);
      } else if (cell === 'O') {
        paintPillar(g, theme);
      }
    });
    return image;
  }

  /** Prepares a new floor or a new resolution. */
  function setMap(next, resolution) {
    map = next;
    scale = Math.min(1.6, resolution);
    chunks = new Map();
  }

  /** Draws the visible part of the floor from cached pictures; at most two new ones per frame. */
  function drawFloor(ctx, x0, y0, x1, y1) {
    let fresh = 0;
    const size = CHUNK * 48;
    for (let cy = Math.floor(y0 / size); cy <= Math.floor(y1 / size); cy++) {
      for (let cx = Math.floor(x0 / size); cx <= Math.floor(x1 / size); cx++) {
        if (cx < 0 || cy < 0 || cx * CHUNK >= map.w || cy * CHUNK >= map.h) {
          continue;
        }
        const key = cy * 100 + cx;
        let image = chunks.get(key);
        if (!image && (fresh < 2 || chunks.size < 9)) {
          fresh++;
          image = paintChunk(cx, cy);
          if (chunks.size > 20) {
            chunks.delete(chunks.keys().next().value);
          }
        }
        if (image) {
          // The most recently used pictures stay in the cache.
          chunks.delete(key);
          chunks.set(key, image);
          ctx.drawImage(image, cx * size, cy * size, size + 0.7, size + 0.7);
        }
      }
    }
  }

  /** Spikes that are out right now or about to come out. */
  function drawSpikes(ctx, x0, y0, x1, y1, time) {
    const phase = time % 2.6;
    const height = phase < 0.8 ? 1 : phase > 2.2 ? 0.25 : 0;
    if (height === 0) {
      return;
    }
    for (let y = Math.max(0, Math.floor(y0 / 48)); y <= Math.min(map.h - 1, Math.floor(y1 / 48)); y++) {
      for (let x = Math.max(0, Math.floor(x0 / 48)); x <= Math.min(map.w - 1, Math.floor(x1 / 48)); x++) {
        if (cellAt(x, y) === '^') {
          for (const [hx, hy] of [[14, 16], [34, 16], [24, 28], [14, 39], [34, 39]]) {
            ctx.fillStyle = height === 1 ? '#e8eef8' : '#9aa4b8';
            ctx.beginPath();
            ctx.moveTo(x * 48 + hx - 4, y * 48 + hy);
            ctx.lineTo(x * 48 + hx, y * 48 + hy - 19 * height);
            ctx.lineTo(x * 48 + hx + 4, y * 48 + hy);
            ctx.fill();
          }
        }
      }
    }
  }

  function drawTorch(ctx, [tx, ty], now) {
    const x = (tx + 0.5) * 48;
    const y = (ty + 0.62) * 48;
    const sway = Math.sin(now * 9 + tx * 3) * 2;
    if (map.biome > 4) {
      // Fireflies in a jar, a glowing shell, or a lamp
      ctx.globalAlpha = 0.5;
      ctx.drawImage(glow(THEMES[map.biome].light), x - 26, y - 26, 52, 52);
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.roundRect(x - 9, y - 7, 18, map.biome === 7 ? 7 : 16, 5);
      ink(ctx, map.biome === 7 ? '#e6f6ff' : THEMES[map.biome].light, 2.5);
      if (map.biome === 5) {
        ctx.fillStyle = '#5a7a1a';
        ctx.fillRect(x - 4 + sway, y - 2, 3, 3);
        ctx.fillRect(x + 1 - sway, y + 3, 3, 3);
      }
      return;
    }
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(x - 3, y, 6, 14);
    for (const [size, color] of [[10, THEMES[map.biome].light], [5.5, '#fff6d8']]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - size * 0.7, y);
      ctx.quadraticCurveTo(x - size * 0.8, y - size, x + sway, y - size * 2.1);
      ctx.quadraticCurveTo(x + size * 0.8, y - size, x + size * 0.7, y);
      ctx.fill();
    }
  }

  /** A flame with its foot at the given point. */
  function flame(ctx, x, y, size, now) {
    const sway = Math.sin(now * 11 + x) * size * 0.18;
    for (const [part, color] of [[1, '#ff7a2a'], [0.7, '#ffc04a'], [0.38, '#fff6d8']]) {
      const r = size * part;
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.moveTo(x - r * 0.6, y);
      ctx.quadraticCurveTo(x - r * 0.8, y - r * 0.9, x + sway, y - r * 2);
      ctx.quadraticCurveTo(x + r * 0.8, y - r * 0.9, x + r * 0.6, y);
      ctx.fill();
    }
  }

  /** Bowl on dark floors; it can be lit with a torch. */
  function drawBowl(ctx, x, y, lit, now) {
    shadow(ctx, x, y + 14, 19);
    shape(ctx, [[x - 5, y], [x + 5, y], [x + 10, y + 15], [x - 10, y + 15]]);
    ink(ctx, '#4a4458');
    if (lit) {
      flame(ctx, x, y - 2, 17, now);
    }
    ctx.beginPath();
    ctx.moveTo(x - 20, y - 7);
    ctx.quadraticCurveTo(x, y + 17, x + 20, y - 7);
    ctx.closePath();
    ink(ctx, lit ? '#a8693c' : '#6a6478');
  }

  /* ---------- Figures ---------- */

  function shadow(ctx, x, y, r) {
    ctx.fillStyle = '#00000059';
    ctx.beginPath();
    ctx.ellipse(x, y, r * 1.1, r * 0.42, 0, 0, TAU);
    ctx.fill();
  }

  /** Fills and outlines the current path. */
  function ink(ctx, color, width = 3) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.strokeStyle = INK;
    ctx.stroke();
    ctx.fillStyle = color;
    ctx.fill();
  }

  function shape(ctx, points) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.closePath();
  }

  function eyes(ctx, x, y, gap, size, angle, pupil = INK, white = '#fff') {
    for (const side of [-1, 1]) {
      ctx.fillStyle = white;
      ctx.beginPath();
      ctx.ellipse(x + side * gap, y, size, size * 1.15, 0, 0, TAU);
      ctx.fill();
      ctx.fillStyle = pupil;
      ctx.beginPath();
      ctx.arc(x + side * gap + Math.cos(angle) * size * 0.4, y + Math.sin(angle) * size * 0.4, size * 0.55, 0, TAU);
      ctx.fill();
    }
  }

  function hat(ctx, kind, color) {
    if (kind === 'ritter') {
      ctx.beginPath();
      ctx.moveTo(-1, -31);
      ctx.quadraticCurveTo(-14, -48, -23, -31);
      ctx.quadraticCurveTo(-12, -35, -1, -27);
      ink(ctx, color);
      ctx.beginPath();
      ctx.arc(0, -17, 16, Math.PI * 0.98, TAU * 1.01);
      ctx.lineTo(16, -14);
      ctx.lineTo(-16, -14);
      ctx.closePath();
      ink(ctx, '#c4cede');
      ctx.fillStyle = '#fff8';
      ctx.fillRect(-9, -28, 5, 10);
      ctx.fillStyle = '#8a96ae';
      ctx.fillRect(-16, -17, 32, 4);
    } else if (kind === 'magier') {
      shape(ctx, [[-13, -17], [-2, -34], [-8, -48], [8, -37], [13, -17]]);
      ink(ctx, '#5b3ad6');
      ctx.beginPath();
      ctx.ellipse(0, -17, 22, 5.5, 0, 0, TAU);
      ink(ctx, '#7450f0');
      ctx.fillStyle = '#ffd84a';
      ctx.fillRect(-12, -24, 24, 4);
      ctx.beginPath();
      ctx.arc(2, -34, 2.6, 0, TAU);
      ctx.fill();
    } else if (kind === 'jaeger') {
      ctx.beginPath();
      ctx.moveTo(-18, -12);
      ctx.quadraticCurveTo(-15, -36, 3, -36);
      ctx.quadraticCurveTo(17, -31, 18, -12);
      ctx.quadraticCurveTo(0, -24, -18, -12);
      ink(ctx, '#3f8f52');
      ctx.beginPath();
      ctx.ellipse(12, -35, 3, 11, 0.6, 0, TAU);
      ink(ctx, '#ff6a5a', 2);
    } else {
      ctx.beginPath();
      ctx.roundRect(-13, -33, 26, 16, 5);
      ink(ctx, '#ffffff');
      ctx.fillStyle = '#ff4a5a';
      ctx.fillRect(-2.5, -31, 5, 12);
      ctx.fillRect(-6, -27.5, 12, 5);
    }
  }

  function weapon(ctx, kind, angle, swing) {
    ctx.save();
    ctx.rotate(angle + (kind === 'ritter' ? swing * 1.9 - 0.5 : 0));
    ctx.translate(kind === 'ritter' ? 17 : 17 - swing * 6, 0);
    if (kind === 'ritter') {
      shape(ctx, [[0, -4], [27, -4], [34, 0], [27, 4], [0, 4]]);
      ink(ctx, '#eaf1fb', 2.5);
      ctx.fillStyle = '#9fb0c8';
      ctx.fillRect(3, -1, 24, 2);
      ctx.beginPath();
      ctx.roundRect(-4, -9, 6, 18, 2);
      ink(ctx, '#e0a24a', 2.5);
    } else if (kind === 'jaeger') {
      for (const [color, width] of [[INK, 8], ['#c98652', 4.5]]) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.arc(-9, 0, 18, -1.15, 1.15);
        ctx.stroke();
      }
      ctx.strokeStyle = '#fffc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-2, -16);
      ctx.lineTo(-7 - swing * 8, 0);
      ctx.lineTo(-2, 16);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.roundRect(-12, -2.5, 29, 5, 2);
      ink(ctx, '#a8693c', 2.5);
      ctx.beginPath();
      ctx.arc(20, 0, 7 + swing * 3, 0, TAU);
      ink(ctx, kind === 'magier' ? '#ff9a4a' : '#6dffb0', 2.5);
      ctx.fillStyle = '#fffc';
      ctx.beginPath();
      ctx.arc(18, -2, 2.4, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  /** Draws a hero without name and bars; `p.hurt` and `p.swing` run from 1 to 0. */
  function drawHero(ctx, p, kind, color, now) {
    const { x, y, flags, face } = p;
    const size = flags & 16 ? 1.35 : 1;
    const step = p.moving ? Math.sin(now * 13) : 0;
    const lift = p.moving ? Math.abs(Math.sin(now * 13)) * 3 : Math.sin(now * 3) * 0.8;
    const back = Math.sin(face) < -0.55;
    const left = Math.cos(face) < 0;
    shadow(ctx, x, y + 15 * size, 15 * size);
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    if (flags & 2) {
      ctx.translate(0, -8);
      ctx.rotate(now * 26);
      ctx.beginPath();
      ctx.arc(0, 0, 16, 0, TAU);
      ink(ctx, color);
      ctx.fillStyle = '#ffe0c2';
      ctx.fillRect(-6, -13, 12, 7);
      ctx.restore();
      return;
    }
    if (flags & 4 && Math.floor(now * 14) % 2) {
      ctx.globalAlpha = 0.6;
    }
    for (const side of [-1, 1]) {
      ctx.beginPath();
      ctx.roundRect(side * 6 - 4.5, 7 + Math.min(0, side * step * 5), 9, 10, 3.5);
      ink(ctx, '#3a2a44', 2.5);
    }
    ctx.translate(0, -lift);
    if (back) {
      weapon(ctx, kind, face, p.swing);
    }
    // Cape, blowing against the direction
    const wind = p.moving ? (left ? 8 : -8) : 0;
    ctx.beginPath();
    ctx.moveTo(-10, -5);
    ctx.quadraticCurveTo(-17 + wind, 6, -13 + wind * 1.3 + Math.sin(now * 7) * 1.5, 16);
    ctx.lineTo(13 + wind * 1.3 + Math.sin(now * 7 + 1) * 1.5, 16);
    ctx.quadraticCurveTo(17 + wind, 6, 10, -5);
    ink(ctx, color);
    ctx.fillStyle = '#0003';
    ctx.fill();
    ctx.beginPath();
    ctx.roundRect(-11, -6, 22, 20, 8);
    ink(ctx, color);
    ctx.fillStyle = '#ffffff30';
    ctx.fillRect(-7, -3, 5, 12);
    ctx.fillStyle = '#3a2418';
    ctx.fillRect(-11, 6, 22, 4);
    ctx.fillStyle = '#ffd84a';
    ctx.fillRect(-3, 5, 6, 6);
    ctx.beginPath();
    ctx.ellipse(0, -15, 14.5, 12.5, 0, 0, TAU);
    ink(ctx, '#ffe0c2');
    if (!back) {
      eyes(ctx, Math.cos(face) * 3, -13 + Math.sin(face) * 2, 5, 3.6, face);
      ctx.fillStyle = '#ff9a8a88';
      ctx.fillRect(-11 + Math.cos(face) * 3, -9, 4, 3);
      ctx.fillRect(7 + Math.cos(face) * 3, -9, 4, 3);
    }
    hat(ctx, kind, color);
    if (!back) {
      weapon(ctx, kind, face, p.swing);
    }
    if (p.hurt > 0) {
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = p.hurt * 0.55;
      ctx.fillStyle = '#ff3040';
      ctx.beginPath();
      ctx.arc(0, -10, 21, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  const MONSTERS = {
    ratte: ['#b09aa0', 13], schleim: ['#6fe06a', 18], mini: ['#a8f08a', 11], spinne: ['#6a4a8a', 15], fledermaus: ['#8a5ac0', 12], skelett: ['#f0ead8', 15],
    geist: ['#d4e6ff', 16], pilz: ['#ff5f52', 16], hexe: ['#7adf8a', 16], koch: ['#ffd0a8', 18], ruestung: ['#93a0c0', 21], nest: ['#8a6a4a', 26], fass: ['#c0452e', 15], kiste: ['#b98350', 16],
    wolf: ['#8a93a8', 15], eule: ['#b98a5a', 13], stumpf: ['#8a6240', 21], fisch: ['#ffa04a', 13], qualle: ['#e08aff', 17], krabbe: ['#ff6a4a', 20],
    drohne: ['#c4cede', 13], alien: ['#8ae05a', 16], roboter: ['#7a8ab0', 21], schatten: ['#2a2040', 15], eiche: ['#7a5638', 40], krake: ['#c0508a', 38], hirn: ['#ff9ac0', 34],
    koenig: ['#94727c', 32], glibber: ['#45d68a', 38], pilzmutter: ['#d84a9a', 36], graf: ['#ece0f6', 28], kuechenchef: ['#ffc49a', 34],
  };

  const PAINT = {
    slime(ctx, r, color, angle, wobble) {
      const tall = 1 + wobble * 0.1;
      ctx.beginPath();
      ctx.moveTo(-r * 1.15 / tall, r * 0.8);
      ctx.bezierCurveTo(-r * 1.25, -r * 1.25 * tall, r * 1.25, -r * 1.25 * tall, r * 1.15 / tall, r * 0.8);
      ctx.quadraticCurveTo(0, r * 1.15, -r * 1.15 / tall, r * 0.8);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff70';
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, -r * 0.42, r * 0.26, r * 0.14, -0.6, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#0002';
      ctx.beginPath();
      ctx.ellipse(0, r * 0.62, r * 0.85, r * 0.28, 0, 0, TAU);
      ctx.fill();
      eyes(ctx, 0, -r * 0.05, r * 0.36, r * 0.24, angle);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.42, r * 0.22, r * (0.1 + Math.abs(wobble) * 0.08), 0, 0, TAU);
      ctx.fill();
    },
    rat(ctx, r, color, angle, wobble) {
      const flip = Math.cos(angle) < 0 ? -1 : 1;
      ctx.scale(flip, 1);
      ctx.strokeStyle = '#f0a0b0';
      ctx.lineWidth = r * 0.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-r * 0.9, r * 0.3);
      ctx.quadraticCurveTo(-r * 1.7, wobble * r * 0.7, -r * 2.1, -r * 0.4 + wobble * r * 0.4);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(-r * 0.15, r * 0.1, r * 1.05, r * 0.78, 0, 0, TAU);
      ink(ctx, color);
      ctx.beginPath();
      ctx.arc(r * 0.35, -r * 0.75, r * 0.36, 0, TAU);
      ink(ctx, '#f0a0b0');
      ctx.beginPath();
      ctx.moveTo(r * 0.1, -r * 0.6);
      ctx.quadraticCurveTo(r * 1.1, -r * 0.7, r * 1.55, r * 0.15);
      ctx.quadraticCurveTo(r * 0.9, r * 0.75, r * 0.1, r * 0.55);
      ink(ctx, color);
      ctx.fillStyle = '#ff6f8f';
      ctx.beginPath();
      ctx.arc(r * 1.5, r * 0.12, r * 0.17, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#ff2a3a';
      ctx.beginPath();
      ctx.arc(r * 0.75, -r * 0.2, r * 0.16, 0, TAU);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.fillRect(r * 1.05, r * 0.36, r * 0.18, r * 0.28);
      ctx.scale(flip, 1);
    },
    spider(ctx, r, color, angle, wobble) {
      for (const [stroke, width] of [[INK, 5.5], [color, 2.6]]) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (const side of [-1, 1]) {
          for (let i = 0; i < 4; i++) {
            const lift = Math.sin(wobble * 3 + i * 2) * 3;
            ctx.moveTo(side * r * 0.4, 0);
            ctx.lineTo(side * r * 1.25, -r * 0.75 + i * r * 0.35 + lift);
            ctx.lineTo(side * r * 1.75, r * 0.1 + i * r * 0.32);
          }
        }
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.1, r * 0.95, r * 0.85, 0, 0, TAU);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff30';
      ctx.beginPath();
      ctx.ellipse(-r * 0.3, -r * 0.5, r * 0.3, r * 0.15, -0.5, 0, TAU);
      ctx.fill();
      eyes(ctx, 0, 0, r * 0.32, r * 0.25, angle, '#c0102a');
      eyes(ctx, 0, -r * 0.42, r * 0.2, r * 0.13, angle, '#c0102a');
    },
    bat(ctx, r, color, angle, wobble, now) {
      const flap = Math.sin(now * 18) * r * 0.8;
      ctx.translate(0, -12);
      for (const side of [-1, 1]) {
        shape(ctx, [[0, -r * 0.3], [side * r * 1.3, -r * 0.9 - flap], [side * r * 2.1, -flap * 0.4], [side * r * 1.4, r * 0.1], [side * r * 0.8, r * 0.5], [0, r * 0.4]]);
        ink(ctx, '#5f3a90');
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, TAU);
      ink(ctx, color);
      shape(ctx, [[-r * 0.7, -r * 0.4], [-r * 0.6, -r * 1.3], [-r * 0.1, -r * 0.75]]);
      ink(ctx, color, 2);
      shape(ctx, [[r * 0.7, -r * 0.4], [r * 0.6, -r * 1.3], [r * 0.1, -r * 0.75]]);
      ink(ctx, color, 2);
      eyes(ctx, 0, -r * 0.1, r * 0.33, r * 0.25, angle);
      ctx.fillStyle = '#fff';
      ctx.fillRect(-r * 0.3, r * 0.3, r * 0.17, r * 0.3);
      ctx.fillRect(r * 0.13, r * 0.3, r * 0.17, r * 0.3);
    },
    ghost(ctx, r, color, angle, wobble, now) {
      ctx.globalAlpha *= 0.82;
      ctx.translate(0, Math.sin(now * 4) * 4 - 6);
      ctx.beginPath();
      ctx.arc(0, -r * 0.2, r, Math.PI, TAU);
      for (let i = 0; i <= 6; i++) {
        ctx.lineTo(r - (i * r) / 3, r * (i % 2 ? 0.7 : 1.15) + Math.sin(now * 6 + i) * 2);
      }
      ctx.closePath();
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.2, r * 0.38, r * 0.27, angle);
      ctx.fillStyle = INK;
      ctx.beginPath();
      ctx.ellipse(0, r * 0.35, r * 0.2, r * 0.3, 0, 0, TAU);
      ctx.fill();
    },
    mushroom(ctx, r, color, angle, wobble) {
      ctx.beginPath();
      ctx.roundRect(-r * 0.55, -r * 0.3, r * 1.1, r * 1.25, r * 0.45);
      ink(ctx, '#fbeeda');
      eyes(ctx, 0, r * 0.25, r * 0.26, r * 0.18, angle);
      ctx.beginPath();
      ctx.moveTo(-r * 1.25, -r * 0.05);
      ctx.bezierCurveTo(-r * 1.2, -r * (1.7 + wobble * 0.1), r * 1.2, -r * (1.7 + wobble * 0.1), r * 1.25, -r * 0.05);
      ctx.quadraticCurveTo(0, r * 0.3, -r * 1.25, -r * 0.05);
      ink(ctx, color);
      ctx.fillStyle = '#fff';
      for (const [px, py, s] of [[-0.62, -0.42, 0.19], [0.05, -0.82, 0.24], [0.68, -0.38, 0.16]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, s * r, 0, TAU);
        ctx.fill();
      }
    },
    skeleton(ctx, r, color, angle, wobble) {
      ctx.beginPath();
      ctx.roundRect(-r * 0.5, r * 0.1, r, r * 0.95, 4);
      ink(ctx, color);
      ctx.fillStyle = INK;
      for (let i = 0; i < 3; i++) {
        ctx.fillRect(-r * 0.36, r * (0.28 + i * 0.24), r * 0.72, r * 0.1);
      }
      ctx.save();
      ctx.rotate(wobble * 0.08);
      ctx.beginPath();
      ctx.arc(0, -r * 0.45, r * 0.85, 0, TAU);
      ink(ctx, color);
      ctx.beginPath();
      ctx.roundRect(-r * 0.45, r * 0.02, r * 0.9, r * 0.4, 3);
      ink(ctx, color, 2);
      eyes(ctx, 0, -r * 0.45, r * 0.34, r * 0.25, angle, '#ff5a4a', INK);
      ctx.fillStyle = INK;
      shape(ctx, [[0, -r * 0.2], [r * 0.13, 0], [-r * 0.13, 0]]);
      ctx.fill();
      ctx.restore();
    },
    witch(ctx, r, color, angle, wobble, now) {
      shape(ctx, [[-r * 0.5, -r * 0.3], [r * 0.5, -r * 0.3], [r * 0.95, r * 1.1], [-r * 0.95, r * 1.1]]);
      ink(ctx, '#4a2a6a');
      ctx.beginPath();
      ctx.arc(0, -r * 0.4, r * 0.7, 0, TAU);
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.45, r * 0.28, r * 0.2, angle);
      shape(ctx, [[-r * 0.1, -r * 0.3], [r * 0.45 * Math.sign(Math.cos(angle) || 1), -r * 0.1], [r * 0.1, -r * 0.12]]);
      ink(ctx, color, 2);
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.85, r * 1.2, r * 0.26, 0, 0, TAU);
      ink(ctx, '#2f1a4a');
      shape(ctx, [[-r * 0.6, -r * 0.9], [r * 0.25 + wobble * 3, -r * 2.1], [r * 0.6, -r * 0.9]]);
      ink(ctx, '#2f1a4a');
      ctx.beginPath();
      ctx.arc(r * 1.05, r * 0.1 + Math.sin(now * 5) * 3, r * 0.28, 0, TAU);
      ink(ctx, '#8aff6a', 2);
    },
    cook(ctx, r, color, angle, wobble) {
      ctx.beginPath();
      ctx.ellipse(0, r * 0.45, r * 1.05, r * 0.75, 0, 0, TAU);
      ink(ctx, '#f4f0f0');
      ctx.fillStyle = '#ff5a4a';
      ctx.fillRect(-r * 0.4, r * 0.3, r * 0.8, r * 0.6);
      ctx.beginPath();
      ctx.arc(0, -r * 0.35, r * 0.72, 0, TAU);
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.4, r * 0.27, r * 0.19, angle);
      ctx.strokeStyle = '#4a2a1a';
      ctx.lineWidth = r * 0.17;
      ctx.beginPath();
      ctx.arc(-r * 0.22, -r * 0.13, r * 0.2, 0.2, Math.PI - 0.2, true);
      ctx.arc(r * 0.22, -r * 0.13, r * 0.2, 0.2 + Math.PI, -0.2, false);
      ctx.stroke();
      for (const [px, py, s] of [[-0.42, -1.35, 0.4], [0.42, -1.35, 0.4], [0, -1.55 + wobble * 0.05, 0.48]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, s * r, 0, TAU);
        ink(ctx, '#fff');
      }
      ctx.beginPath();
      ctx.rect(-r * 0.6, -r * 1.3, r * 1.2, r * 0.45);
      ink(ctx, '#fff');
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.roundRect(r * 0.7, -r * 0.09, r * 0.7, r * 0.18, 2);
      ink(ctx, '#7a4a2a', 2);
      ctx.beginPath();
      ctx.arc(r * 1.65, 0, r * 0.36, 0, TAU);
      ink(ctx, '#4a4a58', 2);
      ctx.restore();
    },
    armor(ctx, r, color, angle, wobble) {
      ctx.beginPath();
      ctx.roundRect(-r, -r * 0.25, r * 2, r * 1.3, r * 0.35);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff30';
      ctx.fillRect(-r * 0.75, -r * 0.05, r * 0.35, r * 0.8);
      ctx.beginPath();
      ctx.roundRect(-r * 0.68, -r * 1.2, r * 1.36, r * 1.15, r * 0.35);
      ink(ctx, color);
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.55, -r * 0.82, r * 1.1, r * 0.34);
      ctx.fillStyle = '#ff5a3a';
      ctx.fillRect(-r * 0.32 + Math.cos(angle) * 4, -r * 0.76, r * 0.2, r * 0.2);
      ctx.fillRect(r * 0.12 + Math.cos(angle) * 4, -r * 0.76, r * 0.2, r * 0.2);
      ctx.beginPath();
      ctx.moveTo(0, -r * 1.2);
      ctx.quadraticCurveTo(-r * 0.4, -r * 1.9, -r * 0.95, -r * 1.35 + wobble * 3);
      ctx.quadraticCurveTo(-r * 0.4, -r * 1.4, 0, -r * 1.1);
      ink(ctx, '#c0304a', 2);
      ctx.save();
      ctx.rotate(angle);
      shape(ctx, [[r * 0.8, -3], [r * 1.9, -r * 0.35], [r * 2.1, 0], [r * 1.9, r * 0.35], [r * 0.8, 3]]);
      ink(ctx, '#dfe7f5', 2);
      ctx.restore();
    },
    wolf(ctx, r, color, angle, wobble) {
      const flip = Math.cos(angle) < 0 ? -1 : 1;
      ctx.scale(flip, 1);
      shape(ctx, [[-r * 0.8, 0], [-r * 1.9, -r * 0.7 + wobble * 4], [-r * 1.1, r * 0.4]]);
      ink(ctx, color);
      for (const side of [-0.7, 0.4]) {
        ctx.beginPath();
        ctx.roundRect(side * r + wobble * 3, r * 0.3, r * 0.35, r * 0.75, 3);
        ink(ctx, color, 2);
      }
      ctx.beginPath();
      ctx.ellipse(-r * 0.2, 0, r * 1.1, r * 0.65, 0, 0, TAU);
      ink(ctx, color);
      shape(ctx, [[r * 0.3, -r * 0.7], [r * 0.4, -r * 1.5], [r * 0.8, -r * 0.9], [r * 1.05, -r * 1.4], [r * 1.2, -r * 0.6], [r * 2, -r * 0.1], [r * 1.1, r * 0.35], [r * 0.4, r * 0.1]]);
      ink(ctx, color);
      ctx.fillStyle = '#ffe04a';
      ctx.fillRect(r * 0.95, -r * 0.55, r * 0.25, r * 0.2);
      ctx.fillStyle = INK;
      ctx.fillRect(r * 1.75, -r * 0.2, r * 0.25, r * 0.2);
      ctx.scale(flip, 1);
    },
    owl(ctx, r, color, angle, wobble, now) {
      const flap = Math.sin(now * 12) * r * 0.7;
      ctx.translate(0, -14);
      for (const side of [-1, 1]) {
        shape(ctx, [[side * r * 0.5, -r * 0.4], [side * r * 2, -r * 0.5 - flap], [side * r * 1.5, r * 0.4 - flap * 0.4], [side * r * 0.5, r * 0.5]]);
        ink(ctx, '#7a5432');
      }
      shape(ctx, [[-r * 0.9, -r * 1.3], [-r * 0.2, -r * 0.8], [r * 0.2, -r * 0.8], [r * 0.9, -r * 1.3], [r * 0.9, r * 0.5], [0, r * 1.2], [-r * 0.9, r * 0.5]]);
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.3, r * 0.42, r * 0.38, angle, INK, '#ffe04a');
      shape(ctx, [[-r * 0.15, 0], [r * 0.15, 0], [0, r * 0.35]]);
      ink(ctx, '#ffa02e', 1.5);
    },
    stump(ctx, r, color, angle, wobble) {
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        ctx.rotate(wobble * 0.12);
        shape(ctx, [[r * 0.6, -r * 0.1], [r * 1.5, -r * 0.7], [r * 1.35, -r * 0.2], [r * 1.8, r * 0.1], [r * 0.7, r * 0.4]]);
        ink(ctx, color);
        ctx.restore();
      }
      shape(ctx, [[-r * 0.75, -r], [r * 0.75, -r], [r * 0.8, r * 0.5], [r * 1.15, r * 1.05], [r * 0.3, r * 0.85], [-r * 0.3, r * 1.05], [-r * 1.15, r], [-r * 0.8, r * 0.5]]);
      ink(ctx, color);
      ctx.beginPath();
      ctx.ellipse(0, -r, r * 0.76, r * 0.28, 0, 0, TAU);
      ink(ctx, '#e0b880');
      eyes(ctx, 0, -r * 0.25, r * 0.32, r * 0.22, angle, INK, '#ffe08a');
      ctx.fillStyle = INK;
      shape(ctx, [[-r * 0.45, r * 0.2], [-r * 0.15, r * 0.32], [r * 0.15, r * 0.2], [r * 0.45, r * 0.32], [r * 0.3, r * 0.55], [-r * 0.35, r * 0.55]]);
      ctx.fill();
    },
    fish(ctx, r, color, angle, wobble) {
      const flip = Math.cos(angle) < 0 ? -1 : 1;
      ctx.translate(0, wobble * 3 - 6);
      ctx.scale(flip, 1);
      shape(ctx, [[-r * 0.7, 0], [-r * 1.9, -r * 0.8 + wobble * 3], [-r * 1.5, 0], [-r * 1.9, r * 0.8 + wobble * 3]]);
      ink(ctx, '#ff6a3a');
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.25, r * 0.85, 0, 0, TAU);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff66';
      ctx.fillRect(-r * 0.3, -r * 0.75, r * 0.3, r * 1.5);
      eyes(ctx, r * 0.55, -r * 0.2, 0, r * 0.28, 0);
      ctx.fillStyle = '#fff';
      shape(ctx, [[r * 0.7, r * 0.2], [r * 1.15, r * 0.15], [r * 0.95, r * 0.5]]);
      ctx.fill();
      ctx.scale(flip, 1);
    },
    jelly(ctx, r, color, angle, wobble, now) {
      ctx.globalAlpha *= 0.85;
      ctx.translate(0, Math.sin(now * 3) * 5 - 8);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        ctx.moveTo(i * r * 0.35, 0);
        ctx.quadraticCurveTo(i * r * 0.35 + Math.sin(now * 5 + i) * 7, r * 0.8, i * r * 0.4, r * 1.5);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, r, Math.PI, TAU);
      ctx.quadraticCurveTo(r * 0.5, r * 0.4, 0, r * 0.1);
      ctx.quadraticCurveTo(-r * 0.5, r * 0.4, -r, 0);
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.3, r * 0.33, r * 0.2, angle);
    },
    crab(ctx, r, color, angle, wobble) {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4;
      ctx.beginPath();
      for (const side of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          ctx.moveTo(side * r * 0.6, r * 0.2 + i * 4);
          ctx.lineTo(side * r * 1.35, r * (0.3 + i * 0.3) + wobble * side * 3);
        }
      }
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(side * r * 1.25, -r * 0.6 + wobble * side * 3, r * 0.45, side > 0 ? -0.9 : -1.8, side > 0 ? 4.6 : 3.7);
        ctx.lineTo(side * r * 1.25, -r * 0.6);
        ink(ctx, color);
      }
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.05, r * 0.75, 0, 0, TAU);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff30';
      ctx.fillRect(-r * 0.6, -r * 0.5, r * 0.5, r * 0.2);
      eyes(ctx, 0, -r * 0.75, r * 0.3, r * 0.22, angle);
    },
    drone(ctx, r, color, angle, wobble, now) {
      ctx.translate(0, Math.sin(now * 5) * 3 - 14);
      for (const side of [-1, 1]) {
        ctx.fillStyle = '#ffffff66';
        ctx.beginPath();
        ctx.ellipse(side * r * 1.3, -r * 0.7, r * (0.5 + Math.abs(Math.sin(now * 40)) * 0.5), 3, 0, 0, TAU);
        ctx.fill();
        ctx.beginPath();
        ctx.rect(side * r * 1.3 - 2, -r * 0.7, 4, r * 0.7);
        ink(ctx, '#5a6480', 2);
      }
      ctx.beginPath();
      ctx.roundRect(-r * 1.3, -r * 0.2, r * 2.6, r * 0.4, 3);
      ink(ctx, '#5a6480', 2);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.85, 0, TAU);
      ink(ctx, color);
      ctx.beginPath();
      ctx.arc(Math.cos(angle) * r * 0.3, Math.sin(angle) * r * 0.3, r * 0.4, 0, TAU);
      ink(ctx, '#ff3a4a', 2);
    },
    alien(ctx, r, color, angle, wobble) {
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(side * r * 0.45 - 4, r * 0.4 + wobble * side * 2, 8, r * 0.7, 4);
        ink(ctx, color, 2.5);
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(side * r * 0.3, -r * 0.9);
        ctx.lineTo(side * r * 0.65, -r * 1.7 + wobble * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(side * r * 0.65, -r * 1.7 + wobble * 2, 4, 0, TAU);
        ink(ctx, '#ffd84a', 2);
      }
      ctx.beginPath();
      ctx.ellipse(0, r * 0.3, r * 0.65, r * 0.6, 0, 0, TAU);
      ink(ctx, '#5a4ab0');
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.4, r * 1.05, r * 0.8, 0, 0, TAU);
      ink(ctx, color);
      eyes(ctx, 0, -r * 0.4, r * 0.42, r * 0.33, angle, '#fff', INK);
    },
    robot(ctx, r, color, angle, wobble, now) {
      ctx.beginPath();
      ctx.roundRect(-r, r * 0.45, r * 2, r * 0.55, r * 0.27);
      ink(ctx, '#3a3f52');
      ctx.beginPath();
      ctx.roundRect(-r * 0.85, -r * 0.4, r * 1.7, r, 5);
      ink(ctx, color);
      ctx.save();
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.roundRect(r * 0.5, -r * 0.18, r * 1.1, r * 0.36, 3);
      ink(ctx, '#4a5068');
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(-r * 0.65, -r * 1.25, r * 1.3, r * 0.85, 6);
      ink(ctx, color);
      ctx.fillStyle = INK;
      ctx.fillRect(-r * 0.5, -r * 1.05, r, r * 0.35);
      ctx.fillStyle = '#ff3a4a';
      ctx.fillRect(Math.sin(now * 3) * r * 0.3 - r * 0.12, -r * 1, r * 0.24, r * 0.24);
    },
    tree(ctx, r, color, angle, wobble) {
      PAINT.stump(ctx, r, color, angle, wobble);
      for (const [px, py, s] of [[-0.85, -1.15, 0.5], [0.85, -1.15, 0.5], [-0.35, -1.55, 0.55], [0.4, -1.55, 0.55]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r + wobble, s * r, 0, TAU);
        ink(ctx, '#4f8f3c');
      }
      ctx.fillStyle = '#ff5a5a';
      for (const [px, py] of [[-0.8, -1.2], [0.1, -1.7], [0.8, -1]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, 4.5, 0, TAU);
        ctx.fill();
      }
    },
    octopus(ctx, r, color, angle, wobble, now) {
      for (const [stroke, width] of [[INK, 15], [color, 9.5]]) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        for (let i = 0; i < 7; i++) {
          const turn = -0.25 + (i / 6) * (Math.PI + 0.5);
          const sway = Math.sin(now * 3 + i * 1.4) * 0.35;
          ctx.moveTo(Math.cos(turn) * r * 0.5, r * 0.3);
          ctx.quadraticCurveTo(Math.cos(turn) * r * 1.2, r * 0.3 + Math.sin(turn) * r * 0.7, Math.cos(turn + sway) * r * 1.65, r * 0.2 + Math.sin(turn + sway) * r * 1.1);
        }
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.3, r * 0.9, r * 1.05, 0, 0, TAU);
      ink(ctx, color);
      ctx.fillStyle = '#ffffff40';
      ctx.beginPath();
      ctx.ellipse(-r * 0.35, -r * 0.9, r * 0.2, r * 0.12, -0.5, 0, TAU);
      ctx.fill();
      eyes(ctx, 0, -r * 0.2, r * 0.38, r * 0.25, angle);
      ctx.beginPath();
      ctx.arc(0, r * 0.32, r * 0.16, 0, TAU);
      ink(ctx, '#7a2a5a', 2);
    },
    brain(ctx, r, color, angle, wobble, now) {
      ctx.translate(0, Math.sin(now * 2.5) * 4 - 10);
      ctx.beginPath();
      ctx.ellipse(0, r * 0.7, r * 1.35, r * 0.42, 0, 0, TAU);
      ink(ctx, '#7a8ab0');
      for (let i = -2; i <= 2; i++) {
        ctx.fillStyle = Math.floor(now * 6 + i + 9) % 3 ? '#ffb02e' : '#fff';
        ctx.beginPath();
        ctx.arc(i * r * 0.45, r * 0.78, 4, 0, TAU);
        ctx.fill();
      }
      for (const [px, py, s] of [[-0.5, -0.1, 0.52], [0.5, -0.1, 0.52], [-0.3, -0.5, 0.5], [0.3, -0.5, 0.5]]) {
        ctx.beginPath();
        ctx.arc(px * r, py * r, s * r, 0, TAU);
        ink(ctx, color);
      }
      eyes(ctx, 0, 0, r * 0.4, r * 0.24, angle, '#c0102a');
      ctx.fillStyle = '#bfe8ff30';
      ctx.strokeStyle = '#d8f2ff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, r * 0.35, r * 1.2, Math.PI, TAU);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    },
    shade(ctx, r, color, angle, wobble, now) {
      PAINT.ghost(ctx, r, color, angle, wobble, now);
      eyes(ctx, 0, -r * 0.2, r * 0.38, r * 0.27, angle, '#fff', '#c04aff');
    },
    nest(ctx, r, color, angle, wobble, now) {
      const beat = 1 + Math.sin(now * 5) * 0.05;
      ctx.scale(beat, 1 / beat);
      for (let i = 0; i < 9; i++) {
        ctx.save();
        ctx.rotate((i / 9) * TAU + 0.2);
        ctx.beginPath();
        ctx.roundRect(r * 0.35, -5, r * 0.85, 9, 4);
        ink(ctx, i % 2 ? '#a8825a' : '#6f5238');
        ctx.restore();
      }
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, 0, TAU);
      ink(ctx, color);
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.45, 0, TAU);
      ink(ctx, '#1a0f14');
      eyes(ctx, 0, 0, r * 0.2, r * 0.12, now, '#ff3a3a', '#ffe08a');
    },
    barrel(ctx, r) {
      ctx.beginPath();
      ctx.roundRect(-r * 0.85, -r * 1.2, r * 1.7, r * 2.2, r * 0.5);
      ink(ctx, '#c0452e');
      ctx.fillStyle = '#0003';
      ctx.fillRect(r * 0.25, -r * 1.1, r * 0.5, r * 2);
      ctx.fillStyle = '#5a5866';
      ctx.fillRect(-r * 0.88, -r * 0.75, r * 1.76, r * 0.22);
      ctx.fillRect(-r * 0.88, r * 0.4, r * 1.76, r * 0.22);
      ctx.font = `${r}px ${EMOJI}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('🔥', 0, 0);
    },
    crate(ctx, r) {
      ctx.beginPath();
      ctx.roundRect(-r, -r * 1.1, r * 2, r * 2, 3);
      ink(ctx, '#b98350');
      ctx.strokeStyle = '#7a5230';
      ctx.lineWidth = 3;
      ctx.strokeRect(-r * 0.75, -r * 0.85, r * 1.5, r * 1.5);
      ctx.beginPath();
      ctx.moveTo(-r * 0.7, -r * 0.8);
      ctx.lineTo(r * 0.7, r * 0.6);
      ctx.stroke();
    },
  };
  const KINDS = {
    ratte: 'rat', koenig: 'rat', schleim: 'slime', mini: 'slime', glibber: 'slime', spinne: 'spider', fledermaus: 'bat', geist: 'ghost', pilz: 'mushroom', pilzmutter: 'mushroom',
    skelett: 'skeleton', graf: 'skeleton', hexe: 'witch', koch: 'cook', kuechenchef: 'cook', ruestung: 'armor', nest: 'nest', fass: 'barrel', kiste: 'crate',
    wolf: 'wolf', eule: 'owl', stumpf: 'stump', eiche: 'tree', fisch: 'fish', qualle: 'jelly', krabbe: 'crab', krake: 'octopus', drohne: 'drone', alien: 'alien', roboter: 'robot', hirn: 'brain', schatten: 'shade',
  };

  /** Draws a monster; `m.hurt` runs from 1 to 0 after a hit, `m.age` counts seconds since it appeared. */
  function drawMonster(ctx, m, angle, now) {
    const { type, x, y, flags } = m;
    const [color, base] = MONSTERS[type];
    const r = base * (flags & 16 ? 1.5 : 1);
    shadow(ctx, x, y + r * 0.95, r);
    if (flags & 48) {
      ctx.globalAlpha = 0.5 + Math.sin(now * 5) * 0.15;
      const image = glow(flags & 32 ? '#ffd84a' : '#ff5a4a');
      ctx.drawImage(image, x - r * 2.2, y - r * 2.2, r * 4.4, r * 4.4);
      ctx.globalAlpha = 1;
    }
    ctx.save();
    ctx.translate(x, y);
    const pop = Math.min(1, 0.3 + m.age * 5);
    const squash = 1 + m.hurt * 0.22;
    ctx.scale(pop * squash * (flags & 2 ? 1.14 : 1), (pop / squash) * (flags & 2 ? 0.88 : 1));
    if (type === 'graf') {
      const flap = Math.sin(now * 4) * 5;
      shape(ctx, [[-r * 0.5, -r * 0.3], [-r * 1.6, -r * 0.8 + flap], [-r * 1.2, r * 1.2], [r * 1.2, r * 1.2], [r * 1.6, -r * 0.8 - flap], [r * 0.5, -r * 0.3]]);
      ink(ctx, '#8a1434');
    }
    const tint = m.hurt > 0.8 || flags & 2 ? '#ffffff' : flags & 4 ? '#a8ecff' : color;
    PAINT[KINDS[type]](ctx, r, tint, angle, flags & 1 ? Math.sin(now * 10 + m.id) : Math.sin(now * 2 + m.id) * 0.3, now + m.id);
    if (type === 'koenig') {
      shape(ctx, [[-20, -24], [-24, -50], [-10, -36], [0, -56], [10, -36], [24, -50], [20, -24]]);
      ink(ctx, '#ffd84a');
      ctx.fillStyle = '#ff4a6a';
      ctx.beginPath();
      ctx.arc(0, -32, 4, 0, TAU);
      ctx.fill();
    } else if (type === 'graf') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(-r * 0.3, r * 0.3, r * 0.14, r * 0.3);
      ctx.fillRect(r * 0.16, r * 0.3, r * 0.14, r * 0.3);
    } else if (type === 'glibber') {
      shape(ctx, [[-16, -r * 0.95], [16, -r * 0.95], [12, -r * 1.55], [-12, -r * 1.55]]);
      ink(ctx, '#2a2438');
      ctx.fillStyle = '#ff5a6a';
      ctx.fillRect(-14, -r * 1.12, 28, 6);
    }
    if (flags & 64) {
      ctx.strokeStyle = '#ffe08a';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.7 + Math.sin(now * 20) * 3, 0, TAU);
      ctx.stroke();
    }
    if (flags & 4) {
      ctx.globalAlpha = 0.45;
      ctx.beginPath();
      ctx.roundRect(-r * 1.2, -r * 1.3, r * 2.4, r * 2.4, 6);
      ctx.fillStyle = '#8ae4ff';
      ctx.fill();
    }
    ctx.restore();
  }

  return { THEMES, MONSTERS, glow, setMap, drawFloor, drawSpikes, drawTorch, drawBowl, flame, drawHero, drawMonster, shadow, ink };
}
