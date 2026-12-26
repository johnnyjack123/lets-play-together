import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { createServer as createSecureServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { accountOf, changeAccount, endSessions, openAccounts, resetPassword } from './src/accounts.js';
import { accountPage } from './src/account-page.js';
import { adminPage } from './src/admin-page.js';
import { loginPage } from './src/login-page.js';
import { ADMIN_SLOT, adminLink } from './src/nav.js';
import { runLobby } from './src/lobby-client.js';
import { lobbyPage } from './src/lobby-page.js';
import { runSocial } from './src/social-client.js';
import { GAME_NAMES } from './src/social.js';
import { createCertificate } from './src/cert.js';
import { Game } from './src/game.js';
import { runBand } from './src/band-client.js';
import { BandGame } from './src/band-game.js';
import { changesPage } from './src/band-changes.js';
import { bandPage } from './src/band-page.js';
import { bandGrips } from './src/band-grips.js';
import { createBand } from './src/band-sound.js';
import { bandTools } from './src/band-tools.js';
import { runDeck } from './src/deck-client.js';
import { createChords, deckHarmony } from './src/deck-chords.js';
import { createLightDesk } from './src/deck-light-desk.js';
import { createShelf } from './src/deck-shelf.js';
import { createLightShow, deckLights } from './src/deck-lights.js';
import { lightLooks } from './src/deck-looks.js';
import { drumNotes } from './src/drum-notes.js';
import { listenTo } from './src/deck-ears.js';
import { createGear, gearTools } from './src/deck-gear.js';
import { DeckGame } from './src/deck-game.js';
import { deckPage } from './src/deck-page.js';
import { BAR, SECTION, SECTIONS, SONGS, TEMPO } from './src/deck-songs.js';
import { createMixer } from './src/deck-sound.js';
import { runDig } from './src/dig-client.js';
import { DigGame } from './src/dig-game.js';
import { digPage } from './src/dig-page.js';
import { TREE, skillCost } from './src/dig-tree.js';
import { runSky } from './src/sky-client.js';
import { PERKS, ROUTES, SkyGame, UPGRADES } from './src/sky-game.js';
import { skyPage } from './src/sky-page.js';
import { runCrypt } from './src/crypt-client.js';
import { createCryptArt } from './src/crypt-art.js';
import { ABILITIES, CARDS, CLASSES, CryptGame, DEALS, FOREVER, QUIRKS } from './src/crypt-game.js';
import { createCryptMusic, cryptScore } from './src/crypt-music.js';
import { cryptPage } from './src/crypt-page.js';
import { SnakeGame } from './src/snake-game.js';
import { acceptWebSocket } from './src/ws.js';
import { runClient } from './src/client.js';
import { createNetcode } from './src/netcode.js';
import { dashBlob, moveBlob, moveCar, moveHero, moveSnake, steerBlob } from './src/motion.js';
import { DIFFICULTIES, DIFFICULTY_TEXTS } from './src/difficulty.js';
import { createKit } from './src/kit.js';
import { menuPage } from './src/menu-page.js';
import { page } from './src/page.js';
import { runRace } from './src/race-client.js';
import { RaceGame } from './src/race-game.js';
import { racePage } from './src/race-page.js';
import { runSnake } from './src/snake-client.js';
import { snakePage } from './src/snake-page.js';
import { deleteProgress, loadProgress, renameProgress, saveProgress } from './src/store.js';
import { createStats } from './src/stats-panel.js';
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
const shared = `'use strict';\nconst createKit = ${createKit};\n` +
  `const createNetcode = ${createNetcode};\n`;
const stats = `const createStats = ${createStats};\n`;
/** Source text of shared functions, passed to the browser code as one object. */
const motion = `const motion = { ${[steerBlob, dashBlob, moveBlob, moveSnake, moveCar, moveHero].map((f) => `${f.name}: ${f}`).join(', ')} };\n`;
const routes = {
  '/': [html, menuPage],
  '/konto': [html, accountPage],
  '/lobby': [html, lobbyPage],
  '/lobby.js': [javascript, `'use strict';\n(${runLobby})(${JSON.stringify(DIFFICULTY_TEXTS)});\n`],
  '/social.js': [javascript, `'use strict';\n(${runSocial})();\n`],
  '/verwaltung': [html, adminPage],
  '/rausschmiss': [html, page],
  '/rausschmiss.js': [javascript, `${shared}${motion}(${runClient})(createNetcode, motion);\n`],
  '/snake': [html, snakePage],
  '/snake.js': [javascript, `${shared}${motion}(${runSnake})(createKit, createNetcode, motion);\n`],
  '/rennen': [html, racePage],
  '/rennen.js': [javascript, `${shared}${motion}const buildTrack = ${buildTrack};\n(${runRace})(createKit, createNetcode, motion, buildTrack);\n`],
  '/kapelle': [html, bandPage],
  '/kapelle.js': [javascript, `${shared}(${runBand})(createKit, ${createBand}, (${bandTools})(), ${bandGrips}, (${drumNotes})());\n`],
  '/kapelle/neues': [html, changesPage],
  '/platten': [html, deckPage],
  '/platten.js': [javascript, `${shared}${stats}(${runDeck})(createKit, createStats, ${createMixer}, ${listenTo}, ${JSON.stringify({ SONGS, SECTIONS, BAR, SECTION, TEMPO })}, ${createGear}, (${gearTools})(), ${deckHarmony}, ${createChords}, (${bandTools})(), ${bandGrips}, (${drumNotes})(), ${deckLights}, ${createLightShow}, (${lightLooks})(), ${createLightDesk}, ${createShelf});\n`],
  // Players download this helper and run it at home next to their lamps.
  '/platten/wled-relay.mjs': [javascript, readFileSync(new URL('tools/wled-relay.mjs', import.meta.url), 'utf8')],
  '/hoeher': [html, skyPage],
  '/hoeher.js': [javascript, `${shared}${stats}(${runSky})(createKit, createStats, ${JSON.stringify({ UPGRADES, PERKS, ROUTES })});\n`],
  '/keller': [html, cryptPage],
  '/keller.js': [javascript, `${shared}${motion}${stats}(${runCrypt})(createKit, createStats, createNetcode, motion, ${JSON.stringify({ CLASSES, ABILITIES, CARDS, FOREVER, QUIRKS, DEALS })}, ${createCryptArt}, (${cryptScore})(), ${createCryptMusic});\n`],
  '/tiefer': [html, digPage],
  '/tiefer.js': [javascript, `${shared}const skillCost = ${skillCost};\n(${runDig})(createKit, ${JSON.stringify(TREE)}, skillCost);\n`],
};

/** Identifies the browser code, so open pages notice an update after a restart. */
const build = createHash('sha256').update(JSON.stringify(routes)).digest('hex').slice(0, 12);

/** Creates a game from its progress. */
const createGame = {
  rausschmiss: () => new Game(),
  snake: () => new SnakeGame(),
  rennen: () => new RaceGame(),
  tiefer: (saved) => new DigGame(saved),
  kapelle: (saved) => new BandGame(saved),
  platten: (saved) => new DeckGame(saved),
  hoeher: (saved) => new SkyGame(saved),
  keller: (saved) => new CryptGame(saved, Math.random, vault),
};
/** Games whose progress survives a restart. */
const LASTING = ['tiefer', 'kapelle', 'hoeher', 'keller', 'platten'];
/** Games in which everybody has or shares upgrades. The first start fixes the group, otherwise the progress of the people would drift apart. */
const CREWS = ['tiefer', 'hoeher', 'keller'];
/** Keeps the gold and permanent upgrades of KELLERKINDER for all lobbies. Nobody plays in this one. */
const vault = new CryptGame(loadProgress('keller'));

const fileOf = (save) => `spielstand-${save}`;
social.mergeLobbies((code, save) => renameProgress(`lobby-${code}`, fileOf(save)), LASTING);

/**
 * Progress from the time when everybody played in one public round. The administrator can hand it to an account.
 *
 * @returns {Record<string, any>} Saved progress by game, empty if there is none or it has already been moved.
 */
function oldProgress() {
  if (social.setting('adopted')) {
    return {};
  }
  const { record = 0, run = null } = loadProgress('keller') ?? {};
  const found = { tiefer: loadProgress('tiefer'), kapelle: loadProgress('kapelle'), hoeher: loadProgress('hoeher'), keller: record || run ? { record, run } : null };
  return Object.fromEntries(Object.entries(found).filter(([, saved]) => saved));
}

/** All rooms with a running game as `game~CODE`. Every lobby has one room per game. */
const rooms = {};

/** Writes new progress of a room to disk. */
function flush({ game, save }) {
  if (save && game.changed) {
    game.changed = false;
    vault.changed ||= Boolean(game.home);
    saveProgress(fileOf(save), game.save());
  }
}

/**
 * Finds the room of a path and opens it if it is not in memory at the moment.
 *
 * @param {string} path - `game~CODE`.
 * @returns {any | null} The room, or `null` if there is no such game or lobby.
 */
function findRoom(path) {
  const [kind, code = '', more] = path.split('~');
  const lobby = social.lobby(code);
  if (!lobby || more !== undefined || !Object.hasOwn(createGame, kind)) {
    return null;
  }
  const save = LASTING.includes(kind) ? social.chosenSave(lobby.owner, kind) : '';
  const open = rooms[path];
  // A running game goes on until the owner starts another saved game; an empty one can be swapped right away.
  if (open && (open.save === save || open.clients.size > 0)) {
    return open;
  }
  if (open) {
    flush(open);
  }
  rooms[path] = { kind, code, save, game: createGame[kind](save ? loadProgress(fileOf(save)) : null), clients: new Set(), skipped: 0, emptySince: Date.now() };
  rooms[path].game.difficulty = social.levelOf(code, kind);
  return rooms[path];
}

/** Closes a room. Those who still belong to the lobby connect again by themselves and get a fresh one. */
function closeRoom(path) {
  const room = rooms[path];
  if (!room) {
    return;
  }
  delete rooms[path];
  for (const client of [...room.clients]) {
    if (admit(client)) {
      expel(client);
    }
  }
  // Leaving can change the progress once more.
  flush(room);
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
 * Progress belongs to the account, which was checked before the connection was accepted.
 *
 * @param {any} client - The client that sent the message.
 * @param {string} text - Raw JSON text.
 */
function handleMessage(client, text) {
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
  if (message.t === 'join' && !client.playerId && !client.lampId) {
    const lobby = admit(client);
    if (!lobby) {
      return;
    }
    const token = `user:${client.account}`;
    for (const other of clients) {
      if (other !== client && other.account === client.account && other.playerId) {
        // Same person came back before the old connection timed out, or uses a second device.
        other.connection.send(JSON.stringify({ t: 'bye' }));
        game.removePlayer(other.playerId);
        other.playerId = 0;
        other.connection.close();
      }
    }
    // In a fixed group everybody keeps the name of the account, so it is always clear whose progress it is.
    const fixed = client.room.save && social.crewOf(client.room.save) ? client.name : '';
    const player = game.addPlayer(fixed || (message.name ?? ''), { token, host: lobby.owner === client.account });
    if (!player) {
      client.connection.send(JSON.stringify({ t: 'full' }));
      return;
    }
    client.playerId = player.id;
    if (client.room.save) {
      social.notePlayer(client.room.save, client.account);
    }
    client.connection.send(JSON.stringify({ t: 'you', id: player.id }));
  } else if (message.t === 'lamp' && game.addLamp && !client.lampId) {
    if (!admit(client)) {
      return;
    }
    // A lamp is no player, so the same account can play on another device at the same time.
    game.removePlayer(client.playerId);
    client.playerId = 0;
    client.lampId = game.addLamp(message.key, message.name);
    client.connection.send(JSON.stringify({ t: 'lamp', id: client.lampId }));
  } else if (client.lampId) {
    // Lamps only need the clock.
    if (message.t === 'i' && Number.isFinite(message.n)) {
      client.ack = { sent: message.n, at: performance.now() };
    }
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
    } else if (message.t === 'stats' && game.tally) {
      client.connection.send(JSON.stringify({ t: 'stats', list: game.tally.list(game.players.values()) }), true);
    } else if (message.t === 'bots') {
      game.toggleBots();
    } else {
      game.receive?.(client.playerId, message);
    }
  }
}

/**
 * Checks whether somebody may be in the lobby of a room and turns everybody else away.
 *
 * @param {any} client - Client with an open connection.
 * @returns {any | null} The lobby, or `null` if the client had to go.
 */
function admit(client) {
  // Friendships and access can change at any time, so ask the database again.
  const lobby = social.lobby(client.room.code);
  const crew = lobby && client.room.save ? social.crewOf(client.room.save) : null;
  const outside = Boolean(crew) && !crew.some(({ id }) => id === client.account);
  if (lobby && social.mayEnter(lobby, client.account) && !outside) {
    return lobby;
  }
  client.connection.send(JSON.stringify({ t: 'denied', text: !lobby ? GONE : outside ? crewText(crew) : closedText(lobby) }));
  expel(client);
  return null;
}

const GONE = 'Diese Lobby gibt es nicht mehr.';
const closedText = (lobby) => `Die Lobby von ${lobby.ownerName} ist für dich nicht offen. Lass dich einladen.`;

const crewText = (crew) => `Dieser Spielstand gehört fest zu: ${crew.map(({ name }) => name).join(', ')}. Für eine neue Gruppe legt der Gastgeber in der Lobby einen neuen Spielstand an.`;

/** Takes a client out of the game at once, even if its browser keeps the connection open. */
function expel(client) {
  dismiss(client);
  client.connection.close();
  setTimeout(() => client.connection.terminate(), 2000).unref();
}

/**
 * Throws out everybody whose session has ended or who may no longer be in a lobby.
 *
 * @param {string} [id] - Only look at this account.
 */
async function recheck(id = '') {
  const affected = Object.values(rooms).flatMap((room) => [...room.clients]).filter((client) => !id || client.account === id);
  const listening = [...lines].filter((line) => !id || line.account === id);
  await Promise.all(listening.map(async (line) => {
    if ((await accountOf(accounts, line.cookie))?.id !== line.account) {
      line.connection.close();
    }
  }));
  await Promise.all(affected.map(async (client) => {
    const account = await accountOf(accounts, client.cookie);
    if (client.gone) {
      return;
    }
    if (account?.id === client.account) {
      admit(client);
    } else {
      expel(client);
    }
  }));
}
// Also notices expired sessions and passwords that were reset on the command line.
setInterval(() => recheck().catch((error) => console.error('  Konto:', error.message)), 20000);

/**
 * Registers a freshly connected client in its room and sends the initial state.
 *
 * @param {any} client - Client with an open connection and a checked account.
 * @param {string} [streamId] - Secret id for clients that send their messages by POST.
 */
function welcome(client, streamId = '') {
  const lobby = admit(client);
  if (!lobby) {
    return;
  }
  goInto(lobby, client.account);
  client.room.clients.add(client);
  client.connection.send(JSON.stringify({
    t: 'hi', build, stream: streamId, httpsPort: port + HTTPS_OFFSET, lobby: lobby.ownerName, name: client.room.save && social.crewOf(client.room.save) ? client.name : '', level: DIFFICULTIES[client.room.game.difficulty],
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
  client.room.game.removeLamp?.(client.lampId);
  client.lampId = 0;
}

const createClient = (room, account, req) => ({ room, gone: false, account: account.id, name: account.name, cookie: req.headers.cookie, playerId: 0, lampId: 0, connection: null, needsSync: true, ack: null });

/**
 * Opens a server-sent event stream. Some phones refuse WebSockets with a self-signed certificate.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response that stays open.
 * @param {any} room - Room to join.
 * @param {{id: string, name: string}} account - Checked account of the visitor.
 */
function openStream(req, res, room, account) {
  const id = randomUUID();
  const client = createClient(room, account, req);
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
 * @param {{id: string}} account - Checked account of the sender.
 */
function receivePost(req, res, id, account) {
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
    if (client?.account !== account.id || !Array.isArray(messages)) {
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

/** Other websites must not be able to act in the name of somebody who is signed in here. */
const isForeign = (req) => !URL.canParse(req.headers.origin ?? '') || new URL(req.headers.origin).host !== req.headers.host;

/** Largest audio file that players can bring to the DJ game, and the limit for all files in memory together. */
const SONG_BYTES = 25e6;
const ALL_SONG_BYTES = 3e8;
/** Accounts that are sending a file at the moment. */
const uploading = new Set();

/**
 * Takes an audio file for the DJ game, or hands one out. Files stay in memory and only go to people who are playing in that room.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} path - `platten~CODE`.
 * @param {string} file - Id of the wanted file, empty when sending one.
 * @param {{id: string}} account - Who is asking.
 */
async function handleSong(req, res, path, file, account) {
  const inside = () => Object.hasOwn(rooms, path) && rooms[path].kind === 'platten'
    && [...rooms[path].clients].some((client) => client.account === account.id && client.playerId);
  if (!inside()) {
    reply(res, 403, { code: 'OUTSIDE' });
    return;
  }
  if (req.method !== 'POST') {
    const data = rooms[path].game.files.get(Number(file));
    if (!data) {
      reply(res, 404, { code: 'GONE' });
      return;
    }
    res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': 'attachment', 'Content-Length': data.length, 'Cache-Control': 'no-store' });
    res.end(data);
    return;
  }
  if (isForeign(req)) {
    reply(res, 403, { code: 'FOREIGN' });
    return;
  }
  const size = Number(req.headers['content-length']);
  const stored = Object.values(rooms).flatMap(({ game }) => [...(game.files?.values() ?? [])]).reduce((sum, { length }) => sum + length, 0);
  if (!(size > 0 && size <= SONG_BYTES) || stored + (uploading.size + 1) * SONG_BYTES > ALL_SONG_BYTES || uploading.has(account.id)) {
    reply(res, 413, { code: 'TOO_LARGE' });
    return;
  }
  uploading.add(account.id);
  try {
    const parts = [];
    let received = 0;
    for await (const part of req) {
      received += part.length;
      if (received > SONG_BYTES) {
        reply(res, 413, { code: 'TOO_LARGE' });
        return;
      }
      parts.push(part);
    }
    // Sending takes a while, so the room may be gone or somebody may have been removed from it.
    const id = inside() ? rooms[path].game.addFile(Buffer.concat(parts)) : 0;
    reply(res, id ? 200 : 409, { id });
  } finally {
    uploading.delete(account.id);
  }
}

/**
 * Reads the JSON body of a request that comes from one of our own pages, and answers all others with an error.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @returns {Promise<any>} The decoded body, or `undefined` if the request has already been answered.
 */
async function readJson(req, res) {
  if (isForeign(req)) {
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
    reply(res, 200, { name: account?.name ?? '', open: social.signupOpen() });
    return;
  }
  const signedIn = await accountOf(accounts, req.headers.cookie);
  const data = await readJson(req, res);
  if (data === undefined) {
    return;
  }
  const forwarded = TRUST_PROXY ? String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() : '';
  const { status, code, cookies } = await changeAccount(accounts, action, data, {
    cookie: req.headers.cookie, address: forwarded || (req.socket.remoteAddress ?? ''), secure: TRUST_PROXY && req.headers['x-forwarded-proto'] === 'https',
  });
  if (signedIn && (action === 'signout' || action === 'password')) {
    await recheck(signedIn.id);
  }
  reply(res, status, { code }, cookies);
}

/** When somebody had a page open for the last time, and which lobby it showed. */
const seen = new Map();

/* ---------- Chat ---------- */

const MAX_CHAT = 60;
const MAX_TEXT = 200;
/** Messages by lobby. They are only kept in memory. */
const chats = new Map();
/** Open connections that get new messages right away. */
const lines = new Set();
/** When somebody entered a lobby, as `CODE id`. What was said before stays between the others. */
const entered = new Map();
/** How many messages an account may still send, so nobody can flood the others. */
const breath = new Map();
let lastMessage = 0;

/** Puts somebody into a lobby. Games that are still open in other lobbies end, otherwise groups would mix. */
function goInto(lobby, id) {
  if (social.enter(lobby, id)) {
    entered.set(`${lobby.code} ${id}`, Date.now());
  }
  sendAway(id, (code) => code !== lobby.code);
}

/** Ends the games of an account in all lobbies the filter selects. */
function sendAway(id, affects) {
  for (const { code, clients } of Object.values(rooms)) {
    for (const client of affects(code) ? [...clients] : []) {
      if (client.account === id) {
        client.connection.send(JSON.stringify({ t: 'bye', text: 'Du bist inzwischen in einer anderen Lobby. Zum Zurückkommen Seite neu laden.' }));
        expel(client);
      }
    }
  }
}

function chatFor(code, id) {
  const since = entered.get(`${code} ${id}`) ?? 0;
  return (chats.get(code) ?? []).filter(({ at }) => at >= since);
}

/** Sends a message to everybody in the lobby and returns an error code, empty on success. */
function say({ id, name }, data) {
  const code = String(data?.code);
  // Control characters and changes of the writing direction could garble the messages of others.
  const text = [...(typeof data?.text === 'string' ? data.text : '').replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, MAX_TEXT).join('');
  if (!text) {
    return 'BROKEN';
  }
  if (!social.lobby(code) || social.currentLobby(id) !== code) {
    return 'ELSEWHERE';
  }
  // A sound is louder than a text, so it takes more breath. The browser knows the names and ignores others.
  const sound = typeof data.sound === 'string' && /^[a-z]{2,10}$/.test(data.sound) ? data.sound : '';
  const price = sound ? 1.5 : 1;
  const now = Date.now();
  const { left, at } = breath.get(id) ?? { left: 6, at: now };
  const budget = Math.min(6, left + (now - at) / 1200);
  if (budget < price) {
    return 'TOO_FAST';
  }
  breath.set(id, { left: budget - price, at: now });
  // Stays unique after a restart, too.
  lastMessage = Math.max(lastMessage + 1, now);
  const message = { id: lastMessage, who: id, name, text, sound, at: now };
  chats.set(code, [...(chats.get(code) ?? []), message].slice(-MAX_CHAT));
  for (const line of lines) {
    if (line.code === code && social.currentLobby(line.account) === code) {
      line.connection.send(JSON.stringify(message));
    }
  }
  return '';
}

/** When the owner of a lobby started a game, so the others can follow. */
const rounds = new Map();

/**
 * Finds out what somebody is doing at the moment.
 *
 * @param {string} id - Account id.
 * @returns {{status: 'game' | 'online' | 'offline', kind: string, code: string}} Name of the game and lobby code, empty if there is none.
 */
function whereIs(id) {
  for (const { clients, kind, code } of Object.values(rooms)) {
    for (const client of clients) {
      if (client.playerId && client.account === id) {
        return { status: 'game', kind, code };
      }
    }
  }
  const { at = 0, code = '', there = 0 } = seen.get(id) ?? {};
  const age = Date.now() - at;
  // Browsers let pages in the background ask only once a minute.
  return { status: age < 70000 ? 'online' : 'offline', kind: '', code: Date.now() - there < 12000 ? code : '' };
}

/** Everybody who is in a lobby right now: on its page or in one of its games, even if they have not joined there yet. */
function presentIn(code) {
  const connected = Object.values(rooms).filter((room) => room.code === code).flatMap(({ clients }) => [...clients].map((client) => client.account));
  return social.membersOf(code).filter(({ id, state }) => state === 'owner' || (state === 'member' && (connected.includes(id) || whereIs(id).code === code))).map(({ id }) => id);
}

const linkTo = (page, code) => `/${page}?lobby=${code}`;

/** Everything the page of a lobby shows, or the reason why it stays closed. */
function lobbyView(code, id) {
  const lobby = social.lobby(code);
  if (!lobby || !social.mayEnter(lobby, id)) {
    return { error: lobby ? closedText(lobby) : GONE };
  }
  const inside = social.currentLobby(id) === code;
  const saves = LASTING.includes(lobby.game) ? social.savesOf(lobby.owner, lobby.game) : null;
  const chosen = saves?.find((save) => save.chosen);
  return {
    code, game: lobby.game, access: lobby.access, owner: lobby.ownerName, mine: lobby.owner === id, level: social.levelOf(code, lobby.game), inside, chat: inside ? chatFor(code, id) : [], round: rounds.get(code) ?? 0,
    saves, fixes: CREWS.includes(lobby.game), crew: chosen ? social.crewOf(chosen.id)?.map((person) => person.id) ?? null : null,
    members: social.membersOf(code).map((member) => {
      const { status, kind, code: at } = whereIs(member.id);
      return { ...member, me: member.id === id, status, here: at === code, kind: at === code ? kind : '' };
    }).filter(({ state, status, me }) => me || state !== 'member' || status !== 'offline'),
  };
}

/** Everything about friends and lobbies that an account may see. */
function socialView({ id, name }, code) {
  const friends = social.friendsOf(id).map((friend) => {
    if (friend.state !== 'friend') {
      return friend;
    }
    const { status, kind, code: at } = whereIs(friend.id);
    const lobby = at ? social.lobby(at) : null;
    return { ...friend, status, kind, link: lobby && social.mayEnter(lobby, id) ? linkTo(kind || 'lobby', at) : '' };
  });
  const present = (lobby) => social.membersOf(lobby.code).filter((member) => whereIs(member.id).code === lobby.code).length;
  return {
    id, name, games: GAME_NAMES, friends, invitations: social.invitationsFor(id), news: social.newsFor(id), lobby: code ? lobbyView(code, id) : null,
    lobbies: social.lobbiesFor(id).map((lobby) => ({ code: lobby.code, game: lobby.game, owner: lobby.ownerName, mine: lobby.owner === id, present: present(lobby) })),
  };
}

/** Deletes a saved game for good; whoever plays it continues with the one that is chosen then. */
function dropSave(owner, save) {
  if (!social.deleteSave(owner, save)) {
    return false;
  }
  for (const [path, room] of Object.entries(rooms)) {
    if (room.save === save) {
      closeRoom(path);
    }
  }
  deleteProgress(fileOf(save));
  return true;
}

/**
 * Friends and lobbies: `GET /social` and `POST /social/<action>`.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} action - Last part of the path.
 * @param {{id: string, name: string}} account - Checked account of the visitor.
 */
async function handleSocial(req, res, action, account) {
  const { id } = account;
  if (req.method === 'GET') {
    const code = new URL(req.url, 'http://host').searchParams.get('lobby') ?? '';
    // A forgotten tab with another lobby does not count.
    const here = code !== '' && social.currentLobby(id) === code;
    seen.set(id, { ...seen.get(id), at: Date.now(), ...(here && { code, there: Date.now() }) });
    reply(res, 200, socialView(account, code));
    return;
  }
  const data = await readJson(req, res);
  if (data === undefined) {
    return;
  }
  let code = '';
  let answerData = {};
  if (action === 'friend') {
    code = social.befriend(id, data?.name);
  } else if (action === 'accept') {
    code = social.accept(id, data?.id);
  } else if (action === 'unfriend') {
    social.unfriend(id, data?.id);
    await recheck();
  } else if (action === 'read') {
    social.readNews(id, data?.remove === true);
  } else if (action === 'search') {
    answerData = { found: social.search(id, data?.name) };
  } else if (action === 'own') {
    const own = social.ownLobby(id);
    social.changeLobby(id, 'game', { code: own, game: data?.game });
    answerData = { link: linkTo('lobby', own) };
  } else if (action === 'home') {
    // Back to the friends, but only as long as somebody is still there.
    const current = social.currentLobby(id);
    const company = current && social.membersOf(current).some((member) => member.id !== id && whereIs(member.id).code === current);
    answerData = { link: linkTo('lobby', company ? current : social.ownLobby(id)) };
  } else if (action === 'say') {
    code = say(account, data);
  } else if (action === 'wish') {
    code = social.addWish(id, data?.text, data?.game);
  } else if (action === 'invite') {
    const own = social.invite(id, data?.id);
    code = own ? '' : 'NOBODY';
    answerData = { link: linkTo('lobby', own) };
  } else if (action === 'enter') {
    const lobby = social.lobby(String(data?.code));
    if (lobby && social.mayEnter(lobby, id)) {
      goInto(lobby, id);
    } else {
      code = 'CLOSED';
    }
  } else if (action === 'leave') {
    social.leave(id, data?.code);
    if (social.lobby(String(data?.code))?.owner !== id) {
      sendAway(id, (left) => left === data?.code);
    }
  } else if (['game', 'access', 'kick', 'level'].includes(action)) {
    code = social.changeLobby(id, action, data);
    const lobby = code ? null : social.lobby(String(data.code));
    const open = lobby && rooms[`${lobby.game}~${lobby.code}`];
    if (action === 'level' && open) {
      open.game.difficulty = social.levelOf(lobby.code, lobby.game);
    }
    await recheck();
  } else if (action === 'start') {
    const lobby = social.lobby(String(data?.code));
    if (lobby?.owner === id) {
      const path = `${lobby.game}~${lobby.code}`;
      // Closing a room below disconnects people who still belong to the group.
      const present = presentIn(lobby.code);
      if (rooms[path] && rooms[path].save !== (LASTING.includes(lobby.game) ? social.chosenSave(id, lobby.game) : '')) {
        closeRoom(path);
      }
      if (CREWS.includes(lobby.game)) {
        social.lockSave(social.chosenSave(id, lobby.game), present);
      }
      rounds.set(lobby.code, Date.now());
      answerData = { link: linkTo(lobby.game, lobby.code) };
    } else {
      code = 'BROKEN';
    }
  } else if (action === 'choose') {
    code = social.chooseSave(id, data?.id);
  } else if (action === 'create') {
    code = !LASTING.includes(data?.game) ? 'BROKEN' : social.createSave(id, data.game, data.name) ? '' : 'TOO_MANY_SAVES';
  } else if (action === 'delete') {
    code = dropSave(id, data?.id) ? '' : 'BROKEN';
  } else {
    code = 'BROKEN';
  }
  reply(res, code ? 400 : 200, { code, ...(!code && answerData) });
}

/**
 * Registration, invitations and accounts: `GET /admin` and `POST /admin/<action>`. Only for the administrator.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 * @param {string} action - Last part of the path.
 * @param {{id: string, name: string}} account - Checked account of the visitor.
 */
async function handleAdmin(req, res, action, account) {
  if (!social.isAdmin(account.id)) {
    reply(res, 403, { code: 'FORBIDDEN' });
    return;
  }
  if (req.method === 'GET') {
    const view = social.adminView();
    reply(res, 200, {
      ...view, accounts: view.accounts.map((entry) => ({ ...entry, ...whereIs(entry.id) })), games: GAME_NAMES,
      old: Object.keys(oldProgress()),
    });
    return;
  }
  const data = await readJson(req, res);
  if (data === undefined) {
    return;
  }
  if (action === 'adopt') {
    const owner = social.all('SELECT id FROM user WHERE id = ?', String(data?.id))[0]?.id;
    for (const [kind, saved] of Object.entries(owner ? oldProgress() : {})) {
      const save = social.createSave(owner, kind, 'Alte gemeinsame Runde');
      if (save) {
        saveProgress(fileOf(save), saved);
      }
    }
    if (owner) {
      social.set('adopted', owner);
    }
    reply(res, owner ? 200 : 400, { code: owner ? '' : 'BROKEN' });
    return;
  }
  if (!['reset', 'logout', 'remove'].includes(action)) {
    const code = social.administrate(action, data);
    reply(res, code ? 400 : 200, { code });
    return;
  }
  const user = social.manageable(data?.id);
  if (!user) {
    reply(res, 400, { code: 'NOBODY' });
    return;
  }
  let password = '';
  if (action === 'reset') {
    password = randomBytes(9).toString('base64url');
    await resetPassword(accounts, user.name, password);
  } else if (action === 'logout') {
    await endSessions(accounts, user.id);
  } else {
    const gone = social.removeAccount(user.id);
    for (const [path, room] of Object.entries(rooms)) {
      if (gone.lobbies.includes(room.code)) {
        closeRoom(path);
      }
    }
    gone.lobbies.forEach((code) => chats.delete(code));
    gone.saves.forEach((save) => deleteProgress(fileOf(save)));
  }
  await recheck(user.id);
  reply(res, 200, { code: '', password });
}

/** Headers of every answer: other sites cannot embed the pages, and browsers do not guess file types. */
const SAFETY = {
  'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'same-origin',
  'Content-Security-Policy': "frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
};
/** The only actions that work without being signed in. */
const PUBLIC_ACTIONS = ['signin', 'signup'];

/** Sends a page or a script. */
function send(res, type, content) {
  res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' });
  res.end(content);
}

/**
 * Answers a request. Everything that is not explicitly public needs a valid session, also addresses that do not exist.
 *
 * @param {import('node:http').IncomingMessage} req - The request.
 * @param {import('node:http').ServerResponse} res - The response.
 */
async function answer(req, res) {
  for (const [name, value] of Object.entries(SAFETY)) {
    res.setHeader(name, value);
  }
  if (!URL.canParse(req.url ?? '', 'http://host')) {
    res.writeHead(400).end();
    return;
  }
  const { pathname, search, searchParams } = new URL(req.url, 'http://host');
  const [, kind, name] = pathname.split('/');
  const reading = req.method === 'GET' || req.method === 'HEAD';
  if (!reading && req.method !== 'POST') {
    res.writeHead(405).end();
    return;
  }

  // Public part: whether the server is alive, who is signed in, and signing in.
  if (reading && pathname === '/health') {
    send(res, 'text/plain', 'ok');
    return;
  }
  if (kind === 'account' && (reading ? !name : PUBLIC_ACTIONS.includes(name))) {
    await handleAccount(req, res, name);
    return;
  }
  const account = await accountOf(accounts, req.headers.cookie);
  if (!account) {
    if (reading && pathname === '/konto') {
      send(res, html, loginPage);
    } else if (reading && (req.headers.accept ?? '').includes('text/html')) {
      res.writeHead(302, { Location: `/konto?zu=${encodeURIComponent(pathname + search)}`, 'Cache-Control': 'no-store' }).end();
    } else {
      reply(res, 401, { code: 'SIGN_IN' });
    }
    return;
  }

  // Everything below is only for people with an account.
  if (res.destroyed) {
    return;
  }
  if (kind === 'account' && !reading) {
    await handleAccount(req, res, name);
  } else if (kind === 'social') {
    await handleSocial(req, res, name, account);
  } else if (kind === 'admin') {
    await handleAdmin(req, res, name, account);
  } else if (kind === 'send' && !reading) {
    receivePost(req, res, name, account);
  } else if (kind === 'song') {
    await handleSong(req, res, name ?? '', pathname.split('/')[3] ?? '', account);
  } else if (!reading) {
    res.writeHead(405).end();
  } else if (kind === 'stream' && findRoom(name ?? '')) {
    openStream(req, res, findRoom(name), account);
  } else if (Object.hasOwn(createGame, pathname.slice(1)) && !searchParams.has('lobby')) {
    // Games only exist inside of lobbies.
    res.writeHead(302, { Location: `/lobby?spiel=${pathname.slice(1)}` }).end();
  } else if (pathname === '/freunde') {
    res.writeHead(302, { Location: '/#freunde' }).end();
  } else if (!Object.hasOwn(routes, pathname) || (pathname === '/verwaltung' && !social.isAdmin(account.id))) {
    res.writeHead(404).end();
  } else {
    const [type, content] = routes[pathname];
    send(res, type, type === html ? content.replace(ADMIN_SLOT, () => (social.isAdmin(account.id) ? adminLink(pathname) : '')) : content);
  }
}

const onRequest = (req, res) => {
  answer(req, res).catch((error) => {
    console.error('  Anfrage:', error.message);
    res.destroy();
  });
};

/** Tells the page that its lobby is gone, otherwise it would try to connect forever. */
function refuse(req, socket, head) {
  const connection = acceptWebSocket(req, socket, head, { onMessage() {}, onClose() {} });
  connection?.send(JSON.stringify({ t: 'denied', text: GONE }));
  connection?.close();
}

/** Opens a WebSocket, but only for people with an account. */
async function upgrade(req, socket, head) {
  const account = await accountOf(accounts, req.headers.cookie);
  if (socket.destroyed) {
    return;
  }
  if (!account) {
    socket.end('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
    return;
  }
  const [kind, code = ''] = (req.url ?? '').slice(1).split('~');
  if (kind === 'chat') {
    const lobby = social.lobby(code);
    if (!lobby || !social.mayEnter(lobby, account.id)) {
      refuse(req, socket, head);
      return;
    }
    const line = { account: account.id, code, cookie: req.headers.cookie };
    line.connection = acceptWebSocket(req, socket, head, { onMessage() {}, onClose: () => lines.delete(line) });
    if (line.connection) {
      lines.add(line);
    }
    return;
  }
  const room = findRoom((req.url ?? '').slice(1));
  if (!room) {
    refuse(req, socket, head);
    return;
  }
  const client = createClient(room, account, req);
  client.connection = acceptWebSocket(req, socket, head, {
    onMessage: (text) => handleMessage(client, text),
    onClose: () => dismiss(client),
  });
  if (client.connection) {
    welcome(client);
  }
}

const onUpgrade = (req, socket, head) => {
  // The account is looked up first, and the connection may break in the meantime.
  socket.on('error', () => socket.destroy());
  upgrade(req, socket, head).catch((error) => {
    console.error('  Verbindung:', error.message);
    socket.destroy();
  });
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
  for (const clients of [lines, ...Object.values(rooms).map((room) => room.clients)]) {
    for (const client of clients) {
      if (Date.now() - client.connection.lastSeen > 15000) {
        client.connection.terminate();
      } else {
        client.connection.ping();
      }
    }
  }
}, 1000);

/** Writes all new progress to disk and puts empty rooms to sleep. */
function saveAll() {
  Object.values(rooms).forEach(flush);
  if (vault.changed) {
    vault.changed = false;
    saveProgress('keller', vault.save());
  }
  for (const [path, { clients, emptySince }] of Object.entries(rooms)) {
    if (clients.size === 0 && Date.now() - emptySince > 60000) {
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
