import { plainStyles } from './account-page.js';
import { nav } from './nav.js';
import { DIFFICULTIES } from './difficulty.js';
import { GAMES } from './social.js';

/** The central lobby: everybody meets here, then the host starts one of the games. */
export const lobbyPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Lobby</title>
<style>${plainStyles}
main { width: min(980px, 100%); padding-bottom: 130px; }
.sides { display: grid; grid-template-columns: 1fr; gap: 0 34px; } @media (min-width: 820px) { .sides { grid-template-columns: 1fr 1fr; } }
.tiles { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
main .tiles button { background: #150e33; color: var(--c); text-align: left; padding: 13px 14px; font-size: 15px; font-weight: 900; border: 3px solid transparent; }
main .tiles button small { display: block; color: #d9d3f5; font-size: 13px; font-weight: 400; line-height: 1.35; margin-top: 4px; }
main .tiles button:disabled { opacity: .55; cursor: default; } main .tiles button[aria-pressed=true] { border-color: var(--c); opacity: 1; }
.row.chosen { box-shadow: inset 0 0 0 2px #7b6cff; } .badge { font-size: 14px; font-weight: 700; color: #b9b0ff; }
.levels { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; } main .levels button { background: #150e33; color: #d9d3f5; font-size: 14px; font-weight: 800; padding: 12px 2px; border: 3px solid transparent; } main .levels button:disabled { opacity: .55; cursor: default; } main .levels button[aria-pressed=true] { border-color: #ffcf3a; color: #ffcf3a; opacity: 1; } #levelText { font-size: 14px; margin: 8px 0 0; }
#newSave { grid-template-columns: 1fr auto; margin-top: 10px; } #newSave input { font-size: 16px; }
.go { position: fixed; left: 0; right: 0; bottom: 0; padding: 12px 18px max(14px, env(safe-area-inset-bottom)); background: #0b0820f0; text-align: center; }
.go p { margin: 0 0 8px; font-size: 14px; } .go p:empty { display: none; }
main .go button { width: min(460px, 100%); font-size: 19px; background: #ffcf3a; color: #241500; }
</style>
</head>
<body>
${nav('/lobby')}
<main>
<div id="problem"></div>
<div id="open" hidden>
<h1 class="big" id="title"></h1>
<div id="message" class="message" role="alert"></div>
<div class="sides">
<section>
<h2>Wer ist dabei?</h2>
<div id="people"></div>
<div id="inviting">
<h2>Freunde einladen</h2>
<div id="others"></div>
<p><button id="findFriends" type="button" class="small second">Freunde suchen und hinzufügen</button></p>
</div>
<h2>Chat</h2>
<div id="chat"></div>
<div id="settings"><label>Wer darf rein?<select id="access"><option value="friends">Alle meine Freunde</option><option value="invite">Nur wen ich einlade</option></select></label></div>
<div id="guest" hidden><p><button id="leave" type="button" class="small second">Lobby verlassen</button></p></div>
<div id="more" hidden><h2>Andere Lobbys</h2><div id="moreList"></div></div>
</section>
<section>
<h2>Spiel</h2>
<div class="tiles">${Object.entries(GAMES).map(([id, { title, color, text }]) => `<button type="button" data-game="${id}" style="--c:${color}">${title}<small>${text}</small></button>`).join('')}</div>
<h2>Schwierigkeit</h2>
<div class="levels">${DIFFICULTIES.map((name, level) => `<button type="button" data-level="${level}">${name}</button>`).join('')}</div>
<p id="levelText"></p>
<div id="saves" hidden>
<h2>Spielstand</h2>
<div id="saveList"></div>
<form id="newSave"><input id="saveName" maxlength="28" autocomplete="off" aria-label="Name des neuen Spielstands" placeholder="Name, zum Beispiel: Mit Anna"><button class="small">Neu anlegen</button></form>
</div>
</section>
</div>
<div class="go"><p id="waiting"></p><button id="start" type="button"></button></div>
</div>
</main>
<script src="/social.js"></script>
<script src="/lobby.js"></script>
</body>
</html>
`;
