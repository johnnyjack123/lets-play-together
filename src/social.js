import { randomInt } from 'node:crypto';

/** Games that can be played in a lobby, by room name, with the title shown to the players. */
export const GAME_NAMES = {
  rausschmiss: 'RAUSSCHMISS', snake: 'SCHLANGENGRUBE', rennen: 'SCHRÄGLAGE', tiefer: 'TIEFER', kapelle: 'KRACHKAPELLE', hoeher: 'HÖHER', keller: 'KELLERKINDER',
};
const ACCESS = ['friends', 'link'];
const MAX_LOBBIES = 6;
const MAX_FRIENDS = 200;
// Without characters that are easily confused.
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const randomCode = (length) => Array.from({ length }, () => LETTERS[randomInt(LETTERS.length)]).join('');

/** Friends, lobbies, invitation codes and the settings of the administrator, next to the accounts in the same database. */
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
    `);
    db.prepare("INSERT OR IGNORE INTO social_settings VALUES ('signup', ?)").run(signup ? 'open' : 'closed');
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
    } else {
      this.run('UPDATE social_invites SET used = NULL WHERE code = ? AND user IS NULL', code);
    }
  }

  /**
   * Everything the administrator sees.
   *
   * @returns {{open: boolean, invites: {code: string, user: string, used: boolean}[], accounts: number}} Settings, newest invitations first.
   */
  adminView() {
    return {
      open: this.signupOpen(),
      accounts: this.get('SELECT count(*) AS n FROM user').n,
      invites: this.all('SELECT i.code, i.used, u.name FROM social_invites i LEFT JOIN user u ON u.id = i.user ORDER BY i.used IS NOT NULL, i.created DESC, i.rowid DESC LIMIT 60')
        .map((row) => ({ code: row.code, used: row.used !== null, user: row.name ?? '' })),
    };
  }

  /**
   * Changes a setting of the server. The caller has to check `isAdmin` first.
   *
   * @param {string} action - `signup`, `invite` or `uninvite`.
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
    } else if (action === 'uninvite') {
      this.run('DELETE FROM social_invites WHERE code = ? AND used IS NULL', String(data?.code));
    } else {
      return 'BROKEN';
    }
    return '';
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
    const row = this.get('SELECT asker FROM social_friends WHERE a = ? AND b = ?', a, b);
    if (row) {
      this.run('UPDATE social_friends SET accepted = 1 WHERE a = ? AND b = ? AND asker <> ?', a, b, id);
      return '';
    }
    if (this.friendsOf(id).length >= MAX_FRIENDS) {
      return 'TOO_MANY';
    }
    this.run('INSERT INTO social_friends (a, b, asker) VALUES (?, ?, ?)', a, b, id);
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
    return this.run('UPDATE social_friends SET accepted = 1 WHERE a = ? AND b = ? AND asker = ?', a, b, String(other)) === 1 ? '' : 'NOBODY';
  }

  /**
   * Ends a friendship, declines a request or takes it back.
   *
   * @param {string} id - Account that decides.
   * @param {unknown} other - Id of the other account.
   */
  unfriend(id, other) {
    const [a, b] = [id, String(other)].sort();
    this.run('DELETE FROM social_friends WHERE a = ? AND b = ?', a, b);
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

  /**
   * Whether somebody may enter a lobby.
   *
   * @param {{owner: string, access: string}} lobby - The lobby.
   * @param {string} id - Account id, empty for guests.
   * @returns {boolean} The owner always may, friends of the owner too, everybody else only with open access.
   */
  mayEnter(lobby, id) {
    return lobby.access === 'link' || (id !== '' && (lobby.owner === id || this.areFriends(lobby.owner, id)));
  }

  /**
   * Own lobbies and those of friends.
   *
   * @param {string} id - Account id.
   * @returns {any[]} Lobbies as returned by `lobby`, own ones first.
   */
  lobbiesFor(id) {
    const friends = this.friendsOf(id).filter((friend) => friend.state === 'friend').map((friend) => friend.id);
    const marks = [id, ...friends].map(() => '?').join();
    return this.all(`SELECT l.code, l.game, l.owner, l.access, u.name AS ownerName FROM social_lobbies l JOIN user u ON u.id = l.owner WHERE l.owner IN (${marks}) ORDER BY l.owner <> ?, l.created DESC`, id, ...friends, id)
      .map((row) => ({ ...row }));
  }

  /**
   * Opens a lobby.
   *
   * @param {string} id - Account id of the owner.
   * @param {any} data - `game` and `access`.
   * @returns {{code: string, error: string}} Code of the new lobby, or an error code.
   */
  openLobby(id, data) {
    if (typeof data?.game !== 'string' || !Object.hasOwn(GAME_NAMES, data.game) || !ACCESS.includes(data.access)) {
      return { code: '', error: 'BROKEN' };
    }
    if (this.get('SELECT count(*) AS n FROM social_lobbies WHERE owner = ?', id).n >= MAX_LOBBIES) {
      return { code: '', error: 'TOO_MANY_LOBBIES' };
    }
    const code = randomCode(6);
    this.run('INSERT INTO social_lobbies VALUES (?, ?, ?, ?, ?)', code, data.game, id, data.access, Date.now());
    return { code, error: '' };
  }

  /**
   * Changes who may enter. Only for the owner.
   *
   * @param {string} id - Account id.
   * @param {any} data - `code` and `access`.
   * @returns {string} Error code, empty on success.
   */
  setAccess(id, data) {
    return ACCESS.includes(data?.access) && this.run('UPDATE social_lobbies SET access = ? WHERE code = ? AND owner = ?', data.access, String(data.code), id) === 1 ? '' : 'BROKEN';
  }

  /**
   * Closes a lobby for good. Only for the owner.
   *
   * @param {string} id - Account id.
   * @param {unknown} code - Lobby code.
   * @returns {boolean} Whether there was such a lobby.
   */
  closeLobby(id, code) {
    return this.run('DELETE FROM social_lobbies WHERE code = ? AND owner = ?', String(code), id) === 1;
  }
}
