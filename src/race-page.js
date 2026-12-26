import { gamePage } from './shell.js';

/** Page of the racing game. */
export const racePage = gamePage({
  title: 'SCHRÄGLAGE',
  script: '/rennen.js',
  accent: '#ff7a2f',
  shadow: '#9c2f10',
  tag: 'Autorennen, bei dem dein Handy das Lenkrad ist.',
  button: 'Losfahren',
  help: 'Gas gibt das Auto selbst. Handy: kippen = lenken, rechts tippen = Item, links halten und lenken = Drift<br>PC: A/D oder Pfeile = lenken, Umschalt halten und lenken = Drift, Leertaste = Item, S = Bremse<br>Drift loslassen = Turbo. Je länger, desto stärker: blau, orange, pink',
  css: `:root { --night: #150a22; --card: rgba(26, 13, 40, .8); }
body { background: transparent; }
#world { position: fixed; inset: 0; width: 100%; height: 100%; z-index: -1; }
#name { background: #2a1436; border-color: #a8552f; }
#go { color: #2b0d02; }
.overlay { background: radial-gradient(circle at 50% 45%, rgba(21, 10, 34, .35), rgba(21, 10, 34, .9)); }
.tool:hover { background: #57284f; }
#gyro { margin: 18px auto 0; max-width: 520px; padding: 14px 18px; border-radius: 16px; background: var(--card); font-size: 15px; line-height: 1.45; }
#gyro a { display: block; margin-bottom: 8px; padding: 14px; border-radius: 12px; background: #2fe6d0; color: #04231f; font-size: 18px; font-weight: 700; text-decoration: none; }
#race { position: fixed; top: 10px; left: 50%; transform: translateX(-50%); text-align: center; pointer-events: none; padding: 4px 16px 8px; border-radius: 18px; background: var(--card); }
#place { font-size: clamp(38px, 9vmin, 68px); line-height: 1; }
#lap { font-size: 16px; }
.pad { position: fixed; bottom: max(18px, env(safe-area-inset-bottom)); width: 92px; height: 92px; border-radius: 50%; background: var(--card);
  border: 4px solid rgba(255, 255, 255, .3); display: grid; place-items: center; font-size: 14px; touch-action: none; }
#itemButton { right: max(20px, env(safe-area-inset-right)); }
#itemButton.full { border-color: var(--item); background: #150a22; animation: pop .3s cubic-bezier(.2, 1.9, .4, 1); box-shadow: 0 0 26px var(--item); }
#itemButton svg { width: 52px; height: 52px; fill: none; stroke: #fff; stroke-width: 2.2; stroke-linecap: round; stroke-linejoin: round; }
#brakeButton { left: max(20px, env(safe-area-inset-left)); }
.thumb #brakeButton { left: auto; right: calc(max(20px, env(safe-area-inset-right)) + 108px); width: 84px; height: 84px; }
#hint { bottom: 92px; }
#banner { top: 24%; }
@media (max-width: 620px) { #race { top: 62px; } #banner { top: 200px; } }
@media (max-height: 560px) { #banner { top: 23%; } h1 { font-size: 46px; } #gyro { margin-top: 10px; padding: 10px; } #gyro a { padding: 10px; } .overlay { place-items: start center; } }`,
  extra: `<canvas id="world"></canvas>
<div id="race" hidden><div id="place" class="big"></div><div id="lap"></div></div>
<button id="brakeButton" class="pad" hidden>Drift</button>
<button id="itemButton" class="pad" hidden aria-label="Item benutzen"></button>`,
});
