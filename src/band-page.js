import { gamePage } from './shell.js';

/** Page of the music game. */
export const bandPage = gamePage({
  title: 'KRACHKAPELLE',
  script: '/kapelle.js',
  accent: '#39e0c8',
  shadow: '#0b6b70',
  tag: 'Ihr seid die Band. Das Publikum hat Wünsche. Viele.',
  button: 'Auf die Bühne',
  help: 'Felder antippen = Töne setzen, alle hören denselben Loop<br>Tipp: PC an die Boxen, Handys auf 🔇',
  css: `:root { --night: #0c0a1f; --card: rgba(19, 15, 48, .9); }
h1 { font-size: clamp(34px, 9.4vw, 96px); }
#go { color: #042a2b; }
#scores, #botButton, #hint, #ping { display: none; }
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

/* Everything below the stage: parts, one page, navigation. */
#desk { --c: #39e0c8; --plain: #2a2160; position: fixed; left: 50%; transform: translateX(-50%); bottom: 0; width: min(920px, 100vw);
  padding: 6px max(8px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(8px, env(safe-area-inset-left));
  display: grid; grid-template: 'parts' auto 'work' minmax(0, 1fr) 'menu' auto / minmax(0, 1fr); gap: 7px; }
#desk button { border-radius: 12px; background: var(--plain); min-height: 42px; padding: 0 6px; font-size: 14px; line-height: 1.1; min-width: 0; }
#desk button small { display: block; font-size: 11px; margin-top: 2px; }
#desk button[aria-pressed=true] { background: var(--c); color: #0c0a1f; font-weight: 700; }
#desk button:disabled { opacity: .35; cursor: default; }
#desk button:not(:disabled):active { filter: brightness(1.35); }
#desk .danger { box-shadow: inset 0 0 0 2px #ff5a7a88; }
#desk kbd { display: none; font: 700 10px/1 Consolas, monospace; opacity: .65; }
#desk h2 { font-size: 13px; font-weight: 700; color: #c3bde6; margin: 2px 2px -2px; }

#parts { grid-area: parts; display: flex; gap: 5px; }
#partList { display: flex; gap: 5px; flex: 1; min-width: 0; }
#partList button { flex: 0 1 58px; font-weight: 800; position: relative; }
#partList .playing::after { content: ''; position: absolute; left: 50%; bottom: 4px; width: 7px; height: 7px; margin-left: -3.500px; border-radius: 50%; background: #ff3d8b; }
#undo { flex: none; padding: 0 12px !important; } #copy { flex: 0 1 46px !important; font-size: 19px !important; }

#work { grid-area: work; position: relative; min-height: 0; }
.sheetPage { position: absolute; inset: 0; display: grid; gap: 7px; align-content: start; overflow-y: auto; overscroll-behavior: contain; touch-action: pan-y; scrollbar-color: #4a3f8a transparent; }
.tiles { display: grid; grid-template-columns: repeat(var(--n, 4), minmax(0, 1fr)); gap: 5px; }
.split { display: grid; gap: 7px; } .split > div { display: grid; gap: 7px; align-content: start; min-width: 0; }

#notes { display: flex; flex-direction: column; gap: 7px; }
#pad { flex: 1; min-height: 0; touch-action: none; cursor: pointer; }
#moves { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 5px; }
#moves button { grid-column: span 2; padding: 0 2px; } #moves [data-act=half] { grid-column: span 4; }
#moves.all [data-act=half] { display: none; } #moves.all [data-act=clear] { grid-column: span 4; }
#curve { display: grid; gap: 6px; } #curve .tiles button { min-height: 38px; padding: 0 1px; font-size: 13px; }
#curve .fields { min-height: 134px; }
.fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px 12px; align-content: start; }
.fields .wide { grid-column: 1 / -1; }

.fader { display: grid; grid-template-columns: 1fr auto; font-size: 13px; color: #d9d3f5; min-width: 0; } .fader b { color: #fff; font-variant-numeric: tabular-nums; }
.fader input { grid-column: 1 / -1; }
#desk input[type=range] { -webkit-appearance: none; appearance: none; width: 100%; height: 26px; margin: 0; border-radius: 9px; cursor: pointer; touch-action: pan-y;
  background: linear-gradient(90deg, color-mix(in srgb, var(--c) 60%, #14112a) var(--f, 50%), #1b1545 var(--f, 50%)); }
#desk input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 12px; height: 26px; border-radius: 6px; background: #fff; }
#desk input[type=range]::-moz-range-thumb { width: 12px; height: 26px; border: 0; border-radius: 6px; background: #fff; }

#desk #mix { grid-area: work; position: relative; inset: auto; align-content: stretch; }
.strip { background: #17123a; border-radius: 14px; padding: 6px; display: grid; grid-template-columns: 92px minmax(0, 1fr); gap: 4px 7px; align-items: center; border-left: 5px solid var(--c); }
.strip.silent .mini { opacity: .3; }
.strip .name { text-align: left; white-space: nowrap; background: none !important; color: #fff !important; font-weight: 700; padding: 0 4px !important; min-height: 36px !important; }
.strip.chosen { background: #2c2468; }
.mini { width: 100%; height: 38px; border-radius: 8px; background: #0c0a1f; touch-action: none; cursor: crosshair; display: block; }
.strip .knobs { grid-column: 1 / -1; display: grid; grid-template-columns: repeat(3, 42px) minmax(0, 1fr); gap: 5px; align-items: center; }
#desk .knobs button { min-height: 34px; padding: 0; font-weight: 800; }

#pads { grid-template-columns: repeat(3, 1fr); grid-auto-rows: minmax(0, 1fr); align-content: stretch; }
#pads button { border-radius: 18px; font-size: clamp(20px, 5vh, 34px); line-height: 1.05; background: var(--c); color: #0c0a1f; font-weight: 700; box-shadow: inset 0 -6px 0 #0003; }
#pads small { font-size: 13px; margin-top: 3px; }
#pads button:active { transform: scale(.95); }

#slots, .grips { --n: 5; } #slots button { min-height: 54px; font-size: 18px; font-weight: 800; } #slots button, .grips figure { position: relative; overflow: hidden; }
#desk #slots .now { background: #5d4fc0; } #desk #slots .now[aria-pressed=true] { background: #b4fff2; }
#slots .now::after, .grips .now::after { content: ''; position: absolute; left: 0; bottom: 0; width: 100%; height: 6px; background: #ff3d8b; transform: scaleX(var(--p, 0)); transform-origin: 0 50%; }
#gripBar { grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); } #desk #gripBar button { font-size: 13px; } .tiles[hidden], #desk h2[hidden], .grips figure[hidden] { display: none; }
.grips figure { margin: 0; padding: 5px 2px 6px; border-radius: 12px; background: #17123a; text-align: center; min-width: 0; } .grips .now { background: #3a3080; }
.grips b { font-size: 14px; } .grips small { display: block; font: 700 12px/1 Consolas, monospace; letter-spacing: 1px; color: #c3bde6; }
.grips svg { display: block; width: 100%; height: 104px; margin: 2px auto; color: #a79fd6; } .grips text { font: 700 9px Bahnschrift, sans-serif; fill: #fff; text-anchor: middle; } .grips .dot { fill: #ffd84a; } .grips .open { fill: none; stroke: #fff; }
#beatBar { position: sticky; bottom: 0; z-index: 1; display: grid; grid-template-columns: 72px minmax(0, 1fr) 90px; align-items: center; background: #0c0a1f; padding: 5px 10px 1px 0; } #beatBar > b { font-size: 17px; } #beatBar > span { text-align: right; font-size: 15px; white-space: nowrap; }
#beatBar div { position: relative; overflow: hidden; display: flex; height: 26px; border-radius: 9px; background: #2a2160; } #beatBar i { position: absolute; inset: 0; background: #ff3d8b; transform: scaleX(var(--p, 0)); transform-origin: 0 50%; }
#beatBar div span { position: relative; flex: 1; display: grid; place-items: center; font-size: 13px; font-weight: 700; opacity: .55; } #beatBar div span[hidden] { display: none; } #beatBar div span + span { border-left: 2px solid #0c0a1f; } #beatBar .on { opacity: 1 !important; font-size: 17px !important; }
.drumBox { position: relative; background: #17123a; border-radius: 12px; padding: 2px 0 6px; text-align: center; max-width: 640px; } .drumBox svg { display: block; width: 100%; height: auto; } .drumBox text { font: 700 9px Bahnschrift, sans-serif; fill: currentColor; text-anchor: middle; } .drumBox > i { position: absolute; top: 4px; bottom: 24px; width: 3px; margin-left: -1.500px; border-radius: 2px; background: #ff3d8b; } .drumBox small { font-size: 12px; color: #c3bde6; } .drumBox[hidden], .drumBox [hidden] { display: none; }
#scale button { min-height: 50px; font-size: 16px; font-weight: 700; } #scale .fits { box-shadow: inset 0 0 0 2px #ffd84a; }
#keyList button { min-height: 38px; } #order { min-height: 42px; } #order p { font-size: 14px; color: #c3bde6; grid-column: 1 / -1; align-self: center; }
#order .now { box-shadow: inset 0 -5px 0 #ff3d8b; }
.waves svg { width: 26px; height: 14px; fill: none; stroke: currentColor; stroke-width: 2.500; vertical-align: middle; }
#keepForm { display: flex; gap: 5px; margin: 0; } #keepForm input { flex: 1; min-width: 0; font: inherit; font-size: 16px; padding: 0 12px; border-radius: 12px; border: 2px solid #4a3f8a; background: #150e33; color: #fff; user-select: text; -webkit-user-select: text; }
#songPage a { color: #9ff3e6; font-size: 15px; padding: 10px 2px; }

#menu { grid-area: menu; display: grid; gap: 5px; }
#menu div { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 5px; }
#menu button { min-height: 49px; font-size: 20px; padding: 0; background: #1b1545; }
#menu .silent { opacity: .45; }

#feed div:nth-last-child(n+3) { display: none; }
@media (max-width: 699px) and (min-height: 520px) {
  /* The mixer has to fit on a phone without scrolling. */
  .strip { padding: 4px 6px; } .strip .name { min-height: 28px !important; } .mini { height: 28px; } #desk .knobs button { min-height: 32px; } 
  #mix { gap: 5px; } #menu button { min-height: 46px; } #chords h2 { margin-top: 0; } #chords .tiles button { padding: 0 2px; }
}
@media (min-width: 700px) {
  #pads { grid-template-columns: repeat(4, 1fr); }
  .split { grid-template-columns: 1fr 1fr; gap: 14px; }
  .fields { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  #moves { grid-template-columns: repeat(10, minmax(0, 1fr)); } #moves button, #moves.all [data-act=clear] { grid-column: auto; }
  #moves:not(.all) { grid-template-columns: repeat(11, minmax(0, 1fr)); } #moves [data-act=half] { grid-column: auto; }
}
@media (min-width: 1100px) and (min-height: 520px) {
  #desk { width: min(1500px, 100vw); grid-template: 'mix parts' auto 'mix work' minmax(0, 1fr) 'mix menu' auto / 330px minmax(0, 1fr); gap: 8px 14px; }
  #desk #mix { grid-area: mix; grid-template-rows: repeat(5, minmax(0, 1fr)) auto; }
  #menu .players, #menu [data-page=mix] { display: none; } #menu .pages { grid-template-columns: repeat(4, 1fr); } #slots, .grips { --n: 9; } .strip { grid-template-columns: 104px minmax(0, 1fr); }
}
@media (hover: hover) and (min-width: 1100px) { #desk kbd { display: inline; margin-left: 5px; } }
@media (max-height: 519px) {
  #wish { left: 190px; right: 204px; transform: none; width: auto; }
  #feed { top: 69px; right: 140px; } #feed div:nth-last-child(n+2) { display: none; }
  #desk { width: 100vw; grid-template: 'menu parts' auto 'menu work' minmax(0, 1fr) / 118px minmax(0, 1fr); padding-top: 4px; gap: 5px 8px; }
  #menu { grid-template-columns: 1fr 1fr; } #menu div { grid-template-columns: 1fr; } #menu button { min-height: 0; font-size: 17px; }
  #desk button { min-height: 36px; } #chords .tiles button { padding: 0 2px; font-size: 13px; }
  #notes.curving { flex-direction: row; } #notes.curving > * { flex: 1 1 0; min-width: 0; } #curve { overflow-y: auto; touch-action: pan-y; align-content: start; }
  .fields { grid-template-columns: repeat(2, minmax(0, 1fr)); } #pads { grid-template-columns: repeat(6, 1fr); }
  #mix { grid-template-columns: 1fr 1fr; }
}
`,
  extra: `<div id="game" hidden>
  <div id="fans"><b id="fanCount" class="big"></b><small id="venue"></small><div class="meter" id="fanMeter"><i></i></div></div>
  <div id="wish" hidden><strong></strong><div class="meter"><i></i></div></div>
  <button id="drop" class="big" hidden></button>
  <div id="desk">
    <div id="parts"><div id="partList" role="group" aria-label="Teile"></div><button id="undo"></button></div>
    <div id="work">
      <section class="sheetPage" id="notes"><div id="pad" role="img" aria-label="Raster"></div><div id="moves"></div><div id="curve" hidden></div></section>
      <section class="sheetPage" id="chords" hidden></section>
      <section class="sheetPage" id="sound" hidden></section>
      <section class="sheetPage" id="songPage" hidden></section>
      <section class="sheetPage" id="pads" hidden></section>
    </div>
    <section class="sheetPage" id="mix" hidden></section>
    <nav id="menu" aria-label="Seiten"><div class="players"></div><div class="pages"></div></nav>
  </div>
</div>`,
  links: '<a href="/kapelle/neues" target="_blank" rel="noopener">Was ist neu?</a>',
});
