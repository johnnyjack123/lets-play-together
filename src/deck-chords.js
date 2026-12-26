/**
 * Which chord the DJ game plays at a step. The mixer and the chord display share it, so they always agree.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {{SONGS: any[], BAR: number}} recipes - Built-in songs and steps per bar.
 * @returns {any} Pure functions.
 */
export function deckHarmony({ SONGS, BAR }) {
  function songStep(deck, step) {
    const from = deck.roll && step >= deck.roll.at ? deck.roll.at : null;
    if (from === null) {
      return step - deck.start;
    }
    // The longer the button is held, the shorter the loop.
    const since = step - from;
    const length = since < BAR ? 4 : since < BAR * 2 ? 2 : 1;
    return from + (since % length) - deck.start;
  }

  /** What a deck does at a step, including the change that is planned for the next bar. */
  const planned = (deck, step) => (deck.next && step >= deck.next.at ? { ...deck.next, roll: null } : deck);

  /** Chord of a bar of an own file. Goes by the time in the file, so it still fits after the first beat has been corrected. */
  function heardChord(own, bar) {
    const middle = own.beat + ((bar + 0.5) * 240) / own.bpm;
    const index = Math.floor(((middle - own.first) * own.bpm) / 240);
    const code = own.chords.charCodeAt(Math.max(0, Math.min(own.chords.length - 1, index))) - 65;
    return [code >> 1, code & 1 ? 'm' : 'M'];
  }

  /**
   * Key and chord that everything follows, taken from the leading deck. `deck` is the deck they come from (-1 for none),
   * `bar` the place in the four chords of the song (-1 if only the key is known). Own files also have `list`, the four
   * chords around this bar.
   */
  function harmony(state, step) {
    for (const d of [state.lead, 1 - state.lead]) {
      const deck = planned(state.decks[d], step);
      if (deck.on) {
        const song = SONGS[deck.song];
        if (song) {
          const bar = ((Math.floor(songStep(deck, step) / BAR / (state.pace ?? 1)) % 4) + 4) % 4;
          return { root: song.root, chord: song.chords[bar], deck: d, bar };
        }
        const own = state.crate.find(({ id }) => id === deck.song);
        if (own) {
          // Changing the tempo of a file changes its key as well.
          const root = own.root + 12 * Math.log2(state.bpm / own.bpm);
          const key = { root: root > 6 ? root - 12 : root, deck: d };
          if (!own.chords) {
            return { ...key, chord: [0, 'm'], bar: -1 };
          }
          const bars = own.steps / BAR;
          const bar = ((Math.floor(songStep(deck, step) / BAR) % bars) + bars) % bars;
          const list = [0, 1, 2, 3].map((i) => heardChord(own, bar - (bar % 4) + i));
          return { ...key, chord: list[bar % 4], bar: bar % 4, list };
        }
      }
    }
    return { root: SONGS[0].root, chord: [0, 'm'], deck: -1, bar: -1 };
  }

  /** A chord as the music theory of KRACHKAPELLE knows it: root in semitones above C and kind (0 major, 1 minor). */
  const chordOf = (root, [offset, quality]) => ({ d: (((Math.round(root) + offset + 9) % 12) + 12) % 12, q: quality === 'M' ? 0 : 1 });

  return { songStep, planned, harmony, chordOf };
}

/**
 * Display of the chords of the running record, with grips for real instruments and a bar that counts the beats.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {any} kit - Shared browser toolkit.
 * @param {any} tools - Result of `bandTools`.
 * @param {any} grips - Result of `bandGrips`.
 * @param {any} follow - Result of `deckHarmony`.
 * @param {any} sheet - Result of `drumNotes`.
 * @param {{SONGS: any[], SECTIONS: any[], SECTION: number, BAR: number}} recipes - Built-in songs and their structure.
 * @param {() => number[]} stemsOf - Which parts of the two decks are switched on.
 * @returns {{draw: (now: number) => void, toggle: () => void, shown: () => boolean}} Controls of the display.
 */
export function createChords(kit, tools, grips, follow, sheet, { SONGS, SECTIONS, SECTION, BAR }, stemsOf) {
  const { element, store } = kit;
  const { INSTRUMENTS, gripOf, gripText, gripPicture } = grips;
  const [state, ...saved] = (store.get('localStorage', 'rs-deck-chords') || 'off ukulele').split(' ');
  let open = state === 'on';
  const DRUMS = 'drums';
  const wanted = new Set(saved.filter((name) => name === DRUMS || Object.hasOwn(INSTRUMENTS, name)));
  const mod = (value, size) => ((value % size) + size) % size;
  const text = (node, value) => {
    if (node.textContent !== value) {
      node.textContent = value;
    }
  };
  const add = (parent, tag, content = '', className = '') => {
    const node = element(tag, content);
    node.className = className;
    parent.append(node);
    return node;
  };

  const box = document.createElement('section');
  box.id = 'chordBox';
  const head = add(box, 'div', '', 'chordHead');
  const title = add(head, 'b');
  const pace = add(head, 'button');
  pace.title = 'Wie lange jeder Akkord dauert, gilt für alle';
  pace.addEventListener('click', () => {
    kit.send({ t: 'pace', n: kit.info.pace === 2 ? 1 : 2 });
    pace.blur();
  });
  const close = add(head, 'button', '✕');
  close.ariaLabel = 'Akkorde ausblenden';
  const names = add(box, 'div', '', 'chordRow');
  add(names, 'span');
  const tiles = [0, 1, 2, 3].map(() => add(names, 'b', '', 'chordTile'));
  const rows = Object.entries(INSTRUMENTS).map(([name, [icon, label]]) => {
    const row = add(box, 'div', '', 'chordRow');
    add(row, 'span', icon).title = label;
    const cells = [0, 1, 2, 3].map(() => {
      const cell = add(row, 'figure');
      add(cell, 'div');
      add(cell, 'small');
      return cell;
    });
    return { name, row, cells };
  });
  const drumBox = add(box, 'div', '', 'drumBox');
  const drumPicture = add(drumBox, 'div');
  const cursor = add(drumBox, 'i');
  const drumText = add(drumBox, 'small');
  /** Drums of a song as voices for the sheet music. */
  const drumsOf = ({ drums }) => Object.fromEntries(Object.entries({ k: 'kick', s: 'snare', c: 'clap', h: 'hat', o: 'open', p: 'bell' })
    .filter(([key]) => drums[key]).map(([key, voice]) => [voice, Array.from({ length: BAR }, (_, i) => ({ x: 1, o: 0.5 })[drums[key][i % drums[key].length]] ?? 0)]));
  const beat = add(box, 'div', '', 'chordBeat');
  const current = add(beat, 'b');
  const track = add(beat, 'div');
  const fill = add(track, 'i');
  const beats = [1, 2, 3, 4, 1, 2, 3, 4].map((n) => add(track, 'span', String(n)));
  const coming = add(beat, 'span');
  const chips = add(box, 'div', '', 'chordChips');
  const buttons = [...Object.entries(INSTRUMENTS), [DRUMS, ['🥁', 'Schlagzeug']]].map(([name, [icon, label]]) => {
    const node = add(chips, 'button', `${icon} ${label}`);
    node.addEventListener('click', () => {
      if (!wanted.delete(name)) {
        wanted.add(name);
      }
      node.blur();
      update();
    });
    return [name, node];
  });
  kit.$('game').append(box);

  const opener = element('button', kit.touch ? '🎼' : '🎼 Akkorde');
  opener.className = 'tool';
  opener.id = 'chordButton';
  opener.ariaLabel = 'Akkorde anzeigen';
  kit.$('hud').append(opener);

  let drawn = '';
  function update() {
    box.hidden = !open;
    opener.setAttribute('aria-pressed', open);
    buttons.forEach(([name, node]) => node.setAttribute('aria-pressed', wanted.has(name)));
    rows.forEach(({ name, row }) => {
      row.hidden = !wanted.has(name);
    });
    drumBox.hidden = !wanted.has(DRUMS);
    box.classList.toggle('drums', wanted.has(DRUMS));
    box.style.setProperty('--grip', `${[92, 92, 78, 62, 62][wanted.size]}px`);
    drawn = '';
    store.set('localStorage', 'rs-deck-chords', [open ? 'on' : 'off', ...wanted].join(' '));
  }
  function toggle() {
    open = !open;
    update();
  }
  for (const node of [opener, close]) {
    node.addEventListener('click', () => {
      toggle();
      node.blur();
    });
  }
  update();

  /** Shows what sounds at this moment. */
  function draw(now) {
    if (!open) {
      return;
    }
    const step = Math.floor(now);
    const { info } = kit;
    const here = follow.harmony(info, step);
    const deck = here.deck < 0 ? null : follow.planned(info.decks[here.deck], step);
    const song = deck && SONGS[deck.song];
    // The chords of a file are as long as they are, only the built-in songs can stretch theirs.
    const slow = (!deck || song) && info.pace === 2;
    const length = slow ? BAR * 2 : BAR;
    text(pace, slow ? 'je 2 Takte' : 'je 1 Takt');
    const list = song ? song.chords.map((chord) => follow.chordOf(here.root, chord)) : deck ? (here.list ?? [here.chord]).map((chord) => follow.chordOf(here.root, chord)) : [];
    const key = JSON.stringify([here.deck, deck?.song, list]);
    if (key !== drawn) {
      drawn = key;
      const own = deck && !song ? info.crate.find(({ id }) => id === deck.song) : null;
      text(title, song ? `Deck ${'AB'[here.deck]}: ${song.name}` : own ? `Deck ${'AB'[here.deck]}: eigene Datei, ${here.list ? 'Akkorde nach Gehör' : 'nur die Tonart ist bekannt'}` : 'Gerade läuft keine Platte');
      tiles.forEach((tile, i) => {
        tile.hidden = !list[i];
        text(tile, list[i] ? tools.chordName({ d: list[i].d, q: list[i].q }, 0) : '');
      });
      rows.forEach(({ name, cells }) => cells.forEach((cell, i) => {
        cell.hidden = !list[i];
        if (list[i]) {
          const grip = gripOf(name, list[i].d, list[i].q);
          cell.firstChild.innerHTML = gripPicture(name, grip);
          text(cell.lastChild, gripText(grip));
        }
      }));
      drumPicture.innerHTML = song ? sheet.picture(drumsOf(song)) : '';
    }
    const playing = here.bar < 0 ? 0 : here.bar;
    const into = deck ? mod((song || here.list ? follow.songStep(deck, step) : step) + now - step, length) : 0;
    for (const nodes of [tiles, ...rows.map(({ cells }) => cells)]) {
      nodes.forEach((node, i) => node.classList.toggle('now', Boolean(deck) && i === playing));
    }
    box.style.setProperty('--p', (into / length).toFixed(3));
    beats.forEach((node, i) => {
      node.hidden = i >= length / 4;
      node.classList.toggle('on', i === Math.floor(into / 4));
    });
    if (song) {
      const section = SECTIONS[Math.floor(mod(follow.songStep(deck, step), SECTION * SECTIONS.length) / SECTION)];
      const playing = Boolean(section.mask & 1 && stemsOf()[here.deck] & 1);
      cursor.style.left = `${sheet.placeOf(into % BAR) * 100}%`;
      cursor.hidden = !playing;
      drumBox.classList.toggle('rests', !playing);
      text(drumText, playing ? sheet.legend(drumsOf(song)) : 'Das Schlagzeug hat gerade Pause');
    } else {
      cursor.hidden = true;
      text(drumText, 'Schlagzeugnoten gibt es nur für die eingebauten Songs');
    }
    fill.hidden = !deck;
    const nameAt = ({ root, chord }) => tools.chordName(follow.chordOf(root, chord), 0);
    text(current, deck ? nameAt(here) : '–');
    // A record that comes in earlier brings its chord with it.
    const change = Math.floor(now - into + length + 0.5);
    const planned = info.decks.flatMap(({ next }) => (next && next.at > step ? [next.at] : []));
    const after = follow.harmony(info, Math.min(change, ...planned));
    text(coming, after.deck < 0 ? '' : `→ ${nameAt(after)}`);
  }

  return { draw, toggle, shown: () => open };
}
