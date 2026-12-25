import { gamePage } from './shell.js';

/** Page of the cooperative digging game. */
export const digPage = gamePage({
  title: 'TIEFER',
  script: '/tiefer.js',
  accent: '#ffb02e',
  shadow: '#a14a08',
  tag: 'Ein Loch. Alle zusammen. Kein Boden in Sicht.',
  button: 'Runter da',
  help: 'Block antippen = graben, leuchtende Stelle treffen = viel mehr Schaden<br>Gleicher Name = gleicher Spielstand, auch morgen noch',
  css: `:root { --night: #140b12; --card: rgba(28, 15, 24, .88); }
#name { background: #24121d; border-color: #a14a08; }
#go { color: #2b1200; }
.tool:hover { background: #57303f; }
.overlay { background: radial-gradient(circle at 50% 45%, rgba(20, 11, 18, .4), rgba(20, 11, 18, .93)); }
#scores, #botButton { display: none; }
#banner { top: 27% !important; text-shadow: 0 3px 0 #140b12, 0 0 26px #140b12; }
#feed { top: 220px; max-width: 60vw; }
#ping { bottom: 0; }
#wallet { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 14px; height: 40px; display: flex; gap: 12px; align-items: center;
  font-size: 21px; pointer-events: none; font-variant-numeric: tabular-nums; }
#gold::before { content: ''; display: inline-block; width: 18px; height: 18px; border-radius: 50%; margin-right: 7px; vertical-align: -2px;
  background: #ffcf3a; box-shadow: inset 0 0 0 3px #d98a10; }
#coreCount::before { content: ''; display: inline-block; width: 13px; height: 13px; transform: rotate(45deg); margin-right: 8px; background: #e05cff; }
#depth { position: fixed; top: 64px; left: 50%; transform: translateX(-50%); width: min(460px, calc(100vw - 28px)); pointer-events: none; }
#layerLine { display: flex; justify-content: space-between; align-items: baseline; gap: 10px; }
#layer { font-size: 23px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; text-shadow: 0 2px 0 #140b12; }
#goal { font-size: 13px; white-space: nowrap; text-shadow: 0 1px 3px #000; }
.bar { position: relative; overflow: hidden; border-radius: 9px; background: #140b12cc; }
.bar > i { position: absolute; inset: 0; transform-origin: 0 50%; }
.bar > span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 13px; font-weight: 700; text-shadow: 0 1px 3px #000; }
#hp { height: 22px; margin-top: 5px; } #hp > i { background: linear-gradient(#ff8a5c, #e23b3b); }
#fever { height: 16px; margin-top: 5px; } #fever > i { background: linear-gradient(90deg, #ffb02e, #ff3d6e); } #fever > span { font-size: 11px; }
#quest { font-size: 14px; margin-top: 6px; text-shadow: 0 1px 3px #000; text-align: center; }
#dock { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(16px, env(safe-area-inset-bottom)); width: min(460px, calc(100vw - 20px)); display: grid; gap: 8px; }
#extra { display: flex; gap: 8px; justify-content: center; flex-wrap: wrap; }
#extra button { background: var(--card); border-radius: 16px; min-height: 46px; padding: 0 14px; font-size: 15px; box-shadow: inset 0 0 0 2px #ffffff22; }
#abilities { display: flex; gap: 8px; justify-content: center; }
#abilities button { position: relative; overflow: hidden; flex: 1; max-width: 150px; height: 50px; border-radius: 16px; background: #5c2440; font-size: 15px; font-weight: 700; }
#abilities i { position: absolute; inset: 0; background: #000a; transform-origin: 0 50%; }
#abilities span { position: relative; }
#main { display: grid; grid-template-columns: 1fr 124px; gap: 8px; }
#quick { position: relative; overflow: hidden; height: 64px; border-radius: 18px; background: #3a1d2c; text-align: left; padding: 0 14px; }
#quick i { position: absolute; inset: 0; background: #7a4312; transform-origin: 0 50%; }
#quick.ready i { background: #2f8a35; }
#quick span { position: relative; display: block; font-size: 16px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
#quick small { position: relative; font-size: 13px; }
#treeButton { height: 64px; border-radius: 18px; background: #ffb02e; color: #2b1200; font-weight: 800; font-size: 17px; box-shadow: 0 4px 0 #a14a08; }
#treeButton small { display: block; font-size: 12px; font-weight: 600; }
#dock button:active { filter: brightness(1.25); }
#rebirth { z-index: 4; }
#tree { position: fixed; z-index: 5; inset: 0; background: #0d0813; }
#treeStage { position: absolute; inset: 0; width: 100%; height: 100%; touch-action: none; }
#treeTop { position: absolute; left: max(14px, env(safe-area-inset-left)); right: max(14px, env(safe-area-inset-right)); top: 12px; display: flex; justify-content: space-between; align-items: center; pointer-events: none; }
#treeWallet { font-size: 19px; background: var(--card); padding: 8px 14px; border-radius: 99px; font-variant-numeric: tabular-nums; }
#treeClose { pointer-events: auto; height: 48px; padding: 0 20px; border-radius: 99px; background: #ffb02e; color: #2b1200; font-weight: 800; }
#sheet { position: absolute; left: 50%; transform: translateX(-50%); bottom: max(12px, env(safe-area-inset-bottom)); width: min(480px, calc(100vw - 20px));
  background: #24121df5; border-radius: 22px; padding: 14px 16px; }
#sheetHead { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
#sheetName { font-size: 19px; } #sheetLevel { font-size: 14px; white-space: nowrap; }
#sheetText { font-size: 15px; line-height: 1.4; margin: 5px 0 11px; min-height: 42px; }
#sheetBuy { display: grid; grid-template-columns: 2fr 1fr; gap: 8px; }
#sheetBuy button { height: 54px; border-radius: 15px; background: #2f8a35; font-weight: 700; font-size: 16px; }
#sheetBuy button:disabled { background: #46313d; color: #cbb8c0; cursor: default; }
#rebirth .panel { background: #24121d; border-radius: 26px; padding: 24px; width: min(440px, 100%); line-height: 1.5; }
#rebirth h2 { font-size: 27px; line-height: 1.1; margin-bottom: 12px; color: #e9a0ff; }
#rebirth button { width: 100%; height: 54px; border-radius: 16px; margin-top: 12px; background: #46313d; font-weight: 700; }
#rebirth #voteButton { background: #9d2fc4; }
#statsButton { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 172px; height: 38px; }
#statsPanel { z-index: 4; }
#statsPanel .panel { background: #24121d; border-radius: 26px; padding: 18px 16px; width: min(560px, 100%); max-height: 100%; overflow: auto; touch-action: pan-y; }
#statsPanel h2 { font-size: 22px; } #statsTabs { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 12px 0; }
#statsPanel button { height: 46px; border-radius: 14px; background: #46313d; font-weight: 700; } #statsPanel button[aria-pressed=true] { background: #ffb02e; color: #2b1200; }
#statsClose { width: 100%; }
.stat { text-align: left; background: #3a1d2c; border-radius: 16px; padding: 10px 14px; margin-bottom: 8px; }
.stat header { display: flex; justify-content: space-between; font-size: 17px; font-weight: 700; } .stat.away { opacity: .6; }
.stat .bar { height: 12px; margin: 6px 0; } .stat p { font-size: 13.5px; line-height: 1.45; }
@media (max-height: 560px) {
  #statsButton { top: 64px; }
  #depth { left: max(12px, env(safe-area-inset-left)); transform: none; width: 32vw; }
  #dock { left: auto; right: max(12px, env(safe-area-inset-right)); transform: none; width: 32vw; }
  #main { grid-template-columns: 1fr; } #abilities { flex-wrap: wrap; } #abilities button { flex: 1 1 40%; }
  #sheet { left: auto; right: 12px; transform: none; width: 44vw; }
  #quick, #treeButton { height: 52px; }
  #feed { top: 190px; right: auto; left: 14px; justify-items: start; text-align: left; }
}`,
  extra: `<div id="game" hidden>
  <div id="wallet" class="big"><span id="gold">0</span><span id="coreCount" hidden>0</span></div>
  <div id="depth">
    <div id="layerLine"><div id="layer" class="big"></div><div id="goal"></div></div>
    <div id="hp" class="bar"><i></i><span></span></div>
    <div id="fever" class="bar"><i></i><span></span></div>
    <div id="quest"></div>
  </div>
  <button class="tool" id="statsButton">Statistik</button>
  <div id="dock">
    <div id="extra"><button id="bossButton" hidden>Boss noch mal versuchen</button><button id="rebirthButton" hidden></button></div>
    <div id="abilities"></div>
    <div id="main"><button id="quick"><i></i><span></span><small></small></button><button id="treeButton">Skilltree<small></small></button></div>
  </div>
</div>
<div id="statsPanel" class="overlay" hidden><div class="panel"><h2 class="big">Wer gräbt hier eigentlich?</h2>
  <div id="statsTabs"><button data-key="run">Dieses Loch</button><button data-key="total">Gesamt</button></div>
  <div id="statsList"></div><button id="statsClose">Weitergraben</button></div></div>
<div id="tree" hidden>
  <canvas id="treeStage"></canvas>
  <div id="treeTop"><div id="treeWallet"></div><button id="treeClose">Weitergraben</button></div>
  <div id="sheet"><div id="sheetHead"><strong id="sheetName"></strong><span id="sheetLevel"></span></div><p id="sheetText"></p>
    <div id="sheetBuy"><button id="buyOne"></button><button id="buyMany">10 Stufen</button></div></div>
</div>
<div id="rebirth" class="overlay" hidden><div class="panel"><h2 class="big">Durch den Erdkern?</h2><p id="rebirthText"></p>
  <button id="voteButton"></button><button id="rebirthClose">Noch nicht</button></div></div>`,
});
