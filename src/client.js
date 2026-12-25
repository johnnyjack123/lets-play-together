/**
 * Browser part of the game: networking, input, sound and canvas rendering.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {(text: string) => boolean[][] | null} createQr - QR code generator for the join link.
 * @param {() => any} createNetcode - Interpolation and prediction.
 * @param {any} motion - Movement rules shared with the server.
 */
export function runClient(createQr, createNetcode, motion) {
  const TAU = Math.PI * 2;
  const TILT = 0.74;
  const BEAT = 60 / 124;
  const COLORS = [
    '#ff3d8b', '#2fe6d0', '#ffcf3a', '#7b6cff', '#ff7a2f', '#8df04a', '#39b0ff', '#e05cff',
    '#ff5454', '#f5f0e6', '#1fc47e', '#ffa3c4', '#b98d5e', '#9fdcff', '#c8c22e', '#8f9bb8',
  ];
  const MAPS = {
    classic: { name: 'Klassik-LP', text: 'Letzter auf der Platte gewinnt', theme: '#ff3d8b' },
    hole: { name: 'Single mit Loch', text: 'Achtung, in der Mitte geht es abwärts', theme: '#ffb02e' },
    spin: { name: '78 Umdrehungen', text: 'Die Platte dreht sich', theme: '#2fe6d0' },
    bumper: { name: 'Flipperparty', text: 'Die Boxen schubsen zurück', theme: '#8c7bff' },
    arm: { name: 'Nadel des Todes', text: 'Der Tonarm räumt ab', theme: '#ff5a3c' },
  };
  const MODS = {
    none: null,
    ice: ['Glatteis', 'Bremsen war gestern'],
    big: ['Riesenbabys', 'Alle sind viel zu groß'],
    mini: ['Zwergenaufstand', 'Klein, aber gemein'],
    invert: ['Falschrum', 'Links ist rechts, oben ist unten'],
    turbo: ['Koffeinschock', 'Rammstoß im Dauerfeuer'],
    wind: ['Windmaschine', 'Halt deinen Hut fest'],
    dark: ['Stromausfall', 'Wer hat das Licht ausgemacht?'],
    bombs: ['Bombenstimmung', 'Es regnet Sprengstoff'],
    rubber: ['Gummizelle', 'Alles prallt doppelt so hart ab'],
    magnet: ['Kuschelzwang', 'Ihr zieht euch magisch an'],
  };
  const ITEMS = {
    grow: ['Wachstumsschub', '#8df04a', 'M12 20V5M5 12l7-7 7 7'],
    shock: ['Schockwelle', '#ffcf3a', 'M13 2L5 14h6l-1 8 8-12h-6z'],
    swap: ['Platztausch', '#39b0ff', 'M4 8h15l-4-4M20 16H5l4 4'],
    bomb: ['Bombe!', '#ff7a2f', 'M17 14a6 6 0 1 1-12 0 6 6 0 1 1 12 0M15 9l3-3M18 2v2M21 5h-2'],
    freeze: ['Schockfrost', '#9fdcff', 'M12 2v20M3.5 7l17 10M20.500 7l-17 10'],
    drunk: ['Drehwurm für alle', '#e05cff', 'M12 12c0-2 3-2 3 0 0 4-7 4-7-1 0-6 11-6 11 1 0 9-15 9-15-1'],
    glove: ['Boxhandschuh', '#ff5454', 'M7 20h9v-4c3-1 4-4 4-7 0-4-3-6-7-6S5 5 5 9v3c0 2 1 3 2 4zM5 10h6'],
  };
  const EMOTES = ['HAHA!', 'Ups…', 'Komm her!', 'Buuuh!'];
  const HIT_WORDS = ['ZACK', 'BOING', 'KLATSCH', 'RUMMS', 'PATSCH', 'WUMMS'];
  const KILL_LINES = [
    '{a} hat {b} rausgeschmissen', '{a} macht Platz: Tschüss, {b}', '{b} wurde von {a} entsorgt',
    '{a} schickt {b} zur Garderobe', '{b} fliegt. Schuld ist {a}',
  ];
  const SELF_LINES = [
    '{b} ist einfach runtergelaufen', '{b} wollte wohl gehen', '{b} hat die Kante übersehen',
    '{b} braucht keine Gegner', '{b} kündigt fristlos',
  ];
  const WIN_LINES = [
    'Der Rest darf aufwischen', 'Unverdient, aber gültig', 'Die Platte ist sauber',
    'Alle anderen: bitte weiter üben', 'Eleganz sieht anders aus',
  ];
  const NAMES = [
    'Schubsi', 'Tanzbär', 'Glibber', 'Knödel', 'Moppel', 'Rambo-Uschi', 'Flummi', 'Wackeldackel', 'Pogo-Paul', 'Bratwurst',
  ];

  const $ = (id) => document.getElementById(id);
  const canvas = $('stage');
  const ctx = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const touch = matchMedia('(pointer: coarse)').matches;
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
  const mix = (a, b, t) => a + (b - a) * t;
  const store = {
    get(area, key) {
      try {
        return window[area].getItem(key) || '';
      } catch {
        return '';
      }
    },
    set(area, key, value) {
      try {
        window[area].setItem(key, value);
      } catch {
        // Private mode without storage: the game works, it just forgets the name.
      }
    },
  };

  let socket = null;
  let myId = 0;
  let wantsToPlay = false;
  let kicked = false;
  let build = '';
  let info = { players: [], map: 'classic', mod: 'none', round: 0, bots: true, target: 15 };
  let roster = new Map();
  const net = createNetcode();
  const own = net.predictor({
    fields: { x: [0.2, 70], y: [0.2, 70], vx: [0.3, 260], vy: [0.3, 260] },
    jump: (a, b) => Math.hypot(a.x - b.x, a.y - b.y) > 190,
  });
  let theme = MAPS.classic.theme;

  /* ---------- Color helpers and sprites ---------- */

  function shade(hex, amount) {
    const value = parseInt(hex.slice(1), 16);
    const target = amount < 0 ? 0 : 255;
    const f = Math.abs(amount);
    const channel = (shift) => Math.round(mix((value >> shift) & 255, target, f));
    return `rgb(${channel(16)},${channel(8)},${channel(0)})`;
  }

  function alpha(hex, a) {
    const value = parseInt(hex.slice(1), 16);
    return `rgba(${value >> 16},${(value >> 8) & 255},${value & 255},${a})`;
  }

  // Pre-rendered glows are far cheaper than shadowBlur, especially on phones.
  const glowCache = new Map();
  function glow(color) {
    let sprite = glowCache.get(color);
    if (!sprite) {
      sprite = document.createElement('canvas');
      sprite.width = sprite.height = 128;
      const g = sprite.getContext('2d');
      const gradient = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      gradient.addColorStop(0, alpha(color, 0.9));
      gradient.addColorStop(0.35, alpha(color, 0.35));
      gradient.addColorStop(1, alpha(color, 0));
      g.fillStyle = gradient;
      g.fillRect(0, 0, 128, 128);
      glowCache.set(color, sprite);
    }
    return sprite;
  }

  function drawGlow(color, x, y, rx, ry, strength) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = strength;
    ctx.drawImage(glow(color), x - rx, y - ry, rx * 2, ry * 2);
    ctx.restore();
  }

  const icons = {};
  for (const [type, item] of Object.entries(ITEMS)) {
    icons[type] = new Path2D(item[2]);
  }

  /* ---------- Sound ---------- */

  const audio = { ctx: null, on: store.get('localStorage', 'rs-sound') !== 'off', master: null, noise: null, nextStep: 0 };

  function startAudio() {
    if (audio.ctx) {
      audio.ctx.resume();
      return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context) {
      return;
    }
    audio.ctx = new Context();
    audio.ctx.resume();
    const limiter = audio.ctx.createDynamicsCompressor();
    limiter.connect(audio.ctx.destination);
    audio.master = audio.ctx.createGain();
    audio.master.gain.value = audio.on ? 0.7 : 0;
    audio.master.connect(limiter);
    const length = audio.ctx.sampleRate;
    audio.noise = audio.ctx.createBuffer(1, length, length);
    const samples = audio.noise.getChannelData(0);
    for (let i = 0; i < length; i++) {
      samples[i] = Math.random() * 2 - 1;
    }
    audio.nextStep = 0;
    setInterval(scheduleMusic, 60);
  }

  function envelope(volume, at, duration) {
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + duration);
    gain.connect(audio.master);
    return gain;
  }

  function tone(from, to, duration, type, volume, at = audio.ctx.currentTime) {
    const osc = audio.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    osc.connect(envelope(volume, at, duration));
    osc.start(at);
    osc.stop(at + duration);
  }

  function hiss(filterType, from, to, duration, volume, at = audio.ctx.currentTime) {
    const source = audio.ctx.createBufferSource();
    source.buffer = audio.noise;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + duration);
    source.connect(filter);
    filter.connect(envelope(volume, at, duration));
    source.start(at, Math.random() * 0.4);
    source.stop(at + duration);
  }

  const effects = {
    hit: (power) => {
      tone(210 + power * 0.1, 55, 0.16, 'triangle', Math.min(0.6, power / 1300));
      hiss('lowpass', 1800, 200, 0.09, Math.min(0.4, power / 2200));
    },
    bump: () => tone(300, 950, 0.16, 'square', 0.14),
    dash: () => hiss('bandpass', 500, 2600, 0.16, 0.25),
    out: () => tone(980, 90, 0.9, 'sine', 0.3),
    item: () => {
      const now = audio.ctx.currentTime;
      [660, 880, 1320].forEach((f, i) => tone(f, f, 0.12, 'square', 0.08, now + i * 0.06));
    },
    boom: () => {
      hiss('lowpass', 1500, 60, 0.6, 0.8);
      tone(130, 30, 0.5, 'sine', 0.8);
    },
    swap: () => tone(300, 1500, 0.25, 'sawtooth', 0.12),
    throw: () => hiss('bandpass', 900, 1800, 0.12, 0.18),
    splat: () => {
      hiss('lowpass', 900, 150, 0.18, 0.6);
      tone(160, 60, 0.12, 'sine', 0.3);
    },
    tick: () => tone(520, 520, 0.12, 'square', 0.12),
    go: () => tone(1040, 1040, 0.35, 'square', 0.14),
    emote: () => tone(400, 720, 0.09, 'triangle', 0.2),
    win: () => {
      const now = audio.ctx.currentTime;
      [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, f, 0.22, 'square', 0.1, now + i * 0.11));
    },
  };

  function play(name, value) {
    if (audio.ctx && audio.on && audio.ctx.state === 'running' && !document.hidden) {
      effects[name](value);
    }
  }

  function scheduleMusic() {
    const stepLength = BEAT / 4;
    const now = performance.now() / 1000;
    const offset = audio.ctx.currentTime - now;
    const current = Math.floor(now / stepLength);
    audio.nextStep = Math.max(audio.nextStep, current + 1);
    const silent = !audio.on || document.hidden || audio.ctx.state !== 'running';
    while (audio.nextStep * stepLength < now + 0.2) {
      const step = audio.nextStep++;
      if (silent) {
        continue;
      }
      const at = step * stepLength + offset;
      const s = step % 16;
      const root = [55, 55, 65.4, 49][Math.floor(step / 32) % 4] * [1, 1.122, 0.944][info.round % 3];
      if (s % 4 === 0) {
        tone(150, 42, 0.2, 'sine', 0.5, at);
      }
      if (s % 4 === 2) {
        hiss('highpass', 8000, 7000, 0.06, 0.1, at);
      }
      if (s === 4 || s === 12) {
        hiss('bandpass', 1700, 1300, 0.13, 0.17, at);
      }
      const bass = [0, 0, 2, 0, 1, 0, 2, 1, 0, 0, 2, 0, 1, 2, 0, 2][s];
      if (bass) {
        tone(root * bass, root * bass * 0.99, 0.13, 'sawtooth', 0.1, at);
      }
      if ([3, 6, 11, 14].includes(s)) {
        for (const ratio of [4, 4.757, 5.993]) {
          tone(root * ratio, root * ratio, 0.11, 'triangle', 0.04, at);
        }
      }
    }
  }

  /* ---------- Network ---------- */

  function send(message) {
    if (socket && socket.readyState === 1) {
      socket.send(JSON.stringify(message));
    }
  }

  // A lobby is a separate room of the same game.
  const lobbyCode = new URLSearchParams(location.search).get('lobby');
  const pagePath = location.pathname + (lobbyCode ? `?lobby=${encodeURIComponent(lobbyCode)}` : '');

  function connect() {
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/rausschmiss${lobbyCode ? `~${encodeURIComponent(lobbyCode)}` : ''}`);
    socket.onopen = () => {
      $('status').textContent = '';
      if (wantsToPlay) {
        requestJoin();
      }
    };
    socket.onmessage = (event) => receive(JSON.parse(event.data));
    socket.onclose = () => {
      net.reset();
      own.stop();
      myId = 0;
      if (!kicked) {
        $('status').textContent = 'Keine Verbindung zum Server, neuer Versuch läuft …';
        if (wantsToPlay) {
          showBanner('Verbindung weg', 'Ich versuche es gleich noch mal');
        }
        setTimeout(connect, 1000);
      }
    };
  }

  function requestJoin() {
    let token = store.get('sessionStorage', 'rs-token');
    if (!token) {
      // crypto.randomUUID() does not exist on plain http pages.
      token = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => b.toString(16).padStart(2, '0')).join('');
      store.set('sessionStorage', 'rs-token', token);
    }
    send({ t: 'join', name: $('name').value, token });
  }

  function receive(message) {
    if (message.t === 's') {
      net.push(message);
      correctOwn(message);
    } else if (message.t === 'info') {
      info = message;
      roster = new Map(info.players.map((p) => [p.id, p]));
      theme = MAPS[info.map].theme;
      document.documentElement.style.setProperty('--theme', theme);
      renderScores();
      renderPodium();
      $('botButton').textContent = info.bots ? 'Bots an' : 'Bots aus';
    } else if (message.t === 'hi') {
      if (build && build !== message.build) {
        location.reload();
      }
      build = message.build;
      if (message.lobby) {
        $('lobby').textContent = `Lobby von ${message.lobby.owner}, ${message.lobby.access === 'link' ? 'offen für alle mit dem Link' : 'nur für Freunde'}`;
      }
      showLink(message.urls);
    } else if (message.t === 'you') {
      myId = message.id;
      $('join').hidden = true;
      $('hud').hidden = false;
      $('botButton').hidden = false;
      $('name').blur();
      renderScores();
    } else if (message.t === 'denied') {
      kicked = true;
      wantsToPlay = false;
      $('go').disabled = true;
      $('status').textContent = message.guest ? `${message.text} Melde dich an, falls du dazugehörst.` : message.text;
      $('join').hidden = false;
      $('hud').hidden = true;
    } else if (message.t === 'full' || message.t === 'bye') {
      wantsToPlay = false;
      kicked = message.t === 'bye';
      $('join').hidden = false;
      $('hud').hidden = true;
      $('status').textContent = kicked
        ? 'Du spielst schon in einem anderen Tab. Zum Übernehmen Seite neu laden.'
        : 'Die Platte ist voll (16 Leute). Versuch es gleich noch mal.';
    }
  }

  function showLink(urls) {
    const local = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
    const url = (local && urls.length > 0 ? urls[0] : location.origin) + pagePath;
    $('url').textContent = url;
    const grid = createQr(url);
    const target = $('qr');
    if (!grid) {
      target.hidden = true;
      return;
    }
    const quiet = 4;
    const scale = 8;
    target.width = target.height = (grid.length + quiet * 2) * scale;
    const g = target.getContext('2d');
    g.fillStyle = '#fff';
    g.fillRect(0, 0, target.width, target.height);
    g.fillStyle = '#0b0820';
    grid.forEach((row, y) => row.forEach((dark, x) => {
      if (dark) {
        g.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale);
      }
    }));
  }

  /* ---------- HUD ---------- */

  const nameOf = (id) => roster.get(id)?.name ?? 'Jemand';
  const colorOf = (id) => COLORS[roster.get(id)?.color ?? 9];

  function element(tag, text) {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  }

  function dot(color) {
    const node = document.createElement('i');
    node.style.background = COLORS[color];
    return node;
  }

  function renderScores() {
    const sorted = [...info.players].sort((a, b) => b.score - a.score);
    const limit = innerWidth < 620 || innerHeight < 560 ? 5 : 10;
    const shown = sorted.filter((p, i) => i < limit || p.id === myId);
    const rows = shown.map((p) => {
      const row = document.createElement('li');
      row.className = p.id === myId ? 'me' : '';
      row.append(dot(p.color), element('span', p.name), element('b', p.score));
      return row;
    });
    const goal = element('li', `Ziel: ${info.target} Punkte`);
    goal.className = 'goal';
    $('scores').replaceChildren(...rows, goal);
  }

  function renderPodium() {
    const data = info.podium;
    $('podium').hidden = !data || !myId;
    if (!data) {
      return;
    }
    $('champion').textContent = `${data.ranking[0].name} regiert die Tanzfläche!`;
    $('champion').style.color = COLORS[data.ranking[0].color];
    $('ranking').replaceChildren(...data.ranking.slice(0, 5).map((p, i) => {
      const row = document.createElement('li');
      row.append(element('span', `${i + 1}.`), dot(p.color), element('span', p.name), element('b', p.score));
      return row;
    }));
    const titles = {
      kills: ['Türsteher des Abends', 'Rauswürfe'], lemming: ['Lemming des Abends', 'mal selbst gesprungen'],
      tomatoes: ['Tomatenkanone', 'Treffer'], dashes: ['Zappelphilipp', 'Rammstöße'],
    };
    $('awards').replaceChildren(...Object.entries(titles).filter(([key]) => data.awards[key]).map(([key, title]) => {
      const award = data.awards[key];
      return element('div', `${title[0]}: ${award.name} (${award.value} ${title[1]})`);
    }));
  }

  function showBanner(head, sub) {
    const banner = $('banner');
    if (banner.children[0].textContent === head && banner.children[1].textContent === sub) {
      return;
    }
    banner.children[0].textContent = head;
    banner.children[1].textContent = sub;
    banner.classList.remove('pop');
    void banner.offsetWidth;
    banner.classList.add('pop');
  }

  function showCount(text) {
    const count = $('count');
    if (count.firstChild.textContent === text) {
      return;
    }
    count.firstChild.textContent = text;
    count.classList.toggle('go', text === 'LOS!');
    count.classList.remove('pop');
    void count.offsetWidth;
    count.classList.add('pop');
    if (text) {
      play(text === 'LOS!' ? 'go' : 'tick');
    }
  }

  function feed(text) {
    const node = element('div', text);
    $('feed').append(node);
    while ($('feed').children.length > 5) {
      $('feed').firstChild.remove();
    }
    setTimeout(() => node.remove(), 5000);
  }

  let goUntil = 0;
  let lastPhase = '';
  let winLine = '';

  function updateHud(snap) {
    const now = performance.now();
    if (snap.ph !== lastPhase) {
      if (snap.ph === 'play' && lastPhase === 'ready') {
        goUntil = now + 700;
      }
      if (snap.ph === 'ready') {
        splats.length = 0;
      }
      winLine = pick(WIN_LINES);
      lastPhase = snap.ph;
    }
    if (!myId) {
      showCount('');
      if (!wantsToPlay) {
        showBanner('', '');
      }
      return;
    }
    if (snap.ph === 'ready') {
      const mod = MODS[info.mod];
      const map = MAPS[info.map];
      showBanner(mod ? `${map.name} + ${mod[0]}` : map.name, mod ? `${map.text}. ${mod[1]}.` : map.text);
      showCount(snap.pt <= 3 ? String(Math.max(1, Math.ceil(snap.pt))) : '');
    } else if (snap.ph === 'end') {
      showBanner(info.winner ? `${nameOf(info.winner)} gewinnt!` : 'Unentschieden!', info.winner ? winLine : 'Alle draußen, keiner schuld');
      showCount('');
    } else if (snap.ph === 'wait') {
      showBanner('Warte auf Mitspieler', 'Link teilen oder oben rechts die Bots einschalten');
      showCount('');
    } else {
      showBanner('', '');
      showCount(snap.ph === 'play' && now < goUntil ? 'LOS!' : '');
    }
    const me = snap.p.find((p) => p[0] === myId);
    let hint = '';
    if (me && me[1] === 2 && snap.ph === 'play') {
      hint = touch ? 'Rausgeflogen! Links wischen = Platz suchen, rechts tippen = Tomate' : 'Rausgeflogen! Lauf um die Platte, Leertaste wirft Tomaten';
    } else if (info.round <= 1 && snap.ph !== 'podium' && snap.ph !== 'end') {
      hint = touch ? 'Links wischen = laufen, rechts tippen = Rammstoß' : 'WASD oder Pfeile = laufen, Leertaste = Rammstoß, 1 bis 4 = Sprüche';
    }
    $('hint').hidden = !hint;
    if ($('hint').textContent !== hint) {
      $('hint').textContent = hint;
    }
  }

  /* ---------- Input ---------- */

  const keys = new Set();
  const stick = { pointer: null, x0: 0, y0: 0, x: 0, y: 0 };
  let lastSent = '';
  let lastSentAt = 0;
  const input = { x: 0, y: 0 };
  const DIRECTIONS = {
    KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1],
    KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0],
  };

  /** Feeds the server's view of the own blob into the prediction. */
  function correctOwn(snap) {
    const p = snap.p.find((entry) => entry[0] === myId);
    if (!p || p[1] !== 0 || snap.ph === 'ready') {
      own.stop();
      return;
    }
    own.correct({ x: p[2], y: p[3], vx: p[6], vy: p[7] }, snap.at);
    if (own.state) {
      const s = own.state;
      Object.assign(s, { id: myId, r: p[5], drunk: p[8] & 8, frozen: p[8] & 16, stun: p[12] });
      s.fx ??= p[10];
      s.fy ??= p[11];
      s.dash ??= 0;
      s.cooldown ??= p[9];
    }
  }

  function environment(snap) {
    return {
      mod: info.mod, playing: snap.ph === 'play', time: (performance.now() + net.clock) / 1000,
      spin: info.spin, windAngle: snap.W, others: info.mod === 'magnet' ? rivals : [],
    };
  }
  let rivals = [];

  function sendInput(force = false) {
    let x = 0;
    let y = 0;
    if (stick.pointer !== null) {
      x = stick.x;
      y = stick.y;
    } else {
      for (const key of keys) {
        x += DIRECTIONS[key][0];
        y += DIRECTIONS[key][1];
      }
      const length = Math.hypot(x, y) || 1;
      x /= length;
      y /= length;
    }
    input.x = Math.round(x * 100) / 100;
    input.y = Math.round(y * 100) / 100;
    const now = performance.now();
    const key = `${input.x} ${input.y}`;
    // Changes go out at once; steady traffic keeps the radio of phones awake.
    if (myId && (force === true || (key !== lastSent && now - lastSentAt > 12) || now - lastSentAt > 40)) {
      lastSent = key;
      lastSentAt = now;
      send({ t: 'i', x: input.x, y: input.y, n: Math.round(now) });
    }
  }

  function act() {
    sendInput(true);
    send({ t: 'a' });
    const snap = net.snaps[net.snaps.length - 1];
    const s = own.state;
    if (s && snap && s.cooldown <= 0 && !s.frozen) {
      // Do not wait for the server: the dash has to feel instant.
      Object.assign(s, { ix: input.x, iy: input.y });
      motion.dashBlob(s, motion.steerBlob(s, environment(snap)), info.mod);
      navigator.vibrate?.(15);
    }
  }

  addEventListener('keydown', (event) => {
    if (!myId || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (DIRECTIONS[event.code]) {
      keys.add(event.code);
      sendInput();
      event.preventDefault();
    } else if (event.code === 'Space') {
      event.preventDefault();
      if (!event.repeat) {
        act();
      }
    } else if (/^Digit[1-4]$/.test(event.code) && !event.repeat) {
      send({ t: 'emote', n: Number(event.code[5]) - 1 });
    }
  });
  addEventListener('keyup', (event) => {
    keys.delete(event.code);
    sendInput();
  });
  addEventListener('blur', () => {
    keys.clear();
    stick.pointer = null;
    sendInput();
  });
  addEventListener('contextmenu', (event) => event.preventDefault());

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    if (!myId) {
      return;
    }
    startAudio();
    if (event.pointerType !== 'mouse' && event.clientX < innerWidth * 0.62 && stick.pointer === null) {
      Object.assign(stick, { pointer: event.pointerId, x0: event.clientX, y0: event.clientY, x: 0, y: 0 });
      canvas.setPointerCapture(event.pointerId);
    } else {
      act();
    }
  });
  canvas.addEventListener('pointermove', (event) => {
    if (event.pointerId === stick.pointer) {
      const dx = event.clientX - stick.x0;
      const dy = event.clientY - stick.y0;
      const length = Math.hypot(dx, dy);
      // Full speed after a short way; the anchor follows, so turning around is quick.
      const power = length < 5 ? 0 : Math.min(1, 0.35 + length / 48);
      stick.x = length < 5 ? 0 : (dx / length) * power;
      stick.y = length < 5 ? 0 : (dy / length) * power;
      if (length > 48) {
        stick.x0 = event.clientX - (dx / length) * 48;
        stick.y0 = event.clientY - (dy / length) * 48;
      }
      sendInput();
    }
  });
  for (const type of ['pointerup', 'pointercancel']) {
    canvas.addEventListener(type, (event) => {
      if (event.pointerId === stick.pointer) {
        stick.pointer = null;
        sendInput();
      }
    });
  }
  setInterval(sendInput, 16);
  setInterval(() => {
    $('ping').textContent = myId && net.wire >= 0 ? `Netz ${net.wire} ms` : '';
  }, 1000);

  $('name').value = store.get('localStorage', 'rs-name') || pick(NAMES);
  fetch('/account').then((response) => response.json()).then(({ name }) => {
    const link = $('account');
    link.textContent = name ? `Angemeldet: ${name}` : 'Anmelden, damit dein Fortschritt bleibt';
    link.href = `/konto?zu=${encodeURIComponent(pagePath)}`;
    $('friends').href = '/freunde?spiel=rausschmiss';
    link.hidden = false;
    if (name && !store.get('localStorage', 'rs-name')) {
      $('name').value = name;
    }
  }).catch(() => {});
  $('joinForm').addEventListener('submit', (event) => {
    event.preventDefault();
    store.set('localStorage', 'rs-name', $('name').value);
    wantsToPlay = true;
    startAudio();
    requestJoin();
  });
  $('emotes').addEventListener('click', (event) => {
    const index = event.target.dataset.emote;
    if (index !== undefined) {
      send({ t: 'emote', n: Number(index) });
      // Otherwise the space bar would press this button again.
      event.target.blur();
    }
  });
  $('botButton').addEventListener('click', () => {
    send({ t: 'bots' });
    $('botButton').blur();
  });
  const showSound = () => {
    $('soundButton').textContent = audio.on ? 'Ton an' : 'Ton aus';
  };
  showSound();
  $('soundButton').addEventListener('click', () => {
    audio.on = !audio.on;
    store.set('localStorage', 'rs-sound', audio.on ? 'on' : 'off');
    if (audio.master) {
      audio.master.gain.value = audio.on ? 0.7 : 0;
    }
    showSound();
    $('soundButton').blur();
  });

  /* ---------- Effects ---------- */

  const particles = [];
  const rings = [];
  const words = [];
  const splats = [];
  const bubbles = new Map();
  const looks = new Map();
  let shake = 0;

  function burst(x, y, z, color, count, speed, options = {}) {
    for (let i = 0; i < count && particles.length < 500; i++) {
      const angle = Math.random() * TAU;
      const power = speed * (0.3 + Math.random() * 0.7);
      particles.push({
        x, y, z, color,
        vx: Math.cos(angle) * power, vy: Math.sin(angle) * power, vz: Math.random() * power * 0.9,
        life: 0.4 + Math.random() * 0.5, age: 0, size: 3 + Math.random() * 5, solid: false, ...options,
      });
    }
  }

  function say(text, x, y, z, color, size) {
    words.push({ text, x, y, z, color, size, age: 0, tilt: (Math.random() - 0.5) * 0.5 });
  }

  function handleEvent(event, snap) {
    const [type, a, b, c, d] = event;
    const player = snap.p.find((p) => p[0] === a);
    if (type === 'hit') {
      burst(a, b, 20, '#fff6e9', Math.min(18, c / 50), c * 0.5);
      shake = Math.min(22, shake + c / 75);
      play('hit', c);
      if (c > 620) {
        say(pick(HIT_WORDS), a, b, 70, '#ffcf3a', 40);
        rings.push({ x: a, y: b, color: '#fff6e9', size: 110, age: 0 });
      }
    } else if (type === 'bump') {
      burst(a, b, 20, theme, 12, 400);
      rings.push({ x: a, y: b, color: theme, size: 90, age: 0 });
      play('bump');
      bumperKick[c] = 1;
    } else if (type === 'dash' && player) {
      burst(player[2], player[3], 12, colorOf(a), 8, 200);
      play('dash');
    } else if (type === 'throw') {
      play('throw');
    } else if (type === 'splat') {
      burst(a, b, 24, '#ff4b34', 16, 330, { solid: true });
      splats.push({ x: a, y: b, age: 0, angle: Math.random() * TAU });
      if (splats.length > 30) {
        splats.shift();
      }
      play('splat');
      say('PLATSCH', a, b, 60, '#ff6a50', 26);
    } else if (type === 'out') {
      play('out');
      shake = Math.min(22, shake + 6);
      if (lastPhase === 'play' || lastPhase === 'end') {
        feed(pick(b ? KILL_LINES : SELF_LINES).replace('{a}', nameOf(b)).replace('{b}', nameOf(a)));
      }
      const killer = b && snap.p.find((p) => p[0] === b);
      if (killer) {
        say('+1', killer[2], killer[3], 80, colorOf(b), 36);
      }
    } else if (type === 'item') {
      const item = ITEMS[b];
      burst(c, d, 24, item[1], 18, 300);
      say(item[0], c, d, 80, item[1], 28);
      play('item');
    } else if (type === 'boom') {
      burst(a, b, 20, '#ff9a2f', 45, 700);
      burst(a, b, 20, '#fff1b8', 18, 420);
      rings.push({ x: a, y: b, color: '#ff9a2f', size: 230, age: 0 });
      shake = 24;
      play('boom');
      say('KAWUMM', a, b, 90, '#ff9a2f', 54);
    } else if (type === 'shock') {
      rings.push({ x: a, y: b, color: '#ffcf3a', size: 400, age: 0 });
      rings.push({ x: a, y: b, color: '#fff6e9', size: 300, age: -0.08 });
      shake = 18;
      play('boom');
    } else if (type === 'swap') {
      burst(a, b, 30, '#39b0ff', 20, 260);
      burst(c, d, 30, '#39b0ff', 20, 260);
      play('swap');
    } else if (type === 'emote') {
      bubbles.set(a, { text: EMOTES[b], until: performance.now() + 1700 });
      play('emote');
    } else if (type === 'win') {
      play('win');
      for (let i = 0; i < 110; i++) {
        particles.push({
          x: (Math.random() - 0.5) * 800, y: (Math.random() - 0.5) * 700, z: 500 + Math.random() * 500,
          vx: 0, vy: 0, vz: -60, life: 3.6, age: 0, size: 7 + Math.random() * 6, solid: true, color: pick(COLORS), confetti: true,
        });
      }
    }
  }

  /* ---------- Rendering ---------- */

  let width = 0;
  let height = 0;
  let ratio = 1;
  const view = { x: 0, y: 0, scale: 1, radius: 620, focusX: 0, focusY: 0 };
  const darkness = document.createElement('canvas');
  const bumperKick = [0, 0, 0];
  const stars = Array.from({ length: 90 }, () => [Math.random(), Math.random(), 0.5 + Math.random() * 1.6, Math.random() * TAU]);

  function resize() {
    ratio = Math.min(devicePixelRatio || 1, net.maxRatio);
    width = innerWidth;
    height = innerHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    darkness.width = Math.ceil(width / 2);
    darkness.height = Math.ceil(height / 2);
    renderScores();
  }
  addEventListener('resize', resize);

  function ellipse(x, y, r, close) {
    ctx.moveTo(x + r, y * TILT);
    ctx.ellipse(x, y * TILT, r, r * TILT, 0, 0, TAU, Boolean(close));
  }

  function drawBackdrop(time, pulse) {
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const sky = ctx.createLinearGradient(0, 0, 0, height);
    sky.addColorStop(0, '#0b0820');
    sky.addColorStop(0.55, '#1b0f3d');
    sky.addColorStop(1, '#0a0618');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, width, height);
    const span = Math.max(width, height);
    drawGlow(theme, width * (0.2 + Math.sin(time * 0.13) * 0.1), height * 0.25, span * 0.55, span * 0.4, 0.3);
    drawGlow('#5a3dff', width * (0.82 + Math.sin(time * 0.17) * 0.1), height * 0.7, span * 0.55, span * 0.45, 0.32);
    ctx.fillStyle = '#fff6e9';
    for (const [x, y, size, phase] of stars) {
      ctx.globalAlpha = 0.25 + 0.3 * Math.sin(time * 1.4 + phase) ** 2;
      ctx.fillRect(x * width, y * height, size, size);
    }
    ctx.globalAlpha = 1;
    return pulse;
  }

  /** Ring of equalizer bars behind the record, dancing to the beat. */
  function drawEqualizer(radius, time, pulse) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const count = 72;
    for (let i = 0; i < count; i++) {
      const angle = Math.PI + (i / (count - 1)) * Math.PI;
      const level = Math.abs(Math.sin(i * 1.7 + time * 3.1) * Math.sin(i * 0.61 - time * 2.3));
      const size = 14 + level * 105 * (0.55 + pulse * 0.6);
      const x = Math.cos(angle) * (radius + 215);
      const y = Math.sin(angle) * (radius + 215) * TILT + 30;
      ctx.fillStyle = i % 2 ? alpha(theme, 0.5) : 'rgba(123,108,255,.5)';
      ctx.fillRect(x - 6, y - size, 12, size);
    }
    ctx.restore();
  }

  function drawRecord(R, H, spin, time, pulse, shrinking) {
    const thickness = 44;
    drawGlow(theme, 0, 60, R * 1.5, R * 1.2, 0.35 + pulse * 0.2);
    const side = ctx.createLinearGradient(-R, 0, R, 0);
    side.addColorStop(0, '#07050f');
    side.addColorStop(0.3, alpha(theme, 0.55));
    side.addColorStop(0.5, '#1a1230');
    side.addColorStop(0.75, alpha(theme, 0.4));
    side.addColorStop(1, '#07050f');
    for (const fill of ['#0c0818', side]) {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.ellipse(0, thickness, R, R * TILT, 0, 0, Math.PI);
      ctx.ellipse(0, 0, R, R * TILT, 0, Math.PI, 0, true);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.beginPath();
    ellipse(0, 0, R);
    if (H > 0) {
      ellipse(0, 0, H, true);
    }
    ctx.clip();
    const top = ctx.createRadialGradient(0, 0, 0, 0, 0, R);
    top.addColorStop(0, '#2b1f4d');
    top.addColorStop(1, '#130d28');
    ctx.fillStyle = top;
    ctx.fillRect(-R, -R, R * 2, R * 2);
    ctx.save();
    ctx.scale(1, TILT);
    ctx.lineWidth = 1.5;
    for (let r = 24; r < R; r += 13) {
      ctx.strokeStyle = r % 4 < 1 ? 'rgba(255,255,255,.12)' : 'rgba(255,255,255,.05)';
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, TAU);
      ctx.stroke();
    }
    if (ctx.createConicGradient) {
      // Light reflections like on real vinyl.
      const sheen = ctx.createConicGradient(0.5 + Math.sin(time * 0.4) * 0.12 + spin, 0, 0);
      for (const base of [0, 0.5]) {
        sheen.addColorStop(base, 'rgba(255,255,255,0)');
        sheen.addColorStop(base + 0.07, alpha(theme, 0.26));
        sheen.addColorStop(base + 0.1, 'rgba(255,255,255,.26)');
        sheen.addColorStop(base + 0.13, 'rgba(110,150,255,.24)');
        sheen.addColorStop(base + 0.2, 'rgba(255,255,255,0)');
      }
      ctx.fillStyle = sheen;
      ctx.fillRect(-R, -R, R * 2, R * 2);
    }
    ctx.rotate(spin || time * 0.12);
    const label = H > 0 ? H + Math.min(48, R * 0.13) : Math.min(125, R * 0.3);
    ctx.fillStyle = theme;
    ctx.beginPath();
    ctx.arc(0, 0, label, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = 'rgba(11,8,32,.35)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, label - 6, 0, TAU);
    ctx.stroke();
    ctx.fillStyle = '#150b26';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const text = 'RAUSSCHMISS ★ RAUSSCHMISS ★ ';
    ctx.font = `900 ${label * (H > 0 ? 0.13 : 0.19)}px "Arial Black", sans-serif`;
    for (let i = 0; i < text.length; i++) {
      ctx.save();
      ctx.rotate((i / text.length) * TAU);
      ctx.fillText(text[i], 0, -label * (H > 0 ? 0.86 : 0.74));
      ctx.restore();
    }
    if (H === 0) {
      ctx.beginPath();
      ctx.arc(0, 0, label * 0.42, 0, TAU);
      ctx.fill();
      ctx.fillStyle = theme;
      ctx.beginPath();
      ctx.arc(0, 0, label * 0.1, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
    // Disco spotlights wander over the floor.
    for (let i = 0; i < 4; i++) {
      const x = Math.sin(time * (0.5 + i * 0.13) + i * 2) * R * 0.6;
      const y = Math.cos(time * (0.43 + i * 0.17) + i * 4) * R * 0.6 * TILT;
      drawGlow([theme, '#2fe6d0', '#7b6cff', '#ffcf3a'][i], x, y, R * 0.42, R * 0.42 * TILT, 0.2 + pulse * 0.16);
    }
    for (const splat of splats) {
      ctx.save();
      ctx.globalAlpha = Math.min(1, (9 - splat.age) / 3) * 0.85;
      ctx.translate(splat.x, splat.y * TILT);
      ctx.scale(1, TILT);
      ctx.rotate(splat.angle);
      ctx.fillStyle = '#d92f1c';
      ctx.beginPath();
      for (let i = 0; i < 9; i++) {
        const r = i % 2 ? 26 : 15;
        ctx.arc(Math.cos(i * 0.7) * r, Math.sin(i * 0.7) * r, 5 + ((i * 7) % 6), 0, TAU);
      }
      ctx.fill();
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();

    const edge = shrinking && Math.sin(time * 9) > 0 ? '#ff4040' : theme;
    for (const r of H > 0 ? [R, H] : [R]) {
      ctx.beginPath();
      ellipse(0, 0, r);
      ctx.strokeStyle = alpha(edge, 0.3);
      ctx.lineWidth = 15 + pulse * 9;
      ctx.stroke();
      ctx.strokeStyle = edge;
      ctx.lineWidth = 6;
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,.85)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (H > 0) {
      ctx.save();
      ctx.beginPath();
      ellipse(0, 0, H - 3);
      ctx.clip();
      ctx.fillStyle = shade(theme, -0.6);
      ctx.fillRect(-H, -H, H * 2, H * 2);
      ctx.fillStyle = '#06040f';
      ctx.beginPath();
      ctx.ellipse(0, thickness, H, H * TILT, 0, 0, TAU);
      ctx.fill();
      ctx.restore();
    }
  }

  function drawBumpers(R, angle) {
    const size = Math.min(40, R * 0.13);
    const list = [0, 1, 2].map((i) => ({
      i, x: Math.cos(angle + (i * TAU) / 3) * R * 0.5, y: Math.sin(angle + (i * TAU) / 3) * R * 0.5,
    }));
    return list.map(({ i, x, y }) => ({
      y,
      draw() {
        const s = size * (1 + bumperKick[i] * 0.3);
        const h = 34;
        drawGlow(theme, x, y * TILT, s * 2.6, s * 2.1, 0.7);
        ctx.fillStyle = '#251a45';
        ctx.beginPath();
        ctx.ellipse(x, y * TILT, s, s * TILT, 0, 0, Math.PI);
        ctx.ellipse(x, y * TILT - h, s, s * TILT, 0, Math.PI, 0, true);
        ctx.fill();
        // Loudspeaker cone on top.
        for (const [f, color] of [[1, '#fff6e9'], [0.86, '#1b1235'], [0.62, theme], [0.3, '#1b1235']]) {
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.ellipse(x, y * TILT - h, s * f, s * f * TILT, 0, 0, TAU);
          ctx.fill();
        }
      },
    }));
  }

  function drawArm(R, angle) {
    const length = R * 0.66;
    const x = Math.cos(angle) * length;
    const y = Math.sin(angle) * length * TILT;
    ctx.lineCap = 'round';
    for (const [lift, color, lineWidth] of [[0, 'rgba(0,0,0,.45)', 24], [20, '#5d5578', 22], [24, '#d9d3ee', 15], [27, '#ffffff', 4]]) {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.beginPath();
      ctx.moveTo(0, -lift);
      ctx.lineTo(x, y - lift);
      ctx.stroke();
    }
    ctx.strokeStyle = theme;
    ctx.lineWidth = 27;
    ctx.beginPath();
    ctx.moveTo(x * 0.84, y * 0.84 - 24);
    ctx.lineTo(x, y - 24);
    ctx.stroke();
    ctx.lineCap = 'butt';
    for (const [r, color] of [[32, '#5d5578'], [25, '#d9d3ee'], [10, theme]]) {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.ellipse(0, -26, r, r * TILT, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawItem(item, time) {
    const [id, type, x, y] = item;
    const color = ITEMS[type][1];
    const lift = 30 + Math.sin(time * 3 + id) * 7;
    ctx.fillStyle = 'rgba(0,0,0,.4)';
    ctx.beginPath();
    ctx.ellipse(x, y * TILT, 20, 13, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y * TILT - lift);
    drawGlow(color, 0, 0, 58, 58, 0.75);
    ctx.fillStyle = 'rgba(18,11,40,.9)';
    ctx.strokeStyle = color;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.scale(1.25, 1.25);
    ctx.translate(-12, -12);
    ctx.lineWidth = 2.4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#fff';
    ctx.stroke(icons[type]);
    ctx.restore();
  }

  function drawBomb(bomb, time) {
    const [, x, y, fuse] = bomb;
    const blink = Math.sin(time * (fuse < 0.7 ? 40 : 18)) > 0;
    ctx.strokeStyle = 'rgba(255,90,60,.6)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ellipse(x, y, 210 * (1 - Math.max(0, fuse) / 1.8));
    ctx.stroke();
    ctx.save();
    ctx.translate(x, y * TILT - 20);
    ctx.fillStyle = blink ? '#ff5a3c' : '#241a3f';
    ctx.strokeStyle = '#fff6e9';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, TAU);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -18);
    ctx.quadraticCurveTo(16, -32, 26, -28);
    ctx.stroke();
    ctx.restore();
    drawGlow('#ffcf3a', x + 26, y * TILT - 48, 22, 22, 1);
  }

  function lookOf(id) {
    let look = looks.get(id);
    if (!look) {
      look = { squash: 0, squashV: 0, px: 0, py: 0, vx: 0, vy: 0, blink: Math.random() * 4, trail: [] };
      looks.set(id, look);
    }
    return look;
  }

  function updateLook(p, dt) {
    const look = lookOf(p.id);
    // Jelly body and googly pupils are springs excited by sudden velocity changes.
    const ax = p.vx - look.vx;
    const ay = p.vy - look.vy;
    look.vx = p.vx;
    look.vy = p.vy;
    look.squashV += Math.min(900, Math.hypot(ax, ay)) * 0.022;
    look.squashV += (-look.squash * 260 - look.squashV * 9) * dt;
    look.squash = Math.max(-0.45, Math.min(0.45, look.squash + look.squashV * dt));
    look.px = Math.max(-1, Math.min(1, look.px - ax * 0.0022));
    look.py = Math.max(-1, Math.min(1, look.py - ay * 0.0022));
    const ease = Math.min(1, dt * 7);
    look.px = mix(look.px, p.fx * 0.75, ease);
    look.py = mix(look.py, p.fy * 0.75, ease);
    look.blink -= dt;
    if (look.blink < 0) {
      look.blink = 1.5 + Math.random() * 4;
    }
    look.trail.push([p.x, p.y, p.z]);
    if (look.trail.length > 9) {
      look.trail.shift();
    }
    return look;
  }

  function drawHat(kind, r, color, leader) {
    ctx.lineWidth = r * 0.12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#1b1235';
    if (leader) {
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      ctx.moveTo(-r * 0.55, -r * 0.8);
      ctx.lineTo(-r * 0.65, -r * 1.5);
      ctx.lineTo(-r * 0.27, -r * 1.15);
      ctx.lineTo(0, -r * 1.65);
      ctx.lineTo(r * 0.27, -r * 1.15);
      ctx.lineTo(r * 0.65, -r * 1.5);
      ctx.lineTo(r * 0.55, -r * 0.8);
      ctx.quadraticCurveTo(0, -r * 0.98, -r * 0.55, -r * 0.8);
      ctx.fill();
    } else if (kind === 1) {
      ctx.strokeStyle = '#fff6e9';
      ctx.beginPath();
      ctx.arc(0, -r * 0.1, r * 1.03, Math.PI * 1.08, Math.PI * 1.92);
      ctx.stroke();
      ctx.fillStyle = '#fff6e9';
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(side * r * 1.0, -r * 0.1, r * 0.2, r * 0.36, 0, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 2) {
      ctx.fillStyle = '#2fe6d0';
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.85);
      ctx.lineTo(r * 0.12, -r * 1.85);
      ctx.lineTo(r * 0.48, -r * 0.82);
      ctx.fill();
      ctx.fillStyle = '#ffcf3a';
      ctx.beginPath();
      ctx.arc(r * 0.12, -r * 1.85, r * 0.17, 0, TAU);
      ctx.fill();
    } else if (kind === 3) {
      ctx.fillStyle = shade(color, 0.55);
      for (let i = -2; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo(i * r * 0.2 - r * 0.15, -r * 0.85);
        ctx.lineTo(i * r * 0.27, -r * (1.6 - Math.abs(i) * 0.14));
        ctx.lineTo(i * r * 0.2 + r * 0.15, -r * 0.85);
        ctx.fill();
      }
    } else if (kind === 4) {
      ctx.strokeStyle = shade(color, -0.35);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * r * 0.3, -r * 0.85);
        ctx.quadraticCurveTo(side * r * 0.35, -r * 1.3, side * r * 0.6, -r * 1.45);
        ctx.stroke();
        ctx.fillStyle = '#fff6e9';
        ctx.beginPath();
        ctx.arc(side * r * 0.6, -r * 1.45, r * 0.16, 0, TAU);
        ctx.fill();
      }
    } else if (kind === 5) {
      ctx.fillStyle = '#1b1235';
      ctx.beginPath();
      ctx.ellipse(0, -r * 0.86, r * 0.75, r * 0.17, 0, 0, TAU);
      ctx.fill();
      ctx.fillRect(-r * 0.46, -r * 1.6, r * 0.92, r * 0.75);
      ctx.fillStyle = '#ff3d8b';
      ctx.fillRect(-r * 0.46, -r * 1.1, r * 0.92, r * 0.17);
    }
  }

  function drawFace(p, look, r, time, scared) {
    const drunk = p.flags & 8;
    const stunned = p.flags & 2;
    const falling = p.state === 1;
    const faceX = p.fx * r * 0.24;
    const faceY = p.fy * r * 0.14 - r * 0.2;
    const eye = r * (falling || scared ? 0.35 : 0.3);
    const closed = look.blink < 0.12 && !falling;
    for (const side of [-1, 1]) {
      const x = faceX + side * r * 0.33;
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.ellipse(x, faceY, eye, closed ? eye * 0.12 : eye * 1.08, 0, 0, TAU);
      ctx.fill();
      if (!closed) {
        let px = look.px;
        let py = look.py;
        if (drunk || stunned) {
          px = Math.cos(time * 13 * side) * 0.8;
          py = Math.sin(time * 13 * side) * 0.8;
        }
        ctx.fillStyle = '#150b26';
        ctx.beginPath();
        ctx.arc(x + px * eye * 0.45, faceY + py * eye * 0.45, eye * (scared || falling ? 0.36 : 0.52), 0, TAU);
        ctx.fill();
      }
    }
    ctx.strokeStyle = '#150b26';
    ctx.fillStyle = '#3d0a24';
    ctx.lineWidth = r * 0.09;
    ctx.lineCap = 'round';
    const mouthY = faceY + r * 0.55;
    ctx.beginPath();
    if (falling || p.state === 2) {
      ctx.ellipse(faceX, mouthY + r * 0.06, r * 0.17, r * 0.24, 0, 0, TAU);
      ctx.fill();
    } else if (p.flags & 1) {
      ctx.arc(faceX, mouthY - r * 0.08, r * 0.3, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
    } else if (scared || stunned) {
      ctx.moveTo(faceX - r * 0.27, mouthY);
      for (let i = 1; i <= 6; i++) {
        ctx.lineTo(faceX - r * 0.27 + i * r * 0.09, mouthY + (i % 2 ? -1 : 1) * r * 0.06);
      }
      ctx.stroke();
    } else {
      ctx.arc(faceX, mouthY - r * 0.18, r * 0.25, 0.35, Math.PI - 0.35);
      ctx.stroke();
    }
  }

  function drawBlob(p, look, time, R, H, leaderId, pulse) {
    const member = roster.get(p.id);
    const color = colorOf(p.id);
    const ghost = p.state === 2;
    const distance = Math.hypot(p.x, p.y);
    const scared = p.state === 0 && (distance > R - Math.min(70, R * 0.25) || (H > 0 && distance < H + 45));
    const shrink = p.state === 1 ? Math.max(0.35, 1 + Math.min(0, p.z) / 1400) : 1;
    const r = p.r * shrink * (ghost ? 0.85 : 1);
    const speed = Math.hypot(p.vx, p.vy);
    const x = p.x;
    let y = p.y * TILT - p.z - r * 0.72;
    if (ghost) {
      y -= 14 + Math.sin(time * 2.5 + p.id) * 8;
    }

    if (p.state === 0) {
      if (speed > 420) {
        look.trail.forEach(([tx, ty], i) => {
          drawGlow(color, tx, ty * TILT - r * 0.6, r * (0.6 + i * 0.1), r * (0.6 + i * 0.1), i * 0.06);
        });
      }
      ctx.fillStyle = 'rgba(4,2,12,.5)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y * TILT + 3, r * 1.02, r * 0.62, 0, 0, TAU);
      ctx.fill();
      if (p.id === myId) {
        ctx.strokeStyle = 'rgba(255,255,255,.3)';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y * TILT, r * 1.45, r * 1.45 * TILT, 0, 0, TAU);
        ctx.stroke();
        const ready = 1 - Math.min(1, p.cooldown / (info.mod === 'turbo' ? 0.4 : 1.1));
        ctx.strokeStyle = ready >= 1 ? '#fff' : color;
        ctx.beginPath();
        ctx.ellipse(p.x, p.y * TILT, r * 1.45, r * 1.45 * TILT, 0, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
        ctx.stroke();
      }
    }
    drawGlow(color, x, y, r * 2, r * 2, ghost ? 0.3 : 0.5);

    ctx.save();
    ctx.translate(x, y);
    if (p.state === 1) {
      ctx.rotate(time * 9 * (p.id % 2 ? 1 : -1));
    }
    if (ghost) {
      ctx.globalAlpha = 0.72;
    }
    const stretch = Math.min(0.2, speed / 4200) + look.squash * 0.6;
    const heading = speed > 20 ? Math.atan2(p.vy, p.vx) : 0;
    const bob = p.state === 0 ? pulse * 0.05 : 0;
    ctx.beginPath();
    const points = 28;
    for (let i = 0; i <= points; i++) {
      const angle = (i / points) * TAU;
      let px = Math.cos(angle);
      let py = Math.sin(angle);
      const wobble = 1 + stretch * Math.cos(2 * (angle - heading)) + Math.sin(angle * 3 + time * 7) * 0.012;
      if (ghost && py > 0) {
        py = py * 0.4 + 0.75 + Math.sin(px * 9 + time * 6) * 0.13;
      } else if (py > 0) {
        py *= 0.84;
      }
      px *= r * wobble * (1 + bob);
      py *= r * wobble * (1 - bob);
      if (i === 0) {
        ctx.moveTo(px, py);
      } else {
        ctx.lineTo(px, py);
      }
    }
    ctx.closePath();
    const body = ctx.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.25);
    body.addColorStop(0, shade(color, 0.45));
    body.addColorStop(0.4, color);
    body.addColorStop(1, shade(color, -0.55));
    ctx.fillStyle = body;
    ctx.fill();
    ctx.strokeStyle = alpha(theme, 0.8);
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,.55)';
    ctx.beginPath();
    ctx.ellipse(-r * 0.42, -r * 0.68, r * 0.2, r * 0.09, -0.6, 0, TAU);
    ctx.fill();
    drawHat(member?.hat ?? 0, r, color, p.id === leaderId);
    drawFace(p, look, r, time, scared);
    if (p.flags & 16) {
      ctx.fillStyle = 'rgba(170,225,255,.55)';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-r * 1.15, -r * 0.8);
      ctx.lineTo(-r * 0.3, -r * 1.3);
      ctx.lineTo(r * 0.8, -r * 1.15);
      ctx.lineTo(r * 1.2, -r * 0.2);
      ctx.lineTo(r * 1.0, r * 0.95);
      ctx.lineTo(-r * 0.9, r * 1.0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    if (p.flags & 4) {
      ctx.fillStyle = '#ff3b3b';
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(p.fx * r * 1.25, p.fy * r * 0.95 + r * 0.2, r * 0.45, 0, TAU);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    if (member && p.state !== 1) {
      const size = Math.max(15, 12 / view.scale);
      ctx.font = `700 ${size}px Bahnschrift, "Segoe UI", Roboto, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';
      ctx.lineWidth = 5;
      ctx.strokeStyle = 'rgba(11,8,32,.85)';
      ctx.globalAlpha = ghost ? 0.7 : 1;
      const labelY = y + r * (ghost ? 1.5 : 1.35) + size * 0.5;
      ctx.strokeText(member.name, x, labelY);
      ctx.fillStyle = p.id === myId ? '#fff' : shade(color, 0.4);
      ctx.fillText(member.name, x, labelY);
      ctx.globalAlpha = 1;
    }
    const bubble = bubbles.get(p.id);
    if (bubble && bubble.until > performance.now()) {
      drawBubble(bubble.text, x, y - r * 2.1);
    }
  }

  function drawBubble(text, x, y) {
    const size = Math.max(20, 15 / view.scale);
    ctx.font = `900 ${size}px "Arial Black", Roboto, sans-serif`;
    const w = ctx.measureText(text).width + size * 1.2;
    const h = size * 1.7;
    ctx.fillStyle = '#fff6e9';
    ctx.beginPath();
    ctx.moveTo(x - w / 2, y - h);
    ctx.lineTo(x + w / 2, y - h);
    ctx.lineTo(x + w / 2, y);
    ctx.lineTo(x + 9, y);
    ctx.lineTo(x, y + 14);
    ctx.lineTo(x - 9, y);
    ctx.lineTo(x - w / 2, y);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#150b26';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y - h / 2);
  }

  function drawTomato(m, time) {
    const [id, x, y] = m;
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.beginPath();
    ctx.ellipse(x, y * TILT, 12, 8, 0, 0, TAU);
    ctx.fill();
    ctx.save();
    ctx.translate(x, y * TILT - 30);
    drawGlow('#ff4b34', 0, 0, 36, 36, 0.6);
    ctx.rotate(time * 12 + id);
    ctx.fillStyle = '#ff4b34';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, TAU);
    ctx.fill();
    ctx.fillStyle = '#59c93b';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 ? 3 : 10;
      ctx.lineTo(Math.cos((i / 10) * TAU) * r, -9 + Math.sin((i / 10) * TAU) * r * 0.6);
    }
    ctx.fill();
    ctx.restore();
  }

  function drawEffects(dt) {
    for (let i = rings.length - 1; i >= 0; i--) {
      const ring = rings[i];
      ring.age += dt;
      const t = ring.age / 0.45;
      if (t >= 1) {
        rings.splice(i, 1);
      } else if (t > 0) {
        ctx.strokeStyle = alpha(ring.color, 1 - t);
        ctx.lineWidth = 16 * (1 - t);
        ctx.beginPath();
        ellipse(ring.x, ring.y, ring.size * (1 - (1 - t) ** 3));
        ctx.stroke();
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        particles.splice(i, 1);
        continue;
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const fade = 1 - p.age / p.life;
      if (p.confetti) {
        p.vz = Math.max(-230, p.vz - 300 * dt);
        p.x += Math.sin(p.age * 5 + p.size) * 60 * dt;
        ctx.save();
        ctx.translate(p.x, p.y * TILT - p.z);
        ctx.rotate(p.age * 4 + p.size);
        ctx.scale(1, Math.cos(p.age * 9 + p.size));
        ctx.globalAlpha = Math.min(1, fade * 3);
        ctx.fillStyle = p.color;
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
        continue;
      }
      p.vz -= 700 * dt;
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 2.5 * dt;
      if (p.z < 0) {
        p.z = 0;
        p.vz *= -0.4;
      }
      const y = p.y * TILT - p.z;
      if (!p.solid) {
        drawGlow(p.color, p.x, y, p.size * 3.2, p.size * 3.2, fade);
      }
      ctx.globalAlpha = fade;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, y, p.size * fade, 0, TAU);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function drawWords(dt) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    for (let i = words.length - 1; i >= 0; i--) {
      const word = words[i];
      word.age += dt;
      const t = word.age / 0.95;
      if (t >= 1) {
        words.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(word.x, word.y * TILT - word.z - t * 50);
      ctx.rotate(word.tilt);
      const pop = t < 0.15 ? mix(0.3, 1.25, t / 0.15) : mix(1.25, 1, Math.min(1, (t - 0.15) / 0.1));
      ctx.scale(pop, pop);
      ctx.globalAlpha = Math.min(1, (1 - t) * 3);
      ctx.font = `900 ${word.size}px "Arial Black", Roboto, sans-serif`;
      ctx.lineWidth = word.size * 0.25;
      ctx.strokeStyle = '#150b26';
      ctx.strokeText(word.text, 0, 0);
      ctx.fillStyle = word.color;
      ctx.fillText(word.text, 0, 0);
      ctx.restore();
    }
  }

  function drawDarkness(players, snap) {
    const g = darkness.getContext('2d');
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, darkness.width, darkness.height);
    g.fillStyle = 'rgba(4,2,14,.96)';
    g.fillRect(0, 0, darkness.width, darkness.height);
    g.globalCompositeOperation = 'destination-out';
    const light = (x, y, r) => {
      const sx = (view.x + x * view.scale) / 2;
      const sy = (view.y + y * TILT * view.scale) / 2;
      const size = (r * view.scale) / 2;
      const gradient = g.createRadialGradient(sx, sy, 0, sx, sy, size);
      gradient.addColorStop(0, 'rgba(0,0,0,1)');
      gradient.addColorStop(0.5, 'rgba(0,0,0,.8)');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      g.fillStyle = gradient;
      g.fillRect(sx - size, sy - size, size * 2, size * 2);
    };
    for (const p of players) {
      light(p.x, p.y, p.id === myId ? 240 : p.state === 0 ? 75 : 45);
    }
    for (const item of snap.i) {
      light(item[2], item[3], 70);
    }
    for (const bomb of snap.b) {
      light(bomb[1], bomb[2], 120);
    }
    for (const m of snap.m) {
      light(m[1], m[2], 70);
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.drawImage(darkness, 0, 0, width, height);
  }

  function drawWind(angle, R, time) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,.28)';
    ctx.lineWidth = 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    for (let i = 0; i < 26; i++) {
      const along = ((i * 173 + time * 900) % (R * 2.4)) - R * 1.2;
      const across = ((i * 97) % (R * 2)) - R;
      const x = cos * along - sin * across;
      const y = sin * along + cos * across;
      ctx.beginPath();
      ctx.moveTo(x, y * TILT - 40);
      ctx.lineTo(x + cos * 70, (y + sin * 70) * TILT - 40);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawStick() {
    if (stick.pointer === null) {
      return;
    }
    ctx.fillStyle = 'rgba(255,255,255,.12)';
    ctx.beginPath();
    ctx.arc(stick.x0, stick.y0, 48, 0, TAU);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath();
    ctx.arc(stick.x0 + stick.x * 48, stick.y0 + stick.y * 48, 24, 0, TAU);
    ctx.fill();
  }

  /** Dash button for phones; in fact the whole right side of the screen reacts. */
  function drawDashButton(me) {
    if (!touch || !me) {
      return;
    }
    const x = width - 68;
    const y = height - 82;
    const full = me.state === 2 ? 1.6 : info.mod === 'turbo' ? 0.4 : 1.1;
    const ready = 1 - Math.min(1, me.cooldown / full);
    ctx.fillStyle = ready >= 1 ? alpha(theme, 0.75) : 'rgba(17,11,42,.7)';
    ctx.beginPath();
    ctx.arc(x, y, 46, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = '#fff6e9';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(x, y, 46, -Math.PI / 2, -Math.PI / 2 + TAU * ready);
    ctx.stroke();
    ctx.fillStyle = '#fff6e9';
    ctx.font = '900 15px "Arial Black", Roboto, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(me.state === 2 ? 'TOMATE' : 'RUMMS', x, y);
  }

  /** Blends the two snapshots around the render time and fires events that became due. */
  function sample(now) {
    const { a, b, t } = net.sample(now, (passed) => passed.e.forEach((event) => handleEvent(event, passed)));
    const lag = b.ph === 'play' || b.ph === 'end' ? net.lag() * 0.7 : 0;
    const old = new Map(a.p.map((p) => [p[0], p]));
    const players = b.p.map((q) => {
      let p = old.get(q[0]) ?? q;
      if (Math.hypot(p[2] - q[2], p[3] - q[3]) > 130 || (p[1] === 2) !== (q[1] === 2)) {
        p = q;
      }
      // Show living rivals where they are now, not where the delayed data has them.
      const ahead = q[1] === 0 && q[0] !== myId ? lag : 0;
      return {
        id: q[0], state: q[1], x: mix(p[2], q[2], t) + q[6] * ahead, y: mix(p[3], q[3], t) + q[7] * ahead, z: mix(p[4], q[4], t), r: mix(p[5], q[5], t),
        vx: q[6], vy: q[7], flags: q[8], cooldown: q[9], fx: mix(p[10], q[10], t), fy: mix(p[11], q[11], t),
      };
    });
    const oldTomatoes = new Map(a.m.map((m) => [m[0], m]));
    const tomatoes = b.m.map((m) => {
      const before = oldTomatoes.get(m[0]) ?? m;
      return [m[0], mix(before[1], m[1], t), mix(before[2], m[2], t)];
    });
    const same = Math.abs(b.A - a.A) < 0.5 && Math.abs(b.S - a.S) < 0.5;
    return {
      snap: b, players, tomatoes,
      R: mix(a.R, b.R, t), H: a.H > 0 && b.H > 0 ? mix(a.H, b.H, t) : b.H,
      A: same ? mix(a.A, b.A, t) : b.A, S: same ? mix(a.S, b.S, t) : b.S,
    };
  }

  /** Moves the own blob one step ahead of the server. */
  function predict(state, step, snap) {
    Object.assign(state, { ix: input.x, iy: input.y });
    for (const key of ['dash', 'cooldown', 'stun']) {
      state[key] = Math.max(0, state[key] - step);
    }
    const env = environment(snap);
    motion.moveBlob(state, motion.steerBlob(state, env), env, step);
    for (const other of rivals) {
      const dx = state.x - other.x;
      const dy = state.y - other.y;
      const distance = Math.hypot(dx, dy) || 1;
      const overlap = state.r + other.r - distance;
      if (overlap > 0) {
        state.x += (dx / distance) * overlap * 0.4;
        state.y += (dy / distance) * overlap * 0.4;
      }
    }
  }

  let lastFrame = performance.now();

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.05, Math.max(0, (now - lastFrame) / 1000));
    lastFrame = now;
    const time = now / 1000;
    const pulse = calm ? 0 : (1 - ((time / BEAT) % 1)) ** 2;
    drawBackdrop(time, pulse);
    if (net.pace(now)) {
      resize();
    }
    const world = net.snaps.length > 0 && net.clock !== null
      ? sample(now)
      : { snap: { ph: 'wait', i: [], b: [], W: 0 }, players: [], tomatoes: [], R: 430, H: 0, A: 0, S: 0 };
    const { snap, players, tomatoes, R, H } = world;
    if (snap.p) {
      updateHud(snap);
    }

    const me = players.find((p) => p.id === myId);
    rivals = players.filter((p) => p !== me && p.state === 0);
    own.advance(now, dt, (state, step) => predict(state, step, snap));
    if (me && me.state === 0 && own.state) {
      const { x, y, vx, vy, fx, fy, cooldown } = own.state;
      Object.assign(me, { x, y, vx, vy, fx, fy, cooldown });
    }
    document.body.classList.toggle('out', Boolean(me) && (me.state === 2 || snap.ph === 'end'));

    view.radius = mix(view.radius, Math.max(R, 230) + 175, Math.min(1, dt * 3));
    shake = Math.max(0, shake - dt * 55);
    const jolt = calm ? 0 : shake;
    // Small screens zoom in and follow the own player instead of showing everything tiny.
    const fit = Math.min(width / (view.radius * 2), height / (view.radius * 2 * TILT + 90));
    view.scale = me ? Math.max(fit, Math.min(0.52, fit * 1.75)) : fit;
    const roomX = Math.max(0, view.radius - width / 2 / view.scale);
    const roomY = Math.max(0, view.radius + 60 - height / 2 / view.scale / TILT);
    const follow = Math.min(1, dt * 7);
    view.focusX = mix(view.focusX, me ? Math.max(-roomX, Math.min(roomX, me.x)) : 0, follow);
    view.focusY = mix(view.focusY, me ? Math.max(-roomY, Math.min(roomY, me.y)) : 0, follow);
    view.x = width / 2 - view.focusX * view.scale + (Math.random() - 0.5) * jolt * view.scale;
    view.y = height / 2 + (14 - view.focusY * TILT) * view.scale + (Math.random() - 0.5) * jolt * view.scale;
    ctx.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);

    for (let i = 0; i < 3; i++) {
      bumperKick[i] = Math.max(0, bumperKick[i] - dt * 5);
    }
    for (let i = splats.length - 1; i >= 0; i--) {
      splats[i].age += dt;
      if (splats[i].age > 9) {
        splats.splice(i, 1);
      }
    }

    const scores = [...info.players].sort((a, b) => b.score - a.score);
    const leaderId = scores.length > 0 && scores[0].score > 0 && scores[0].score > (scores[1]?.score ?? 0) ? scores[0].id : 0;
    const seen = new Set();
    for (const p of players) {
      seen.add(p.id);
      p.look = updateLook(p, dt);
    }
    for (const id of looks.keys()) {
      if (!seen.has(id)) {
        looks.delete(id);
        bubbles.delete(id);
      }
    }
    const blob = (p) => drawBlob(p, p.look, time, R, H, leaderId, pulse);
    const inHole = (p) => p.state === 1 && H > 0 && Math.hypot(p.x, p.y) < R * 0.6;
    // Players falling off the far edge disappear behind the record.
    const behind = (p) => p.state === 1 && !inHole(p) && p.y < 0;

    drawEqualizer(R, time, pulse);
    players.filter((p) => behind(p) || (p.state === 2 && p.y < 0)).forEach(blob);
    drawRecord(R, H, world.S, time, pulse, snap.ph === 'play' && R < 400);
    for (const p of players.filter(inHole)) {
      ctx.save();
      ctx.beginPath();
      // Clip only the lower half, so the head can still stick out at the start.
      ctx.rect(-H * 2, -H * 4, H * 4, H * 4);
      ctx.ellipse(0, 0, H, H * TILT, 0, 0, Math.PI);
      ctx.clip();
      blob(p);
      ctx.restore();
    }

    const standing = players.filter((p) => p.state === 0).map((p) => ({ y: p.y, draw: () => blob(p) }));
    const things = [
      ...standing,
      ...snap.i.map((item) => ({ y: item[3], draw: () => drawItem(item, time) })),
      ...snap.b.map((bomb) => ({ y: bomb[2], draw: () => drawBomb(bomb, time) })),
      ...(info.map === 'bumper' && snap.p ? drawBumpers(R, world.A) : []),
    ];
    if (info.map === 'arm' && snap.p) {
      drawArm(R, world.A);
    }
    things.sort((a, b) => a.y - b.y).forEach((thing) => thing.draw());
    players.filter((p) => (p.state === 1 && !inHole(p) && p.y >= 0) || (p.state === 2 && p.y >= 0)).forEach(blob);
    tomatoes.forEach((m) => drawTomato(m, time));
    if (info.mod === 'wind' && snap.ph === 'play') {
      drawWind(snap.W, R, time);
    }
    drawEffects(dt);
    if (info.mod === 'dark' && snap.ph === 'play') {
      drawDarkness(players, { ...snap, m: tomatoes });
      ctx.setTransform(ratio * view.scale, 0, 0, ratio * view.scale, ratio * view.x, ratio * view.y);
    }
    drawWords(dt);
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawStick();
    drawDashButton(me);
  }

  resize();
  connect();
  requestAnimationFrame(frame);
}
