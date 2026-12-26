import { gamePage } from './shell.js';

const deck = (d) => `<section class="deck" data-d="${d}">
    <canvas class="disc" width="160" height="160"></canvas>
    <button class="title" data-act="crate"><b></b><small></small></button>
    <div class="transport"><button data-act="play"></button><button data-act="jump"></button><button data-act="roll"></button></div>
    <div class="stems"></div>
    <label class="knob"><span>Filter</span><input type="range" min="-1" max="1" step="0.01" value="0" aria-label="Filter Deck ${'AB'[d]}"></label>
  </section>`;

/** Page of the DJ game. */
export const deckPage = gamePage({
  title: 'PLATTENBAU',
  script: '/platten.js',
  accent: '#c86bff',
  shadow: '#5b1f8a',
  tag: 'Party auf dem Hochhausdach. Ihr legt auf, das ganze Viertel hört mit.',
  button: 'Ans Pult',
  help: 'Zwei Decks mischen, Melodien spielen, Drop aufbauen. Tempo und Tonart passen immer.<br>Tipp: PC an die Boxen, Handys auf 🔇',
  css: `:root { --night: #120a2e; --card: rgba(24, 14, 56, .92); --a: #ff9b3a; --b: #39e0c8; }
h1 { font-size: clamp(34px, 9.4vw, 96px); }
#go { color: #1d0733; }
#scores, #botButton, #hint, #ping { display: none; }
#banner { top: 92px !important; }
#feed { top: 66px; }
#game button, #game canvas, #game label { touch-action: none; user-select: none; -webkit-user-select: none; }
#guests { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 12px; pointer-events: none; background: #120a2ec7; border-radius: 14px; padding: 6px 12px 9px; }
#guests b { font-size: 20px; display: block; } #guests small { font-size: 12px; }
.meter { position: relative; height: 9px; border-radius: 5px; background: #0009; overflow: hidden; }
.meter i { position: absolute; inset: 0; transform-origin: 0 50%; background: linear-gradient(90deg, #7b6cff, #ff3d8b, #ffcf3a); }
#mood { width: 150px; margin-top: 4px; }
#wish { position: fixed; left: 50%; top: 14px; transform: translateX(-50%); width: min(440px, calc(100vw - 20px)); background: #fff6e9; color: #1b1238; border-radius: 16px; padding: 8px 14px 10px; pointer-events: none; }
#wish strong { display: block; font-size: 16px; line-height: 1.25; }
#wish .meter { margin-top: 5px; background: #1b123822; } #wish .meter i { background: #ff3d8b; } #wish.ok .meter i { background: #14b86a; }
#desk { position: fixed; left: 0; right: 0; bottom: 0; padding: 0 max(10px, env(safe-area-inset-right)) max(8px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); background: linear-gradient(#2b1b5e, #170d38 40%); border-top: 3px solid #c86bff; display: grid; gap: 8px; grid-template-columns: minmax(0, 1fr) 250px minmax(0, 1fr); grid-template-areas: "waves waves waves" "a mix b" "keys keys pads"; }
#desk button { border-radius: 12px; background: #38277a; color: #fff; font-size: 13px; line-height: 1.15; padding: 0 4px; min-width: 0; }
#desk button:active { filter: brightness(1.35); }
#desk kbd { font: 700 11px/1 ui-monospace, Consolas, monospace; background: #0006; border-radius: 5px; padding: 2px 5px; margin-left: 5px; }
#waves { grid-area: waves; width: calc(100% + 20px); margin: 0 -10px; height: 76px; display: block; background: #0c0722; }
.deck { display: grid; gap: 6px 10px; grid-template-columns: 112px minmax(0, 1fr); grid-template-rows: auto 40px 40px 26px; min-width: 0; }
.deck[data-d="0"] { grid-area: a; --c: var(--a); } .deck[data-d="1"] { grid-area: b; --c: var(--b); }
.disc { grid-row: 1 / 5; width: 112px; height: 112px; align-self: center; cursor: grab; touch-action: none; border-radius: 50%; }
#desk .title { text-align: left; background: #0004; height: 40px; padding: 0 10px; white-space: nowrap; overflow: hidden; }
.title b { font-size: 15px; } .title small { display: block; font-size: 11px; overflow: hidden; text-overflow: ellipsis; }
.transport, .stems { display: grid; gap: 6px; } .transport { grid-template-columns: repeat(3, minmax(0, 1fr)); } .stems { grid-template-columns: repeat(4, minmax(0, 1fr)); }
#desk .transport [aria-pressed=true] { background: var(--c); color: #170d38; font-weight: 700; }
#desk .stems button { background: #1d1445; opacity: .6; text-decoration: line-through; }
#desk .stems [aria-pressed=true] { background: color-mix(in srgb, var(--c) 34%, #241a55); opacity: 1; text-decoration: none; box-shadow: inset 0 -4px 0 var(--c); }
.knob { display: flex; align-items: center; gap: 8px; font-size: 12px; }
#desk input[type=range] { flex: 1; min-width: 0; height: 26px; margin: 0; background: none; appearance: none; -webkit-appearance: none; touch-action: none; }
#desk input[type=range]::-webkit-slider-runnable-track { height: 6px; border-radius: 3px; background: #0c0722; border: 1px solid #5a43a8; }
#desk input[type=range]::-moz-range-track { height: 6px; border-radius: 3px; background: #0c0722; border: 1px solid #5a43a8; }
#desk input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 18px; height: 24px; margin-top: -10px; border-radius: 6px; background: linear-gradient(90deg, #fff 44%, #7b4fd0 44% 56%, #fff 56%); }
#desk input[type=range]::-moz-range-thumb { width: 18px; height: 24px; border: 0; border-radius: 6px; background: linear-gradient(90deg, #fff 44%, #7b4fd0 44% 56%, #fff 56%); }
#mixer { grid-area: mix; display: grid; gap: 6px; align-content: center; }
#fader { display: flex; align-items: center; gap: 8px; font-size: 18px; } #fader b:first-child { color: var(--a); } #fader b:last-child { color: var(--b); }
#desk #cross { height: 40px; } #desk #cross::-webkit-slider-thumb { width: 28px; height: 38px; margin-top: -17px; } #desk #cross::-moz-range-thumb { width: 28px; height: 38px; }
#desk #drop { height: 54px; font-size: 24px; border-radius: 16px; background: #ff3d8b; color: #2b0014; box-shadow: 0 4px 0 #8f1148; position: relative; overflow: hidden; }
#drop i { position: absolute; inset: 0; background: #ffcf3a; transform: scaleX(0); transform-origin: 0 50%; } #drop span { position: relative; } #drop kbd { position: relative; }
#tempo { display: grid; grid-template-columns: 40px 1fr 40px; gap: 6px; text-align: center; align-items: center; font-size: 13px; } #tempo button { height: 28px; font-size: 18px !important; }
#keys { grid-area: keys; display: grid; gap: 6px; min-width: 0; grid-template-columns: minmax(0, 1fr); }
#tones { display: grid; grid-template-columns: repeat(10, minmax(0, 1fr)); gap: 5px; height: 62px; touch-action: none; }
#tones div { border-radius: 10px; background: var(--c); color: #170d38; font-weight: 700; display: grid; place-items: center; box-shadow: inset 0 -6px 0 #0003; cursor: pointer; user-select: none; -webkit-user-select: none; }
#tones b, #tones small { pointer-events: none; line-height: 1.1; } #tones div { align-content: center; } #tones small { font-size: 11px; font-weight: 600; } #tones small:empty { display: none; }
#tones div.on { filter: brightness(1.45); transform: translateY(2px); }
#voices { display: flex; gap: 6px; } #voices button { height: 32px; flex: 1 1 auto; white-space: nowrap; overflow: hidden; } #desk #voices [aria-pressed=true] { background: #fff; color: #170d38; font-weight: 700; }
#desk #rec.on { background: #ff5454; color: #2b0008; font-weight: 700; }
#pads { grid-area: pads; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; } #desk #pads button { font-size: 13px; background: #4b2f92; min-height: 46px; } #pads span { font-size: 17px; }
#desk #pads [aria-pressed=true] { background: #ffcf3a; color: #2b1a00; }
#tabs { grid-area: tabs; display: none; grid-template-columns: repeat(3, 1fr); gap: 6px; } #desk #tabs button { height: 42px; font-size: 14px; } #desk #tabs [aria-pressed=true] { background: #c86bff; color: #1d0733; font-weight: 700; }
#crate { z-index: 20; } #crate .panel { text-align: left; max-height: 88vh; max-height: 88dvh; overflow: auto; background: #170d38; border: 2px solid #c86bff; border-radius: 20px; padding: 16px; width: min(620px, 94vw); }
#crate button { width: 100%; min-height: 46px; margin-top: 6px; border-radius: 12px; background: #2c1f5c; color: #fff; display: flex; align-items: center; gap: 10px; text-align: left; padding: 4px 12px; font-size: 15px; }
#crate button i { width: 26px; height: 26px; border-radius: 50%; background: radial-gradient(circle, #170d38 18%, var(--c) 19% 45%, #0c0722 46%); flex: none; } #crate button span { flex: 1; } #crate button small { opacity: .8; }
#crate .tune { display: flex; gap: 6px; } #crate .tune button { width: auto; flex: 1; min-height: 34px; font-size: 13px; justify-content: center; margin-top: 4px; }
#crate .kept { display: flex; gap: 6px; } #crate .kept button:last-child, #crate .tune button:last-child:nth-child(5) { width: auto; flex: none; justify-content: center; }
#crate p { font-size: 13px; margin: 10px 0 0; } #crate .own { background: #c86bff; color: #1d0733; font-weight: 700; }
#statsButton { position: fixed; right: max(12px, env(safe-area-inset-right)); top: 58px; }
#chordButton { position: fixed; right: max(12px, env(safe-area-inset-right)); top: 150px; } #chordButton[aria-pressed=true] { background: #c86bff; color: #1d0733; }
#chordBox { position: fixed; z-index: 5; right: 172px; bottom: calc(var(--chat-bottom) + 6px); width: 430px; max-height: calc(100vh - var(--chat-bottom) - 14px); max-height: calc(100dvh - var(--chat-bottom) - 14px); overflow-y: auto; scrollbar-color: #5a43a8 transparent; touch-action: pan-y; box-sizing: border-box; background: var(--card); border: 2px solid #c86bff; border-radius: 16px; padding: 8px 10px; display: grid; gap: 6px; }
#chordBox [hidden], #chordBox[hidden] { display: none; }
.chordHead { display: flex; gap: 8px; align-items: center; font-size: 13px; } .chordHead b { flex: 1; min-width: 0; } #chordBox button { background: #38277a; color: #fff; border-radius: 10px; min-height: 32px; font-size: 13px; padding: 0 9px; } #chordBox [aria-pressed=true] { background: #c86bff; color: #1d0733; font-weight: 700; }
.chordRow { display: grid; grid-template-columns: 22px repeat(4, minmax(0, 1fr)); gap: 6px; align-items: center; } .chordTile { font-size: 20px; text-align: center; padding: 5px 0 8px; background: #2c1f5c; border-radius: 10px; }
.chordRow figure { margin: 0; padding: 3px 0 7px; text-align: center; background: #1d1445; border-radius: 10px; } .chordRow :is(figure, b) { position: relative; overflow: hidden; } .chordRow .now { background: #5d4fc0; }
.chordRow .now::after { content: ''; position: absolute; left: 0; bottom: 0; width: 100%; height: 5px; background: #ff3d8b; transform: scaleX(var(--p, 0)); transform-origin: 0 50%; }
.chordRow svg { display: block; width: 100%; height: clamp(62px, 10vh, var(--grip, 92px)); color: #a79fd6; } .chordRow text { font: 700 9px Bahnschrift, sans-serif; fill: #fff; text-anchor: middle; } .chordRow .dot { fill: #ffd84a; } .chordRow .open { fill: none; stroke: #fff; } .chordRow small { font: 700 12px/1 Consolas, monospace; letter-spacing: 1px; }
.chordBeat { position: sticky; bottom: -8px; z-index: 1; background: #180e38; display: grid; grid-template-columns: 48px minmax(0, 1fr) 56px; align-items: center; padding: 3px 0; } .chordBeat > b { font-size: 18px; } .chordBeat > span { text-align: right; font-size: 15px; white-space: nowrap; }
.chordBeat div { position: relative; overflow: hidden; display: flex; height: 24px; border-radius: 8px; background: #38277a; } .chordBeat i { position: absolute; inset: 0; background: #ff3d8b; transform: scaleX(var(--p, 0)); transform-origin: 0 50%; }
.chordBeat div span { position: relative; flex: 1; display: grid; place-items: center; font-size: 13px; font-weight: 700; opacity: .55; } .chordBeat div span + span { border-left: 2px solid #180e38; } .chordBeat .on { opacity: 1; font-size: 16px; }
.drumBox { position: relative; background: #1d1445; border-radius: 10px; padding: 2px 0 6px; text-align: center; } .drumBox svg { width: 100%; height: auto; } .drumBox text { fill: currentColor; } .drumBox > i { position: absolute; top: 4px; bottom: 24px; width: 3px; margin-left: -1.500px; border-radius: 2px; background: #ff3d8b; } .drumBox small { font: 12px/1.2 Bahnschrift, sans-serif; letter-spacing: 0; } .drumBox.rests svg { opacity: .4; }
#lampButton { position: fixed; right: max(12px, env(safe-area-inset-right)); top: 196px; }
#lamp { position: fixed; inset: 0; z-index: 90; background: #000; touch-action: none; cursor: none; } #lamp[hidden], #lamp [hidden] { display: none; } #lamp > b { position: absolute; inset: 0; display: grid; place-items: center; font-size: 46vmin; color: #fff; text-shadow: 0 0 12px #000, 0 0 40px #000; } #lamp canvas { display: block; width: 100%; height: 100%; } #lamp p { position: absolute; left: 20px; right: 20px; bottom: 30px; margin: 0; text-align: center; font-size: 16px; line-height: 1.4; color: #fff; background: #000a; border-radius: 12px; padding: 10px; }
#gear ol { margin: 8px 0; padding-left: 20px; font-size: 14px; line-height: 1.9; } #gear input[type=text] { font: inherit; width: 170px; min-height: 34px; padding: 0 10px; border-radius: 9px; border: 2px solid #5a43a8; background: #0c0722; color: #fff; } #gear code { display: block; background: #0c0722; border-radius: 9px; padding: 8px 10px; font: 13px/1.4 Consolas, monospace; overflow-wrap: anywhere; user-select: all; -webkit-user-select: all; }
.chordChips { display: flex; gap: 6px; flex-wrap: wrap; } .chordChips button { flex: 1 1 auto; }
@media (max-width: 899px) { #chordButton { top: 104px; } #lampButton { top: 150px; } #chordBox { left: 8px; right: 8px; width: auto; z-index: 12; } }
@media (max-width: 899px) and (min-height: 520px) { #chordBox.drums { top: 8px; bottom: auto; max-height: min(374px, 60dvh); } #chordBox.drums .chordRow svg { height: 68px; } }
@media (max-width: 899px) and (max-height: 519px) { #chordButton { top: 58px; right: calc(max(12px, env(safe-area-inset-right)) + 58px); } #lampButton { top: 58px; right: calc(max(12px, env(safe-area-inset-right)) + 116px); } #chordBox { left: auto; width: 400px; bottom: 8px; max-height: calc(100dvh - 16px); } }
#asLamp { display: block; margin: 12px auto 0; background: #38277a; color: #fff; font-size: 17px; border-radius: 14px; min-height: 46px; padding: 0 20px; }
#lightDesk { position: fixed; z-index: 13; left: 10px; right: 180px; top: 8px; bottom: calc(var(--chat-bottom) + 4px); max-width: 1100px; display: flex; flex-direction: column; background: #170d38f7; border: 2px solid #ffe27a; border-radius: 18px; padding: 10px 14px; box-sizing: border-box; }
#lightDesk[hidden], #lightDesk [hidden] { display: none; } #lightDesk h2 { font-size: 22px; margin: 0; color: #ffe27a; } #lightDesk h3 { font-size: 13px; margin: 0; flex: 0 0 82px; color: #d9b8ff; }
#lightDesk header { display: flex; align-items: center; gap: 10px; padding-bottom: 8px; } .lightMeters { flex: 1; display: flex; gap: 6px; justify-content: center; } .lightMeter { position: relative; width: 74px; height: 30px; border-radius: 8px; background: #0c0722; overflow: hidden; display: grid; place-items: center; font-size: 11px; } .lightMeter i { position: absolute; inset: 0; background: #7b4fd0; transform-origin: 0 100%; transform: scaleY(0); } .lightMeter span { position: relative; }
#lightDesk button, #lightDesk select { min-height: 32px; border-radius: 10px; background: #38277a; color: #fff; font: inherit; font-size: 13px; padding: 0 10px; border: 0; } #lightDesk [aria-pressed=true] { background: #ffe27a; color: #170d38; font-weight: 700; }
.lightBody { flex: 1; min-height: 0; display: flex; gap: 14px; } .lightBody nav { flex: 0 0 172px; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; } #lightDesk nav button { flex: 0 0 auto; text-align: left; display: flex; align-items: center; gap: 8px; min-height: 36px; } nav button i { width: 22px; height: 22px; border-radius: 50%; border: 2px solid #fff6; box-sizing: border-box; flex: none; } #lightDesk nav p { font-size: 12px; line-height: 1.35; margin: 4px 0; opacity: .85; }
.lightEditor { flex: 1; min-width: 0; overflow-y: auto; touch-action: pan-y; } .lightEditor, .lightBody nav { scrollbar-color: #5a43a8 transparent; } .lightEditor section { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; border-top: 1px solid #38277a; padding: 7px 0; } .lightEditor section:first-child { border: 0; padding-top: 0; } #lightDesk section > button { padding: 0 8px; } .lightEditor section > button + button { margin-left: -6px; } .lightEditor label { display: flex; gap: 8px; align-items: center; font-size: 13px; } .lightEditor p, .lightEditor small, .lightEditor a, details { font-size: 13px; line-height: 1.4; } .lightEditor .warn { background: #ffcf3a; color: #2b1a00; border-radius: 10px; padding: 8px 10px; margin: 6px 0; } #lightDesk input[type=range] { width: 120px; accent-color: #ffe27a; }
.lampColors { display: flex; flex-wrap: wrap; gap: 6px; } #lightDesk .lampColors button { width: 26px; min-height: 26px; padding: 0; margin: 0; border-radius: 50%; background: var(--c); } #lightDesk .lampColors [aria-pressed=true] { outline: 3px solid #fff; outline-offset: 2px; } #lightDesk input[type=color] { width: 38px; height: 28px; padding: 2px; border: 0; border-radius: 8px; background: #38277a; cursor: pointer; }
.lightGate { position: relative; flex: 1 1 220px; max-width: 360px; height: 26px; border-radius: 8px; background: #0c0722; overflow: hidden; } .lightGate i { position: absolute; inset: 0; background: #7b4fd0; transform-origin: 0 50%; transform: scaleX(0); } .lightGate.over i { background: #ff3d8b; } .lightGate label { position: absolute; inset: 0; } #lightDesk .lightGate input { width: 100%; height: 100%; margin: 0; background: none; appearance: none; -webkit-appearance: none; cursor: ew-resize; } .lightGate input::-webkit-slider-thumb { -webkit-appearance: none; width: 6px; height: 26px; border-radius: 3px; background: #ffe27a; } .lightGate input::-moz-range-thumb { width: 6px; height: 26px; border: 0; border-radius: 3px; background: #ffe27a; }
#lightDesk summary { cursor: pointer; padding: 8px 0; color: #ffe27a; border-top: 1px solid #38277a; } #lightDesk details > span { margin-left: 10px; } #lightDesk ol { margin: 8px 0; padding-left: 20px; line-height: 1.9; } #lightDesk input[type=text] { font: inherit; width: 160px; min-height: 30px; padding: 0 10px; border-radius: 9px; border: 2px solid #5a43a8; background: #0c0722; color: #fff; } #lightDesk a { color: #ffe27a; } #lightDesk code { display: block; background: #0c0722; border-radius: 9px; padding: 6px 10px; font: 13px/1.4 Consolas, monospace; overflow-wrap: anywhere; user-select: all; -webkit-user-select: all; }
#gearButton { position: fixed; right: max(12px, env(safe-area-inset-right)); top: 104px; }
#gear { z-index: 20; } #gear .panel { text-align: left; max-height: 92vh; overflow: auto; background: #170d38; border: 2px solid #c86bff; border-radius: 20px; padding: 16px; width: min(660px, 94vw); touch-action: pan-y; scrollbar-color: #5a43a8 transparent; }
#gear h3 { margin: 16px 0 8px; font-size: 16px; color: #d9b8ff; } #gear p { font-size: 14px; line-height: 1.4; margin: 8px 0; } #gear .warn { background: #ffcf3a; color: #2b1a00; border-radius: 12px; padding: 10px 12px; }
#gear button, #gear select { min-height: 40px; border-radius: 11px; background: #38277a; color: #fff; font: inherit; font-size: 14px; padding: 0 12px; border: 0; } #gear button:disabled { opacity: .4; }
#gear .main { background: #c86bff; color: #1d0733; font-weight: 700; } #gear > .panel > .main { width: 100%; margin-top: 14px; } #gear a { color: #d9b8ff; font-size: 14px; }
.pot { display: flex; gap: 8px; align-items: center; margin-bottom: 6px; } .pot select { flex: 1 1 200px; min-width: 0; } .pot b { font-size: 14px; min-width: 14px; white-space: nowrap; } #gear .pot [aria-pressed=true] { background: #ffcf3a; color: #2b1a00; }
.potBar { flex: 1 1 120px; height: 16px; border-radius: 8px; background: #0c0722; overflow: hidden; } .potBar i { display: block; height: 100%; background: #c86bff; transform-origin: 0 50%; } .potBar .acts { background: #ffcf3a; } #gear .calm { flex: 0 0 104px; }
.deckKeys { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 7px; background: #0c0722; border-radius: 16px; padding: 10px; margin-bottom: 8px; }
#gear .deckKeys button { height: 54px; padding: 0 3px; font-size: 13px; background: #241a55; box-shadow: inset 0 -4px 0 var(--c); } #gear .deckKeys [aria-pressed=true] { outline: 3px solid #fff; }
#feed div:nth-last-child(n+3) { display: none; }
@media (pointer: coarse) { #desk kbd { display: none; } }
@media (max-width: 899px) {
  #desk { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-template-areas: "waves waves" "a b" "keys keys" "pads pads" "mix mix" "tabs tabs"; }
  #waves { height: 56px; } #tabs { display: grid; }
  #desk[data-page=decks] :is(#keys, #pads), #desk[data-page=keys] :is(.deck, #pads), #desk[data-page=pads] :is(.deck, #keys) { display: none; }
  .deck { grid-template-columns: 58px minmax(0, 1fr); grid-template-rows: 58px auto auto 28px; } .deck > :is(.transport, .stems, .knob) { grid-column: 1 / 3; }
  .disc { grid-row: 1; width: 58px; height: 58px; } #desk .title { height: 58px; white-space: normal; } .title b { font-size: 13px; }
  .transport { grid-template-columns: repeat(2, minmax(0, 1fr)); } .transport button { height: 42px; } .transport button:first-child { grid-column: 1 / 3; } .stems { grid-template-columns: repeat(2, minmax(0, 1fr)); } .stems button { height: 40px; }
  #tones { grid-template-columns: repeat(5, minmax(0, 1fr)); height: 172px; } #voices { flex-wrap: wrap; } #voices button { flex: 1 0 28%; height: 38px; }
  #desk #pads button { height: 66px; font-size: 14px; } #pads span { font-size: 22px; }
  #mixer { grid-template-columns: 1fr 1fr; } #fader { grid-column: 1 / 3; }
  #wish { top: 88px; left: 10px; transform: none; width: min(440px, calc(100vw - 78px)); }
}
@media (max-width: 899px) and (max-height: 519px) {
  #desk { grid-template-columns: minmax(0, 1fr) 190px minmax(0, 1fr); grid-template-areas: "waves waves waves" "a mix b" "keys mix pads" "tabs tabs tabs"; gap: 5px 8px; }
  #waves { height: 34px; } #desk #tabs button { height: 32px; } #tabs { grid-template-columns: repeat(2, 1fr); } #tabs button:last-child { display: none; }
  #desk[data-page=keys] #pads { display: grid; } #mixer { grid-template-columns: 1fr; } #fader { grid-column: auto; } #desk #drop { height: 44px; }
  .deck { grid-template-columns: 50px minmax(0, 1fr); grid-template-rows: 44px 34px 34px 24px; gap: 4px 8px; } .disc { width: 46px; height: 46px; } #desk .title { height: 44px; }
  .transport { grid-template-columns: repeat(3, minmax(0, 1fr)); } .transport button:first-child { grid-column: auto; } .stems { grid-template-columns: repeat(4, minmax(0, 1fr)); } .transport button, .stems button { height: 34px; font-size: 11px !important; }
  #tones { height: 104px; } #voices { gap: 4px; } #voices button { height: 26px; font-size: 11px !important; flex-basis: 30%; } #desk #pads button { height: 50px; min-height: 0; font-size: 11px; }
  #wish { top: 8px; left: 214px; width: 262px; padding: 5px 10px 7px; } #wish strong { font-size: 13px; } #mood { width: 110px; }
}
@media (min-width: 900px) and (max-width: 1239px) { #voices { flex-wrap: wrap; } #voices button { height: 28px; font-size: 12px !important; } #desk .stems button { font-size: 12px; padding: 0 2px; gap: 2px; } .stems kbd { margin-left: 2px; padding: 0 4px; } }
@media (min-width: 900px) and (max-width: 1129px) { #desk :is(.stems, .transport) button { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 0; font-size: 11px; line-height: 1.1; white-space: nowrap; } #desk :is(.stems, .transport) kbd { margin: 0; font-size: 9px; } }
@media (min-width: 900px) and (max-height: 599px) { #waves { height: 48px; } #tones { height: 44px; } #desk #drop { height: 40px; } }`,
  extra: `<div id="game" hidden>
  <div id="guests"><b id="guestCount" class="big"></b><small id="place"></small><div class="meter" id="mood"><i></i></div></div>
  <div id="wish" hidden><strong></strong><div class="meter"><i></i></div></div>
  <div id="desk" data-page="decks">
    <canvas id="waves"></canvas>
    ${deck(0)}
    <section id="mixer">
      <div id="fader"><b class="big">A</b><input id="cross" type="range" min="-1" max="1" step="0.01" value="-1" aria-label="Überblenden"><b class="big">B</b></div>
      <button id="drop" class="big"><i></i><span></span></button>
      <div id="tempo"><button data-v="-1" aria-label="Langsamer">−</button><span></span><button data-v="1" aria-label="Schneller">+</button></div>
    </section>
    ${deck(1)}
    <div id="keys"><div id="voices"></div><div id="tones"></div></div>
    <div id="pads"></div>
    <div id="tabs"></div>
  </div>
  <div id="crate" class="overlay" hidden><div class="panel"></div></div>
</div>`,
});
