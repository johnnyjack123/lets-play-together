/**
 * Page of a lobby: people, choice of game and saved game, common start. Runs in the browser after `runSocial`.
 *
 * @param {Record<string, string>} DIFFICULTY_TEXTS - What the difficulty changes, by game.
 */
export function runLobby(DIFFICULTY_TEXTS) {
  const { element, button, link, sure, person, statusText, post, act, refresh, invite, openPanel, onData } = window.social;
  const $ = (id) => document.getElementById(id);
  const query = new URLSearchParams(location.search);
  const code = query.get('lobby');

  /** Back to where the friends are, otherwise to the own lobby. A game from the menu is always chosen in the own one. */
  async function goHome() {
    const result = query.has('spiel') ? await post('own', { game: query.get('spiel') }) : await post('home');
    if (result.link) {
      location.replace(result.link);
    } else {
      $('problem').textContent = result.error;
    }
  }

  if (!code) {
    goHome();
    return;
  }

  let round = null;
  let current = null;
  /* Not empty as long as the group still has to be confirmed */
  let question = '';
  let entered = false;
  /* The question before the first start has been answered for this saved game */
  let asked = '';

  function closed(text, ...tools) {
    $('open').hidden = true;
    $('problem').replaceChildren(element('p', text), ...tools, button('Zur Lobby', '', goHome));
  }

  async function run(action, body) {
    const result = await act(action, body);
    $('message').textContent = result.error;
    return result;
  }

  async function start() {
    const result = await run('start', { code });
    if (result.link) {
      location.href = result.link;
    }
  }

  function renderPeople({ lobby, friends }) {
    $('people').replaceChildren(...lobby.members.map((member) => {
      const sub = member.state === 'invited' ? 'eingeladen' : member.kind ? statusText(member) : member.here ? 'ist hier' : member.status === 'offline' ? 'offline' : 'woanders';
      return person(member.name + (member.me ? ' (du)' : ''), member.state === 'owner' ? `Gastgeber, ${sub}` : sub, member.kind ? 'game' : member.here ? 'online' : 'offline',
        ...(lobby.mine && !member.me ? [sure('Rauswerfen', 'Sicher?', () => run('kick', { code, id: member.id }))] : []));
    }));
    const inside = new Set(lobby.members.map(({ id }) => id));
    const order = ['game', 'online', 'offline'];
    const others = friends.filter(({ id, state }) => state === 'friend' && !inside.has(id)).sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
    $('inviting').hidden = !lobby.mine;
    $('others').replaceChildren(...others.map((friend) => person(friend.name, statusText(friend), friend.status, button('Einladen', '', () => invite(friend)))));
    if (others.length === 0) {
      $('others').append(element('p', friends.some(({ state }) => state === 'friend') ? 'Alle deine Freunde sind schon dabei.' : 'Du hast hier noch keine Freunde.'));
    }
  }

  function renderSaves({ lobby }) {
    $('saves').hidden = !lobby.saves;
    if (!lobby.saves) {
      return;
    }
    $('saveList').replaceChildren(...lobby.saves.map((save) => {
      const row = element('div', '', save.chosen ? 'row chosen' : 'row');
      const info = element('div', '');
      info.append(element('strong', save.name), element('small', save.locked ? `🔒 Feste Gruppe: ${save.people}` : save.people ? `gespielt von ${save.people}` : 'noch nicht gespielt'));
      row.append(info);
      if (save.chosen) {
        row.append(element('span', 'Ausgewählt', 'badge'));
      } else if (lobby.mine) {
        row.append(button('Auswählen', '', () => run('choose', { id: save.id })));
      }
      if (lobby.mine) {
        row.append(sure('Löschen', 'Für immer weg?', () => run('delete', { id: save.id })));
      }
      return row;
    }));
    $('newSave').hidden = !lobby.mine;
  }

  onData((data) => {
    const { lobby, games, lobbies } = data;
    if (lobby.error) {
      closed(lobby.error);
      return;
    }
    if (!lobby.inside) {
      if (entered) {
        closed('Du bist inzwischen in einer anderen Lobby.', button('Wieder hierher', 'second', () => location.reload()));
      }
      return;
    }
    round ??= lobby.round;
    const outside = lobby.members.filter(({ id, state, here }) => lobby.crew && !lobby.crew.includes(id) && state !== 'invited' && here);
    const excluded = outside.some(({ me }) => me);
    if (excluded) {
      round = lobby.round;
    } else if (lobby.round > round) {
      // The host has started, so everybody who waits here follows.
      location.href = `/${lobby.game}?lobby=${code}`;
      return;
    }
    current = lobby;
    $('open').hidden = false;
    $('title').textContent = lobby.mine ? 'Deine Lobby' : `Lobby von ${lobby.owner}`;
    renderPeople(data);
    renderSaves(data);
    for (const tile of document.querySelectorAll('[data-game]')) {
      tile.setAttribute('aria-pressed', String(tile.dataset.game === lobby.game));
      tile.disabled = !lobby.mine;
    }
    for (const choice of document.querySelectorAll('[data-level]')) {
      choice.setAttribute('aria-pressed', String(Number(choice.dataset.level) === lobby.level));
      choice.disabled = !lobby.mine;
    }
    $('levelText').textContent = DIFFICULTY_TEXTS[lobby.game];
    $('start').textContent = lobby.mine ? `${games[lobby.game]} starten` : lobby.members.some(({ kind }) => kind === lobby.game) ? `Mitspielen: ${games[lobby.game]}` : 'Schon mal reingehen';
    const save = lobby.saves?.find(({ chosen }) => chosen);
    const present = lobby.members.filter(({ state, here, me }) => state !== 'invited' && (here || me)).map(({ name }) => name).join(', ');
    // The group is fixed for good, so the host confirms it once.
    question = lobby.mine && lobby.fixes && !lobby.crew ? `${save?.id ?? ''} ${present}` : '';
    if (question && asked === question) {
      $('start').textContent = `Ja, mit dieser Gruppe starten: ${present}`;
    }
    $('start').disabled = excluded;
    $('waiting').textContent = excluded ? 'Du gehörst nicht zur Gruppe dieses Spielstands. Der Gastgeber kann einen neuen Spielstand anlegen.'
      : lobby.mine && outside.length > 0 ? `Nicht in diesem Spielstand: ${outside.map(({ name }) => name).join(', ')}. Damit alle mitspielen können, leg unter „Spielstand“ einen neuen an.`
      : question ? `Mit dem ersten Start steht die Gruppe für diesen Spielstand fest: ${present}. Später kann niemand mehr dazukommen.`
      : lobby.mine ? '' : `${lobby.owner} sucht das Spiel aus und startet. Du kommst dann automatisch mit.`;
    $('access').value = lobby.access;
    $('settings').hidden = !lobby.mine;
    $('guest').hidden = lobby.mine;
    const more = lobbies.filter((other) => other.code !== code);
    $('more').hidden = more.length === 0;
    $('moreList').replaceChildren(...more.map((other) => {
      const row = element('div', '', 'row');
      const info = element('div', '');
      info.append(element('strong', other.mine ? 'Deine Lobby' : `Lobby von ${other.owner}`), element('small', `${games[other.game]}, ${other.present === 0 ? 'gerade leer' : other.present === 1 ? '1 Person da' : `${other.present} Leute da`}`));
      row.append(info, link('Hingehen', `/lobby?lobby=${other.code}`));
      return row;
    }));
  });

  for (const tile of document.querySelectorAll('[data-game]')) {
    tile.addEventListener('click', () => run('game', { code, game: tile.dataset.game }));
  }
  for (const choice of document.querySelectorAll('[data-level]')) {
    choice.addEventListener('click', () => run('level', { code, level: Number(choice.dataset.level) }));
  }
  $('start').addEventListener('click', () => {
    if (question && asked !== question) {
      asked = question;
      refresh(true);
    } else if (current.mine) {
      start();
    } else {
      location.href = `/${current.game}?lobby=${code}`;
    }
  });
  $('newSave').addEventListener('submit', async (event) => {
    event.preventDefault();
    const result = await run('create', { game: current.game, name: $('saveName').value });
    if (!result.code) {
      $('saveName').value = '';
    }
  });
  $('access').addEventListener('change', () => run('access', { code, access: $('access').value }));
  $('findFriends').addEventListener('click', openPanel);
  $('leave').addEventListener('click', async () => {
    await post('leave', { code });
    goHome();
  });
  // Entering counts from the moment the new state is there; until then an older answer may still arrive.
  post('enter', { code }).then(async () => {
    await refresh(true);
    entered = true;
  });
}
