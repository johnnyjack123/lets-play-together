/**
 * Browser toolkit shared by the games: connection, join screen, scores, messages and sound.
 * The server sends this function as source text, so it must not use anything from this module's scope.
 *
 * @param {{room: string, net: any, names: string[], champion: string, onMessage?: (message: any) => void, onInfo?: (info: any) => void,
 *   music?: boolean, onJoin?: () => void, beforeJoin?: () => void, onLost?: () => void}} options - Room name, netcode, texts and callbacks. With `music` the sound button gets a step for effects only.
 * @returns {any} Helpers and live state used by the individual games.
 */
export function createKit(options) {
  const COLORS = [
    '#ff3d8b', '#2fe6d0', '#ffcf3a', '#7b6cff', '#ff7a2f', '#8df04a', '#39b0ff', '#e05cff',
    '#ff5454', '#f5f0e6', '#1fc47e', '#ffa3c4', '#b98d5e', '#9fdcff', '#c8c22e', '#8f9bb8',
  ];
  const $ = (id) => document.getElementById(id);
  const pick = (list) => list[Math.floor(Math.random() * list.length)];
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
  const kit = {
    $, pick, store, COLORS, myId: 0, info: { players: [] }, roster: new Map(), net: options.net,
    touch: matchMedia('(pointer: coarse)').matches,
    calm: matchMedia('(prefers-reduced-motion: reduce)').matches,
    colorOf: (id) => COLORS[kit.roster.get(id)?.color ?? 9],
    nameOf: (id) => kit.roster.get(id)?.name ?? 'Jemand',
  };
  let wantsToPlay = false;
  let kicked = false;

  /* ---------- Connection ---------- */

  let socket = null;
  let stream = null;
  let useStream = new URLSearchParams(location.search).has('stream');
  let queue = [];
  let posting = false;

  kit.send = (message) => {
    if (socket && socket.readyState === 1) {
      socket.send(JSON.stringify(message));
    } else if (stream && stream.id) {
      if (message.t === 'i') {
        // Only the latest control input matters.
        queue = queue.filter((entry) => entry.t !== 'i');
      }
      queue.push(message);
      flush();
    }
  };

  async function flush() {
    if (posting || queue.length === 0 || !stream) {
      return;
    }
    posting = true;
    const batch = queue;
    queue = [];
    try {
      await fetch(`/send/${stream.id}`, { method: 'POST', body: JSON.stringify(batch) });
    } catch {
      // The event stream notices the lost connection and reconnects.
    }
    posting = false;
    flush();
  }

  // A lobby is a separate room of the same game.
  const lobbyCode = new URLSearchParams(location.search).get('lobby');
  const roomPath = options.room + (lobbyCode ? `~${encodeURIComponent(lobbyCode)}` : '');
  const pagePath = location.pathname + (lobbyCode ? `?lobby=${encodeURIComponent(lobbyCode)}` : '');

  function connect() {
    if (useStream) {
      const source = new EventSource(`/stream/${roomPath}`);
      stream = { id: '', source };
      source.onmessage = (event) => receive(JSON.parse(event.data));
      source.onerror = () => {
        source.close();
        stream = null;
        queue = [];
        lost();
      };
      return;
    }
    let opened = false;
    socket = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/${roomPath}`);
    socket.onopen = () => {
      opened = true;
    };
    socket.onmessage = (event) => receive(JSON.parse(event.data));
    socket.onclose = () => {
      // Some phones refuse secure WebSockets with a self-signed certificate.
      if (!opened && location.protocol === 'https:') {
        useStream = true;
      }
      lost();
    };
  }

  function lost() {
    kit.net.reset();
    kit.myId = 0;
    options.onLost?.();
    if (!kicked) {
      $('status').textContent = 'Keine Verbindung zum Server, neuer Versuch läuft …';
      if (wantsToPlay) {
        kit.banner('Verbindung weg', 'Ich versuche es gleich noch mal');
      }
      setTimeout(connect, 1000);
      checkSession();
    }
  }

  /** The server closes the connection when the session ends; then only signing in again helps. */
  function checkSession() {
    fetch('/account').then((response) => response.json()).then(({ name }) => {
      if (!name) {
        location.href = `/konto?zu=${encodeURIComponent(pagePath)}`;
      }
    }).catch(() => {});
  }

  /** Stops being a player but stays connected, for devices that only show something. */
  kit.stepBack = () => {
    wantsToPlay = false;
    kit.myId = 0;
  };

  function requestJoin() {
    kit.send({ t: 'join', name: $('name').value });
  }

  function receive(message) {
    if (message.t === 's') {
      kit.net.push(message);
    } else if (message.t === 'info') {
      kit.info = message;
      kit.roster = new Map(message.players.map((p) => [p.id, p]));
      $('botButton').textContent = message.bots ? 'Bots an' : 'Bots aus';
      renderScores();
      renderPodium();
      options.onInfo?.(message);
    } else if (message.t === 'hi') {
      if (stream) {
        stream.id = message.stream;
      }
      if (kit.server && kit.server.build !== message.build) {
        if (wantsToPlay) {
          store.set('sessionStorage', 'rs-rejoin', location.pathname);
        }
        location.reload();
        return;
      }
      kit.server = message;
      if (store.get('sessionStorage', 'rs-rejoin') === location.pathname) {
        // The page was reloaded because of an update, so continue without asking again.
        wantsToPlay = true;
        addEventListener('pointerdown', kit.startAudio, { once: true });
      }
      store.set('sessionStorage', 'rs-rejoin', '');
      $('status').textContent = '';
      kit.banner('', '');
      $('lobby').textContent = `Lobby von ${message.lobby}, Schwierigkeit: ${message.level}`;
      if (message.name) {
        // This saved game belongs to a fixed group, so the name is fixed as well.
        $('name').value = message.name;
      }
      $('name').readOnly = Boolean(message.name);
      if (wantsToPlay) {
        requestJoin();
      }
    } else if (message.t === 'you') {
      kit.myId = message.id;
      $('join').hidden = true;
      $('hud').hidden = false;
      $('botButton').hidden = false;
      $('name').blur();
      renderScores();
      options.onJoin?.();
    } else if (message.t === 'denied') {
      kicked = true;
      wantsToPlay = false;
      $('go').disabled = true;
      $('status').textContent = message.text;
      $('join').hidden = false;
      $('hud').hidden = true;
      kit.banner('', '');
      if ($('game')) {
        // The menus of a running game would cover the explanation.
        $('game').hidden = true;
      }
    } else if (message.t === 'full' || message.t === 'bye') {
      wantsToPlay = false;
      kicked = message.t === 'bye';
      $('join').hidden = false;
      $('hud').hidden = true;
      $('status').textContent = kicked
        ? message.text ?? 'Du spielst schon in einem anderen Tab. Zum Übernehmen Seite neu laden.'
        : 'Alles voll (16 Leute). Versuch es gleich noch mal.';
    }
    options.onMessage?.(message);
  }

  let lastControl = '';
  let lastControlAt = 0;
  /**
   * Sends the steering input at once when it changes and otherwise 25 times per second.
   * The steady traffic also keeps the radio of phones from falling asleep between packets.
   */
  kit.control = (x, y, force = false) => {
    const now = performance.now();
    const key = `${x} ${y}`;
    if (kit.myId && (force || (key !== lastControl && now - lastControlAt > 12) || now - lastControlAt > 40)) {
      lastControl = key;
      lastControlAt = now;
      kit.send({ t: 'i', x, y, n: Math.round(now) });
    }
  };

  setInterval(() => {
    $('ping').textContent = kit.myId && kit.net.wire >= 0 ? `Netz ${kit.net.wire} ms` : '';
  }, 1000);

  /* ---------- HUD ---------- */

  kit.element = (tag, text) => {
    const node = document.createElement(tag);
    node.textContent = text;
    return node;
  };

  function row(tag, player, prefix) {
    const node = document.createElement(tag);
    const dot = document.createElement('i');
    dot.style.background = COLORS[player.color];
    if (prefix) {
      node.append(kit.element('span', prefix));
    }
    const name = kit.element('span', player.name);
    if (player.note) {
      name.append(kit.element('small', player.note));
    }
    node.append(dot, name, kit.element('b', player.score));
    return node;
  }

  function renderScores() {
    const sorted = [...kit.info.players].sort((a, b) => b.score - a.score);
    const limit = innerWidth < 620 || innerHeight < 560 ? 4 : 10;
    $('scores').replaceChildren(...sorted.filter((p, i) => i < limit || p.id === kit.myId).map((p) => {
      const node = row('li', p, sorted.indexOf(p) >= limit ? `${sorted.indexOf(p) + 1}.` : '');
      node.className = p.id === kit.myId ? 'me' : '';
      return node;
    }));
  }

  let podiumShown = false;
  function renderPodium() {
    const data = kit.info.podium;
    $('podium').hidden = !data || !kit.myId;
    if (data && !podiumShown) {
      kit.play('win');
      $('champion').textContent = options.champion.replace('{a}', data.ranking[0].name);
      $('champion').style.color = COLORS[data.ranking[0].color];
      $('ranking').replaceChildren(...data.ranking.slice(0, 5).map((p, i) => row('li', p, `${i + 1}.`)));
      $('awards').replaceChildren(...data.awards.map((text) => kit.element('div', text)));
    }
    podiumShown = Boolean(data);
  }

  function pop(node, className) {
    node.classList.remove(className);
    void node.offsetWidth;
    node.classList.add(className);
  }

  kit.banner = (head, sub) => {
    const node = $('banner');
    if (node.children[0].textContent !== head || node.children[1].textContent !== sub) {
      node.children[0].textContent = head;
      node.children[1].textContent = sub;
      pop(node, 'pop');
    }
  };

  kit.count = (text) => {
    const node = $('count');
    if (node.firstChild.textContent !== text) {
      node.firstChild.textContent = text;
      node.classList.toggle('go', text === 'LOS!');
      pop(node, 'pop');
      if (text) {
        kit.play(text === 'LOS!' ? 'go' : 'tick');
      }
    }
  };

  kit.hint = (text) => {
    const node = $('hint');
    node.hidden = !text;
    if (node.textContent !== text) {
      node.textContent = text;
    }
  };

  kit.feed = (text) => {
    const node = kit.element('div', text);
    $('feed').append(node);
    while ($('feed').children.length > 4) {
      $('feed').firstChild.remove();
    }
    setTimeout(() => node.remove(), 4000);
  };

  kit.vibrate = (pattern) => navigator.vibrate?.(pattern);

  /* ---------- Sound ---------- */

  const audio = { ctx: null, on: store.get('localStorage', 'rs-sound') !== 'off', music: store.get('localStorage', 'rs-music') !== 'off', master: null, noise: null };
  kit.audio = audio;

  kit.startAudio = () => {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (audio.ctx || !Context) {
      audio.ctx?.resume();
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
  };

  function envelope(volume, at, duration) {
    const gain = audio.ctx.createGain();
    gain.gain.setValueAtTime(volume, at);
    gain.gain.exponentialRampToValueAtTime(0.0008, at + duration);
    gain.connect(audio.master);
    return gain;
  }

  kit.tone = (from, to, duration, type, volume, delay = 0) => {
    const at = audio.ctx.currentTime + delay;
    const osc = audio.ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + duration);
    osc.connect(envelope(volume, at, duration));
    osc.start(at);
    osc.stop(at + duration);
  };

  kit.hiss = (filterType, from, to, duration, volume, delay = 0) => {
    const at = audio.ctx.currentTime + delay;
    const source = audio.ctx.createBufferSource();
    source.buffer = audio.noise;
    const filter = audio.ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(from, at);
    filter.frequency.exponentialRampToValueAtTime(to, at + duration);
    source.connect(filter);
    filter.connect(envelope(volume, at, duration));
    source.start(at, Math.random() * 0.3);
    source.stop(at + duration);
  };

  kit.effects = {
    tick: () => kit.tone(520, 520, 0.12, 'square', 0.12),
    go: () => kit.tone(1040, 1040, 0.35, 'square', 0.14),
    win: () => [523, 659, 784, 1047, 784, 1047].forEach((f, i) => kit.tone(f, f, 0.22, 'square', 0.1, i * 0.11)),
    item: () => [660, 880, 1320].forEach((f, i) => kit.tone(f, f, 0.12, 'square', 0.08, i * 0.06)),
  };

  kit.play = (name, value) => {
    if (audio.ctx && audio.on && audio.ctx.state === 'running' && !document.hidden) {
      kit.effects[name](value);
    }
  };

  /* ---------- Buttons ---------- */

  $('name').value = store.get('localStorage', 'rs-name') || pick(options.names);
  fetch('/account').then((response) => response.json()).then(({ name }) => {
    const before = store.get('localStorage', 'rs-account');
    if (name && !$('name').readOnly && (!store.get('localStorage', 'rs-name') || (before && before !== name))) {
      // Somebody else has signed in on this device and should not play under the old name.
      $('name').value = name;
    }
    store.set('localStorage', 'rs-account', name);
  }).catch(() => {});
  $('joinForm').addEventListener('submit', (event) => {
    event.preventDefault();
    if (!$('name').readOnly) {
      store.set('localStorage', 'rs-name', $('name').value);
    }
    wantsToPlay = true;
    kit.startAudio();
    options.beforeJoin?.();
    requestJoin();
  });
  $('botButton').addEventListener('click', () => {
    kit.send({ t: 'bots' });
    $('botButton').blur();
  });
  const showSound = () => {
    const quiet = options.music && !audio.music;
    $('soundButton').textContent = !audio.on ? '🔇' : quiet ? '🔉' : '🔊';
    $('soundButton').ariaLabel = $('soundButton').title = !audio.on ? 'Ton ist aus' : quiet ? 'Nur Effekte, Musik ist aus' : options.music ? 'Musik und Effekte sind an' : 'Ton ist an';
  };
  showSound();
  $('soundButton').addEventListener('click', () => {
    if (options.music && audio.on && audio.music) {
      audio.music = false;
    } else {
      audio.on = !audio.on;
      audio.music ||= Boolean(options.music) && audio.on;
    }
    store.set('localStorage', 'rs-sound', audio.on ? 'on' : 'off');
    store.set('localStorage', 'rs-music', audio.music ? 'on' : 'off');
    if (audio.master) {
      audio.master.gain.value = audio.on ? 0.7 : 0;
    }
    showSound();
    if (options.music) {
      kit.feed($('soundButton').title);
    }
    $('soundButton').blur();
  });
  addEventListener('contextmenu', (event) => event.preventDefault());
  addEventListener('resize', renderScores);

  connect();
  return kit;
}
