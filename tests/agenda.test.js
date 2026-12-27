import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  CATEGORIAS,
  buildAgendaView,
  buildMonthCalendar,
  copyTitle,
  dayButtonLabel,
  eventsInMonth,
  eventsOnDay,
  initialCalendarMonth,
  initialSelectedDay,
  formatRange,
  formatTime,
  isPast,
  parseEventsDocument,
  selectUpcoming,
  serializeEvents,
  sortEvents,
  todayIso,
  validateEvent,
  validateEvents,
} from '../js/eventos.js';
import {
  COMMIT_MESSAGE,
  GITHUB,
  PUBLISH_SUCCESS,
  buildPutBody,
  decodeUtf8Base64,
  encodeUtf8Base64,
  githubErrorMessage,
  readEventsFile,
  saveEventsFile,
} from '../js/github.js';

const seedText = readFileSync(new URL('../data/eventos.json', import.meta.url), 'utf8');
const seed = parseEventsDocument(seedText);
const indexHtml = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const adminHtml = readFileSync(new URL('../admin/index.html', import.meta.url), 'utf8');
const publicJs = readFileSync(new URL('../js/public.js', import.meta.url), 'utf8');
const css = readFileSync(new URL('../css/styles.css', import.meta.url), 'utf8');
const workflow = readFileSync(new URL('../.github/workflows/pages.yml', import.meta.url), 'utf8');

function contrast(hexA, hexB) {
  const lum = (hex) => {
    const raw = hex.slice(1);
    const channels = [0, 2, 4].map((index) => {
      const value = parseInt(raw.slice(index, index + 2), 16) / 255;
      return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  };
  const [hi, lo] = [lum(hexA), lum(hexB)].sort((a, b) => b - a);
  return (hi + 0.05) / (lo + 0.05);
}

test('os exemplos estão em 2027 e começam com Exemplo:', () => {
  assert.ok(seed.length >= 6 && seed.length <= 8);
  for (const event of seed) {
    assert.match(event.titulo, /^Exemplo:/);
    assert.match(event.data, /^2027-/);
    assert.equal(Object.keys(validateEvent(event)).length, 0);
    assert.ok(CATEGORIAS.some((item) => item.id === event.categoria));
  }
  const ids = new Set(seed.map((event) => event.id));
  assert.equal(ids.size, seed.length);
  assert.equal(seed.filter((event) => event.dataFinal).length >= 2, true);
});

test('o arquivo salvo é estável e mantém acentos', () => {
  const once = serializeEvents(seed);
  const twice = serializeEvents(parseEventsDocument(once));
  assert.equal(twice, once);
  assert.match(once, /Confraternização/);
  assert.match(once, /ênfase/);
  assert.match(once, /Águas/);
  assert.equal(JSON.parse(once)[0].data <= JSON.parse(once).at(-1).data, true);
});

test('ordena por data e horário', () => {
  const sorted = sortEvents([
    { data: '2027-05-02', horario: '', titulo: 'Zebra', id: '1', dataFinal: '', local: '', descricao: '', categoria: 'Outro' },
    { data: '2027-05-02', horario: '09:00', titulo: 'Cedo', id: '2', dataFinal: '', local: '', descricao: '', categoria: 'Outro' },
    { data: '2027-04-01', horario: '19:00', titulo: 'Antes', id: '3', dataFinal: '', local: '', descricao: '', categoria: 'Outro' },
  ]);
  assert.deepEqual(sorted.map((event) => event.titulo), ['Antes', 'Cedo', 'Zebra']);
});

test('hoje em Brasília não vira o dia anterior', () => {
  const night = new Date('2027-03-06T02:00:00Z');
  assert.equal(todayIso(night), '2027-03-05');
  const event = { data: '2027-03-05', dataFinal: '' };
  assert.equal(isPast(event, todayIso(night)), false);
  assert.equal(isPast({ data: '2027-03-04', dataFinal: '' }, todayIso(night)), true);
});

test('evento de vários dias continua atual até a data final', () => {
  const retiro = seed.find((event) => event.id === 'exemplo-retiro-junho');
  assert.equal(isPast(retiro, '2027-06-12'), false);
  assert.equal(isPast(retiro, '2027-06-14'), true);
  assert.match(formatRange(retiro.data, retiro.dataFinal), /11 a 13 de junho de 2027/);
  assert.equal(formatTime('19:30'), '19h30');
});

test('próximos eventos e o ano inteiro', () => {
  const antes = buildAgendaView(seed, '2026-12-13');
  assert.equal(antes.featuredId, 'exemplo-culto-fevereiro');
  assert.equal(antes.upcoming.length, 3);
  assert.equal(antes.groups[0].key, '2027-02');
  assert.equal(antes.total, seed.length);
  assert.deepEqual(antes.years, [2027]);

  const noMeio = buildAgendaView(seed, '2027-07-01');
  assert.equal(noMeio.featuredId, 'exemplo-congresso-agosto');
  assert.equal(noMeio.upcoming.every((event) => !isPast(event, '2027-07-01')), true);
  assert.equal(selectUpcoming(seed, '2027-07-01')[0].titulo, 'Exemplo: Congresso de jovens');
  const passados = seed.filter((event) => isPast(event, '2027-07-01'));
  assert.equal(passados.length, 4);
});

test('título e data são obrigatórios', () => {
  const errors = validateEvent({
    titulo: '   ',
    data: '',
    dataFinal: '2027-01-01',
    horario: '99:00',
    local: '',
    descricao: '',
    categoria: 'Inventada',
  });
  assert.ok(errors.titulo);
  assert.ok(errors.data);
  assert.ok(errors.horario);
  assert.ok(errors.categoria);
  const range = validateEvent({
    titulo: 'Retiro',
    data: '2027-06-13',
    dataFinal: '2027-06-11',
    horario: '',
    local: '',
    descricao: '',
    categoria: 'Retiro',
  });
  assert.match(range.dataFinal, /depois/);
  assert.equal(validateEvents(seed).length, 0);
});

test('cópia não empilha o sufixo', () => {
  assert.equal(copyTitle('Exemplo: Culto de Jovens'), 'Exemplo: Culto de Jovens (cópia)');
  assert.equal(copyTitle('Exemplo: Culto de Jovens (cópia)'), 'Exemplo: Culto de Jovens (cópia)');
});

test('base64 UTF-8 preserva português com acento', () => {
  const text = 'Confraternização de aniversariantes — ênfase e gratidão no Sítio Recanto das Águas';
  const encoded = encodeUtf8Base64(text);
  assert.equal(decodeUtf8Base64(encoded), text);
  const wrapped = encoded.replace(/(.{8})/g, '$1\n');
  assert.equal(decodeUtf8Base64(wrapped), text);
  assert.equal(Buffer.from(encoded, 'base64').toString('utf8'), text);
});

test('salvar pede o sha e grava o JSON em base64', async () => {
  const token = 'token-de-teste';
  const jsonText = serializeEvents([{
    ...seed.find((event) => event.categoria === 'Confraternização'),
    descricao: 'Celebração com ação de graças.',
  }]);
  const calls = [];
  const fetchImpl = async (url, options = {}) => {
    calls.push({ url, options });
    if (!options.method || options.method === 'GET') {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          sha: 'abc123sha',
          content: encodeUtf8Base64('{}\n'),
        }),
      };
    }
    return { ok: true, status: 200, json: async () => ({ content: { sha: 'novo' } }) };
  };

  await saveEventsFile({ token, jsonText, fetchImpl });

  assert.equal(calls.length, 2);
  const get = calls[0];
  const put = calls[1];
  assert.equal(get.options.method, 'GET');
  assert.match(get.url, /\/repos\/Gabriel7z\/Agenda-jovems\/contents\/data\/eventos\.json\?ref=main$/);
  assert.equal(put.options.method, 'PUT');
  assert.equal(put.url, 'https://api.github.com/repos/Gabriel7z/Agenda-jovems/contents/data/eventos.json');
  assert.equal(put.options.headers.Authorization, `Bearer ${token}`);
  assert.equal(put.options.headers.Accept, 'application/vnd.github+json');
  assert.equal(put.options.headers['X-GitHub-Api-Version'], '2022-11-28');
  assert.equal(put.options.headers['User-Agent'], 'agenda-jovens-adesa-829');

  const body = JSON.parse(put.options.body);
  assert.equal(body.sha, 'abc123sha');
  assert.equal(body.branch, 'main');
  assert.equal(body.message, COMMIT_MESSAGE);
  assert.equal(decodeUtf8Base64(body.content), jsonText);
  assert.equal(Buffer.from(body.content, 'base64').toString('utf8'), jsonText);
  assert.equal(body.content.includes(token), false);
  assert.match(decodeUtf8Base64(body.content), /Confraternização/);
  assert.match(decodeUtf8Base64(body.content), /Celebração/);
  assert.equal(jsonText.includes(token), false);
});

test('arquivo novo é criado sem sha', async () => {
  const body = buildPutBody({
    message: COMMIT_MESSAGE,
    jsonText: '[]\n',
    branch: GITHUB.branch,
  });
  assert.equal(Object.hasOwn(body, 'sha'), false);
  assert.equal(decodeUtf8Base64(body.content), '[]\n');

  const calls = [];
  await saveEventsFile({
    token: 'token-de-teste',
    jsonText: '[]\n',
    fetchImpl: async (url, options = {}) => {
      calls.push({ url, method: options.method, body: options.body });
      if (options.method === 'GET') return { ok: false, status: 404, json: async () => ({}) };
      return { ok: true, status: 201, json: async () => ({}) };
    },
  });
  const put = JSON.parse(calls[1].body);
  assert.equal(Object.hasOwn(put, 'sha'), false);
  assert.equal(put.branch, 'main');
});

test('chave recusada não chega a gravar', async () => {
  const calls = [];
  await assert.rejects(
    saveEventsFile({
      token: 'token-de-teste',
      jsonText: '{}\n',
      fetchImpl: async (url, options = {}) => {
        calls.push(options.method);
        return { ok: false, status: 401, json: async () => ({ message: 'bad' }) };
      },
    }),
    (error) => error.status === 401,
  );
  assert.deepEqual(calls, ['GET']);
  assert.match(githubErrorMessage({ code: 'missing-token' }), /chave do GitHub/);
  assert.match(PUBLISH_SUCCESS, /1 a 2 minutos/);
});

test('não grava se o texto contém a chave', async () => {
  await assert.rejects(
    saveEventsFile({
      token: 'segredo-unico',
      jsonText: 'segredo-unico\n',
      fetchImpl: async () => {
        throw new Error('não deveria chamar a rede');
      },
    }),
    (error) => error.code === 'token-leak',
  );
});

test('leitura da API decodifica o conteúdo com quebras de linha', async () => {
  const original = '{\n  "titulo": "Confraternização"\n}\n';
  const encoded = encodeUtf8Base64(original).replace(/(.{10})/g, '$1\n');
  let authorization = '';
  const result = await readEventsFile({
    token: 'token-de-teste',
    fetchImpl: async (url, options) => {
      authorization = options.headers.Authorization;
      assert.match(url, /ref=main/);
      return {
        ok: true,
        status: 200,
        json: async () => ({ sha: 'sha-lido', content: encoded }),
      };
    },
  });
  assert.equal(result.sha, 'sha-lido');
  assert.equal(result.text, original);
  assert.equal(authorization, 'Bearer token-de-teste');
});

test('a página pública não aponta para a área de organizar', () => {
  assert.equal(/admin/i.test(indexHtml), false);
  assert.equal(/admin/i.test(publicJs), false);
  assert.match(indexHtml, /<title>Agenda Jovens Adesa 829<\/title>/);
  assert.match(indexHtml, /property="og:title" content="Agenda Jovens Adesa 829"/);
  assert.match(indexHtml, /property="og:locale" content="pt_BR"/);
  assert.equal(/noindex/i.test(indexHtml), false);
  assert.match(indexHtml, /href="css\/styles\.css/);
  assert.match(indexHtml, /src="js\/public\.js/);
  assert.match(indexHtml, /lang="pt-BR"/);
  assert.equal(indexHtml.includes('href="/'), false);
  assert.equal(indexHtml.includes('src="/'), false);
});

test('o calendário de fevereiro de 2027 começa na segunda e marca o culto', () => {
  const cells = buildMonthCalendar(2027, 2, seed, '2026-12-27');
  assert.equal(cells.length, 35);
  assert.equal(cells[0], null);
  assert.equal(cells[1].day, 1);
  assert.equal(cells[1].iso, '2027-02-01');
  const culto = cells.find((cell) => cell?.iso === '2027-02-06');
  assert.equal(culto.events[0].id, 'exemplo-culto-fevereiro');
  assert.match(dayButtonLabel(culto), /sábado, 6 de fevereiro de 2027/);
  assert.match(dayButtonLabel(culto), /Exemplo: Culto de Jovens/);
  assert.equal(cells.at(-1), null);
});

test('evento de vários dias aparece em cada dia do calendário', () => {
  assert.equal(eventsOnDay(seed, '2027-06-12')[0].id, 'exemplo-retiro-junho');
  assert.equal(eventsOnDay(seed, '2027-06-14').length, 0);
  assert.equal(eventsInMonth(seed, 2027, 6).some((event) => event.id === 'exemplo-retiro-junho'), true);
  assert.equal(eventsInMonth(seed, 2027, 1).length, 0);
});

test('o calendário abre no mês do próximo evento', () => {
  assert.deepEqual(initialCalendarMonth(seed, '2026-12-27'), { year: 2027, month: 2 });
  assert.equal(initialSelectedDay(seed, '2026-12-27', 2027, 2), '2027-02-06');
  assert.deepEqual(initialCalendarMonth(seed, '2027-06-12'), { year: 2027, month: 6 });
  assert.equal(initialSelectedDay(seed, '2027-06-12', 2027, 6), '2027-06-12');
  assert.deepEqual(initialCalendarMonth(seed, '2027-12-20'), { year: 2027, month: 12 });
  assert.match(publicJs, /Calendário/);
  assert.match(css, /\.cal-grid/);
  assert.match(publicJs, /'proximo'/);
  assert.match(publicJs, /'dia'/);
  assert.match(publicJs, /'mes'/);
});

test('a página de organizar não é indexada e lista as categorias', () => {
  assert.match(adminHtml, /noindex, nofollow/);
  assert.match(adminHtml, /Sair \/ esquecer chave/);
  assert.match(adminHtml, /Salvar no site/);
  for (const categoria of CATEGORIAS) {
    assert.match(adminHtml, new RegExp(`value="${categoria.id}"`));
  }
});

test('o workflow publica com as actions oficiais', () => {
  assert.match(workflow, /actions\/configure-pages@v6/);
  assert.match(workflow, /actions\/upload-pages-artifact@v5/);
  assert.match(workflow, /actions\/deploy-pages@v5/);
  assert.match(workflow, /branches:\s*\n\s*- main/);
  assert.match(workflow, /pages: write/);
  assert.match(workflow, /id-token: write/);
});

test('cores das categorias e dos eventos passados têm contraste', () => {
  for (const categoria of CATEGORIAS) {
    assert.ok(contrast(categoria.color, categoria.bg) >= 4.5, categoria.id);
  }
  assert.ok(contrast('#4a433c', '#f3efe8') >= 4.5);
  assert.ok(contrast('#ffffff', '#8d3416') >= 4.5);
  assert.ok(contrast('#2a2118', '#fbf6ef') >= 4.5);
  assert.match(css, /--past-ink: #4a433c/);
  assert.match(css, /--past-bg: #f3efe8/);
  assert.match(css, /\.card\.is-past/);
});
