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
    p.profile.skills = { [kind]: 3 };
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
      p.waits = p.waits.map((wait) => Math.min(wait, 1));
      game.action(p.id, i % 90 === 0 ? 'dash' : ['skill', 'skill2', 'skill3', 'skill4'][i % 4]);
      game.step(1 / 60);
      assert.ok(Number.isFinite(p.hp + p.x + p.y + p.profile.gold + game.xp), kind);
      assert.ok(game.monsters.every((m) => Number.isFinite(m.hp + m.x + m.y)), kind);
    }
    assert.ok(game.kills > 5, `${kind}: ${game.kills}`);
  }
});

test('statistics count real damage, healing and rescues for the right hero and survive a restart', () => {
  let game = new CryptGame(null, () => 0.5);
  const a = game.addPlayer('Anna', { token: 'user:a' });
  const b = game.addPlayer('Ben', { token: 'user:b' });
  for (const p of [a, b]) {
    game.receive(p.id, { t: 'ready' });
  }
  game.step(1 / 60);
  assert.equal(game.phase, 'run');
  const of = (g, name, period = 'run') => {
    const { [period]: [damage, best, boss, kills, heal, taken, downs, saves] } = g.tally.list(g.players.values()).find((entry) => entry.name === name);
    return { damage, best, boss, kills, heal, taken, downs, saves };
  };
  const monster = (hp, more = {}) => Object.assign(game.spawn('ratte', a.x, a.y, 0), { hp, max: hp, ...more });
  game.monsters = [];
  a.cards = {};
  a.crit = 0;

  game.strike(a, monster(10), 1000);
  assert.deepEqual([of(game, 'Anna').damage, of(game, 'Anna').kills], [10, 1], 'only the health that was left counts');
  assert.ok(of(game, 'Anna').best >= 900);
  const crate = monster(20, { prop: true, type: 'kiste' });
  game.strike(a, crate, 5);
  assert.equal(of(game, 'Anna').damage, 10, 'crates are no enemies');
  const boss = monster(500, { boss: true, poison: 1, poisonPower: 6, poisonBy: b });
  game.stepMonster(boss, 0.5);
  assert.deepEqual([of(game, 'Ben').damage, of(game, 'Ben').boss], [6, 6], 'poison counts for whoever used it');

  b.safe = 0;
  b.armor = 1;
  b.care = 1;
  b.cards = {};
  b.hp = 30;
  game.heal(b, 20, a);
  game.heal(b, 5);
  assert.equal(of(game, 'Anna').heal, 20);
  // A single hit is limited, so it takes several.
  for (let i = 0; i < 5; i++) {
    b.safe = 0;
    game.hurt(b, 9999);
  }
  assert.deepEqual([of(game, 'Ben').taken, of(game, 'Ben').downs], [55, 1]);
  Object.assign(b, { x: a.x, y: a.y, revive: 0.999, spare: 0 });
  game.stepHero(b, 0.1);
  assert.equal(of(game, 'Anna').saves, 1);

  game = new CryptGame(JSON.parse(JSON.stringify(game.save())), () => 0.5);
  const back = game.addPlayer('Anna', { token: 'user:a' });
  game.receive(back.id, { t: 'ready' });
  game.step(1 / 60);
  assert.equal(of(game, 'Anna').damage, 10, 'the same run goes on');
  assert.equal(game.tally.list(game.players.values()).find(({ name }) => name === 'Ben').id, 0, 'absent players stay in the list');
  game.endRun();
  assert.match(game.info().summary.awards.join(), /Anna mit 10 Schaden/);
  game.receive(back.id, { t: 'ready' });
  game.step(1 / 60);
  assert.deepEqual([of(game, 'Anna').damage, of(game, 'Anna', 'last').damage, of(game, 'Anna', 'total').damage], [0, 10, 10]);
  assert.doesNotThrow(() => new CryptGame({ tally: { run: 5, entries: [null, 3, { token: 'x', run: { damage: 'viel' } }] } }).addPlayer('X', { token: 'x' }));
});

test('abilities are unlocked one after the other, have a cooldown and stay with the account', () => {
  let game = new CryptGame(null, () => 0.5);
  const p = game.addPlayer('Anna', { token: 'user:a' });
  game.receive(p.id, { t: 'class', id: 'magier' });
  p.profile.gold = 200;
  game.receive(p.id, { t: 'unlock' });
  game.receive(p.id, { t: 'unlock' });
  assert.deepEqual([game.unlocked(p), p.profile.gold], [1, 80], 'the second one is too expensive');
  game.receive(p.id, { t: 'class', id: 'ritter' });
  assert.equal(game.unlocked(p), 0, 'every class learns on its own');
  game.receive(p.id, { t: 'class', id: 'magier' });
  game.receive(p.id, { t: 'ready' });
  game.step(1 / 60);
  p.profile.gold = 9999;
  game.receive(p.id, { t: 'unlock' });
  assert.equal(game.unlocked(p), 1, 'only in the camp');

  game.monsters = [];
  game.action(p.id, 'skill2');
  assert.equal(p.waits[0], 0, 'nothing to hit, so it stays ready');
  const m = Object.assign(game.spawn('ratte', p.x + 40, p.y, 0), { hp: 1000, max: 1000 });
  game.action(p.id, 'skill2');
  const left = m.hp;
  assert.ok(left < 1000);
  assert.ok(p.waits[0] > 5);
  for (const what of ['skill2', 'skill3', 'skill4', 'skill5', 'skillx', null, {}, 7]) {
    game.action(p.id, what);
  }
  assert.equal(m.hp, left, 'cooling down or still locked');
  const [hero] = game.snapshot().p;
  assert.equal(hero.at(-1).length, 1);

  game = new CryptGame(JSON.parse(JSON.stringify(game.save())));
  const back = game.addPlayer('Anna', { token: 'user:a' });
  assert.deepEqual(back.profile.skills, { magier: 1 });
  const odd = new CryptGame({ profiles: [{ token: 'x', kind: 'ritter', skills: { ritter: 99, toString: 2, heiler: 'viel' } }] }).addPlayer('X', { token: 'x' });
  assert.deepEqual(odd.profile.skills, { ritter: 3 });
});

test('friends benefit from abilities, and a miracle brings everybody back', () => {
  const game = new CryptGame(null, () => 0.5);
  const [a, b] = ['Anna', 'Ben'].map((name) => game.addPlayer(name, { token: `user:${name}` }));
  game.receive(a.id, { t: 'class', id: 'heiler' });
  a.profile.skills = { heiler: 3 };
  [a, b].forEach((p) => game.receive(p.id, { t: 'ready' }));
  game.step(1 / 60);
  game.monsters = [];
  Object.assign(b, { x: a.x, y: a.y, hp: 20 });
  game.action(a.id, 'skill3');
  const target = { hp: 100, max: 100, x: b.x, y: b.y };
  assert.ok(game.bonus(b, target) >= 1.3);
  game.stepHero(b, 1);
  assert.ok(b.hp > 20);
  Object.assign(b, { hp: 0, revive: 0 });
  a.lock = 0;
  game.action(a.id, 'skill4');
  game.stepHero(b, 1 / 60);
  assert.ok(b.hp > 0);
  assert.equal(a.tally.run.saves, 1);
});

test('the difficulty makes monsters tougher and raises the reward', () => {
  const [hp, damage, gold] = [0, 1, 2, 3].map((level) => {
    const game = new CryptGame(null, () => 0.5);
    game.difficulty = level;
    const p = game.addPlayer('Anna');
    game.receive(p.id, { t: 'ready' });
    game.step(1 / 60);
    game.floor = 3;
    game.earned = 0;
    const m = game.spawn('ratte', 0, 0, 0);
    game.earn(100);
    return [m.max, m.damage, game.earned];
  }).reduce((columns, row) => row.map((value, i) => [...columns[i], value]), [[], [], []]);
  for (const column of [hp, damage, gold]) {
    assert.ok(column.every((value, i) => i === 0 || value > column[i - 1]), String(column));
  }
});

test('an ability blocks the others for a second, and no single hit ends a run', () => {
  const game = new CryptGame(null, () => 0.5);
  const p = game.addPlayer('Anna', { token: 'user:a' });
  p.profile.skills = { ritter: 3 };
  game.receive(p.id, { t: 'class', id: 'ritter' });
  game.receive(p.id, { t: 'ready' });
  game.step(1 / 60);
  game.monsters = [];
  game.action(p.id, 'skill4');
  assert.ok(p.waits[2] > 0);
  game.action(p.id, 'skill2');
  game.action(p.id, 'skill');
  assert.equal(p.waits[0], 0);
  assert.ok(p.skillWait <= 0);
  game.stepHero(p, 0.5);
  game.action(p.id, 'skill2');
  assert.equal(p.waits[0], 0, 'still blocked');
  game.stepHero(p, 0.6);
  game.action(p.id, 'skill2');
  assert.ok(p.waits[0] > 0);

  Object.assign(p, { hp: p.max, safe: 0, spin: 0 });
  game.hurt(p, 1e6);
  assert.ok(p.hp >= p.max * 0.59);
  const { hp } = p;
  game.hurt(p, 1e6);
  assert.equal(p.hp, hp, 'a short pause after a hard hit');
});
