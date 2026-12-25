import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BandGame } from '../src/band-game.js';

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
