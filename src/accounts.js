import { randomBytes, randomUUID } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { betterAuth } from 'better-auth';
import { getMigrations } from 'better-auth/db/migration';
import { username } from 'better-auth/plugins/username';
import { dataFile, loadProgress, saveProgress } from './store.js';

/** Internal address of the auth library; the real host is checked before a request gets that far. */
const BASE = 'http://spieleabend.invalid';
const ACTIONS = {
  signup: '/sign-up/email',
  signin: '/sign-in/username',
  signout: '/sign-out',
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
 * Opens the account database and creates missing tables.
 *
 * @param {{file?: string, secret?: string, signup?: boolean}} [options] - Database file, signing key and
 *   whether strangers may create accounts; the defaults come from the data folder and the environment.
 * @returns {Promise<any>} The Better Auth instance.
 */
export async function openAccounts({ file = dataFile('accounts.db'), secret = loadSecret(), signup = process.env.SIGNUP !== 'off' } = {}) {
  const options = {
    baseURL: BASE,
    basePath: '/auth',
    secret,
    database: new DatabaseSync(file),
    telemetry: { enabled: false },
    logger: { level: 'error' },
    emailAndPassword: { enabled: true, disableSignUp: !signup, minPasswordLength: 6, maxPasswordLength: 128 },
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
  return betterAuth(options);
}

/**
 * Finds out which account a request belongs to.
 *
 * @param {any} auth - Result of `openAccounts`.
 * @param {string | undefined} cookie - Cookie header of the request.
 * @returns {Promise<{id: string, name: string} | null>} The account, or `null` for guests and expired sessions.
 */
export async function accountOf(auth, cookie) {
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
 * Creates an account, signs in or signs out.
 *
 * @param {any} auth - Result of `openAccounts`.
 * @param {string} action - `signup`, `signin` or `signout`.
 * @param {any} data - Decoded request body with `name` and `password`.
 * @param {{cookie?: string, address: string, secure: boolean}} client - Cookie header, network address and whether the page uses HTTPS.
 * @returns {Promise<{status: number, code: string, cookies: string[]}>} HTTP status, error code (empty on success) and cookies to set.
 */
export async function changeAccount(auth, action, data, { cookie = '', address, secure }) {
  if (!Object.hasOwn(ACTIONS, action)) {
    return { status: 404, code: 'UNKNOWN', cookies: [] };
  }
  const name = typeof data?.name === 'string' ? data.name.trim().replace(/\s+/g, ' ') : '';
  const password = typeof data?.password === 'string' ? data.password : '';
  const body = {
    // The library insists on an address. Nobody ever writes to this one.
    signup: { email: `${randomUUID()}@spieleabend.invalid`, name, password, username: name, displayUsername: name },
    signin: { username: name, password, rememberMe: true },
    signout: {},
  }[action];
  const response = await auth.handler(new Request(`${BASE}/auth${ACTIONS[action]}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: BASE, cookie, 'x-player-address': address },
    body: JSON.stringify(body),
  }));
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
 * @param {any} auth - Result of `openAccounts`.
 * @param {string} name - Account name.
 * @param {string} password - New password.
 * @returns {Promise<boolean>} `false` if there is no such account.
 */
export async function resetPassword(auth, name, password) {
  const context = await auth.$context;
  const user = await context.adapter.findOne({ model: 'user', where: [{ field: 'username', value: name.toLowerCase() }] });
  if (!user) {
    return false;
  }
  await context.internalAdapter.updatePassword(user.id, await context.password.hash(password));
  await context.adapter.deleteMany({ model: 'session', where: [{ field: 'userId', value: user.id }] });
  return true;
}
