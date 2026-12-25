/**
 * Creates a QR code (version 3, error correction L, mask 0) for a short text.
 * The function is self-contained because it is also sent to the browser as source text.
 *
 * @param {string} text - ASCII text, at most 53 characters.
 * @returns {boolean[][] | null} 29x29 matrix (`true` = dark), or `null` if the text is too long.
 */
export function createQr(text) {
  const size = 29;
  const dataLength = 55;
  const eccLength = 15;
  if (text.length > 53) {
    return null;
  }

  const bits = [];
  const push = (value, count) => {
    for (let i = count - 1; i >= 0; i--) {
      bits.push((value >> i) & 1);
    }
  };
  push(4, 4);
  push(text.length, 8);
  for (const char of text) {
    push(char.charCodeAt(0) & 255, 8);
  }
  push(0, 4);
  const words = [];
  for (let i = 0; i < bits.length; i += 8) {
    words.push(parseInt(bits.slice(i, i + 8).join('').padEnd(8, '0'), 2));
  }
  for (let pad = 0xec; words.length < dataLength; pad ^= 0xec ^ 0x11) {
    words.push(pad);
  }

  // Reed-Solomon error correction over GF(256).
  const multiply = (a, b) => {
    let result = 0;
    for (let i = 7; i >= 0; i--) {
      result = (result << 1) ^ ((result >> 7) * 0x11d);
      result ^= ((b >> i) & 1) * a;
    }
    return result;
  };
  const divisor = new Array(eccLength).fill(0);
  divisor[eccLength - 1] = 1;
  let root = 1;
  for (let i = 0; i < eccLength; i++) {
    for (let j = 0; j < eccLength; j++) {
      divisor[j] = multiply(divisor[j], root) ^ (divisor[j + 1] || 0);
    }
    root = multiply(root, 2);
  }
  const ecc = new Array(eccLength).fill(0);
  for (const word of words) {
    const factor = word ^ ecc.shift();
    ecc.push(0);
    divisor.forEach((d, i) => {
      ecc[i] ^= multiply(d, factor);
    });
  }
  const all = words.concat(ecc);

  const grid = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => {
    if (x >= 0 && y >= 0 && x < size && y < size) {
      grid[y][x] = dark;
      fixed[y][x] = true;
    }
  };
  for (let i = 0; i < size; i++) {
    set(6, i, i % 2 === 0);
    set(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) {
    for (let dy = -4; dy <= 4; dy++) {
      for (let dx = -4; dx <= 4; dx++) {
        const ring = Math.max(Math.abs(dx), Math.abs(dy));
        set(cx + dx, cy + dy, ring !== 2 && ring !== 4);
      }
    }
  }
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      set(22 + dx, 22 + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }
  }
  // Format information for level L with mask 0.
  const format = 0b111011111000100;
  const bit = (i) => ((format >> i) & 1) === 1;
  for (let i = 0; i <= 5; i++) {
    set(8, i, bit(i));
  }
  set(8, 7, bit(6));
  set(8, 8, bit(7));
  set(7, 8, bit(8));
  for (let i = 9; i < 15; i++) {
    set(14 - i, 8, bit(i));
  }
  for (let i = 0; i < 8; i++) {
    set(size - 1 - i, 8, bit(i));
  }
  for (let i = 8; i < 15; i++) {
    set(8, size - 15 + i, bit(i));
  }
  set(8, size - 8, true);

  let index = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) {
      right = 5;
    }
    for (let step = 0; step < size; step++) {
      for (let j = 0; j < 2; j++) {
        const x = right - j;
        const upward = ((right + 1) & 2) === 0;
        const y = upward ? size - 1 - step : step;
        if (!fixed[y][x]) {
          const dark = index < all.length * 8 && ((all[index >> 3] >> (7 - (index & 7))) & 1) === 1;
          grid[y][x] = dark !== ((x + y) % 2 === 0);
          index++;
        }
      }
    }
  }
  return grid;
}
