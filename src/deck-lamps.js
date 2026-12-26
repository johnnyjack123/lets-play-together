/**
 * Menu for the host of the lobby at the computer: controls all devices that serve as lamps, together or one by one.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {any} kit - Shared browser toolkit.
 * @returns {{allowed: () => boolean, open: () => void, refresh: () => void}} Controls of the menu; `refresh` belongs after every change of `kit.info`.
 */
export function createLampBoard(kit) {
  const { element } = kit;
  const MODES = ['🌈 Lichtshow', '💡 Dauerlicht', '⚫ Aus'];
  const SWATCHES = { '#ffb066': 'Warmweiß', '#ffffff': 'Weiß', '#ff2020': 'Rot', '#ff8a00': 'Orange', '#20ff50': 'Grün', '#2060ff': 'Blau', '#a020ff': 'Violett', '#ff30a0': 'Pink' };

  const overlay = element('div', '');
  overlay.id = 'lampBoard';
  overlay.className = 'overlay';
  overlay.hidden = true;
  const panel = element('div', '');
  panel.className = 'panel';
  const heading = element('h2', 'Lampen');
  heading.className = 'big';
  const list = element('div', '');
  const empty = element('p', 'Noch keine Lampe verbunden. Öffne das Spiel auf einem Handy und tippe auf dem Startbild auf „💡 Als Lampe“. Es darf dasselbe Konto sein.');
  const done = element('button', 'Fertig');
  done.className = 'main';
  overlay.append(panel);
  document.body.append(overlay);

  /** Changes that wait for the next message, so that dragging a slider does not flood the server. */
  const unsent = new Map();
  setInterval(() => {
    unsent.forEach((change, id) => kit.send({ t: 'lamps', id, ...change }));
    unsent.clear();
  }, 60);

  /** Controls of one lamp, or of all with the id 0. */
  function createRow(id) {
    const box = element('section', '');
    const name = element('b', '');
    const modes = element('div', '');
    modes.className = 'lampModes';
    const looks = element('div', '');
    looks.className = 'lampLooks';
    let touchedAt = -1e9;
    const change = (what) => {
      touchedAt = performance.now();
      unsent.set(id, { ...unsent.get(id), ...what });
    };
    const buttons = MODES.map((label, mode) => {
      const button = element('button', label);
      button.addEventListener('click', () => {
        change({ mode });
        button.blur();
      });
      return button;
    });
    modes.append(name, ...buttons);
    if (id) {
      const find = element('button', '👋 Welche?');
      find.title = 'Zeigt die Nummer groß auf dem Gerät';
      find.addEventListener('click', () => {
        kit.send({ t: 'lamps', id, find: true });
        find.blur();
      });
      modes.append(find);
    }
    const colors = element('span', '');
    colors.className = 'lampColors';
    const own = element('input', '');
    Object.assign(own, { type: 'color', ariaLabel: 'Eigene Farbe', title: 'Eigene Farbe' });
    own.addEventListener('input', () => change({ color: own.value }));
    const swatches = Object.entries(SWATCHES).map(([color, label]) => {
      const button = element('button', '');
      button.style.setProperty('--c', color);
      button.ariaLabel = button.title = label;
      button.dataset.color = color;
      button.addEventListener('click', () => {
        change({ color });
        button.blur();
      });
      return button;
    });
    colors.append(...swatches, own);
    const label = element('label', 'Helligkeit ');
    const bright = element('input', '');
    Object.assign(bright, { type: 'range', min: 0.05, max: 1, step: 0.01 });
    bright.addEventListener('input', () => change({ bright: bright.valueAsNumber }));
    label.append(bright);
    looks.append(colors, label);
    box.append(modes, looks);

    /** Shows what the lamps really do. Without a common value nothing is marked. */
    function show(title, lamps) {
      if (name.textContent !== title) {
        name.textContent = title;
      }
      const common = (key) => (lamps.every((lamp) => lamp[key] === lamps[0][key]) ? lamps[0][key] : null);
      const [mode, color] = [common('mode'), common('color')];
      buttons.forEach((button, index) => button.setAttribute('aria-pressed', index === mode));
      swatches.forEach((button) => button.setAttribute('aria-pressed', button.dataset.color === color));
      looks.hidden = lamps.every((lamp) => lamp.mode === 2);
      colors.hidden = !lamps.some((lamp) => lamp.mode === 1);
      // The server answers a moment later and must not pull the slider out of the hand.
      if (performance.now() - touchedAt > 800) {
        own.value = lamps[0].color;
        bright.valueAsNumber = lamps[0].bright;
      }
    }
    return { box, show };
  }

  const all = createRow(0);
  const rows = new Map();
  panel.append(heading, all.box, empty, list, element('p', 'Neue Lampen übernehmen, was bei „Alle Lampen“ eingestellt ist. WLED-Lampen verbindest du unter 🎛 Controller.'), done);

  function refresh() {
    const { lamps, lampAll } = kit.info;
    if (!lamps || overlay.hidden) {
      return;
    }
    all.show(`Alle Lampen (${lamps.length})`, lamps.length ? lamps : [lampAll]);
    empty.hidden = lamps.length > 0;
    for (const [id, { box }] of rows) {
      if (!lamps.some((lamp) => lamp.id === id)) {
        box.remove();
        rows.delete(id);
      }
    }
    for (const lamp of lamps) {
      if (!rows.has(lamp.id)) {
        rows.set(lamp.id, createRow(lamp.id));
        list.append(rows.get(lamp.id).box);
      }
      rows.get(lamp.id).show(`${lamp.n}. ${lamp.name}`, [lamp]);
    }
  }

  const close = () => {
    overlay.hidden = true;
  };
  done.addEventListener('click', close);
  overlay.addEventListener('click', (event) => {
    if (event.target === overlay) {
      close();
    }
  });
  addEventListener('keydown', (event) => {
    if (event.code === 'Escape') {
      close();
    }
  });
  // Sliders keep their real position when somebody else, or a second window, changes it.
  setInterval(refresh, 1000);

  return {
    allowed: () => !kit.touch && Boolean(kit.info.players.find(({ id }) => id === kit.myId)?.host),
    open() {
      overlay.hidden = false;
      refresh();
    },
    refresh,
  };
}
