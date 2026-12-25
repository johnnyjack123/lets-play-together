import { gamePage } from './shell.js';

/** Page of the snake game. */
export const snakePage = gamePage({
  title: 'SCHLANGENGRUBE',
  script: '/snake.js',
  accent: '#8df04a',
  shadow: '#2f7a1c',
  tag: 'Friss dich fett und lass die anderen in dich reinkrachen.',
  button: 'Ab in die Grube',
  help: 'Handy: Daumen ziehen = lenken, weit ziehen oder zweiter Finger = Turbo<br>PC: Maus oder WASD = lenken, Leertaste oder Klick = Turbo',
  css: `:root { --night: #03130f; --card: rgba(4, 28, 23, .84); }
#name { background: #06231f; border-color: #3f8a3a; }
#go { color: #0a2305; }
h1 { font-size: clamp(30px, 8.6vw, 92px); }
#banner { text-shadow: 0 3px 0 #03130f, 0 0 30px #03130f; }
.tool:hover { background: #14503f; }
.overlay { background: radial-gradient(circle at 50% 45%, rgba(3, 19, 15, .4), rgba(3, 19, 15, .92)); }
#timer { position: fixed; top: 14px; left: 50%; transform: translateX(-50%); font-size: 30px; pointer-events: none; text-shadow: 0 2px 0 #03130f; }
#timer.hot { color: #ff5454; }
#hint { bottom: 34px; }
@media (max-width: 620px) { #timer { top: 62px; font-size: 24px; } #banner { top: 200px; } }`,
  extra: '<div id="timer" class="big"></div>',
});
