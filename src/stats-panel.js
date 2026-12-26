/**
 * Window with the contributions of everybody, for games with a `Tally`. The server sends this function as source text,
 * so it must not use anything from this module's scope.
 *
 * @param {any} kit - Browser toolkit of the game.
 * @param {{title: string, periods: string[], metrics: [number, string][], describe: (values: number[], format: (value: number) => string) => string[]}} options -
 *   Heading, names of the current, previous and all runs, index and name of the counters to sort by, and further lines about a player.
 * @returns {{open: () => void, onMessage: (message: any) => void}} Opens the window; `onMessage` needs all messages of the server.
 */
export function createStats(kit, { title, periods, metrics, describe }) {
  const { $, element, colorOf } = kit;
  const PERIODS = ['run', 'last', 'total'];
  let list = null;
  let period = 'run';
  let metric = metrics[0][0];
  let timer = 0;

  const node = (tag, className, text = '') => {
    const made = element(tag, text);
    made.className = className;
    return made;
  };
  const format = (value) => (value >= 1e5
    ? value.toLocaleString('de-DE', { notation: 'compact', maximumFractionDigits: 1 })
    : value.toLocaleString('de-DE', { maximumFractionDigits: value < 100 ? 1 : 0 }));

  const panel = node('div', 'overlay stats');
  panel.hidden = true;
  const box = node('div', 'panel');
  const rows = node('div', 'statRows');
  const tabs = (entries, choose) => {
    const bar = node('div', 'statTabs');
    bar.append(...entries.map(([key, text]) => {
      const button = element('button', text);
      button.type = 'button';
      button.addEventListener('click', () => {
        choose(key);
        render();
      });
      button.dataset.choice = key;
      return button;
    }));
    return bar;
  };
  const times = tabs(PERIODS.map((key, index) => [key, periods[index]]), (key) => {
    period = key;
  });
  const kinds = tabs(metrics, (key) => {
    metric = key;
  });
  const close = element('button', 'Weiterspielen');
  close.type = 'button';
  close.className = 'statClose';
  close.addEventListener('click', () => toggle(false));
  box.append(node('h2', 'big', title), times, kinds, rows, close);
  panel.append(box);
  document.body.append(panel);
  panel.addEventListener('click', (event) => {
    if (event.target === panel) {
      toggle(false);
    }
  });

  const opener = node('button', 'tool', '📊');
  opener.id = 'statsButton';
  opener.type = 'button';
  opener.ariaLabel = opener.title = 'Statistik (Taste T)';
  opener.addEventListener('click', () => {
    toggle(true);
    opener.blur();
  });
  $('game').append(opener);

  function render() {
    for (const [bar, chosen] of [[times, period], [kinds, metric]]) {
      for (const button of bar.children) {
        button.setAttribute('aria-pressed', button.dataset.choice === String(chosen));
      }
    }
    if (!list) {
      rows.replaceChildren(element('p', 'Moment, wird gezählt.'));
      return;
    }
    const shown = list.map((entry) => ({ ...entry, values: entry[period] }))
      .filter(({ id, values }) => values.some((value) => value > 0) || (id && period === 'run'))
      .sort((a, b) => b.values[metric] - a.values[metric]);
    const all = shown.reduce((sum, { values }) => sum + values[metric], 0);
    if (shown.length === 0) {
      rows.replaceChildren(element('p', 'Hier gibt es noch nichts zu zählen.'));
      return;
    }
    rows.replaceChildren(...shown.map(({ id, name, values }, index) => {
      const share = all > 0 ? values[metric] / all : 0;
      const row = node('div', `stat ${id || period !== 'run' ? '' : 'away'}`);
      const head = element('header', `${index + 1}. ${name}`);
      head.append(element('span', `${format(values[metric])} (${Math.round(share * 100)} %)`));
      const track = node('div', 'statBar');
      const fill = element('i', '');
      fill.style.background = id ? colorOf(id) : '#8b8399';
      fill.style.width = `${share * 100}%`;
      track.append(fill);
      row.append(head, track, ...describe(values, format).map((line) => element('p', line)));
      return row;
    }));
  }

  function toggle(open) {
    panel.hidden = !open;
    clearInterval(timer);
    if (open) {
      render();
      kit.send({ t: 'stats' });
      timer = setInterval(() => kit.send({ t: 'stats' }), 1000);
    }
  }

  addEventListener('keydown', (event) => {
    if (!kit.myId || event.repeat || event.target instanceof HTMLInputElement || event.ctrlKey || event.metaKey || event.altKey) {
      return;
    }
    if (event.code === 'KeyT' || (event.code === 'Escape' && !panel.hidden)) {
      toggle(panel.hidden);
    }
  });

  return {
    open: () => toggle(true),
    onMessage(message) {
      if (message.t === 'stats') {
        list = message.list;
        if (!panel.hidden) {
          render();
        }
      }
    },
  };
}
