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
  let output = '';
  const start = async () => {
    server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), SAVE_DIR: folder }, stdio: ['ignore', 'pipe', 'inherit'] });
    output = '';
    server.stdout.on('data', (chunk) => {
      output += chunk;
    });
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
  assert.match(output, /Name: {5}admin\n {3}Passwort: \S{8,}/);
  assert.equal((await post('signup', { name: 'Jörg', password: '123' })).status, 400);
  assert.equal((await post('signup', { name: 'Jörg', password: 'geheim1' }, { origin: 'http://evil.example' })).status, 403);
  const created = await post('signup', { name: 'Jörg', password: 'geheim1' });
  assert.equal(created.status, 200, await created.text());
  assert.match(created.headers.getSetCookie().join(), /HttpOnly/i);
  let cookie = cookieOf(created);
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
  // The administrator closes the registration; every invitation works exactly once.
  const adminCookie = cookieOf(await post('signin', { name: 'admin', password: output.match(/Passwort: (\S+)/)[1] }));
  const api = async (action, data, as) => {
    const response = await fetch(`${base}/social/${action}`, data ? { method: 'POST', headers: { origin: base, cookie: as }, body: JSON.stringify(data) } : { headers: { cookie: as } });
    return { status: response.status, ...(await response.json()) };
  };
  assert.equal((await api('signup', { open: false }, cookie)).status, 403);
  assert.equal((await api('admin', null, cookie)).status, 403);
  assert.equal((await api('signup', { open: false }, adminCookie)).status, 200);
  assert.equal((await (await post('signup', { name: 'Kim', password: 'geheim3' })).json()).code, 'INVITE_NEEDED');
  await api('invite', {}, adminCookie);
  const [{ code }] = (await api('admin', null, adminCookie)).invites;
  assert.equal((await post('signup', { name: 'Jörg', password: 'geheim3', code })).status, 400, 'a failed attempt does not use up the code');
  const both = await Promise.all(['Kim', 'Alex'].map((name) => post('signup', { name, password: 'geheim3', code: ` ${code.toLowerCase().slice(0, 5)}-${code.slice(5)}` })));
  assert.deepEqual(both.map((response) => response.status).sort(), [200, 403]);
  const kim = cookieOf(both.find((response) => response.status === 200));
  const kimName = (await (await fetch(`${base}/account`, { headers: { cookie: kim } })).json()).name;
  assert.equal((await api('admin', null, adminCookie)).invites[0].user, kimName);

  // Lobbies for friends only
  const { link } = await api('lobby', { game: 'keller', access: 'friends' }, cookie);
  const path = link.slice(1).replace('?lobby=', '~');
  const visit = (as) => new Promise((done, fail) => {
    const socket = new WebSocket(`ws://localhost:${port}/${path}`, { headers: { cookie: as } });
    socket.onerror = fail;
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'hi') {
        socket.send(JSON.stringify({ t: 'join', name: 'X', token: '' }));
      } else if (message.t === 'me' || message.t === 'denied') {
        socket.close();
        done(message);
      }
    };
  });
  assert.equal((await visit(cookie)).gold, 321, 'gold counts in lobbies too');
  assert.equal((await visit(kim)).t, 'denied');
  assert.equal((await visit('')).t, 'denied');
  assert.equal((await api('friend', { name: 'JÖRG' }, kim)).status, 200);
  assert.equal((await visit(kim)).t, 'denied', 'a request alone is not enough');
  assert.equal((await api('lobby', null, kim)).lobbies.length, 0);
  const view = await api('', null, cookie);
  assert.equal(view.friends[0].state, 'asks');
  assert.equal((await api('accept', { id: view.friends[0].id }, kim)).status, 400, 'nobody can confirm the own request');
  assert.equal((await api('accept', { id: view.friends[0].id }, cookie)).status, 200);
  assert.equal((await visit(kim)).t, 'me');
  assert.equal((await api('', null, kim)).lobbies.length, 1);
  assert.equal((await api('unfriend', { id: view.friends[0].id }, cookie)).status, 200);
  assert.equal((await visit(kim)).t, 'denied');
  const lobby = path.split('~')[1];
  assert.equal((await api('access', { code: lobby, access: 'link' }, kim)).status, 400);
  assert.equal((await api('access', { code: lobby, access: 'link' }, cookie)).status, 200);
  assert.equal((await visit('')).t, 'me');
  await api('close', { code: lobby }, kim);
  assert.equal((await visit(cookie)).t, 'me', 'only the owner can close it');

  await stop();
  await start();
  assert.ok(!output.includes('Passwort'), 'the password is shown only once');
  assert.equal((await visit(cookie)).t, 'me', 'lobbies survive a restart');
  await api('close', { code: lobby }, cookie);
  assert.equal((await visit(cookie)).t, 'denied');
  assert.equal((await post('password', { password: 'geheim1', next: 'geheim9' }, { cookie: second })).status, 200);
  assert.equal((await post('signin', { name: 'Jörg', password: 'geheim1' })).status, 401);
  cookie = cookieOf(await post('signin', { name: 'Jörg', password: 'geheim9' }));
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
