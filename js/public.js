import {
  CATEGORIAS,
  buildAgendaView,
  buildMonthCalendar,
  calendarBounds,
  categoryMeta,
  compareMonth,
  countLabel,
  dayButtonLabel,
  eventsInMonth,
  eventsOnDay,
  formatDayLabel,
  formatLongDate,
  formatMeta,
  formatRange,
  initialCalendarMonth,
  initialSelectedDay,
  monthTitle,
  parseEventsDocument,
  shiftMonth,
  statusLabel,
  todayIso,
  yearChipLabel,
} from './eventos.js';

const agendaEl = document.querySelector('#agenda');
const estadoEl = document.querySelector('#estado');
const anoEl = document.querySelector('#ano');

const SEMANA_CURTA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];

const state = {
  events: [],
  today: '',
  view: null,
  year: 0,
  month: 0,
  selected: '',
};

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

function renderCard(event, today, featuredId, headingTag, idPrefix) {
  const past = statusLabel(event, today) === 'Realizado';
  const article = el('article', {
    className: `card${past ? ' is-past' : ''}`,
    attrs: { id: `${idPrefix}-${event.id}` },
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
    rest.forEach((event) => side.append(renderCard(event, view.today, view.featuredId, 'h3', 'proximo')));
    grid.append(side);
  }
  section.append(grid);
  return section;
}

function monthButton(label, delta, disabled) {
  const button = el('button', {
    className: 'btn cal-nav',
    text: label,
    attrs: {
      type: 'button',
      'data-delta': String(delta),
      'aria-label': delta < 0 ? 'Mês anterior' : 'Próximo mês',
      disabled: disabled ? 'true' : null,
    },
  });
  return button;
}

function renderCalendar() {
  const section = el('section', {
    className: 'block',
    attrs: { id: 'calendario', 'aria-labelledby': 'calendario-titulo' },
  });
  const head = el('div', { className: 'section-head' });
  head.append(el('h2', { attrs: { id: 'calendario-titulo' }, text: 'Calendário' }));
  head.append(el('p', { className: 'section-note', text: countLabel(state.view.total) }));
  section.append(head);

  const bounds = calendarBounds(state.events, state.today);
  const current = { year: state.year, month: state.month };
  const toolbar = el('div', { className: 'cal-toolbar' });
  toolbar.append(
    monthButton('Anterior', -1, compareMonth(current, bounds.start) <= 0),
    el('p', {
      className: 'cal-month',
      text: monthTitle(state.year, state.month),
      attrs: { id: 'mes-atual' },
    }),
    monthButton('Próximo', 1, compareMonth(current, bounds.end) >= 0),
  );
  section.append(toolbar);

  const layout = el('div', { className: 'cal-layout' });
  const board = el('div', { className: 'cal-board' });
  const week = el('div', {
    className: 'cal-weekdays',
    attrs: { 'aria-hidden': 'true' },
  });
  SEMANA_CURTA.forEach((name) => week.append(el('span', { text: name })));
  board.append(week);

  const grid = el('div', {
    className: 'cal-grid',
    attrs: { role: 'grid', 'aria-labelledby': 'mes-atual' },
  });
  buildMonthCalendar(state.year, state.month, state.events, state.today).forEach((cell) => {
    if (!cell) {
      grid.append(el('span', { className: 'cal-empty', attrs: { 'aria-hidden': 'true' } }));
      return;
    }
    const classes = ['cal-day'];
    if (cell.today) classes.push('is-today');
    if (cell.past) classes.push('is-past');
    if (cell.events.length) classes.push('has-event');
    if (cell.iso === state.selected) classes.push('is-selected');
    const button = el('button', {
      className: classes.join(' '),
      attrs: {
        type: 'button',
        role: 'gridcell',
        'data-day': cell.iso,
        'aria-label': dayButtonLabel(cell),
        'aria-selected': cell.iso === state.selected ? 'true' : 'false',
        'aria-current': cell.today ? 'date' : null,
      },
    });
    button.append(el('span', { className: 'cal-num', text: String(cell.day) }));
    const dots = el('span', { className: 'cal-dots', attrs: { 'aria-hidden': 'true' } });
    cell.events.slice(0, 3).forEach((event) => {
      const dot = el('span', { className: 'cal-dot' });
      dot.style.setProperty('--cat', categoryMeta(event.categoria).color);
      dots.append(dot);
    });
    button.append(dots);
    grid.append(button);
  });
  board.append(grid);
  layout.append(board);

  const detail = el('div', {
    className: 'cal-detail',
    attrs: { 'aria-live': 'polite' },
  });
  detail.append(el('h3', {
    className: 'cal-detail-title',
    text: formatLongDate(state.selected),
  }));
  const dayEvents = eventsOnDay(state.events, state.selected);
  if (!dayEvents.length) {
    detail.append(el('p', { className: 'empty', text: 'Nenhum evento neste dia.' }));
  } else {
    const cards = el('div', { className: 'month-list' });
    dayEvents.forEach((event) => {
      cards.append(renderCard(event, state.today, state.view.featuredId, 'h4', 'dia'));
    });
    detail.append(cards);
  }
  layout.append(detail);
  section.append(layout);

  const monthEvents = eventsInMonth(state.events, state.year, state.month);
  const monthBlock = el('div', { className: 'cal-month-list' });
  monthBlock.append(el('h3', {
    className: 'month-heading',
    text: `Eventos de ${monthTitle(state.year, state.month).toLowerCase()}`,
  }));
  if (!monthEvents.length) {
    monthBlock.append(el('p', {
      className: 'empty',
      text: 'Este mês ainda não tem eventos.',
    }));
  } else {
    const cards = el('div', { className: 'month-list' });
    monthEvents.forEach((event) => {
      cards.append(renderCard(event, state.today, state.view.featuredId, 'h4', 'mes'));
    });
    monthBlock.append(cards);
  }
  section.append(monthBlock);

  const legend = el('ul', {
    className: 'cal-legend',
    attrs: { 'aria-label': 'Cores das categorias' },
  });
  CATEGORIAS.forEach((categoria) => {
    const item = el('li');
    const swatch = el('span', { className: 'cal-swatch', attrs: { 'aria-hidden': 'true' } });
    swatch.style.setProperty('--cat', categoria.color);
    item.append(swatch, el('span', { text: categoria.id }));
    legend.append(item);
  });
  section.append(legend);
  return section;
}

function paint() {
  const keepFocus = document.activeElement?.dataset?.day
    || document.activeElement?.dataset?.delta
    || null;
  agendaEl.replaceChildren(renderUpcoming(state.view), renderCalendar());
  agendaEl.hidden = false;
  estadoEl.hidden = true;
  if (keepFocus) {
    const selector = keepFocus === '-1' || keepFocus === '1'
      ? `[data-delta="${keepFocus}"]`
      : `[data-day="${keepFocus}"]`;
    agendaEl.querySelector(selector)?.focus();
  }
}

function showMonth(year, month) {
  state.year = year;
  state.month = month;
  state.selected = initialSelectedDay(state.events, state.today, year, month);
  paint();
}

function onAgendaClick(event) {
  const day = event.target.closest('[data-day]');
  if (day) {
    state.selected = day.dataset.day;
    paint();
    return;
  }
  const nav = event.target.closest('[data-delta]');
  if (!nav || nav.disabled) return;
  const next = shiftMonth(state.year, state.month, Number(nav.dataset.delta));
  showMonth(next.year, next.month);
}

function render(events, today) {
  state.events = events;
  state.today = today;
  state.view = buildAgendaView(events, today);
  const start = initialCalendarMonth(events, today);
  state.year = start.year;
  state.month = start.month;
  state.selected = initialSelectedDay(events, today, start.year, start.month);
  paint();
  const chip = yearChipLabel(state.view.years);
  if (chip) {
    anoEl.textContent = chip;
    anoEl.hidden = false;
  }
}

async function init() {
  agendaEl.addEventListener('click', onAgendaClick);
  try {
    const url = new URL('../data/eventos.json', import.meta.url);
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
