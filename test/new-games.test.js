import assert from 'node:assert/strict';
import { X509Certificate } from 'node:crypto';
import { test } from 'node:test';
import { createSecureContext } from 'node:tls';
import { createCertificate } from '../src/cert.js';
import { moveCar } from '../src/motion.js';
import { RaceGame } from '../src/race-game.js';
import { DigGame } from '../src/dig-game.js';
import { TREE, sumStats } from '../src/dig-tree.js';
import { SnakeGame } from '../src/snake-game.js';
import { buildTrack, inventTrack } from '../src/track.js';

test('snake: rounds finish, scores grow and deltas rebuild the full state', () => {
  const game = new SnakeGame();
  const human = game.addPlayer('Test');
  const orbs = new Map();
  let podiums = 0;
  let previous = '';
  let crashes = 0;
  for (let i = 0; i < 60 * 300; i++) {
    human.bot = game.time > 0.5;
    if (human.bot && human.alive && game.phase === 'play') {
      game.think(human, 1 / 60);
    }
    human.bot = false;
    game.step(1 / 60);
    if (i % 2 === 0) {
      const snap = game.snapshot();
      assert.ok(!JSON.stringify(snap).includes('null'));
      crashes += snap.e.filter((e) => e[0] === 'crash').length;
      for (const change of snap.o) {
        if (change.length > 2) {
          orbs.set(change[0], change);
        } else {
          orbs.delete(change[0]);
        }
      }
    }
    if (game.phase === 'podium' && previous === 'play') {
      podiums++;
      assert.ok(game.podium.ranking[0].score > 20);
    }
    previous = game.phase;
  }
  game.snapshot().o.forEach((c) => (c.length > 2 ? orbs.set(c[0], c) : orbs.delete(c[0])));
  assert.deepEqual([...orbs.keys()].sort(), [...game.orbs.keys()].sort());
  assert.equal(podiums, 2);
  assert.ok(crashes > 5);
});

test('snake: running into a body kills, a ghost survives', () => {
  const game = new SnakeGame();
  game.toggleBots();
  const a = game.addPlayer('A');
  const b = game.addPlayer('B');
  game.phase = 'play';
  game.phaseTime = 60;
  const setUp = (ghost) => {
    game.spawn(a);
    game.spawn(b);
    Object.assign(b, { x: 100, y: 0, angle: 0, ghost: 0, length: 400, points: [-50, 0, -38, 0, -26, 0, -14, 0, -2, 0, 10, 0, 22, 0, 34, 0, 100, 0] });
    Object.assign(a, { x: 0, y: 60, angle: -Math.PI / 2, ghost, points: [0, 60] });
    for (let i = 0; i < 40 && a.alive; i++) {
      game.step(1 / 60);
    }
  };
  setUp(0);
  assert.equal(a.alive, false);
  assert.equal(b.stats.kills, 1);
  setUp(5);
  assert.equal(a.alive, true);
});

test('race: random circuits are closed, driveable and quick to generate', () => {
  for (let i = 0; i < 60; i++) {
    const track = buildTrack(inventTrack(Math.random));
    assert.ok(track.length > 550 && track.length < 1400, `length ${track.length}`);
    const total = track.curve.reduce((sum, k) => sum + k * track.step, 0);
    assert.ok(Math.abs(Math.abs(total) - Math.PI * 2) < 0.01);
  }
});

test('race: cups with bots finish without broken state', () => {
  const game = new RaceGame();
  const human = game.addPlayer('Test');
  const phases = new Set();
  const times = [];
  let previous = '';
  let start = 0;
  for (let i = 0; i < 60 * 900; i++) {
    // Drives like a bot but counts as human.
    human.ix = game.autopilot(human, 1 / 60);
    human.iy = human.brake ? 1 : 0;
    game.step(1 / 60);
    phases.add(game.phase);
    if (game.phase !== previous) {
      if (game.phase === 'race') {
        start = game.time;
      }
      if (game.phase === 'end') {
        times.push(game.time - start);
      }
      previous = game.phase;
    }
    if (i % 2 === 0) {
      assert.ok(!JSON.stringify(game.snapshot()).includes('null'));
    }
  }
  assert.deepEqual([...phases].sort(), ['end', 'podium', 'race', 'ready']);
  assert.ok(times.length >= 6);
  assert.ok(times.every((t) => t > 40 && t < 160), times.join(' '));
});

test('race: letting go straightens the car, and drifting charges a boost', () => {
  const road = { curve: 0, slope: 0 };
  const car = { dist: 0, d: 0, psi: 0, v: 38, push: 0, spin: 0, boost: 0, brake: false, drift: 0, charge: 0 };
  const drive = (steer, seconds) => {
    let release = 0;
    for (let i = 0; i < seconds * 60; i++) {
      moveCar(car, road, steer, 38, 1 / 60);
      release ||= car.release;
    }
    return release;
  };
  drive(1, 0.3);
  assert.ok(car.psi > 0.3);
  drive(0, 0.4);
  assert.ok(Math.abs(car.psi) < 0.05);

  for (const [seconds, stage] of [[0.3, 0], [0.9, 1], [1.6, 2], [2.7, 3]]) {
    car.brake = true;
    for (let i = 0; i < seconds * 60; i++) {
      // Stays on the road, only the time counts here.
      car.d = 0;
      moveCar(car, road, 0.4, 38, 1 / 60);
    }
    assert.equal(car.drift, 1);
    car.brake = false;
    assert.equal(drive(0, 0.1), stage, `${seconds} s`);
    assert.equal(car.drift, 0);
  }
  Object.assign(car, { d: 10.4, psi: 0.5, v: 38, drift: 1, charge: 2 });
  car.brake = true;
  assert.ok(moveCar(car, road, 1, 38, 1 / 60) > 4);
  assert.deepEqual([car.drift, car.charge], [0, 0], 'the barrier ends a drift');
  assert.ok(car.v >= 17);
});

test('certificate is valid, self-signed and usable for TLS', () => {
  const { key, cert } = createCertificate(['192.168.1.5']);
  const parsed = new X509Certificate(cert);
  assert.ok(parsed.verify(parsed.publicKey));
  assert.equal(parsed.checkIP('192.168.1.5'), '192.168.1.5');
  assert.ok(new Date(parsed.validTo) > new Date());
  createSecureContext({ key, cert });
});

test('tiefer: team digs, buys, restarts with cores and keeps the save', () => {
  let clock = 1e12;
  const game = new DigGame(null, Math.random, () => clock);
  const a = game.addPlayer('Anna', { token: 'a' });
  const b = game.addPlayer('Ben', { token: 'b' });
  game.receive(a.id, { t: 'buy', id: 'f1' });
  assert.deepEqual(a.profile.levels, {}, 'nothing without gold');
  a.profile.gold = 1e9;
  for (const id of ['f4', '__proto__', 'constructor', 7, null]) {
    game.receive(a.id, { t: 'buy', id });
  }
  assert.deepEqual(a.profile.levels, {}, 'locked and unknown skills are refused');
  game.receive(a.id, { t: 'buy', id: 'f1', n: 10 });
  assert.equal(a.profile.levels.f1, 10);
  assert.ok(a.profile.gold < 1e9);
  for (const n of [1e9, -5, 0.5, 'x', undefined]) {
    game.receive(b.id, { t: 'hit', n });
  }
  assert.ok(b.budget >= 0);
  for (let i = 0; i < 60 * 60; i++) {
    clock += 1000 / 60;
    if (i % 12 === 0) {
      game.receive(a.id, { t: 'hit', n: 1, w: true });
    }
    game.step(1 / 60);
    if (i % 6 === 0) {
      assert.ok(!JSON.stringify([{ ...game.snapshot(), beetle: 0 }, game.personal(a.id) ?? 0]).includes('null'));
    }
  }
  assert.ok(game.best > 5);
  assert.ok(b.profile.gold > 0, 'everybody earns');
  game.receive(b.id, { t: 'stats' });
  const { stats } = game.personal(b.id);
  assert.equal(stats[0].name, 'Anna');
  const blocks = stats.reduce((sum, entry) => sum + entry.total[0], 0);
  assert.ok(Math.abs(blocks - (game.blocks + 1 - game.hp / game.maxHp)) < 0.01, 'shares add up to the blocks dug');

  const copy = new DigGame(JSON.parse(JSON.stringify(game.save())), Math.random, () => clock);
  const back = copy.addPlayer('anna', { token: 'other-tab' });
  assert.equal(back.profile.levels.f1, 10, 'found by name');
  assert.equal(copy.layer, game.layer);
  assert.notEqual(copy.addPlayer('Anna').profile, back.profile, 'a profile is never used twice');
  assert.doesNotThrow(() => new DigGame({ world: { layer: 'x' }, profiles: [null, {}, { token: 't', levels: { nope: 3, f1: 1e9 } }] }).step(1));

  game.best = game.goalLayer();
  game.receive(a.id, { t: 'vote' });
  assert.equal(game.runs, 0, 'needs a majority');
  game.receive(b.id, { t: 'vote' });
  assert.equal(game.runs, 1);
  assert.ok(a.profile.cores > 0 && !a.profile.levels.f1);
  game.receive(a.id, { t: 'buy', id: 'k1' });
  assert.equal(a.profile.levels.k1, 1);
});

test('tiefer: every skill can be reached and affects a known stat', () => {
  const base = sumStats({});
  const reached = new Set();
  for (let round = 0; round < 80; round++) {
    for (const entry of Object.values(TREE)) {
      if (entry.needs.length === 0 || entry.needs.some((need) => reached.has(need))) {
        reached.add(entry.id);
      }
    }
  }
  assert.equal(reached.size, Object.keys(TREE).length);
  const places = Object.values(TREE);
  for (const entry of places) {
    assert.ok(entry.stat in base, entry.stat);
    assert.notEqual(sumStats({ [entry.id]: 1 })[entry.stat], base[entry.stat], entry.id);
    assert.ok(places.every((o) => o === entry || Math.hypot(o.x - entry.x, o.y - entry.y) > 80), `${entry.id} overlaps`);
  }
});

test('tiefer: a break costs nobody their skills, and latecomers get skills as well as gold', () => {
  const game = new DigGame();
  const [a, b] = ['Anna', 'Ben'].map((name) => game.addPlayer(name, { token: `user:${name}` }));
  Object.assign(a.profile, { levels: { f1: 5, f2: 1 }, gold: 100, earned: 1000 });
  game.best = game.goalLayer();
  game.receive(a.id, { t: 'vote' });
  game.removePlayer(b.id);
  assert.equal(game.runs, 0, 'leaving is no vote');
  assert.deepEqual(a.profile.levels, { f1: 5, f2: 1 });
  const late = game.addPlayer('Cleo', { token: 'user:c' });
  assert.deepEqual([late.profile.levels, late.profile.gold], [{ f1: 3, f2: 1 }, 50]);
  for (const p of [a, late]) {
    game.receive(p.id, { t: 'vote' });
  }
  assert.equal(game.runs, 1);
  const back = new DigGame(JSON.parse(JSON.stringify(game.save()))).addPlayer('Ben', { token: 'user:Ben' });
  assert.ok(back.welcome.cores > 0, 'whoever was away is told about the new run');
});
