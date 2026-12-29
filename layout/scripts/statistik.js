// All aggregates are computed by club_stats.py. Here we only format, sort and draw.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const { people, pairs, books, max } = JSON.parse(byId('club-data').textContent);
  if (!people.length) {
    byId('no-reviews').hidden = false;
    return;
  }
  const compact = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 2 });
  const decimal = new Intl.NumberFormat('da-DK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const fmt = n => n == null ? '–' : decimal.format(n).replace('-', '−');
  const points = n => compact.format(n);
  const count = n => n === 1 ? '1 bog' : n + ' bøger';
  const percentage = (n, scale = max) => (n / scale * 100) + '%';
  const member = name => people.find(p => p.name === name);
  const pairFor = (a, b) => pairs.find(p => p.people.includes(a) && p.people.includes(b));
  const names = people.map(p => p.name);
  const first = byId('reader-a');
  const second = byId('reader-b');
  const choice = byId('pick-book');
  let chosenPair, previousA, previousB, memberMetric = 'mean', pairMetric = 'correlation';

  function el(tag, className = '', text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function picture(src, style, alt = '') {
    const image = el('img', style);
    image.src = src;
    image.alt = alt;
    image.decoding = 'async';
    return image;
  }
  function avatar(person) {
    return person.photo ? picture(person.photo, 'portrait') : el('span', 'portrait', person.name[0]);
  }
  function bookLink(book, label) {
    const a = el('a', 'book-title', label || book.title);
    a.href = book.url;
    return a;
  }
  function switcher(id, change) {
    const group = byId(id);
    group.addEventListener('click', event => {
      const current = event.target.closest('button');
      if (!current) return;
      for (const button of group.children) {
        button.setAttribute('aria-pressed', String(current === button));
      }
      change(current.value);
    });
  }

  // Personal rating profiles. The optional common set is local to this chart.
  const common = byId('common');
  const shareCount = people[0].shared.count;
  byId('common-label').hidden = !shareCount || shareCount === books.length;
  byId('common-label').append(` (${shareCount})`);
  function memberChart() {
    const container = byId('member-bars');
    container.replaceChildren();
    const data = people.map(p => common.checked ? { ...p, ...p.shared } : p)
      .sort((a, b) => b[memberMetric] - a[memberMetric]);
    const scale = memberMetric === 'mean' ? max : Math.max(5, Math.ceil(data[0].sd / 2) * 2);
    function inspect(p) {
      for (const bar of container.children) {
        bar.setAttribute('aria-pressed', String(bar.dataset.name === p.name));
      }
      byId('member-note').textContent =
        `${p.name} giver ${points(p.low)}–${points(p.high)} point. Medianen er ${points(p.median)}.`;
    }
    for (const p of data) {
      const row = el('button', 'member-row');
      row.type = 'button';
      row.dataset.name = p.name;
      const name = el('span', 'reader', p.name);
      name.append(el('small', '', count(p.count)));
      const track = el('span', 'track');
      const fill = el('span', 'bar');
      fill.style.width = percentage(p[memberMetric], scale);
      track.append(fill);
      row.append(avatar(p), name, track, el('strong', '', fmt(p[memberMetric])));
      row.addEventListener('click', () => inspect(p));
      row.addEventListener('focus', () => inspect(p));
      row.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') inspect(p); });
      container.append(row);
    }
    inspect(data[0]);
  }
  switcher('member-metric', value => { memberMetric = value; memberChart(); });
  common.addEventListener('change', memberChart);

  // The matrix doubles as a shortcut to a comparison. The count stays visible
  // on hover and focus so that correlations with few shared books are legible.
  function matrix() {
    const box = byId('matrix');
    const correlation = pairMetric === 'correlation';
    const note = byId('matrix-note');
    const table = el('table', 'heatmap');
    table.setAttribute('aria-label', correlation ? 'Korrelationer' : 'Gennemsnitlige pointforskelle');
    const header = table.createTHead().insertRow();
    header.append(el('th'));
    for (const name of names) {
      const col = el('th', '', name);
      col.scope = 'col';
      header.append(col);
    }
    const grid = table.createTBody();
    const valid = pairs.filter(p => p[pairMetric] != null);
    const largestGap = Math.max(1, ...valid.map(p => p.gap));
    const closest = valid.sort((a, b) => correlation ? b.correlation - a.correlation : a.gap - b.gap)[0];
    function describe(pair) {
      if (!pair) return 'Der er endnu for få fælles bedømmelser.';
      const who = pair.people.join(' og ');
      const value = pair[pairMetric];
      const detail = value == null ? 'ingen værdi' :
        (correlation ? 'r = ' + fmt(value) : fmt(value) + ' point i forskel');
      return `${who} · ${count(pair.count)} · ${detail}`;
    }
    function reset() { note.textContent = describe(closest); }
    for (const a of names) {
      const row = grid.insertRow();
      const label = el('th', '', a);
      label.scope = 'row';
      row.append(label);
      for (const b of names) {
        const cell = row.insertCell();
        if (a === b) {
          cell.textContent = '–';
          continue;
        }
        const pair = pairFor(a, b);
        const value = pair[pairMetric];
        const tile = el('button', 'tile', fmt(value));
        tile.type = 'button';
        tile.setAttribute('aria-label', `Sammenlign ${a} og ${b}. ${describe(pair)}`);
        tile.setAttribute('aria-controls', 'sammenlign');
        if (value != null) {
          const strength = correlation ? Math.abs(value) : 1 - value / largestGap;
          const negative = correlation && value < 0;
          const color = negative ? '213, 133, 87' : '130, 180, 64';
          tile.style.backgroundColor = `rgba(${color}, ${0.12 + 0.88 * strength})`;
        }
        const show = () => { note.textContent = describe(pair); };
        tile.addEventListener('mouseenter', show);
        tile.addEventListener('focus', show);
        tile.addEventListener('blur', reset);
        tile.addEventListener('click', () => {
          choosePair(a, b);
          byId('compare-title').focus({ preventScroll: true });
          byId('sammenlign').scrollIntoView({ block: 'start' });
        });
        cell.append(tile);
      }
    }
    table.addEventListener('mouseleave', reset);
    box.replaceChildren(table);
    reset();
  }
  switcher('pair-metric', value => { pairMetric = value; matrix(); });
  

  function choosePair(a, b) {
    chosenPair = pairFor(a, b);
    previousA = a;
    previousB = b;
    first.value = a;
    second.value = b;
    const pair = chosenPair;
    for (const [side, name] of [['a', a], ['b', b]]) {
      const stats = pair.summary[name];
      byId('avatar-' + side).replaceChildren(avatar(member(name)));
      const summary = byId('summary-' + side);
      if (stats.count) {
        summary.replaceChildren(el('span', '', 'Snit ' + fmt(stats.mean)), el('span', '', 'Std.afv. ' + fmt(stats.sd)));
      } else {
        summary.textContent = 'Ingen fælles bøger';
      }
    }
    const summary = byId('pair-summary');
    summary.replaceChildren();
    byId('pair-data').hidden = !pair.count;
    if (!pair.count) {
      summary.append(el('p', '', `${a} og ${b} har endnu ikke bedømt de samme bøger.`));
      return;
    }
    const measures = [
      ['Fælles bøger', pair.count], ['Forskel i snit', fmt(pair.gap)],
      ['Korrelation', fmt(pair.correlation)], ['Ens bedømmelser', pair.same],
    ];
    const list = el('dl', 'measures');
    for (const [label, value] of measures) {
      const box = el('div');
      box.append(el('dt', '', label), el('dd', '', value));
      list.append(box);
    }
    summary.append(list);
    if (pair.correlation == null) {
      summary.append(el('p', 'note', pair.count < 3
        ? 'Vi viser først korrelationen fra tre fælles bøger.'
        : 'Korrelationen er ikke defineret, når alle en læsers point er ens.'));
    }

    choice.replaceChildren();
    for (const row of pair.rows) choice.add(new Option(books[row.book].title, row.book));
    pairTable(a, b);
    plot(a, b);
    showBook(pair.rows[0].book);
  }

  function pairTable(a, b) {
    const table = el('table', 'shared-books');
    const header = table.createTHead().insertRow();
    for (const title of ['Bog', a, b, 'Forskel']) {
      const col = el('th', '', title);
      col.scope = 'col';
      header.append(col);
    }
    const body = table.createTBody();
    for (const item of chosenPair.rows) {
      const row = body.insertRow();
      const book = books[item.book];
      row.insertCell().append(bookLink(book));
      for (const value of [book.scores[a], book.scores[b], item.gap]) {
        row.insertCell().textContent = points(value);
      }
    }
    byId('all-pair-label').textContent = chosenPair.count === 1 ?
      'Se den fælles bog' : `Se alle ${chosenPair.count} fælles bøger`;
    byId('pair-list').replaceChildren(table);
  }

  function plot(a, b) {
    const area = byId('scatter');
    area.replaceChildren();
    area.append(el('span', 'axis-x', a), el('span', 'axis-y', b));
    for (let tick = 0; tick <= max; tick += 5) {
      const x = el('span', 'tick-x', tick);
      const y = el('span', 'tick-y', tick);
      x.style.left = y.style.bottom = percentage(tick);
      area.append(x, y);
    }
    // A diagonal and crosshairs stay aligned at every screen width.
    const ns = 'http://www.w3.org/2000/svg';
    const lines = document.createElementNS(ns, 'svg');
    lines.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(ns, 'line');
    for (const [key, val] of Object.entries({ x1: '0%', y1: '100%', x2: '100%', y2: '0%' })) {
      path.setAttribute(key, val);
    }
    lines.append(path);
    area.append(lines, el('span', 'cross-x'), el('span', 'cross-y'));

    // Identical coordinates share one dot. Each click cycles through its books.
    const locations = new Map();
    for (const item of chosenPair.rows) {
      const book = books[item.book];
      const key = [book.scores[a], book.scores[b]].join('/');
      if (!locations.has(key)) locations.set(key, []);
      locations.get(key).push(item.book);
    }
    for (const ids of locations.values()) {
      const { scores } = books[ids[0]];
      const dot = el('button', 'point', ids.length > 1 ? ids.length : '');
      dot.type = 'button';
      dot.style.left = percentage(scores[a]);
      dot.style.bottom = percentage(scores[b]);
      dot.dataset.books = ids.join(' ');
      dot.setAttribute('aria-label', ids.map(id => books[id].title).join(', ') +
        `. ${a} ${points(scores[a])} point, ${b} ${points(scores[b])} point.`);
      dot.setAttribute('aria-controls', 'book-detail');
      const inspect = () => { if (!ids.includes(Number(choice.value))) showBook(ids[0]); };
      dot.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') inspect(); });
      dot.addEventListener('focus', inspect);
      dot.addEventListener('click', () => {
        const next = (ids.indexOf(Number(choice.value)) + 1) % ids.length;
        showBook(ids[next]);
      });
      area.append(dot);
    }
  }

  function showBook(id) {
    const { rows } = chosenPair;
    const book = books[id];
    const row = rows.find(item => item.book === id);
    choice.value = String(id);
    for (const button of byId('find-book').children) {
      button.setAttribute('aria-pressed', String(chosenPair.picks[button.value] === id));
    }
    const area = byId('scatter');
    for (const dot of area.querySelectorAll('.point')) {
      dot.setAttribute('aria-pressed', String(dot.dataset.books.split(' ').includes(String(id))));
    }
    area.style.setProperty('--x', percentage(book.scores[first.value]));
    area.style.setProperty('--y', percentage(book.scores[second.value]));
    const detail = byId('book-detail');
    const left = picture(book.cover, 'selected-cover');
    const info = el('div', 'selected-info');
    let relation = 'Forskel';
    if (row.gap === 0) relation = 'Samme bedømmelse';
    else if (row.gap === rows[0].gap) relation = 'Størst forskel';
    else if (row.gap === rows[rows.length - 1].gap) relation = 'Mindst forskel';
    if (chosenPair.picks.favourite === id) relation = 'Fælles favorit';
    const title = el('h3', '', book.title);
    info.append(el('p', 'relation', relation), title, el('p', 'author', book.author));
    for (const name of [first.value, second.value]) {
      const rating = el('p', 'individual', name);
      rating.append(el('strong', '', points(book.scores[name]) + ' / ' + max));
      info.append(rating);
    }
    info.append(el('p', 'gap', row.gap === 0 ? 'Helt enige' : points(row.gap) + ' point til forskel'));
    const link = bookLink(book, 'Se bedømmelserne');
    info.append(link);
    detail.replaceChildren(left, info);
  }

  function setupComparison() {
    if (!pairs.length) {
      byId('sammenlign').hidden = true;
      document.querySelector('.pair-chart').hidden = true;
      return;
    }
    matrix();
    for (const name of names) {
      first.add(new Option(name, name));
      second.add(new Option(name, name));
    }
    // Picking the other reader swaps the axes, so a reader can never face themself.
    first.addEventListener('change', () => {
      choosePair(first.value, first.value === second.value ? previousA : second.value);
    });
    second.addEventListener('change', () => {
      choosePair(first.value === second.value ? previousB : first.value, second.value);
    });
    choice.addEventListener('change', () => showBook(Number(choice.value)));
    for (const button of byId('find-book').children) {
      button.addEventListener('click', () => showBook(chosenPair.picks[button.value]));
    }
    const featured = [...pairs].sort((a, b) => b.count - a.count || b.gap - a.gap)[0];
    choosePair(...featured.people);
  }


  // Every row can be expanded to see the individual ratings behind the range.
  const more = byId('more-books');
  const order = byId('book-sort');
  const ranked = books.filter(book => book.count > 1);
  function rangeChart() {
    if (!ranked.length) {
      byId('spredning').hidden = true;
      return;
    }
    const metric = order.value;
    const measure = metric === 'low' ? 'sd' : metric;
    const sorted = ranked.slice().sort((a, b) => metric === 'low' ? a.sd - b.sd : b[measure] - a[measure]);
    const lead = sorted[0];
    const lows = Object.keys(lead.scores).filter(name => lead.scores[name] === lead.low);
    const highs = Object.keys(lead.scores).filter(name => lead.scores[name] === lead.high);
    const join = values => new Intl.ListFormat('da-DK').format(values);
    let note;
    if (metric === 'mean') {
      note = ` fik ${fmt(lead.mean)} point i snit fra ${lead.count} læsere.`;
    } else if (lead.range === 0) {
      note = ` fik ${points(lead.low)} point af alle ${lead.count} læsere.`;
    } else {
      note = ` fik ${points(lead.low)} point af ${join(lows)} og ${points(lead.high)} af ${join(highs)}. Det er ${points(lead.range)} point til forskel.`;
    }
    byId('spread-note').replaceChildren(el('strong', '', lead.title), note);
    const all = more.getAttribute('aria-expanded') === 'true';
    more.hidden = ranked.length <= 5;
    more.textContent = all ? 'Vis færre bøger' : `Vis alle ${ranked.length} bøger`;
    const list = byId('book-ranges');
    list.replaceChildren();
    for (const book of sorted.slice(0, all ? undefined : 5)) {
      const row = el('details', 'spread-row');
      const heading = el('summary', 'spread-grid');
      const title = el('span', 'spread-title');
      const cover = picture(book.cover, 'thumbnail');
      cover.loading = 'lazy';
      const text = el('span', '', book.title);
      text.append(el('small', '', `${book.count} læsere`));
      title.append(cover, text);
      const chart = el('span', 'endpoints');
      const track = el('span', 'track');
      const range = el('span', 'range');
      range.style.left = percentage(book.low);
      range.style.width = percentage(book.range);
      track.append(range);
      chart.append(el('span', '', points(book.low)), track, el('span', '', points(book.high)));
      heading.append(title, chart);
      for (const [field, label] of [['mean', 'Snit'], ['sd', 'Std.afv.'], ['range', 'Forskel']]) {
        const value = el('span', 'spread-value' + (field === measure ? ' sorted' : ''));
        value.append(el('small', '', label), el('span', '', field === 'range' ? points(book.range) : fmt(book[field])));
        heading.append(value);
      }
      const detail = el('div', 'spread-detail');
      for (const [name, score] of Object.entries(book.scores).sort((a, b) => a[1] - b[1])) {
        const item = el('span', '', name + ' ');
        item.append(el('strong', '', points(score)));
        detail.append(item);
      }
      detail.append(bookLink(book, 'Se bogen'));
      row.append(heading, detail);
      list.append(row);
    }
  }
  more.addEventListener('click', () => {
    const expanded = more.getAttribute('aria-expanded') === 'true';
    more.setAttribute('aria-expanded', String(!expanded));
    rangeChart();
    if (expanded) byId('spredning').scrollIntoView({ block: 'start' });
  });
  order.addEventListener('change', rangeChart);

  memberChart();
  setupComparison();
  rangeChart();
  byId('charts').hidden = false;
})();
