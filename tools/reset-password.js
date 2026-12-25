// Usage: node tools/reset-password.js "Account name"   prints a new random password
import { randomBytes } from 'node:crypto';
import { openAccounts, resetPassword } from '../src/accounts.js';

const name = process.argv[2] ?? '';
const password = randomBytes(6).toString('base64url');
if (name && await resetPassword(await openAccounts(), name, password)) {
  console.log(`Neues Passwort für ${name}: ${password}`);
} else {
  console.error('Dieses Konto gibt es nicht. Aufruf: node tools/reset-password.js "Name"');
  process.exitCode = 1;
}
