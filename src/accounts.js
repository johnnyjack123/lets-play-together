import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { username } from 'better-auth/plugins/username';
import { Social } from './social.js';
import { dataFile, loadProgress, saveProgress } from './store.js';

/** Internal address of the auth library; the real host is checked before a request gets that far. */
const BASE = 'http://spieleabend.invalid';
const ACTIONS = {
  signup: '/sign-up/email',
  signin: '/sign-in/username',
  signout: '/sign-out',
  password: '/change-password',
};
const YEAR = 365 * 24 * 3600;

/** The signing key lives next to the progress, so moving that folder keeps everybody signed in. */
function loadSecret() {
  if (process.env.BETTER_AUTH_SECRET) {
    return process.env.BETTER_AUTH_SECRET;
  }
  let secret = loadProgress('account-key')?.secret;
  if (typeof secret !== 'string') {
    secret = randomBytes(32).toString('base64url');
    saveProgress('account-key', { secret });
  }
  return secret;
}

/**
 * Opens the account database and creates missing tables. The very first start also creates the administrator
 * and prints the password once, so that it can be read in the logs of the container.
 *
 * @param {{file?: string, secret?: string, signup?: boolean}} [options] - Database file, signing key and
 *   whether strangers may create accounts until the administrator changes it; the defaults come from the data folder and the environment.
 * @returns {Promise<{auth: any, social: Social}>} The Better Auth instance, and friends, lobbies and settings.
 */
export async function openAccounts({ file = dataFile('accounts.db'), secret = loadSecret(), signup = process.env.SIGNUP !== 'off' } = {}) {
  const db = new DatabaseSync(file);
  // Another process, such as the tool for new passwords, may hold the file for a moment.
  db.exec('PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 3000;');
  const options = {
    baseURL: BASE,
    basePath: '/auth',
    secret,
    database: db,
    telemetry: { enabled: false },
    logger: { level: 'error' },
    emailAndPassword: { enabled: true, minPasswordLength: 8, maxPasswordLength: 128 },
    session: { expiresIn: YEAR, updateAge: 24 * 3600 },
    plugins: [username({
      minUsernameLength: 2,
      maxUsernameLength: 14,
      usernameValidator: (name) => /^[\p{L}\p{N}][\p{L}\p{N} ._-]*$/u.test(name),
    })],
    // A whole game night may share one address, so the limits only stop password guessing.
    rateLimit: { enabled: true, window: 60, max: 100, customRules: { '/sign-in/username': { window: 60, max: 20 }, '/sign-up/email': { window: 60, max: 20 } } },
    advanced: { useSecureCookies: false, cookiePrefix: 'spieleabend', ipAddress: { ipAddressHeaders: ['x-player-address'] } },
  };
  const { runMigrations } = await getMigrations(options);
  await runMigrations();
  const accounts = { auth: betterAuth(options), social: new Social(db, signup) };
  if (!accounts.social.setting('admin')) {
    await createAdmin(accounts);
  }
  return accounts;
}

async function createAdmin(accounts) {
  const { auth, social } = accounts;
  let name = 'admin';
  for (let i = 2; social.find(name); i++) {
    name = `admin${i}`;
  }
  const password = randomBytes(9).toString('base64url');
  const response = await auth.handler(createRequest('signup', { name, password }, {}));
  const user = social.find(name);
  if (!response.ok || !user) {
    throw new Error('Das Admin-Konto konnte nicht angelegt werden');
  }
  social.set('admin', user.id);
  console.log(`
  ==================================================
   Admin-Konto angelegt (wird nur einmal angezeigt)
   Name:     ${name}
   Passwort: ${password}
   Nach dem Anmelden unter Konto das Passwort ändern.
  ==================================================
`);
}

function createRequest(action, { name = '', password = '', next = '' }, { cookie = '', address = 'server' }) {
  const body = {
    // The library insists on an address. Nobody ever writes to this one.
    signup: { email: `${randomUUID()}@spieleabend.invalid`, name, password, username: name, displayUsername: name },
    signin: { username: name, password, rememberMe: true },
    signout: {},
    password: { currentPassword: password, newPassword: next, revokeOtherSessions: true },
  }[action];
  return new Request(`${BASE}/auth${ACTIONS[action]}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, cookie, 'x-player-address': address },
    body: JSON.stringify(body),
  });
}

/**
 * Finds out which account a request belongs to.
 *
 * @param {{auth: any, social: Social}} accounts - Result of `openAccounts`.
 * @param {string | undefined} cookie - Cookie header of the request.
 * @returns {Promise<{id: string, name: string} | null>} The account, or `null` for guests and expired sessions.
 */
export async function accountOf({ auth }, cookie) {
  if (!cookie) {
    return null;
  }
  try {
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    return session ? { id: session.user.id, name: session.user.displayUsername ?? session.user.name } : null;
  } catch (error) {
    console.error('  Anmeldung konnte nicht geprüft werden:', error.message);
    return null;
  }
}

/**
 * Creates an account, signs in, signs out or changes the password. While registration is closed, a new account
 * needs an invitation.
 *
 * @param {{auth: any, social: Social}} accounts - Result of `openAccounts`.
 * @param {string} action - `signup`, `signin`, `signout` or `password`.
 * @param {any} data - Decoded request body with `name` and `password`, for `signup` also `code`, for `password` also `next`.
 * @param {{cookie?: string, address: string, secure: boolean}} client - Cookie header, network address and whether the page uses HTTPS.
 * @returns {Promise<{status: number, code: string, cookies: string[]}>} HTTP status, error code (empty on success) and cookies to set.
 */
export async function changeAccount({ auth, social }, action, data, { cookie = '', address, secure }) {
  if (!Object.hasOwn(ACTIONS, action)) {
    return { status: 404, code: 'UNKNOWN', cookies: [] };
  }
  const name = typeof data?.name === 'string' ? data.name.trim().replace(/\s+/g, ' ') : '';
  const password = typeof data?.password === 'string' ? data.password : '';
  const next = typeof data?.next === 'string' ? data.next : '';
  let invite = '';
  if (action === 'signup') {
    // An invitation is used up even while everybody may sign up, otherwise somebody else could use it later.
    invite = social.claimInvite(data?.code);
    if (!invite && !social.signupOpen()) {
      return { status: 403, code: 'INVITE_NEEDED', cookies: [] };
    }
  }
  let response;
  try {
    response = await auth.handler(createRequest(action, { name, password, next }, { cookie, address }));
  } finally {
    if (invite) {
      social.settleInvite(invite, response?.ok ? social.find(name)?.id ?? '' : '');
    }
  }
  let code = '';
  if (!response.ok) {
    try {
      code = (await response.json()).code ?? '';
    } catch {
      // Some errors have no body; the page then shows a general message.
    }
    code ||= response.status === 429 ? 'TOO_MANY_REQUESTS' : 'FAILED';
  }
  return { status: response.status, code, cookies: response.headers.getSetCookie().map((entry) => (secure ? `${entry}; Secure` : entry)) };
}

/**
 * Sets a new password and ends all sessions of the account. For the administrator, there is no e-mail to recover it.
 *
 * @param {{auth: any, social: Social}} accounts - Result of `openAccounts`.
 * @param {string} name - Account name.
 * @param {string} password - New password.
 * @returns {Promise<boolean>} `false` if there is no such account.
 */
export async function resetPassword({ auth }, name, password) {
  const context = await auth.$context;
  const user = await context.adapter.findOne({ model: 'user', where: [{ field: 'username', value: name.toLowerCase() }] });
  if (!user) {
    return false;
  }
  await context.internalAdapter.updatePassword(user.id, await context.password.hash(password));
  await context.adapter.deleteMany({ model: 'session', where: [{ field: 'userId', value: user.id }] });
  return true;
}

/**
 * Ends all sessions of an account, on every device.
 *
 * @param {{auth: any, social: Social}} accounts - Result of `openAccounts`.
 * @param {string} id - Account id.
 */
export async function endSessions({ auth }, id) {
  const context = await auth.$context;
  await context.adapter.deleteMany({ model: 'session', where: [{ field: 'userId', value: id }] });
}
