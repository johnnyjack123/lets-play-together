import { styles } from './styles.js';

/** Start page that lists all games together with the number of people playing. */
export const menuPage = `<!DOCTYPE html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>Spieleabend</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='15' fill='%23ffcf3a'/%3E%3C/svg%3E">
<style>${styles}
html, body { height: auto; min-height: 100vh; overflow: auto; touch-action: auto; }
body { background: radial-gradient(circle at 15% 0, #3a1650, transparent 55%), radial-gradient(circle at 90% 90%, #123a5a, transparent 55%), #0b0820; background-attachment: fixed; }
main { width: min(1120px, 100%); margin: auto; padding: 34px 18px; }
header { display: flex; justify-content: space-between; align-items: center; gap: 24px; margin-bottom: 28px; }
header h1 { transform: none; font-size: clamp(34px, 8vw, 76px); text-shadow: 0 .06em 0 #7b6cff; }
header p { margin-top: 16px; font-size: 18px; line-height: 1.5; }
.links { justify-content: flex-start; gap: 10px; }
.links a { padding: 11px 18px; border-radius: 14px; background: #7b6cff; color: #fff; font-weight: 800; text-decoration: none; } #friends { background: #2b2158; }
.games { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: 18px; }
.game { display: block; color: inherit; text-decoration: none; border-radius: 24px; overflow: hidden; background: #150e33;
  outline: 3px solid transparent; transition: transform .15s, outline-color .15s; }
.game:hover, .game:focus-visible { transform: translateY(-4px); outline-color: var(--c); }
.game svg { display: block; width: 100%; height: auto; }
.game div { padding: 16px 20px 20px; }
.game h2 { font-size: 27px; color: var(--c); letter-spacing: -.03em; }
.game p { margin: 6px 0 12px; line-height: 1.45; font-size: 16px; }
.live { font-size: 15px; color: #ffcf4a; min-height: 20px; }
@media (max-width: 620px) { header h1 { font-size: 42px; } .game { display: grid; grid-template-columns: 120px 1fr; } .game svg { height: 100%; object-fit: cover; } .game h2 { font-size: 18px; } .game p { font-size: 14px; } .game div { padding: 12px 14px; } }
@media (max-height: 560px) { #qr { display: block; } }
@media (pointer: coarse) { #qr { display: none !important; } }
</style>
</head>
<body>
<main>
<header><div><h1 class="big">Spieleabend</h1><p>Alle ins selbe WLAN, Spiel aussuchen, los.<br><strong id="url"></strong></p><div class="links"><a id="account" href="/konto">Anmelden und Fortschritt sichern</a><a id="friends" href="/freunde">Freunde &amp; Lobbys</a></div></div>
<canvas id="qr" aria-label="QR-Code zu dieser Seite"></canvas></header>
<div class="games">
<a class="game" href="/rausschmiss" style="--c:#ff3d8b">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#1d0f40"/><ellipse cx="150" cy="118" rx="118" ry="56" fill="#7a1d4d"/><ellipse cx="150" cy="106" rx="118" ry="56" fill="#17102e" stroke="#ff3d8b" stroke-width="4"/><ellipse cx="150" cy="106" rx="82" ry="38" fill="none" stroke="#fff2" stroke-width="2"/><ellipse cx="150" cy="106" rx="34" ry="16" fill="#ff3d8b"/><g stroke="#150b26" stroke-width="0"><circle cx="102" cy="84" r="24" fill="#2fe6d0"/><circle cx="100" cy="78" r="8" fill="#fff"/><circle cx="117" cy="78" r="8" fill="#fff"/><circle cx="103" cy="78" r="4"/><circle cx="120" cy="78" r="4"/><circle cx="216" cy="62" r="24" fill="#ffcf3a"/><circle cx="208" cy="56" r="8" fill="#fff"/><circle cx="225" cy="56" r="8" fill="#fff"/><circle cx="208" cy="53" r="3.500"/><circle cx="225" cy="53" r="3.500"/><ellipse cx="216" cy="72" rx="5" ry="6"/></g></svg>
<div><h2 class="big">RAUSSCHMISS</h2><p>Disco-Sumo: Schubs alle von der Platte und wirf mit Tomaten.</p><span class="live" data-room="rausschmiss"></span></div></a>
<a class="game" href="/snake" style="--c:#8df04a">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#06231f"/><g fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M-10 130C50 160 70 60 120 80s40 80 90 50 20-70 30-78" stroke="#1d5b12" stroke-width="32"/><path d="M-10 130C50 160 70 60 120 80s40 80 90 50 20-70 30-78" stroke="#8df04a" stroke-width="25"/><path d="M-10 130C50 160 70 60 120 80s40 80 90 50 20-70 30-78" stroke="#d6ffb0" stroke-width="8" stroke-dasharray="1 24"/></g><circle cx="233" cy="46" r="8" fill="#fff"/><circle cx="250" cy="48" r="8" fill="#fff"/><circle cx="235" cy="43" r="4"/><circle cx="252" cy="45" r="4"/><g><circle cx="265" cy="18" r="6" fill="#ff3d8b"/><circle cx="60" cy="40" r="6" fill="#ffcf3a"/><circle cx="150" cy="30" r="6" fill="#39b0ff"/><circle cx="155" cy="150" r="6" fill="#ff7a2f"/></g></svg>
<div><h2 class="big">SCHLANGENGRUBE</h2><p>Snake gegeneinander, mit einem Daumen. Fressen, wachsen, einwickeln.</p><span class="live" data-room="snake"></span></div></a>
<a class="game" href="/rennen" style="--c:#ff7a2f">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#e0468f"/><rect width="300" height="60" fill="#5a1f7a"/><circle cx="150" cy="78" r="42" fill="#ffcf6a"/><path d="M0 88h300v82H0z" fill="#1c1145"/><path d="M138 88h24l110 82H28z" fill="#2b2547"/><path d="M138 88L28 170H8L134 88zM162 88l110 82h20L166 88z" fill="#2fe6d0"/><path d="M149 92h2l2 14h-6zM146 116h8l3 20h-14z" fill="#fff"/><g transform="rotate(-9 150 128)"><rect x="104" y="138" width="20" height="24" rx="5" fill="#120a1c"/><rect x="176" y="138" width="20" height="24" rx="5" fill="#120a1c"/><circle cx="150" cy="104" r="17" fill="#ffb27a"/><rect x="106" y="116" width="88" height="34" rx="9" fill="#ff7a2f"/><rect x="100" y="106" width="100" height="8" rx="4" fill="#9c2f10"/><rect x="112" y="124" width="18" height="9" rx="3" fill="#ff2b3a"/><rect x="170" y="124" width="18" height="9" rx="3" fill="#ff2b3a"/></g></svg>
<div><h2 class="big">SCHRÄGLAGE</h2><p>3D-Rennen: Handy kippen zum Lenken, mit Raketen und Ölflecken.</p><span class="live" data-room="rennen"></span></div></a>
<a class="game" href="/tiefer" style="--c:#ffb02e">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#2c1a1c"/><path d="M0 0h70l12 40-8 40 10 90H0zM300 0h-70l-12 40 8 40-10 90h84z" fill="#160c10"/><rect x="78" y="104" width="144" height="66" fill="#a8623a"/><path d="M78 104h144v12q-9 14-18 0-9 12-18 0-9 14-18 0-9 12-18 0-9 14-18 0-9 12-18 0-9 14-18 0-9 12-18 0z" fill="#7ed64a"/><path d="M150 124l-12 14 9 10-14 22M147 148l22 12M150 124l20 12" fill="none" stroke="#1a0a10" stroke-width="4"/><circle cx="196" cy="142" r="12" fill="#ffdf4a"/><circle cx="196" cy="142" r="5" fill="#fff"/><rect x="128" y="52" width="44" height="54" rx="21" fill="#5b4351"/><circle cx="141" cy="72" r="5" fill="#fff"/><circle cx="159" cy="72" r="5" fill="#fff"/><circle cx="142" cy="73" r="2.500"/><circle cx="160" cy="73" r="2.500"/><ellipse cx="150" cy="80" rx="6" ry="4" fill="#ff9db5"/><path d="M127 62a23 23 0 0 1 46 0z" fill="#ffb02e"/><rect x="122" y="60" width="56" height="6" rx="3" fill="#ffb02e"/><circle cx="150" cy="50" r="6" fill="#fff8c4"/><path d="M174 92l20-36" stroke="#b97b45" stroke-width="5" stroke-linecap="round"/><path d="M176 48q22-4 32 18" fill="none" stroke="#dfe6ee" stroke-width="6" stroke-linecap="round"/></svg>
<div><h2 class="big">TIEFER</h2><p>Zusammen graben ohne Ende: riesiger Skilltree, Bosse, und euer Spielstand bleibt.</p><span class="live" data-room="tiefer"></span></div></a>
<a class="game" href="/kapelle" style="--c:#39e0c8">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#12062e"/><path d="M40 0l70 130H10zM150 0l60 130H90zM260 0l30 130H190z" fill="#a03aff" opacity=".35"/><rect y="112" width="300" height="58" fill="#0c0a1f"/><rect y="110" width="300" height="4" fill="#39e0c8"/><g fill="#0c0a1f"><rect x="66" y="58" width="44" height="54" rx="20" fill="#ff5a7a"/><rect x="128" y="50" width="44" height="62" rx="20" fill="#ffd84a"/><rect x="190" y="58" width="44" height="54" rx="20" fill="#5ab8ff"/><path d="M71 72h15v10H71zM90 72h15v10H90zM84 74h8v3h-8zM133 65h15v10h-15zM152 65h15v10h-15zM146 67h8v3h-8zM195 72h15v10h-15zM214 72h15v10h-15zM208 74h8v3h-8z"/><ellipse cx="150" cy="87" rx="8" ry="6"/></g><g fill="#2a2160"><circle cx="30" cy="150" r="13"/><circle cx="78" cy="158" r="13"/><circle cx="126" cy="150" r="13"/><circle cx="174" cy="158" r="13"/><circle cx="222" cy="150" r="13"/><circle cx="270" cy="158" r="13"/></g><path d="M248 34v30a9 7 0 1 1-6-6V28l28-7v29a9 7 0 1 1-6-6V30z" fill="#39e0c8"/></svg>
<div><h2 class="big">KRACHKAPELLE</h2><p>Zusammen Musik bauen: Beats, Bass, Rülpser. Das Publikum will den Drop.</p><span class="live" data-room="kapelle"></span></div></a>
<a class="game" href="/hoeher" style="--c:#ff8f5a">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#7a4b9c"/><rect y="80" width="300" height="90" fill="#ff8f7a"/><circle cx="258" cy="36" r="22" fill="#fff2c9"/><circle cx="251" cy="31" r="5" fill="#e8d29a"/><circle cx="264" cy="44" r="6" fill="#e8d29a"/><g fill="#fff4ec" opacity=".6"><circle cx="30" cy="120" r="20"/><circle cx="54" cy="112" r="24"/><circle cx="270" cy="140" r="26"/><circle cx="240" cy="148" r="18"/></g><path d="M78 62a72 36 0 0 1 144 0z" fill="#ff6f61"/><path d="M78 62a72 36 0 0 0 144 0z" fill="#ffd166"/><path d="M112 34q-14 28 0 56h26q-8-28 0-60zM162 30q8 32 0 60h26q14-28 0-56z" fill="#4ecdc4"/><path d="M96 84l8 36M204 84l-8 36M136 98v22M164 98v22" stroke="#4a2f2a" stroke-width="3"/><path d="M92 120h116q-8 28-34 30h-48q-26-2-34-30z" fill="#9a5b3c"/><rect x="88" y="116" width="124" height="7" fill="#c98652"/><circle cx="128" cy="108" r="8" fill="#ff3d8b"/><circle cx="150" cy="108" r="8" fill="#2fe6d0"/><circle cx="172" cy="108" r="8" fill="#ffcf3a"/></svg>
<div><h2 class="big">HÖHER</h2><p>Mit dem Schrott-Luftschiff zum Mond: heizen, angeln, flicken, ballern. Das Geld ist knapp.</p><span class="live" data-room="hoeher"></span></div></a>
<a class="game" href="/keller" style="--c:#b78bff">
<svg viewBox="0 0 300 170" preserveAspectRatio="xMidYMid slice"><rect width="300" height="170" fill="#1a1330"/><rect y="50" width="300" height="120" fill="#4a3a5c"/><path d="M0 50h300v26H0z" fill="#7a5aa0"/><path d="M0 62h300M40 50v12M110 50v12M180 50v12M250 50v12M75 62v14M145 62v14M215 62v14" stroke="#0003" stroke-width="3"/><circle cx="140" cy="118" r="78" fill="#ffcf8a" opacity=".16"/><circle cx="140" cy="118" r="50" fill="#ffcf8a" opacity=".16"/><g><rect x="96" y="96" width="28" height="38" rx="13" fill="#ff3d8b"/><ellipse cx="110" cy="107" rx="11" ry="9" fill="#ffe0c2"/><path d="M96 101a14 14 0 0 1 28 0z" fill="#c8d0e0"/><rect x="122" y="110" width="30" height="6" fill="#e9eef8"/><rect x="142" y="112" width="28" height="38" rx="13" fill="#2fe6d0"/><ellipse cx="156" cy="123" rx="11" ry="9" fill="#ffe0c2"/><path d="M139 117h34l-12-29z" fill="#5a3ad0"/></g><ellipse cx="236" cy="122" rx="32" ry="27" fill="#6fe06a"/><circle cx="224" cy="116" r="8" fill="#fff"/><circle cx="246" cy="116" r="8" fill="#fff"/><circle cx="221" cy="117" r="4"/><circle cx="243" cy="117" r="4"/><circle cx="190" cy="116" r="8" fill="#ff9a4a"/><path d="M190 109l-26 7 26 7z" fill="#ff9a4a"/></svg>
<div><h2 class="big">KELLERKINDER</h2><p>Dungeon Crawler im Team: 4 Klassen, Karten sammeln, Bosse, dauerhafte Upgrades.</p><span class="live" data-room="keller"></span></div></a>
</div>
</main>
<script src="/menu.js"></script>
<script>
async function refresh() {
  try {
    const status = await (await fetch('/status')).json();
    const local = ['localhost', '127.0.0.1'].includes(location.hostname);
    const secondary = local || Number(location.port) === status.httpsPort;
    const url = (secondary && status.urls[0]) || location.origin;
    if (url && document.getElementById('url').textContent !== url) {
      document.getElementById('url').textContent = url;
      const grid = createQr(url);
      const canvas = document.getElementById('qr');
      canvas.width = canvas.height = (grid.length + 8) * 8;
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.fillStyle = '#0b0820';
      grid.forEach((row, y) => row.forEach((dark, x) => dark && g.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8)));
    }
    for (const node of document.querySelectorAll('[data-room]')) {
      const count = status.players[node.dataset.room] || 0;
      node.textContent = count === 0 ? 'Gerade frei' : count === 1 ? '1 Person spielt' : count + ' Leute spielen';
    }
  } catch {
    // Server is restarting; the next attempt follows anyway.
  }
}
fetch('/account').then((response) => response.json()).then(({ name, asked }) => {
  if (asked) {
    document.getElementById('friends').textContent = 'Freunde & Lobbys (' + asked + ' neu)';
  }
  if (name) {
    document.getElementById('account').textContent = 'Angemeldet: ' + name;
  }
}).catch(() => {});
refresh();
setInterval(refresh, 2500);
</script>
</body>
</html>
`;
