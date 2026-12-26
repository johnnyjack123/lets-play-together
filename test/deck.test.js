import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bandTools } from '../src/band-tools.js';
import { deckHarmony } from '../src/deck-chords.js';
import { listenTo } from '../src/deck-ears.js';
import { gearTools } from '../src/deck-gear.js';
import { deckLights } from '../src/deck-lights.js';
import { lightLooks } from '../src/deck-looks.js';
import { drumNotes } from '../src/drum-notes.js';
import { DeckGame } from '../src/deck-game.js';
import { BAR, SECTION, SECTIONS, SONGS } from '../src/deck-songs.js';

/** A game with its own clock; `run` lets it play for some seconds. */
function party(saved = null) {
  const time = { now: 1000 };
  const game = new DeckGame(saved, Math.random, () => time.now);
  const events = [];
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      time.now += 1000 / 60;
      game.step(1 / 60);
      if (i % 2 === 0) {
        const snapshot = game.snapshot();
        events.push(...snapshot.e);
        assert.ok(snapshot.hype >= 0 && snapshot.hype <= 1 && snapshot.guests >= 0);
      }
    }
  };
  return { game, run, events, time };
}

test('deck: all songs are complete and stay in their key', () => {
  for (const song of SONGS) {
    assert.ok(song.bpm >= 84 && song.bpm <= 152 && song.mix.length === 3 && song.chords.length === 4, song.name);
    for (const pattern of [...Object.values(song.drums), song.stab[1]]) {
      assert.match(pattern, /^[xo.-]{16}$/, song.name);
    }
    for (const [text, lengths] of [[song.bass[1], [16]], [song.lead[1], [32, 64]]]) {
      const words = text.split(' ');
      assert.ok(lengths.includes(words.length), `${song.name}: ${words.length}`);
      for (const word of words) {
        assert.match(word, /^(\.|-|-?\d+)$/);
      }
    }
    for (const word of song.lead[1].split(' ').filter((entry) => /\d/.test(entry))) {
      assert.ok([0, 2, 3, 5, 7, 8, 10].includes(((Number(word) % 12) + 12) % 12), `${song.name}: ${word}`);
    }
  }
});

test('deck: changes wait for the bar line, blending moves the lead, a build-up ends in the drop', () => {
  const { game, run, events } = party();
  const { id } = game.addPlayer('Anna', { token: 'a' });
  run(1);
  game.receive(id, { t: 'deck', d: 1, act: 'play' });
  assert.equal(game.decks[1].on, false);
  assert.equal(game.decks[1].next.at % BAR, 0);
  run(3);
  assert.deepEqual([game.decks[1].on, game.decks[1].next, game.lead], [true, null, 0]);
  // Jumping over is not a transition, moving the fader is.
  for (const v of [-0.4, 0.4, 0.9]) {
    game.receive(id, { t: 'cross', v });
    run(0.1);
  }
  assert.equal(game.lead, 1);
  assert.equal(game.tally.list(game.players.values())[0].run[1], 1);

  // Tapping is not a build-up, holding for two bars is.
  game.receive(id, { t: 'rise', on: true });
  run(0.2);
  game.receive(id, { t: 'rise', on: false });
  assert.deepEqual([game.rise, game.drop], [null, null]);
  game.receive(id, { t: 'rise', on: true });
  run(4);
  game.receive(id, { t: 'rise', on: false });
  const { at } = game.drop;
  assert.equal(at % BAR, 0);
  run(3);
  assert.ok(events.some(([type]) => type === 'drop'));
  const section = (at - game.decks[1].start) / SECTION;
  assert.equal(SECTIONS[section].kind, 'drop', 'the leading song is in its best part');

  // Changing the tempo does not make the music jump.
  const before = game.position();
  game.receive(id, { t: 'tempo', v: 1 });
  assert.ok(Math.abs(game.position() - before) < 1e-6);

  const { start } = game.decks[0];
  game.receive(id, { t: 'roll', d: 0, on: true });
  run(1);
  assert.equal(game.decks[0].roll.at % 4, 0);
  game.removePlayer(id);
  assert.equal(game.decks[0].roll, null, 'leaving releases the loop');
  assert.equal(game.decks[0].start, start);
});

test('deck: melodies are recorded in time, stay, and survive a restart', () => {
  const { game, run, events } = party();
  const { id } = game.addPlayer('Anna', { token: 'a' });
  game.receive(id, { t: 'rec' });
  const { from, to } = game.players.get(id).rec;
  while (game.position() < from + 4.2) {
    run(1 / 60);
  }
  game.receive(id, { t: 'note', n: 3, k: 1, on: true, s: from + 4.2 });
  run(0.4);
  game.receive(id, { t: 'note', n: 3, k: 1, on: false });
  assert.deepEqual(game.loop.map(([step, n, k]) => [step, n, k]), [[(from + 4) % 32, 3, 1]]);
  assert.ok(game.loop[0][3] >= 2 && game.loop[0][3] <= 5);
  while (game.position() < to + 1) {
    run(0.1);
  }
  game.receive(id, { t: 'note', n: 4, k: 1, on: true });
  assert.equal(game.loop.length, 1, 'the recording has ended');
  run(0.1);
  assert.equal(events.filter(([type]) => type === 'note').length, 3);
  game.guests = 321;
  const copy = new DeckGame(JSON.parse(JSON.stringify(game.save())));
  assert.deepEqual([copy.guests, copy.loop], [321, game.loop]);
  assert.deepEqual(new DeckGame({ guests: 'x', loop: [[1, 99, 0, 1], 'a', [1, 2, 3]], tally: 5 }).loop, []);
});

test('deck: own files are checked, limited and never taken off a deck', () => {
  const { game, run } = party();
  const { id } = game.addPlayer('Anna', { token: 'a' });
  const song = { t: 'own', name: ' Mein\u0000 Lied ', bpm: 123.4, beat: 0.3, root: 4, seconds: 200 };
  const ids = [1, 2, 3, 4].map((n) => game.addFile(Buffer.alloc(n)));
  game.receive(id, { ...song, id: 5 });
  game.receive(id, { ...song, id: ids[0], bpm: 9999 });
  assert.equal(game.crate.length, 0);
  ids.forEach((file) => game.receive(id, { ...song, id: file }));
  assert.equal(game.crate.length, 4);
  assert.equal(game.crate[0].name, 'Mein Lied');
  assert.equal(game.crate[0].steps % BAR, 0);
  game.receive(id, { t: 'deck', d: 1, act: 'load', song: ids[0] });
  run(3);
  const next = game.addFile(Buffer.alloc(9));
  assert.ok(game.files.has(ids[0]) && !game.files.has(ids[1]) && game.files.has(next));
  assert.deepEqual([game.crate[0].chords, game.crate[0].first], ['', 0.3], 'nothing heard');
  game.receive(id, { t: 'tune', id: ids[0], v: -1 });
  assert.ok(game.crate[0].beat >= 0);
  for (const [chords, kept] of [['BGK', 'BGK'], ['b', ''], ['BZ', ''], [['B'], ''], ['B'.repeat(1201), '']]) {
    const file = game.addFile(Buffer.alloc(3));
    game.receive(id, { ...song, id: file, chords, first: 0.5 });
    const own = game.crate.find((entry) => entry.id === file);
    assert.deepEqual([own.chords, own.first], [kept, 0.5]);
  }
});

test('deck: hostile input does no harm', () => {
  const { game, run } = party({ guests: 50 });
  const people = ['Anna', 'Ben'].map((name) => game.addPlayer(name, { token: name }).id);
  const wild = [undefined, null, NaN, Infinity, -1, 0, 0.5, 1, 2, 1e9, 'x', {}, [], true];
  const kinds = ['note', 'cross', 'filter', 'stem', 'deck', 'roll', 'rise', 'echo', 'tempo', 'rec', 'wipe', 'own', 'tune', 'pad', 'scratch', '__proto__'];
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  for (let i = 0; i < 6000; i++) {
    game.receive(pick(people), { t: pick(kinds), d: pick(wild), n: pick(wild), k: pick(wild), v: pick(wild), on: pick(wild), s: pick(wild), song: pick(wild), id: pick(wild), act: pick(['play', 'jump', 'load', 'x']) });
    run(1 / 30);
    assert.ok(Number.isFinite(game.position()) && game.bpm >= 84 && game.bpm <= 152 && Math.abs(game.cross) <= 1);
    assert.ok(game.decks.every(({ song, start }) => SONGS[song] && Number.isInteger(start)));
  }
  assert.ok(game.loop.length <= 96);
  assert.ok(JSON.stringify(game.info()).length < 6000);
});

test('deck: people who play around fulfil most wishes and fill the roof', () => {
  const { game, run } = party();
  const people = ['Anna', 'Ben'].map((name) => game.addPlayer(name, { token: name }).id);
  const roll = (count) => Math.floor(Math.random() * count);
  const done = new Set();
  let before = null;
  const held = [];
  for (let i = 0; i < 40 * 60 * 4; i++) {
    const id = people[roll(2)];
    const d = roll(2);
    const play = (message) => game.receive(id, message);
    [
      () => play({ t: 'cross', v: Math.random() * 2 - 1 }), () => play({ t: 'cross', v: 0 }), () => play({ t: 'filter', d, v: [0, 0, 0, -1][roll(4)] }), () => play({ t: 'stem', d, n: 1 << roll(4) }),
      () => play({ t: 'deck', d, act: 'load', song: roll(SONGS.length) }), () => (game.decks[d].on ? 0 : play({ t: 'deck', d, act: 'play' })), () => play({ t: 'tempo', v: roll(2) * 2 - 1 }),
      () => play({ t: 'roll', d, on: true }), () => play({ t: 'roll', d, on: false }), () => play({ t: 'pad', n: 0 }), () => play({ t: 'scratch', d, v: 0.5 }), () => (game.players.get(id).rec ? 0 : play({ t: 'rec' })),
      () => (game.rise ? 0 : play({ t: 'rise', on: true })), ...Array(4).fill(() => {
        const note = { t: 'note', n: roll(20), k: roll(6) };
        play({ ...note, on: true });
        held.push([id, note]);
      }),
    ][roll(17)]();
    if (game.rise && game.position() - game.rise.start > 20 + roll(60)) {
      game.receive(game.rise.by, { t: 'rise', on: false });
    }
    if (held.length > 3) {
      const [who, note] = held.shift();
      game.receive(who, { ...note, on: false });
    }
    before = game.wish;
    run(0.25);
    if (before && !game.wish && before.left > 0) {
      done.add(before.text);
    }
  }
  if (process.env.SHOW) {
    console.log(done, game.guests, game.level());
  }
  assert.ok(done.size >= 14, `only ${done.size}: ${[...done].join(', ')}`);
  assert.ok(game.guests > 200, `${game.guests} guests`);
  const [anna] = game.tally.list(game.players.values());
  assert.ok(anna.run.every((value) => value > 0), JSON.stringify(anna.run));
});

test('deck: tempo, beat and key of a file are recognized', () => {
  const rate = 22050;
  for (const [bpm, first, root] of [[124, 0.21, 3], [98.5, 0.4, 7]]) {
    const samples = new Float32Array(rate * 40);
    const beat = 60 / bpm;
    for (let n = 0; first + n * beat < 39; n++) {
      const start = Math.floor((first + n * beat) * rate);
      const bar = Math.floor(n / 4);
      for (let i = 0; i < beat * rate; i++) {
        const t = i / rate;
        const chord = [0, 3, 7].map((step) => 220 * 2 ** ((root + step + (bar % 2 ? -4 + (step === 3 ? 1 : 0) : 0)) / 12));
        const deep = 55 * 2 ** ((root + (bar % 2 ? -4 : 0)) / 12);
        samples[start + i] += Math.sin(2 * Math.PI * 55 * t) * Math.exp(-t * 18) * 0.8
          + 0.12 * Math.sin(2 * Math.PI * deep * t) + chord.reduce((sum, f) => sum + 0.06 * Math.sin(2 * Math.PI * f * t), 0);
      }
    }
    const heard = listenTo(samples, rate);
    assert.ok(Math.abs(heard.bpm - bpm) < 0.1, `${heard.bpm} instead of ${bpm}`);
    assert.equal(heard.root, root);
    // Every second bar has the major chord eight semitones up. The end of the piece is silent.
    assert.match(heard.chords.slice(0, 8), /^(BQ){4}$|^(QB){4}$/, heard.chords);
    const off = (((heard.beat - first) % beat) + beat) % beat;
    assert.ok(Math.min(off, beat - off) < 0.02, `beat is off by ${off}`);
  }
});

test('deck: chords of own files follow the file, not the grid of the game', () => {
  const { harmony } = deckHarmony({ SONGS, BAR });
  const idle = { song: 0, on: false, start: 0, next: null, roll: null };
  // Minor chord on the root, then major chords 5, 8 and 10 semitones above, then the same but starting with 3.
  const own = { id: 50, bpm: 120, root: 3, beat: 0.5, first: 0.5, steps: 8 * BAR, chords: 'BKQUGKQU' };
  const state = { lead: 0, bpm: 120, pace: 2, crate: [own], decks: [{ ...idle, song: 50, on: true, start: 16 }, idle] };
  const chordAt = (bar) => harmony(state, 16 + bar * BAR + 3).chord;
  assert.deepEqual([0, 1, 2, 3, 4, 8].map(chordAt), [[0, 'm'], [5, 'M'], [8, 'M'], [10, 'M'], [3, 'M'], [0, 'm']]);
  assert.deepEqual(harmony(state, 16 + 5 * BAR).list[0], [3, 'M'], 'the display shows four bars at a time');
  assert.equal(harmony(state, 16 + 5 * BAR).bar, 1);
  // Two beats later the bars of the player lie across those that were heard. A whole bar later everything moves on by one.
  own.beat = 0.9;
  assert.deepEqual(chordAt(0), [0, 'm']);
  own.beat = 2.5;
  assert.deepEqual([0, 1].map(chordAt), [[5, 'M'], [8, 'M']]);
  own.chords = '';
  assert.deepEqual([harmony(state, 16).bar, harmony(state, 16).chord], [-1, [0, 'm']]);
});

test('deck: knobs of an Arduino in the format of deej', () => {
  const gear = gearTools();
  assert.deepEqual(gear.parseLine('0|240|1023'), [0, 240, 1023]);
  assert.deepEqual(gear.parseLine('5000'), [1023]);
  for (const bad of ['', '|', '1||2', '1|2|', 'Slider #1: 3 mV', '-4|3', '12345', '1|2'.repeat(40)]) {
    assert.equal(gear.parseLine(bad), null, bad);
  }
  const read = gear.lineReader();
  assert.deepEqual(read('23|40'), []);
  assert.deepEqual(read('0\r\n1|2|3\r\n4|'), ['1|2|3']);
  assert.deepEqual(read('5|6\r'), []);
  assert.deepEqual(read('\n7|8|9\n'), ['4|5|6', '7|8|9']);

  assert.deepEqual([0, 0.52, 1].map((value) => Math.round(gear.centered(value) * 1000) / 1000), [-1, 0, 1]);
});

test('deck: Stream Deck pictures, keys and settings', () => {
  const gear = gearTools();
  const picture = Uint8Array.from({ length: 2500 }, (_, i) => i % 251);
  const packets = gear.imagePackets(7, picture);
  assert.deepEqual(packets.map((packet) => [packet.length, ...packet.subarray(0, 7)]), [
    [1023, 7, 7, 0, 0xf8, 3, 0, 0], [1023, 7, 7, 0, 0xf8, 3, 1, 0], [1023, 7, 7, 1, 0xd4, 1, 2, 0],
  ]);
  assert.deepEqual(Buffer.concat(packets.map((packet) => packet.subarray(7))).subarray(0, 2500), Buffer.from(picture));

  const report = new Uint8Array(511);
  report.set([0, 15, 0]);
  report[3 + 4] = 1;
  assert.deepEqual(gear.readKeys(report).flatMap((on, i) => (on ? [i] : [])), [4]);
  assert.equal(gear.readKeys(new Uint8Array(4)), null);

  const known = [...gear.PAGES.flat(), 'none'];
  assert.ok(gear.PAGES.every((page) => page.length === 15 && page.includes('page')));
  assert.equal(new Set(gear.PAGES.flat()).size, 29, 'nothing twice except the page key');
  const plain = gear.readSettings('', known);
  assert.deepEqual(plain.pots.slice(0, 4).map(({ role }) => role), ['scratch', 'filter', 'cross', 'none']);
  for (const broken of ['{', 'null', '[]', '{"pots":3,"pages":[["nope",1]],"port":"x"}', '{"pots":[{"role":"constructor"}]}']) {
    assert.deepEqual(gear.readSettings(broken, known), plain);
  }
  const own = structuredClone(plain);
  own.pots[0] = { role: 'cross', flip: true, calm: 'calm' };
  own.pages[0][0] = 'none';
  assert.deepEqual(gear.readSettings(JSON.stringify(own), known), own);
});

test('deck: noisy knobs stay calm and still follow the hand', () => {
  const gear = gearTools();
  let seed = 7;
  const random = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const clamp = (value) => Math.min(1023, Math.max(0, Math.round(value)));
  /** Reading with trembling, hum and single outliers. */
  const noisy = (value, amount, n) => clamp(value + (random() + random() - 1) * amount + Math.sin(n * 1.7) * amount * 0.4 + (n % 97 === 50 ? (random() - 0.5) * 400 : 0));
  for (const floor of [8, 20]) {
    for (const [amount, calm] of [[0, 'normal'], [4, 'normal'], [12, 'normal'], [25, 'calm']]) {
      const label = `noise ${amount}, floor ${floor}`;
      const read = gear.knob(floor, gear.CALM[calm][1]);
      let n = 0;
      const feed = (value) => read(noisy(value, amount, n++));
      let idle = 0;
      for (let i = 0; i < 6000; i++) {
        idle += feed(500) ? 1 : 0;
      }
      assert.equal(idle, 0, `${label}: quiet at rest`);
      let last = null;
      const turn = (from, to, count) => {
        let sum = 0;
        for (let i = 1; i <= count; i++) {
          const result = feed(from + ((to - from) * i) / count);
          sum += result?.move ?? 0;
          last = result ?? last;
        }
        return sum;
      };
      // A calm setting needs a longer way before it reacts.
      const share = calm === 'normal' ? 1 : 0.4;
      assert.ok(turn(500, 900, 25) > 0.25 * share, `${label}: turning up counts`);
      assert.ok(turn(900, 300, 25) < -0.4 * share, `${label}: and back`);
      turn(300, 1023, 30);
      turn(1023, 1023, 30);
      assert.equal(last.value, 1, `${label}: reaches the upper end`);
      turn(1023, 0, 30);
      turn(0, 0, 30);
      assert.equal(last.value, 0, `${label}: reaches the lower end`);
      // Scratching for a long time must not count as noise.
      let strokes = 0;
      for (let i = 0; i < 60; i++) {
        strokes += Math.abs(turn(400, 650, 12)) + Math.abs(turn(650, 400, 12));
      }
      assert.ok(strokes > 60 * 0.2 * share, `${label}: ${strokes}`);
    }
  }
});

test('deck: chords follow the leading record, and the tempo can be set directly', () => {
  const { game } = party();
  const { id } = game.addPlayer('A');
  for (const [bpm, result] of [[120, 120], [99.6, 100], [1000, 152], [-5, 84]]) {
    game.receive(id, { t: 'tempo', bpm });
    assert.equal(game.bpm, result);
  }
  for (const bpm of [NaN, Infinity, '120', null, {}]) {
    game.receive(id, { t: 'tempo', bpm });
    assert.equal(game.bpm, 84);
  }
  const tools = bandTools();
  const { harmony, chordOf } = deckHarmony({ SONGS, BAR });
  const deck = (song, on, more = {}) => ({ song, on, start: 0, next: null, roll: null, ...more });
  const state = { lead: 0, bpm: 120, crate: [{ id: 50, bpm: 120, root: 3 }], decks: [deck(0, true), deck(5, true)] };
  const nameAt = (step) => {
    const { root, chord } = harmony(state, step);
    return tools.chordName(chordOf(root, chord), 0);
  };
  // Balkonien is in A minor: F, G, Am, Am.
  assert.deepEqual([0, 15, 16, 32, 48, 64, -16].map(nameAt), ['F', 'F', 'G', 'Am', 'Am', 'F', 'Am']);
  // With two bars per chord the same chords take twice as long.
  state.pace = 2;
  assert.deepEqual([0, 16, 32, 63, 64, 96, 128].map(nameAt), ['F', 'F', 'G', 'G', 'Am', 'Am', 'F']);
  delete state.pace;
  for (const [n, pace] of [[2, 2], [3, 2], ['1', 2], [1, 1], [2, 2]]) {
    game.receive(id, { t: 'pace', n });
    assert.equal(game.info().pace, pace);
  }
  assert.equal(new DeckGame(game.save()).pace, 2, 'survives a restart');
  assert.equal(new DeckGame({ pace: 7 }).pace, 1);
  state.lead = 1;
  assert.deepEqual([0, 16, 32, 48].map(nameAt), ['F#m', 'D', 'A', 'E']);
  // A record that comes in at the next bar already counts there, one that has stopped does not.
  state.decks[1].next = { song: 0, on: true, start: 16, at: 16 };
  assert.deepEqual([15, 16, 32].map(nameAt), ['F#m', 'F', 'G']);
  state.decks[1] = deck(5, false);
  assert.equal(harmony(state, 0).deck, 0);
  state.decks[0] = deck(50, true);
  assert.deepEqual([nameAt(0), harmony(state, 0).bar], ['Cm', -1]);
  state.decks[0].on = false;
  assert.equal(harmony(state, 0).deck, -1);
});

test('drum notes: every beat is filled, and every song can be drawn', () => {
  const { splitBeat, picture, legend, placeOf } = drumNotes();
  for (let mask = 0; mask < 16; mask++) {
    const hits = [0, 1, 2, 3].filter((at) => mask & (1 << at));
    const { rest, notes } = splitBeat(hits);
    assert.equal(rest + notes.reduce((sum, { length }) => sum + length, 0), 4, `beat ${mask}`);
    assert.deepEqual(notes.map(({ at }) => at), hits);
  }
  const voices = ['kick', 'snare', 'clap', 'hat', 'open', 'tom', 'bell', 'shaker'];
  for (let n = 0; n < 300; n++) {
    const svg = picture(Object.fromEntries(voices.map((voice) => [voice, Array.from({ length: 16 }, () => [0, 0, 1, 0.5][Math.floor(Math.random() * 4)])])));
    assert.ok(!/NaN|undefined|Infinity/.test(svg));
  }
  const hits = (pattern) => [...pattern].map((mark) => (mark === 'x' ? 1 : 0));
  const rock = { kick: hits('x.......x.......'), snare: hits('....x.......x...'), hat: hits('x.x.x.x.x.x.x.x.') };
  assert.equal(picture(rock).match(/<ellipse/g).length, 4);
  assert.equal(legend(rock), 'Kick, Snare, Hi-Hat');
  assert.ok(placeOf(0) > 0 && placeOf(15) < 1);
});

test('lights: follow drops and never flash too fast', () => {
  const recipes = { SONGS, SECTIONS, SECTION, BAR };
  const { scene, strip } = deckLights(deckHarmony(recipes), recipes);
  const bright = (input) => {
    const bytes = strip(scene(input), 60);
    return bytes.reduce((sum, value) => sum + value, 0) / bytes.length / 255;
  };
  const deck = (song, start = 0) => ({ song, on: true, start, next: null, roll: null });
  for (const [bpm, songs] of [[152, [...SONGS.keys()]], [84, [0]]]) {
    for (const song of songs) {
      // One minute with long and short build-ups, looked at 60 times per second.
      const perFrame = bpm / 15 / 60;
      const levels = [];
      const flashes = [];
      let dropped = { at: -1e9, power: 0 };
      let low = 1;
      let high = 0;
      let rising = true;
      for (let frame = 0; frame < 3600; frame++) {
        const now = frame * perFrame;
        const round = Math.floor(now / 256) * 256;
        const at = round + 192;
        const [from, known] = round % 512 ? [at - 12, at - 2] : [at - 64, at - 12];
        if (now >= at) {
          dropped = { at, power: 1 };
        }
        const info = {
          bpm, lead: 0, pace: 1, crate: [], decks: [deck(song), deck((song + 3) % SONGS.length)],
          rise: now >= from && now < at ? { start: from } : null, drop: now >= known && now < at ? { at, power: 1 } : null,
        };
        const level = bright({ info, now, stems: [15, 15], hype: 1, dropped, marks: [], dark: -1 });
        assert.ok(level >= 0 && level <= 1);
        levels.push([now - round, level]);
        // A flash is a pair of opposing changes of at least a tenth of the full brightness.
        if (rising) {
          high = Math.max(high, level);
          if (high - level >= 0.1) {
            flashes.push(frame);
            rising = false;
            low = level;
          }
        } else {
          low = Math.min(low, level);
          if (level - low >= 0.1) {
            rising = true;
            high = level;
          }
        }
      }
      flashes.forEach((frame, i) => assert.ok(!(flashes[i + 3] - frame < 60), `${SONGS[song].name}, ${bpm} BPM: more than three flashes within a second`));
      const mean = (from, to) => {
        const some = levels.filter(([place]) => place >= from && place < to);
        return some.reduce((sum, [, level]) => sum + level, 0) / some.length;
      };
      assert.ok(mean(190, 192) < 0.03, 'dark before the drop');
      assert.ok(mean(192, 193) > 0.7, 'bright at the drop');
      assert.ok(mean(192, 224) > mean(64, 96) * 1.3, 'the drop stays brighter than usual');
    }
  }
});

test('deck: echo and saw follow the loudest player and stop when they leave', () => {
  const game = new DeckGame();
  const { id } = game.addPlayer('Eins');
  const other = game.addPlayer('Zwei').id;
  const levels = () => game.snapshot().m.slice(5);
  assert.deepEqual(levels(), [0, 0]);
  game.receive(id, { t: 'echo', v: 0.4 });
  game.receive(id, { t: 'saw', v: 0.7 });
  assert.deepEqual(levels(), [0.4, 0.7]);
  game.receive(other, { t: 'echo', on: true });
  assert.deepEqual(levels(), [1, 0.7]);
  game.receive(other, { t: 'echo', on: false });
  assert.deepEqual(levels(), [0.4, 0.7]);
  for (const v of ['1', null, Number.NaN, Infinity]) {
    game.receive(id, { t: 'saw', v });
  }
  assert.deepEqual(levels(), [0.4, 0.7]);
  game.receive(other, { t: 'saw', v: 9 });
  game.receive(other, { t: 'echo', v: -3 });
  assert.deepEqual(levels(), [0.4, 1]);
  game.removePlayer(other);
  game.removePlayer(id);
  assert.deepEqual(levels(), [0, 0]);
});

test('deck: lamps are no players, and only the host controls them', () => {
  const game = new DeckGame();
  const host = game.addPlayer('Chef', { host: true }).id;
  const guest = game.addPlayer('Gast').id;
  const [a, b] = [game.addLamp('key-a', 'Handy\u0000 eins'), game.addLamp('key-b', '')];
  const lamps = () => game.info().lamps;
  assert.equal(game.players.size, 2);
  assert.deepEqual(lamps().map(({ n, name, mode }) => [n, name, mode]), [[1, 'Handy eins', 0], [2, 'Lampe', 0]]);
  assert.ok(!JSON.stringify(game.info()).includes('key-a'), 'keys stay on the server');

  game.receive(guest, { t: 'lamps', id: 0, mode: 1 });
  assert.deepEqual(lamps().map(({ mode }) => mode), [0, 0], 'guests change nothing');
  game.receive(host, { t: 'lamps', id: 0, mode: 1, color: '#00FF00', bright: 0.5 });
  game.receive(host, { t: 'lamps', id: b, color: '#ff0000' });
  game.receive(host, { t: 'lamps', id: b, find: true });
  assert.deepEqual(lamps().map(({ mode, color, bright, find }) => [mode, color, bright, find]), [[1, '#00ff00', 0.5, 0], [1, '#ff0000', 0.5, 1]]);

  const before = JSON.stringify(game.info());
  for (const wrong of [{ id: 99, mode: 2 }, { mode: 2 }, { id: 0, mode: 3 }, { id: 0, mode: '1' }, { id: a, color: 'red' }, { id: a, color: '#00ff00;' }, { id: a, bright: '1' }, { id: a, bright: Number.NaN }]) {
    game.receive(host, { t: 'lamps', ...wrong });
  }
  assert.equal(JSON.stringify(game.info()), before);
  game.receive(host, { t: 'lamps', id: a, bright: -5 });
  assert.equal(lamps()[0].bright, 0.05, 'never invisible by accident');

  // A lost connection keeps number and look; new lamps take what is set for all.
  game.removeLamp(b);
  assert.equal(game.addLamp('key-c', 'Neu') > 0, true);
  assert.deepEqual([lamps()[1].n, lamps()[1].color], [2, '#00ff00']);
  game.addLamp('key-b', 'Zurück');
  assert.deepEqual([lamps()[2].n, lamps()[2].color], [3, '#ff0000']);
  for (let i = 0; i < 40; i++) {
    game.addLamp({}, null);
  }
  assert.equal(lamps().length, 32);
  assert.equal(game.addLamp('voll', 'x'), 0);
  lamps().forEach(({ id }) => game.removeLamp(id));
  game.removeLamp(0);
  assert.equal(lamps().length, 0);
});

test('deck: drums can be played and recorded like the other instruments', () => {
  const { game } = party();
  const { id } = game.addPlayer('Trommel');
  game.receive(id, { t: 'note', n: 0, k: 6, on: true });
  game.receive(id, { t: 'note', n: 0, k: 7, on: true });
  assert.deepEqual(game.snapshot().e.filter(([type]) => type === 'note').map(([, , n, k, on]) => [n, k, on]), [[0, 6, 1]]);
  assert.deepEqual(new DeckGame({ loop: [[0, 9, 6, 1], [0, 1, 7, 1]] }).loop, [[0, 9, 6, 1]]);
});

test('looks: threshold moves the color, and no setting flashes too fast', () => {
  const { PLAIN, PRESETS, clean, advance, tint, shine, limiter, autoLevel } = lightLooks();
  for (const [name, preset] of Object.entries(PRESETS)) {
    assert.deepEqual(clean(preset), preset, name);
  }
  assert.deepEqual(clean({ mode: 3, dim: 9, hue: -1, by: 1.5, bright: 'x', color: 'red', burst: 1, id: 4, name: 'x' }), {});
  assert.deepEqual(clean(null), {});

  const jump = { ...PLAIN, mode: 1, hue: 2, by: 2, limit: 0.5, speed: 0.4 };
  const state = { phase: 0, over: false, rest: 0 };
  const feed = (bass, seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      advance(jump, state, [1, bass, 0, 0, 0], 0, 1 / 60);
    }
    return Math.round(state.phase * 100) / 100;
  };
  assert.equal(feed(0.45, 1), 0, 'below the threshold nothing happens');
  assert.equal(feed(0.9, 1), 0.23, 'one jump, however long it lasts');
  assert.equal(feed(0.45, 1), 0.23, 'trembling around the threshold does not count');
  feed(0.1, 0.5);
  assert.equal(feed(0.9, 0.1), 0.46);
  assert.deepEqual(tint({ ...jump, color: '#ff0000' }, 1 / 3).map(Math.round), [0, 255, 0]);
  assert.deepEqual(tint({ ...jump, color: '#0000ff' }, 0).map(Math.round), [0, 0, 255]);
  assert.deepEqual(tint({ ...jump, hue: 0, color: '#102030' }, 0.7), [16, 32, 48]);

  const level = autoLevel();
  let least = 1;
  let most = 0;
  for (let i = 0; i < 600; i++) {
    const value = level(i % 15 < 4 ? 0.7 : 0.5, 1 / 30);
    if (i > 60) {
      least = Math.min(least, value);
      most = Math.max(most, value);
    }
  }
  assert.ok(least < 0.1 && most > 0.9, 'uses the whole range');
  assert.equal(level(0, 1 / 30), 0);

  // The worst that anybody can set, at the highest tempo: random levels, drops, all sources and colors.
  let flashes = 0;
  for (let round = 0; round < 60; round++) {
    const look = { ...PLAIN, mode: 1, bright: 1, depth: 1, dim: 1 + (round % 6), hue: round % 4, by: 1 + (round % 5), limit: 0.3, speed: 1, burst: round % 2 === 0, color: '#ffffff' };
    const walk = { phase: 0, over: false, rest: 0 };
    const calm = limiter();
    const falls = [];
    let edge = 0;
    let rising = true;
    for (let frame = 0; frame < 1200; frame++) {
      const now = (frame / 60) * (152 / 15);
      const levels = [1, ...Array.from({ length: 4 }, () => Math.random() ** 2)];
      advance(look, walk, levels, now, 1 / 60);
      const place = now % 64;
      const rgb = calm(shine(look, walk.phase, levels, { now, rising: place > 40 && place < 56 ? (place - 40) / 16 : -1, gap: place > 54 && place < 56, since: place - 56, power: 1, braking: false }), (frame * 1000) / 60);
      assert.ok(rgb.every((value) => value >= 0 && value <= 255));
      const bright = (rgb[0] + rgb[1] + rgb[2]) / 765;
      if (rising) {
        edge = Math.max(edge, bright);
        if (edge - bright >= 0.1) {
          falls.push(frame);
          [rising, edge] = [false, bright];
        }
      } else {
        edge = Math.min(edge, bright);
        if (bright - edge >= 0.1) {
          [rising, edge] = [true, bright];
        }
      }
    }
    flashes += falls.length;
    falls.forEach((frame, i) => assert.ok(!(falls[i + 3] - frame < 60), `round ${round}`));
  }
  assert.ok(flashes > 1000, 'the lights still do something');
});

test('deck: light desk reaches strip and lamps and survives a restart', () => {
  const { game, run } = party();
  const host = game.addPlayer('Chef', { host: true }).id;
  const guest = game.addPlayer('Gast').id;
  const lamp = game.addLamp('k', 'Handy');
  assert.deepEqual([game.info().strip.mode, game.info().strip.dim, game.info().strip.burst], [1, 1, true], 'strips start with beat and burst');
  game.receive(host, { t: 'lamps', id: -1, hue: 2, by: 2, limit: 0.5 });
  game.receive(guest, { t: 'levels', v: [1, 1, 1, 1] });
  assert.deepEqual(game.snapshot().l, [0, 0, 0, 0], 'only the host measures');
  for (const wrong of [null, [1], [1, 2, 3, 'x'], 'abcd']) {
    game.receive(host, { t: 'levels', v: wrong });
  }
  assert.deepEqual(game.snapshot().l, [0, 0, 0, 0]);
  game.receive(host, { t: 'levels', v: [0.9, 5, -1, 0.2] });
  assert.deepEqual(game.snapshot().l, [0.9, 1, 0, 0.2]);
  run(0.1);
  assert.ok(game.snapshot().h[-1] > 0 && !(lamp in game.snapshot().h), 'the bass moves the strip only');
  game.receive(host, { t: 'lamps', id: 0, black: true });
  assert.equal(game.info().black, true);
  game.receive(guest, { t: 'lamps', id: 0, black: false });
  assert.equal(game.info().black, true);
  const again = new DeckGame(JSON.parse(JSON.stringify(game.save())));
  assert.deepEqual([again.info().strip.hue, again.info().black], [2, false]);
  assert.equal(new DeckGame({ light: { all: { mode: 'x' }, strip: 5 } }).info().lampAll.mode, 0);
});
