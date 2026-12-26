/**
 * Looks of the lights in the DJ game: what brightness and color react to. The server and all browsers share these
 * functions. The server also sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {any} Pure functions and constants.
 */
export function lightLooks() {
  /** What a light can listen to. Everything but the beat and the wave is measured in the sound of the host. */
  const SOURCES = ['nichts', 'Beat', 'Bass', 'Mitten', 'Höhen', 'Lautstärke', 'Langsame Welle'];
  /** What the color does. The last two wait until the signal gets over the threshold. */
  const HUES = ['bleibt fest', 'läuft durchs Spektrum', 'springt ab der Schwelle weiter', 'läuft, solange über der Schwelle'];
  /** `mode` is 0 for the moving light show, 1 for one color on the whole surface, 2 for off. */
  const PLAIN = { mode: 0, color: '#ffb066', bright: 1, dim: 0, depth: 1, hue: 0, by: 2, limit: 0.6, speed: 0.35, burst: false };
  const PRESETS = {
    '🌈 Lichtshow': { mode: 0 },
    '🥁 Beat + Burst': { mode: 1, dim: 1, depth: 1, hue: 0, burst: true },
    '🔊 Bass-Farben': { mode: 1, dim: 2, depth: 0.8, hue: 2, by: 2, limit: 0.6, speed: 0.35, burst: true },
    '🌀 Regenbogen': { mode: 1, dim: 0, hue: 1, speed: 0.4, burst: false },
    '💡 Dauerlicht': { mode: 1, dim: 0, hue: 0, burst: false },
    '⚫ Aus': { mode: 2 },
  };
  const WHITE = [255, 240, 225];
  const mod = (value, size) => ((value % size) + size) % size;
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));

  /**
   * Picks the valid settings of a look out of something unknown.
   *
   * @param {any} raw - Message of a browser or saved data.
   * @returns {any} Only the fields that are fine.
   */
  function clean(raw) {
    const good = {};
    const whole = (key, most) => {
      if (Number.isInteger(raw?.[key]) && raw[key] >= 0 && raw[key] <= most) {
        good[key] = raw[key];
      }
    };
    const share = (key, low) => {
      if (Number.isFinite(raw?.[key])) {
        good[key] = Math.round(clamp(raw[key], low) * 100) / 100;
      }
    };
    whole('mode', 2);
    whole('dim', SOURCES.length - 1);
    whole('hue', HUES.length - 1);
    whole('by', SOURCES.length - 1);
    share('bright', 0.05);
    share('depth', 0);
    share('limit', 0.05);
    share('speed', 0);
    if (typeof raw?.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color)) {
      good.color = raw.color.toLowerCase();
    }
    if (typeof raw?.burst === 'boolean') {
      good.burst = raw.burst;
    }
    return good;
  }

  /**
   * Strength of a signal.
   *
   * @param {number} source - Index in `SOURCES`.
   * @param {number[]} levels - Whether music plays (0 or 1), then bass, mids, highs and volume from 0 to 1.
   * @param {number} now - Position of the shared clock in steps.
   * @returns {number} Value from 0 to 1.
   */
  function signal(source, levels, now) {
    if (source === 1) {
      return levels[0] * (1 - mod(now / 4, 1)) ** 2;
    }
    if (source === 6) {
      return 0.5 + 0.5 * Math.sin((now / 64) * 2 * Math.PI);
    }
    return source === 0 ? 1 : levels[source - 1];
  }

  /**
   * Moves the color of a light on. Only the server does this, so all lights agree.
   *
   * @param {any} look - Settings.
   * @param {{phase: number, over: boolean, rest: number}} state - Changed in place: `phase` is the way through the spectrum from 0 to 1.
   * @param {number[]} levels - See `signal`.
   * @param {number} now - Position of the shared clock in steps.
   * @param {number} dt - Seconds since the last call.
   */
  function advance(look, state, levels, now, dt) {
    state.rest = Math.max(0, state.rest - dt);
    if (look.mode !== 1 || look.hue === 0) {
      state.phase = 0;
      state.over = false;
      return;
    }
    const value = signal(look.by, levels, now);
    const before = state.over;
    // Without this gap a trembling signal would trigger again and again.
    state.over = value >= look.limit || (before && value > look.limit * 0.8);
    if (look.hue === 1 || (look.hue === 3 && state.over)) {
      state.phase = mod(state.phase + (dt / 60) * 60 ** look.speed, 1);
    } else if (look.hue === 2 && state.over && !before && state.rest === 0) {
      state.phase = mod(state.phase + 0.05 + 0.45 * look.speed, 1);
      state.rest = 0.34;
    }
  }

  /** Color of a look at a place in the spectrum. */
  function tint(look, phase) {
    const rgb = [1, 3, 5].map((i) => Number.parseInt(look.color.slice(i, i + 2), 16));
    if (look.hue === 0) {
      return rgb;
    }
    // The way starts at the chosen color. White has no place in the spectrum and starts at red.
    const most = Math.max(...rgb);
    const span = most - Math.min(...rgb);
    const [r, g, b] = rgb;
    const start = span === 0 ? 0 : (most === r ? mod((g - b) / span, 6) : most === g ? (b - r) / span + 2 : (r - g) / span + 4) / 6;
    return [5, 3, 1].map((n) => 255 * (1 - clamp(Math.min(mod(n + (start + phase) * 6, 6), 4 - mod(n + (start + phase) * 6, 6)))));
  }

  /**
   * Color of a light that shines in one color.
   *
   * @param {any} look - Settings.
   * @param {number} phase - Way through the spectrum from `advance`.
   * @param {number[]} levels - See `signal`.
   * @param {any} scene - Result of `scene` in `deckLights`.
   * @returns {number[]} Red, green and blue from 0 to 255.
   */
  function shine(look, phase, levels, scene) {
    const { now, rising, gap, since, power, braking } = scene;
    const reacts = look.dim > 0;
    let bright = look.bright * (reacts ? 1 - look.depth + look.depth * signal(look.dim, levels, now) : 1);
    let color = tint(look, phase);
    let white = 0;
    if (look.burst) {
      if (gap) {
        bright = 0;
      } else if (rising >= 0) {
        // Gets brighter and whiter until the drop.
        bright = look.bright * (0.12 + 0.75 * rising);
        white = 0.5 * rising;
      } else if (since >= 0 && since < 64) {
        // Fully bright for three steps, so that nobody misses it.
        white = Math.exp(-Math.max(0, since - 3) / 5) * (0.65 + 0.35 * power);
        bright += (Math.min(1, look.bright * 1.5) - bright) * white;
      }
    }
    if (braking && (reacts || look.burst)) {
      bright *= 0.05;
    }
    color = color.map((value, i) => value + (WHITE[i] - value) * white);
    return color.map((value) => value * clamp(bright));
  }

  /**
   * Makes sure that a surface never flashes more than three times per second, whatever it reacts to, because more
   * can trigger seizures. A flash that comes too early is left out and the light simply stays on.
   *
   * @returns {(rgb: number[], time: number) => number[]} Takes the wanted color and the time in milliseconds, returns the allowed one.
   */
  function limiter() {
    const falls = [];
    let shown = null;
    let falling = false;
    let edge = 0;
    return (rgb, time) => {
      const level = (rgb[0] + rgb[1] + rgb[2]) / 765;
      if (!falling && edge - level >= 0.1) {
        if (falls.length === 3 && time - falls[0] < 1000) {
          return shown;
        }
        falls.push(time);
        if (falls.length > 3) {
          falls.shift();
        }
        falling = true;
        edge = level;
      } else if (falling && level - edge >= 0.1) {
        falling = false;
        edge = level;
      } else {
        edge = falling ? Math.min(edge, level) : Math.max(edge, level);
      }
      shown = rgb;
      return rgb;
    };
  }

  /**
   * Turns a raw level into the range from 0 to 1 by learning how quiet and loud the music gets.
   *
   * @returns {(value: number, dt: number) => number} Takes the raw level from 0 to 1 and the seconds since the last call.
   */
  function autoLevel() {
    let low = 1;
    let high = 0;
    return (value, dt) => {
      const drift = Math.min(1, dt / 5);
      high = Math.max(value, high + (value - high) * drift);
      low = Math.min(value, low + (value - low) * drift);
      // Silence and even tones have no range to stretch.
      return value < 0.04 ? 0 : clamp((value - low) / Math.max(0.12, high - low));
    };
  }

  return { SOURCES, HUES, PLAIN, PRESETS, clean, signal, advance, tint, shine, limiter, autoLevel };
}
