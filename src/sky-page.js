import { gamePage } from './shell.js';

/** Page of the airship game. */
export const skyPage = gamePage({
  title: 'HÖHER',
  script: '/hoeher.js',
  accent: '#ff8f5a',
  shadow: '#9c3550',
  tag: 'Ein Luftschiff aus Schrott. Ein Ziel: der Mond.',
  button: 'An Bord gehen',
  help: 'Vier Stationen, eine gemeinsame Kasse. Wechselt oft, müde Hände arbeiten schlechter!<br>PC: Maus, 1 bis 4 = Station, Leertaste = Ofen, T = Statistik',
  css: `:root { --night: #1d1638; --card: rgba(35, 24, 66, .92); }
#go { color: #35101a; }
#scores, #botButton, #hint { display: none; }
#banner { top: 24% !important; }
#feed { top: 118px; }
#statsButton { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 124px; }
#top { position: fixed; left: 50%; transform: translateX(-50%); top: 60px; width: min(620px, calc(100vw - 24px)); pointer-events: none; }
#purse { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 14px; height: 40px; display: flex; align-items: center; gap: 12px; pointer-events: none; }
#scrap { font-size: 21px; } #legText { font-size: 14px; }
.bars { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
.bar { position: relative; height: 22px; border-radius: 9px; background: #1d1638cc; overflow: hidden; }
.bar i { position: absolute; inset: 0; transform-origin: 0 50%; } .bar span { position: absolute; inset: 0; display: grid; place-items: center; font-size: 12px; font-weight: 700; text-shadow: 0 1px 3px #000; }
#hull i { background: #4fc98a; } #hull.low i { background: #ff5454; } #heat i { background: linear-gradient(90deg, #ffb02e, #ff5a3a); }
#way { height: 10px; margin-top: 6px; } #way i { background: #fff6e9; }
#tabs { position: fixed; left: 50%; transform: translateX(-50%); bottom: max(8px, env(safe-area-inset-bottom)); width: min(620px, calc(100vw - 16px)); display: grid; grid-template-columns: repeat(4, 1fr); gap: 7px; }
#tabs button { position: relative; height: 66px; border-radius: 17px; background: #3a2a66; font-size: 23px; line-height: 1; padding: 0 0 8px; overflow: hidden; }
#tabs small { display: block; font-size: 12px; margin-top: 3px; }
#tabs button[aria-pressed=true] { background: #ff8f5a; color: #35101a; font-weight: 700; }
#tabs i { position: absolute; left: 0; right: 0; bottom: 0; height: 6px; background: #5ae0b0; transform-origin: 0 50%; }
#tabs b { position: absolute; right: 6px; top: 6px; min-width: 21px; height: 21px; border-radius: 99px; background: #ff3d5a; color: #fff; font-size: 13px; display: grid; place-items: center; padding: 0 5px; }
#eventCard { position: fixed; z-index: 3; left: 50%; transform: translateX(-50%); top: 128px; width: min(480px, calc(100vw - 20px)); background: #fff6e9; color: #35203f; border-radius: 20px; padding: 14px; text-align: center; box-shadow: 0 8px 0 #0004; }
#eventCard p { font-size: 17px; line-height: 1.3; font-weight: 700; margin-bottom: 10px; }
#eventCard .bar { height: 7px; background: #35203f22; margin-top: 10px; } #eventCard .bar i { background: #ff5a7a; }
#eventButtons { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 8px; }
#eventButtons button { min-height: 58px; border-radius: 15px; background: #ff8f5a; font-weight: 700; font-size: 16px; } #eventButtons button.mine { background: #5ae0b0; }
.sheet { position: fixed; z-index: 2; left: 50%; transform: translateX(-50%); top: 104px; bottom: max(8px, env(safe-area-inset-bottom)); width: min(620px, calc(100vw - 16px)); background: #281c4cf7; border-radius: 24px; padding: 14px; overflow: auto; touch-action: pan-y; }
.sheet h2 { font-size: 20px; margin-bottom: 4px; } .sheet h3 { font-size: 15px; margin: 13px 0 7px; } .sheet p { font-size: 14px; line-height: 1.4; }
.card { display: grid; grid-template-columns: 40px 1fr auto; gap: 10px; align-items: center; width: 100%; min-height: 58px; padding: 7px 12px; margin-bottom: 6px; border-radius: 15px; background: #43327a; text-align: left; font-size: 15px; }
.card > span:first-child { font-size: 27px; text-align: center; } .card small { display: block; font-size: 13px; line-height: 1.25; } .card b { font-size: 17px; white-space: nowrap; }
.card:disabled { opacity: .5; cursor: default; } .card.mine { box-shadow: inset 0 0 0 3px #5ae0b0; } .card.danger { background: #7a2f55; }
#readyButton { position: sticky; bottom: 0; width: 100%; height: 56px; border-radius: 17px; background: #ff8f5a; color: #35101a; font-weight: 800; font-size: 18px; margin-top: 8px; box-shadow: 0 0 0 8px #281c4c; } #readyButton.mine { background: #5ae0b0; }
@media (max-height: 560px) { #top { left: 150px; right: 150px; top: 12px; transform: none; width: auto; } .sheet { top: 62px; } #eventCard { top: 60px; } #tabs button { height: 52px; } }`,
  extra: `<div id="game" hidden>
  <div id="purse"><span id="scrap" class="big"></span><span id="legText"></span></div>
  <div id="top"><div class="bars"><div id="hull" class="bar"><i></i><span></span></div><div id="heat" class="bar"><i></i><span></span></div></div><div id="way" class="bar"><i></i></div></div>
  <div id="tabs"></div>
  <div id="eventCard" hidden><p></p><div id="eventButtons"></div><div class="bar"><i></i></div></div>
  <div id="dock" class="sheet" hidden></div>
</div>`,
});
