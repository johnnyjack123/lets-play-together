import { gamePage } from './shell.js';

/** Page of the dungeon crawler. */
export const cryptPage = gamePage({
  title: 'KELLERKINDER',
  script: '/keller.js',
  accent: '#b78bff',
  shadow: '#4b2a9c',
  tag: 'Je tiefer der Keller, desto komischer die Untermieter.',
  button: 'Licht an und runter',
  help: 'Links Daumen = laufen, Angriffe gehen von allein. Rechts: Fähigkeit und Rolle<br>PC: WASD, Leertaste = Rolle, 1 bis 4 = Fähigkeiten (1 auch mit E oder Klick), F G H = Karte oder Ware, R = neu mischen, T = Statistik',
  css: `:root { --night: #0d0a16; --card: rgba(26, 19, 44, .9); }
h1 { font-size: clamp(32px, 9.2vw, 96px); }
#go { color: #170a33; }
#scores { display: none; }
#banner { top: 23% !important; } #banner .head { font-size: clamp(20px, 5.4vw, 40px) !important; } #banner .sub { font-size: clamp(13px, 3.4vw, 18px) !important; max-width: 86vw; margin-inline: auto; }
#feed { top: 208px; }
#purse { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 12px; pointer-events: none; }
#floor { font-size: 21px; } #gold { font-size: 15px; } #level { font-size: 13px; }
#xp { width: 130px; height: 8px; margin-top: 4px; border-radius: 4px; background: #0009; overflow: hidden; } #xp i { display: block; height: 100%; background: #b78bff; transform-origin: 0 50%; }
#goal { font-size: 13px; font-weight: 700; color: #ffe08a; margin-top: 5px; text-shadow: 0 1px 3px #000; }
#build { position: fixed; left: max(10px, env(safe-area-inset-left)); bottom: max(26px, env(safe-area-inset-bottom)); width: min(38vw, 330px); font-size: 14px; line-height: 1.35; pointer-events: none; opacity: .85; text-shadow: 0 1px 3px #000; }
#party { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 114px; display: grid; gap: 5px; pointer-events: none; }
.mate { font-size: 12px; width: 104px; } .mate div { height: 8px; border-radius: 4px; background: #0009; overflow: hidden; } .mate i { display: block; height: 100%; transform-origin: 0 50%; } .mate.down { color: #ff8080; }
#statsButton { position: fixed; right: calc(max(14px, env(safe-area-inset-right)) + 126px); top: 62px; } .awards p { margin-top: 2px !important; }
#map { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 62px; width: 118px; pointer-events: none; }
#controls { position: fixed; right: max(18px, env(safe-area-inset-right)); bottom: max(22px, env(safe-area-inset-bottom)); display: flex; align-items: flex-end; gap: 12px; }
.pad { position: relative; overflow: hidden; border-radius: 50%; background: #4b2a9cdd; font-size: 13px; font-weight: 700; touch-action: none; }
.pad b { display: block; font-size: 28px; line-height: 1.15; } .pad i { position: absolute; inset: 0; background: #000a; transform-origin: 50% 100%; } .pad.ok { box-shadow: 0 0 0 3px #d9c2ff; }
#skill { width: 98px; height: 98px; } #dash { width: 74px; height: 74px; background: #23607add; }
#extras { position: fixed; right: max(18px, env(safe-area-inset-right)); bottom: calc(max(22px, env(safe-area-inset-bottom)) + 108px); display: flex; gap: 9px; } #controls[hidden] ~ #extras { display: none; }
#extras .pad { width: 58px; height: 58px; } #extras .pad b { font-size: 25px; }
#offer { position: fixed; left: 50%; transform: translateX(-50%); bottom: 150px; width: min(520px, calc(100vw - 16px)); text-align: center; pointer-events: none; }
#offer p { font-size: 14px; font-weight: 700; margin-bottom: 6px; text-shadow: 0 1px 4px #000; }
#offerCards { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 7px; }
#offerCards button { pointer-events: auto; border-radius: 16px; background: #f3e9ff; color: #24143f; padding: 8px 5px; min-height: 104px; min-width: 0; overflow-wrap: anywhere; hyphens: auto; font-size: 14px; font-weight: 700; line-height: 1.15; }
@media (max-width: 480px) { #offerCards button:nth-last-child(n+4), #offerCards button:nth-last-child(n+4) ~ button { font-size: 12px; padding: 8px 3px; } }
#offerCards button.rare { background: #cfe4ff; box-shadow: 0 0 0 3px #4a9aff, 0 0 22px #4a9aff88; }
#offerCards button.epic { background: #ffe9b0; box-shadow: 0 0 0 3px #ffb020, 0 0 30px #ffb020cc; }
#offerCards button:disabled { opacity: .55; }
#offerCards em { display: block; font-style: normal; font-size: 12px; margin-top: 4px; color: #5a3aa8; } #offerCards .rare em { color: #1a5ac0; } #offerCards .epic em { color: #9a5a00; }
#reroll { pointer-events: auto; margin-top: 8px; padding: 9px 16px; border-radius: 14px; background: #35265f; font-size: 14px; font-weight: 700; }
#offerCards b { display: block; font-size: 27px; } #offerCards small { display: block; font-weight: 400; font-size: 12px; margin-top: 3px; }
#camp { position: fixed; z-index: 2; left: 50%; transform: translateX(-50%); top: 64px; bottom: 8px; width: min(640px, calc(100vw - 16px)); background: #1a1330f7; border-radius: 24px; padding: 14px; overflow: auto; touch-action: pan-y; }
#camp h2 { font-size: 21px; } #camp h3 { font-size: 15px; margin: 13px 0 7px; } #camp p { font-size: 14px; line-height: 1.4; margin-top: 4px; }
#camp .shelf .have { opacity: 1; box-shadow: inset 0 0 0 2px #5ae0b0; }
#fresh, #camp .wide { width: 100%; margin-top: 10px; } #camp .wide { min-height: 46px; }
#classes { display: grid; grid-template-columns: 1fr 1fr; gap: 7px; }
#camp button { border-radius: 15px; background: #35265f; text-align: left; padding: 9px 12px; font-size: 13px; line-height: 1.3; min-height: 62px; }
#classes button:disabled { opacity: .4; cursor: default; }
#camp button strong { font-size: 16px; display: block; } #camp button.mine { box-shadow: inset 0 0 0 3px #b78bff; }
#shop button, .shelf button { width: 100%; display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 8px; min-height: 54px; margin-bottom: 6px; } #shop span, .shelf span { font-size: 23px; } #shop b, .shelf b { font-size: 16px; } #shop button:disabled, .shelf button:disabled { opacity: .5; cursor: default; }
#camp #ready { position: sticky; bottom: 0; width: 100%; text-align: center; background: #b78bff; color: #170a33; font-size: 18px; font-weight: 800; box-shadow: 0 0 0 8px #1a1330; } #camp #ready.mine { background: #5ae0b0; }
@media (hover: hover) and (pointer: fine) { [data-key]::after { content: attr(data-key); display: table; margin: 4px auto 0; padding: 1px 7px; border-radius: 6px; background: #fff; color: #24143f; font-size: 12px; font-weight: 800; box-shadow: 0 2px 0 #0006; }
  #reroll[data-key]::after { display: inline-block; margin: 0 0 0 8px; } #skill { width: 116px; height: 116px; } #dash { width: 102px; height: 102px; } #extras { bottom: 150px; } #extras .pad { width: 72px; height: 72px; } }
@media (max-width: 760px) and (min-height: 561px) { #extras:not(:empty) ~ #offer { bottom: 204px; } }
@media (max-height: 560px) { #offer { bottom: 10px; width: 52vw; } #extras:not(:empty) ~ #offer { left: 10px; transform: none; width: calc(100vw - 250px); } #offerCards button { min-height: 84px; } #party { top: 108px; } #build { bottom: 22px; width: 24vw; } #camp { top: 56px; } }`,
  extra: `<div id="game" hidden>
  <div id="purse"><div id="floor" class="big"></div><div id="gold"></div><div id="level"></div><div id="goal"></div><div id="xp"><i></i></div></div>
  <div id="party"></div><canvas id="map"></canvas>
  <div id="controls"><button id="dash" class="pad" data-key="Leertaste"><b>💨</b>Rolle<i></i></button><button id="skill" class="pad" data-key="1"><b></b><span></span><i></i></button></div>
  <div id="extras"></div>
  <div id="offer" hidden><p id="offerTitle"></p><div id="offerCards"></div><button id="reroll" data-key="R" hidden></button></div>
  <div id="build"></div>
  <div id="camp" hidden></div>
</div>`,
});
