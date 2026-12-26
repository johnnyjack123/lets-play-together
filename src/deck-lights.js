/**
 * Light show of the DJ game as a pure function of the music, so that all lamps agree without talking to each other.
 * The server also sends this function as source text, so it must not use anything from this module's scope.
 *
 * Nothing here may flash the whole surface more than three times per second, because that can trigger seizures.
 * Whole-surface pulses therefore only follow the quarter notes, everything faster is small or only moves.
 *
 * @param {any} follow - Result of `deckHarmony`.
 * @param {{SONGS: any[], SECTIONS: any[], SECTION: number, BAR: number}} recipes - Built-in songs and their structure.
 * @returns {any} Pure functions.
 */
export function deckLights(follow, { SONGS, SECTIONS, SECTION, BAR }) {
  const OWN = [[90, 150, 255], [255, 70, 190]];
  const WHITE = [255, 240, 225];
  const NOTES = [[255, 122, 217], [255, 179, 90], [255, 226, 122], [141, 240, 176], [143, 211, 255], [183, 155, 255]];
  const mod = (value, size) => ((value % size) + size) % size;
  const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
  const scatter = (n) => mod(Math.sin(n * 127.1 + 311.7) * 43758.5, 1);
  const mix = (a, b, share) => a.map((value, i) => value + (b[i] - value) * share);
  const bump = (distance, width) => Math.exp(-((distance / width) ** 2));

  /** Color of a song, more intense than on the screen, because lamps wash out. */
  function vivid(hex) {
    const rgb = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16));
    const low = Math.min(...rgb) * 0.75;
    const scale = 255 / (Math.max(...rgb) - low || 1);
    return rgb.map((value) => (value - low) * scale);
  }

  /**
   * Everything that is the same for the whole surface at one moment.
   *
   * @param {{info: any, now: number, stems: number[], hype: number, dropped: {at: number, power: number}, marks: {type: string, at: number, value: number, color: number}[], dark: number}} input -
   *   State of the game, position in steps, the last drop, things that players have just done, and until which step the brake is pulled.
   * @returns {any} Scene for `shade`.
   */
  function scene({ info, now, stems, hype, dropped, marks, dark }) {
    const step = Math.floor(now);
    const here = follow.harmony(info, step);
    const deck = here.deck < 0 ? null : follow.planned(info.decks[here.deck], step);
    const song = deck && SONGS[deck.song];
    const place = song ? mod(follow.songStep(deck, step), SECTION * SECTIONS.length) : 0;
    const mask = song ? SECTIONS[Math.floor(place / SECTION)].mask : 15;
    const plays = (bit) => Boolean(deck && mask & bit && stems[here.deck] & bit);
    const otherDeck = deck && info.decks[1 - here.deck];
    const colors = !deck ? OWN : [song ? vivid(song.color) : OWN[0], SONGS[otherDeck.song] ? vivid(SONGS[otherDeck.song].color) : OWN[1]];
    const { rise, drop } = info;
    return {
      now, colors, marks,
      on: Boolean(deck),
      beat: mod(now / 4, 1),
      drums: plays(1), melody: plays(8),
      // Each chord moves the colors a little.
      turn: here.bar < 0 ? 0 : here.bar * 0.13,
      energy: clamp(hype),
      rising: rise && now >= rise.start && !(drop && now >= drop.at) ? clamp((now - rise.start) / (BAR * 4)) : -1,
      gap: Boolean(drop) && now >= drop.at - 2 && now < drop.at,
      since: now - dropped.at, power: dropped.power,
      braking: now < dark,
    };
  }

  /**
   * Color of one place on the strip or screen.
   *
   * @param {any} s - Result of `scene`.
   * @param {number} u - Place from 0 to 1.
   * @returns {number[]} Red, green and blue from 0 to 255.
   */
  function shade(s, u) {
    const { now, colors: [first, second], beat } = s;
    const off = Math.abs(2 * u - 1);
    let color;
    if (s.gap || s.braking) {
      // Dark right before the drop makes it look twice as bright.
      color = mix(second, first, u).map((value) => value * 0.02);
    } else if (s.rising >= 0) {
      const p = s.rising;
      const lit = clamp((off - (1 - p) * 0.92) * 8);
      const hot = mix(mix(first, second, off), WHITE, p * 0.6);
      const spark = scatter(Math.floor(u * 60) + step(now) * 61) < 0.03 + p * 0.09 ? 0.7 : 0;
      // Only a faint pulse: the dark gap and the drop that follow are already two flashes.
      color = hot.map((value) => value * (0.06 + lit * (0.4 + 0.42 * p + 0.1 * (1 - beat) * p)));
      color = mix(color, WHITE, spark * p);
    } else if (!s.on) {
      color = mix(first, second, u).map((value) => value * (0.1 + 0.05 * Math.sin(now / 10)));
    } else {
      const wave = 0.5 + 0.5 * Math.sin(2 * Math.PI * (u * 1.2 + now / 64 + s.turn));
      const pulse = s.drums ? (1 - beat) ** 2 : 0;
      color = mix(first, second, wave).map((value) => value * (0.32 + 0.14 * s.energy + 0.4 * pulse));
      if (s.drums) {
        const ring = bump(off - beat * 1.2, 0.13) * (1 - beat);
        color = mix(color, mix(first, WHITE, 0.45), ring * 0.8);
      }
      if (s.melody) {
        const dot = mod(now / 32, 2);
        color = mix(color, mix(second, WHITE, 0.4), bump(u - (dot > 1 ? 2 - dot : dot), 0.045) * 0.85);
      }
      if (s.since >= 0 && s.since < BAR * 8) {
        // Blocks chase each other after the drop and slowly make way for the normal light again.
        const share = clamp((BAR * 8 - s.since) / (BAR * 4)) * (0.55 + 0.45 * s.power);
        const block = mod(Math.floor(u * 9) + step(now / 4), 3);
        const party = [first, WHITE, second][block].map((value) => value * [0.95, 0.75, 0.95][block] * (0.6 + 0.4 * (1 - beat)));
        color = mix(color, party, share);
        color = mix(color, WHITE, Math.exp(-s.since / 3) * (0.6 + 0.4 * s.power));
      }
    }
    for (const mark of s.marks) {
      const age = now - mark.at;
      if (age < 0 || age > 12) {
        continue;
      }
      const fade = 1 - age / 12;
      if (mark.type === 'note') {
        color = mix(color, NOTES[mark.color % NOTES.length], bump(u - (mark.value + 0.5) / 20, 0.05) * fade);
      } else if (mark.type === 'horn') {
        color = mix(color, [255, 190, 20], bump(off - age / 12, 0.16) * fade);
      } else if (mark.type === 'laser') {
        color = mix(color, [40, 255, 90], bump(u - age / 9, 0.03));
      } else if (mark.type === 'hey') {
        color = mix(color, WHITE, bump(1 - off, 0.14) * fade);
      } else if (mark.type === 'scratch') {
        color = mix(color, second, bump(u - 0.5 - (mark.value * age) / 24, 0.07) * fade);
      }
    }
    return color.map((value) => clamp(Math.round(value), 0, 255));
  }
  const step = Math.floor;

  /** Colors of a whole strip as bytes, three per lamp. */
  function strip(s, count) {
    const bytes = new Uint8Array(count * 3);
    for (let i = 0; i < count; i++) {
      bytes.set(shade(s, count === 1 ? 0.5 : i / (count - 1)), i * 3);
    }
    return bytes;
  }

  return { scene, shade, strip };
}

/**
 * Turns this device into a lamp and passes the light on to the WLED helper on the same computer.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {any} kit - Shared browser toolkit.
 * @param {any} lights - Result of `deckLights`.
 * @param {() => any} look - Current input for `scene`, or `null` before the game has started.
 * @returns {{toggle: () => void, shown: () => boolean, draw: () => void, wled: {connect: () => void, disconnect: () => void, active: () => boolean, status: () => string}}} Controls.
 */
export function createLightShow(kit, lights, look) {
  const { element } = kit;

  /* ---------- This device as a lamp ---------- */

  const lamp = element('div', '');
  lamp.id = 'lamp';
  lamp.hidden = true;
  const canvas = document.createElement('canvas');
  const hint = element('p', '');
  lamp.append(canvas, hint);
  document.body.append(lamp);
  const pen = canvas.getContext('2d');
  let lock = null;
  let shownAt = 0;

  const css = ([r, g, b], alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

  function draw() {
    if (lamp.hidden) {
      return;
    }
    const input = look();
    const { clientWidth: w, clientHeight: h } = lamp;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    if (!input) {
      return;
    }
    const s = lights.scene(input);
    // Every device shows its own part of the show, so that light wanders from phone to phone.
    const mine = kit.info.players.findIndex(({ id }) => id === kit.myId);
    const shift = (mine * 0.618) % 1;
    const at = (u) => lights.shade(s, (u * 0.5 + shift) % 1);
    const back = pen.createLinearGradient(0, 0, w * 0.35, h);
    for (let i = 0; i <= 14; i++) {
      back.addColorStop(i / 14, css(lights.shade(s, i / 14)));
    }
    pen.fillStyle = back;
    pen.fillRect(0, 0, w, h);
    const size = Math.hypot(w, h) / 2;
    pen.save();
    pen.translate(w / 2, h / 2);
    if (s.rising >= 0 && !s.gap) {
      // The ring closes in until the drop.
      pen.strokeStyle = css([255, 255, 255], 0.25 + 0.5 * s.rising);
      pen.lineWidth = 6 + 26 * s.rising;
      pen.beginPath();
      pen.arc(0, 0, size * (1 - 0.82 * s.rising), 0, Math.PI * 2);
      pen.stroke();
    } else if (s.on && !s.braking && !s.gap) {
      const fresh = s.since >= 0 && s.since < 64 ? 1 - s.since / 64 : 0;
      const rays = fresh ? 12 : 6;
      pen.rotate(s.now / (fresh ? 14 : 40) + shift * 6);
      for (let i = 0; i < rays; i++) {
        pen.rotate((Math.PI * 2) / rays);
        pen.fillStyle = css(at(i / rays), 0.35 + 0.35 * fresh);
        pen.beginPath();
        pen.moveTo(0, 0);
        pen.lineTo(size * 1.1, -size * (0.1 + 0.08 * fresh));
        pen.lineTo(size * 1.1, size * (0.1 + 0.08 * fresh));
        pen.fill();
      }
      if (s.drums) {
        for (const delay of [0, 0.5]) {
          const age = (s.beat + delay) % 1;
          pen.strokeStyle = css(at(0.2 + delay), (1 - age) * 0.8);
          pen.lineWidth = 4 + 22 * (1 - age);
          pen.beginPath();
          pen.arc(0, 0, size * (0.12 + age * 0.9), 0, Math.PI * 2);
          pen.stroke();
        }
      }
    }
    pen.restore();
    hint.hidden = performance.now() - shownAt > 5000;
  }

  /** Keeps the screen on; the browser drops this whenever the page is hidden. */
  async function stayAwake() {
    try {
      lock = await navigator.wakeLock.request('screen');
      hint.textContent = 'Achtung, blinkendes Licht! Zweimal tippen beendet die Lampe. Stell die Helligkeit hoch!';
    } catch {
      hint.textContent = 'Achtung, blinkendes Licht! Zweimal tippen beendet die Lampe. Schalte die automatische Displaysperre aus, dieser Browser kann das Display nicht selbst wach halten.';
    }
    if (lamp.hidden) {
      release();
    }
  }
  function release() {
    lock?.release().catch(() => {});
    lock = null;
  }

  function toggle() {
    lamp.hidden = !lamp.hidden;
    if (lamp.hidden) {
      release();
      kit.audio.ctx?.resume();
      if (document.fullscreenElement) {
        document.exitFullscreen().catch(() => {});
      }
      return;
    }
    shownAt = performance.now();
    // Many phones playing the same song a little apart sound awful.
    kit.audio.ctx?.suspend();
    lamp.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    stayAwake();
  }

  let tappedAt = -1e9;
  lamp.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const now = performance.now();
    if (now - tappedAt < 450) {
      toggle();
      tappedAt = -1e9;
      return;
    }
    tappedAt = now;
    shownAt = now;
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !lamp.hidden) {
      stayAwake();
    }
  });
  addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !lamp.hidden) {
      toggle();
    }
  });

  const opener = element('button', kit.touch ? '💡' : '💡 Lampe');
  opener.className = 'tool';
  opener.id = 'lampButton';
  opener.ariaLabel = opener.title = 'Dieses Gerät als Lampe benutzen';
  opener.addEventListener('click', () => {
    opener.blur();
    toggle();
  });
  kit.$('hud').append(opener);

  /* ---------- WLED ---------- */

  let socket = null;
  let timer = 0;
  let wanted = false;
  let lamps = null;

  function sendFrame() {
    const input = look();
    // A slow connection should skip frames instead of showing old ones.
    if (input && lamps && socket.readyState === 1 && socket.bufferedAmount < 8000) {
      socket.send(lights.strip(lights.scene(input), lamps.count));
    }
  }

  function connect() {
    wanted = true;
    if (socket) {
      return;
    }
    const mine = new WebSocket('ws://127.0.0.1:21325');
    socket = mine;
    mine.binaryType = 'arraybuffer';
    mine.onmessage = ({ data }) => {
      try {
        const { count, names } = JSON.parse(data);
        if (Number.isInteger(count) && count > 0 && count <= 600) {
          lamps = { count, names: String(names).slice(0, 80) };
        }
      } catch {
        // Not our helper; the status says that nothing is connected.
      }
    };
    mine.onopen = () => {
      clearInterval(timer);
      timer = setInterval(sendFrame, 25);
    };
    mine.onclose = () => {
      clearInterval(timer);
      socket = null;
      lamps = null;
      setTimeout(() => {
        if (wanted) {
          connect();
        }
      }, 3000);
    };
  }

  function disconnect() {
    wanted = false;
    socket?.close();
  }

  const wled = {
    connect, disconnect,
    active: () => wanted,
    status: () => (lamps ? `Verbunden mit ${lamps.names}.` : wanted ? 'Suche das Hilfsprogramm auf diesem PC … Läuft es? Fragt der Browser nach dem lokalen Netzwerk, erlaube es.' : 'Nicht verbunden.'),
  };

  return { toggle, shown: () => !lamp.hidden, draw, wled };
}
