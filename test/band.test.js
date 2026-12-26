import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BandGame } from '../src/band-game.js';
import { bandGrips } from '../src/band-grips.js';
import { bandTools } from '../src/band-tools.js';

test('band: shared song, hostile input, wishes, drop and save', () => {
  let clock = 0;
  const game = new BandGame(null, Math.random, () => clock);
  const a = game.addPlayer('A');
  const b = game.addPlayer('B');
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      clock += 1000 / 60;
      game.step(1 / 60);
    }
  };
  game.receive(a.id, { t: 'cell', track: 'bass', s: 3, r: 2, on: true });
  assert.equal(game.tracks.bass[3], 4);
  for (const bad of [{ track: 'nope', s: 1, r: 1 }, { track: 'bass', s: 16, r: 0 }, { track: 'bass', s: 1.5, r: 0 }, { track: 'bass', s: 0, r: 40 }, { track: '__proto__', s: 0, r: 0 }]) {
    game.receive(a.id, { t: 'cell', on: true, ...bad });
  }
  assert.equal(game.notes('bass'), 1);
  for (const track of Object.keys(game.tracks)) {
    game.receive(b.id, { t: 'dice', track });
    assert.ok(game.tracks[track].every((mask) => Number.isInteger(mask) && mask >= 0 && mask < 256));
    assert.ok(game.notes(track) > 0);
  }
  const before = game.position();
  game.receive(a.id, { t: 'style' });
  assert.ok(Math.abs(game.position() - before) < 1e-9, 'tempo change keeps the position');
  run(300);
  assert.ok(!JSON.stringify([game.info(), game.sync()]).includes('NaN'));
  assert.ok(game.fans >= 0);

  game.wish = null;
  game.wishPause = 0;
  const fans = game.fans;
  run(0.1);
  assert.ok(game.wish);
  game.wish.check = () => true;
  run(3);
  assert.ok(game.fans > fans);
  game.hype = 1;
  game.receive(a.id, { t: 'drop' });
  run(0.1);
  assert.equal(game.drop, null, 'everybody has to join');
  game.receive(b.id, { t: 'drop' });
  run(0.1);
  assert.equal(game.drop.start % 16, 0);
  run(20);
  assert.equal(game.drop, null);
  const copy = new BandGame(JSON.parse(JSON.stringify(game.save())));
  assert.deepEqual(copy.tracks, game.tracks);
  assert.doesNotThrow(() => new BandGame({ tracks: { beat: 'x' }, fans: 'y', style: 99 }).snapshot());
});

const start = (saved = null) => {
  const time = { now: 0 };
  const game = new BandGame(saved, Math.random, () => time.now);
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      time.now += 1000 / 60;
      game.step(1 / 60);
    }
  };
  return { game, time, run, a: game.addPlayer('A'), b: game.addPlayer('B') };
};

test('band: undo takes back only what the player changed', () => {
  const { game, time, a, b } = start();
  const before = structuredClone(game.tracks.bass);
  const line = [1, 0, 0, 0, 2, 0, 0, 0, 1, 0, 0, 0, 4, 0, 0, 0];
  game.receive(a.id, { t: 'fill', part: 'A', track: 'bass', how: 'curve', steps: line });
  assert.deepEqual(game.tracks.bass, line);
  game.receive(b.id, { t: 'cell', track: 'bass', s: 1, r: 7, on: true });
  game.receive(a.id, { t: 'undo' });
  assert.deepEqual(game.tracks.bass, before.map((mask, s) => (s === 1 ? mask | 128 : mask)));
  game.receive(a.id, { t: 'undo' });
  assert.equal(game.tracks.bass[1], 128, 'nothing left to undo');

  // One movement of a slider is one step, no matter how many messages it sends.
  for (const bpm of [100, 110, 120]) {
    game.receive(a.id, { t: 'sound', key: 'bpm', v: bpm });
    time.now += 100;
  }
  assert.equal(game.sound.bpm, 120);
  game.receive(a.id, { t: 'undo' });
  assert.equal(game.sound.bpm, 88);

  const chords = JSON.stringify(game.current.prog);
  game.receive(a.id, { t: 'mode', v: 0 });
  assert.notEqual(JSON.stringify(game.current.prog), chords);
  game.receive(a.id, { t: 'undo' });
  assert.equal(JSON.stringify(game.current.prog), chords);
  assert.equal(game.mode, 1);
  for (let i = 0; i < 200; i++) {
    time.now += 5000;
    game.receive(a.id, { t: 'dice', track: 'lead' });
  }
  assert.ok(a.undo.length <= 30);
});

test('band: parts switch at the bar line and make up a song', () => {
  const { game, run, a, b } = start();
  run(0.5);
  game.receive(a.id, { t: 'copy' });
  assert.equal(game.active, 'B');
  assert.equal(game.heard().id, 'A', 'the old part plays until the bar is over');
  game.receive(a.id, { t: 'clear', track: 'beat' });
  assert.ok(game.notes('beat') > 0);
  run(3);
  assert.equal(game.heard().id, 'B');
  assert.equal(game.notes('beat'), 0);
  game.receive(b.id, { t: 'cell', part: 'A', track: 'beat', s: 0, r: 0, on: true });
  assert.equal(game.tracks.beat[0], 0, 'late input for another part is ignored');

  for (const id of ['A', 'B', 'nope', '__proto__']) {
    game.receive(a.id, { t: 'order', add: id });
  }
  assert.deepEqual(game.order, ['A', 'B']);
  game.receive(a.id, { t: 'song', on: true });
  run(3);
  const played = new Set();
  for (let i = 0; i < 30; i++) {
    run(1);
    played.add(game.heard().id);
  }
  assert.deepEqual([...played].sort(), ['A', 'B']);

  game.receive(a.id, { t: 'remove', id: 'A' });
  assert.deepEqual([game.parts.length, game.order], [1, ['B']]);
  game.receive(a.id, { t: 'remove', id: 'B' });
  assert.equal(game.parts.length, 1, 'the last part stays');
  game.receive(a.id, { t: 'undo' });
  assert.deepEqual([game.parts.map((part) => part.id), game.order], [['A', 'B'], ['A', 'B']]);
  for (let i = 0; i < 20; i++) {
    game.receive(a.id, { t: 'copy' });
    game.receive(a.id, { t: 'order', add: 'A' });
  }
  assert.deepEqual([game.parts.length, game.order.length], [8, 16]);
  run(1);
});

test('band: hostile messages and saves never break the song', () => {
  const { game, run, a, b } = start();
  const values = [undefined, null, -1, 0, 1, 2, 7, 0.5, 1e9, NaN, '', 'A', 'x', '__proto__', 'constructor', [], [1], {}, true, false, Array(16).fill(255), Array(16).fill(256), [{ d: 0, q: 0 }], [{ d: 12, q: 0 }], [{ d: 0, q: '0' }], [{ d: 0, q: 99 }]];
  const types = ['cell', 'fill', 'clear', 'dice', 'all', 'undo', 'track', 'mute', 'solo', 'safe', 'volume', 'speed', 'chords', 'key', 'mode', 'style', 'restyle', 'sound', 'kick', 'keep', 'forget', 'part', 'copy', 'remove', 'order', 'song', 'pad', 'drop', 'nope', 'constructor', '__proto__'];
  const fields = ['track', 'part', 's', 'r', 'v', 'n', 'id', 'on', 'steps', 'prog', 'bars', 'key', 'name', 'add', 'cut', 'how'];
  const keys = [...Object.keys(game.sound), ...Object.keys(game.tracks), 'curve', 'draw'];
  const any = (list) => list[Math.floor(Math.random() * list.length)];
  for (let i = 0; i < 40000; i++) {
    const message = { t: any(types) };
    for (const field of fields) {
      if (Math.random() < 0.6) {
        message[field] = Math.random() < 0.4 ? any(keys) : any(values);
      }
    }
    game.receive(any([a.id, b.id, 99]), message);
    if (i % 50 === 0) {
      run(0.1);
      game.snapshot();
    }
  }
  const check = (g) => {
    assert.ok(g.parts.length >= 1 && g.parts.length <= 8 && g.order.length <= 16 && g.own.length <= 12);
    assert.ok(g.current && g.order.every((id) => g.part(id)));
    for (const part of g.parts) {
      assert.ok(part.prog.length >= 1 && part.prog.length <= 8 && part.prog.every(({ d, q }) => d >= 0 && d < 12 && q >= 0 && q < 8));
      assert.deepEqual(Object.keys(part.tracks), ['beat', 'bass', 'keys', 'lead', 'zoo']);
      assert.ok(Object.values(part.tracks).every((steps) => steps.length === 16 && steps.every((mask) => Number.isInteger(mask) && mask >= 0 && mask < 256)));
    }
    assert.ok(g.sound.bpm >= 60 && g.sound.bpm <= 170 && g.sound.kick.every((s) => s >= 0 && s < 16));
    assert.ok(!/null|NaN/.test(JSON.stringify([g.sound, g.volume, g.speed, g.parts, g.sync()])));
  };
  check(game);
  const copy = new BandGame(JSON.parse(JSON.stringify(game.save())));
  check(copy);
  assert.deepEqual(copy.save(), JSON.parse(JSON.stringify(game.save())));
  for (const broken of [{}, { parts: 'x', own: [null], order: [1], sound: { bpm: 'x', kick: [99] }, volume: 3 }, { parts: [{ id: 'A', prog: [] }, { id: 'Z', prog: [{ d: 0, q: 0 }] }, null], active: 'Q' }]) {
    check(new BandGame(broken));
  }
});

test('band: songs from before the chord studio keep their notes, fans and chords', () => {
  const old = { tracks: { beat: Array(16).fill(1), bass: Array(16).fill(2) }, fans: 77, style: 1 };
  const game = new BandGame(old);
  assert.deepEqual(game.tracks.beat, old.tracks.beat);
  assert.deepEqual([game.fans, game.style, game.sound.bpm, game.key, game.mode], [77, 1, 118, 9, 1]);
  assert.deepEqual(game.current.prog, [{ d: 0, q: 1 }, { d: 5, q: 1 }, { d: 10, q: 0 }, { d: 3, q: 0 }]);
});

test('band: more than half of the band starts the drop, and solo silences the others', () => {
  const { game, a, b, run } = start();
  const c = game.addPlayer('C');
  game.hype = 1;
  game.receive(a.id, { t: 'drop' });
  run(0.05);
  assert.equal(game.drop, null);
  game.receive(c.id, { t: 'drop' });
  run(0.05);
  assert.ok(game.drop);
  game.receive(b.id, { t: 'solo', track: 'bass' });
  assert.equal(game.notes('beat'), 0);
  [a, b, c].forEach((p) => game.removePlayer(p.id));
  assert.ok(game.notes('beat') > 0, 'nobody comes back to a silent song');
});

test('band: grips contain the notes of their chord and can be played', () => {
  const tools = bandTools();
  const { INSTRUMENTS, gripOf, barreOf, gripText, gripPicture } = bandGrips(tools);
  for (const [name, [, , strings, pitches]] of Object.entries(INSTRUMENTS)) {
    for (let root = 0; root < 12; root++) {
      tools.QUALITIES.forEach(([kind, , intervals], q) => {
        const grip = gripOf(name, root, q);
        const label = `${name} ${tools.KEYS[root]} ${kind} ${gripText(grip)}`;
        const notes = new Set(grip.flatMap((fret, i) => (fret < 0 ? [] : [(pitches[i] + fret - root + 24) % 12])));
        assert.ok([...notes].every((note) => intervals.includes(note)), label);
        // The usual C7 on the guitar has no fifth; every other note has to be there.
        assert.ok(intervals.every((note) => notes.has(note) || (name === 'guitar' && q === 2 && note === 7)), label);
        assert.equal(grip.length, strings.length, label);
        const pressed = grip.filter((fret) => fret > 0);
        assert.ok(Math.max(...pressed) <= 9 && Math.max(...pressed) - Math.min(...pressed) <= 3, label);
        const barre = barreOf(grip);
        assert.ok(pressed.length - (barre ? pressed.filter((fret) => fret === barre.fret).length - 1 : 0) <= 4, `${label} needs too many fingers`);
        if (name === 'guitar') {
          const lowest = grip.findIndex((fret) => fret >= 0);
          assert.equal((pitches[lowest] + grip[lowest]) % 12, root, `${label} starts with its root`);
        }
        const picture = gripPicture(name, grip);
        assert.ok(!/NaN|undefined|Infinity/.test(picture), label);
        assert.equal(picture.match(/class="dot" cx/g)?.length ?? 0, pressed.length, label);
      });
    }
  }
  const text = (name, chord, q) => gripText(gripOf(name, tools.KEYS.indexOf(chord), q));
  const usual = {
    ukulele: ['C0 0003', 'D0 2220', 'F0 2010', 'G0 0232', 'A0 2100', 'Bb0 3211', 'B0 4322', 'A1 2000', 'D1 2210', 'E1 0432', 'G1 0231', 'C2 0001', 'G2 0212', 'A2 0100', 'C3 0002', 'D4 2213'],
    baritone: ['G0 0003', 'C0 2010', 'D0 0232', 'A0 2220', 'E1 2000', 'A1 2210', 'D2 0212'],
    guitar: ['C0 x32010', 'D0 xx0232', 'E0 022100', 'F0 133211', 'G0 320003', 'A0 x02220', 'B0 x24442', 'A1 x02210', 'D1 xx0231', 'E1 022000', 'B1 x24432', 'G2 320001', 'B2 x21202', 'A4 x02010'],
  };
  for (const [name, list] of Object.entries(usual)) {
    for (const entry of list) {
      const [, chord, q, frets] = entry.match(/^(.+)(\d) (.+)$/);
      assert.equal(text(name, chord, Number(q)), frets, `${name} ${entry}`);
    }
  }
});
