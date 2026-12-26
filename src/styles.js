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
.info p { line-height: 1.55; font-size: 15px; }
#status { min-height: 24px; margin-top: 14px; color: #ffcf4a; }

#podium .panel { background: var(--card); border-radius: 26px; padding: 26px; width: min(560px, 100%); }
#podium h2 { font-size: clamp(26px, 6vw, 46px); line-height: 1.05; }
#ranking { list-style: none; padding: 0; margin: 18px 0; display: grid; gap: 6px; }
#ranking li { display: flex; align-items: center; gap: 12px; padding: 8px 14px; border-radius: 12px; background: rgba(255, 255, 255, .07); font-size: 17px; }
#ranking li:first-child { font-size: 22px; background: rgba(255, 207, 74, .2); }
#ranking i { width: 18px; height: 18px; border-radius: 50%; }
#ranking b { margin-left: auto; } #ranking span { text-align: left; } #ranking small { display: block; font-size: 13px; opacity: .8; }
#awards { display: grid; gap: 5px; font-size: 15px; }

@media (max-height: 560px) {
  .tag { margin: 16px 0 12px; }
  .info { margin-top: 12px; }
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
@media (pointer: coarse) { #emotes { display: none; } .out #emotes { display: flex; } }
@media (prefers-reduced-motion: reduce) { * { animation: none !important; } }

.nav { position: sticky; top: 0; z-index: 5; display: flex; justify-content: center; gap: 4px; padding: max(8px, env(safe-area-inset-top)) 8px 8px; background: #0b0820e6; }
.nav a { color: #d9d3f5; text-decoration: none; font-weight: 700; font-size: 15px; padding: 11px 13px; border-radius: 12px; }
.nav a { position: relative; } @media (max-width: 460px) { .nav { gap: 1px; } .nav a { font-size: 14px; padding: 11px 9px; } }
.nav a:hover { background: #2b2158; } .nav a[aria-current] { background: #7b6cff; color: #fff; }
.nav b { position: absolute; top: 0; right: -4px; }
.nav b, .links b { display: inline-block; min-width: 20px; margin-left: 6px; padding: 1px 6px; border-radius: 99px; background: #ff3d8b; color: #fff; font-size: 13px; text-align: center; }

.button { text-decoration: none; display: inline-block; }
.friends { position: fixed; z-index: 20; top: 0; right: 0; bottom: 0; width: min(400px, 100%); overflow: auto; padding: max(14px, env(safe-area-inset-top)) 14px 30px; background: #0f0a26; box-shadow: -18px 0 50px #000a; text-align: left; touch-action: pan-y; }
.friends header { margin-bottom: 14px; display: flex; justify-content: space-between; align-items: center; } .friends h2 { margin: 0; font-size: 24px; } .friends h3 { font-size: 14px; color: #c3bde6; margin: 20px 0 8px; }
.friends .new { box-shadow: inset 4px 0 0 #ff3d8b; }
.friends p { font-size: 14px; line-height: 1.45; margin: 10px 0; color: #d9d3f5; } .friends .message { min-height: 20px; margin: 10px 0; color: #ffcf4a; font-weight: 700; font-size: 15px; }
.friends input { width: 100%; font: inherit; font-size: 17px; padding: 12px 14px; margin-bottom: 10px; border-radius: 14px; border: 2px solid #7b6cff; background: #150e33; color: #fff; user-select: text; -webkit-user-select: text; }
.row { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; background: #1a1240; border-radius: 16px; padding: 11px 14px; margin-bottom: 8px; text-align: left; }
.row > div { flex: 1 1 120px; min-width: 0; overflow-wrap: anywhere; line-height: 1.35; } .row small { display: block; font-size: 14px; color: #c3bde6; }
.row button, .row .button, .friends button, .friends .button { padding: 9px 12px; font-size: 14px; font-weight: 800; border-radius: 12px; background: #7b6cff; color: #fff; }
.row button.second, .row .button.second, .friends button.second { background: #2b2158; }
.face { position: relative; flex: none; width: 38px; height: 38px; border-radius: 12px; display: grid; place-items: center; font-weight: 800; font-size: 18px; color: #fff; }
.face.online::after, .face.game::after, .face.offline::after { content: ''; position: absolute; right: -3px; bottom: -3px; width: 13px; height: 13px; border-radius: 50%; border: 3px solid #1a1240; background: #6a6488; }
.face.online::after { background: #4aa8ff; } .face.game::after { background: #5ae08a; }
.toasts { position: fixed; z-index: 15; left: 50%; transform: translateX(-50%); top: 62px; width: min(420px, calc(100vw - 20px)); } .toast { background: #2b2158; box-shadow: 0 10px 30px #000a; }
.toast .second { background: #150e33; }
.chat { display: flex; flex-direction: column; gap: 8px; background: #0f0a26; border-radius: 18px; padding: 12px; text-align: left; touch-action: pan-y; }
.chat.over { position: fixed; z-index: 18; left: max(10px, env(safe-area-inset-left)); bottom: 10px; width: min(370px, calc(100vw - 20px)); max-height: calc(100dvh - 76px); overflow: auto; box-shadow: 0 12px 40px #000c; }
.chat .log { min-height: 44px; height: 190px; flex: 0 1 auto; overflow: auto; overscroll-behavior: contain; font-size: 15px; line-height: 1.4; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
.chat.over .log { height: auto; max-height: 190px; } .chat .log p, .says p { margin: 0 0 4px; font-size: 15px; line-height: 1.4; } .chat .log .none { color: #c3bde6; }
.chat .quick { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.chat .quick button { background: #2b2158; color: #fff; border-radius: 12px; padding: 0 4px; min-height: 42px; font-size: 13px; font-weight: 700; line-height: 1.15; }
.chat .quick button:hover { background: #3b2f74; }
.chat form { display: flex; gap: 6px; margin: 0; } .chat input { flex: 1; min-width: 0; width: 0; margin: 0; font: inherit; font-size: 16px; padding: 10px 12px; border-radius: 12px; border: 2px solid #7b6cff; background: #150e33; color: #fff; user-select: text; -webkit-user-select: text; }
.chat form button { padding: 0 14px; font-size: 14px; font-weight: 800; border-radius: 12px; background: #7b6cff; color: #fff; }
.chat .message { min-height: 0; margin: 0; font-size: 14px; color: #ffcf4a; } .chat .message:empty { display: none; }
@media (hover: hover) { .chat.over .quick button::before { content: attr(data-quick) ' '; color: #b9b0ff; } }
@media (max-height: 480px) { .chat .log, .chat.over .log { height: 60px; } }
@media (max-width: 460px) { #tools { gap: 5px; } .tool { padding: 0 9px; } }
.chatTabs { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; } .chatTabs button { min-height: 38px; border-radius: 11px; background: #1a1240; color: #d9d3f5; font-size: 14px; font-weight: 700; padding: 0 4px; } .chatTabs button[aria-pressed=true] { background: #7b6cff; color: #fff; }
.chat form.idea { display: grid; gap: 8px; } .idea p { margin: 0; font-size: 14px; color: #d9d3f5; } .idea button { min-height: 44px; } .chat form[hidden] { display: none; }
.idea textarea { font: inherit; font-size: 16px; padding: 10px 12px; border-radius: 12px; border: 2px solid #7b6cff; background: #150e33; color: #fff; resize: none; user-select: text; -webkit-user-select: text; }
.says { position: fixed; z-index: 14; left: max(12px, env(safe-area-inset-left)); bottom: 24px; max-width: min(330px, 60vw); pointer-events: none; }
.says p { width: fit-content; max-width: 100%; color: #fff; font-size: 14px; margin: 0 0 3px; padding: 2px 9px; border-radius: 11px; opacity: .75; text-shadow: 0 1px 3px #000, 0 0 5px #000; overflow: hidden; overflow-wrap: anywhere; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
.says .fresh { opacity: 1; background: #0f0a26e6; text-shadow: none; padding: 5px 11px; animation: rise .2s ease-out; } .says.quiet p:not(.fresh) { display: none; }
@media (max-width: 620px), (max-height: 520px) { .says p { font-size: 13px; } .says p:nth-last-child(n+4) { display: none; } }
@keyframes rise { from { transform: translateY(12px); opacity: 0; } }
.stats { z-index: 6; } .stats .panel { background: #1a1330; border-radius: 24px; padding: 16px; width: min(560px, 100%); max-height: 100%; overflow: auto; touch-action: pan-y; }
.stats h2 { font-size: 21px; margin-bottom: 10px; } .stats .panel > p, .statRows > p { padding: 16px 0; }
.statTabs { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; gap: 6px; margin-bottom: 8px; }
.stats button { min-height: 44px; border-radius: 13px; background: #35265f; font-size: 14px; font-weight: 700; padding: 0 4px; } .stats button[aria-pressed=true] { background: var(--theme); color: #170a33; }
.stats .statClose { position: sticky; bottom: 0; width: 100%; font-size: 16px; box-shadow: 0 0 0 8px #1a1330; }
.stats .stat { text-align: left; background: #281c4c; border-radius: 16px; padding: 10px 14px; margin-bottom: 8px; } .stats .away { opacity: .6; }
.stats .stat header { display: flex; justify-content: space-between; gap: 10px; font-size: 16px; font-weight: 700; } .stats .stat p { font-size: 14px; line-height: 1.45; }
.statBar { height: 11px; margin: 6px 0; border-radius: 6px; background: #0007; overflow: hidden; } .statBar i { display: block; height: 100%; }
#chatButton { position: relative; } #chatButton b { position: absolute; top: -5px; right: -5px; min-width: 19px; padding: 1px 5px; border-radius: 99px; background: #ff3d8b; font-size: 12px; }
`;
