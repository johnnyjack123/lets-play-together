import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CryptGame } from '../src/crypt-game.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

test('accounts: progress belongs to the account on every device and survives a restart', { timeout: 60000 }, async (t) => {
  const folder = mkdtempSync(join(tmpdir(), 'spieleabend-'));
  const port = 3300 + Math.floor(Math.random() * 90);
  const base = `http://localhost:${port}`;
  let server;
  const start = async () => {
    server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), SAVE_DIR: folder }, stdio: ['ignore', 'ignore', 'inherit'] });
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(`${base}/status`);
        return;
      } catch {
        await wait(100);
      }
    }
    throw new Error('server did not start');
  };
  const stop = async () => {
    const gone = new Promise((done) => server.once('exit', done));
    server.kill();
    await gone;
  };
  t.after(async () => {
    await stop();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  const post = (action, data, headers = {}) => fetch(`${base}/account/${action}`, { method: 'POST', headers: { origin: base, ...headers }, body: JSON.stringify(data) });
  const cookieOf = (response) => response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
  const goldOf = (name, token, cookie = '') => new Promise((done, fail) => {
    const socket = new WebSocket(`ws://localhost:${port}/keller`, { headers: { cookie } });
    socket.onerror = fail;
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'hi') {
        socket.send(JSON.stringify({ t: 'join', name, token }));
      } else if (message.t === 'me') {
        socket.close();
        done(message.gold);
      }
    };
  });

  writeFileSync(join(folder, 'keller.json'), JSON.stringify({ record: 3, profiles: [{ token: 'old', name: 'Erdnuss 27', gold: 321, kind: 'magier', forever: {} }] }));
  await start();
  assert.equal((await post('signup', { name: 'Jörg', password: '123' })).status, 400);
  assert.equal((await post('signup', { name: 'Jörg', password: 'geheim1' }, { origin: 'http://evil.example' })).status, 403);
  const created = await post('signup', { name: 'Jörg', password: 'geheim1' });
  assert.equal(created.status, 200, await created.text());
  assert.match(created.headers.getSetCookie().join(), /HttpOnly/i);
  const cookie = cookieOf(created);
  assert.equal((await (await fetch(`${base}/account`, { headers: { cookie } })).json()).name, 'Jörg');
  const taken = await post('signup', { name: 'jörg', password: 'geheim2' });
  assert.match((await taken.json()).code, /ALREADY/);
  assert.equal((await (await post('signin', { name: 'Jörg', password: 'falsch!' })).json()).code, 'INVALID_USERNAME_OR_PASSWORD');

  assert.equal(await goldOf('Erdnuss 27', 'device', cookie), 321, 'old progress moves to the account');
  await wait(100);
  assert.equal(await goldOf('Erdnuss 27', 'stranger'), 0, 'guests cannot take it by name');
  assert.equal(await goldOf('Erdnuss 27', `user:${1}`), 0);
  const second = cookieOf(await post('signin', { name: 'JÖRG', password: 'geheim1' }));
  await wait(100);
  assert.equal(await goldOf('Anderer', 'phone', second), 321, 'other device, other player name');
  for (let i = 0; i < 80 && !readFileSync(join(folder, 'keller.json'), 'utf8').includes('user:'); i++) {
    await wait(100);
  }
  await stop();
  await start();
  assert.equal(await goldOf('Jörg', 'x', cookie), 321, 'still signed in after a restart');
  const left = await post('signout', {}, { cookie });
  assert.equal(left.status, 200);
  assert.equal((await (await fetch(`${base}/account`, { headers: { cookie } })).json()).name, '');
});

test('crypt: an unfinished run continues after a restart with the same cards', () => {
  const game = new CryptGame();
  const p = game.addPlayer('Anna', { token: 'user:a' });
  const begin = (g, hero) => {
    g.receive(hero.id, { t: 'ready' });
    g.step(1 / 60);
  };
  begin(game, p);
  game.level = 4;
  p.cards = { kraft: 2 };
  p.picks = 1;
  p.offer = null;
  game.nextFloor();
  game.removePlayer(p.id);
  assert.equal(game.phase, 'camp');

  const again = new CryptGame(JSON.parse(JSON.stringify(game.save())));
  const back = again.addPlayer('Anna', { token: 'user:a' });
  assert.equal(again.info().resume, 2);
  begin(again, back);
  assert.equal(again.floor, 2);
  assert.equal(again.level, 4);
  assert.deepEqual(back.cards, { kraft: 2 });
  assert.equal(back.picks, 1);
  again.endRun();
  assert.equal(again.info().resume, 0);
  begin(again, back);
  assert.equal(again.floor, 1);
  assert.deepEqual(back.cards, {});
});
