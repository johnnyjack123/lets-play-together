/**
 * Light desk of the DJ game: the host of the lobby controls phones and LED strips with it, together or one by one.
 * Everybody else at a computer can use it to connect WLED or to turn the computer into a lamp.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {any} kit - Shared browser toolkit.
 * @param {any} looks - Result of `lightLooks`.
 * @param {{wled: () => any, enter: () => void, preview: (look: any, id: number) => number[], levels: () => number[], now: () => number, hearing: () => boolean}} access -
 *   Connection to WLED, function that turns this device into a lamp, current color of a light, measured levels, clock, and whether this browser plays the music.
 * @returns {{toggle: () => void, shown: () => boolean, draw: () => void, presets: string[], use: (name: string) => void, black: () => void, bright: (value: number) => void}} Controls of the desk.
 */
export function createLightDesk(kit, looks, access) {
  const { element, store } = kit;
  const { SOURCES, HUES, PRESETS } = looks;
  const SWATCHES = { '#ffb066': 'Warmweiß', '#ffffff': 'Weiß', '#ff2020': 'Rot', '#ff8a00': 'Orange', '#ffe020': 'Gelb', '#20ff50': 'Grün', '#20e0ff': 'Türkis', '#2060ff': 'Blau', '#a020ff': 'Violett', '#ff30a0': 'Pink' };
  /** Lights by id: 0 is everything, -1 the LED strip, all others are devices. */
  const EVERYTHING = 0;
  const STRIP = -1;
  let chosen = EVERYTHING;

  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  const add = (parent, tag, words = '', className = '') => {
    const node = element(tag, words);
    if (className) {
      node.className = className;
    }
    parent.append(node);
    return node;
  };
  const button = (parent, label, action, className = '') => {
    const node = add(parent, 'button', label, className);
    node.type = 'button';
    node.addEventListener('click', () => {
      action();
      node.blur();
      refresh();
    });
    return node;
  };
  const mark = (node, on) => node.setAttribute('aria-pressed', Boolean(on));

  /** Changes that wait for the next message, so that dragging a slider does not flood the server. */
  const unsent = new Map();
  let touchedAt = -1e9;
  const change = (what, id = chosen) => {
    touchedAt = performance.now();
    unsent.set(id, { ...unsent.get(id), ...what });
  };
  setInterval(() => {
    unsent.forEach((what, id) => kit.send({ t: 'lamps', id, ...what }));
    unsent.clear();
  }, 60);

  const isHost = () => Boolean(kit.info.players.find(({ id }) => id === kit.myId)?.host);
  /** All lights that exist right now. */
  const lights = () => [...(access.wled().active() && kit.info.strip ? [{ ...kit.info.strip, id: STRIP }] : []), ...(kit.info.lamps ?? [])];
  const current = () => (chosen === EVERYTHING ? lights() : lights().filter(({ id }) => id === chosen));

  const box = element('div', '');
  box.id = 'lightDesk';
  box.hidden = true;
  document.body.append(box);
  const head = add(box, 'header');
  add(head, 'h2', 'Lichtpult', 'big');
  const meters = add(head, 'div', '', 'lightMeters');
  const bars = SOURCES.slice(1, 6).map((label) => {
    const meter = add(meters, 'div', '', 'lightMeter');
    const bar = add(meter, 'i');
    add(meter, 'span', label);
    return bar;
  });
  const blackout = button(head, '⬛ Blackout', () => black());
  button(head, '✕', () => toggle()).ariaLabel = 'Lichtpult schließen';

  /* ---------- Lights ---------- */

  const body = add(box, 'div', '', 'lightBody');
  const list = add(body, 'nav');
  const editor = add(body, 'div', '', 'lightEditor');
  const rows = new Map();
  function rowOf(id) {
    if (!rows.has(id)) {
      const node = button(list, '', () => {
        chosen = id;
      });
      rows.set(id, { node, lamp: add(node, 'i'), name: add(node, 'span') });
    }
    return rows.get(id);
  }
  const find = button(list, '👋 Welche ist das?', () => kit.send({ t: 'lamps', id: chosen, find: true }));
  find.title = 'Zeigt die Nummer groß auf dem Gerät';
  const none = add(list, 'p', 'Handys: Spiel öffnen und auf dem Startbild „💡 Als Lampe“ antippen, gern mit demselben Konto.');

  /* ---------- Editor ---------- */

  const section = (title) => {
    const node = add(editor, 'section');
    add(node, 'h3', title);
    return node;
  };
  const choice = (parent, label, options, key) => {
    const line = add(parent, 'label', `${label} `);
    const node = add(line, 'select');
    options.forEach((name, index) => {
      const option = add(node, 'option', name);
      option.value = index;
    });
    node.addEventListener('change', () => {
      change({ [key]: Number(node.value) });
      node.blur();
    });
    return { line, node, key };
  };
  const slider = (parent, label, key, low = 0) => {
    const line = add(parent, 'label');
    const name = add(line, 'span', label);
    const node = add(line, 'input');
    Object.assign(node, { type: 'range', min: low, max: 1, step: 0.01 });
    node.addEventListener('input', () => change({ [key]: node.valueAsNumber }));
    return { line, name, node, key };
  };

  const looksBox = section('Vorlagen');
  const presets = Object.entries(PRESETS).map(([name, look]) => [button(looksBox, name, () => change(look)), look]);

  const brightBox = section('Helligkeit');
  const bright = slider(brightBox, 'Grundwert', 'bright', 0.05);
  const dim = choice(brightBox, 'reagiert auf', SOURCES, 'dim');
  const depth = slider(brightBox, 'Stärke', 'depth');
  const burst = button(brightBox, '💥 Burst beim Drop', () => change({ burst: burst.getAttribute('aria-pressed') !== 'true' }));

  const colorBox = section('Farbe');
  const colors = add(colorBox, 'span', '', 'lampColors');
  const swatches = Object.entries(SWATCHES).map(([color, label]) => {
    const node = button(colors, '', () => change({ color }));
    node.style.setProperty('--c', color);
    node.ariaLabel = node.title = label;
    return [node, color];
  });
  const own = add(colors, 'input');
  Object.assign(own, { type: 'color', ariaLabel: 'Eigene Farbe', title: 'Eigene Farbe' });
  own.addEventListener('input', () => change({ color: own.value }));
  const hue = choice(colorBox, 'Die Farbe', HUES, 'hue');
  const speed = slider(colorBox, 'Tempo', 'speed');

  const gateBox = section('Schwelle für die Farbe');
  const by = choice(gateBox, 'Signal', SOURCES, 'by');
  // "Nothing" is always at its maximum and would never cross a threshold.
  by.node.firstChild.remove();
  const gate = add(gateBox, 'div', '', 'lightGate');
  const gateBar = add(gate, 'i');
  const limit = slider(gate, '', 'limit', 0.05);
  limit.node.ariaLabel = 'Schwelle';
  add(gateBox, 'small', 'Schieb den Griff dorthin, wo der Balken nur bei den Schlägen drüber geht.');
  const deaf = add(editor, 'p', 'Bass, Mitten, Höhen und Lautstärke misst dieser Rechner im eigenen Ton. Schalte dafür den Ton hier an.', 'warn');

  const guest = add(editor, 'p', 'Das Licht steuert der Gastgeber der Lobby an seinem Rechner.');
  const asLamp = button(editor, '💡 Diesen Rechner als Lampe benutzen', () => {
    toggle();
    access.enter();
  });

  /* ---------- WLED ---------- */

  const saved = (() => {
    try {
      // Version 2.8 kept these settings with those of the knobs.
      const { on, host } = JSON.parse(store.get('localStorage', 'rs-wled') || JSON.stringify(JSON.parse(store.get('localStorage', 'rs-controller') || '{}').wled ?? {})) ?? {};
      return { on: on === true, host: typeof host === 'string' && /^[\w.:-]{0,60}$/.test(host) ? host : '' };
    } catch {
      return { on: false, host: '' };
    }
  })();
  const save = () => store.set('localStorage', 'rs-wled', JSON.stringify(saved));
  save();
  const wledBox = add(editor, 'details');
  add(wledBox, 'summary', 'LED-Streifen mit WLED');
  const wledConnect = button(wledBox, 'WLED verbinden', () => {
    const wled = access.wled();
    saved.on = !wled.active();
    (saved.on ? wled.connect : wled.disconnect)();
    save();
  });
  const wledLine = add(wledBox, 'span');
  const steps = add(wledBox, 'ol');
  const relay = add(add(steps, 'li', 'Ein PC im selben Netz wie die Lampen braucht Node.js. '), 'a', 'Hilfsprogramm herunterladen');
  Object.assign(relay, { href: '/platten/wled-relay.mjs', download: 'wled-relay.mjs' });
  const host = add(add(steps, 'li', 'Adresse der Lampe: '), 'input');
  Object.assign(host, { type: 'text', placeholder: '192.168.1.50', value: saved.host, maxLength: 60, ariaLabel: 'Adresse der WLED-Lampe' });
  const command = add(add(steps, 'li', 'Im Ordner mit der Datei starten: '), 'code');
  host.addEventListener('input', () => {
    saved.host = /^[\w.:-]*$/.test(host.value.trim()) ? host.value.trim() : '';
    save();
    refresh();
  });
  const help = add(wledBox, 'a', 'Anleitung');
  Object.assign(help, { href: 'https://github.com/johnnyjack123/lets-play-together/blob/main/docs/lichtshow.md', target: '_blank', rel: 'noopener' });

  /* ---------- Display ---------- */

  function refresh() {
    if (box.hidden || !kit.info.lampAll) {
      return;
    }
    const mine = isHost();
    const all = lights();
    if (chosen !== EVERYTHING && !all.some(({ id }) => id === chosen)) {
      chosen = EVERYTHING;
    }
    const wled = access.wled();
    text(wledLine, wled.status());
    text(wledConnect, wled.active() ? 'WLED trennen' : 'WLED verbinden');
    text(command, `node wled-relay.mjs ${location.origin} ${saved.host || '192.168.1.50'}`);
    guest.hidden = asLamp.hidden = mine;
    list.hidden = blackout.hidden = !mine;
    mark(blackout, kit.info.black);

    const names = new Map([[EVERYTHING, `Alles (${all.length})`], ...all.map((light) => [light.id, light.id === STRIP ? 'LED-Streifen' : `${light.n}. ${light.name}`])]);
    for (const [id, { node }] of rows) {
      if (!names.has(id)) {
        node.remove();
        rows.delete(id);
      }
    }
    names.forEach((name, id) => {
      const row = rowOf(id);
      text(row.name, name);
      mark(row.node, id === chosen);
    });
    if (list.lastChild !== none || find.nextSibling !== none) {
      list.append(find, none);
    }
    find.hidden = chosen <= 0;
    none.hidden = (kit.info.lamps ?? []).length > 0;

    const lamps = current().length ? current() : [kit.info.lampAll];
    const [first] = lamps;
    const same = (key) => lamps.every((lamp) => lamp[key] === first[key]);
    const some = (test) => mine && lamps.some(test);
    looksBox.hidden = !mine;
    presets.forEach(([node, look]) => mark(node, Object.entries(look).every(([key, value]) => lamps.every((lamp) => lamp[key] === value))));
    brightBox.hidden = !some(({ mode }) => mode !== 2);
    dim.line.hidden = burst.hidden = colorBox.hidden = !some(({ mode }) => mode === 1);
    depth.line.hidden = !some(({ mode, dim: source }) => mode === 1 && source > 0);
    speed.line.hidden = !some(({ mode, hue: way }) => mode === 1 && way > 0);
    gateBox.hidden = !some(({ mode, hue: way }) => mode === 1 && way > 1);
    text(speed.name, lamps.every(({ hue: way }) => way === 2) ? 'Sprungweite' : 'Tempo');
    const audio = (source) => source > 1 && source < 6;
    deaf.hidden = access.hearing() || !some((lamp) => lamp.mode === 1 && (audio(lamp.dim) || (lamp.hue > 1 && audio(lamp.by))));
    mark(burst, same('burst') && first.burst);
    swatches.forEach(([node, color]) => mark(node, same('color') && first.color === color));
    // The server answers a moment later and must not pull the slider out of the hand.
    if (performance.now() - touchedAt > 600) {
      [bright, depth, speed, limit].forEach(({ node, key }) => {
        node.valueAsNumber = first[key];
      });
      [dim, hue, by].forEach(({ node, key }) => {
        if (document.activeElement !== node) {
          node.value = same(key) ? first[key] : '';
        }
      });
      own.value = first.color;
    }
  }

  let refreshedAt = 0;
  function draw() {
    if (box.hidden || !kit.info.lampAll) {
      return;
    }
    if (performance.now() - refreshedAt > 150) {
      refreshedAt = performance.now();
      refresh();
    }
    const [levels, now] = [access.levels(), access.now()];
    bars.forEach((bar, i) => {
      bar.style.transform = `scaleY(${looks.signal(i + 1, levels, now).toFixed(3)})`;
    });
    const [first = kit.info.lampAll] = current();
    const value = looks.signal(first.by, levels, now);
    gateBar.style.transform = `scaleX(${value.toFixed(3)})`;
    gate.classList.toggle('over', value >= first.limit);
    const all = lights();
    rows.forEach(({ lamp }, id) => {
      const light = id === EVERYTHING ? all[0] : all.find((each) => each.id === id);
      lamp.style.background = light ? `rgb(${access.preview(light, light.id).map(Math.round).join(' ')})` : '#0c0722';
    });
  }

  function toggle() {
    box.hidden = !box.hidden;
    refresh();
  }
  const black = () => kit.send({ t: 'lamps', id: EVERYTHING, black: !kit.info.black });

  addEventListener('keydown', (event) => {
    if (event.code === 'Escape' && !box.hidden) {
      toggle();
    }
  });
  if (saved.on) {
    // The connection belongs to a part of the page that is created right after this one.
    setTimeout(() => access.wled().connect(), 0);
  }

  return {
    toggle, draw, black,
    shown: () => !box.hidden,
    use: (name) => change(PRESETS[name], EVERYTHING),
    bright: (value) => change({ bright: value }, EVERYTHING),
  };
}
