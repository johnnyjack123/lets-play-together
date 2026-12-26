/**
 * Friends menu and invitations on every page. Runs in the browser and must not use anything outside of this function.
 * Offers its helpers to other scripts as `window.social`.
 */
export function runSocial() {
  const code = new URLSearchParams(location.search).get('lobby') ?? '';
  const room = location.pathname.slice(1);
  const inGame = document.getElementById('stage') !== null;
  const TEXTS = {
    NOBODY: 'Das hat nicht geklappt. Seid ihr noch befreundet?',
    YOURSELF: 'Mit dir selbst bist du hoffentlich schon befreundet.',
    TOO_MANY: 'Mehr Freunde passen nicht auf die Liste.',
    TOO_MANY_SAVES: 'Mehr als 12 Spielstände pro Spiel gehen nicht. Lösch erst einen.',
    TOO_MANY_WISHES: 'Du hast schon 10 offene Ideen. Warte, bis der Admin sie gelesen hat.',
    TOO_FAST: 'Nicht so schnell, gleich geht es weiter.',
    ELSEWHERE: 'Du bist gerade in einer anderen Lobby.',
    CLOSED: 'Diese Lobby ist für dich nicht offen.',
  };
  const listeners = [];
  const postponed = new Set();
  let data = null;
  let last = '';
  let firstRound = null;

  /* ---------- Helpers ---------- */

  function element(tag, text, className = '') {
    const node = document.createElement(tag);
    node.textContent = text;
    node.className = className;
    return node;
  }

  function button(text, className, onClick) {
    const node = element('button', text, `small ${className}`);
    node.type = 'button';
    node.addEventListener('click', onClick);
    return node;
  }

  function link(text, href, className = '') {
    const node = element('a', text, `button small ${className}`);
    node.href = href;
    return node;
  }

  /** Buttons with consequences need a second tap. */
  function sure(text, question, onClick) {
    const node = button(text, 'second', () => {
      if (node.dataset.sure) {
        onClick();
      } else {
        node.dataset.sure = 'yes';
        node.textContent = question;
      }
    });
    return node;
  }

  /** Round picture with the first letter and a dot for the status. */
  function face(name, status = '') {
    let hue = 0;
    for (const letter of name) {
      hue = (hue * 31 + letter.codePointAt(0)) % 360;
    }
    const node = element('span', [...name][0]?.toUpperCase() ?? '?', `face ${status}`);
    node.style.background = `hsl(${hue} 55% 42%)`;
    node.ariaHidden = 'true';
    return node;
  }

  function person(name, sub, status, ...tools) {
    const row = element('div', '', 'row');
    const info = element('div', '');
    info.append(element('strong', name), element('small', sub));
    row.append(face(name, status), info, ...tools);
    return row;
  }

  const statusText = ({ status, kind }) => (kind ? `spielt ${data.games[kind]}` : status === 'offline' ? 'offline' : 'online');

  async function post(action, body = {}) {
    try {
      const response = await fetch(`/social/${action}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
      const result = await response.json();
      return { ...result, error: result.code ? TEXTS[result.code] ?? 'Das hat nicht geklappt. Versuch es noch mal.' : '' };
    } catch {
      return { code: 'OFFLINE', error: 'Keine Verbindung zum Server.' };
    }
  }

  async function act(action, body) {
    const result = await post(action, body);
    say(result.error);
    await refresh(true);
    return result;
  }

  /* ---------- Friends menu ---------- */

  /** Menu that slides over the right side of the page. */
  function drawer(id, title) {
    const node = element('aside', '', 'friends');
    node.id = id;
    node.hidden = true;
    node.ariaLabel = title;
    const head = element('header', '');
    head.append(element('h2', title), button('Schließen', 'second', () => {
      node.hidden = true;
    }));
    node.append(head);
    document.body.append(node);
    return node;
  }

  const panel = drawer('friendsPanel', 'Freunde');
  const search = document.createElement('input');
  Object.assign(search, { type: 'search', maxLength: 14, placeholder: 'Kontoname suchen', autocomplete: 'off', spellcheck: false, ariaLabel: 'Freunde hinzufügen' });
  search.autocapitalize = 'off';
  const found = element('div', '');
  const message = element('div', '', 'message');
  message.role = 'status';
  const lists = element('div', '');
  panel.append(element('p', 'Such den Kontonamen und schick eine Anfrage. Erst wenn sie angenommen ist, könnt ihr zusammen spielen.'), search, found, message, lists);
  const toasts = element('div', '', 'toasts');
  toasts.id = 'toasts';
  toasts.ariaLive = 'polite';
  document.body.append(toasts);

  function say(text, ...more) {
    message.replaceChildren(text, ...more);
  }

  function openPanel() {
    newsPanel.hidden = true;
    panel.hidden = false;
    refresh(true);
  }

  /* ---------- News ---------- */

  const newsPanel = drawer('newsPanel', 'Benachrichtigungen');
  const newsList = element('div', '');
  const clearNews = button('Alle löschen', 'second', () => act('read', { remove: true }));
  newsPanel.append(newsList, clearNews);
  /** Stay highlighted while the menu is open, although the server already counts them as read. */
  let highlighted = new Set();

  async function openNews() {
    panel.hidden = true;
    newsPanel.hidden = false;
    highlighted = new Set((data?.news ?? []).filter(({ fresh }) => fresh).map(({ id }) => id));
    await act('read');
  }

  function ago(at) {
    const minutes = Math.floor((Date.now() - at) / 60000);
    if (minutes < 60) {
      return minutes < 1 ? 'gerade eben' : `vor ${minutes} min`;
    }
    return minutes < 1440 ? `vor ${Math.floor(minutes / 60)} h` : new Date(at).toLocaleDateString('de-DE');
  }

  function renderNews() {
    newsList.replaceChildren(...data.news.map(({ id, kind, who, name, at, fresh }) => {
      const tools = [];
      let text = { asked: 'möchte mit dir befreundet sein', accepted: 'hat deine Anfrage angenommen', invited: 'hat dich in die Lobby eingeladen', joined: 'hat mit deinem Einladungscode ein Konto erstellt', wish: 'hat eine Idee geschickt', done: 'hat deine Idee umgesetzt' }[kind];
      const invitation = kind === 'invited' ? data.invitations.find(({ ownerId }) => ownerId === who) : null;
      if (kind === 'asked' && data.friends.some((friend) => friend.id === who && friend.state === 'asks')) {
        tools.push(button('Annehmen', '', () => act('accept', { id: who })), button('Ablehnen', 'second', () => act('unfriend', { id: who })));
      } else if (kind === 'asked') {
        text = 'und du seid jetzt befreundet';
      } else if (invitation) {
        tools.push(link('Rein da', `/lobby?lobby=${invitation.code}`), button('Ablehnen', 'second', () => act('leave', { code: invitation.code })));
      }
      if (kind === 'wish') {
        tools.push(link('Ansehen', '/verwaltung#ideen'));
      }
      const node = person(name, `${text}, ${ago(at)}`, '', ...tools);
      node.classList.toggle('new', fresh || highlighted.has(id));
      return node;
    }));
    if (data.news.length === 0) {
      newsList.append(element('p', 'Nichts Neues. Hier siehst du Freundschaftsanfragen, Zusagen und Einladungen.'));
    }
    clearNews.hidden = data.news.length === 0;
  }

  async function runSearch() {
    const name = search.value;
    if (name.trim().length < 2) {
      found.replaceChildren();
      return;
    }
    const result = await post('search', { name });
    if (name !== search.value) {
      return;
    }
    const again = async (action, body) => {
      await act(action, body);
      runSearch();
    };
    found.replaceChildren(...(result.found ?? []).map((other) => person(other.name, { friend: 'ihr seid befreundet', asked: 'Anfrage läuft', asks: 'möchte mit dir befreundet sein' }[other.state] ?? '', '',
      ...(other.state === '' ? [button('Anfragen', '', () => again('friend', { name: other.name }))] : other.state === 'asks' ? [button('Annehmen', '', () => again('accept', { id: other.id }))] : []))));
    if (!found.firstChild) {
      found.append(element('p', 'Kein Konto mit diesem Namen gefunden.'));
    }
  }
  let typing = 0;
  search.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(runSearch, 250);
  });

  async function invite(friend) {
    const result = await act('invite', { id: friend.id });
    if (!result.code) {
      say(`${friend.name} ist in deine Lobby eingeladen. `, ...(data.lobby?.mine ? [] : [link('Zur Lobby', result.link)]));
    }
    return result;
  }

  function renderPanel() {
    const groups = [
      ['Neue Anfragen', ({ state }) => state === 'asks'], ['Im Spiel', ({ status }) => status === 'game'], ['Online', ({ status }) => status === 'online'],
      ['Offline', ({ status }) => status === 'offline'], ['Verschickte Anfragen', ({ state }) => state === 'asked'],
    ];
    lists.replaceChildren(...groups.flatMap(([title, belongs]) => {
      const members = data.friends.filter(belongs);
      return members.length === 0 ? [] : [element('h3', `${title} (${members.length})`), ...members.map((friend) => {
        if (friend.state === 'asks') {
          return person(friend.name, 'möchte mit dir befreundet sein', '', button('Annehmen', '', () => act('accept', { id: friend.id })), button('Ablehnen', 'second', () => act('unfriend', { id: friend.id })));
        }
        if (friend.state === 'asked') {
          return person(friend.name, 'hat noch nicht geantwortet', '', button('Zurückziehen', 'second', () => act('unfriend', { id: friend.id })));
        }
        return person(friend.name, statusText(friend), friend.status, ...(friend.link ? [link(friend.kind ? 'Mitspielen' : 'Zur Lobby', friend.link)] : []),
          button('Einladen', friend.link ? 'second' : '', () => invite(friend)), sure('Entfernen', 'Sicher?', () => act('unfriend', { id: friend.id })));
      })];
    }));
    if (data.friends.length === 0) {
      lists.append(element('p', 'Noch niemand da. Such oben nach einem Kontonamen.'));
    }
  }

  /* ---------- Invitations ---------- */

  function toast(name, text, ...tools) {
    const node = person(name, text, '', ...tools);
    node.classList.add('toast');
    return node;
  }

  function later(key) {
    return button('Später', 'second', () => {
      postponed.add(key);
      renderToasts();
    });
  }

  function renderToasts() {
    const list = [];
    for (const { code: target, owner, game } of data.invitations) {
      if (target !== code && !postponed.has(target) && newsPanel.hidden) {
        list.push(toast(owner, `lädt dich in die Lobby ein: ${data.games[game]}`, link('Rein da', `/lobby?lobby=${target}`), button('Ablehnen', 'second', () => act('leave', { code: target }))));
      }
    }
    for (const { id, name, state } of data.friends) {
      if (state === 'asks' && !postponed.has(id) && panel.hidden && newsPanel.hidden) {
        list.push(toast(name, 'möchte mit dir befreundet sein', button('Annehmen', '', () => act('accept', { id })), later(id)));
      }
    }
    const { lobby } = data;
    if (lobby && !lobby.error) {
      firstRound ??= lobby.round;
      const key = `round${lobby.round}`;
      if (inGame && lobby.round > firstRound && lobby.game !== room && !postponed.has(key)) {
        list.push(toast(lobby.owner, `startet ${data.games[lobby.game]}`, link('Mitkommen', `/${lobby.game}?lobby=${code}`), later(key)));
      }
    }
    toasts.replaceChildren(...list);
  }

  /* ---------- Chat ---------- */

  /** Sounds for shouts in the chat, all made by the browser. Muted together with the sound of the games. */
  function createShouts() {
    let ctx = null;
    let noise = null;
    const muted = () => {
      try {
        return localStorage.getItem('rs-sound') === 'off';
      } catch {
        return false;
      }
    };
    const wake = () => {
      if (!ctx) {
        ctx = new AudioContext();
        noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
        noise.getChannelData(0).forEach((_, i, samples) => {
          samples[i] = Math.random() * 2 - 1;
        });
      }
      if (ctx.state === 'suspended') {
        ctx.resume();
      }
    };
    // Browsers only allow sound after the first touch or key.
    for (const type of ['pointerdown', 'keydown']) {
      addEventListener(type, wake, true);
    }
    const shape = (at, duration, volume) => {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(volume, at + 0.012);
      gain.gain.setValueAtTime(volume, at + duration * 0.55);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + duration);
      gain.connect(ctx.destination);
      return gain;
    };
    const tone = (from, to, duration, type, volume, delay = 0) => {
      const at = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(from, at);
      osc.frequency.exponentialRampToValueAtTime(to, at + duration);
      osc.connect(shape(at, duration, volume));
      osc.start(at);
      osc.stop(at + duration);
    };
    const hiss = (type, from, to, duration, volume, delay = 0) => {
      const at = ctx.currentTime + delay;
      const source = ctx.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.setValueAtTime(from, at);
      filter.frequency.exponentialRampToValueAtTime(to, at + duration);
      source.connect(filter).connect(shape(at, duration, volume));
      source.start(at, Math.random() * 0.5);
      source.stop(at + duration);
    };
    const repeat = (count, make) => Array.from({ length: count }, (_, i) => i).forEach(make);
    const sounds = {
      troete: () => [466, 470, 588].forEach((f) => tone(f, f * 0.98, 0.7, 'sawtooth', 0.09)),
      applaus: () => repeat(38, () => hiss('bandpass', 900 + Math.random() * 1600, 1100, 0.05, 0.22, Math.random() * 1.5)),
      badumm: () => {
        tone(190, 120, 0.13, 'triangle', 0.5);
        tone(140, 80, 0.16, 'triangle', 0.5, 0.17);
        hiss('highpass', 6000, 4500, 0.6, 0.2, 0.42);
      },
      posaune: () => {
        [311, 294, 277].forEach((f, i) => tone(f, f * 0.97, 0.3, 'sawtooth', 0.12, i * 0.33));
        tone(262, 208, 1, 'sawtooth', 0.13, 1);
      },
      falsch: () => [98, 104].forEach((f) => tone(f, f, 0.6, 'square', 0.1)),
      tada: () => {
        [392, 523, 659].forEach((f) => tone(f, f, 0.12, 'sawtooth', 0.06));
        [523, 659, 784, 1047].forEach((f) => tone(f, f, 0.75, 'sawtooth', 0.06, 0.17));
      },
      sirene: () => repeat(3, (i) => {
        tone(620, 980, 0.24, 'square', 0.07, i * 0.5);
        tone(980, 620, 0.24, 'square', 0.07, i * 0.5 + 0.25);
      }),
      lachen: () => repeat(6, (i) => tone(520 - i * 26, 330 - i * 16, 0.12, 'triangle', 0.3, i * 0.15)),
      pups: () => repeat(9, (i) => tone(118 - i * 6, 74 - i * 3, 0.075, 'sawtooth', 0.2, i * 0.062)),
      grille: () => repeat(3, (i) => repeat(4, (j) => tone(4300, 4400, 0.035, 'sine', 0.09, i * 0.45 + j * 0.055))),
      kuh: () => {
        tone(150, 196, 0.3, 'sawtooth', 0.13);
        tone(196, 122, 0.85, 'sawtooth', 0.13, 0.28);
      },
      gong: () => [131, 197, 331, 419].forEach((f, i) => tone(f, f * 0.99, 2 - i * 0.35, 'sine', 0.2 / (i + 1))),
      ja: () => [660, 880].forEach((f, i) => tone(f, f, 0.12, 'triangle', 0.25, i * 0.1)),
      nee: () => [330, 233].forEach((f, i) => tone(f, f, 0.2, 'square', 0.08, i * 0.18)),
      pfiff: () => {
        tone(1300, 2300, 0.16, 'sine', 0.18);
        tone(2300, 1100, 0.3, 'sine', 0.18, 0.2);
      },
      tick: () => repeat(4, (i) => tone(i % 2 ? 900 : 1200, 800, 0.05, 'square', 0.08, i * 0.28)),
      boing: () => tone(130, 620, 0.4, 'sine', 0.35),
    };
    return {
      muted,
      play(name) {
        if (Object.hasOwn(sounds, name) && ctx?.state === 'running' && !muted() && !document.hidden) {
          sounds[name]();
        }
      },
    };
  }

  /** Chat of the lobby: a part of the lobby page, and in all games at the bottom left. */
  function createChat() {
    const PHRASES = [['👍 Ja!', 'ja'], ['👎 Nee', 'nee'], ['😂', 'lachen'], ['Nice!', 'tada'], ['Hilfe!', 'sirene'], ['Kommt her!', 'pfiff'], ['Wartet kurz', 'tick'], ['Nochmal!', 'boing']];
    const SOUNDS = [
      ['📯 Tröte', 'troete'], ['👏 Applaus', 'applaus'], ['🥁 Ba-dumm-tss', 'badumm'], ['🎺 Wah-wah', 'posaune'], ['❌ Falsch', 'falsch'], ['🎉 Tada', 'tada'],
      ['🤣 Haha', 'lachen'], ['💨 Pups', 'pups'], ['🦗 Stille', 'grille'], ['🐮 Muh', 'kuh'], ['🔔 Gong', 'gong'], ['🚨 Alarm', 'sirene'],
    ];
    const FRESH = 9000;
    const slot = document.getElementById('chat');
    const tools = document.getElementById('tools');
    if (!code || (!slot && !tools)) {
      return { show() {} };
    }
    const shouts = createShouts();
    const known = new Set();
    let loaded = false;
    let unread = 0;
    let line = null;
    let view = 'phrases';
    const box = element('div', '', slot ? 'chat' : 'chat over');
    const log = element('div', '', 'log');
    log.role = 'log';
    log.tabIndex = 0;
    log.ariaLabel = 'Nachrichten';
    log.append(element('p', 'Noch keine Nachrichten.', 'none'));
    const note = element('div', '', 'message');
    note.role = 'status';
    const form = document.createElement('form');
    const input = document.createElement('input');
    Object.assign(input, { maxLength: 200, placeholder: 'Nachricht an alle', autocomplete: 'off', enterKeyHint: 'send', ariaLabel: 'Nachricht an alle in der Lobby' });
    form.append(input, element('button', 'Senden'));

    /** Buttons that send something right away, also with the number keys. */
    function board(entries) {
      const node = element('div', '', 'quick');
      node.append(...entries.map(([text, sound], index) => {
        const choice = element('button', text);
        choice.type = 'button';
        choice.dataset.quick = index < 10 ? (index + 1) % 10 : '';
        choice.addEventListener('click', () => {
          choice.blur();
          send(text, sound);
          // Several sounds in a row are half the fun, so the soundboard stays open.
          if (view === 'phrases') {
            toggle(false);
          }
        });
        return choice;
      }));
      return node;
    }

    const idea = document.createElement('form');
    idea.className = 'idea';
    const wish = document.createElement('textarea');
    Object.assign(wish, { maxLength: 500, rows: 3, placeholder: 'Was fehlt? Was nervt? Was wäre lustig?', ariaLabel: 'Deine Idee für die Spiele' });
    idea.append(element('p', 'Geht direkt an den Admin, nicht in den Chat.'), wish, element('button', 'Idee abschicken'));
    idea.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (!wish.value.trim()) {
        return;
      }
      const result = await post('wish', { text: wish.value, game: slot ? '' : room });
      note.textContent = result.error || 'Danke, ist notiert!';
      if (!result.error) {
        wish.value = '';
        setTimeout(() => {
          note.textContent = '';
        }, 4000);
      }
    });

    const views = { phrases: ['Sprüche', board(PHRASES)], sounds: ['🔊 Sounds', board(SOUNDS)], idea: ['💡 Idee', idea] };
    const tabs = element('div', '', 'chatTabs');
    for (const [key, [title]] of Object.entries(views)) {
      const tab = element('button', title);
      tab.type = 'button';
      tab.dataset.view = key;
      tab.addEventListener('click', () => {
        choose(key);
        tab.blur();
      });
      tabs.append(tab);
    }

    function choose(key) {
      view = key;
      note.textContent = '';
      for (const tab of tabs.children) {
        tab.setAttribute('aria-pressed', String(tab.dataset.view === key));
      }
      for (const [name, [, node]] of Object.entries(views)) {
        node.hidden = name !== key;
      }
      form.hidden = log.hidden = key === 'idea';
      if (key === 'sounds' && shouts.muted()) {
        note.textContent = 'Bei dir ist der Ton aus, die anderen hören es trotzdem.';
      }
    }

    box.append(log, tabs, ...Object.values(views).map(([, node]) => node), form, note);
    choose('phrases');
    const says = element('div', '', 'says');
    document.body.append(says);

    async function send(text, sound = '') {
      const result = await post('say', { code, text, sound });
      note.textContent = result.error;
      if (result.error && !slot && box.hidden) {
        bubble({ name: '', text: result.error }, true);
      }
      if (line?.readyState !== WebSocket.OPEN) {
        refresh(true);
      }
      return !result.error;
    }

    function entry({ name, text }) {
      const node = element('p', '');
      node.append(...(name ? [element('strong', `${name}: `)] : []), text);
      return node;
    }

    /** Adds a line at the bottom left. The latest ones stay there, only less conspicuous after a while. */
    function bubble(message, live) {
      const node = entry(message);
      says.append(node);
      while (says.children.length > 5) {
        says.firstChild.remove();
      }
      if (live) {
        node.className = 'fresh';
        setTimeout(() => {
          node.className = '';
          if (!message.name) {
            node.remove();
          }
        }, FRESH);
      }
    }

    /** Adds messages that are not there yet; they can arrive twice, by the connection and by the regular updates. */
    function show(messages, live = true) {
      for (const message of messages.filter(({ id }) => !known.has(id))) {
        known.add(message.id);
        const atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 40;
        log.querySelector('.none')?.remove();
        log.append(entry(message));
        if (atEnd) {
          log.scrollTop = log.scrollHeight;
        }
        if (!slot) {
          bubble(message, live);
        }
        if (live) {
          shouts.play(message.sound);
          unread += slot || !box.hidden || message.who === data?.id ? 0 : 1;
        }
      }
      badge('#chatButton', unread);
    }

    function toggle(open) {
      if (slot) {
        return;
      }
      box.hidden = !open;
      if (open) {
        unread = 0;
        badge('#chatButton', unread);
        log.scrollTop = log.scrollHeight;
      } else {
        input.blur();
        wish.blur();
      }
      place();
    }

    /** Keeps the chat above the bars of each game and out of the way of menus. */
    function place() {
      const visible = (selector) => [...document.querySelectorAll(selector)].map((node) => node.getBoundingClientRect()).filter(({ width, height }) => width > 0 && height > 0);
      const { left, right } = says.getBoundingClientRect();
      const reach = Math.max(right, left + Math.min(330, innerWidth * 0.6));
      const bars = visible('#build, #dock, #tabs, #emotes, #brakeButton, #hint, #ready, #readyButton').filter((bar) => bar.left < reach && bar.top > innerHeight * 0.4);
      const own = Number.parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--chat-bottom')) || 0;
      says.style.bottom = `${Math.max(24, own, ...bars.map((bar) => innerHeight - bar.top + 6))}px`;
      says.hidden = !box.hidden;
      says.classList.toggle('quiet', visible('#camp, .sheet, #tree, .overlay').some((menu) => menu.left < reach));
      // The keyboard of phones covers the bottom of the page.
      const seen = window.visualViewport;
      box.style.bottom = seen ? `${Math.max(10, innerHeight - seen.height - seen.offsetTop + 10)}px` : '';
    }

    function listen() {
      line = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/chat~${encodeURIComponent(code)}`);
      line.onmessage = (event) => show([JSON.parse(event.data)]);
      // Without a connection the regular updates still bring the messages, only later.
      line.onclose = () => setTimeout(listen, 5000);
    }

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text) {
        return;
      }
      input.value = '';
      if (await send(text)) {
        toggle(false);
      } else {
        input.value ||= text;
      }
    });
    if (slot) {
      slot.append(box);
    } else {
      box.hidden = true;
      document.body.append(box);
      const opener = element('button', '💬', 'tool');
      opener.id = 'chatButton';
      opener.ariaLabel = opener.title = 'Chat (Taste C), Sounds (Taste V)';
      opener.addEventListener('click', () => {
        toggle(box.hidden);
        opener.blur();
      });
      tools.prepend(opener);
      setInterval(place, 400);
      window.visualViewport?.addEventListener('resize', place);
      // Before the games, because they use the same keys.
      addEventListener('keydown', (event) => {
        const typing = event.target instanceof HTMLInputElement || event.target instanceof HTMLTextAreaElement;
        if (event.ctrlKey || event.metaKey || event.altKey || (typing && !box.contains(event.target))) {
          return;
        }
        if (typing) {
          event.stopImmediatePropagation();
          if (event.code === 'Escape') {
            toggle(false);
          }
          return;
        }
        const choice = /^(?:Digit|Numpad)(\d)$/.exec(event.code);
        const wanted = { KeyC: 'phrases', KeyV: 'sounds' }[event.code];
        if (wanted && !event.repeat) {
          const close = !box.hidden && view === wanted;
          choose(wanted);
          toggle(!close);
        } else if (!box.hidden && event.code === 'Escape') {
          toggle(false);
        } else if (!box.hidden && event.code === 'Enter' && !(event.target instanceof HTMLButtonElement)) {
          (view === 'idea' ? wish : input).focus();
        } else if (!box.hidden && choice) {
          if (!event.repeat) {
            views[view][1].querySelector(`[data-quick="${choice[1]}"]`)?.click();
          }
        } else {
          return;
        }
        event.preventDefault();
        event.stopImmediatePropagation();
      }, true);
    }
    listen();
    return {
      show(messages) {
        show(messages, loaded);
        loaded = true;
      },
    };
  }

  /* ---------- Updates ---------- */

  function badge(selector, count) {
    for (const node of document.querySelectorAll(selector)) {
      node.querySelector('b')?.remove();
      if (count > 0) {
        node.append(element('b', count));
      }
    }
  }

  async function refresh(force = false) {
    let text;
    try {
      const response = await fetch(`/social${code ? `?lobby=${encodeURIComponent(code)}` : ''}`);
      if (response.status === 401) {
        location.href = `/konto?zu=${encodeURIComponent(location.pathname + location.search)}`;
        return;
      }
      text = await response.text();
      if (text === last && !force) {
        return;
      }
      const next = JSON.parse(text);
      if (data && data.id !== next.id) {
        // Somebody else signed in with this browser, so this page belongs to the wrong account.
        location.href = '/';
        return;
      }
      data = next;
    } catch {
      // The server is restarting; the next attempt follows anyway.
      return;
    }
    const changed = text !== last;
    last = text;
    renderPanel();
    if (changed && !panel.hidden && search.value) {
      runSearch();
    }
    renderToasts();
    renderNews();
    chat.show(data.lobby?.chat ?? []);
    badge('[data-friends]', data.friends.filter(({ state }) => state === 'asks').length);
    badge('[data-news]', data.news.filter(({ fresh }) => fresh).length);
    if (document.getElementById('account')) {
      document.getElementById('account').textContent = `Angemeldet: ${data.name}`;
    }
    listeners.forEach((listener) => listener(data));
  }

  for (const [selector, open] of [['[data-friends]', openPanel], ['[data-news]', openNews]]) {
    for (const node of document.querySelectorAll(selector)) {
      node.addEventListener('click', (event) => {
        event.preventDefault();
        open();
      });
    }
  }
  if (code) {
    for (const node of document.querySelectorAll('[data-lobby]')) {
      node.href = `/lobby?lobby=${encodeURIComponent(code)}`;
    }
  }
  if (location.hash === '#freunde') {
    openPanel();
  }

  const chat = createChat();

  window.social = {
    element, button, link, sure, person, statusText, post, act, refresh, invite, openPanel,
    /** Calls the listener with the current state and after every change. */
    onData(listener) {
      listeners.push(listener);
      if (data) {
        listener(data);
      }
    },
  };
  refresh();
  setInterval(refresh, inGame ? 5000 : 2500);
}
