import { plainStyles } from './account-page.js';

/** Page with friends, their whereabouts and the lobbies. */
export const friendsPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Freunde und Lobbys</title>
<style>${plainStyles}
#open { grid-template-columns: 1fr 1fr; } #open button, #open .message { grid-column: 1 / -1; }
#ask { grid-template-columns: 1fr auto; } #ask .message { grid-column: 1 / -1; }
.dot { display: inline-block; width: 10px; height: 10px; border-radius: 50%; background: #5a5478; margin-right: 8px; } .dot.on { background: #5ae08a; }
@media (max-width: 420px) { #open { grid-template-columns: 1fr; } }
</style>
</head>
<body>
<main>
<h1 class="big">Freunde &amp; Lobbys</h1>
<div id="guest" hidden>
<p>Dafür brauchst du ein Konto, damit deine Freunde dich wiederfinden.</p>
<p><a class="button" href="/konto?zu=/freunde">Anmelden oder Konto anlegen</a></p>
</div>
<div id="member" hidden>
<section id="requests"></section>
<h2>Lobbys</h2>
<p>Eine Lobby ist eine eigene Runde neben der öffentlichen, mit eigenem Spielstand. In KELLERKINDER gelten Gold und dauerhafte Upgrades überall.</p>
<div id="lobbies"></div>
<form id="open">
<label>Spiel<select id="game"></select></label>
<label>Wer darf rein?<select id="access"><option value="friends">Nur meine Freunde</option><option value="link">Alle mit dem Link</option></select></label>
<div id="lobbyMessage" class="message" role="alert"></div>
<button>Lobby aufmachen</button>
</form>
<h2>Freunde</h2>
<div id="friends"></div>
<form id="ask">
<input id="name" maxlength="14" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Kontoname" placeholder="Kontoname" required>
<button>Anfragen</button>
<div id="friendMessage" class="message" role="alert"></div>
</form>
</div>
<p><a href="/">Zurück zu den Spielen</a></p>
</main>
<script>
const $ = (id) => document.getElementById(id);
const TEXTS = {
  NOBODY: 'Dieses Konto gibt es nicht. Es zählt der Kontoname, nicht der Name im Spiel.',
  YOURSELF: 'Mit dir selbst bist du hoffentlich schon befreundet.',
  TOO_MANY: 'Mehr Freunde passen nicht auf die Liste.',
  TOO_MANY_LOBBIES: 'Du hast schon 6 Lobbys. Schließ erst eine davon.',
};
const explain = (code) => TEXTS[code] || 'Das hat nicht geklappt. Versuch es noch mal.';
async function post(action, data) {
  try {
    const response = await fetch('/social/' + action, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    return await response.json();
  } catch {
    return { code: 'OFFLINE' };
  }
}
function element(tag, text, className = '') {
  const node = document.createElement(tag);
  node.textContent = text;
  node.className = className;
  return node;
}
function row(title, sub, ...tools) {
  const node = element('div', '', 'row');
  const info = element('div', '');
  info.append(title, element('small', sub));
  node.append(info, ...tools);
  return node;
}
function button(text, className, onClick) {
  const node = element('button', text, 'small ' + className);
  node.type = 'button';
  node.addEventListener('click', onClick);
  return node;
}
function link(text, href) {
  const node = element('a', text, 'button small');
  node.href = href;
  return node;
}
/** Destructive buttons need a second tap. */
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
const change = async (action, data) => {
  await post(action, data);
  refresh(true);
};
let last = '';
async function refresh(force = false) {
  let response;
  try {
    response = await fetch('/social');
  } catch {
    return;
  }
  $('guest').hidden = response.ok;
  $('member').hidden = !response.ok;
  if (!response.ok) {
    return;
  }
  const text = await response.text();
  if (text === last && !force) {
    return;
  }
  last = text;
  const { friends, lobbies, games } = JSON.parse(text);
  if ($('game').options.length === 0) {
    const wanted = new URLSearchParams(location.search).get('spiel') || 'keller';
    for (const [id, title] of Object.entries(games)) {
      $('game').append(new Option(title, id, id === wanted, id === wanted));
    }
  }
  const asking = friends.filter((friend) => friend.state === 'asks');
  $('requests').replaceChildren(...(asking.length > 0 ? [element('h2', 'Neue Anfragen')] : []), ...asking.map((friend) => row(friend.name, 'möchte mit dir befreundet sein',
    button('Annehmen', '', () => change('accept', { id: friend.id })), button('Ablehnen', 'second', () => change('unfriend', { id: friend.id })))));
  $('lobbies').replaceChildren(...lobbies.map((lobby) => {
    const who = lobby.access === 'link' ? 'alle mit dem Link' : 'nur Freunde';
    const people = lobby.players === 0 ? 'gerade leer' : lobby.players === 1 ? '1 Person spielt' : lobby.players + ' Leute spielen';
    const tools = [link('Rein da', lobby.link)];
    if (lobby.mine) {
      tools.push(button(lobby.access === 'link' ? 'Nur Freunde' : 'Für alle öffnen', 'second', () => change('access', { code: lobby.code, access: lobby.access === 'link' ? 'friends' : 'link' })),
        sure('Schließen', 'Sicher? Spielstand weg', () => change('close', { code: lobby.code })));
    }
    return row(games[lobby.game] + (lobby.mine ? '' : ' von ' + lobby.owner), who + ', ' + people, ...tools);
  }));
  const others = friends.filter((friend) => friend.state !== 'asks').sort((a, b) => Boolean(b.game) - Boolean(a.game));
  $('friends').replaceChildren(...others.map((friend) => {
    const title = element('span', '');
    title.append(element('span', '', friend.game ? 'dot on' : 'dot'), friend.name);
    const sub = friend.state === 'asked' ? 'Anfrage läuft' : friend.game ? 'spielt ' + games[friend.game] : 'spielt gerade nicht';
    return row(title, sub, ...(friend.link ? [link('Mitspielen', friend.link)] : []),
      sure(friend.state === 'asked' ? 'Zurückziehen' : 'Entfernen', 'Sicher?', () => change('unfriend', { id: friend.id })));
  }));
  if (others.length === 0) {
    $('friends').append(element('p', 'Noch niemand da. Frag jemanden über den Kontonamen an.'));
  }
}
$('ask').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { code } = await post('friend', { name: $('name').value });
  $('friendMessage').textContent = code ? explain(code) : 'Anfrage ist raus.';
  if (!code) {
    $('ask').reset();
  }
  refresh(true);
});
$('open').addEventListener('submit', async (event) => {
  event.preventDefault();
  const { code, link: target } = await post('lobby', { game: $('game').value, access: $('access').value });
  if (code) {
    $('lobbyMessage').textContent = explain(code);
  } else {
    location.href = target;
  }
});
refresh();
setInterval(refresh, 3000);
</script>
</body>
</html>
`;
