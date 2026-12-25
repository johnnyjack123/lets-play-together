import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { accountOf, changeAccount, openAccounts } from './src/accounts.js';
import { accountPage } from './src/account-page.js';
import { friendsPage } from './src/friends-page.js';
import { GAME_NAMES } from './src/social.js';
import { createCertificate } from './src/cert.js';
import { Game } from './src/game.js';
import { runBand } from './src/band-client.js';
import { BandGame } from './src/band-game.js';
import { bandPage } from './src/band-page.js';
import { runDig } from './src/dig-client.js';
import { DigGame } from './src/dig-game.js';
import { digPage } from './src/dig-page.js';
import { TREE, skillCost } from './src/dig-tree.js';
import { runSky } from './src/sky-client.js';
import { PERKS, ROUTES, SkyGame, UPGRADES } from './src/sky-game.js';
import { skyPage } from './src/sky-page.js';
import { runCrypt } from './src/crypt-client.js';
import { createCryptArt } from './src/crypt-art.js';
import { CARDS, CLASSES, CryptGame, DEALS, FOREVER, QUIRKS } from './src/crypt-game.js';
import { cryptPage } from './src/crypt-page.js';
import { SnakeGame } from './src/snake-game.js';
import { acceptWebSocket } from './src/ws.js';
import { createQr } from './src/qr.js';
import { runClient } from './src/client.js';
import { createNetcode } from './src/netcode.js';
import { dashBlob, moveBlob, moveCar, moveHero, moveSnake, steerBlob } from './src/motion.js';
import { createKit } from './src/kit.js';
import { menuPage } from './src/menu-page.js';
import { page } from './src/page.js';
import { runRace } from './src/race-client.js';
import { RaceGame } from './src/race-game.js';
import { racePage } from './src/race-page.js';
import { runSnake } from './src/snake-client.js';
import { snakePage } from './src/snake-page.js';
import { deleteProgress, loadProgress, saveProgress } from './src/store.js';
import { buildTrack } from './src/track.js';

const STEP = 1 / 60;
const firstPort = Number(process.env.PORT) || 3000;
let port = firstPort;

const HTTPS_OFFSET = 443;
/** Behind a reverse proxy the address of the visitor is only known from its headers. */
const TRUST_PROXY = process.env.TRUST_PROXY === 'on';
const accounts = await openAccounts();
const { social } = accounts;

// The browser code is served from memory, so requests never touch the file system.
const html = 'text/html; charset=utf-8';
const javascript = 'text/javascript; charset=utf-8';
const shared = `'use strict';\nconst createQr = ${createQr};\nconst createKit = ${createKit};\n` +
  `const createNetcode = ${createNetcode};\n`;
/** Source text of shared functions, passed to the browser code as one object. */
const motion = `const motion = { ${[steerBlob, dashBlob, moveBlob, moveSnake, moveCar, moveHero].map((f) => `${f.name}: ${f}`).join(', ')} };\n`;
const routes = {
  '/': [html, menuPage],
  '/konto': [html, accountPage],
  '/freunde': [html, friendsPage],
  '/menu.js': [javascript, shared],
  '/rausschmiss': [html, page],
  '/rausschmiss.js': [javascript, `${shared}${motion}(${runClient})(createQr, createNetcode, motion);\n`],
  '/snake': [html, snakePage],
  '/snake.js': [javascript, `${shared}${motion}(${runSnake})(createKit, createQr, createNetcode, motion);\n`],
  '/rennen': [html, racePage],
  '/rennen.js': [javascript, `${shared}${motion}const buildTrack = ${buildTrack};\n(${runRace})(createKit, createQr, createNetcode, motion, buildTrack);\n`],
  '/kapelle': [html, bandPage],
  '/kapelle.js': [javascript, `${shared}(${runBand})(createKit, createQr);\n`],
  '/hoeher': [html, skyPage],
  '/hoeher.js': [javascript, `${shared}(${runSky})(createKit, createQr, ${JSON.stringify({ UPGRADES, PERKS, ROUTES })});\n`],
  '/keller': [html, cryptPage],
  '/keller.js': [javascript, `${shared}${motion}(${runCrypt})(createKit, createQr, createNetcode, motion, ${JSON.stringify({ CLASSES, CARDS, FOREVER, QUIRKS, DEALS })}, ${createCryptArt});\n`],
  '/tiefer': [html, digPage],
  '/tiefer.js': [javascript, `${shared}const skillCost = ${skillCost};\n(${runDig})(createKit, createQr, ${JSON.stringify(TREE)}, skillCost);\n`],
};

/** Identifies the browser code, so open pages notice an update after a restart. */
const build = createHash('sha256').update(JSON.stringify(routes)).digest('hex').slice(0, 12);

/** Creates a game; `saved` is its progress, `home` the public game of the same kind if this one belongs to a lobby. */
const createGame = {
  rausschmiss: () => new Game(),
  snake: () => new SnakeGame(),
  rennen: () => new RaceGame(),
  tiefer: (saved) => new DigGame(saved),
  kapelle: (saved) => new BandGame(saved),
  hoeher: (saved) => new SkyGame(saved),
  keller: (saved, home) => new CryptGame(saved, Math.random, home),
};
/** Games whose progress survives a restart. */
const LASTING = ['tiefer', 'kapelle', 'hoeher', 'keller'];

/**
 * Opens a room and loads its progress.
 *
 * @param {string} kind - Name of the game.
 * @param {any} [lobby] - Lobby the room belongs to; without one it is the public room.
 * @returns {any} The room.
 */
function createRoom(kind, lobby = null) {
  const file = LASTING.includes(kind) ? (lobby ? `lobby-${lobby.code}` : kind) : '';
  const game = createGame[kind](file ? loadProgress(file) : null, lobby ? rooms[kind].game : null);
  return { kind, lobby, file, game, clients: new Set(), skipped: 0, emptySince: Date.now() };
}

/** All open rooms: the public ones by the name of the game, lobbies as `game~CODE`. */
const rooms = {};
for (const kind of Object.keys(createGame)) {
  rooms[kind] = createRoom(kind);
}

/**
 * Finds the room of a path and opens lobbies that are not in memory at the moment.
 *
 * @param {string} path - `game` or `game~CODE`.
 * @returns {any | null} The room, or `null` if it does not exist.
 */
function findRoom(path) {
  if (Object.hasOwn(rooms, path)) {
    return rooms[path];
  }
  const [kind, code] = path.split('~');
  const lobby = code ? social.lobby(code) : null;
  if (!lobby || lobby.game !== kind) {
    return null;
  }
  rooms[path] = createRoom(kind, lobby);
  return rooms[path];
}

/** Clients that use the event stream instead of a WebSocket, by their secret id. */
const streams = new Map();

/**
 * Lists the LAN addresses of this machine, real network adapters first.
 *
 * @returns {string[]} URLs under which other devices can reach the game.
 */
function lanUrls() {
  // Inside a container the adapters are useless to others, so the address has to be configured.
  if (process.env.PUBLIC_URL !== undefined) {
    return process.env.PUBLIC_URL ? [process.env.PUBLIC_URL.replace(/\/$/, '')] : [];
  }
  const found = [];
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const entry of addresses ?? []) {
      if (entry.family === 'IPv4' && !entry.internal && !entry.address.startsWith('169.254.')) {
        const virtual = /vethernet|virtual|vmware|vbox|wsl|docker|tailscale|vpn|hyper-v/i.test(name);
        // 192.168.137.x is the Windows mobile hotspot, not the home network.
        const home = entry.address.startsWith('192.168.') && !entry.address.startsWith('192.168.137.');
        found.push({ rank: (virtual ? 2 : 0) + (home ? 0 : 1), url: `http://${entry.address}:${port}` });
      }
    }
  }
  return found.sort((a, b) => a.rank - b.rank).map((entry) => entry.url);
}

/**
 * Handles one decoded client message. Unknown or malformed messages are ignored.
 * Progress belongs to the account, or for guests to the token of the browser tab.
 *
 * @param {any} client - The client that sent the message.
 * @param {string} text - Raw JSON text.
 */
async function handleMessage(client, text) {
  const { game, clients } = client.room;
  if (!clients.has(client)) {
    return;
  }
  let message;
  try {
    message = JSON.parse(text);
  } catch {
    return;
  }
  if (message === null || typeof message !== 'object') {
    return;
  }
  if (message.t === 'join' && !client.playerId && !client.joining) {
    client.joining = true;
    const account = await accountOf(accounts, client.cookie);
    client.joining = false;
    if (!clients.has(client) || !admit(client, account)) {
      return;
    }
    const guest = typeof message.token === 'string' && !message.token.startsWith('user:') ? message.token.slice(0, 64) : '';
    const token = account ? `user:${account.id}` : guest;
    for (const other of clients) {
      if (token && other !== client && other.token === token && other.playerId) {
        // Same browser tab came back before the old connection timed out.
        other.connection.send(JSON.stringify({ t: 'bye' }));
        game.removePlayer(other.playerId);
        other.playerId = 0;
        other.connection.close();
      }
    }
    const player = game.addPlayer(message.name ?? '', { token });
    if (!player) {
      client.connection.send(JSON.stringify({ t: 'full' }));
      return;
    }
    client.token = token;
    client.account = account?.id ?? '';
    client.playerId = player.id;
    client.connection.send(JSON.stringify({ t: 'you', id: player.id }));
  } else if (client.playerId) {
    if (message.t === 'i') {
      game.setInput(client.playerId, message.x, message.y);
      if (Number.isFinite(message.n)) {
        client.ack = { sent: message.n, at: performance.now() };
      }
    } else if (message.t === 'a') {
      game.action(client.playerId, message.on);
    } else if (message.t === 'emote') {
      game.emote?.(client.playerId, message.n);
    } else if (message.t === 'bots') {
      game.toggleBots();
    } else {
      game.receive?.(client.playerId, message);
    }
  }
}

/**
 * Checks whether somebody may be in a lobby and turns everybody else away.
 *
 * @param {any} client - Client with an open connection.
 * @param {{id: string} | null} account - Account of the client.
 * @returns {boolean} Whether the client may stay.
 */
function admit(client, account) {
  const { lobby, kind } = client.room;
  if (!lobby) {
    return true;
  }
  // Friendships and access can change at any time, so ask the database again.
  const current = social.lobby(lobby.code);
  if (current && social.mayEnter(current, account?.id ?? '')) {
    return true;
  }
  client.connection.send(JSON.stringify({
    t: 'denied', guest: !account && current !== null, text: current ? `Diese Lobby ist nur für Freunde von ${current.ownerName}.` : 'Diese Lobby gibt es nicht mehr.', game: kind,
  }));
  client.connection.close();
  return false;
}

/**
 * Registers a freshly connected client in its room and sends the initial state. Lobbies check the account first.
 *
 * @param {any} client - Client with an open connection.
 * @param {string} [streamId] - Secret id for clients that send their messages by POST.
 */
async function welcome(client, streamId = '') {
  const { lobby } = client.room;
  if (lobby && !admit(client, await accountOf(accounts, client.cookie))) {
    return;
  }
  // The room may have been closed, or the connection lost, while the account was looked up.
  if (client.gone || findRoom(client.path) !== client.room) {
    client.connection.close();
    return;
  }
  client.room.clients.add(client);
  client.connection.send(JSON.stringify({
    t: 'hi', build, urls: lanUrls(), stream: streamId, httpPort: port, httpsPort: port + HTTPS_OFFSET,
    lobby: lobby ? { code: lobby.code, owner: lobby.ownerName, access: social.lobby(lobby.code)?.access } : null,
  }));
  client.connection.send(JSON.stringify(client.room.game.info()));
}

/**
 * Removes a client whose connection is gone.
 *
 * @param {any} client - The client to remove.
 */
function dismiss(client) {
  client.gone = true;
  client.room.emptySince = Date.now();
  client.room.clients.delete(client);
  client.room.game.removePlayer(client.playerId);
  client.playerId = 0;
}

const createClient = (room, path, req) => ({ room, path, gone: false, account: '', cookie: req.headers.cookie, joining: false, playerId: 0, token: '', connection: null, needsSync: true, ack: null });

/**
 * Opens a server-sent event stream. Some phones refuse WebSockets with a self-signed certificate.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response that stays open.
 * @param {any} room - Room to join.
 * @param {string} path - Path of the room.
 */
function openStream(req, res, room, path) {
  const id = randomUUID();
  const client = createClient(room, path, req);
  res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
  req.socket.setNoDelay(true);
  client.connection = {
    lastSeen: Date.now(),
    send(text, droppable = false) {
      if (droppable && res.writableLength > 256 * 1024) {
        return false;
      }
      res.write(`data: ${text}\n\n`);
      return true;
    },
    ping() {
      // The browser cannot answer here; a dead connection shows up as unsent data.
      if (res.writableLength === 0) {
        client.connection.lastSeen = Date.now();
      }
      res.write(': ping\n\n');
    },
    close: () => res.end(),
    terminate: () => res.destroy(),
  };
  streams.set(id, client);
  res.on('error', () => res.destroy());
  res.on('close', () => {
    streams.delete(id);
    dismiss(client);
  });
  welcome(client, id);
}

/**
 * Receives messages of a stream client: a JSON array in the request body.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} id - Secret stream id.
 */
function receivePost(req, res, id) {
  let body = '';
  req.setEncoding('utf8');
  req.on('data', (chunk) => {
    body += chunk;
    if (body.length > 8192) {
      req.destroy();
    }
  });
  req.on('end', () => {
    const client = streams.get(id);
    let messages = null;
    try {
      messages = JSON.parse(body);
    } catch {
      // Answered with 400 below.
    }
    if (!client || !Array.isArray(messages)) {
      res.writeHead(400).end();
      return;
    }
    for (const message of messages) {
      handleMessage(client, JSON.stringify(message));
    }
    res.writeHead(204).end();
  });
}

/** Sends JSON. */
function reply(res, status, data, cookies = []) {
  res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(cookies.length > 0 && { 'Set-Cookie': cookies }) });
  res.end(JSON.stringify(data));
}

/**
 * Reads the JSON body of a request that comes from one of our own pages, and answers all others with an error.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @returns {Promise<any>} The decoded body, or `undefined` if the request has already been answered.
 */
async function readJson(req, res) {
  // Other websites must not be able to act in the name of somebody who is signed in here.
  if (!URL.canParse(req.headers.origin ?? '') || new URL(req.headers.origin).host !== req.headers.host) {
    reply(res, 403, { code: 'FOREIGN' });
    return undefined;
  }
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2048) {
      reply(res, 413, { code: 'TOO_LARGE' });
      return undefined;
    }
  }
  try {
    return JSON.parse(body);
  } catch {
    reply(res, 400, { code: 'BROKEN' });
    return undefined;
  }
}

/**
 * Answers `GET /account` with the signed-in name and changes the account on `POST /account/<action>`.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} action - Last part of the path.
 */
async function handleAccount(req, res, action) {
  if (req.method === 'GET') {
    const account = await accountOf(accounts, req.headers.cookie);
    const asked = account ? social.friendsOf(account.id).filter((friend) => friend.state === 'asks').length : 0;
    reply(res, 200, { name: account?.name ?? '', admin: Boolean(account) && social.isAdmin(account.id), open: social.signupOpen(), asked });
    return;
  }
  const data = await readJson(req, res);
  if (data === undefined) {
    return;
  }
  const forwarded = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() : '';
  const { status, code, cookies } = await changeAccount(accounts, action, data, {
    cookie: req.headers.cookie, address: forwarded || (req.socket.remoteAddress ?? ''), secure: TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https',
  });
  reply(res, status, { code }, cookies);
}

/** Path of the room somebody is playing in at the moment, or an empty string. */
function whereIs(id) {
  for (const [path, room] of Object.entries(rooms)) {
    for (const client of room.clients) {
      if (client.playerId && client.account === id) {
        return path;
      }
    }
  }
  return '';
}

/** Everything the page with friends and lobbies shows to an account. */
function socialView({ id, name }) {
  const friends = social.friendsOf(id).map((friend) => {
    const path = friend.state === 'friend' ? whereIs(friend.id) : '';
    const { kind = '', lobby = null } = rooms[path] ?? {};
    return { ...friend, game: kind, link: kind && (!lobby || social.mayEnter(social.lobby(lobby.code) ?? lobby, id)) ? linkTo(kind, lobby?.code) : '' };
  });
  const lobbies = social.lobbiesFor(id).map((lobby) => ({
    code: lobby.code, game: lobby.game, access: lobby.access, owner: lobby.ownerName, mine: lobby.owner === id, link: linkTo(lobby.game, lobby.code),
    players: rooms[`${lobby.game}~${lobby.code}`]?.game.humanCount() ?? 0,
  }));
  return { name, games: GAME_NAMES, friends, lobbies };
}

const linkTo = (kind, code = '') => `/${kind}${code ? `?lobby=${code}` : ''}`;

/** Sends everybody out of a lobby that was closed and deletes its progress. */
function destroyLobby(code) {
  for (const [path, room] of Object.entries(rooms)) {
    if (room.lobby?.code === code) {
      delete rooms[path];
      for (const client of [...room.clients]) {
        admit(client, null);
      }
      if (room.game.home && room.game.changed) {
        room.game.home.changed = true;
      }
    }
  }
  deleteProgress(`lobby-${code}`);
}

/**
 * Friends, lobbies and, for the administrator, invitations: `GET /social` and `POST /social/<action>`.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} action - Last part of the path.
 */
async function handleSocial(req, res, action) {
  const account = await accountOf(accounts, req.headers.cookie);
  if (!account) {
    reply(res, 401, { code: 'SIGN_IN' });
    return;
  }
  const { id } = account;
  const admin = social.isAdmin(id);
  if (req.method === 'GET') {
    if (action === 'admin') {
      reply(res, admin ? 200 : 403, admin ? social.adminView() : { code: 'FORBIDDEN' });
    } else {
      reply(res, 200, socialView(account));
    }
    return;
  }
  const data = await readJson(req, res);
  if (data === undefined) {
    return;
  }
  let code = '';
  if (action === 'friend') {
    code = social.befriend(id, data?.name);
  } else if (action === 'accept') {
    code = social.accept(id, data?.id);
  } else if (action === 'unfriend') {
    social.unfriend(id, data?.id);
  } else if (action === 'lobby') {
    const lobby = social.openLobby(id, data);
    if (!lobby.error) {
      reply(res, 200, { code: '', link: linkTo(data.game, lobby.code) });
      return;
    }
    code = lobby.error;
  } else if (action === 'access') {
    code = social.setAccess(id, data);
  } else if (action === 'close') {
    if (social.closeLobby(id, data?.code)) {
      destroyLobby(data.code);
    }
  } else if (['signup', 'invite', 'uninvite'].includes(action)) {
    code = admin ? social.administrate(action, data) : 'FORBIDDEN';
  } else {
    code = 'BROKEN';
  }
  reply(res, code === 'FORBIDDEN' ? 403 : code ? 400 : 200, { code });
}

const onRequest = (req, res) => {
  const url = new URL(req.url ?? '/', 'http://host');
  const [, kind, name] = url.pathname.split('/');
  if (req.method === 'POST' && kind === 'send') {
    receivePost(req, res, name);
    return;
  }
  if ((kind === 'account' || kind === 'social') && (req.method === 'POST' || req.method === 'GET')) {
    (kind === 'account' ? handleAccount : handleSocial)(req, res, name).catch((error) => {
      console.error('  Konto:', error.message);
      res.destroy();
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  const room = kind === 'stream' ? findRoom(name ?? '') : null;
  if (room) {
    openStream(req, res, room, name);
    return;
  }
  if (url.pathname === '/status') {
    const counts = Object.keys(createGame).map((key) => [key, rooms[key].game.humanCount()]);
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify({ urls: lanUrls(), httpsPort: port + HTTPS_OFFSET, players: Object.fromEntries(counts) }));
    return;
  }
  if (!Object.hasOwn(routes, url.pathname)) {
    res.writeHead(404).end();
    return;
  }
  const [type, content] = routes[url.pathname];
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(content);
};

/** Tells the page that its lobby is gone, otherwise it would try to connect forever. */
function refuse(req, socket, head) {
  const connection = acceptWebSocket(req, socket, head, { onMessage() {}, onClose() {} });
  connection?.send(JSON.stringify({ t: 'denied', guest: false, text: 'Diese Lobby gibt es nicht mehr.', game: '' }));
  connection?.close();
}

const onUpgrade = (req, socket, head) => {
  // Pages from before the menu existed connect to the root path.
  const name = (req.url ?? '').slice(1) || 'rausschmiss';
  const room = findRoom(name);
  if (!room) {
    refuse(req, socket, head);
    return;
  }
  const client = createClient(room, name, req);
  client.connection = acceptWebSocket(req, socket, head, {
    onMessage: (text) => handleMessage(client, text),
    onClose: () => dismiss(client),
  });
  if (client.connection) {
    welcome(client);
  }
};

const server = createServer(onRequest);
server.on('upgrade', onUpgrade);

/** Starts the HTTPS twin that phones need for their motion sensors. */
function startSecureServer() {
  const addresses = Object.values(networkInterfaces()).flat().filter((entry) => entry?.family === 'IPv4' && !entry.internal).map((entry) => entry.address);
  const secure = createSecureServer(createCertificate(addresses), onRequest);
  secure.on('upgrade', onUpgrade);
  secure.on('error', (error) => console.error('  HTTPS nicht verfügbar:', error.message));
  // Phones that reject the certificate must not disturb the game.
  secure.on('tlsClientError', (_, socket) => socket.destroy());
  secure.listen(port + HTTPS_OFFSET, '0.0.0.0');
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && port < firstPort + 10) {
    port++;
    server.listen(port, '0.0.0.0');
  } else {
    console.error('Server konnte nicht starten:', error.message);
    process.exit(1);
  }
});

server.on('listening', () => {
  startSecureServer();
  console.log('\n  Die Spiele laufen!\n');
  console.log(`  Auf diesem PC:   http://localhost:${port}`);
  const [best, ...others] = lanUrls();
  console.log(`  Für alle im LAN: ${best ?? 'Adresse dieses Rechners, Port ' + port}`);
  if (others.length > 0) {
    console.log(`  Falls das nicht klappt: ${others.join('  ')}`);
  }
  console.log('\n  Beenden mit Strg+C\n');
});
server.listen(port, '0.0.0.0');

let last = performance.now();
let pending = 0;
let ticks = 0;
setInterval(() => {
  const now = performance.now();
  // Cap the backlog so a suspended laptop does not fast-forward the game.
  pending = Math.min(pending + (now - last) / 1000, 0.2);
  last = now;
  let due = false;
  while (pending >= STEP) {
    pending -= STEP;
    for (const room of Object.values(rooms)) {
      room.game.step(STEP);
    }
    ticks++;
    due = due || ticks % 2 === 0;
  }
  if (due) {
    Object.values(rooms).forEach(broadcast);
  }
}, 8);

/**
 * Sends the current state of a room to everyone in it.
 *
 * @param {any} room - The room.
 */
function broadcast(room) {
  const { game, clients } = room;
  if (clients.size === 0 || ++room.skipped < (game.every ?? 1)) {
    return;
  }
  room.skipped = 0;
  const info = game.dirty ? JSON.stringify(game.info()) : '';
  game.dirty = false;
  // Games with incremental snapshots provide the full state for clients that have a gap.
  let sync = '';
  if (game.sync && [...clients].some((client) => client.needsSync)) {
    sync = JSON.stringify(game.sync());
  }
  const snapshot = JSON.stringify(game.snapshot());
  const now = performance.now();
  for (const client of clients) {
    if (info) {
      client.connection.send(info);
    }
    const personal = client.playerId ? game.personal?.(client.playerId) : null;
    if (personal) {
      client.connection.send(JSON.stringify(personal));
    }
    if (sync && client.needsSync) {
      client.needsSync = !client.connection.send(sync, true);
    }
    // Tells the browser which of its inputs this state already contains.
    const text = client.ack
      ? `${snapshot.slice(0, -1)},"ack":[${client.ack.sent},${Math.round(now - client.ack.at)},${Math.round(client.connection.rtt ?? -1)}]}`
      : snapshot;
    if (!client.connection.send(text, true)) {
      client.needsSync = true;
    }
  }
}

setInterval(() => {
  for (const { clients } of Object.values(rooms)) {
    for (const client of clients) {
      if (Date.now() - client.connection.lastSeen > 15000) {
        client.connection.terminate();
      } else {
        client.connection.ping();
      }
    }
  }
}, 1000);

/** Writes the progress of all lasting games to disk if there is anything new, and puts empty lobbies to sleep. */
function saveAll() {
  // Lobbies come first, because dungeon lobbies keep their gold in the public game.
  for (const room of Object.values(rooms).sort((a, b) => Boolean(b.lobby) - Boolean(a.lobby))) {
    const { game, file } = room;
    if (file && game.changed) {
      game.changed = false;
      if (game.home) {
        game.home.changed = true;
      }
      saveProgress(file, game.save());
    }
  }
  for (const [path, { lobby, clients, emptySince }] of Object.entries(rooms)) {
    if (lobby && clients.size === 0 && Date.now() - emptySince > 60000) {
      delete rooms[path];
    }
  }
}
setInterval(saveAll, 5000);
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    saveAll();
    process.exit(0);
  });
}
