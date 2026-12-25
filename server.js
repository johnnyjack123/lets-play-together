import { createHash, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { accountOf, changeAccount, openAccounts } from './src/accounts.js';
import { accountPage } from './src/account-page.js';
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
import { loadProgress, saveProgress } from './src/store.js';
import { buildTrack } from './src/track.js';

const STEP = 1 / 60;
const firstPort = Number(process.env.PORT) || 3000;
let port = firstPort;

const HTTPS_OFFSET = 443;
/** Behind a reverse proxy the address of the visitor is only known from its headers. */
const TRUST_PROXY = process.env.TRUST_PROXY === 'on';
const accounts = await openAccounts();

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

const createRoom = (game) => ({ game, clients: new Set(), skipped: 0 });
/** Games whose progress survives a restart; the keys are the file names. */
const lasting = {
  tiefer: new DigGame(loadProgress('tiefer')),
  kapelle: new BandGame(loadProgress('kapelle')),
  hoeher: new SkyGame(loadProgress('hoeher')),
  keller: new CryptGame(loadProgress('keller')),
};
const rooms = {
  rausschmiss: createRoom(new Game()),
  snake: createRoom(new SnakeGame()),
  rennen: createRoom(new RaceGame()),
  ...Object.fromEntries(Object.entries(lasting).map(([name, game]) => [name, createRoom(game)])),
};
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
    if (!clients.has(client)) {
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
 * Registers a freshly connected client in its room and sends the initial state.
 *
 * @param {any} client - Client with an open connection.
 * @param {string} [streamId] - Secret id for clients that send their messages by POST.
 */
function welcome(client, streamId = '') {
  client.room.clients.add(client);
  client.connection.send(JSON.stringify({
    t: 'hi', build, urls: lanUrls(), stream: streamId, httpPort: port, httpsPort: port + HTTPS_OFFSET,
  }));
  client.connection.send(JSON.stringify(client.room.game.info()));
}

/**
 * Removes a client whose connection is gone.
 *
 * @param {any} client - The client to remove.
 */
function dismiss(client) {
  client.room.clients.delete(client);
  client.room.game.removePlayer(client.playerId);
  client.playerId = 0;
}

const createClient = (room, req) => ({ room, cookie: req.headers.cookie, joining: false, playerId: 0, token: '', connection: null, needsSync: true, ack: null });

/**
 * Opens a server-sent event stream. Some phones refuse WebSockets with a self-signed certificate.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response that stays open.
 * @param {any} room - Room to join.
 */
function openStream(req, res, room) {
  const id = randomUUID();
  const client = createClient(room, req);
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

/**
 * Answers `GET /account` with the signed-in name and changes the account on `POST /account/<action>`.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} action - Last part of the path.
 */
async function handleAccount(req, res, action) {
  const reply = (status, data, cookies = []) => {
    res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...(cookies.length > 0 && { 'Set-Cookie': cookies }) });
    res.end(JSON.stringify(data));
  };
  if (req.method === 'GET') {
    reply(200, { name: (await accountOf(accounts, req.headers.cookie))?.name ?? '' });
    return;
  }
  // Other websites must not be able to sign somebody in or out.
  if (!URL.canParse(req.headers.origin ?? '') || new URL(req.headers.origin).host !== req.headers.host) {
    reply(403, { code: 'FOREIGN' });
    return;
  }
  let body = '';
  req.setEncoding('utf8');
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 2048) {
      reply(413, { code: 'TOO_LARGE' });
      return;
    }
  }
  let data;
  try {
    data = JSON.parse(body);
  } catch {
    reply(400, { code: 'BROKEN' });
    return;
  }
  const forwarded = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() : '';
  const { status, code, cookies } = await changeAccount(accounts, action, data, {
    cookie: req.headers.cookie, address: forwarded || (req.socket.remoteAddress ?? ''), secure: TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https',
  });
  reply(status, { code }, cookies);
}

const onRequest = (req, res) => {
  const url = new URL(req.url ?? '/', 'http://host');
  const [, kind, name] = url.pathname.split('/');
  if (req.method === 'POST' && kind === 'send') {
    receivePost(req, res, name);
    return;
  }
  if (kind === 'account' && (req.method === 'POST' || req.method === 'GET')) {
    handleAccount(req, res, name).catch((error) => {
      console.error('  Konto:', error.message);
      res.destroy();
    });
    return;
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end();
    return;
  }
  if (kind === 'stream' && Object.hasOwn(rooms, name)) {
    openStream(req, res, rooms[name]);
    return;
  }
  if (url.pathname === '/status') {
    const counts = Object.entries(rooms).map(([key, room]) => [key, room.game.humanCount()]);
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

const onUpgrade = (req, socket, head) => {
  // Pages from before the menu existed connect to the root path.
  const name = (req.url ?? '').slice(1) || 'rausschmiss';
  if (!Object.hasOwn(rooms, name)) {
    socket.destroy();
    return;
  }
  const client = createClient(rooms[name], req);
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

/** Writes the progress of all lasting games to disk if there is anything new. */
function saveAll() {
  for (const [name, game] of Object.entries(lasting)) {
    if (game.changed) {
      game.changed = false;
      saveProgress(name, game.save());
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
