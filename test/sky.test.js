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
