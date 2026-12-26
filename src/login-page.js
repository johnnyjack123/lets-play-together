import { ERROR_TEXTS, plainStyles } from './account-page.js';

/** The only page for visitors without an account: sign in or create an account. */
export const loginPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Anmelden</title>
<style>${plainStyles}
body { display: grid; place-items: center; padding: 18px; }
main { width: min(420px, 100%); padding: 28px 22px; border-radius: 26px; background: #0f0a26; box-shadow: 0 24px 60px #0008; }
h1 { font-size: clamp(32px, 9vw, 44px); margin-bottom: 22px; }
h2 { margin: 0 0 4px; } form p { margin: 6px 0 0; font-size: 15px; }
</style>
</head>
<body>
<main>
<h1 class="big">Spieleabend</h1>
<form id="signin">
<h2>Anmelden</h2>
<label>Name<input name="name" maxlength="14" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
<label>Passwort<input name="password" type="password" maxlength="128" autocomplete="current-password" required></label>
<div class="message" role="alert"></div>
<button>Anmelden</button>
<p>Noch kein Konto? <a href="#neu">Konto erstellen</a></p>
</form>
<form id="signup" hidden>
<h2>Konto erstellen</h2>
<label id="codeLabel" hidden>Einladungscode<input name="code" maxlength="24" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
<label>Name (2 bis 14 Zeichen)<input name="name" minlength="2" maxlength="14" autocomplete="username" autocapitalize="off" spellcheck="false" required></label>
<label>Passwort (mindestens 8 Zeichen)<input name="password" type="password" minlength="8" maxlength="128" autocomplete="new-password" required></label>
<label>Passwort wiederholen<input name="repeat" type="password" maxlength="128" autocomplete="new-password" required></label>
<div class="message" role="alert"></div>
<button>Konto erstellen</button>
<p>Schon ein Konto? <a href="#anmelden">Anmelden</a></p>
</form>
</main>
<script>
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const wanted = query.get('zu') || '/';
// Only paths of this site, never a foreign address.
const target = /^\\/[a-z]*(\\?(lobby|spiel)=[A-Za-z0-9]+)?$/.test(wanted) ? wanted : '/';
const explain = ${ERROR_TEXTS};
function choose() {
  // An invitation link leads straight to the new account.
  const fresh = location.hash === '#neu' || (query.has('code') && location.hash !== '#anmelden');
  $('signin').hidden = fresh;
  $('signup').hidden = !fresh;
  document.title = fresh ? 'Konto erstellen' : 'Anmelden';
}
for (const form of [$('signin'), $('signup')]) {
  const message = form.querySelector('.message');
  const submit = form.querySelector('button');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    if (form.id === 'signup' && data.password !== data.repeat) {
      message.textContent = 'Die beiden Passwörter sind nicht gleich.';
      return;
    }
    delete data.repeat;
    submit.disabled = true;
    let code = 'OFFLINE';
    try {
      const response = await fetch('/account/' + form.id, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
      code = response.ok ? '' : (await response.json()).code;
    } catch {
      // Explained below.
    }
    if (code) {
      message.textContent = explain(code);
      submit.disabled = false;
    } else {
      location.replace(target);
    }
  });
}
const codeInput = $('signup').elements.code;
codeInput.value = query.get('code') || '';
addEventListener('hashchange', choose);
choose();
fetch('/account').then((response) => response.json()).then(({ open }) => {
  $('codeLabel').hidden = open;
  codeInput.required = !open;
}).catch(() => {});
</script>
</body>
</html>
`;
