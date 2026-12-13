/**
 * Grava data/eventos.json pela API de conteúdos do GitHub.
 * O token só entra no cabeçalho Authorization. Nunca no arquivo,
 * na mensagem do commit, nem em console.
 */

import { serializeEvents } from './eventos.js';

export const GITHUB = {
  owner: 'Gabriel7z',
  repo: 'Agenda-jovems',
  branch: 'main',
  path: 'data/eventos.json',
};

export const COMMIT_MESSAGE = 'Atualiza a agenda de eventos';

export const TOKEN_STORAGE_KEY = 'jovensAdesa829.githubToken';

export const PUBLISH_SUCCESS =
  'Pronto, a agenda foi salva. A página pública atualiza em cerca de 1 a 2 minutos.';

export function encodeUtf8Base64(text) {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const size = 0x8000;
  for (let index = 0; index < bytes.length; index += size) {
    binary += String.fromCharCode(...bytes.subarray(index, index + size));
  }
  return btoa(binary);
}

export function decodeUtf8Base64(encoded) {
  const clean = String(encoded).replace(/\s/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return new TextDecoder().decode(bytes);
}

export function contentsUrl({ owner, repo, path, branch, method }) {
  const base = `https://api.github.com/repos/${owner}/${repo}/contents/${path}`;
  if (method === 'GET') return `${base}?ref=${encodeURIComponent(branch)}`;
  return base;
}

export function githubHeaders(token) {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'Content-Type': 'application/json',
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'agenda-jovens-adesa-829',
  };
}

export function buildPutBody({ message, jsonText, sha, branch }) {
  const body = {
    message,
    content: encodeUtf8Base64(jsonText),
    branch,
  };
  if (sha) body.sha = sha;
  return body;
}

export function githubErrorMessage(error) {
  const status = error?.status;
  if (error?.code === 'missing-token') {
    return 'Dá para ver e montar a agenda aqui, mas para publicar é preciso colar a chave do GitHub. Sem a chave, nada é salvo no site.';
  }
  if (error?.code === 'token-leak') {
    return 'A gravação foi bloqueada por segurança. Atualize a página e tente de novo.';
  }
  if (status === 401) {
    return 'Essa chave não foi aceita. Confira se você colou a chave certa.';
  }
  if (status === 403) {
    return 'Essa chave não tem permissão para gravar neste repositório. Em Contents, ela precisa estar em ler e escrever, só no Agenda-jovems.';
  }
  if (status === 409) {
    return 'A agenda foi alterada em outro lugar. Atualize a página e tente salvar de novo.';
  }
  if (status === 404) {
    return 'Não encontrei o arquivo da agenda no repositório.';
  }
  if (error?.code === 'network') {
    return 'Sem conexão com o GitHub. Verifique a internet e tente de novo.';
  }
  return 'Não consegui salvar agora. Tente de novo em instantes.';
}

async function request(fetchImpl, url, options) {
  try {
    return await fetchImpl(url, options);
  } catch {
    const error = new Error('network');
    error.code = 'network';
    throw error;
  }
}

/**
 * Lê o sha atual e grava o JSON. Se o arquivo ainda não existe, cria.
 * fetchImpl existe para os testes simularem a API.
 */
export async function saveEventsFile({
  owner = GITHUB.owner,
  repo = GITHUB.repo,
  path = GITHUB.path,
  branch = GITHUB.branch,
  token,
  jsonText,
  message = COMMIT_MESSAGE,
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    const error = new Error('missing-token');
    error.code = 'missing-token';
    throw error;
  }
  if (jsonText.includes(token)) {
    const error = new Error('token-leak');
    error.code = 'token-leak';
    throw error;
  }

  const headers = githubHeaders(token);
  const getUrl = contentsUrl({ owner, repo, path, branch, method: 'GET' });
  const getResponse = await request(fetchImpl, getUrl, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });

  let sha;
  if (getResponse.status === 404) {
    sha = undefined;
  } else if (!getResponse.ok) {
    const error = new Error('get-failed');
    error.code = 'get-failed';
    error.status = getResponse.status;
    throw error;
  } else {
    const data = await getResponse.json();
    sha = data.sha;
    if (!sha) {
      const error = new Error('missing-sha');
      error.code = 'missing-sha';
      throw error;
    }
  }

  const putUrl = contentsUrl({ owner, repo, path, branch, method: 'PUT' });
  const body = buildPutBody({ message, jsonText, sha, branch });
  const putResponse = await request(fetchImpl, putUrl, {
    method: 'PUT',
    headers,
    body: JSON.stringify(body),
    cache: 'no-store',
  });

  if (!putResponse.ok) {
    const error = new Error('put-failed');
    error.code = 'put-failed';
    error.status = putResponse.status;
    throw error;
  }

  return { sha, body };
}

/** Confere a chave lendo o arquivo. Devolve o JSON decodificado e o sha. */
export async function readEventsFile({
  owner = GITHUB.owner,
  repo = GITHUB.repo,
  path = GITHUB.path,
  branch = GITHUB.branch,
  token,
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    const error = new Error('missing-token');
    error.code = 'missing-token';
    throw error;
  }
  const headers = githubHeaders(token);
  const url = contentsUrl({ owner, repo, path, branch, method: 'GET' });
  const response = await request(fetchImpl, url, {
    method: 'GET',
    headers,
    cache: 'no-store',
  });
  if (!response.ok) {
    const error = new Error('get-failed');
    error.code = 'get-failed';
    error.status = response.status;
    throw error;
  }
  const data = await response.json();
  return {
    sha: data.sha,
    text: decodeUtf8Base64(data.content || ''),
  };
}

export function eventsJson(events) {
  return serializeEvents(events);
}
