import { styles } from './styles.js';

/** Look shared by the pages about accounts and friends. */
export const plainStyles = `${styles}
html, body { height: auto; min-height: 100vh; overflow: auto; touch-action: auto; }
body { background: radial-gradient(circle at 15% 0, #3a1650, transparent 55%), radial-gradient(circle at 90% 90%, #123a5a, transparent 55%), #0b0820; background-attachment: fixed; }
main { width: min(560px, 100%); margin: auto; padding: 36px 18px 60px; }
h1 { transform: none; font-size: clamp(34px, 10vw, 56px); text-shadow: 0 .06em 0 #7b6cff; }
h2 { font-size: 21px; margin: 34px 0 12px; }
p { font-size: 16px; line-height: 1.5; margin: 14px 0; }
form { display: grid; gap: 12px; }
label { font-size: 15px; font-weight: 700; display: grid; gap: 6px; }
main input, main select { width: 100% !important; text-align: left; font: inherit; font-size: 18px; padding: 13px 16px; border-radius: 14px; border: 2px solid #7b6cff; background: #150e33; color: #fff; user-select: text; -webkit-user-select: text; }
main button, .button { padding: 13px 18px; font-size: 17px; font-weight: 800; border-radius: 14px; background: #7b6cff; color: #fff; text-decoration: none; display: inline-block; text-align: center; }
main button.second { background: #2b2158; } main button.small, .button.small { padding: 9px 13px; font-size: 14px; } main button:disabled { opacity: .5; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #150e33; border-radius: 16px; padding: 11px 14px; margin-bottom: 8px; }
.row > div { flex: 1 1 150px; min-width: 0; overflow-wrap: anywhere; line-height: 1.4; } .row small { display: block; font-size: 14px; color: #c3bde6; }
.message { min-height: 24px; color: #ffcf4a; font-weight: 700; }
main a:not(.button) { color: #b9b0ff; }
code { font-size: 18px; letter-spacing: .06em; user-select: all; -webkit-user-select: all; }`;

/** Page to create an account, sign in and sign out. */
export const accountPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Dein Konto</title>
<style>${plainStyles}</style>
</head>
<body>
<main>
<h1 class="big">Dein Konto</h1>
<div id="guest" hidden>
<p>Mit Konto findest du deinen Fortschritt auf jedem Gerät wieder. Hast du hier schon gespielt? Dann tritt danach mit demselben Spielernamen wie bisher bei, und dein alter Fortschritt gehört zum Konto.</p>
<form id="form">
<label>Name<input id="name" maxlength="14" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
<label>Passwort (mindestens 6 Zeichen)<input id="password" type="password" minlength="6" maxlength="128" autocomplete="current-password" required></label>
<label id="codeLabel" hidden>Einladungscode (nur für neue Konten)<input id="code" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
<div id="message" class="message" role="alert"></div>
<button value="signin">Anmelden</button>
<button value="signup" class="second">Neues Konto anlegen</button>
</form>
</div>
<div id="member" hidden>
<p>Angemeldet als <strong id="who"></strong>. Dein Fortschritt wird automatisch gespeichert.</p>
<p><a class="button" href="/freunde">Freunde &amp; Lobbys</a></p>
<section id="admin" hidden>
<h2>Verwaltung</h2>
<div class="row"><div><strong id="openText"></strong><small id="openSub"></small></div><button id="openButton" class="small"></button></div>
<h2>Einladungscodes</h2>
<p>Jeder Code gilt für genau ein neues Konto. Der Link trägt den Code gleich ein.</p>
<p><button id="invite" class="small">Neuen Code erzeugen</button></p>
<div id="invites"></div>
</section>
<h2>Passwort ändern</h2>
<form id="change">
<label>Bisheriges Passwort<input id="old" type="password" maxlength="128" autocomplete="current-password" required></label>
<label>Neues Passwort<input id="next" type="password" minlength="6" maxlength="128" autocomplete="new-password" required></label>
<div id="changed" class="message" role="status"></div>
<button class="second">Passwort ändern</button>
</form>
<h2>Abmelden</h2>
<form id="leave"><button class="second">Auf diesem Gerät abmelden</button></form>
</div>
<p><a id="back" href="/">Zurück zu den Spielen</a></p>
</main>
<script>
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const wanted = query.get('zu') || '/';
// Only paths of this site, never a foreign address.
const target = /^\\/[a-z]*(\\?lobby=[A-Z0-9]+)?$/.test(wanted) ? wanted : '/';
$('back').href = target;
$('code').value = query.get('code') || '';
const TEXTS = {
  INVALID_USERNAME_OR_PASSWORD: 'Name oder Passwort stimmt nicht.',
  INVALID_USERNAME: 'Der Name darf nur Buchstaben, Zahlen, Leerzeichen, Punkt und Striche enthalten.',
  USERNAME_TOO_SHORT: 'Der Name braucht mindestens 2 Zeichen.',
  USERNAME_TOO_LONG: 'Der Name darf höchstens 14 Zeichen haben.',
  PASSWORD_TOO_SHORT: 'Das Passwort braucht mindestens 6 Zeichen.',
  INVITE_NEEDED: 'Neue Konten gibt es hier nur mit einem gültigen Einladungscode. Jeder Code geht nur einmal.',
  INVALID_PASSWORD: 'Das bisherige Passwort stimmt nicht.',
  TOO_MANY_REQUESTS: 'Zu viele Versuche. Warte eine Minute.',
  TOO_MANY: 'Es gibt schon 50 offene Codes.',
};
const explain = (code) => TEXTS[code] || (/ALREADY/.test(code) ? 'Diesen Namen gibt es schon. Ist es deiner, dann melde dich an.' : 'Das hat nicht geklappt. Versuch es noch mal.');
async function post(path, data) {
  try {
    const response = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return response.ok ? '' : (await response.json()).code;
  } catch {
    return 'OFFLINE';
  }
}
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
async function showAdmin() {
  const { open, invites, accounts } = await (await fetch('/social/admin')).json();
  $('openText').textContent = open ? 'Registrierung ist offen' : 'Registrierung ist geschlossen';
  $('openSub').textContent = (open ? 'Jeder kann ein Konto anlegen. ' : 'Neue Konten nur mit Einladungscode. ') + 'Konten: ' + accounts;
  $('openButton').textContent = open ? 'Schließen' : 'Öffnen';
  $('openButton').onclick = async () => {
    await post('/social/signup', { open: !open });
    showAdmin();
  };
  $('invites').replaceChildren(...invites.map(({ code, used, user }) => {
    const row = element('div', '', 'row');
    const info = element('div', '');
    info.append(element('code', code.slice(0, 5) + '-' + code.slice(5)), element('small', used ? 'Benutzt' + (user ? ' von ' + user : '') : 'Noch gültig'));
    row.append(info);
    if (!used) {
      const link = location.origin + '/konto?code=' + code;
      const share = element('button', 'Link teilen', 'small');
      share.onclick = async () => {
        // Sharing and the clipboard only exist on HTTPS pages, so there is always a visible fallback.
        try {
          await (navigator.share ? navigator.share({ url: link }) : navigator.clipboard.writeText(link));
          share.textContent = 'Kopiert';
        } catch {
          info.lastChild.textContent = link;
        }
      };
      const remove = element('button', 'Löschen', 'small second');
      remove.onclick = async () => {
        await post('/social/uninvite', { code });
        showAdmin();
      };
      row.append(share, remove);
    }
    return row;
  }));
}
async function show() {
  const { name, admin, open } = await (await fetch('/account')).json();
  $('guest').hidden = Boolean(name);
  $('member').hidden = !name;
  $('who').textContent = name || '';
  $('codeLabel').hidden = open;
  $('admin').hidden = !admin;
  if (admin) {
    showAdmin();
  }
}
$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const action = event.submitter?.value || 'signin';
  const buttons = document.querySelectorAll('#form button');
  buttons.forEach((button) => { button.disabled = true; });
  const code = await post('/account/' + action, { name: $('name').value, password: $('password').value, code: $('code').value });
  if (code) {
    $('message').textContent = explain(code);
  } else {
    location.href = target;
  }
  buttons.forEach((button) => { button.disabled = false; });
});
$('invite').addEventListener('click', async () => {
  const code = await post('/social/invite', {});
  if (code) {
    $('openSub').textContent = explain(code);
  }
  showAdmin();
});
$('change').addEventListener('submit', async (event) => {
  event.preventDefault();
  const code = await post('/account/password', { password: $('old').value, next: $('next').value });
  $('changed').textContent = code ? explain(code) : 'Passwort geändert. Andere Geräte müssen sich neu anmelden.';
  if (!code) {
    $('change').reset();
  }
});
$('leave').addEventListener('submit', async (event) => {
  event.preventDefault();
  await post('/account/signout', {});
  show();
});
show();
</script>
</body>
</html>
`;
