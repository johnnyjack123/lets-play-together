import { DIFFICULTIES, NORMAL } from './difficulty.js';
import { randomInt } from 'node:crypto';

/** Games that can be played in a lobby, by room name, with title, color and a short text for the players. */
export const GAMES = {
  rausschmiss: { title: 'RAUSSCHMISS', color: '#ff3d8b', text: 'Alle von der Platte schubsen' },
  snake: { title: 'SCHLANGENGRUBE', color: '#8df04a', text: 'Snake gegeneinander' },
  rennen: { title: 'SCHRÄGLAGE', color: '#ff7a2f', text: '3D-Rennen mit Kippen' },
  tiefer: { title: 'TIEFER', color: '#ffb02e', text: 'Zusammen endlos graben' },
  kapelle: { title: 'KRACHKAPELLE', color: '#39e0c8', text: 'Zusammen Musik bauen' },
  platten: { title: 'PLATTENBAU', color: '#c86bff', text: 'Zusammen auflegen und Songs mixen' },
  hoeher: { title: 'HÖHER', color: '#ff8f5a', text: 'Mit dem Luftschiff zum Mond' },
  keller: { title: 'KELLERKINDER', color: '#b78bff', text: 'Dungeon Crawler im Team' },
};
/** Titles of the games by room name. */
export const GAME_NAMES = Object.fromEntries(Object.entries(GAMES).map(([id, { title }]) => [id, title]));
const ACCESS = ['friends', 'invite'];
const MAX_SAVES = 12;
const MAX_NEWS = 40;
const MAX_WISHES = 10;
const MAX_FRIENDS = 200;
// Without characters that are easily confused.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomCode = (length) => Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** Friends, lobbies, saved games, invitation codes and the settings of the administrator, next to the accounts in the same database. */
export class Social {
  /**
   * Creates missing tables.
   *
   * @param {import('node:sqlite').DatabaseSync} db - Database that already contains the table `user` of Better Auth.
   * @param {boolean} signup - Whether everybody may create an account until the administrator decides otherwise.
   */
  constructor(db, signup) {
    this.db = db;
    db.exec(`
      CREATE TABLE IF NOT EXISTS social_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS social_invites (code TEXT PRIMARY KEY, created INTEGER NOT NULL, used INTEGER, user TEXT);
      CREATE TABLE IF NOT EXISTS social_friends (a TEXT NOT NULL, b TEXT NOT NULL, asker TEXT NOT NULL, accepted INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (a, b));
      CREATE INDEX IF NOT EXISTS social_friends_b ON social_friends (b);
      CREATE TABLE IF NOT EXISTS social_lobbies (code TEXT PRIMARY KEY, game TEXT NOT NULL, owner TEXT NOT NULL, access TEXT NOT NULL, created INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS social_members (lobby TEXT NOT NULL, user TEXT NOT NULL, state TEXT NOT NULL, PRIMARY KEY (lobby, user));
      CREATE INDEX IF NOT EXISTS social_members_user ON social_members (user);
      CREATE TABLE IF NOT EXISTS social_saves (id TEXT PRIMARY KEY, owner TEXT NOT NULL, game TEXT NOT NULL, name TEXT NOT NULL, created INTEGER NOT NULL, chosen INTEGER NOT NULL);
      CREATE TABLE IF NOT EXISTS social_players (save TEXT NOT NULL, user TEXT NOT NULL, PRIMARY KEY (save, user));
      CREATE TABLE IF NOT EXISTS social_news (id INTEGER PRIMARY KEY, user TEXT NOT NULL, kind TEXT NOT NULL, who TEXT NOT NULL, at INTEGER NOT NULL, seen INTEGER NOT NULL DEFAULT 0);
      CREATE TABLE IF NOT EXISTS social_levels (lobby TEXT NOT NULL, game TEXT NOT NULL, level INTEGER NOT NULL, PRIMARY KEY (lobby, game));
      CREATE TABLE IF NOT EXISTS social_wishes (id INTEGER PRIMARY KEY, user TEXT NOT NULL, game TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL);
      CREATE INDEX IF NOT EXISTS social_news_user ON social_news (user);
      UPDATE social_lobbies SET access = 'friends' WHERE access NOT IN ('friends', 'invite');
    `);
    if (!this.all('PRAGMA table_info(social_saves)').some(({ name }) => name === 'locked')) {
      db.exec('ALTER TABLE social_saves ADD COLUMN locked INTEGER NOT NULL DEFAULT 0');
    }
    db.prepare("INSERT OR IGNORE INTO social_settings VALUES ('signup', ?)").run(signup ? 'open' : 'closed');
    if (!this.setting('single')) {
      // Up to version 2.0 people stayed in every lobby they had ever opened.
      this.run("UPDATE social_members SET state = 'guest' WHERE state = 'member'");
      this.set('single', 'yes');
    }
  }

  get(sql, ...values) {
    return this.db.prepare(sql).get(...values);
  }

  all(sql, ...values) {
    return this.db.prepare(sql).all(...values);
  }

  /** Runs a change and returns the number of affected rows. */
  run(sql, ...values) {
    return Number(this.db.prepare(sql).run(...values).changes);
  }

  setting(key) {
    return this.get('SELECT value FROM social_settings WHERE key = ?', key)?.value ?? '';
  }

  set(key, value) {
    this.run('INSERT INTO social_settings VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value', key, value);
  }

  /**
   * Finds an account by its name; upper and lower case do not matter.
   *
   * @param {unknown} name - Account name.
   * @returns {{id: string, name: string} | null} The account, or `null`.
   */
  find(name) {
    const row = typeof name === 'string' ? this.get('SELECT id, name FROM user WHERE username = ?', name.trim().replace(/\s+/g, ' ').toLowerCase()) : null;
    return row ? { id: row.id, name: row.name } : null;
  }

  /**
   * Whether an account may change the settings of the server.
   *
   * @param {string} id - Account id.
   * @returns {boolean} `true` for the administrator.
   */
  isAdmin(id) {
    const admin = this.setting('admin');
    return admin !== '' && admin === id;
  }

  /* ---------- Invitations ---------- */

  /**
   * Whether everybody may create an account without an invitation.
   *
   * @returns {boolean} The current setting.
   */
  signupOpen() {
    return this.setting('signup') === 'open';
  }

  /**
   * Marks an invitation as used. Two people with the same code cannot both succeed.
   *
   * @param {unknown} code - Code as typed, case and spaces do not matter.
   * @returns {string} The normalized code, or an empty string if it is unknown or used up.
   */
  claimInvite(code) {
    const clean = typeof code === 'string' ? code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20) : '';
    return this.run('UPDATE social_invites SET used = ? WHERE code = ? AND used IS NULL', Date.now(), clean) === 1 ? clean : '';
  }

  /**
   * Completes or releases a claimed invitation.
   *
   * @param {string} code - Result of `claimInvite`.
   * @param {string} user - Id of the new account, or an empty string if creating it failed.
   */
  settleInvite(code, user) {
    if (user) {
      this.run('UPDATE social_invites SET user = ? WHERE code = ?', user, code);
      this.notify(this.setting('admin'), 'joined', user);
    } else {
      this.run('UPDATE social_invites SET used = NULL WHERE code = ? AND user IS NULL', code);
    }
  }

  /**
   * Everything the administrator sees.
   *
   * @returns {{open: boolean, invites: string[], wishes: {id: number, name: string, game: string, text: string, at: number}[], accounts: {id: string, name: string, since: string, admin: boolean}[]}} Settings, and the codes nobody has used yet, newest first.
   */
  adminView() {
    return {
      open: this.signupOpen(),
      accounts: this.all('SELECT id, name, createdAt FROM user ORDER BY name COLLATE NOCASE').map((row) => ({ id: row.id, name: row.name, since: row.createdAt, admin: this.isAdmin(row.id) })),
      wishes: this.all('SELECT w.id, u.name, w.game, w.text, w.at FROM social_wishes w JOIN user u ON u.id = w.user ORDER BY w.id DESC').map((row) => ({ ...row })),
      invites: this.all('SELECT code FROM social_invites WHERE used IS NULL ORDER BY created DESC, rowid DESC').map((row) => row.code),
    };
  }

  /**
   * Changes a setting of the server. The caller has to check `isAdmin` first.
   *
   * @param {string} action - `signup`, `invite`, `uninvite`, or `done` and `drop` for an idea.
   * @param {any} data - Decoded request body.
   * @returns {string} Error code, empty on success.
   */
  administrate(action, data) {
    if (action === 'signup' && typeof data?.open === 'boolean') {
      this.set('signup', data.open ? 'open' : 'closed');
    } else if (action === 'invite') {
      if (this.get('SELECT count(*) AS n FROM social_invites WHERE used IS NULL').n >= 50) {
        return 'TOO_MANY';
      }
      this.run('INSERT INTO social_invites (code, created) VALUES (?, ?)', randomCode(10), Date.now());
    } else if (action === 'done' || action === 'drop') {
      const wish = this.get('SELECT user FROM social_wishes WHERE id = ?', Number(data?.id) || 0);
      this.run('DELETE FROM social_wishes WHERE id = ?', Number(data?.id) || 0);
      if (wish && action === 'done' && !this.isAdmin(wish.user)) {
        this.notify(wish.user, 'done', this.setting('admin'));
      }
    } else if (action === 'uninvite') {
      this.run('DELETE FROM social_invites WHERE code = ? AND used IS NULL', String(data?.code));
    } else {
      return 'BROKEN';
    }
    return '';
  }

  /**
   * Looks up an account the administrator wants to change.
   *
   * @param {unknown} id - Account id.
   * @returns {{id: string, name: string} | null} The account, or `null` if it is unknown or the administrator itself.
   */
  manageable(id) {
    const row = typeof id === 'string' && !this.isAdmin(id) ? this.get('SELECT id, name FROM user WHERE id = ?', id) : null;
    return row ? { id: row.id, name: row.name } : null;
  }

  /**
   * Deletes an account with its sessions, friendships and lobbies.
   *
   * @param {string} id - Account id.
   * @returns {{lobbies: string[], saves: string[]}} Codes of the lobbies and ids of the saved games that are gone with it.
   */
  removeAccount(id) {
    const lobbies = this.all('SELECT code FROM social_lobbies WHERE owner = ?', id).map((row) => row.code);
    const saves = this.all('SELECT id FROM social_saves WHERE owner = ?', id).map((row) => row.id);
    this.db.exec('BEGIN IMMEDIATE');
    try {
      this.run('DELETE FROM social_members WHERE user = ? OR lobby IN (SELECT code FROM social_lobbies WHERE owner = ?)', id, id);
      this.run('DELETE FROM social_levels WHERE lobby IN (SELECT code FROM social_lobbies WHERE owner = ?)', id);
      this.run('DELETE FROM social_lobbies WHERE owner = ?', id);
      this.run('DELETE FROM social_news WHERE user = ? OR who = ?', id, id);
      this.run('DELETE FROM social_wishes WHERE user = ?', id);
      this.run('DELETE FROM social_players WHERE user = ? OR save IN (SELECT id FROM social_saves WHERE owner = ?)', id, id);
      this.run('DELETE FROM social_saves WHERE owner = ?', id);
      this.run('DELETE FROM social_friends WHERE a = ? OR b = ?', id, id);
      this.run('DELETE FROM session WHERE userId = ?', id);
      this.run('DELETE FROM account WHERE userId = ?', id);
      this.run('DELETE FROM user WHERE id = ?', id);
      this.db.exec('COMMIT');
    } catch (error) {
      this.db.exec('ROLLBACK');
      throw error;
    }
    return { lobbies, saves };
  }

  /* ---------- Friends ---------- */

  /**
   * Whether two accounts have confirmed their friendship.
   *
   * @param {string} one - Account id.
   * @param {string} two - Account id.
   * @returns {boolean} `false` also for open requests.
   */
  areFriends(one, two) {
    const [a, b] = [one, two].sort();
    return this.get('SELECT accepted FROM social_friends WHERE a = ? AND b = ?', a, b)?.accepted === 1;
  }

  /**
   * Friends and open requests of an account.
   *
   * @param {string} id - Account id.
   * @returns {{id: string, name: string, state: 'friend' | 'asked' | 'asks'}[]} `asked`: waiting for the other one, `asks`: waiting for this account.
   */
  friendsOf(id) {
    return this.all('SELECT u.id, u.name, f.asker, f.accepted FROM social_friends f JOIN user u ON u.id = CASE f.a WHEN ? THEN f.b ELSE f.a END WHERE f.a = ? OR f.b = ? ORDER BY u.name COLLATE NOCASE', id, id, id)
      .map((row) => ({ id: row.id, name: row.name, state: row.accepted ? 'friend' : row.asker === id ? 'asked' : 'asks' }));
  }

  /**
   * Asks for a friendship, or confirms it if the other one has already asked.
   *
   * @param {string} id - Account that asks.
   * @param {unknown} name - Account name of the other one.
   * @returns {string} Error code, empty on success.
   */
  befriend(id, name) {
    const other = this.find(name);
    if (!other) {
      return 'NOBODY';
    }
    if (other.id === id) {
      return 'YOURSELF';
    }
    const [a, b] = [id, other.id].sort();
    const row = this.get('SELECT asker, accepted FROM social_friends WHERE a = ? AND b = ?', a, b);
    if (row?.accepted) {
      return '';
    }
    if (row) {
      return row.asker === id ? '' : this.accept(id, other.id);
    }
    if (this.friendsOf(id).length >= MAX_FRIENDS) {
      return 'TOO_MANY';
    }
    this.run('INSERT INTO social_friends (a, b, asker) VALUES (?, ?, ?)', a, b, id);
    this.notify(other.id, 'asked', id);
    return '';
  }

  /**
   * Confirms a request. Only the one who was asked can do that.
   *
   * @param {string} id - Account that confirms.
   * @param {unknown} other - Account id of the one who asked.
   * @returns {string} Error code, empty on success.
   */
  accept(id, other) {
    const [a, b] = [id, String(other)].sort();
    if (this.run('UPDATE social_friends SET accepted = 1 WHERE a = ? AND b = ? AND asker = ? AND accepted = 0', a, b, String(other)) === 0) {
      return 'NOBODY';
    }
    this.notify(String(other), 'accepted', id);
    return '';
  }

  /**
   * Ends a friendship, declines a request or takes it back. Both also lose their places in each other's lobbies.
   *
   * @param {string} id - Account that decides.
   * @param {unknown} other - Id of the other account.
   */
  unfriend(id, other) {
    const [a, b] = [id, String(other)].sort();
    this.run('DELETE FROM social_friends WHERE a = ? AND b = ?', a, b);
    // Requests and invitations that no longer lead anywhere would only confuse.
    this.run('DELETE FROM social_news WHERE (user = ? AND who = ?) OR (user = ? AND who = ?)', a, b, b, a);
    for (const [owner, guest] of [[a, b], [b, a]]) {
      this.run('DELETE FROM social_members WHERE user = ? AND lobby IN (SELECT code FROM social_lobbies WHERE owner = ?)', guest, owner);
    }
  }

  /**
   * Finds accounts by a part of their name.
   *
   * @param {string} id - Account that searches.
   * @param {unknown} name - At least two characters.
   * @returns {{id: string, name: string, state: string}[]} At most eight accounts, `state` as in `friendsOf` or empty.
   */
  search(id, name) {
    const text = typeof name === 'string' ? name.trim().toLowerCase().slice(0, 14) : '';
    if (text.length < 2) {
      return [];
    }
    const known = new Map(this.friendsOf(id).map((friend) => [friend.id, friend.state]));
    return this.all('SELECT id, name FROM user WHERE instr(username, ?) > 0 AND id <> ? ORDER BY instr(username, ?), length(username), username LIMIT 8', text, id, text)
      .map((row) => ({ id: row.id, name: row.name, state: known.get(row.id) ?? '' }));
  }

  /* ---------- Ideas ---------- */

  /**
   * Keeps an idea for the games until the administrator has dealt with it.
   *
   * @param {string} id - Account id of the author.
   * @param {unknown} text - The idea, at most 500 characters are kept.
   * @param {unknown} game - Game it came from; anything unknown counts as general.
   * @returns {string} Error code, empty on success.
   */
  addWish(id, text, game) {
    const clean = [...(typeof text === 'string' ? text : '').replace(/[\p{Cc}\u2028-\u202e\u2066-\u2069]/gu, ' ').replace(/\s+/g, ' ').trim()].slice(0, 500).join('');
    if (!clean) {
      return 'BROKEN';
    }
    if (this.get('SELECT count(*) AS n FROM social_wishes WHERE user = ?', id).n >= MAX_WISHES) {
      return 'TOO_MANY_WISHES';
    }
    this.run('INSERT INTO social_wishes (user, game, text, at) VALUES (?, ?, ?, ?)', id, typeof game === 'string' && Object.hasOwn(GAME_NAMES, game) ? game : '', clean, Date.now());
    if (!this.isAdmin(id)) {
      this.notify(this.setting('admin'), 'wish', id);
    }
    return '';
  }

  /* ---------- News ---------- */

  /**
   * Tells an account that something has happened. The same news from the same person only counts once.
   *
   * @param {string} user - Account that gets the news.
   * @param {'asked' | 'accepted' | 'invited' | 'joined' | 'wish' | 'done'} kind - Friend request, accepted request, invitation to a lobby,
   *   for the administrator a new account with an invitation code or a new idea, or an idea that has been put into practice.
   * @param {string} who - Account that caused it.
   */
  notify(user, kind, who) {
    this.run('DELETE FROM social_news WHERE user = ? AND kind = ? AND who = ?', user, kind, who);
    this.run('INSERT INTO social_news (user, kind, who, at) VALUES (?, ?, ?, ?)', user, kind, who, Date.now());
    this.run('DELETE FROM social_news WHERE user = ? AND id NOT IN (SELECT id FROM social_news WHERE user = ? ORDER BY id DESC LIMIT ?)', user, user, MAX_NEWS);
  }

  /**
   * News of an account, the latest first.
   *
   * @param {string} id - Account id.
   * @returns {{id: number, kind: string, who: string, name: string, at: number, fresh: boolean}[]} `fresh` until `readNews`.
   */
  newsFor(id) {
    return this.all('SELECT n.id, n.kind, n.who, u.name, n.at, n.seen FROM social_news n JOIN user u ON u.id = n.who WHERE n.user = ? ORDER BY n.id DESC', id)
      .map(({ seen, ...row }) => ({ ...row, fresh: seen === 0 }));
  }

  /**
   * Marks all news as read, or deletes them.
   *
   * @param {string} id - Account id.
   * @param {boolean} remove - Whether to delete them.
   */
  readNews(id, remove) {
    this.run(remove ? 'DELETE FROM social_news WHERE user = ?' : 'UPDATE social_news SET seen = 1 WHERE user = ?', id);
  }

  /* ---------- Lobbies ---------- */

  /**
   * Looks up a lobby.
   *
   * @param {string} code - Lobby code.
   * @returns {{code: string, game: string, owner: string, ownerName: string, access: string} | null} The lobby, or `null`.
   */
  lobby(code) {
    const row = this.get('SELECT l.code, l.game, l.owner, l.access, u.name AS ownerName FROM social_lobbies l JOIN user u ON u.id = l.owner WHERE l.code = ?', code);
    return row ? { ...row } : null;
  }

  /** Place of an account in a lobby: `member` is there now, `guest` was there and may come back, `invited`, `banned` or empty. */
  placeOf(code, id) {
    return this.get('SELECT state FROM social_members WHERE lobby = ? AND user = ?', code, id)?.state ?? '';
  }

  /**
   * Whether somebody may enter a lobby. Only the owner and friends of the owner ever can.
   *
   * @param {{code: string, owner: string, access: string}} lobby - The lobby.
   * @param {string} id - Account id.
   * @returns {boolean} With the access `invite` friends also need an invitation; nobody who was thrown out gets in.
   */
  mayEnter(lobby, id) {
    if (lobby.owner === id) {
      return true;
    }
    if (!this.areFriends(lobby.owner, id)) {
      return false;
    }
    const place = this.placeOf(lobby.code, id);
    return place !== 'banned' && (lobby.access === 'friends' || place !== '');
  }

  /**
   * The lobby of an account. It is created when it is needed for the first time.
   *
   * @param {string} id - Account id of the owner.
   * @returns {string} Lobby code.
   */
  ownLobby(id) {
    const row = this.get('SELECT code FROM social_lobbies WHERE owner = ? ORDER BY created DESC, rowid DESC LIMIT 1', id);
    if (row) {
      return row.code;
    }
    const code = randomCode(6);
    this.run('INSERT INTO social_lobbies VALUES (?, ?, ?, ?, ?)', code, 'keller', id, 'friends', Date.now());
    return code;
  }

  /**
   * Own lobbies and those of friends that are open for this account.
   *
   * @param {string} id - Account id.
   * @returns {any[]} Lobbies as returned by `lobby`, own ones first.
   */
  lobbiesFor(id) {
    const owners = [id, ...this.friendsOf(id).filter((friend) => friend.state === 'friend').map((friend) => friend.id)];
    return this.all(`SELECT l.code, l.game, l.owner, l.access, u.name AS ownerName FROM social_lobbies l JOIN user u ON u.id = l.owner WHERE l.owner IN (${owners.map(() => '?').join()}) ORDER BY l.owner <> ?, u.name COLLATE NOCASE`, ...owners, id)
      .map((row) => ({ ...row })).filter((lobby) => this.mayEnter(lobby, id));
  }

  /**
   * Open invitations of an account.
   *
   * @param {string} id - Account id.
   * @returns {{code: string, owner: string, ownerId: string, game: string}[]} Lobbies with name and id of the owner.
   */
  invitationsFor(id) {
    return this.all("SELECT l.code, l.game, u.name AS owner, l.owner AS ownerId FROM social_members m JOIN social_lobbies l ON l.code = m.lobby JOIN user u ON u.id = l.owner WHERE m.user = ? AND m.state = 'invited'", id)
      .map((row) => ({ ...row }));
  }

  /**
   * People in a lobby.
   *
   * @param {string} code - Lobby code.
   * @returns {{id: string, name: string, state: string}[]} The owner first (`owner`), then `member` and `invited`.
   */
  membersOf(code) {
    return this.all("SELECT u.id, u.name, 'owner' AS state FROM social_lobbies l JOIN user u ON u.id = l.owner WHERE l.code = ?", code)
      .concat(this.all("SELECT u.id, u.name, m.state FROM social_members m JOIN user u ON u.id = m.user WHERE m.lobby = ? AND m.state IN ('member', 'invited') ORDER BY m.state DESC, u.name COLLATE NOCASE", code))
      .map((row) => ({ ...row }));
  }

  /**
   * Difficulty that the host has chosen for a game.
   *
   * @param {string} code - Lobby code.
   * @param {string} game - Name of the game.
   * @returns {number} Index in `DIFFICULTIES`.
   */
  levelOf(code, game) {
    return this.get('SELECT level FROM social_levels WHERE lobby = ? AND game = ?', code, game)?.level ?? NORMAL;
  }

  /** Notes the place of somebody in a lobby. */
  setPlace(code, id, state) {
    this.run('INSERT INTO social_members VALUES (?, ?, ?) ON CONFLICT (lobby, user) DO UPDATE SET state = excluded.state', code, id, state);
  }

  /**
   * Makes somebody a member of a lobby and takes them out of all others, because everybody is in exactly one lobby.
   * The caller has to check `mayEnter` first.
   *
   * @param {{code: string, owner: string}} lobby - The lobby.
   * @param {string} id - Account id.
   * @returns {boolean} Whether they were somewhere else before.
   */
  enter(lobby, id) {
    const moved = this.run("UPDATE social_members SET state = 'guest' WHERE user = ? AND state = 'member' AND lobby <> ?", id, lobby.code) > 0;
    if (lobby.owner === id || this.placeOf(lobby.code, id) === 'member') {
      return moved;
    }
    this.setPlace(lobby.code, id, 'member');
    return true;
  }

  /**
   * The one lobby an account is in: the lobby of a friend after entering it, otherwise the own one.
   *
   * @param {string} id - Account id.
   * @returns {string} Lobby code, empty if there is no own lobby yet.
   */
  currentLobby(id) {
    const row = this.get("SELECT lobby FROM social_members WHERE user = ? AND state = 'member'", id);
    const lobby = row ? this.lobby(row.lobby) : null;
    if (lobby && this.mayEnter(lobby, id)) {
      return lobby.code;
    }
    return this.get('SELECT code FROM social_lobbies WHERE owner = ? ORDER BY created DESC, rowid DESC LIMIT 1', id)?.code ?? '';
  }

  /**
   * Invites a friend to the own lobby. Also lets somebody back in who was thrown out.
   *
   * @param {string} id - Account id of the owner.
   * @param {unknown} other - Account id of the friend.
   * @returns {string} Code of the lobby, or an empty string if they are not friends.
   */
  invite(id, other) {
    if (typeof other !== 'string' || !this.areFriends(id, other)) {
      return '';
    }
    const code = this.ownLobby(id);
    if (this.placeOf(code, other) !== 'member') {
      this.setPlace(code, other, 'invited');
      this.notify(other, 'invited', id);
    }
    return code;
  }

  /**
   * Leaves a lobby or declines an invitation.
   *
   * @param {string} id - Account id.
   * @param {unknown} code - Lobby code.
   */
  leave(id, code) {
    this.run("DELETE FROM social_members WHERE lobby = ? AND user = ? AND state <> 'banned'", String(code), id);
  }

  /**
   * Changes a lobby. Only for the owner.
   *
   * @param {string} id - Account id.
   * @param {string} action - `game` with the next game, `access` with who may enter, `level` with the difficulty of the chosen game, or `kick` with the `id` of a guest.
   * @param {any} data - `code` of the lobby and the value.
   * @returns {string} Error code, empty on success.
   */
  changeLobby(id, action, data) {
    const lobby = this.lobby(String(data?.code));
    if (lobby?.owner !== id) {
      return 'BROKEN';
    }
    if (action === 'game' && typeof data.game === 'string' && Object.hasOwn(GAME_NAMES, data.game)) {
      this.run('UPDATE social_lobbies SET game = ? WHERE code = ?', data.game, lobby.code);
    } else if (action === 'access' && ACCESS.includes(data.access)) {
      this.run('UPDATE social_lobbies SET access = ? WHERE code = ?', data.access, lobby.code);
    } else if (action === 'level' && Number.isInteger(data.level) && DIFFICULTIES[data.level]) {
      this.run('INSERT INTO social_levels VALUES (?, ?, ?) ON CONFLICT (lobby, game) DO UPDATE SET level = excluded.level', lobby.code, lobby.game, data.level);
    } else if (action === 'kick' && typeof data.id === 'string' && this.areFriends(id, data.id)) {
      this.setPlace(lobby.code, data.id, 'banned');
    } else {
      return 'BROKEN';
    }
    return '';
  }

  /* ---------- Saved games ---------- */

  /**
   * Saved games of an account for one game, the oldest first.
   *
   * @param {string} owner - Account id.
   * @param {string} game - Name of the game.
   * @returns {{id: string, name: string, chosen: boolean, locked: boolean, people: string}[]} `people` lists everybody who has played there, or the fixed group if it is `locked`.
   */
  savesOf(owner, game) {
    return this.all("SELECT s.id, s.name, s.chosen, s.locked, (SELECT group_concat(u.name, ', ') FROM social_players p JOIN user u ON u.id = p.user WHERE p.save = s.id) AS people FROM social_saves s WHERE s.owner = ? AND s.game = ? ORDER BY s.created, s.rowid", owner, game)
      .map((row) => ({ id: row.id, name: row.name, chosen: row.chosen === 1, locked: row.locked === 1, people: row.people ?? '' }));
  }

  /**
   * The saved game an account continues with. The first one is created when it is needed.
   *
   * @param {string} owner - Account id.
   * @param {string} game - Name of the game.
   * @returns {string} Id of the saved game.
   */
  chosenSave(owner, game) {
    const row = this.get('SELECT id FROM social_saves WHERE owner = ? AND game = ? ORDER BY chosen DESC, created DESC LIMIT 1', owner, game);
    return row?.id ?? this.createSave(owner, game, '');
  }

  /**
   * Creates a saved game and chooses it.
   *
   * @param {string} owner - Account id.
   * @param {string} game - Name of the game.
   * @param {unknown} name - Name shown in the lobby; without one it gets a number.
   * @returns {string} Id, or an empty string if there are too many.
   */
  createSave(owner, game, name) {
    const count = this.get('SELECT count(*) AS n FROM social_saves WHERE owner = ? AND game = ?', owner, game).n;
    if (count >= MAX_SAVES) {
      return '';
    }
    const id = randomCode(12);
    const title = typeof name === 'string' ? name.trim().replace(/\s+/g, ' ').slice(0, 28) : '';
    this.run('INSERT INTO social_saves (id, owner, game, name, created, chosen) VALUES (?, ?, ?, ?, ?, 0)', id, owner, game, title || `Spielstand ${count + 1}`, Date.now());
    this.chooseSave(owner, id);
    return id;
  }

  /**
   * Chooses the saved game to continue with.
   *
   * @param {string} owner - Account id.
   * @param {unknown} id - Id of the saved game.
   * @returns {string} Error code, empty on success.
   */
  chooseSave(owner, id) {
    const save = this.get('SELECT game FROM social_saves WHERE id = ? AND owner = ?', String(id), owner);
    if (!save) {
      return 'BROKEN';
    }
    this.run('UPDATE social_saves SET chosen = (id = ?) WHERE owner = ? AND game = ?', String(id), owner, save.game);
    return '';
  }

  /**
   * Deletes a saved game. The caller has to delete its file.
   *
   * @param {string} owner - Account id.
   * @param {unknown} id - Id of the saved game.
   * @returns {boolean} Whether it belonged to the account.
   */
  deleteSave(owner, id) {
    if (this.run('DELETE FROM social_saves WHERE id = ? AND owner = ?', String(id), owner) === 0) {
      return false;
    }
    this.run('DELETE FROM social_players WHERE save = ?', String(id));
    return true;
  }

  /**
   * Notes that somebody has played a saved game.
   *
   * @param {string} save - Id of the saved game.
   * @param {string} user - Account id.
   */
  notePlayer(save, user) {
    this.run('INSERT OR IGNORE INTO social_players VALUES (?, ?)', save, user);
  }

  /**
   * Fixes the group of a saved game for good. Everybody who has already played it belongs to it as well.
   *
   * @param {string} save - Id of the saved game.
   * @param {string[]} users - Account ids of those who are there now. Ignored if the group is already fixed.
   */
  lockSave(save, users) {
    if (this.run('UPDATE social_saves SET locked = 1 WHERE id = ? AND locked = 0', save) === 1) {
      users.forEach((user) => this.notePlayer(save, user));
    }
  }

  /**
   * The fixed group of a saved game.
   *
   * @param {string} save - Id of the saved game.
   * @returns {{id: string, name: string}[] | null} The people, or `null` as long as everybody in the lobby may join.
   */
  crewOf(save) {
    if (this.get('SELECT locked FROM social_saves WHERE id = ?', save)?.locked !== 1) {
      return null;
    }
    return this.all('SELECT u.id, u.name FROM social_players p JOIN user u ON u.id = p.user WHERE p.save = ? ORDER BY u.name COLLATE NOCASE', save).map((row) => ({ ...row }));
  }

  /**
   * Turns the lobbies of version 1.2, which had one game each, into saved games. Everybody keeps the newest lobby.
   *
   * @param {(code: string, save: string) => void} move - Renames the file of a lobby to that of a saved game.
   * @param {string[]} lasting - Games with progress.
   */
  mergeLobbies(move, lasting) {
    if (this.setting('merged')) {
      return;
    }
    for (const { code, game, owner } of this.all('SELECT code, game, owner FROM social_lobbies ORDER BY created')) {
      const save = lasting.includes(game) ? this.createSave(owner, game, '') : '';
      if (save) {
        move(code, save);
      }
    }
    this.run('DELETE FROM social_lobbies WHERE EXISTS (SELECT 1 FROM social_lobbies n WHERE n.owner = social_lobbies.owner AND (n.created > social_lobbies.created OR (n.created = social_lobbies.created AND n.rowid > social_lobbies.rowid)))');
    this.set('merged', 'yes');
  }
}
