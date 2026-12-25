import { styles } from './styles.js';

/** Complete HTML document of the game; the script is served separately as `/rausschmiss.js`. */
export const page = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="theme-color" content="#0b0820">
<title>RAUSSCHMISS</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23191230'/%3E%3Ccircle cx='16' cy='16' r='7' fill='%23ff3d8b'/%3E%3Ccircle cx='16' cy='16' r='2' fill='%23fff'/%3E%3C/svg%3E">
<style>
${styles}</style>
</head>
<body>
<canvas id="stage"></canvas>
<div id="hud" hidden>
  <ul id="scores"></ul>
  <div id="feed" aria-live="polite"></div>
  <div id="hint" hidden></div>
  <div id="emotes">
    <button data-emote="0">HAHA!</button><button data-emote="1">Ups…</button>
    <button data-emote="2">Komm her!</button><button data-emote="3">Buuuh!</button>
  </div>
</div>
<div id="banner"><div class="head big"></div><div class="sub"></div></div>
<div id="count" class="big"><span></span></div>
<div id="podium" class="overlay" hidden><div class="panel">
  <h2 class="big" id="champion"></h2><ol id="ranking"></ol><div id="awards"></div>
</div></div>
<div id="join" class="overlay"><div class="panel">
  <h1 class="big">RAUSSCHMISS</h1>
  <p class="tag">Schubs alle von der Platte. Wer rausfliegt, wirft mit Tomaten.</p>
  <p id="lobby"></p>
  <form id="joinForm">
    <input id="name" maxlength="14" autocomplete="off" spellcheck="false" aria-label="Dein Name" placeholder="Dein Name">
    <button id="go">Rauf auf die Platte</button>
  </form>
  <div class="links"><a id="account" href="/konto" hidden></a><a id="friends" href="/freunde">Freunde &amp; Lobbys</a></div>
  <div id="status" role="status"></div>
  <div class="info">
    <canvas id="qr" aria-label="QR-Code zum Mitspielen"></canvas>
    <p>Mitspielen im selben WLAN:<br><strong id="url"></strong><br>
    Tastatur: WASD oder Pfeile, Leertaste = Rammstoß<br>
    Handy: links wischen = laufen, rechts tippen = Rammstoß</p>
  </div>
</div></div>
<div id="ping"></div>
<div id="tools">
  <a class="tool" href="/">Spiele</a>
  <button class="tool" id="botButton" hidden></button>
  <button class="tool" id="soundButton">Ton an</button>
</div>
<script src="/rausschmiss.js"></script>
</body>
</html>
`;
