import { styles } from './styles.js';

/**
 * Builds the HTML page of a game that uses the shared browser kit.
 *
 * @param {{title: string, script: string, accent: string, shadow: string, tag: string, button: string, help: string, css?: string, extra?: string}} options -
 *   Texts, colors and script path; `extra` is additional markup and must be trusted HTML.
 * @returns {string} The complete HTML document.
 */
export function gamePage({ title, script, accent, shadow, tag, button, help, css = '', extra = '' }) {
  return `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover">
<meta name="mobile-web-app-capable" content="yes">
<title>${title}</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='${accent.replace('#', '%23')}'/%3E%3C/svg%3E">
<style>${styles}
:root { --theme: ${accent}; }
h1 { text-shadow: 0 .045em 0 ${accent}, 0 .09em 0 ${shadow}, 0 .13em .4em ${accent}88; }
#go { background: ${accent}; box-shadow: 0 5px 0 ${shadow}; }
#go:active { box-shadow: 0 1px 0 ${shadow}; }
${css}</style>
</head>
<body>
<canvas id="stage"></canvas>
${extra}
<div id="hud" hidden>
  <ul id="scores"></ul>
  <div id="feed" aria-live="polite"></div>
  <div id="hint" hidden></div>
</div>
<div id="banner"><div class="head big"></div><div class="sub"></div></div>
<div id="count" class="big"><span></span></div>
<div id="podium" class="overlay" hidden><div class="panel">
  <h2 class="big" id="champion"></h2><ol id="ranking"></ol><div id="awards"></div>
</div></div>
<div id="join" class="overlay"><div class="panel">
  <h1 class="big">${title}</h1>
  <p class="tag">${tag}</p>
  <p id="lobby"></p>
  <form id="joinForm">
    <input id="name" maxlength="14" autocomplete="off" spellcheck="false" aria-label="Dein Name" placeholder="Dein Name">
    <button id="go">${button}</button>
  </form>
  <div class="links"><a id="account" href="/konto" hidden></a><a id="friends" href="/freunde">Freunde &amp; Lobbys</a></div>
  <div id="status" role="status"></div>
  <div class="info">
    <canvas id="qr" aria-label="QR-Code zum Mitspielen"></canvas>
    <p>Mitspielen im selben WLAN:<br><strong id="url"></strong><br>${help}</p>
  </div>
</div></div>
<div id="ping"></div>
<div id="tools">
  <a class="tool" href="/">Spiele</a>
  <button class="tool" id="botButton" hidden></button>
  <button class="tool" id="soundButton">Ton an</button>
</div>
<script src="${script}"></script>
</body>
</html>
`;
}
