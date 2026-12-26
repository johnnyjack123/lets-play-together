import { ERROR_TEXTS, plainStyles } from './account-page.js';
import { nav } from './nav.js';

/** Page of the administrator: registration, accounts and invitations. The server hands it out to nobody else. */
export const adminPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Verwaltung</title>
<style>${plainStyles}
.tabs { margin: 26px 0 14px; }
.row .secret { flex: 1 1 100%; color: #ffcf4a; }
</style>
</head>
<body>
${nav('/verwaltung')}
<script src="/social.js"></script>
<main>
<h1 class="big">Verwaltung</h1>
<h2>Registrierung</h2>
<div class="row"><div><strong id="openText"></strong><small id="openSub"></small></div><button id="openButton" class="small"></button></div>
<div id="old" hidden>
<h2>Alte gemeinsame Runde</h2>
<p>Früher haben alle in einer offenen Runde gespielt. Diesen Stand kann ein Konto als eigenen Spielstand übernehmen: <strong id="oldGames"></strong></p>
<form id="adopt"><label>Wer bekommt ihn?<select id="owner"></select></label><button class="small">Übergeben</button></form>
</div>
<div class="tabs"><button type="button" id="accountsTab"></button><button type="button" id="invitesTab"></button><button type="button" id="wishesTab"></button></div>
<div id="message" class="message" role="alert"></div>
<section id="accounts"></section>
<section id="invites" hidden>
<p>Jeder Code gilt für genau ein neues Konto und verschwindet hier, sobald er eingelöst ist. Der Link trägt den Code gleich ein.</p>
<p><button id="invite" class="small">Neuen Code erzeugen</button></p>
<div id="codes"></div>
</section>
<section id="wishes" hidden>
<p>Ideen, die eure Leute im Chatfenster unter „Idee“ abgeschickt haben. Bei „Umgesetzt“ bekommt die Person eine Nachricht.</p>
<p id="copyAll"></p>
<div id="ideas"></div>
</section>
</main>
<script>
const $ = (id) => document.getElementById(id);
const explain = ${ERROR_TEXTS};
/** New passwords stay visible until the page is left; the server does not store them readably. */
const secrets = new Map();
async function post(action, data) {
  try {
    const response = await fetch('/admin/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return await response.json();
  } catch {
    return { code: 'OFFLINE' };
  }
}
async function act(action, data) {
  const result = await post(action, data);
  $('message').textContent = result.code ? explain(result.code) : '';
  if (result.password) {
    secrets.set(data.id, result.password);
  }
  await show();
}
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
function button(text, className, onClick) {
  const node = element('button', text, 'small ' + className);
  node.addEventListener('click', onClick);
  return node;
}
/** Buttons with consequences need a second tap. */
function sure(text, question, onClick) {
  const node = button(text, 'second', () => {
    if (node.dataset.sure) {
      onClick();
    } else {
      node.dataset.sure = 'yes';
      node.textContent = question;
    }
  });
  return node;
}
function accountRow({ id, name, since, admin, status, kind }, games) {
  const row = element('div', '', 'row');
  const info = element('div', '');
  info.append(element('strong', name), element('small', (admin ? 'Admin, ' : '') + (kind ? 'spielt ' + games[kind] + ', ' : status === 'online' ? 'online, ' : '') + ('dabei seit ' + new Date(since).toLocaleDateString('de-DE'))));
  row.append(info);
  if (!admin) {
    row.append(sure('Neues Passwort', 'Altes ersetzen?', () => act('reset', { id })), sure('Abmelden', 'Überall abmelden?', () => act('logout', { id })), sure('Löschen', 'Endgültig löschen?', () => act('remove', { id })));
  }
  if (secrets.has(id)) {
    const secret = element('div', 'Neues Passwort, bitte weitergeben: ', 'secret');
    secret.append(element('code', secrets.get(id)));
    row.append(secret);
  }
  return row;
}
/** Copies a text. The clipboard only exists on HTTPS pages, the old way with a selected field works everywhere. */
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const field = element('textarea', text);
    document.body.append(field);
    field.select();
    const done = document.execCommand('copy');
    field.remove();
    return done;
  }
}
function copyButton(label, text, className, fallback) {
  const node = button(label, className, async () => {
    if (await copy(text)) {
      node.textContent = 'Kopiert';
      setTimeout(() => { node.textContent = label; }, 1500);
    } else {
      fallback.textContent = text;
    }
  });
  return node;
}
function inviteRow(code) {
  const row = element('div', '', 'row');
  const info = element('div', '');
  const nice = code.slice(0, 5) + '-' + code.slice(5);
  const note = element('small', 'Noch nicht eingelöst');
  info.append(element('code', nice), note);
  row.append(info, copyButton('Link kopieren', location.origin + '/konto?code=' + code, '', note), copyButton('Code kopieren', nice, 'second', note), sure('Löschen', 'Sicher?', () => act('uninvite', { code })));
  return row;
}
function wishRow({ id, name, game, text, at }, games) {
  const row = element('div', '', 'row');
  const info = element('div', '');
  info.append(element('span', text), element('small', name + ', ' + (games[game] || 'allgemein') + ', ' + new Date(at).toLocaleDateString('de-DE')));
  info.style.flexBasis = '100%';
  row.append(info, button('Umgesetzt', '', () => act('done', { id })), sure('Löschen', 'Sicher?', () => act('drop', { id })));
  return row;
}
const HASHES = { accounts: '#konten', invites: '#einladungen', wishes: '#ideen' };
function choose(tab) {
  for (const name of Object.keys(HASHES)) {
    $(name).hidden = name !== tab;
    $(name + 'Tab').setAttribute('aria-pressed', String(name === tab));
  }
  history.replaceState(null, '', HASHES[tab]);
}
async function show() {
  const response = await fetch('/admin');
  if (!response.ok) {
    location.href = '/';
    return;
  }
  const { open, accounts, invites, wishes, games, old } = await response.json();
  $('openText').textContent = open ? 'Offen für alle' : 'Nur mit Einladung';
  $('openSub').textContent = open ? 'Jeder, der die Adresse kennt, kann sich ein Konto anlegen und mitspielen.' : 'Neue Konten brauchen einen Einladungscode.';
  $('openButton').textContent = open ? 'Schließen' : 'Öffnen';
  $('openButton').onclick = () => act('signup', { open: !open });
  $('accountsTab').textContent = 'Konten (' + accounts.length + ')';
  $('invitesTab').textContent = 'Einladungen (' + invites.length + ')';
  $('wishesTab').textContent = 'Ideen (' + wishes.length + ')';
  $('ideas').replaceChildren(...(wishes.length === 0 ? [element('p', 'Noch keine Ideen da.')] : wishes.map((wish) => wishRow(wish, games))));
  const all = wishes.map(({ name, game, text }) => '- ' + (games[game] || 'Allgemein') + ': ' + text + ' (' + name + ')').join('\\n');
  $('copyAll').replaceChildren(...(all ? [copyButton('Alle als Liste kopieren', all, '', $('message'))] : []));
  $('accounts').replaceChildren(...accounts.map((account) => accountRow(account, games)));
  $('old').hidden = old.length === 0;
  $('oldGames').textContent = old.map((game) => games[game]).join(', ');
  if ($('owner').options.length !== accounts.length) {
    $('owner').replaceChildren(...accounts.map(({ id, name }) => new Option(name, id)));
  }
  $('codes').replaceChildren(...invites.map(inviteRow));
}
$('accountsTab').addEventListener('click', () => choose('accounts'));
$('invitesTab').addEventListener('click', () => choose('invites'));
$('wishesTab').addEventListener('click', () => choose('wishes'));
$('adopt').addEventListener('submit', (event) => {
  event.preventDefault();
  act('adopt', { id: $('owner').value });
});
$('invite').addEventListener('click', () => act('invite', {}));
const chosen = () => Object.keys(HASHES).find((tab) => HASHES[tab] === location.hash) || 'accounts';
choose(chosen());
addEventListener('hashchange', () => choose(chosen()));
show();
// A redeemed code shows up as news, so the list is up to date without reloading.
let latest = null;
social.onData(({ news }) => {
  if (latest !== null && news[0]?.id !== latest) {
    show();
  }
  latest = news[0]?.id;
});
</script>
</body>
</html>
`;
