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
 * @param {any} looks - Result of `lightLooks`.
 * @param {() => void} openDesk - Opens the light desk, at computers.
 * @param {() => number[]} levels - Current levels for `signal`.
 * @param {(id: number) => number} phaseOf - Place of a light in the spectrum.
 * @param {() => any} look - Current input for `scene`, or `null` before the game has started.
 * @returns {{shown: () => boolean, enter: () => void, preview: (look: any, id: number) => number[], draw: () => void, onMessage: (message: any) => void, wled: {connect: () => void, disconnect: () => void, active: () => boolean, status: () => string}}} Controls.
 */
export function createLightShow(kit, lights, looks, openDesk, levels, phaseOf, look) {
  const { element } = kit;

  /**
   * Follows one light. It glides between the kinds of light, because sudden changes would be flashes.
   *
   * @returns {(wish: any, id: number, scene: any) => {own: number, level: number, rgb: number[]}} Takes the look; returns how much of
   *   the single color covers the moving show, how bright the show is, and the single color.
   */
  function createFixture() {
    const calm = looks.limiter();
    const state = { own: null, level: 1, rgb: [0, 0, 0] };
    let at = 0;
    return (wish, id, scene) => {
      const time = performance.now();
      const share = 1 - Math.exp(-Math.min(100, time - at) / 160);
      at = time;
      state.own ??= wish.mode === 1 ? 1 : 0;
      state.own += ((wish.mode === 0 ? 0 : wish.mode === 1 ? 1 : state.own) - state.own) * share;
      state.level += ((wish.mode === 2 || kit.info.black ? 0 : wish.mode === 0 ? wish.bright : 1) - state.level) * share;
      if (scene && state.own > 0.01) {
        state.rgb = calm(looks.shine(wish, phaseOf(id), levels(), scene).map((value) => value * state.level), time);
      }
      return state;
    };
  }
  const sceneNow = () => {
    const input = look();
    return input && lights.scene(input);
  };
  const previews = new Map();
  /** Color of a light as the desk shows it. */
  function preview(wish, id) {
    if (!previews.has(id)) {
      previews.set(id, createFixture());
    }
    const scene = sceneNow();
    const { own, level, rgb } = previews.get(id)(wish, id, scene);
    const show = scene ? lights.shade(scene, 0.5) : [0, 0, 0];
    return rgb.map((value, i) => show[i] * level * (1 - own) + value * own);
  }

  /* ---------- This device as a lamp ---------- */

  const lamp = element('div', '');
  lamp.id = 'lamp';
  lamp.hidden = true;
  const canvas = document.createElement('canvas');
  const number = element('b', '');
  number.className = 'big';
  const hint = element('p', '');
  lamp.append(canvas, number, hint);
  document.body.append(lamp);
  const pen = canvas.getContext('2d');
  let lock = null;
  let shownAt = 0;
  let numberAt = 0;
  let sleepless = true;
  /** Id that the server gave this lamp, 0 while there is no connection. */
  let myLamp = 0;
  let found = null;
  const fixture = createFixture();
  let wish = { ...looks.PLAIN, n: 1, find: 0 };

  const css = ([r, g, b], alpha = 1) => `rgba(${r}, ${g}, ${b}, ${alpha})`;

  function draw() {
    if (lamp.hidden) {
      return;
    }
    const { clientWidth: w, clientHeight: h } = lamp;
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    const time = performance.now();
    wish = kit.info.lamps?.find(({ id }) => id === myLamp) ?? wish;
    if (found !== wish.find) {
      numberAt = found === null ? numberAt : time;
      found = wish.find;
    }
    const scene = sceneNow();
    const { own, level, rgb } = fixture(wish, myLamp, scene);
    if (scene && own < 0.99 && level > 0.01) {
      drawShow(scene, w, h);
    }
    pen.fillStyle = css([0, 0, 0], 1 - level);
    pen.fillRect(0, 0, w, h);
    if (own > 0.01) {
      pen.fillStyle = css(rgb, own);
      pen.fillRect(0, 0, w, h);
    }
    number.hidden = time - numberAt > 4000;
    number.textContent = myLamp ? wish.n : '…';
    hint.hidden = time - shownAt > 7000;
    hint.textContent = `${myLamp || time - shownAt < 1500 ? '' : 'Noch keine Verbindung. '}Achtung, blinkendes Licht! Der DJ stellt die Lampe am Rechner ein. Zweimal tippen beendet sie. ${sleepless
      ? 'Stell die Helligkeit hoch!' : 'Schalte die automatische Displaysperre aus, dieser Browser kann das Display nicht selbst wach halten.'}`;
  }

  function drawShow(s, w, h) {
    // Every device shows its own part of the show, so that light wanders from phone to phone.
    const shift = (wish.n * 0.618) % 1;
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
  }

  /** Keeps the screen on; the browser drops this whenever the page is hidden. */
  async function stayAwake() {
    try {
      lock = await navigator.wakeLock.request('screen');
      sleepless = true;
    } catch {
      sleepless = false;
    }
  }

  /** Tells the server that this device is a lamp and no player. The key lets it find its settings again. */
  function announce() {
    let key = kit.store.get('localStorage', 'rs-lamp-key');
    if (!key) {
      key = Array.from(crypto.getRandomValues(new Uint8Array(12)), (value) => value.toString(16).padStart(2, '0')).join('');
      kit.store.set('localStorage', 'rs-lamp-key', key);
    }
    kit.send({ t: 'lamp', key, name: kit.$('name').value });
  }

  function enter() {
    if (!lamp.hidden) {
      return;
    }
    lamp.hidden = false;
    shownAt = numberAt = performance.now();
    // After an update of the server the page loads again and goes on as a lamp.
    kit.store.set('sessionStorage', 'rs-lamp-on', location.pathname);
    kit.stepBack();
    announce();
    // Many phones playing the same song a little apart sound awful, and lamps should not hum on the table.
    kit.audio.ctx?.suspend();
    kit.vibrate = () => {};
    lamp.requestFullscreen?.({ navigationUI: 'hide' }).catch(() => {});
    stayAwake();
  }

  function leave() {
    kit.store.set('sessionStorage', 'rs-lamp-on', '');
    lock?.release().catch(() => {});
    location.reload();
  }

  function onMessage(message) {
    if (message.t === 'hi') {
      myLamp = 0;
      if (!lamp.hidden) {
        announce();
      } else if (kit.store.get('sessionStorage', 'rs-lamp-on') === location.pathname) {
        enter();
      }
    } else if (message.t === 'lamp') {
      myLamp = message.id;
    } else if (message.t === 'denied' && !lamp.hidden) {
      // The start screen below explains why.
      kit.store.set('sessionStorage', 'rs-lamp-on', '');
      lamp.hidden = true;
      lock?.release().catch(() => {});
    }
  }

  let tappedAt = -1e9;
  lamp.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    const time = performance.now();
    if (time - tappedAt < 450) {
      leave();
      return;
    }
    tappedAt = time;
    shownAt = numberAt = time;
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !lamp.hidden) {
      stayAwake();
    }
  });
  addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !lamp.hidden) {
      leave();
    }
  });

  const start = element('button', '💡 Als Lampe');
  start.type = 'button';
  start.id = 'asLamp';
  start.addEventListener('click', enter);
  kit.$('joinForm').append(start);

  const opener = element('button', kit.touch ? '💡' : '💡 Licht');
  opener.className = 'tool';
  opener.id = 'lampButton';
  opener.ariaLabel = opener.title = kit.touch ? 'Dieses Gerät als Lampe benutzen' : 'Lichtpult';
  opener.addEventListener('click', () => {
    opener.blur();
    if (kit.touch) {
      enter();
    } else {
      openDesk();
    }
  });
  kit.$('hud').append(opener);

  /* ---------- WLED ---------- */

  let socket = null;
  let timer = 0;
  let wanted = false;
  let lamps = null;

  const strip = createFixture();
  function sendFrame() {
    const scene = sceneNow();
    // A slow connection should skip frames instead of showing old ones.
    if (!scene || !lamps || !kit.info.strip || socket.readyState !== 1 || socket.bufferedAmount >= 8000) {
      return;
    }
    const { own, level, rgb } = strip(kit.info.strip, -1, scene);
    const bytes = own < 0.99 ? lights.strip(scene, lamps.count) : new Uint8Array(lamps.count * 3);
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.round(bytes[i] * level * (1 - own) + rgb[i % 3] * own);
    }
    socket.send(bytes);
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

  return { shown: () => !lamp.hidden, enter, preview, draw, onMessage, wled };
}
