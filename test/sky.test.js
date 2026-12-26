import assert from 'node:assert/strict';
import { test } from 'node:test';
import { SkyGame, UPGRADES } from '../src/sky-game.js';

const run = (game, seconds, act = () => {}) => {
  for (let i = 0; i < seconds * 60; i++) {
    act(i);
    game.step(1 / 60);
    if (i % 4 === 0) {
      assert.ok(!/null|NaN/.test(JSON.stringify({ ...game.snapshot(), event: 0 })));
    }
  }
};

test('sky: shop, votes and hostile input', () => {
  const game = new SkyGame();
  const a = game.addPlayer('A');
  const b = game.addPlayer('B');
  game.scrap = 100;
  const [offer] = game.offers;
  const price = game.priceOf(offer);
  for (const id of ['__proto__', 'toString', 5, Object.keys(UPGRADES).find((o) => !game.offers.includes(o))]) {
    game.receive(a.id, { t: 'buy', id });
  }
  assert.equal(game.scrap, 100);
  game.receive(a.id, { t: 'buy', id: offer });
  assert.equal(game.scrap, 100 - price);
  assert.equal(game.lv(offer), 1);
  game.receive(a.id, { t: 'vote', n: 99 });
  assert.equal(a.vote, null);
  game.receive(a.id, { t: 'vote', n: 1 });
  const route = game.choices[1];
  game.receive(a.id, { t: 'ready' });
  run(game, 3);
  assert.equal(game.phase, 'dock', 'waits for everybody');
  game.receive(b.id, { t: 'ready' });
  run(game, 0.1);
  assert.equal(game.phase, 'fly');
  assert.equal(game.route, route);
  const scrap = game.scrap;
  a.station = 'angel';
  for (let i = 0; i < 50; i++) {
    game.receive(a.id, { t: 'work', q: 3 });
  }
  assert.ok(game.scrap - scrap < 4, 'work is limited by time');
});

test('sky: an idle crew crashes, progress survives a restart', () => {
  const game = new SkyGame();
  const a = game.addPlayer('A');
  run(game, 60);
  assert.equal(game.phase, 'fly');
  game.leg = 4;
  run(game, 240);
  assert.equal(game.tier, 0);
  game.leg = 5;
  game.openDock();
  const copy = new SkyGame(JSON.parse(JSON.stringify(game.save())));
  assert.equal(copy.leg, 5);
  assert.equal(copy.phase, 'dock');
  copy.addPlayer('A');
  const before = Object.values(copy.perks).reduce((x, y) => x + y, 0);
  copy.leg = 11;
  copy.startLeg('ruhe');
  copy.progress = 0.999;
  copy.heat = 100;
  run(copy, 1);
  assert.equal(copy.won, true);
  assert.equal(copy.tier, 1);
  run(copy, 19);
  assert.equal(Object.values(copy.perks).reduce((x, y) => x + y, 0), before + 1);
  assert.equal(copy.leg, 0);
  assert.ok(a);
  assert.doesNotThrow(() => new SkyGame({ tier: 'x', perks: { nope: 2, kasse: 99 }, run: { leg: 1e9, up: null, hull: 'a' } }).info());
});

test('statistics count the work at every station and start again with the next journey', () => {
  let game = new SkyGame(null, () => 0.5);
  const a = game.addPlayer('A', { token: 'user:a' });
  const of = (g, period = 'run') => g.tally.list(g.players.values())[0][period];
  game.receive(a.id, { t: 'ready' });
  game.startLeg('ruhe');
  const work = (station, q, id) => {
    a.station = station;
    a.wait = 0;
    game.receive(a.id, { t: 'work', q, id });
  };
  game.enemies = [{ id: 7, type: 'bird', hp: 0.5, max: 2, age: 0, lane: 0 }];
  work('kanone', 0, 7);
  game.hull = game.maxHull - 1;
  game.leaks = [{ id: 1, x: 0, fire: false }];
  work('werk');
  game.heat = 97;
  work('ofen', 2);
  work('ofen', 0);
  const scrap = game.scrap;
  work('angel', 2);
  const values = of(game);
  assert.deepEqual(values.slice(0, 3), [0.5, 1, 3], 'nothing beyond what was needed counts');
  assert.ok(Math.abs(values[3] - (game.scrap - scrap)) < 0.06);
  assert.deepEqual(values.slice(4), [1, 1, 5]);
  game.endJourney(false);
  assert.match(game.info().awards.join(), /Heizer: A mit 3 Grad/);
  game.finishJourney();
  assert.deepEqual([of(game)[1], of(game, 'last')[1], of(game, 'total')[1]], [0, 1, 1]);
  game = new SkyGame(JSON.parse(JSON.stringify(game.save())));
  game.addPlayer('A', { token: 'user:a' });
  assert.equal(of(game, 'total')[1], 1);
});

test('sky: a break changes neither the goods nor the routes, and the souvenir is not lost', () => {
  const reload = (game) => new SkyGame(JSON.parse(JSON.stringify(game.save())));
  const game = new SkyGame();
  const a = game.addPlayer('A');
  Object.assign(game, { leg: 5, route: 'basar', scrap: 500 });
  game.openDock();
  game.receive(a.id, { t: 'buy', id: game.offers[0] });
  const copy = reload(game);
  for (const key of ['offers', 'choices', 'up', 'scrap', 'discount', 'leg']) {
    assert.deepEqual(copy[key], game[key], key);
  }
  game.endJourney(false);
  assert.equal(Object.keys(reload(game).perks).length, 1);
});
