import assert from 'node:assert/strict';
import { test } from 'node:test';
import { CARDS, CLASSES, CryptGame, FOREVER } from '../src/crypt-game.js';
import { digFloor } from '../src/crypt-map.js';

test('crypt: every room of every floor can be reached', () => {
  for (let i = 0; i < 300; i++) {
    const { w, h, cells, rooms } = digFloor(1 + (i % 14), Math.random);
    assert.equal(cells.length, w * h);
    const center = (room) => Math.floor(room.y + room.h / 2) * w + Math.floor(room.x + room.w / 2);
    const seen = new Set([center(rooms[0])]);
    for (const cell of seen) {
      for (const next of [cell - 1, cell + 1, cell - w, cell + w]) {
        if ('.=~^'.includes(cells[next])) {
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

test('crypt: nothing starts where it cannot move or be reached', () => {
  for (let i = 0; i < 60; i++) {
    const game = new CryptGame();
    const p = game.addPlayer('Test', { token: 't' });
    game.receive(p.id, { t: 'ready' });
    game.step(1 / 60);
    game.floor = i % 12;
    game.nextFloor();
    const ways = game.flood([p]);
    const cell = (o) => Math.floor(o.y / game.map.tile) * game.map.w + Math.floor(o.x / game.map.tile);
    for (const o of [...game.monsters, ...game.loot, ...game.plates]) {
      assert.ok(ways[cell(o)] >= 0, `${o.type ?? o.kind} on floor ${game.floor}`);
    }
    for (const m of game.monsters) {
      const r = Math.min(m.radius, 20);
      assert.ok(![[-r, -r], [r, -r], [-r, r], [r, r]].some(([dx, dy]) => game.solid(m.x + dx, m.y + dy)), `${m.type} is stuck`);
    }
    assert.equal(game.monsters.filter((m) => m.goal).length, game.goal.left);
    const [x, y] = game.freeSpot(5, 5, 14);
    assert.ok(!game.solid(x, y));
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

test('crypt: trader, altar, pressure plates and the bell keep their promises', () => {
  const game = new CryptGame();
  const p = game.addPlayer('Test', { token: 't' });
  game.receive(p.id, { t: 'ready' });
  game.step(1 / 60);
  Object.assign(game, { monsters: [], loot: [], plates: [], waves: [] });
  const run = (seconds) => {
    for (let i = 0; i < seconds * 60; i++) {
      p.safe = 1;
      game.step(1 / 60);
    }
  };
  // The goal must stay open, otherwise the floor would end.
  game.loot = [{ id: 1, kind: 'shop', x: p.x, y: p.y, room: 0 }];
  run(0.1);
  assert.equal(p.panel, 'shop');
  p.profile.gold = 25;
  game.receive(p.id, { t: 'deal', id: 'karte' });
  game.receive(p.id, { t: 'deal', id: 'blut' });
  game.receive(p.id, { t: 'deal', id: '__proto__' });
  assert.equal(p.profile.gold, 25, 'too expensive or not for sale');
  p.hp = 1;
  game.receive(p.id, { t: 'deal', id: 'trank' });
  game.receive(p.id, { t: 'deal', id: 'trank' });
  assert.equal(p.profile.gold, 5);
  assert.equal(p.hp, p.max);

  game.loot[0].kind = 'altar';
  run(0.1);
  const { max } = p;
  game.receive(p.id, { t: 'deal', id: 'blut' });
  game.receive(p.id, { t: 'deal', id: 'fluch' });
  assert.equal(p.max, max - 20);
  assert.equal(p.curse, 0, 'only one wish');
  assert.ok(p.offer.every((id) => CARDS[id][4] >= 1), 'the card is at least rare');
  p.dice = 1;
  game.receive(p.id, { t: 'reroll' });
  game.receive(p.id, { t: 'reroll' });
  assert.equal(p.dice, 0);
  assert.ok(p.offer.every((id) => CARDS[id][4] >= 1));

  const picks = () => p.picks;
  const before = picks();
  game.loot = [];
  game.plates = [0, 1, 2, 3].map(() => ({ x: p.x, y: p.y, until: 0, room: 0 }));
  run(0.2);
  assert.equal(game.plates.length, 0);
  assert.ok(game.loot.some((o) => o.kind === 'gem') || picks() > before);

  game.loot = [{ id: 9, kind: 'bell', x: p.x, y: p.y, room: 1 }];
  let waves = 0;
  for (let i = 0; i < 60 * 12 && (waves === 0 || game.waves.length > 0); i++) {
    run(1 / 60);
    if (game.monsters.length > 0) {
      waves++;
      game.monsters.forEach((m) => game.kill(p, m));
      game.monsters = [];
    }
  }
  assert.equal(waves, 3);
});

test('crypt: every card and every permanent upgrade works in a fight', () => {
  for (const kind of Object.keys(CLASSES)) {
    const game = new CryptGame();
    const p = game.addPlayer('Test', { token: 't' });
    p.profile.forever = Object.fromEntries(Object.entries(FOREVER).map(([id, entry]) => [id, entry[3]]));
    game.receive(p.id, { t: 'class', id: kind });
    game.receive(p.id, { t: 'ready' });
    game.step(1 / 60);
    p.cards = Object.fromEntries(Object.entries(CARDS).map(([id, entry]) => [id, entry[3]]));
    game.outfit(p);
    for (const type of ['ratte', 'schleim', 'spinne', 'fledermaus', 'skelett', 'geist', 'pilz', 'hexe', 'koch', 'ruestung', 'nest', 'fass', 'kiste', 'koenig', 'glibber', 'pilzmutter', 'graf', 'kuechenchef']) {
      const m = game.spawn(type, p.x + 60, p.y, 0);
      m.prop = type === 'fass' || type === 'kiste';
      m.awake = !m.prop;
      m.hp = m.max = m.prop ? 8 : 400;
    }
    for (let i = 0; i < 60 * 15 && game.phase === 'run'; i++) {
      p.safe = 1;
      p.skillWait = Math.min(p.skillWait, 1);
      game.action(p.id, i % 90 === 0 ? 'dash' : 'skill');
      game.step(1 / 60);
      assert.ok(Number.isFinite(p.hp + p.x + p.y + p.profile.gold + game.xp), kind);
      assert.ok(game.monsters.every((m) => Number.isFinite(m.hp + m.x + m.y)), kind);
    }
    assert.ok(game.kills > 5, `${kind}: ${game.kills}`);
  }
});
