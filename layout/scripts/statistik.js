// All aggregates are computed by club_stats.py. Here we only format, sort and draw.
(() => {
  'use strict';
  const byId = id => document.getElementById(id);
  const { people, pairs, books, max, map, selectors, differences, goodreadsPairs = [] } = JSON.parse(byId('club-data').textContent);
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

  function bookStats() {
    function bookChart() {
      const { x, y, dx, dy, groups } = map;
      const plot = byId('map-plot');
      const side = byId('map-side');
      const hint = byId('map-hint');
      const select = byId('locate');
      const categories = {
        winners: ['Sikre vindere', 'Højt snit og stor enighed.'],
        chances: ['Chancen værd', 'Højt snit, men delte meninger.'],
        risks: ['Risikable valg', 'Lavt snit og stor uenighed.'],
        misses: ['Fælles skuffelser', 'Lavt snit og stor enighed.'],
        middle: ['Midt i feltet', 'Tæt på midten i både snit og spredning.'],
      };
      const ids = books.map((_, i) => i).filter(i => books[i].count > 1);
      const category = [];
      for (const [key, list] of Object.entries(groups)) {
        if (key !== 'middle') for (const id of list) category[id] = key;
      }
      const dots = [];
      const buttons = byId('book-map').querySelectorAll('button[data-group]');
      let selected = null, lastGroup;
      const metrics = book => 'Snit ' + fmt(book.mean) + ' · Std.afv. ' + fmt(book.sd);
      const regionName = key => categories[key][0];
      byId('cutoffs').textContent = 'Medianer ' + fmt(x) + ' og ' + fmt(y);

      // Keep some space around the observed range so adjacent scores stay legible.
      const means = ids.map(i => books[i].mean);
      const spreads = ids.map(i => books[i].sd);
      const left = Math.min(...means, x - 4) - 1;
      const right = Math.max(...means, x + 3) + 2;
      const minX = Math.floor(Math.min(left, x - (right - x) * .45) / 2) * 2;
      const maxX = Math.ceil(Math.max(right, x + (x - left) * .45) / 2) * 2;
      const highest = Math.max(...spreads, y + 1);
      const maxY = Math.max(4, Math.ceil(highest + Math.max(1.3, highest * .19)));
      const bottomPad = Math.max(0, Math.ceil(maxY * .19 - Math.min(...spreads)));
      const atX = n => percentage(n - minX, maxX - minX);
      const atY = n => percentage(n + bottomPad, maxY + bottomPad);
      plot.style.setProperty('--split-x', atX(x));
      plot.style.setProperty('--split-y', atY(y));
      const middle = plot.querySelector('[data-group="middle"]');
      middle.style.left = atX(x - dx);
      middle.style.bottom = atY(Math.max(0, y - dy));
      middle.style.width = percentage(2 * dx, maxX - minX);
      middle.style.height = percentage(dy + Math.min(y, dy), maxY + bottomPad);
      function tick(axis, n, pos) {
        const t = el('span', 'tick-' + axis, points(n));
        t.style[axis === 'x' ? 'left' : 'bottom'] = pos;
        t.setAttribute('aria-hidden', 'true');
        plot.append(t);
      }
      const step = maxX - minX > 22 ? 4 : 2;
      for (let n = Math.max(0, minX); n <= Math.min(max, maxX); n += step) tick('x', n, atX(n));
      for (let n = 0; n <= maxY; n += maxY > 9 ? 2 : 1) tick('y', n, atY(n));

      function mark(group, id) {
        selected = id;
        select.value = id === null ? '' : String(id);
        hint.hidden = true;
        for (const btn of buttons) btn.setAttribute('aria-pressed', String(btn.dataset.group === group));
        for (const {dot, list} of dots) {
          dot.setAttribute('aria-pressed', String(list.includes(id)));
          dot.classList.toggle('emphasize', list.some(i => groups[group].includes(i)));
        }
        side.dataset.group = group;
        side.replaceChildren();
      }
      function rankGroup(key, expanded = false) {
        const list = groups[key];
        lastGroup = key;
        mark(key, null);
        const heading = el('div', 'map-heading');
        heading.append(el('span', 'rank-label', expanded || list.length < 3 ? count(list.length) : 'Top 3'),
                       el('h3', '', regionName(key)));
        side.append(heading, el('p', 'note', categories[key][1]));
        if (!list.length) {
          side.append(el('p', 'empty-group', 'Her ligger der endnu ingen bøger.'));
          return;
        }
        const ranking = el('ol', 'top-books nospace');
        for (const i of list.slice(0, expanded ? list.length : 3)) {
          const book = books[i];
          const li = el('li');
          const link = bookLink(book);
          const info = el('span', 'rank-text');
          info.append(el('span', 'rank-title', book.title), el('small', '', book.author),
                      el('span', 'rank-score', metrics(book)));
          link.replaceChildren(picture(book.cover, 'rank-cover'), info);
          const setHighlight = on => dots.find(obj => obj.list.includes(i)).dot.classList.toggle('lit', on);
          for (const event of ['pointerenter', 'focus']) link.addEventListener(event, () => setHighlight(true));
          for (const event of ['pointerleave', 'blur']) link.addEventListener(event, () => setHighlight(false));
          li.append(link);
          ranking.append(li);
        }
        side.append(ranking);
        if (list.length > 3) {
          const expand = el('button', 'text-action', expanded ? 'Tilbage til top 3' : 'Vis alle ' + count(list.length));
          expand.addEventListener('click', () => rankGroup(key, !expanded));
          side.append(expand);
        }
      }
      function inspect(id) {
        const book = books[id];
        const key = category[id];
        mark(key, id);
        const box = el('div', 'inspection');
        const info = el('div');
        info.append(el('h3', '', book.title), el('p', 'note', book.author));
        box.append(picture(book.cover, 'rank-cover'), info);
        side.append(el('p', 'book-group', regionName(key) +
          (groups.middle.includes(id) ? ' · Midt i feltet' : '')), box);
        for (const [label, value] of [['Gennemsnit', fmt(book.mean) + ' / ' + max],
                                     ['Standardafvigelse', fmt(book.sd)], ['Antal læsere', book.count]]) {
          const row = el('p', 'fact', label);
          row.append(el('strong', '', value));
          side.append(row);
        }
        side.append(bookLink(book, 'Se bedømmelserne'));
        const returnTo = groups[lastGroup].includes(id) ? lastGroup : key;
        const back = el('button', 'text-action', '‹  ' + regionName(returnTo) + ' · top 3');
        back.addEventListener('click', () => rankGroup(returnTo));
        side.append(back);
      }
      function revealResult() {
        if (window.matchMedia('(max-width: 830px)').matches) {
          side.scrollIntoView({block: 'nearest'});
        }
      }
      for (const button of buttons) {
        button.setAttribute('aria-controls', 'map-side');
        button.addEventListener('click', () => {
          rankGroup(button.dataset.group);
          revealResult();
        });
      }
      for (const id of [...ids].sort((a,b) => books[a].title.localeCompare(books[b].title, 'da'))) {
        select.add(new Option(books[id].title, id));
      }
      select.addEventListener('change', () => {
        if (select.value === '') rankGroup(lastGroup);
        else inspect(Number(select.value));
        revealResult();
      });

      // Share exact coordinates. A click on a shared point cycles through the books.
      const locations = new Map();
      for (const id of ids) {
        const key = books[id].mean + '/' + books[id].sd;
        if (!locations.has(key)) locations.set(key, []);
        locations.get(key).push(id);
      }
      function tooltip(item) {
        const {dot, list} = item;
        for (const d of dots) d.dot.classList.toggle('lit', d === item);
        const titles = list.map(i => books[i].title).join(' · ');
        hint.replaceChildren(el('strong', '', titles), el('span', '', metrics(books[list[0]])));
        hint.hidden = false;
        const offset = Math.min(hint.offsetWidth / 2, plot.clientWidth / 2);
        hint.style.left = Math.max(offset, Math.min(dot.offsetLeft, plot.clientWidth - offset)) + 'px';
        hint.style.top = dot.style.top;
        hint.classList.toggle('below', dot.offsetTop < hint.offsetHeight + 20);
      }
      function clearHint() {
        hint.hidden = true;
        dots.forEach(({dot}) => dot.classList.remove('lit'));
      }
      // Choose the closest actual coordinate even when tap targets overlap.
      function nearest(event, fallback) {
        if (!event.detail && event.type === 'click') return fallback;
        const rect = plot.getBoundingClientRect();
        let best = fallback, distance = Infinity;
        for (const item of dots) {
          const d = Math.hypot(event.clientX - rect.left - item.dot.offsetLeft,
                               event.clientY - rect.top - item.dot.offsetTop);
          if (d < distance) { distance = d; best = item; }
        }
        return best;
      }
      for (const list of locations.values()) {
        const b = books[list[0]];
        const dot = el('button', 'book-dot', list.length > 1 ? list.length : '');
        dot.dataset.group = category[list[0]];
        dot.style.left = atX(b.mean);
        dot.style.top = 'calc(100% - ' + atY(b.sd) + ')';
        dot.setAttribute('aria-label', list.map(i => books[i].title).join(', ') + '. ' + metrics(b));
        dot.setAttribute('aria-controls', 'map-side');
        const item = {dot, list};
        dot.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') tooltip(nearest(e, item)); });
        dot.addEventListener('focus', () => tooltip(item));
        dot.addEventListener('pointerleave', clearHint);
        dot.addEventListener('blur', clearHint);
        dot.addEventListener('click', event => {
          const pool = nearest(event, item).list;
          clearHint();
          inspect(pool[(pool.indexOf(selected) + 1) % pool.length]);
          revealResult();
        });
        plot.append(dot);
        dots.push(item);
      }
      rankGroup(Object.keys(categories).find(key => groups[key].length));
    }

    function pickerChart() {
      let metric = 'others', selected;
      const bars = byId('picker-bars');
      const detail = byId('pick-detail');
      function show(person) {
        selected = person.name;
        for (const btn of bars.children) btn.setAttribute('aria-pressed', String(btn.value === selected));
        const possessive = selected + (/[sxz]$/i.test(selected) ? '’' : 's');
        detail.replaceChildren(el('h3', '', possessive + ' valg'));
        for (const item of [...person.picks].sort((a,b) => b[metric] - a[metric])) {
          const book = books[item.book];
          const row = bookLink(book);
          row.replaceChildren(picture(book.cover, 'thumbnail'), el('span', '', book.title),
                              el('strong', '', fmt(item[metric])));
          detail.append(row);
        }
      }
      function draw() {
        const ranking = [...selectors].sort((a,b) => b[metric] - a[metric]);
        bars.replaceChildren();
        for (const p of ranking) {
          const row = el('button', 'member-row');
          row.value = p.name;
          const name = el('span', 'reader', p.name);
          name.append(el('small', '', count(p.picks.length)));
          const bar = el('span', 'track');
          const fill = el('span', 'bar');
          fill.style.width = percentage(p[metric]);
          bar.append(fill);
          row.append(avatar(p), name, bar, el('strong', '', fmt(p[metric])));
          row.setAttribute('aria-controls', 'pick-detail');
          row.addEventListener('click', () => show(p));
          bars.append(row);
        }
        show(ranking.find(p => p.name === selected) || ranking[0]);
      }
      switcher('pick-mode', key => { metric = key; draw(); });
      draw();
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

    if (!map) {
      byId('too-few').hidden = false;
      for (const id of ['book-map', 'pickers', 'spredning']) byId(id).hidden = true;
      return;
    }
    bookChart();
    pickerChart();
    rangeChart();
  }

  function readerStats() {
    const gr = 'Goodreads';
    const member = name => people.find(p => p.name === name) || { name };
    const comparisons = [...pairs, ...goodreadsPairs];
    const pairFor = (a, b) => comparisons.find(p => p.people.includes(a) && p.people.includes(b));
    const names = people.map(p => p.name);
    if (goodreadsPairs.length) names.push(gr);
    const first = byId('reader-a');
    const second = byId('reader-b');
    const choice = byId('pick-book');
    let chosenPair, previousA, previousB, memberMetric = 'mean', pairMetric = 'correlation';

    const include = byId('include-goodreads');
    const withReference = () => include.checked && !chosenPair.people.includes(gr);
    const score = (book, name) => name === gr ? book.goodreads.points : book.scores[name];
    function referenceLink(book) {
      const data = book.goodreads;
      if (!data) return el('span', '', '–');
      const text = fmt(data.stars) + ' ★ · ' + points(data.points) + '/' + max;
      if (!data.link) return el('span', '', text);
      const link = el('a', 'book-title', text);
      link.href = data.link;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      return link;
    }
    function referenceDisplay(pair) {
      const using = pair.people.includes(gr);
      byId('include-label').hidden = using;
      byId('reference-hint').textContent = using || include.checked
        ? 'Gemte Goodreads-snit · 1 stjerne = 6 point'
        : 'Du kan også vælge Goodreads i en af listerne.';
      const ref = pair.benchmark;
      if (using || !withReference() || !ref) return;
      let message = 'Ingen Goodreads-tal for de fælles bøger.';
      if (ref.count) {
        const summary = pair.people.map(n => n + ' ' + ref.closer[n]);
        if (ref.ties) summary.push('lige tæt på ' + ref.ties);
        message = 'Tættest på Goodreads i ' + count(ref.count) + '  ·  ' + summary.join('  ·  ');
      }
      byId('pair-summary').append(el('p', 'note reference-summary', message));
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
      const table = el('table', goodreadsPairs.length ? 'heatmap has-reference' : 'heatmap');
      if (names.length > 6) table.style.minWidth = (80 + names.length * 52) + 'px';
      table.setAttribute('aria-label', correlation ? 'Korrelationer' : 'Gennemsnitlige pointforskelle');
      const header = table.createTHead().insertRow();
      header.append(el('th'));
      for (const name of names) {
        const col = el('th', name === gr ? 'reference-axis' : '', name);
        col.scope = 'col';
        header.append(col);
      }
      const grid = table.createTBody();
      const valid = comparisons.filter(p => p[pairMetric] != null);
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
        const label = el('th', a === gr ? 'reference-axis' : '', a);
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
      referenceDisplay(pair);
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
      summary.prepend(list);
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
      for (const title of ['Bog', a, b, 'Forskel', ...(withReference() ? [gr] : [])]) {
        const col = el('th', '', title);
        col.scope = 'col';
        header.append(col);
      }
      const body = table.createTBody();
      for (const item of chosenPair.rows) {
        const row = body.insertRow();
        const book = books[item.book];
        row.insertCell().append(bookLink(book));
        for (const name of [a, b]) {
          const cell = row.insertCell();
          if (name === gr) cell.append(referenceLink(book));
          else cell.textContent = points(score(book, name));
        }
        row.insertCell().textContent = points(item.gap);
        if (withReference()) row.insertCell().append(referenceLink(book));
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
      const marker = el('span', 'reference-marker');
      marker.setAttribute('aria-hidden', 'true');
      area.append(lines, el('span', 'cross-x'), el('span', 'cross-y'), marker);

      // Identical coordinates share one dot. Each click cycles through its books.
      const locations = new Map();
      for (const item of chosenPair.rows) {
        const book = books[item.book];
        const key = [score(book, a), score(book, b)].join('/');
        if (!locations.has(key)) locations.set(key, []);
        locations.get(key).push(item.book);
      }
      for (const ids of locations.values()) {
        const book = books[ids[0]];
        const dot = el('button', 'point', ids.length > 1 ? ids.length : '');
        dot.type = 'button';
        dot.style.left = percentage(score(book, a));
        dot.style.bottom = percentage(score(book, b));
        dot.dataset.books = ids.join(' ');
        dot.setAttribute('aria-label', ids.map(id => books[id].title).join(', ') +
          `. ${a} ${points(score(book, a))} point, ${b} ${points(score(book, b))} point.`);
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
      area.style.setProperty('--x', percentage(score(book, first.value)));
      area.style.setProperty('--y', percentage(score(book, second.value)));
      const marker = area.querySelector('.reference-marker');
      const key = byId('reference-key');
      marker.hidden = key.hidden = !withReference() || !book.goodreads;
      if (!marker.hidden) {
        marker.style.left = marker.style.bottom = percentage(book.goodreads.points);
        key.textContent = 'Romben viser Goodreads-snittet for den valgte bog på begge akser (' +
          points(book.goodreads.points) + ' point).';
      }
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
      for (const name of [first.value, second.value, ...(withReference() ? [gr] : [])]) {
        const rating = el('p', 'individual', name);
        rating.append(name === gr ? referenceLink(book) : el('strong', '', points(book.scores[name]) + ' / ' + max));
        info.append(rating);
      }
      info.append(el('p', 'gap', row.gap === 0 ? 'Helt enige' : points(row.gap) + ' point til forskel'));
      const link = bookLink(book, 'Se bedømmelserne');
      info.append(link);
      detail.replaceChildren(left, info);
    }

    function setupComparison() {
      byId('reference').hidden = !goodreadsPairs.length;
      if (!comparisons.length) {
        document.querySelector('.pair-chart').hidden = true;
        byId('sammenlign').hidden = true;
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
      include.addEventListener('change', () => {
        const selected = choice.value;
        choosePair(first.value, second.value);
        if (selected !== '') showBook(Number(selected));
      });
      const featured = [...(pairs.length ? pairs : goodreadsPairs)].sort((a, b) => b.count - a.count || b.gap - a.gap)[0];
      choosePair(...featured.people);
    }


    function outlierChart() {
      const selector = byId('outlier-reader');
      const list = byId('outlier-list');
      const readers = Object.keys(differences);
      if (!readers.length) {
        byId('outliers').hidden = true;
        return;
      }
      for (const name of readers) selector.add(new Option(name, name));
      const scale = Math.max(1, ...Object.values(differences).map(rows => Math.abs(rows[0].gap)));
      function draw(expanded = false) {
        const name = selector.value;
        const rows = differences[name];
        list.replaceChildren();
        for (const {book, gap, rest} of rows.slice(0, expanded ? rows.length : 5)) {
          const b = books[book];
          const row = bookLink(b);
          const title = el('span', 'deviation-title', b.title);
          title.append(el('small', '', name + ' ' + points(b.scores[name]) + ' · De andre ' + fmt(rest)));
          const bar = el('span', 'balance');
          const fill = el('span', gap < 0 ? 'lower' : 'higher');
          fill.style.width = percentage(Math.abs(gap), 2 * scale);
          bar.append(fill);
          row.replaceChildren(picture(b.cover, 'thumbnail'), title, bar, el('strong', '', (gap > 0 ? '+' : '') + fmt(gap)));
          list.append(row);
        }
        if (rows.length > 5) {
          const more = el('button', 'text-action', expanded ? 'Vis færre bøger' : 'Vis alle ' + count(rows.length));
          more.addEventListener('click', () => draw(!expanded));
          list.append(more);
        }
      }
      selector.addEventListener('change', () => draw());
      draw();
    }

    memberChart();
    setupComparison();
    outlierChart();
  }

  if (byId('book-map')) bookStats();
  else readerStats();
  byId('charts').hidden = false;
})();
