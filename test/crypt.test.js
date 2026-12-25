import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CryptGame, FOREVER } from '../src/crypt-game.js';
import { digFloor } from '../src/crypt-map.js';

test('crypt: every room of every floor can be reached', () => {
  for (let i = 0; i < 300; i++) {
    const { w, h, cells, rooms } = digFloor(1 + (i % 14), Math.random);
    assert.equal(cells.length, w * h);
    const center = (room) => Math.floor(room.y + room.h / 2) * w + Math.floor(room.x + room.w / 2);
    const seen = new Set([center(rooms[0])]);
    for (const cell of seen) {
      for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
        if (cells[next] === '.') {
          seen.add(next);
        }
      }
    }
    assert.ok(rooms.every((room) => seen.has(center(room))));
    assert.equal(rooms.filter((room) => room.kind === 'exit').length, 1);
    for (let x = 0; x < w; x++) {
      assert.ok(cells[x] === '#' && cells[(h - 1) * w + x] === '#');
    }
  }
});

test('crypt: a run with bots goes down, pays gold and survives hostile input', () => {
  const game = new CryptGame();
  const p = game.addPlayer('Test', { token: 't' });
  for (const message of [{ t: 'class', id: '__proto__' }, { t: 'forever', id: 'constructor' }, { t: 'card', n: 1 }, { t: 'forever', id: 'leben' }]) {
    game.receive(p.id, message);
  }
  assert.deepEqual(p.profile.forever, {});
  p.profile.gold = FOREVER.leben[4];
  game.receive(p.id, { t: 'forever', id: 'leben' });
  assert.equal(p.profile.forever.leben, 1);
  assert.equal(p.profile.gold, 0);
  game.receive(p.id, { t: 'class', id: 'heiler' });
  game.receive(p.id, { t: 'ready' });
  game.step(1 / 30);
  assert.equal(game.phase, 'run');
  assert.equal(game.players.size, 2, 'a bot helps a lonely player');
  // From here on the bot logic steers the human as well, and the group explores on its own.
  p.bot = true;
  game.humanCount = () => 1;
  game.syncBots = () => {};
  let deepest = 0;
  for (let i = 0; i < 30 * 240 && game.phase === 'run'; i++) {
    game.step(1 / 30);
    deepest = Math.max(deepest, game.floor);
    if (i % 3 === 0) {
      assert.ok(!/null|NaN/.test(JSON.stringify({ ...game.snapshot(), map: 0 })));
    }
    for (const o of game.players.values()) {
      assert.ok(!game.solid(o.x, o.y), 'nobody ends up inside a wall');
    }
  }
  assert.ok(p.profile.gold > 0);
  assert.ok(deepest >= 1);
  for (const o of game.players.values()) {
    o.hp = 0;
    o.spare = 0;
  }
  if (game.phase === 'run') {
    game.stepExit(1 / 60);
  }
  assert.equal(game.phase, 'camp');
  assert.ok(game.summary.gold > 0);
  const copy = new CryptGame(JSON.parse(JSON.stringify(game.save())));
  const back = copy.addPlayer('test', { token: 'new' });
  assert.equal(back.profile.forever.leben, 1);
  assert.equal(back.kind, 'heiler');
  assert.doesNotThrow(() => new CryptGame({ record: 'x', profiles: [null, 3, { token: 'a', forever: { nope: 1, leben: 99 }, kind: 'toString' }] }).addPlayer('a'));
});
