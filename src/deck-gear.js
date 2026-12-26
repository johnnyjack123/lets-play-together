/**
 * Data formats of the hardware for the DJ game: knobs of an Arduino in the format of deej, and the Stream Deck MK.2.
 * The server also sends this function as source text, so it must not use anything from this module's scope.
 *
 * @returns {any} Pure functions and constants.
 */
export function gearTools() {
  const KEYS = 15;
  /** Payload of one image packet: the report has 1024 bytes with its number and 8 bytes of header. */
  const CHUNK = 1016;
  /** What a knob can do, in the order of the menu. */
  const ROLES = {
    scratch: 'Scratch, laufendes Deck', filter: 'Filter, laufendes Deck', cross: 'Überblenden A ↔ B', scratch0: 'Scratch Deck A', scratch1: 'Scratch Deck B',
    filter0: 'Filter Deck A', filter1: 'Filter Deck B', tempo: 'Tempo (BPM)', echo: 'Echo', saw: 'Säge', none: 'nichts',
  };
  const POTS = ['scratch', 'filter', 'cross'];
  /** How calm a knob is: name in the menu and factor for its play. */
  const CALM = { fine: ['fein', 0.6], normal: ['normal', 1], calm: ['ruhig', 2], rough: ['sehr ruhig', 3.5] };
  /** Readings per measurement of the noise, about one second. */
  const WINDOW = 50;
  /** Actions on the two pages of the Stream Deck, row by row. */
  const PAGES = [
    ['play0', 'next0', 'jump0', 'roll0', 'page', 'play1', 'next1', 'jump1', 'roll1', 'echo', 'drop', 'scratch', 'horn', 'brake', 'hey'],
    ['stem0-1', 'stem0-2', 'stem0-4', 'stem0-8', 'page', 'stem1-1', 'stem1-2', 'stem1-4', 'stem1-8', 'laser', 'rec', 'wipe', 'voice', 'slower', 'faster'],
  ];

  /**
   * Reads one line like `0|240|1023`.
   *
   * @param {string} line - Line without its end.
   * @returns {number[] | null} Values from 0 to 1023, or `null` if it is something else.
   */
  function parseLine(line) {
    return /^\d{1,4}(\|\d{1,4}){0,15}$/.test(line) ? line.split('|').map((value) => Math.min(1023, Number(value))) : null;
  }

  /**
   * Cuts a stream of text into lines. The first one is dropped, because reading usually starts in the middle of it.
   *
   * @returns {(text: string) => string[]} Takes the next piece and returns the lines that are complete now.
   */
  function lineReader() {
    let rest = null;
    return (piece) => {
      const lines = ((rest ?? '\u0000') + piece).split(/\r?\n/);
      // Without line ends this is not a controller, so there is no reason to collect it forever.
      rest = lines.pop().slice(-200);
      return lines.filter((line) => line && !line.startsWith('\u0000'));
    };
  }

  /**
   * Follows a knob and ignores its electrical noise. It learns how much the knob trembles at rest and has that much play,
   * like a worn gear: the position only moves on when the knob pushes against the end of the play.
   *
   * @param {number} floor - Smallest play in steps of the reading, for knobs without noise.
   * @param {number} calm - Factor for the play, from `CALM`.
   * @returns {(raw: number) => {value: number, move: number} | null} Takes a reading from 0 to 1023 and returns the new position
   *   from 0 to 1 and how far it moved, or `null` without movement.
   */
  function knob(floor, calm) {
    const recent = [];
    let smooth = null;
    let held = 0;
    let told = 0;
    let last = null;
    let seen = 0;
    // Until the first measurement is complete, the knob counts as rather noisy.
    let noise = 18;
    let low = Infinity;
    let high = -Infinity;
    return (raw) => {
      recent.push(raw);
      if (recent.length > 5) {
        recent.shift();
      }
      // The middle of five readings removes outliers.
      const clean = [...recent].sort((a, b) => a - b)[recent.length >> 1];
      const play = Math.min(120, Math.max(floor, noise * 1.6) * calm);
      smooth ??= clean;
      // Small changes are smoothed a lot, fast turning gets through at once.
      smooth += (clean - smooth) * Math.min(1, Math.max(0.12, ((clean - smooth) / (play * 2)) ** 2));
      seen++;
      low = Math.min(low, smooth);
      high = Math.max(high, smooth);
      if (seen % WINDOW === 0) {
        // Turning only makes the range larger, so the smallest range is the noise. It may grow slowly in case the noise does.
        noise = seen === WINDOW ? high - low : Math.min(high - low, noise * 1.01 + 0.02);
        low = Infinity;
        high = -Infinity;
      }
      if (seen <= 10) {
        // Plugging in must not change anything. Only turning does.
        held = smooth;
        told = smooth;
        return null;
      }
      held = Math.min(smooth + play, Math.max(smooth - play, held));
      // Many knobs do not quite reach their ends, and the play is missing there as well.
      const edge = 10 + play;
      const value = Math.min(1, Math.max(0, (held - edge) / (1023 - 2 * edge)));
      const arrived = held !== told && value !== last && (value === 0 || value === 1);
      if (Math.abs(held - told) < 3 && !arrived) {
        return null;
      }
      const move = (held - told) / 1023;
      told = held;
      last = value;
      return { value, move };
    };
  }

  /**
   * Position from -1 to 1 with a small rest in the middle, so that "off" is easy to find.
   *
   * @param {number} value - Position from 0 to 1.
   * @returns {number} Value for a filter.
   */
  function centered(value) {
    const x = value * 2 - 1;
    return Math.abs(x) < 0.07 ? 0 : (x - Math.sign(x) * 0.07) / 0.93;
  }

  /**
   * Reads which keys are down.
   *
   * @param {Uint8Array} data - Input report 1 without its number.
   * @returns {boolean[] | null} One entry per key, from the top left, or `null` for other reports.
   */
  const readKeys = (data) => (data.length >= 3 + KEYS && data[0] === 0 && data[1] === KEYS ? Array.from({ length: KEYS }, (_, i) => data[3 + i] !== 0) : null);

  /**
   * Splits the picture of a key into output reports.
   *
   * @param {number} key - Key from 0 to 14.
   * @param {Uint8Array} jpeg - Picture with 72 x 72 pixels, upside down.
   * @returns {Uint8Array[]} Data of the reports with number 2.
   */
  function imagePackets(key, jpeg) {
    const count = Math.max(1, Math.ceil(jpeg.length / CHUNK));
    return Array.from({ length: count }, (_, page) => {
      const part = jpeg.subarray(page * CHUNK, (page + 1) * CHUNK);
      const packet = new Uint8Array(CHUNK + 7);
      packet.set([7, key, page === count - 1 ? 1 : 0, part.length & 255, part.length >> 8, page & 255, page >> 8]);
      packet.set(part, 7);
      return packet;
    });
  }

  /**
   * Settings from the storage of the browser; whatever does not fit is replaced.
   *
   * @param {string} json - Saved text.
   * @param {string[]} actions - Known actions of the Stream Deck.
   * @returns {{pots: {role: string, flip: boolean, calm: string}[], pages: string[][], wled: {on: boolean, host: string}, port: any}} Complete settings.
   */
  function readSettings(json, actions) {
    let raw = null;
    try {
      raw = JSON.parse(json);
    } catch {
      // Nothing saved yet.
    }
    return {
      pots: Array.from({ length: 16 }, (_, i) => ({ role: Object.hasOwn(ROLES, raw?.pots?.[i]?.role ?? '') ? raw.pots[i].role : POTS[i] ?? 'none', flip: raw?.pots?.[i]?.flip === true, calm: Object.hasOwn(CALM, raw?.pots?.[i]?.calm ?? '') ? raw.pots[i].calm : 'normal' })),
      pages: PAGES.map((page, n) => page.map((action, i) => (actions.includes(raw?.pages?.[n]?.[i]) ? raw.pages[n][i] : action))),
      wled: { on: raw?.wled?.on === true, host: typeof raw?.wled?.host === 'string' && /^[\w.:-]{0,60}$/.test(raw.wled.host) ? raw.wled.host : '' },
      port: Number.isInteger(raw?.port?.usbVendorId) ? { usbVendorId: raw.port.usbVendorId, usbProductId: raw.port.usbProductId } : null,
    };
  }

  return { KEYS, ROLES, CALM, PAGES, parseLine, lineReader, knob, centered, readKeys, imagePackets, readSettings };
}

/**
 * Connects an Arduino with knobs (Web Serial) and a Stream Deck (WebHID) to the DJ desk and shows the menu for them.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {any} kit - Shared browser toolkit.
 * @param {any} tools - Result of `gearTools`.
 * @param {{actions: Record<string, {icon: string, label: string, color: string, start: () => void, stop?: () => void, on?: () => boolean, text?: () => string}>,
 *   wled: {connect: () => void, disconnect: () => void, active: () => boolean, status: () => string}, ready: () => boolean, lead: () => number, turn: (key: string, value: number) => void, tempo: (value: number) => void, level: (key: string, value: number) => void, scratch: (deck: number, move: number) => void}} desk - Access to the DJ desk.
 */
export function createGear(kit, tools, desk) {
  const VENDOR = 0x0fd9;
  /** Stream Decks with 15 keys that take JPEG pictures: V2, MK.2 and its later editions. */
  const MODELS = [0x006d, 0x0080, 0x00a5];
  const SIZE = 72;
  const actions = {
    ...desk.actions,
    page: { icon: '📑', label: 'Seite', color: '#ffffff', start: () => show(1 - page), text: () => `Seite ${page + 1}/2` },
    none: { icon: '', label: '', color: '#444', start() {} },
  };
  const settings = tools.readSettings(kit.store.get('localStorage', 'rs-controller'), Object.keys(actions));
  const save = () => kit.store.set('localStorage', 'rs-controller', JSON.stringify(settings));

  /* ---------- Knobs ---------- */

  const serial = navigator.serial;
  let port = null;
  let reader = null;
  let potNote = '';
  let values = [];
  let valuesAt = 0;
  let openedAt = 0;
  let strange = '';
  let knobs = [];
  /** Deck whose filter the knob for the running deck has moved. */
  let filtered = null;
  const moves = [0, 0];
  let scratchedAt = -1e9;

  /** Knobs that keep something sounding, so it has to stop when they are gone. */
  const LEVELS = ['echo', 'saw'];
  const silence = (i) => {
    if (LEVELS.includes(settings.pots[i].role) && desk.ready()) {
      desk.level(settings.pots[i].role, 0);
    }
  };

  /** Uses one line of readings. */
  function takeValues(line) {
    const before = values;
    values = line;
    valuesAt = performance.now();
    if (before.length !== line.length) {
      // A line that lost its beginning has fewer values, and they belong to other knobs.
      knobs = [];
    }
    line.forEach((raw, i) => {
      const { role, flip, calm } = settings.pots[i];
      // Scratching reacts to every movement, so it needs more play than a slider.
      knobs[i] ??= { read: tools.knob(role.startsWith('scratch') ? 20 : 8, tools.CALM[calm][1]), at: -1e9 };
      const turned = knobs[i].read(flip ? 1023 - raw : raw);
      if (!turned) {
        return;
      }
      knobs[i].at = performance.now();
      if (!desk.ready()) {
        return;
      }
      const { value, move } = turned;
      const lead = desk.lead();
      if (role === 'cross') {
        desk.turn('cross', value * 2 - 1);
      } else if (role === 'tempo') {
        desk.tempo(value);
      } else if (LEVELS.includes(role)) {
        desk.level(role, value);
      } else if (role === 'filter') {
        filtered = lead;
        desk.turn(`filter${lead}`, tools.centered(value));
      } else if (role.startsWith('filter')) {
        desk.turn(role, tools.centered(value));
      } else if (role.startsWith('scratch')) {
        moves[role === 'scratch' ? lead : Number(role.at(-1))] += move;
      }
    });
    // The desk takes about ten scratches per second, so small movements add up in between.
    if (performance.now() - scratchedAt > 90) {
      moves.forEach((move, d) => {
        if (Math.abs(move) > 0.008) {
          scratchedAt = performance.now();
          desk.scratch(d, move);
          moves[d] = 0;
        }
      });
    }
  }

  async function openPort(next, asked) {
    if (port) {
      return;
    }
    port = next;
    potNote = 'Verbinde …';
    try {
      await next.open({ baudRate: 9600 });
    } catch {
      port = null;
      potNote = asked ? 'Der Anschluss ist belegt. Beende deej und den Seriellen Monitor der Arduino IDE, dann noch mal.' : '';
      return;
    }
    try {
      // Boards with their own USB chip like the Pro Micro stay silent until somebody says "I am listening".
      await next.setSignals({ dataTerminalReady: true, requestToSend: true });
    } catch {
      // Some adapters do not know these lines and send anyway.
    }
    settings.port = next.getInfo();
    save();
    potNote = '';
    strange = '';
    values = [];
    valuesAt = 0;
    openedAt = performance.now();
    knobs = [];
    const split = tools.lineReader();
    const decoder = new TextDecoder();
    try {
      while (next.readable && port === next) {
        reader = next.readable.getReader();
        try {
          for (;;) {
            const { value, done } = await reader.read();
            if (done) {
              port = null;
              break;
            }
            for (const line of split(decoder.decode(value, { stream: true }))) {
              const numbers = tools.parseLine(line.trim());
              if (numbers) {
                takeValues(numbers);
              } else {
                strange = line.slice(0, 40);
              }
            }
          }
        } catch (error) {
          // Garbled bytes only end this reader. After unplugging, `readable` is gone and the loop ends.
          strange = error.name;
        } finally {
          reader.releaseLock();
          reader = null;
        }
      }
    } finally {
      port = null;
      settings.pots.forEach((_, i) => silence(i));
      await next.close().catch(() => {});
    }
  }

  async function choosePort() {
    try {
      await openPort(await serial.requestPort(), true);
    } catch {
      potNote = 'Nichts ausgewählt. War die Liste leer? Dann sieht der PC den Arduino nicht: anderes USB-Kabel nehmen (viele können nur laden) und direkt am PC anstecken.';
    }
  }

  function potStatus() {
    if (!port || potNote) {
      return potNote || 'Nicht verbunden.';
    }
    if (performance.now() - valuesAt < 1500) {
      return `Verbunden, ${values.length} Regler.`;
    }
    if (performance.now() - openedAt < 3000) {
      return 'Verbunden, warte auf Werte …';
    }
    return strange ? `Es kommt etwas an, aber nicht im deej-Format: „${strange}“. Ist der richtige Sketch drauf?`
      : 'Verbunden, aber der Arduino schickt nichts. Vermutlich ist der Sketch noch nicht aufgespielt.';
  }

  /* ---------- Stream Deck ---------- */

  const hid = navigator.hid;
  let device = null;
  let deckNote = '';
  let page = 0;
  let down = [];
  let chosen = 0;
  /** What to do when a key is released. It belongs to the action that was pressed, even if the page has changed since then. */
  const held = new Map();
  let drawn = [];
  let drawing = false;
  const face = document.createElement('canvas');
  face.width = face.height = SIZE;
  const pen = face.getContext('2d');

  function show(next) {
    page = next;
    paintKeys();
  }

  function takeKeys(keys) {
    keys.forEach((on, i) => {
      if (on === Boolean(down[i])) {
        return;
      }
      if (on) {
        const action = actions[settings.pages[page][i]];
        chosen = i;
        if (action === actions.page || desk.ready()) {
          action.start();
          held.set(i, action.stop);
        }
      } else {
        held.get(i)?.();
        held.delete(i);
      }
    });
    down = keys;
    paintKeys();
  }

  function releaseAll() {
    held.forEach((stop) => stop?.());
    held.clear();
    down = [];
  }

  /** Everything that changes the picture of a key, as one text. */
  const faceOf = (i) => {
    const id = settings.pages[page][i];
    const { label, on, text } = actions[id];
    return [id, text?.() ?? label, on?.() ? 1 : 0, down[i] ? 1 : 0].join('\n');
  };

  function drawFace(key) {
    const [id, label, on, pushed] = key.split('\n');
    const { icon, color } = actions[id];
    pen.setTransform(1, 0, 0, 1, 0, 0);
    pen.fillStyle = '#0c0722';
    pen.fillRect(0, 0, SIZE, SIZE);
    if (id === 'none') {
      return;
    }
    // The display is mounted upside down.
    pen.translate(SIZE, SIZE);
    pen.rotate(Math.PI);
    const bright = on === '1' || pushed === '1';
    pen.fillStyle = bright ? color : '#241a55';
    pen.beginPath();
    pen.roundRect(3, 3, SIZE - 6, SIZE - 6, 12);
    pen.fill();
    if (!bright) {
      pen.fillStyle = color;
      pen.fillRect(12, SIZE - 9, SIZE - 24, 3);
    }
    pen.textAlign = 'center';
    pen.textBaseline = 'middle';
    pen.fillStyle = bright ? '#120a2e' : '#ffffff';
    pen.font = '27px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
    pen.fillText(icon, SIZE / 2, 27);
    pen.font = "700 14px Bahnschrift, 'Segoe UI', Roboto, sans-serif";
    pen.fillText(label, SIZE / 2, 52, SIZE - 12);
  }

  /** Sends the pictures of all keys that look different now, one after the other. */
  async function paintKeys() {
    if (!device || drawing) {
      return;
    }
    drawing = true;
    const target = device;
    try {
      for (let i = 0; i < tools.KEYS; i++) {
        const key = faceOf(i);
        if (drawn[i] === key) {
          continue;
        }
        drawFace(key);
        const blob = await new Promise((resolve) => {
          face.toBlob(resolve, 'image/jpeg', 0.92);
        });
        for (const packet of tools.imagePackets(i, new Uint8Array(await blob.arrayBuffer()))) {
          await target.sendReport(2, packet);
        }
        if (device !== target) {
          // Unplugged and connected again in the meantime; the new connection starts with empty keys.
          break;
        }
        drawn[i] = key;
      }
    } catch {
      if (device === target) {
        closeDeck('Verbindung zum Streamdeck verloren. Einmal ab- und wieder anstecken.');
      }
    }
    drawing = false;
  }

  function closeDeck(note) {
    releaseAll();
    device = null;
    drawn = [];
    deckNote = note;
  }

  async function openDeck(next) {
    if (device || !next || !MODELS.includes(next.productId)) {
      return;
    }
    try {
      if (!next.opened) {
        await next.open();
      }
      next.oninputreport = ({ reportId, data }) => {
        const keys = reportId === 1 ? tools.readKeys(new Uint8Array(data.buffer, data.byteOffset, data.byteLength)) : null;
        if (keys && device === next) {
          takeKeys(keys);
        }
      };
      await next.sendFeatureReport(3, Uint8Array.from({ length: 31 }, (_, i) => [8, 80][i] ?? 0));
      device = next;
      drawn = [];
      deckNote = '';
      paintKeys();
    } catch {
      deckNote = 'Das Streamdeck ließ sich nicht öffnen. Beende die Elgato-Software und stecke es neu an.';
    }
  }

  async function chooseDeck() {
    try {
      const [found] = await hid.requestDevice({ filters: [{ vendorId: VENDOR }] });
      deckNote = !found ? 'Nichts ausgewählt.' : MODELS.includes(found.productId) ? '' : 'Dieses Modell kann ich nicht direkt ansteuern, nur die mit 15 Tasten. Nimm die Tastenkürzel über die Elgato-Software.';
      await openDeck(found);
    } catch {
      deckNote = 'Der Browser hat keinen Zugriff bekommen.';
    }
  }

  /* ---------- Coming and going ---------- */

  async function reconnect() {
    const decks = await hid?.getDevices().catch(() => []) ?? [];
    await openDeck(decks.find(({ productId }) => MODELS.includes(productId)));
    const same = (candidate) => {
      const { usbVendorId, usbProductId } = candidate.getInfo();
      return settings.port && usbVendorId === settings.port.usbVendorId && usbProductId === settings.port.usbProductId;
    };
    const known = (await serial?.getPorts().catch(() => []) ?? []).find(same);
    if (known) {
      openPort(known, false);
    }
  }
  hid?.addEventListener('connect', reconnect);
  hid?.addEventListener('disconnect', (event) => {
    if (event.device === device) {
      closeDeck('Streamdeck abgesteckt.');
    }
  });
  serial?.addEventListener('connect', reconnect);
  addEventListener('pagehide', () => {
    releaseAll();
    // Shows the logo again instead of dead buttons.
    device?.sendFeatureReport(3, Uint8Array.from({ length: 31 }, (_, i) => (i === 0 ? 2 : 0))).catch(() => {});
  });
  reconnect();

  /* ---------- Menu ---------- */

  const { element } = kit;
  const overlay = element('div', '');
  overlay.id = 'gear';
  overlay.className = 'overlay';
  overlay.hidden = true;
  const panel = element('div', '');
  panel.className = 'panel';
  overlay.append(panel);
  document.body.append(overlay);
  const button = (parent, label, action, className = '') => {
    const node = element('button', label);
    node.type = 'button';
    node.className = className;
    node.addEventListener('click', () => {
      action();
      node.blur();
      refresh();
    });
    parent.append(node);
    return node;
  };
  const section = (title) => {
    const box = element('section', '');
    box.append(element('h3', title));
    panel.append(box);
    return box;
  };
  const select = (parent, options, label, change) => {
    const node = element('select', '');
    node.ariaLabel = label;
    node.append(...Object.entries(options).map(([value, name]) => {
      const option = element('option', name);
      option.value = value;
      return option;
    }));
    node.addEventListener('change', () => {
      change(node.value);
      save();
      node.blur();
      refresh();
    });
    parent.append(node);
    return node;
  };
  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };

  const heading = element('h2', 'Controller');
  heading.className = 'big';
  panel.append(heading);
  const insecure = element('p', !isSecureContext
    ? 'USB-Geräte gibt der Browser nur über HTTPS frei. Öffne das Spiel über deine https-Adresse, zu Hause zum Beispiel über Port 3443.'
    : 'Dieser Browser kann keine USB-Geräte ansprechen. Nimm Chrome oder Edge am PC.');
  insecure.className = 'warn';
  insecure.hidden = Boolean(hid && serial);
  panel.append(insecure);

  const potBox = section('Regler am Arduino');
  const potLine = element('p', '');
  const potConnect = button(potBox, 'Arduino verbinden', () => (port ? reader?.cancel() : choosePort()), 'main');
  potConnect.disabled = !serial;
  potBox.append(potLine, element('p', 'Ein Balken wird gelb, wenn der Regler etwas auslöst. Passiert das ohne Drehen, stell ihn auf „ruhig“.'));
  const potRows = Array.from({ length: 16 }, (_, i) => {
    const row = element('div', '');
    row.className = 'pot';
    const bar = element('div', '');
    bar.className = 'potBar';
    bar.append(element('i', ''));
    row.append(element('b', String(i + 1)), bar);
    const role = select(row, tools.ROLES, `Aufgabe von Regler ${i + 1}`, (value) => {
      silence(i);
      settings.pots[i].role = value;
      delete knobs[i];
    });
    const calm = select(row, Object.fromEntries(Object.entries(tools.CALM).map(([id, [label]]) => [id, label])), `Empfindlichkeit von Regler ${i + 1}`, (value) => {
      settings.pots[i].calm = value;
      delete knobs[i];
    });
    calm.className = 'calm';
    calm.title = 'Zappelt der Regler, nimm „ruhig“';
    const flip = button(row, '⇄', () => {
      settings.pots[i].flip = !settings.pots[i].flip;
      // Turning the direction around is no movement.
      delete knobs[i];
      save();
    });
    flip.title = flip.ariaLabel = `Regler ${i + 1} umdrehen`;
    potBox.append(row);
    return { row, bar: bar.firstChild, role, calm, flip };
  });

  const deckBox = section('Streamdeck');
  const deckLine = element('p', '');
  const deckConnect = button(deckBox, 'Streamdeck verbinden', chooseDeck, 'main');
  deckConnect.disabled = !hid;
  deckBox.append(deckLine);
  const grid = element('div', '');
  grid.className = 'deckKeys';
  deckBox.append(grid);
  const keys = Array.from({ length: tools.KEYS }, (_, i) => button(grid, '', () => {
    chosen = i;
  }));
  const names = Object.fromEntries(Object.entries(actions).map(([id, { icon, label, name }]) => [id, id === 'none' ? 'leer' : `${icon} ${name ?? label}`]));
  const line = element('div', '');
  line.className = 'pot';
  deckBox.append(line);
  const which = element('b', '');
  line.append(which);
  const choice = select(line, names, 'Aktion der gewählten Taste', (value) => {
    settings.pages[page][chosen] = value;
  });
  button(line, 'Seite wechseln', () => show(1 - page));
  button(line, 'Standard', () => {
    settings.pages = tools.PAGES.map((entries) => [...entries]);
    save();
  });
  deckBox.append(element('p', 'Taste hier anklicken oder am Gerät drücken, dann Aktion wählen. Mindestens eine Taste je Seite sollte „Seite“ sein.'));
  const wledBox = section('WLED-Lampen');
  const { wled } = desk;
  const wledConnect = button(wledBox, 'WLED verbinden', () => {
    settings.wled.on = !wled.active();
    (settings.wled.on ? wled.connect : wled.disconnect)();
    save();
  }, 'main');
  const wledLine = element('p', '');
  wledBox.append(wledLine);
  const wledHelp = element('ol', '');
  const steps = ['Ein PC im selben Netz wie die Lampen braucht Node.js. ', 'Adresse der Lampe: ', 'Im Ordner mit der Datei starten: '].map((words) => element('li', words));
  const relay = element('a', 'Hilfsprogramm herunterladen');
  Object.assign(relay, { href: '/platten/wled-relay.mjs', download: 'wled-relay.mjs' });
  steps[0].append(relay);
  const host = element('input', '');
  Object.assign(host, { type: 'text', placeholder: '192.168.1.50', value: settings.wled.host, maxLength: 60, ariaLabel: 'Adresse der WLED-Lampe' });
  const command = element('code', '');
  host.addEventListener('input', () => {
    settings.wled.host = /^[\w.:-]*$/.test(host.value.trim()) ? host.value.trim() : '';
    save();
    refresh();
  });
  steps[1].append(host);
  steps[2].append(command);
  wledHelp.append(...steps);
  wledBox.append(wledHelp);
  if (settings.wled.on) {
    wled.connect();
  }

  const help = element('a', 'Anleitung und Arduino-Sketch');
  Object.assign(help, { href: 'https://github.com/johnnyjack123/lets-play-together/blob/main/docs/controller.md', target: '_blank', rel: 'noopener' });
  panel.append(help);
  button(panel, 'Fertig', () => {
    overlay.hidden = true;
  }, 'main');
  overlay.addEventListener('click', (event) => {
    overlay.hidden ||= event.target === overlay;
  });
  addEventListener('keydown', (event) => {
    if (event.code === 'Escape') {
      overlay.hidden = true;
    }
  });

  function refresh() {
    text(potLine, potStatus());
    text(potConnect, port ? 'Arduino trennen' : 'Arduino verbinden');
    potRows.forEach(({ row, bar, role, calm, flip }, i) => {
      row.hidden = i >= Math.max(3, values.length);
      const reading = values[i] ?? 0;
      bar.style.transform = `scaleX(${(settings.pots[i].flip ? 1023 - reading : reading) / 1023})`;
      if (document.activeElement !== role) {
        role.value = settings.pots[i].role;
      }
      if (document.activeElement !== calm) {
        calm.value = settings.pots[i].calm;
      }
      bar.classList.toggle('acts', performance.now() - (knobs[i]?.at ?? -1e9) < 250);
      flip.setAttribute('aria-pressed', settings.pots[i].flip);
    });
    text(wledLine, wled.status());
    text(wledConnect, wled.active() ? 'WLED trennen' : 'WLED verbinden');
    text(command, `node wled-relay.mjs ${location.origin} ${settings.wled.host || '192.168.1.50'}`);
    text(deckLine, device ? 'Verbunden.' : deckNote || 'Nicht verbunden. Das Streamdeck braucht dafür keine Elgato-Software.');
    deckConnect.hidden = Boolean(device);
    keys.forEach((node, i) => {
      const { icon, label, text: live, color } = actions[settings.pages[page][i]];
      text(node, `${icon} ${live?.() ?? label}`);
      node.style.setProperty('--c', color);
      node.setAttribute('aria-pressed', i === chosen);
    });
    text(which, `Seite ${page + 1}, Taste ${chosen + 1}`);
    if (document.activeElement !== choice) {
      choice.value = settings.pages[page][chosen];
    }
  }

  setInterval(() => {
    const lead = desk.lead();
    if (filtered !== null && filtered !== lead) {
      // The knob belongs to the other record now, and nobody should have to search for a filter that got stuck.
      desk.turn(`filter${filtered}`, 0);
      filtered = null;
    }
    paintKeys();
    if (!overlay.hidden) {
      refresh();
    }
  }, 100);

  if (!kit.touch) {
    const opener = element('button', '🎛 Controller');
    opener.className = 'tool';
    opener.id = 'gearButton';
    opener.addEventListener('click', () => {
      refresh();
      overlay.hidden = false;
      opener.blur();
    });
    kit.$('hud').append(opener);
  }
}
