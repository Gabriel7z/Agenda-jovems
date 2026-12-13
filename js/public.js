import {
  SITE_BASE,
  buildAgendaView,
  categoryMeta,
  countLabel,
  formatDayLabel,
  formatMeta,
  formatRange,
  monthHeading,
  parseEventsDocument,
  statusLabel,
  todayIso,
  yearChipLabel,
} from './eventos.js';

const agendaEl = document.querySelector('#agenda');
const estadoEl = document.querySelector('#estado');
const anoEl = document.querySelector('#ano');

function el(tag, { className, text, attrs } = {}) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  if (attrs) {
    for (const [key, value] of Object.entries(attrs)) {
      if (value != null && value !== false) node.setAttribute(key, String(value));
    }
  }
  return node;
}

function paintCategory(node, categoria) {
  const meta = categoryMeta(categoria);
  node.style.setProperty('--cat', meta.color);
  node.style.setProperty('--cat-bg', meta.bg);
}

function dateStack(event) {
  const label = formatDayLabel(event.data, event.dataFinal);
  const stack = el('div', { className: 'date-stack', attrs: { 'aria-hidden': 'true' } });
  stack.append(
    el('span', { className: 'day-num', text: label.day }),
    el('span', { className: 'day-mon', text: label.month }),
    el('span', { className: 'day-week', text: label.week }),
  );
  return stack;
}

function whenLine(event) {
  const line = el('p', { className: 'when' });
  line.append(el('time', {
    text: formatRange(event.data, event.dataFinal),
    attrs: { datetime: event.data },
  }));
  return line;
}

function pillRow(event, today, featuredId) {
  const row = el('p', { className: 'card-footer' });
  row.append(el('span', { className: 'cat-pill', text: categoryMeta(event.categoria).id }));
  const status = statusLabel(event, today);
  if (status) {
    row.append(el('span', {
      className: status === 'Realizado' ? 'status is-done' : 'status',
      text: status,
    }));
  } else if (event.id === featuredId) {
    row.append(el('span', { className: 'status status-next', text: 'Próximo' }));
  }
  return row;
}

function renderFeature(event, today) {
  const article = el('article', { className: 'feature', attrs: { id: `destaque-${event.id}` } });
  paintCategory(article, event.categoria);
  const aside = el('div', { className: 'feature-date' });
  aside.append(el('p', {
    className: 'badge',
    text: statusLabel(event, today) || 'Próximo',
  }));
  aside.append(dateStack(event));
  const body = el('div', { className: 'feature-body' });
  body.append(
    el('h3', { className: 'event-title', text: event.titulo }),
    whenLine(event),
  );
  const meta = formatMeta(event);
  if (meta) body.append(el('p', { className: 'meta', text: meta }));
  if (event.descricao) body.append(el('p', { className: 'desc', text: event.descricao }));
  const row = el('p', { className: 'card-footer' });
  row.append(el('span', { className: 'cat-pill', text: categoryMeta(event.categoria).id }));
  body.append(row);
  article.append(aside, body);
  return article;
}

function renderCard(event, today, featuredId, headingTag) {
  const past = statusLabel(event, today) === 'Realizado';
  const article = el('article', {
    className: `card${past ? ' is-past' : ''}`,
    attrs: { id: `evento-${event.id}` },
  });
  paintCategory(article, event.categoria);
  const body = el('div', { className: 'card-body' });
  body.append(el(headingTag, { className: 'event-title', text: event.titulo }), whenLine(event));
  const meta = formatMeta(event);
  if (meta) body.append(el('p', { className: 'meta', text: meta }));
  if (event.descricao) body.append(el('p', { className: 'desc', text: event.descricao }));
  body.append(pillRow(event, today, featuredId));
  const top = el('div', { className: 'card-top' });
  top.append(dateStack(event), body);
  article.append(top);
  return article;
}

function renderUpcoming(view) {
  const section = el('section', { className: 'block', attrs: { 'aria-labelledby': 'proximos-titulo' } });
  const head = el('div', { className: 'section-head' });
  head.append(el('h2', { attrs: { id: 'proximos-titulo' }, text: 'Próximos eventos' }));
  section.append(head);

  if (!view.upcoming.length) {
    section.append(el('p', {
      className: 'empty',
      text: 'Nenhum encontro pela frente. Quando a agenda for atualizada, os próximos eventos aparecem aqui.',
    }));
    return section;
  }

  const [first, ...rest] = view.upcoming;
  const grid = el('div', { className: rest.length ? 'upcoming has-side' : 'upcoming' });
  grid.append(renderFeature(first, view.today));
  if (rest.length) {
    const side = el('div', { className: 'upcoming-side' });
    rest.forEach((event) => side.append(renderCard(event, view.today, view.featuredId, 'h3')));
    grid.append(side);
  }
  section.append(grid);
  return section;
}

function renderYear(view) {
  const section = el('section', { className: 'block', attrs: { 'aria-labelledby': 'ano-titulo' } });
  const head = el('div', { className: 'section-head' });
  head.append(el('h2', { attrs: { id: 'ano-titulo' }, text: 'O ano inteiro' }));
  head.append(el('p', { className: 'section-note', text: countLabel(view.total) }));
  section.append(head);

  if (!view.groups.length) {
    section.append(el('p', {
      className: 'empty',
      text: 'Ainda não há eventos neste ano.',
    }));
    return section;
  }

  const nav = el('nav', { className: 'month-nav', attrs: { 'aria-label': 'Meses com eventos' } });
  const list = el('ul');
  view.groups.forEach((group) => {
    const item = el('li');
    item.append(el('a', {
      text: monthHeading(group, view.showYearInMonth),
      attrs: { href: `#mes-${group.key}` },
    }));
    list.append(item);
  });
  nav.append(list);
  section.append(nav);

  view.groups.forEach((group) => {
    const block = el('section', {
      className: 'month',
      attrs: { id: `mes-${group.key}`, 'aria-labelledby': `titulo-${group.key}` },
    });
    block.append(el('h3', {
      className: 'month-heading',
      attrs: { id: `titulo-${group.key}` },
      text: monthHeading(group, view.showYearInMonth),
    }));
    const cards = el('div', { className: 'month-list' });
    group.events.forEach((event) => cards.append(renderCard(event, view.today, view.featuredId, 'h4')));
    block.append(cards);
    section.append(block);
  });
  return section;
}

function render(events, today) {
  const view = buildAgendaView(events, today);
  agendaEl.replaceChildren(renderUpcoming(view), renderYear(view));
  agendaEl.hidden = false;
  estadoEl.hidden = true;
  const chip = yearChipLabel(view.years);
  if (chip) {
    anoEl.textContent = chip;
    anoEl.hidden = false;
  }
}

async function init() {
  try {
    const url = new URL(`${SITE_BASE}data/eventos.json`, window.location.origin);
    url.searchParams.set('v', String(Date.now()));
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) throw new Error('http');
    render(parseEventsDocument(await response.text()), todayIso());
  } catch {
    estadoEl.hidden = false;
    estadoEl.textContent = 'Não foi possível carregar a agenda. Atualize a página daqui a pouco.';
  }
}

init();
