import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { request } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { CryptGame } from '../src/crypt-game.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const wait = (ms) => new Promise((done) => setTimeout(done, ms));
const PASSWORD = 'test-pass-1';

/** Starts servers on a fresh data folder and offers the requests the tests need. */
async function launch(t, port, prepare = () => {}) {
  const folder = mkdtempSync(join(tmpdir(), 'spieleabend-'));
  prepare(folder);
  const base = `http://localhost:${port}`;
  const world = { base, port, folder, output: '' };
  let server;
  world.start = async () => {
    server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), SAVE_DIR: folder }, stdio: ['ignore', 'pipe', 'inherit'] });
    world.output = '';
    server.stdout.on('data', (chunk) => {
      world.output += chunk;
    });
    for (let i = 0; i < 100; i++) {
      try {
        await fetch(`${base}/health`);
        return;
      } catch {
        await wait(100);
      }
    }
    throw new Error('server did not start');
  };
  world.stop = async () => {
    const gone = new Promise((done) => server.once('exit', done));
    server.kill();
    await gone;
  };
  t.after(async () => {
    await world.stop();
    rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  });
  world.post = (action, data, headers = {}) => fetch(`${base}/account/${action}`, { method: 'POST', headers: { origin: base, ...headers }, body: JSON.stringify(data) });
  world.cookieOf = (response) => response.headers.getSetCookie().map((entry) => entry.split(';')[0]).join('; ');
  world.sign = async (action, name, more = {}) => {
    const response = await world.post(action, { name, password: PASSWORD, ...more });
    assert.equal(response.status, 200, await response.text());
    return world.cookieOf(response);
  };
  world.api = async (path, data, cookie = '') => {
    const response = await fetch(`${base}/${path}`, data ? { method: 'POST', headers: { origin: base, cookie }, body: JSON.stringify(data) } : { headers: { cookie } });
    return { status: response.status, ...(await response.json()) };
  };
  world.admin = async () => world.cookieOf(await world.post('signin', { name: 'admin', password: world.output.match(/Passwort: (\S+)/)[1] }));
  /** Sends a path exactly as written; `fetch` would clean it up. */
  world.raw = (path, { method = 'GET', headers = {} } = {}) => new Promise((done, fail) => {
    const req = request({ port, path, method, headers }, (res) => {
      let body = '';
      res.on('data', (chunk) => {
        body += chunk;
      });
      res.on('end', () => done({ status: res.statusCode, headers: res.headers, body }));
    });
    req.on('error', fail);
    req.end(method === 'POST' ? '[]' : undefined);
  });
  /** Joins a game; the answer is the first personal message, a refusal, or `closed`. */
  world.play = (path, cookie, name = 'X') => new Promise((done) => {
    const socket = new WebSocket(`ws://localhost:${port}/${path}`, { headers: { cookie } });
    const closed = new Promise((end) => {
      socket.onclose = () => {
        end(true);
        done({ t: 'closed' });
      };
    });
    socket.onerror = () => {};
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'hi') {
        socket.send(JSON.stringify({ t: 'join', name, token: 'user:1' }));
      } else if (message.t === 'you' && !path.startsWith('keller')) {
        done({ ...message, socket, closed });
      } else if (message.t === 'me' || message.t === 'denied') {
        done({ ...message, socket, closed });
      }
    };
  });
  /** Joins and leaves again. */
  world.visit = async (...args) => {
    const result = await world.play(...args);
    result.socket?.close();
    await result.closed;
    return result;
  };
  world.lobbyOf = async (cookie, game = '') => (await world.api('social/own', { game }, cookie)).link.split('=')[1];
  world.befriend = async (one, two, nameOfTwo) => {
    assert.equal((await world.api('social/friend', { name: nameOfTwo }, one)).status, 200);
    const { friends } = await world.api('social', null, two);
    assert.equal((await world.api('social/accept', { id: friends.find(({ state }) => state === 'asks').id }, two)).status, 200);
  };
  await world.start();
  return world;
}

const inTime = (promise) => Promise.race([promise, wait(4000).then(() => false)]);

test('wall: without a valid session there is nothing but the login', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3300 + Math.floor(Math.random() * 40));
  const cookie = await w.sign('signup', 'Anna');
  const code = await w.lobbyOf(cookie);
  const forged = [
    '', 'spieleabend.session_token=abc', `spieleabend.session_token=${'a'.repeat(32)}.${'b'.repeat(43)}=`,
    cookie.replace(/.(?=\.)/, (letter) => (letter === 'x' ? 'y' : 'x')), cookie.replace(/\.[^;]*/, ''), cookie.replace(/=.*/, '=null'),
  ];
  const games = ['rausschmiss', 'snake', 'rennen', 'tiefer', 'kapelle', 'platten', 'hoeher', 'keller'];
  const paths = [
    '/', '/lobby', '/lobby.js', '/social.js', '/freunde', '/verwaltung', '/social', '/admin', '/status', '/stream', `/stream/keller~${code}`, '/gibt-es-nicht', '/KELLER', '/keller/',
    '/./keller.js', '/konto/../keller.js', '/%6beller.js', '/health/../keller.js', '/account/../keller.js', '/konto/', '/account/x', 'http://localhost/keller.js', '/server.js', '/save/accounts.db',
    ...games.flatMap((game) => [`/${game}`, `/${game}.js`, `/${game}?lobby=${code}`]),
  ];
  for (const path of paths) {
    for (const accept of ['*/*', 'text/html']) {
      const { status, body, headers } = await w.raw(path, { headers: { accept } });
      assert.equal(status, accept === 'text/html' ? 302 : 401, path);
      assert.ok(body.length < 30, `${path} gives nothing away`);
      if (status === 302) {
        assert.match(headers.location, /^\/konto\?zu=/);
      }
    }
  }
  for (const bad of forged) {
    assert.equal((await w.raw('/keller.js', { headers: { cookie: bad } })).status, 401, bad);
    assert.equal((await w.play(`keller~${code}`, bad)).t, 'closed', bad);
    assert.equal((await w.raw(`/stream/keller~${code}`, { headers: { cookie: bad } })).status, 401);
  }
  for (const path of ['/social/own', '/social/search', '/admin/signup', '/admin/reset', '/send/x', '/account/password', '/account/signout', '/account/delete', '/keller']) {
    assert.equal((await w.raw(path, { method: 'POST', headers: { origin: w.base } })).status, 401, path);
  }
  for (const path of ['//', '/\\', '//keller.js', 'http://']) {
    assert.ok((await w.raw(path)).status >= 400, path);
  }
  const page = await w.raw('/konto');
  assert.equal(page.status, 200);
  assert.doesNotMatch(page.body, /Verwaltung|social\.js|keller/i);
  assert.equal(page.headers['x-frame-options'], 'DENY');
  assert.deepEqual(await w.api('account'), { status: 200, name: '', open: true });

  // The same addresses work with an account, except for the administration.
  assert.equal((await w.raw('/keller.js', { headers: { cookie } })).status, 200);
  assert.equal((await w.raw('/keller', { headers: { cookie } })).headers.location, '/lobby?spiel=keller', 'games only exist in lobbies');
  assert.equal((await w.raw('/verwaltung', { headers: { cookie } })).status, 404);
  assert.doesNotMatch((await w.raw('/', { headers: { cookie } })).body, /verwaltung/i);
  assert.equal((await w.api('admin', null, cookie)).status, 403);
  for (const action of ['signup', 'invite', 'reset', 'remove', 'adopt']) {
    assert.equal((await w.api(`admin/${action}`, { open: true, id: 'x' }, cookie)).status, 403);
  }
  assert.equal((await w.raw('/', { headers: { cookie: await w.admin() } })).body.includes('href="/verwaltung"'), true);
  assert.equal((await w.play('keller', cookie)).t, 'denied', 'no public rounds');
  assert.equal((await w.post('signin', { name: 'Anna', password: PASSWORD }, { origin: 'http://evil.example' })).status, 403);

  // Somebody else cannot send in the name of a stream.
  const other = await w.sign('signup', 'Kim');
  const abort = new AbortController();
  const stream = await fetch(`${w.base}/stream/keller~${code}`, { headers: { cookie }, signal: abort.signal });
  const { value } = await stream.body.getReader().read();
  const { stream: id } = JSON.parse(Buffer.from(value).toString().slice(6).split('\n')[0]);
  const push = (as) => w.raw(`/send/${id}`, { method: 'POST', headers: { cookie: as } });
  assert.deepEqual([(await push(cookie)).status, (await push(other)).status, (await push('')).status], [204, 400, 401]);
  abort.abort();

  const tries = [];
  for (let i = 0; i < 25; i++) {
    tries.push((await w.post('signin', { name: 'Anna', password: `falsch-${i}` })).status);
  }
  assert.equal(tries.at(-1), 429, 'guessing passwords is slowed down');
});

test('sessions: a running game ends together with the session, the friendship or the account', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3345 + Math.floor(Math.random() * 40));
  const anna = await w.sign('signup', 'Anna');
  const phone = await w.sign('signin', 'Anna');
  const ben = await w.sign('signup', 'Ben');
  const admin = await w.admin();
  const code = await w.lobbyOf(anna, 'snake');
  const room = `snake~${code}`;
  await w.befriend(anna, ben, 'Ben');

  let first = await w.play(room, phone);
  await w.post('signout', {}, { cookie: phone });
  assert.equal(await inTime(first.closed), true, 'signed out');
  assert.equal((await w.play(room, phone)).t, 'closed', 'the old cookie is worthless');
  first = await w.play(room, anna);

  const benId = (await w.api('social', null, anna)).friends[0].id;
  let guest = await w.play(room, ben);
  assert.equal(guest.t, 'you');
  assert.equal((await w.api('social', null, anna)).friends[0].status, 'game');
  await w.api('social/kick', { code, id: benId }, anna);
  assert.equal(await inTime(guest.closed), true, 'thrown out');
  assert.equal((await w.play(room, ben)).t, 'denied');
  await w.api('social/invite', { id: benId }, anna);
  guest = await w.play(room, ben);
  await w.api('social/unfriend', { id: benId }, anna);
  assert.equal(await inTime(guest.closed), true, 'no longer friends');
  assert.equal((await w.play(room, ben)).t, 'denied');
  await w.befriend(anna, ben, 'Ben');

  guest = await w.play(room, ben);
  const { password } = await w.api('admin/reset', { id: benId }, admin);
  assert.equal(await inTime(guest.closed), true, 'password reset');
  assert.equal((await w.post('signin', { name: 'Ben', password: PASSWORD })).status, 401);
  const again = w.cookieOf(await w.post('signin', { name: 'Ben', password }));
  guest = await w.play(room, again);
  assert.equal((await w.api('admin/remove', { id: benId }, admin)).status, 200);
  assert.equal(await inTime(guest.closed), true, 'account deleted');
  assert.equal((await w.api('social', null, anna)).friends.length, 0);
  assert.equal((await w.raw('/', { headers: { cookie: again } })).status, 401);
  assert.equal(first.socket.readyState, WebSocket.OPEN, 'everybody else plays on');
  const self = (await w.api('admin', null, admin)).accounts.find((entry) => entry.admin).id;
  assert.equal((await w.api('admin/remove', { id: self }, admin)).status, 400, 'the administrator cannot delete itself');
  first.socket.close();
});

test('accounts and lobbies: progress, invitations, friends and saved games survive a restart', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3390 + Math.floor(Math.random() * 40), (folder) => {
    writeFileSync(join(folder, 'keller.json'), JSON.stringify({ record: 3, profiles: [{ token: 'old', name: 'Erdnuss 27', gold: 321, kind: 'magier', forever: {} }] }));
    writeFileSync(join(folder, 'tiefer.json'), JSON.stringify({}));
  });
  assert.match(w.output, /Name: {5}admin\n {3}Passwort: \S{8,}/);
  assert.equal((await w.post('signup', { name: 'Jörg', password: 'kurz123' })).status, 400);
  const created = await w.post('signup', { name: 'Jörg', password: PASSWORD });
  assert.match(created.headers.getSetCookie().join(), /HttpOnly.*SameSite=Lax/i);
  let cookie = w.cookieOf(created);
  assert.match((await (await w.post('signup', { name: 'jörg', password: PASSWORD })).json()).code, /ALREADY/);

  const code = await w.lobbyOf(cookie, 'keller');
  const room = `keller~${code}`;
  assert.equal((await w.visit(room, cookie, 'Erdnuss 27')).gold, 321, 'old progress moves to the account');
  const second = await w.sign('signin', 'JÖRG');
  assert.equal((await w.visit(room, second, 'Anderer')).gold, 321, 'other device, other player name');

  // The administrator closes the registration; every invitation works exactly once.
  const admin = await w.admin();
  assert.equal((await w.api('admin/signup', { open: false }, admin)).status, 200);
  assert.equal((await (await w.post('signup', { name: 'Kim', password: PASSWORD })).json()).code, 'INVITE_NEEDED');
  await w.api('admin/invite', {}, admin);
  const [ticket] = (await w.api('admin', null, admin)).invites;
  assert.equal((await w.post('signup', { name: 'Jörg', password: PASSWORD, code: ticket })).status, 400, 'a failed attempt does not use up the code');
  const both = await Promise.all(['Kim', 'Alex'].map((name) => w.post('signup', { name, password: PASSWORD, code: ` ${ticket.toLowerCase().slice(0, 5)}-${ticket.slice(5)}` })));
  assert.deepEqual(both.map((response) => response.status).sort(), [200, 403]);
  const kim = w.cookieOf(both.find((response) => response.status === 200));
  const { name: kimName } = await w.api('account', null, kim);
  assert.deepEqual((await w.api('admin', null, admin)).invites, [], 'a used code disappears');
  assert.deepEqual((await w.api('social', null, admin)).news.map(({ kind, name, fresh }) => [kind, name, fresh]), [['joined', kimName, true]]);

  await w.api('admin/signup', { open: true }, admin);
  await w.api('admin/invite', {}, admin);
  const [spare] = (await w.api('admin', null, admin)).invites;
  await w.sign('signup', 'Lea', { code: spare });
  assert.deepEqual((await w.api('admin', null, admin)).invites, [], 'also used up while the registration is open');

  // Only confirmed friends get in.
  assert.equal((await w.visit(room, kim)).t, 'denied');
  assert.equal((await w.api('social/enter', { code }, kim)).status, 400);
  assert.match((await w.api(`social?lobby=${code}`, null, kim)).lobby.error, /nicht offen/);
  assert.deepEqual((await w.api('social/search', { name: 'jÖr' }, kim)).found.map(({ name, state }) => [name, state]), [['Jörg', '']]);
  assert.equal((await w.api('social/friend', { name: 'JÖRG' }, kim)).status, 200);
  assert.equal((await w.visit(room, kim)).t, 'denied', 'a request alone is not enough');
  const { friends: [{ id: kimId, state }] } = await w.api('social', null, cookie);
  assert.equal(state, 'asks');
  const news = async (as) => (await w.api('social', null, as)).news.map(({ kind, fresh }) => [kind, fresh]);
  assert.deepEqual(await news(cookie), [['asked', true]]);
  await w.api('social/read', {}, cookie);
  assert.deepEqual(await news(cookie), [['asked', false]]);
  assert.equal((await w.api('social/accept', { id: kimId }, kim)).status, 400, 'nobody can confirm the own request');
  assert.equal((await w.api('social/invite', { id: kimId }, cookie)).status, 400, 'no invitations for strangers');
  assert.equal((await w.api('social/accept', { id: kimId }, cookie)).status, 200);
  assert.deepEqual(await news(kim), [['accepted', true]]);
  assert.equal((await w.visit(room, kim)).t, 'me');
  await w.api('social/leave', { code }, kim);
  await w.api('social/access', { code, access: 'invite' }, cookie);
  assert.equal((await w.visit(room, kim)).t, 'denied', 'friends need an invitation now');
  await w.api('social/invite', { id: kimId }, cookie);
  assert.equal((await w.api('social', null, kim)).invitations[0].owner, 'Jörg');
  assert.deepEqual(await news(kim), [['invited', true], ['accepted', true]]);
  await w.api('social/read', { remove: true }, kim);
  assert.deepEqual(await news(kim), []);
  assert.equal((await w.visit(room, kim)).t, 'me');
  for (const [action, data] of [['game', { game: 'snake' }], ['access', { access: 'friends' }], ['level', { level: 3 }], ['start', {}], ['kick', { id: kimId }]]) {
    assert.equal((await w.api(`social/${action}`, { code, ...data }, kim)).status, 400, `${action} is only for the host`);
  }

  // Every game remembers its own difficulty.
  for (const level of [4, -1, 1.5, '2', null]) {
    assert.equal((await w.api('social/level', { code, level }, cookie)).status, 400);
  }
  await w.api('social/level', { code, level: 3 }, cookie);
  const levelNow = async () => (await w.api(`social?lobby=${code}`, null, cookie)).lobby.level;
  assert.equal(await levelNow(), 3);
  await w.api('social/game', { code, game: 'snake' }, cookie);
  assert.equal(await levelNow(), 1);
  await w.api('social/game', { code, game: 'keller' }, cookie);
  assert.equal(await levelNow(), 3);

  // Several saved games per game, and the gold counts in all of them.
  const saves = async () => (await w.api(`social?lobby=${code}`, null, cookie)).lobby.saves;
  const [old] = await saves();
  assert.equal(old.people.split(', ').sort().join(), ['Jörg', kimName].sort().join());
  assert.equal((await w.api('social/choose', { id: old.id }, kim)).status, 400);
  assert.equal((await w.api('social/delete', { id: old.id }, kim)).status, 400);
  assert.equal((await w.api('social/create', { game: 'keller', name: '  Mit   Kim ' }, cookie)).status, 200);
  assert.deepEqual((await saves()).map(({ name, chosen }) => [name, chosen]), [['Spielstand 1', false], ['Mit Kim', true]]);
  assert.equal((await w.api('social/create', { game: 'snake' }, cookie)).status, 400, 'nothing to save there');
  assert.equal((await w.visit(room, cookie)).gold, 321);
  const running = await w.play(room, cookie);
  await w.api('social/choose', { id: old.id }, cookie);
  assert.equal(running.socket.readyState, WebSocket.OPEN, 'choosing alone does not interrupt anybody');
  await w.api('social/start', { code }, cookie);
  assert.equal(await inTime(running.closed), true, 'starting another saved game moves everybody');
  await w.visit(room, cookie);
  const other = (await saves())[1].id;
  await w.api('social/delete', { id: other }, cookie);
  assert.equal((await saves()).length, 1);

  // The old public round goes to one account.
  assert.deepEqual((await w.api('admin', null, admin)).old, ['tiefer', 'keller']);
  assert.equal((await w.api('admin/adopt', { id: kimId }, admin)).status, 200);
  assert.deepEqual((await w.api('admin', null, admin)).old, []);
  const kimLobby = await w.lobbyOf(kim, 'tiefer');
  assert.equal((await w.api(`social?lobby=${kimLobby}`, null, kim)).lobby.saves[0].name, 'Alte gemeinsame Runde');

  await wait(5500);
  assert.ok(!existsSync(join(w.folder, `spielstand-${other}.json`)));
  assert.ok(readdirSync(w.folder).some((name) => name.startsWith('spielstand-')));
  await w.stop();
  await w.start();
  assert.ok(!w.output.includes('Passwort'), 'the password is shown only once');
  assert.equal((await w.visit(room, cookie)).gold, 321, 'lobby and gold survive');
  assert.equal((await saves())[0].id, old.id);
  assert.equal((await w.post('password', { password: PASSWORD, next: 'test-pass-2' }, { cookie: second })).status, 200);
  assert.equal((await w.post('signin', { name: 'Jörg', password: PASSWORD })).status, 401);
  assert.equal((await w.visit(room, cookie)).t, 'closed', 'a new password ends the other sessions');
  cookie = await w.sign('signin', 'Jörg', { password: 'test-pass-2' });
  assert.equal((await w.visit(room, cookie)).gold, 321);
});

test('lobbies: groups never mix, and the chat stays inside', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3440 + Math.floor(Math.random() * 40));
  const [anna, ben, cleo, dora] = await Promise.all(['Anna', 'Ben', 'Cleo', 'Dora'].map((name) => w.sign('signup', name)));
  const befriend = async (a, b, name) => {
    await w.api('social/friend', { name }, a);
    const { friends } = await w.api('social', null, b);
    await w.api('social/accept', { id: friends.find(({ state }) => state === 'asks').id }, b);
  };
  await befriend(anna, ben, 'Ben');
  await befriend(cleo, dora, 'Dora');
  await befriend(ben, cleo, 'Cleo');
  const first = await w.lobbyOf(anna, 'snake');
  const second = await w.lobbyOf(cleo, 'snake');
  const view = async (code, as) => (await w.api(`social?lobby=${code}`, null, as)).lobby;

  // Both groups play the same game at the same time, one after the other all seven.
  const listen = (path, cookie, name) => new Promise((done) => {
    const socket = new WebSocket(`ws://localhost:${w.port}/${path}`, { headers: { cookie } });
    const seen = { socket, names: [], bye: '' };
    seen.closed = new Promise((end) => {
      socket.onclose = () => end(true);
    });
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'hi') {
        socket.send(JSON.stringify({ t: 'join', name }));
      } else if (message.t === 'info') {
        seen.names = message.players.filter(({ bot }) => !bot).map((player) => player.name);
      } else if (message.t === 'bye') {
        seen.bye = message.text;
      } else if (message.t === 'you') {
        done(seen);
      }
    };
  });
  await Promise.all(['rausschmiss', 'snake', 'rennen', 'tiefer', 'kapelle', 'platten', 'hoeher', 'keller'].map(async (game) => {
    const people = await Promise.all([listen(`${game}~${first}`, anna, 'Anna'), listen(`${game}~${first}`, ben, 'Ben'), listen(`${game}~${second}`, cleo, 'Cleo'), listen(`${game}~${second}`, dora, 'Dora')]);
    await wait(400);
    const names = people.map((person) => person.names.filter((name) => ['Anna', 'Ben', 'Cleo', 'Dora'].includes(name)).sort().join());
    assert.deepEqual(names, ['Anna,Ben', 'Anna,Ben', 'Cleo,Dora', 'Cleo,Dora'], game);
    people.forEach(({ socket }) => socket.close());
  }));

  // Messages reach the own lobby only, and only from people inside.
  const line = async (code, cookie) => {
    const socket = new WebSocket(`ws://localhost:${w.port}/chat~${code}`, { headers: { cookie } });
    const texts = [];
    socket.onmessage = ({ data }) => texts.push(JSON.parse(data).text);
    await new Promise((done) => {
      socket.onopen = done;
    });
    return texts;
  };
  const [atBen, atDora, spying] = await Promise.all([line(first, ben), line(second, dora), line(second, ben)]);
  assert.equal((await w.api('social/say', { code: first, text: `  Hallo\n\u202e<b>du</b> ${'x'.repeat(300)}` }, anna)).status, 200);
  assert.equal((await w.api('social/say', { code: second, text: 'geheim' }, dora)).status, 200);
  assert.equal((await w.api('social/say', { code: second, text: 'Hi' }, anna)).code, 'ELSEWHERE');
  assert.equal((await w.api('social/say', { code: second, text: 'Hi' }, ben)).code, 'ELSEWHERE', 'a friend, but in another lobby');
  for (const text of ['', ' \n ', 5, null, {}]) {
    assert.equal((await w.api('social/say', { code: first, text }, anna)).status, 400);
  }
  await wait(200);
  assert.equal(atBen.length, 1);
  assert.match(atBen[0], /^Hallo <b>du<\/b> x+$/);
  assert.equal(atBen[0].length, 200);
  assert.deepEqual(atDora, ['geheim']);
  assert.deepEqual(spying, []);
  assert.deepEqual((await view(second, ben)).chat, []);
  const burst = await Promise.all(Array.from({ length: 12 }, () => w.api('social/say', { code: first, text: 'spam' }, ben)));
  assert.ok(burst.filter(({ code }) => code === 'TOO_FAST').length >= 5);

  // Sounds go along with a message, ideas go to the administrator.
  await wait(3500);
  await w.api('social/say', { code: first, text: 'Tröte', sound: 'troete' }, ben);
  await w.api('social/say', { code: first, text: 'Hm', sound: '<script>' }, anna);
  assert.deepEqual((await view(first, anna)).chat.slice(-2).map(({ sound }) => sound), ['troete', '']);
  const admin = await w.admin();
  assert.equal((await w.api('social/wish', { text: ' Mehr\nKonfetti ', game: 'keller' }, ben)).status, 200);
  assert.equal((await w.api('social/wish', { text: ' ' }, ben)).status, 400);
  const [idea] = (await w.api('admin', null, admin)).wishes;
  assert.deepEqual([idea.name, idea.game, idea.text], ['Ben', 'keller', 'Mehr Konfetti']);
  assert.equal((await w.api('social', null, admin)).news[0].kind, 'wish');
  assert.equal((await w.api('admin/done', { id: idea.id }, ben)).status, 403);
  await w.api('admin/done', { id: idea.id }, admin);
  assert.deepEqual((await w.api('admin', null, admin)).wishes, []);
  assert.equal((await w.api('social', null, ben)).news[0].kind, 'done');
  const flood = await Promise.all(Array.from({ length: 12 }, (_, i) => w.api('social/wish', { text: `Idee ${i}` }, dora)));
  assert.equal(flood.filter(({ code }) => code === 'TOO_MANY_WISHES').length, 2);

  // Entering another lobby ends the game in the old one and hides what was said before.
  const playing = await listen(`snake~${first}`, ben, 'Ben');
  await w.api('social/enter', { code: second }, ben);
  assert.equal(await inTime(playing.closed), true);
  assert.match(playing.bye, /anderen Lobby/);
  assert.equal((await view(first, ben)).inside, false);
  assert.deepEqual((await view(first, anna)).members.map(({ name }) => name), ['Anna']);
  const now = await view(second, ben);
  assert.deepEqual([now.inside, now.chat], [true, []]);
  await w.api('social/say', { code: second, text: 'Willkommen' }, cleo);
  assert.deepEqual((await view(second, ben)).chat.map(({ text }) => text), ['Willkommen']);
  assert.deepEqual((await view(second, dora)).chat.map(({ text }) => text), ['geheim', 'Willkommen']);
  assert.match((await w.api('social/home', {}, ben)).link, new RegExp(second), 'back to the friends');
});

test('songs: files of the DJ game stay with the people in the room', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3500 + Math.floor(Math.random() * 40));
  const [anna, ben, cleo] = [await w.sign('signup', 'Anna'), await w.sign('signup', 'Ben'), await w.sign('signup', 'Cleo')];
  await w.befriend(anna, ben, 'Ben');
  const room = `platten~${await w.lobbyOf(anna, 'platten')}`;
  const data = Buffer.from(Array.from({ length: 5000 }, (_, i) => i % 251));
  const upload = (cookie, { path = room, body = data, origin = w.base } = {}) => fetch(`${w.base}/song/${path}`, { method: 'POST', headers: { cookie, origin }, body });
  const load = (cookie, id, path = room) => fetch(`${w.base}/song/${path}/${id}`, { headers: { cookie }, redirect: 'manual' });

  assert.equal((await upload(anna)).status, 403, 'nobody is playing yet');
  const [first, second] = [await w.play(room, anna, 'Anna'), await w.play(room, ben, 'Ben')];
  assert.equal((await upload('')).status, 401);
  assert.equal((await upload(cleo)).status, 403);
  assert.equal((await upload(anna, { origin: 'https://evil.example' })).status, 403);
  assert.equal((await upload(anna, { body: '' })).status, 413);
  for (const path of ['__proto__', 'constructor', 'keller~x', 'platten~XXXX', '']) {
    assert.equal((await upload(anna, { path })).status, 403, path);
  }
  const answer = await upload(anna);
  assert.equal(answer.status, 200);
  const { id } = await answer.json();
  const copy = await load(ben, id);
  assert.equal(copy.headers.get('content-type'), 'application/octet-stream');
  assert.equal(copy.headers.get('content-disposition'), 'attachment');
  assert.deepEqual(Buffer.from(await copy.arrayBuffer()), data);
  assert.equal((await load(ben, 'x')).status, 404);
  assert.equal((await load(cleo, id)).status, 403);
  assert.equal((await load('', id)).status, 401);
  second.socket.close();
  await second.closed;
  await wait(200);
  assert.equal((await load(ben, id)).status, 403, 'leaving ends the access');
  first.socket.close();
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

test('saved games: the first start fixes the group for good', { timeout: 60000 }, async (t) => {
  const w = await launch(t, 3560 + Math.floor(Math.random() * 40));
  const [anna, ben, cleo] = [await w.sign('signup', 'Anna'), await w.sign('signup', 'Ben'), await w.sign('signup', 'Cleo')];
  await w.befriend(anna, ben, 'Ben');
  await w.befriend(anna, cleo, 'Cleo');
  const code = await w.lobbyOf(anna, 'keller');
  const room = `keller~${code}`;
  const view = async (as) => (await w.api(`social?lobby=${code}`, null, as)).lobby;
  await w.api('social/enter', { code }, ben);
  await view(ben);
  assert.deepEqual([(await view(anna)).crew, (await view(anna)).fixes], [null, true]);
  await w.api('social/start', { code }, anna);
  const [save] = (await view(anna)).saves;
  assert.deepEqual([save.locked, save.people.split(', ').sort()], [true, ['Anna', 'Ben']]);

  const names = (cookie) => new Promise((done) => {
    const socket = new WebSocket(`ws://localhost:${w.port}/${room}`, { headers: { cookie } });
    socket.onmessage = ({ data }) => {
      const message = JSON.parse(data);
      if (message.t === 'hi') {
        socket.send(JSON.stringify({ t: 'join', name: 'Falscher Name' }));
      } else if (message.t === 'info' && message.players.length > 0) {
        done(message.players.map(({ name }) => name));
        socket.close();
      }
    };
  });
  assert.ok((await names(ben)).includes('Ben'), 'the name of the account counts');
  assert.equal((await w.visit(room, cleo)).t, 'denied');
  assert.match((await w.visit(room, cleo)).text, /fest zu: Anna, Ben/);
  await w.api('social/start', { code }, anna);
  assert.equal((await view(anna)).crew.length, 2, 'starting again adds nobody');

  await w.api('social/create', { game: 'keller', name: 'Zu dritt' }, anna);
  assert.equal((await view(cleo)).crew, null);
  assert.equal((await w.visit(room, cleo)).t, 'me', 'a new saved game is open for a new group');
  await w.api('social/game', { code, game: 'snake' }, anna);
  await w.api('social/start', { code }, anna);
  assert.equal((await w.visit(`snake~${code}`, ben)).t, 'you', 'games without progress stay open');
});
