import {
  CATEGORIAS,
  categoryMeta,
  copyTitle,
  countLabel,
  createId,
  formatMeta,
  formatRange,
  parseEventsDocument,
  serializeEvents,
  validateEvent,
  validateEvents,
} from './eventos.js';
import {
  COMMIT_MESSAGE,
  GITHUB,
  PUBLISH_SUCCESS,
  TOKEN_STORAGE_KEY,
  githubErrorMessage,
  readEventsFile,
  saveEventsFile,
} from './github.js';

const state = {
  events: [],
  baseline: '',
  editingId: null,
  token: '',
  pendingDeleteId: null,
  saving: false,
};

const form = document.querySelector('#form-evento');
const formTitle = document.querySelector('#form-titulo');
const submitButton = document.querySelector('#enviar-form');
const cancelButton = document.querySelector('#cancelar-edicao');
const listEl = document.querySelector('#lista');
const listSummary = document.querySelector('#lista-resumo');
const pendingEl = document.querySelector('#aviso-pendente');
const resultEl = document.querySelector('#resultado');
const formNote = document.querySelector('#aviso-form');
const keyState = document.querySelector('#chave-estado');
const keyInput = document.querySelector('#chave');
const saveButtons = [...document.querySelectorAll('.js-salvar')];
const dialog = document.querySelector('#dialogo-excluir');
const dialogText = document.querySelector('#exclusao-resumo');

function showNote(node, message, kind) {
  node.hidden = !message;
  node.textContent = message || '';
  node.classList.remove('ok', 'bad');
  if (kind) node.classList.add(kind);
}

function readStoredToken() {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function writeStoredToken(token) {
  localStorage.setItem(TOKEN_STORAGE_KEY, token);
}

function clearStoredToken() {
  localStorage.removeItem(TOKEN_STORAGE_KEY);
}

function field(name) {
  return form.elements.namedItem(name);
}

function readForm() {
  return {
    titulo: field('titulo').value.trim(),
    data: field('data').value,
    dataFinal: field('dataFinal').value,
    horario: field('horario').value,
    local: field('local').value.trim(),
    descricao: field('descricao').value.trim(),
    categoria: field('categoria').value,
  };
}

function setFieldError(name, message) {
  const input = field(name);
  const error = document.querySelector(`#erro-${name}`);
  input.setAttribute('aria-invalid', message ? 'true' : 'false');
  if (error) {
    error.hidden = !message;
    error.textContent = message || '';
  }
}

function clearErrors() {
  ['titulo', 'data', 'dataFinal', 'horario', 'local', 'descricao', 'categoria'].forEach((name) => {
    setFieldError(name, '');
  });
}

function fillForm(event) {
  field('titulo').value = event?.titulo || '';
  field('data').value = event?.data || '';
  field('dataFinal').value = event?.dataFinal || '';
  field('horario').value = event?.horario || '';
  field('local').value = event?.local || '';
  field('descricao').value = event?.descricao || '';
  field('categoria').value = event?.categoria || CATEGORIAS[0].id;
  clearErrors();
}

function formIsOpen() {
  if (state.editingId) return true;
  const data = readForm();
  return Boolean(data.titulo || data.data || data.dataFinal || data.horario || data.local || data.descricao);
}

function setEditing(event) {
  state.editingId = event ? event.id : null;
  fillForm(event);
  formTitle.textContent = event ? 'Editar evento' : 'Novo evento';
  submitButton.textContent = event ? 'Atualizar este evento' : 'Adicionar evento';
  cancelButton.hidden = !event;
  if (event) {
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    field('titulo').focus();
  }
}

function markDirty() {
  const dirty = serializeEvents(state.events) !== state.baseline;
  pendingEl.hidden = !dirty;
}

function renderList() {
  const events = state.events;
  listSummary.textContent = events.length
    ? `${countLabel(events.length)}, em ordem de data.`
    : 'Nenhum evento ainda.';
  listEl.replaceChildren();
  if (!events.length) {
    listEl.append(Object.assign(document.createElement('p'), {
      className: 'empty',
      textContent: 'Adicione o primeiro evento no formulário acima.',
    }));
    markDirty();
    return;
  }

  events.forEach((event) => {
    const article = document.createElement('article');
    article.className = 'card admin-card';
    const cat = categoryMeta(event.categoria);
    article.style.setProperty('--cat', cat.color);
    article.style.setProperty('--cat-bg', cat.bg);
    const title = document.createElement('h3');
    title.className = 'event-title';
    title.textContent = event.titulo || 'Sem título';
    const when = document.createElement('p');
    when.className = 'when';
    when.textContent = event.data ? formatRange(event.data, event.dataFinal) : 'Sem data';
    article.append(title, when);
    const meta = formatMeta(event);
    if (meta) {
      const line = document.createElement('p');
      line.className = 'meta';
      line.textContent = meta;
      article.append(line);
    }
    if (event.descricao) {
      const desc = document.createElement('p');
      desc.className = 'desc';
      desc.textContent = event.descricao;
      article.append(desc);
    }
    const footer = document.createElement('p');
    footer.className = 'card-footer';
    const pill = document.createElement('span');
    pill.className = 'cat-pill';
    pill.textContent = event.categoria || 'Sem categoria';
    footer.append(pill);
    article.append(footer);

    const actions = document.createElement('div');
    actions.className = 'btn-row';
    actions.append(
      actionButton('Editar', 'editar', event.id),
      actionButton('Duplicar', 'duplicar', event.id),
      actionButton('Excluir', 'excluir', event.id, true),
    );
    article.append(actions);
    listEl.append(article);
  });
  markDirty();
}

function actionButton(label, action, id, danger) {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = danger ? 'btn btn-quiet danger' : 'btn btn-quiet';
  button.dataset.action = action;
  button.dataset.id = id;
  button.textContent = label;
  return button;
}

function applyForm(data) {
  if (state.editingId) {
    state.events = state.events.map((event) => (
      event.id === state.editingId ? { ...event, ...data } : event
    ));
  } else {
    state.events = [...state.events, { ...data, id: createId() }];
  }
  state.events = parseEventsDocument(serializeEvents(state.events));
  setEditing(null);
  renderList();
}

function onSubmitForm(event) {
  event.preventDefault();
  const data = readForm();
  const errors = validateEvent(data);
  clearErrors();
  const names = Object.keys(errors);
  if (names.length) {
    names.forEach((name) => setFieldError(name, errors[name]));
    showNote(formNote, 'Faltam dados obrigatórios. Veja os avisos em vermelho.', 'bad');
    field(names[0]).scrollIntoView({ behavior: 'smooth', block: 'center' });
    field(names[0]).focus({ preventScroll: true });
    return;
  }
  const wasEditing = Boolean(state.editingId);
  applyForm(data);
  showNote(
    formNote,
    wasEditing
      ? 'Evento atualizado na lista. Toque em Salvar no site para o grupo ver.'
      : 'Evento adicionado à lista. Toque em Salvar no site para o grupo ver.',
    'ok',
  );
  formNote.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

async function loadPublicFile() {
  const url = new URL('../data/eventos.json', import.meta.url);
  url.searchParams.set('v', String(Date.now()));
  const response = await fetch(url, { cache: 'no-store' });
  if (!response.ok) throw new Error('http');
  const events = parseEventsDocument(await response.text());
  state.events = events;
  state.baseline = serializeEvents(events);
  renderList();
}

async function adoptRemote(token) {
  const remote = await readEventsFile({ ...GITHUB, token });
  const events = parseEventsDocument(remote.text);
  if (serializeEvents(state.events) === state.baseline) {
    state.events = events;
    state.baseline = serializeEvents(events);
    renderList();
  }
  return remote.sha;
}

function setKeyMessage(message, kind) {
  showNote(keyState, message, kind);
}

async function guardToken(token, { store }) {
  setKeyMessage('Conferindo a chave…', '');
  try {
    await adoptRemote(token);
  } catch (error) {
    if (error.status !== 404) {
      state.token = '';
      const message = error.status === 401 || error.status === 403
        ? 'Não consegui usar essa chave. Confira se ela é só deste repositório e se Contents está em ler e escrever. A chave não foi guardada.'
        : githubErrorMessage(error);
      setKeyMessage(message, 'bad');
      return false;
    }
  }
  state.token = token;
  keyInput.value = '';
  if (store) {
    try {
      writeStoredToken(token);
    } catch {
      setKeyMessage('A chave funcionou, mas este navegador não deixou guardá-la. Dá para salvar nesta visita.', 'ok');
      return true;
    }
  }
  setKeyMessage('Chave guardada só neste navegador. Você já pode salvar a agenda.', 'ok');
  return true;
}

async function onSave() {
  if (state.saving) return;
  showNote(resultEl, '', '');
  if (formIsOpen()) {
    const editing = Boolean(state.editingId);
    showNote(
      resultEl,
      editing
        ? 'Você está editando um evento. Toque em Atualizar este evento ou em Cancelar, e depois salve.'
        : 'Tem um evento no formulário que ainda não entrou na lista. Toque em Adicionar evento, ou apague o formulário, e depois salve.',
      'bad',
    );
    form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    return;
  }
  if (!state.token) {
    showNote(resultEl, githubErrorMessage({ code: 'missing-token' }), 'bad');
    return;
  }
  const problems = validateEvents(state.events);
  if (problems.length) {
    showNote(resultEl, 'Tem evento sem título ou sem data. Edite a lista antes de salvar.', 'bad');
    return;
  }
  const jsonText = serializeEvents(state.events);
  if (jsonText === state.baseline) {
    showNote(resultEl, 'Nada mudou para salvar.', '');
    return;
  }

  state.saving = true;
  saveButtons.forEach((button) => {
    button.disabled = true;
    button.textContent = 'Salvando…';
  });
  try {
    await saveEventsFile({
      ...GITHUB,
      token: state.token,
      jsonText,
      message: COMMIT_MESSAGE,
    });
    state.baseline = jsonText;
    markDirty();
    showNote(resultEl, PUBLISH_SUCCESS, 'ok');
  } catch (error) {
    if (error.status === 401 || error.status === 403) {
      state.token = '';
      try { clearStoredToken(); } catch { /* memória já foi limpa */ }
    }
    showNote(resultEl, githubErrorMessage(error), 'bad');
  } finally {
    state.saving = false;
    saveButtons.forEach((button) => {
      button.disabled = false;
      button.textContent = 'Salvar no site';
    });
  }
}

function onListClick(event) {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const current = state.events.find((item) => item.id === button.dataset.id);
  if (!current) return;
  if (button.dataset.action === 'editar') {
    setEditing(current);
    showNote(formNote, '', '');
    return;
  }
  if (button.dataset.action === 'duplicar') {
    const copy = {
      ...current,
      id: createId(),
      titulo: copyTitle(current.titulo),
    };
    state.events = parseEventsDocument(serializeEvents([...state.events, copy]));
    renderList();
    setEditing(copy);
    showNote(formNote, 'Cópia criada. Ajuste a data se precisar e depois salve no site.', 'ok');
    return;
  }
  if (button.dataset.action === 'excluir') {
    state.pendingDeleteId = current.id;
    dialogText.textContent = `${current.titulo}. ${current.data ? formatRange(current.data, current.dataFinal) : ''}`;
    dialog.showModal();
  }
}

function confirmDelete() {
  const id = state.pendingDeleteId;
  state.pendingDeleteId = null;
  dialog.close();
  if (!id) return;
  if (state.editingId === id) setEditing(null);
  state.events = state.events.filter((event) => event.id !== id);
  renderList();
  showNote(formNote, 'Evento tirado da lista. Toque em Salvar no site para publicar.', 'ok');
}

form.addEventListener('submit', onSubmitForm);
form.addEventListener('input', () => {
  const active = document.activeElement;
  if (active && active.name) setFieldError(active.name, '');
});
cancelButton.addEventListener('click', () => {
  setEditing(null);
  showNote(formNote, '', '');
});
listEl.addEventListener('click', onListClick);
document.querySelector('#confirmar-exclusao').addEventListener('click', confirmDelete);
document.querySelector('#cancelar-exclusao').addEventListener('click', () => {
  state.pendingDeleteId = null;
  dialog.close();
});
saveButtons.forEach((button) => button.addEventListener('click', onSave));
document.querySelector('#guardar-chave').addEventListener('click', async () => {
  const token = keyInput.value.trim();
  if (!token) {
    setKeyMessage('Cole a chave do GitHub antes de guardar.', 'bad');
    keyInput.focus();
    return;
  }
  await guardToken(token, { store: true });
});
document.querySelector('#esquecer-chave').addEventListener('click', () => {
  state.token = '';
  keyInput.value = '';
  try { clearStoredToken(); } catch { /* segue sem a chave */ }
  setKeyMessage('Chave apagada deste navegador. Dá para ver a agenda, mas não para salvar.', '');
});

window.addEventListener('beforeunload', (event) => {
  const dirtyList = serializeEvents(state.events) !== state.baseline;
  if (dirtyList || formIsOpen()) {
    event.preventDefault();
    event.returnValue = '';
  }
});

async function boot() {
  try {
    await loadPublicFile();
  } catch {
    listSummary.textContent = 'Não foi possível carregar os eventos. Atualize a página.';
  }
  const stored = readStoredToken();
  if (!stored) {
    setKeyMessage('Dá para ver e montar a agenda aqui, mas para publicar é preciso colar a chave do GitHub. Sem a chave, nada é salvo no site.', '');
    return;
  }
  await guardToken(stored, { store: false });
}

boot();
