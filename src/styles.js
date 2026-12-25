/** Style sheet shared by all games. */
export const styles = `:root { --theme: #ff3d8b; --ink: #fff6e9; --night: #0b0820; --card: rgba(17, 11, 42, .82); }
* { box-sizing: border-box; margin: 0; }
html, body { height: 100%; overflow: hidden; background: var(--night); color: var(--ink);
  font-family: Bahnschrift, 'Avenir Next', 'Segoe UI', Roboto, sans-serif;
  touch-action: none; user-select: none; -webkit-user-select: none; -webkit-touch-callout: none; }
canvas#stage { position: fixed; inset: 0; width: 100%; height: 100%; display: block; }
.big { font-family: 'Arial Black', 'Avenir Next Heavy', Roboto, sans-serif; font-weight: 900; }
[hidden] { display: none !important; }
button { font: inherit; color: inherit; cursor: pointer; border: 0; }
button:focus-visible, input:focus-visible { outline: 3px solid #fff; outline-offset: 3px; }

#scores { position: fixed; left: max(14px, env(safe-area-inset-left)); top: 14px; list-style: none; padding: 0;
  display: grid; gap: 4px; pointer-events: none; font-size: 15px; }
#scores li { display: flex; align-items: center; gap: 8px; padding: 4px 11px 4px 6px; border-radius: 99px;
  background: var(--card); width: max-content; }
#scores li.me { box-shadow: 0 0 0 2px #fff; }
#scores i { width: 15px; height: 15px; border-radius: 50%; flex: none; }
#scores b { font-variant-numeric: tabular-nums; }
#scores .goal { background: none; opacity: .7; font-size: 13px; padding: 2px 6px; }

#tools { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 14px; display: flex; gap: 8px; }
.tool { background: var(--card); border-radius: 99px; padding: 0 15px; height: 40px; font-size: 14px; }
a.tool { color: inherit; text-decoration: none; display: grid; place-items: center; }
.tool:hover { background: #33245f; }
#ping { position: fixed; left: max(8px, env(safe-area-inset-left)); bottom: 4px; font-size: 11px; opacity: .55; pointer-events: none; }
#feed { position: fixed; right: max(14px, env(safe-area-inset-right)); top: 64px; display: grid; gap: 5px; justify-items: end;
  pointer-events: none; font-size: 14px; max-width: 42vw; text-align: right; }
#feed div { background: var(--card); padding: 5px 12px; border-radius: 12px; animation: slide .25s ease-out; }
@keyframes slide { from { transform: translateX(40px); opacity: 0; } }

#banner { position: fixed; left: 0; right: 0; top: 13%; text-align: center; pointer-events: none; padding: 0 16px;
  text-shadow: 0 3px 0 #0b0820, 0 0 30px #0b0820; }
#banner .head { font-size: clamp(28px, 6.4vmin, 66px); line-height: 1.05; color: var(--theme); }
#banner .sub { font-size: clamp(16px, 2.9vmin, 27px); margin-top: 8px; }
#banner.pop .head { animation: pop .4s cubic-bezier(.2, 1.9, .4, 1); }
@keyframes pop { from { transform: scale(.4) rotate(-5deg); opacity: 0; } }
#count { position: fixed; inset: 0; display: grid; place-items: center; pointer-events: none;
  font-size: 30vmin; text-shadow: 0 1vmin 0 #0b0820; }
#count.go { font-size: 17vmin; }
#count.pop span { animation: pop .3s cubic-bezier(.2, 1.9, .4, 1); }
#hint { position: fixed; left: 50%; transform: translateX(-50%); bottom: 74px; background: var(--card); border-radius: 99px;
  padding: 8px 18px; font-size: 15px; pointer-events: none; text-align: center; max-width: 90vw; }
#emotes { position: fixed; left: 50%; bottom: max(14px, env(safe-area-inset-bottom)); transform: translateX(-50%); display: flex; gap: 8px; }
#emotes button { background: var(--card); border-radius: 14px; height: 44px; padding: 0 14px; font-size: 14px; white-space: nowrap; }
#emotes button:hover { background: #33245f; }

.overlay { position: fixed; inset: 0; display: grid; place-items: center; overflow: auto; padding: 18px;
  background: radial-gradient(circle at 50% 45%, rgba(11, 8, 32, .35), rgba(11, 8, 32, .9)); touch-action: auto; }
.panel { text-align: center; width: min(860px, 100%); }
h1 { font-size: clamp(38px, 10.5vw, 112px); line-height: .95; letter-spacing: -.045em; color: var(--ink);
  text-shadow: 0 .045em 0 #ff3d8b, 0 .09em 0 #8b2bd6, 0 .13em .3em rgba(255, 61, 139, .55); transform: rotate(-3deg); }
.tag { font-size: clamp(16px, 2.4vw, 22px); margin: 30px 0 24px; }
.links { display: flex; gap: 6px 18px; justify-content: center; flex-wrap: wrap; margin-top: 14px; } .links a { color: #fff; font-size: 15px; padding: 6px; }
#lobby { font-weight: 700; font-size: 16px; color: #ffe08a; margin-bottom: 14px; } #lobby:empty { display: none; }
#go:disabled { opacity: .4; }
#joinForm { display: flex; gap: 10px; justify-content: center; flex-wrap: wrap; }
#name { font: inherit; font-size: 20px; width: 230px; height: 58px; padding: 0 20px; border-radius: 16px; border: 2px solid #6a4bb8;
  background: #150e33; color: #fff; text-align: center; user-select: text; -webkit-user-select: text; }
#go { height: 58px; padding: 0 28px; border-radius: 16px; background: #ff3d8b; color: #1a0416; font-size: 20px; font-weight: 700;
  box-shadow: 0 5px 0 #96134b; }
#go:hover { filter: brightness(1.1); }
#go:active { transform: translateY(4px); box-shadow: 0 1px 0 #96134b; }
.info { display: flex; gap: 26px; justify-content: center; align-items: center; margin-top: 32px; text-align: left; }
#qr { width: 132px; height: 132px; border-radius: 12px; background: #fff; image-rendering: pixelated; flex: none; }
.info p { line-height: 1.55; font-size: 15px; }
#url { font-size: 18px; color: #7cf5e4; user-select: text; -webkit-user-select: text; }
#status { min-height: 24px; margin-top: 14px; color: #ffcf4a; }

#podium .panel { background: var(--card); border-radius: 26px; padding: 26px; width: min(560px, 100%); }
#podium h2 { font-size: clamp(26px, 6vw, 46px); line-height: 1.05; }
#ranking { list-style: none; padding: 0; margin: 18px 0; display: grid; gap: 6px; }
#ranking li { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 12px; background: rgba(255, 255, 255, .07); font-size: 17px; }
#ranking li:first-child { font-size: 22px; background: rgba(255, 207, 74, .2); }
#ranking i { width: 18px; height: 18px; border-radius: 50%; }
#ranking b { margin-left: auto; }
#awards { display: grid; gap: 5px; font-size: 15px; }

@media (max-height: 560px) {
  .tag { margin: 16px 0 12px; }
  .info { margin-top: 12px; }
  #qr { display: none; }
  h1 { font-size: 52px; }
  #banner { top: 5%; }
  #hint { bottom: 66px; }
  #podium .panel { padding: 14px; }
}
@media (max-width: 620px) {
  #scores { font-size: 13px; }
  #feed { font-size: 12px; }
  #banner { top: 190px; }
  .info { flex-direction: column; text-align: center; gap: 14px; }
  #emotes button { padding: 0 10px; font-size: 13px; }
  .tool { padding: 0 12px; font-size: 13px; }
}
@media (pointer: coarse) { #qr { display: none; } #emotes { display: none; } .out #emotes { display: flex; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }
`;
