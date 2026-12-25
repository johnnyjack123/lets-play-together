import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Game } from '../src/game.js';

const run = (game, seconds, each = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    game.step(1 / 60);
    each();
  }
};

test('bots finish whole matches on every map and modifier without broken state', () => {
  const game = new Game();
  const human = game.addPlayer('Test');
  const phases = new Set();
  const maps = new Set();
  const mods = new Set();
  let longest = 0;
  run(game, 60 * 60, () => {
    phases.add(game.phase);
    maps.add(game.map);
    mods.add(game.mod);
    longest = Math.max(longest, game.playTime);
    if (Math.random() < 0.02) {
      game.setInput(human.id, Math.random() * 2 - 1, Math.random() * 2 - 1);
      game.action(human.id);
    }
    const snapshot = JSON.stringify(game.snapshot());
    assert.ok(!snapshot.includes('null'), snapshot);
  });
  assert.deepEqual([...phases].sort(), ['end', 'play', 'podium', 'ready']);
  assert.equal(maps.size, 5);
  assert.equal(mods.size, 11);
  assert.ok(longest < 60, `round took ${longest} s`);
});

test('a lone human without bots waits, a second one starts the round', () => {
  const game = new Game();
  game.toggleBots();
  game.addPlayer('A');
  run(game, 1);
  assert.equal(game.phase, 'wait');
  game.addPlayer('B');
  run(game, 0.1);
  assert.equal(game.phase, 'ready');
  assert.equal(game.players.size, 2);
});

test('sixteen humans fit, bots make room, the seventeenth is rejected', () => {
  const game = new Game();
  game.addPlayer('P');
  run(game, 6);
  for (let i = 1; i < 16; i++) {
    assert.ok(game.addPlayer(`P${i}`));
  }
  assert.equal(game.addPlayer('zu viel'), null);
  assert.equal(game.humanCount(), 16);
  run(game, 90);
});

test('score survives a reconnect and hostile input is ignored', () => {
  const game = new Game();
  game.addPlayer('A');
  const b = game.addPlayer('  <b>\u0000sehr langer Name  ', { token: 'x' });
  assert.ok(b.name.length <= 14);
  b.score = 7;
  game.removePlayer(b.id);
  assert.equal(game.addPlayer('B', { token: 'x' }).score, 7);
  const c = game.addPlayer('C');
  game.setInput(c.id, 'x', NaN);
  game.setInput(c.id, 1e9, 0);
  assert.equal(c.ix, 1);
  game.emote(c.id, 99);
  game.action(12345);
});

test('leaving during the podium does not leak it into the next match', () => {
  const game = new Game();
  const a = game.addPlayer('A', { token: 'a' });
  run(game, 5);
  a.score = 99;
  game.phase = 'end';
  game.phaseTime = 0;
  run(game, 0.1);
  assert.equal(game.phase, 'podium');
  game.removePlayer(a.id);
  assert.equal(game.info().podium, null);
  assert.equal(game.addPlayer('A', { token: 'a' }).score, 0);
});

test('pushing someone over the edge scores for the pusher', () => {
  const game = new Game();
  game.toggleBots();
  const a = game.addPlayer('A');
  const b = game.addPlayer('B');
  run(game, 5);
  Object.assign(a, { x: 300, y: 0, vx: 0, vy: 0, fx: 1, fy: 0 });
  Object.assign(b, { x: 385, y: 0, vx: 0, vy: 0 });
  game.action(a.id);
  run(game, 1);
  assert.notEqual(b.state, 'alive');
  assert.equal(a.score, 4);
  assert.equal(game.winner, a.id);
});
