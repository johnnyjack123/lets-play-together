import { gamePage } from './shell.js';

/** Page of the dungeon crawler. */
export const cryptPage = gamePage({
  title: 'KELLERKINDER',
  script: '/keller.js',
  accent: '#b78bff',
  shadow: '#4b2a9c',
  tag: 'Je tiefer der Keller, desto komischer die Untermieter.',
  button: 'Licht an und runter',
  help: 'Links Daumen = laufen, Angriffe gehen von allein. Rechts: Fähigkeit und Rolle<br>PC: WASD, Leertaste = Rolle, E oder Klick = Fähigkeit, 1 bis 4 = Karte',
  css: `:root { --night: #0d0a16; --card: rgba(26, 19, 44, .9); }
h1 { font-size: clamp(32px, 9.2vw, 96px); }
#go { color: #170a33; }
#scores { display: none; }
#banner { top: 25% !important; }
#feed { top: 208px; }
#purse { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 12px; pointer-events: none; }
#floor { font-size: 21px; } #gold { font-size: 15px; } #level { font-size: 13px; }
#xp { width: 130px; height: 8px; margin-top: 4px; border-radius: 4px; background: #0009; overflow: hidden; } #xp i { display: block; height: 100%; background: #b78bff; transform-origin: 0 50%; }
#party { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 92px; display: grid; gap: 5px; pointer-events: none; }
.mate { font-size: 12px; width: 104px; } .mate div { height: 8px; border-radius: 4px; background: #0009; overflow: hidden; } .mate i { display: block; height: 100%; transform-origin: 0 50%; } .mate.down { color: #ff8080; }
#map { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 62px; width: 118px; pointer-events: none; }
#controls { position: fixed; right: max(18px, env(safe-area-inset-right)); bottom: max(22px, env(safe-area-inset-bottom)); display: flex; align-items: flex-end; gap: 12px; }
.pad { position: relative; overflow: hidden; border-radius: 50%; background: #4b2a9cdd; font-size: 13px; font-weight: 700; touch-action: none; }
.pad b { display: block; font-size: 28px; line-height: 1.15; } .pad i { position: absolute; inset: 0; background: #000a; transform-origin: 50% 100%; } .pad.ok { box-shadow: 0 0 0 3px #d9c2ff; }
#skill { width: 98px; height: 98px; } #dash { width: 74px; height: 74px; background: #23607add; }
#offer { position: fixed; left: 50%; transform: translateX(-50%); bottom: 150px; width: min(520px, calc(100vw - 16px)); text-align: center; pointer-events: none; }
#offer p { font-size: 14px; font-weight: 700; margin-bottom: 6px; text-shadow: 0 1px 4px #000; }
#offerCards { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 7px; }
#offerCards button { pointer-events: auto; border-radius: 16px; background: #f3e9ff; color: #24143f; padding: 8px 5px; min-height: 104px; font-size: 14px; font-weight: 700; line-height: 1.15; }
#offerCards b { display: block; font-size: 27px; } #offerCards small { display: block; font-weight: 400; font-size: 12px; margin-top: 3px; }
#camp { position: fixed; z-index: 2; left: 50%; transform: translateX(-50%); top: 64px; bottom: 8px; width: min(640px, calc(100vw - 16px)); background: #1a1330f7; border-radius: 24px; padding: 14px; overflow: auto; touch-action: pan-y; }
#camp h2 { font-size: 21px; } #camp h3 { font-size: 15px; margin: 13px 0 7px; } #camp p { font-size: 14px; line-height: 1.4; margin-top: 4px; }
#fresh { width: 100%; margin-top: 10px; }
#classes { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
#camp button { border-radius: 15px; background: #35265f; text-align: left; padding: 9px 12px; font-size: 13px; line-height: 1.3; min-height: 62px; }
#camp button strong { font-size: 16px; display: block; } #camp button.mine { box-shadow: inset 0 0 0 3px #b78bff; }
#shop button { width: 100%; display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 8px; min-height: 54px; margin-bottom: 6px; } #shop span { font-size: 23px; } #shop b { font-size: 16px; } #shop button:disabled { opacity: .5; cursor: default; }
#camp #ready { position: sticky; bottom: 0; width: 100%; text-align: center; background: #b78bff; color: #170a33; font-size: 18px; font-weight: 800; box-shadow: 0 0 0 8px #1a1330; } #camp #ready.mine { background: #5ae0b0; }
@media (max-height: 560px) { #offer { bottom: 10px; width: 52vw; } #offerCards button { min-height: 84px; } #party { top: 88px; } #camp { top: 56px; } }`,
  extra: `<div id="game" hidden>
  <div id="purse"><div id="floor" class="big"></div><div id="gold"></div><div id="level"></div><div id="xp"><i></i></div></div>
  <div id="party"></div><canvas id="map"></canvas>
  <div id="controls"><button id="dash" class="pad"><b>💨</b>Rolle<i></i></button><button id="skill" class="pad"><b></b><span></span><i></i></button></div>
  <div id="offer" hidden><p></p><div id="offerCards"></div></div>
  <div id="camp" hidden></div>
</div>`,
});
