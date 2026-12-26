import { nav } from './nav.js';
import { styles } from './styles.js';

/** Look shared by the pages about accounts and friends. */
export const plainStyles = `${styles}
html, body { height: auto; min-height: 100vh; overflow: auto; touch-action: auto; }
body { background: radial-gradient(circle at 15% 0, #3a1650, transparent 55%), radial-gradient(circle at 90% 90%, #123a5a, transparent 55%), #0b0820; background-attachment: fixed; }
main { width: min(560px, 100%); margin: auto; padding: 26px 18px 60px; }
h1 { transform: none; font-size: clamp(34px, 10vw, 56px); text-shadow: 0 .06em 0 #7b6cff; }
h2 { font-size: 21px; margin: 34px 0 12px; }
p { font-size: 16px; line-height: 1.5; margin: 14px 0; }
form { display: grid; gap: 12px; }
label { font-size: 15px; font-weight: 700; display: grid; gap: 6px; }
main input, main select { width: 100% !important; text-align: left; font: inherit; font-size: 18px; padding: 13px 16px; border-radius: 14px; border: 2px solid #7b6cff; background: #150e33; color: #fff; user-select: text; -webkit-user-select: text; }
main button, .button { padding: 13px 18px; font-size: 17px; font-weight: 800; border-radius: 14px; background: #7b6cff; color: #fff; text-decoration: none; display: inline-block; text-align: center; }
main button.second { background: #2b2158; } main button.small, .button.small { padding: 9px 13px; font-size: 14px; } main button:disabled { opacity: .5; }
main .tabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; background: #150e33; border-radius: 16px; padding: 5px; }
main .tabs button { background: none; font-size: 15px; padding: 11px 8px; border-radius: 12px; } main .tabs [aria-pressed=true] { background: #7b6cff; }
.message { min-height: 24px; color: #ffcf4a; font-weight: 700; }
main a:not(.button) { color: #b9b0ff; }
code { font-size: 18px; letter-spacing: .06em; user-select: all; -webkit-user-select: all; }`;

/** Source text of a browser function that turns an error code of the server into a German sentence. */
export const ERROR_TEXTS = `(code) => ({
  INVALID_USERNAME_OR_PASSWORD: 'Name oder Passwort stimmt nicht.',
  INVALID_USERNAME: 'Der Name darf nur Buchstaben, Zahlen, Leerzeichen, Punkt und Striche enthalten.',
  USERNAME_TOO_SHORT: 'Der Name braucht mindestens 2 Zeichen.',
  USERNAME_TOO_LONG: 'Der Name darf höchstens 14 Zeichen haben.',
  PASSWORD_TOO_SHORT: 'Das Passwort braucht mindestens 8 Zeichen.',
  INVITE_NEEDED: 'Neue Konten gibt es hier nur mit einem gültigen Einladungscode. Jeder Code geht nur einmal.',
  INVALID_PASSWORD: 'Das bisherige Passwort stimmt nicht.',
  TOO_MANY_REQUESTS: 'Zu viele Versuche. Warte eine Minute.',
  TOO_MANY: 'Es gibt schon 50 offene Codes.',
}[code] || (/ALREADY/.test(code) ? 'Diesen Namen gibt es schon. Ist es deiner, dann melde dich an.' : 'Das hat nicht geklappt. Versuch es noch mal.'))`;

/** Page of the own account: change the password and sign out. */
export const accountPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Dein Konto</title>
<style>${plainStyles}</style>
</head>
<body>
${nav('/konto')}
<script src="/social.js"></script>
<main>
<h1 class="big">Dein Konto</h1>
<p>Angemeldet als <strong id="who"></strong>. Dein Fortschritt wird automatisch gespeichert und ist auf jedem Gerät da.</p>
<p>Hast du hier schon ohne Konto gespielt? Dann tritt einmal mit deinem bisherigen Spielernamen bei, und der alte Fortschritt gehört dir.</p>
<h2>Passwort ändern</h2>
<form id="change">
<input id="user" autocomplete="username" hidden>
<label>Bisheriges Passwort<input id="old" type="password" maxlength="128" autocomplete="current-password" required></label>
<label>Neues Passwort (mindestens 8 Zeichen)<input id="next" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label>
<label>Neues Passwort wiederholen<input id="repeat" type="password" maxlength="128" autocomplete="new-password" required></label>
<div id="changed" class="message" role="status"></div>
<button>Passwort ändern</button>
</form>
<h2>Abmelden</h2>
<form id="leave"><button class="second">Auf diesem Gerät abmelden</button></form>
</main>
<script>
const $ = (id) => document.getElementById(id);
const explain = ${ERROR_TEXTS};
async function post(action, data) {
  try {
    const response = await fetch('/account/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return response.ok ? '' : (await response.json()).code;
  } catch {
    return 'OFFLINE';
  }
}
$('change').addEventListener('submit', async (event) => {
  event.preventDefault();
  if ($('next').value !== $('repeat').value) {
    $('changed').textContent = 'Die beiden neuen Passwörter sind nicht gleich.';
    return;
  }
  const code = await post('password', { password: $('old').value, next: $('next').value });
  $('changed').textContent = code ? explain(code) : 'Passwort geändert. Andere Geräte müssen sich neu anmelden.';
  if (!code) {
    $('change').reset();
  }
});
$('leave').addEventListener('submit', async (event) => {
  event.preventDefault();
  await post('signout', {});
  location.href = '/konto';
});
fetch('/account').then((response) => response.json()).then(({ name }) => {
  $('who').textContent = name;
  $('user').value = name;
}).catch(() => {});
</script>
</body>
</html>
`;
