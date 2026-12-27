/**
 * Regras da agenda, sem depender de página nem de rede.
 * Datas são calendário (ano-mês-dia), nunca instante UTC,
 * para o dia não mudar por causa do fuso.
 */

export const CATEGORIAS = [
  { id: 'Culto de Jovens', color: '#0f5e5a', bg: '#e5f5f3' },
  { id: 'Retiro', color: '#176334', bg: '#e5f6ea' },
  { id: 'Congresso', color: '#37348a', bg: '#ecebff' },
  { id: 'Evangelismo', color: '#7a3f06', bg: '#fff1dc' },
  { id: 'Confraternização', color: '#8f1748', bg: '#fde8ef' },
  { id: 'Ensaio', color: '#542eb8', bg: '#f0eaff' },
  { id: 'Outro', color: '#3a4552', bg: '#eef1f4' },
];

const MESES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
];

const MESES_CURTOS = [
  'jan', 'fev', 'mar', 'abr', 'mai', 'jun',
  'jul', 'ago', 'set', 'out', 'nov', 'dez',
];

const SEMANA = [
  'domingo', 'segunda-feira', 'terça-feira', 'quarta-feira',
  'quinta-feira', 'sexta-feira', 'sábado',
];

const SEMANA_CURTA = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'];

export const PROXIMOS_LIMITE = 3;

export function createId() {
  if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
  return `evt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

export function categoryMeta(id) {
  return CATEGORIAS.find((item) => item.id === id) || {
    id: id || 'Outro',
    color: '#3a4552',
    bg: '#eef1f4',
  };
}

export function parseISODate(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

export function isRealDate(iso) {
  return parseISODate(iso) !== null;
}

/** Hoje no horário de Brasília, no formato AAAA-MM-DD. */
export function todayIso(now = new Date()) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Sao_Paulo',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const read = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return `${read('year')}-${read('month')}-${read('day')}`;
}

export function eventEnd(event) {
  return event.dataFinal || event.data;
}

export function isPast(event, today) {
  return eventEnd(event) < today;
}

export function statusLabel(event, today) {
  const end = eventEnd(event);
  if (end < today) return 'Realizado';
  if (event.data <= today && today <= end) {
    return event.data === today ? 'É hoje' : 'Acontecendo';
  }
  return '';
}

function cleanTime(value) {
  const textValue = typeof value === 'string' ? value.trim() : '';
  const match = /^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/.exec(textValue);
  return match ? `${match[1]}:${match[2]}` : textValue;
}

export function normalizeEvent(raw) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const text = (value) => (typeof value === 'string' ? value.trim() : '');
  return {
    id: text(source.id) || createId(),
    titulo: text(source.titulo),
    data: text(source.data),
    dataFinal: text(source.dataFinal),
    horario: cleanTime(source.horario),
    local: text(source.local),
    descricao: text(source.descricao),
    categoria: text(source.categoria),
  };
}

export function sortEvents(events) {
  return [...events].sort((a, b) => {
    if (a.data !== b.data) return a.data < b.data ? -1 : 1;
    const horaA = a.horario || '99:99';
    const horaB = b.horario || '99:99';
    if (horaA !== horaB) return horaA < horaB ? -1 : 1;
    return a.titulo.localeCompare(b.titulo, 'pt-BR');
  });
}

export function parseEventsDocument(text) {
  const clean = String(text).replace(/^\uFEFF/, '');
  let data;
  try {
    data = JSON.parse(clean);
  } catch {
    const error = new Error('json');
    error.code = 'json';
    throw error;
  }
  if (!Array.isArray(data)) {
    const error = new Error('shape');
    error.code = 'shape';
    throw error;
  }
  return sortEvents(data.map(normalizeEvent));
}

export function validateEvent(event) {
  const errors = {};
  if (!event.titulo || !event.titulo.trim()) {
    errors.titulo = 'Informe o título do evento.';
  }
  if (!isRealDate(event.data)) {
    errors.data = 'Informe a data do evento.';
  }
  if (event.dataFinal) {
    if (!isRealDate(event.dataFinal)) {
      errors.dataFinal = 'A data final não é válida.';
    } else if (isRealDate(event.data) && event.dataFinal < event.data) {
      errors.dataFinal = 'A data final precisa ser igual ou depois da data de início.';
    }
  }
  if (event.horario && !/^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/.test(event.horario)) {
    errors.horario = 'Informe um horário válido.';
  }
  if (!CATEGORIAS.some((item) => item.id === event.categoria)) {
    errors.categoria = 'Escolha uma categoria.';
  }
  return errors;
}

export function validateEvents(events) {
  return events.flatMap((event, index) => {
    const errors = validateEvent(event);
    return Object.keys(errors).length ? [{ index, id: event.id, errors }] : [];
  });
}

export function serializeEvents(events) {
  const clean = sortEvents(events).map((event) => {
    const item = {
      id: event.id,
      titulo: event.titulo.trim(),
      data: event.data,
    };
    if (event.dataFinal && event.dataFinal !== event.data) item.dataFinal = event.dataFinal;
    if (event.horario) item.horario = cleanTime(event.horario);
    if (event.local.trim()) item.local = event.local.trim();
    if (event.descricao.trim()) item.descricao = event.descricao.trim();
    item.categoria = event.categoria;
    return item;
  });
  return `${JSON.stringify(clean, null, 2)}\n`;
}

export function selectUpcoming(events, today) {
  return sortEvents(events.filter((event) => !isPast(event, today))).slice(0, PROXIMOS_LIMITE);
}

export function groupByMonth(events) {
  const groups = [];
  for (const event of sortEvents(events)) {
    const date = parseISODate(event.data);
    if (!date) continue;
    const key = event.data.slice(0, 7);
    let group = groups.find((item) => item.key === key);
    if (!group) {
      group = {
        key,
        year: date.getFullYear(),
        month: date.getMonth() + 1,
        events: [],
      };
      groups.push(group);
    }
    group.events.push(event);
  }
  return groups;
}

export function buildAgendaView(events, today) {
  const visible = events.filter((event) => parseISODate(event.data));
  const groups = groupByMonth(visible);
  const years = [...new Set(groups.map((group) => group.year))];
  const upcoming = selectUpcoming(visible, today);
  return {
    today,
    upcoming,
    featuredId: upcoming[0]?.id || null,
    groups,
    years,
    showYearInMonth: years.length > 1,
    total: visible.length,
  };
}

export function monthHeading(group, showYear) {
  const name = MESES[group.month - 1];
  const label = name.charAt(0).toUpperCase() + name.slice(1);
  return showYear ? `${label} de ${group.year}` : label;
}

export function yearChipLabel(years) {
  if (!years.length) return '';
  if (years.length === 1) return String(years[0]);
  return `${years[0]}–${years[years.length - 1]}`;
}

export function formatLongDate(iso) {
  const date = parseISODate(iso);
  if (!date) return iso || '';
  return `${SEMANA[date.getDay()]}, ${date.getDate()} de ${MESES[date.getMonth()]} de ${date.getFullYear()}`;
}

export function formatRange(startIso, endIso) {
  if (!endIso || endIso === startIso) return formatLongDate(startIso);
  const start = parseISODate(startIso);
  const end = parseISODate(endIso);
  if (!start || !end) return formatLongDate(startIso);
  const sameYear = start.getFullYear() === end.getFullYear();
  const sameMonth = sameYear && start.getMonth() === end.getMonth();
  if (sameMonth) {
    return `${SEMANA[start.getDay()]} a ${SEMANA[end.getDay()]}, ${start.getDate()} a ${end.getDate()} de ${MESES[start.getMonth()]} de ${start.getFullYear()}`;
  }
  if (sameYear) {
    return `${start.getDate()} de ${MESES[start.getMonth()]} a ${end.getDate()} de ${MESES[end.getMonth()]} de ${start.getFullYear()}`;
  }
  return `${start.getDate()} de ${MESES[start.getMonth()]} de ${start.getFullYear()} a ${end.getDate()} de ${MESES[end.getMonth()]} de ${end.getFullYear()}`;
}

export function formatDayLabel(startIso, endIso) {
  const start = parseISODate(startIso);
  if (!start) return { day: '', month: '', week: '' };
  const end = endIso && endIso !== startIso ? parseISODate(endIso) : null;
  const sameMonth = end
    && end.getFullYear() === start.getFullYear()
    && end.getMonth() === start.getMonth();
  return {
    day: sameMonth ? `${start.getDate()}–${end.getDate()}` : String(start.getDate()),
    month: MESES_CURTOS[start.getMonth()],
    week: SEMANA_CURTA[start.getDay()],
  };
}

export function formatTime(value) {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(value || '');
  if (!match) return '';
  return `${match[1]}h${match[2]}`;
}

export function formatMeta(event) {
  return [formatTime(event.horario), event.local].filter(Boolean).join(' · ');
}

export function countLabel(total) {
  return total === 1 ? '1 evento' : `${total} eventos`;
}

function pad2(value) {
  return String(value).padStart(2, '0');
}

export function isoDate(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

export function monthKey(year, month) {
  return `${year}-${pad2(month)}`;
}

export function shiftMonth(year, month, delta) {
  const date = new Date(year, month - 1 + delta, 1);
  return { year: date.getFullYear(), month: date.getMonth() + 1 };
}

export function monthTitle(year, month) {
  const name = MESES[month - 1] || '';
  return `${name.charAt(0).toUpperCase()}${name.slice(1)} de ${year}`;
}

export function compareMonth(a, b) {
  if (a.year !== b.year) return a.year < b.year ? -1 : 1;
  if (a.month !== b.month) return a.month < b.month ? -1 : 1;
  return 0;
}

/** Dias que o evento ocupa, do início até a data final. */
export function eventCoversDay(event, iso) {
  if (!parseISODate(event.data) || !parseISODate(iso)) return false;
  return event.data <= iso && iso <= eventEnd(event);
}

export function eventsOnDay(events, iso) {
  return sortEvents(events.filter((event) => eventCoversDay(event, iso)));
}

export function eventsInMonth(events, year, month) {
  const start = isoDate(year, month, 1);
  const end = isoDate(year, month, new Date(year, month, 0).getDate());
  return sortEvents(events.filter((event) => {
    if (!parseISODate(event.data)) return false;
    return event.data <= end && eventEnd(event) >= start;
  }));
}

/**
 * Grade do mês, com a semana começando no domingo.
 * Células vazias antes e depois do mês vêm como null.
 */
export function buildMonthCalendar(year, month, events, today) {
  const first = new Date(year, month - 1, 1);
  const days = new Date(year, month, 0).getDate();
  const cells = [];
  for (let index = 0; index < first.getDay(); index += 1) cells.push(null);
  for (let day = 1; day <= days; day += 1) {
    const iso = isoDate(year, month, day);
    const dayEvents = eventsOnDay(events, iso);
    cells.push({
      iso,
      day,
      today: iso === today,
      past: iso < today,
      events: dayEvents,
    });
  }
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function calendarBounds(events, today) {
  const months = [{ year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) }];
  for (const event of events) {
    const start = parseISODate(event.data);
    const end = parseISODate(eventEnd(event));
    if (start) months.push({ year: start.getFullYear(), month: start.getMonth() + 1 });
    if (end) months.push({ year: end.getFullYear(), month: end.getMonth() + 1 });
  }
  months.sort(compareMonth);
  return { start: months[0], end: months[months.length - 1] };
}

/** Abre no mês do próximo evento. Se o ano já acabou, abre o mês de hoje. */
export function initialCalendarMonth(events, today) {
  const next = selectUpcoming(events, today)[0];
  if (next) {
    const focus = next.data > today ? next.data : today;
    return { year: Number(focus.slice(0, 4)), month: Number(focus.slice(5, 7)) };
  }
  return { year: Number(today.slice(0, 4)), month: Number(today.slice(5, 7)) };
}

export function initialSelectedDay(events, today, year, month) {
  const prefix = monthKey(year, month);
  if (today.startsWith(prefix) && eventsOnDay(events, today).length) return today;
  const next = selectUpcoming(events, today).find((event) => {
    const start = event.data > today ? event.data : today;
    return start.startsWith(prefix);
  });
  if (next) return next.data > today ? next.data : today;
  if (today.startsWith(prefix)) return today;
  const first = eventsInMonth(events, year, month)[0];
  if (!first) return isoDate(year, month, 1);
  return first.data.startsWith(prefix) ? first.data : isoDate(year, month, 1);
}

export function dayButtonLabel(cell) {
  const when = formatLongDate(cell.iso);
  if (!cell.events.length) return `${when}, sem evento`;
  const titles = cell.events.map((event) => event.titulo).join('; ');
  const count = cell.events.length === 1 ? '1 evento' : `${cell.events.length} eventos`;
  return `${when}, ${count}: ${titles}`;
}

export function copyTitle(titulo) {
  const base = titulo.replace(/\s+\(cópia\)$/u, '');
  return `${base} (cópia)`;
}
