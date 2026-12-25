import { gamePage } from './shell.js';

/** Page of the music game. */
export const bandPage = gamePage({
  title: 'KRACHKAPELLE',
  script: '/kapelle.js',
  accent: '#39e0c8',
  shadow: '#0b6b70',
  tag: 'Ihr seid die Band. Das Publikum hat Wünsche. Viele.',
  button: 'Auf die Bühne',
  help: 'Felder antippen = Töne setzen, alle hören denselben Loop<br>Tipp: PC an die Boxen, Handys auf „Ton aus“',
  css: `:root { --night: #0c0a1f; --card: rgba(19, 15, 48, .9); }
h1 { font-size: clamp(34px, 9.4vw, 96px); }
#go { color: #042a2b; }
#scores, #botButton, #hint { display: none; }
#banner { top: 84px !important; }
#feed { top: 62px; }
#fans { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 12px; pointer-events: none; }
#fans b { font-size: 19px; display: block; } #fans small { font-size: 12px; }
.meter { position: relative; height: 9px; border-radius: 5px; background: #0009; overflow: hidden; }
.meter i { position: absolute; inset: 0; transform-origin: 0 50%; background: #39e0c8; }
#fanMeter { width: 150px; margin-top: 4px; }
#wish { position: fixed; left: 50%; transform: translateX(-50%); width: min(560px, calc(100vw - 20px)); background: #fff6e9; color: #1b1238; border-radius: 16px; padding: 8px 14px 10px; pointer-events: none; }
#wish strong { display: block; font-size: 16px; line-height: 1.25; } #wish small { font-size: 12px; }
#wish .meter { margin-top: 5px; background: #1b123822; } #wish .meter i { background: #ff3d8b; } #wish.ok .meter i { background: #14b86a; }
#drop { position: fixed; left: 50%; transform: translateX(-50%); height: 64px; padding: 0 34px; border-radius: 20px; background: #ff3d8b; color: #2b0014; font-size: 25px; box-shadow: 0 5px 0 #8f1148; animation: throb .45s infinite alternate; }
@keyframes throb { to { filter: brightness(1.35); } }
#bar { position: fixed; left: 50%; transform: translateX(-50%); width: min(920px, 100vw); padding: 0 10px; display: flex; gap: 6px; }
#bar button { flex: 1; height: 42px; border-radius: 13px; background: #2a2160; font-size: 14px; white-space: nowrap; }
#bar button.on { background: #ff5454; color: #2b0008; font-weight: 700; }
#tabs { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(8px, env(safe-area-inset-bottom)); width: min(920px, 100vw); padding: 0 10px; display: grid; grid-template-columns: repeat(6, 1fr); gap: 6px; }
#tabs button { height: 56px; border-radius: 15px; background: #1b1545; font-size: 22px; line-height: 1; padding: 0; }
#tabs small { display: block; font-size: 11px; margin-top: 4px; }
#tabs button[aria-pressed=true] { background: var(--c); color: #0c0a1f; font-weight: 700; }
#tabs button.muted { opacity: .45; }
#pads { position: fixed; left: 50%; transform: translateX(-50%); width: min(920px, 100vw); padding: 0 10px; display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; }
#pads button { border-radius: 18px; font-size: clamp(20px, 5vh, 34px); line-height: 1.05; background: var(--c); color: #0c0a1f; font-weight: 700; box-shadow: inset 0 -6px 0 #0003; }
#pads small { display: block; font-size: 13px; margin-top: 3px; }
#pads button:active { transform: scale(.95); filter: brightness(1.3); }
#feed div:nth-last-child(n+3) { display: none; }
@media (max-height: 519px) { #wish { left: 190px; right: 176px; transform: none; width: auto; } }
@media (min-width: 700px) { #pads { grid-template-columns: repeat(6, 1fr); } }
@media (max-width: 620px) { #ping { display: none; } }`,
  extra: `<div id="game" hidden>
  <div id="fans"><b id="fanCount" class="big"></b><small id="venue"></small><div class="meter" id="fanMeter"><i></i></div></div>
  <div id="wish" hidden><strong></strong><div class="meter"><i></i></div></div>
  <button id="drop" class="big" hidden></button>
  <div id="pads" hidden></div>
  <div id="bar"><button id="half"></button><button id="dice">🎲 Zufall</button><button id="mute">Stumm</button><button id="clear">Leeren</button><button id="style"></button></div>
  <div id="tabs"></div>
</div>`,
});
