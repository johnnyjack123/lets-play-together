import { styles } from './styles.js';

/** Page to create an account, sign in and sign out. */
export const accountPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Dein Konto</title>
<style>${styles}
html, body { height: auto; min-height: 100vh; overflow: auto; touch-action: auto; }
body { background: radial-gradient(circle at 15% 0, #3a1650, transparent 55%), radial-gradient(circle at 90% 90%, #123a5a, transparent 55%), #0b0820; }
main { width: min(440px, 100%); margin: auto; padding: 40px 20px; }
h1 { transform: none; font-size: clamp(36px, 11vw, 56px); text-shadow: 0 .06em 0 #7b6cff; }
p { font-size: 16px; line-height: 1.5; margin: 18px 0; }
form { display: grid; gap: 12px; }
label { font-size: 15px; font-weight: 700; display: grid; gap: 6px; }
main input { width: 100% !important; text-align: left; font-size: 18px; padding: 13px 16px; border-radius: 14px; border: 2px solid #7b6cff; background: #150e33; color: #fff; }
button { padding: 15px; font-size: 18px; font-weight: 800; border-radius: 14px; background: #7b6cff; color: #fff; }
button.second { background: #2b2158; } button:disabled { opacity: .5; }
#message { min-height: 24px; color: #ffcf4a; font-weight: 700; }
a { color: #b9b0ff; }
</style>
</head>
<body>
<main>
<h1 class="big">Dein Konto</h1>
<div id="guest" hidden>
<p>Mit Konto findest du deinen Fortschritt auf jedem Gerät wieder. Hast du hier schon gespielt? Dann tritt danach mit demselben Spielernamen wie bisher bei, und dein alter Fortschritt gehört zum Konto.</p>
<form id="form">
<label>Name<input id="name" maxlength="14" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
<label>Passwort (mindestens 6 Zeichen)<input id="password" type="password" minlength="6" maxlength="128" autocomplete="current-password" required></label>
<div id="message" role="alert"></div>
<button value="signin">Anmelden</button>
<button value="signup" class="second">Neues Konto anlegen</button>
</form>
</div>
<div id="member" hidden>
<p>Angemeldet als <strong id="who"></strong>. Dein Fortschritt wird automatisch gespeichert.</p>
<form id="leave"><button class="second">Abmelden</button></form>
</div>
<p><a id="back" href="/">Zurück zu den Spielen</a></p>
</main>
<script>
const $ = (id) => document.getElementById(id);
const wanted = new URLSearchParams(location.search).get('zu') || '/';
// Only paths of this site, never a foreign address.
const target = /^\\/[a-z]*$/.test(wanted) ? wanted : '/';
$('back').href = target;
const TEXTS = {
  USERNAME_IS_ALREADY_TAKEN: 'Diesen Namen gibt es schon. Ist es deiner, dann melde dich an.',
  USERNAME_IS_ALREADY_TAKEN_PLEASE_TRY_ANOTHER: 'Diesen Namen gibt es schon. Ist es deiner, dann melde dich an.',
  INVALID_USERNAME_OR_PASSWORD: 'Name oder Passwort stimmt nicht.',
  INVALID_USERNAME: 'Der Name darf nur Buchstaben, Zahlen, Leerzeichen, Punkt und Striche enthalten.',
  USERNAME_TOO_SHORT: 'Der Name braucht mindestens 2 Zeichen.',
  USERNAME_TOO_LONG: 'Der Name darf höchstens 14 Zeichen haben.',
  PASSWORD_TOO_SHORT: 'Das Passwort braucht mindestens 6 Zeichen.',
  EMAIL_PASSWORD_SIGN_UP_DISABLED: 'Neue Konten sind auf diesem Server abgeschaltet.',
  TOO_MANY_REQUESTS: 'Zu viele Versuche. Warte eine Minute.',
};
async function change(action, data) {
  const response = await fetch('/account/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
  return response.ok ? '' : (await response.json()).code;
}
async function show() {
  const { name } = await (await fetch('/account')).json();
  $('guest').hidden = Boolean(name);
  $('member').hidden = !name;
  $('who').textContent = name || '';
}
$('form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const buttons = document.querySelectorAll('#form button');
  buttons.forEach((button) => { button.disabled = true; });
  try {
    const code = await change(event.submitter?.value || 'signin', { name: $('name').value, password: $('password').value });
    if (code) {
      $('message').textContent = TEXTS[code] || 'Das hat nicht geklappt. Versuch es noch mal.';
    } else {
      location.href = target;
    }
  } catch {
    $('message').textContent = 'Der Server antwortet nicht.';
  }
  buttons.forEach((button) => { button.disabled = false; });
});
$('leave').addEventListener('submit', async (event) => {
  event.preventDefault();
  await change('signout', {});
  show();
});
show();
</script>
</body>
</html>
`;
