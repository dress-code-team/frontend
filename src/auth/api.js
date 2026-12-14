import { TOKEN_KEY } from './google.js';

const sessionStore = () => window.sessionStorage;

function readSession(getStorage = sessionStore) {
  try {
    return JSON.parse(getStorage().getItem(TOKEN_KEY));
  } catch {
    return null;
  }
}

/** 저장한 액세스 토큰. 없거나 저장소를 읽을 수 없으면 null. */
export function readAccessToken(getStorage) {
  return readSession(getStorage)?.accessToken || null;
}

// 회원 번호가 없는 구버전 로그인의 초안 식별자. 저장소에 적지 못해도 로그인한 동안은 같은 값을 쓴다.
let unsavedSessionId;
export const fallbackSessionId = () => (unsavedSessionId ??= crypto.randomUUID());

function endSession(getStorage = sessionStore) {
  getStorage().removeItem(TOKEN_KEY);
  unsavedSessionId = undefined;
}

// 리프레시 토큰은 한 번만 쓸 수 있어, 동시에 401을 받은 요청은 갱신 하나를 같이 기다린다.
let renewing = null;

function renewOnce(refreshToken, getStorage, fetch) {
  if (renewing?.refreshToken !== refreshToken) {
    const current = { refreshToken };
    current.done = renew(refreshToken, getStorage, fetch)
      .finally(() => { if (renewing === current) renewing = null; });
    renewing = current;
  }
  return renewing.done;
}

/** 토큰을 새로 받아 저장한다. 서버가 처리하지 못하면 토큰을 두고 그 응답을 돌려준다. */
async function renew(refreshToken, getStorage = sessionStore, fetch) {
  const response = await fetch('/api/auth/refresh', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refreshToken }),
  });
  // 돌려주는 응답은 호출한 쪽이 읽을 수 있게 본문을 남겨 둔다.
  const data = (await response.clone().json().catch(() => null))?.data;
  const session = readSession(getStorage);
  // 갱신하는 동안 로그아웃했으면 아무것도 바꾸지 않는다.
  if (session?.refreshToken !== refreshToken) return null;
  if (response.status === 401) {
    endSession(getStorage);
    return null;
  }
  if (!response.ok) return response;
  if (!data?.accessToken || !data.refreshToken) throw new Error('토큰 갱신 응답 오류');
  getStorage().setItem(TOKEN_KEY, JSON.stringify(
    { ...session, accessToken: data.accessToken, refreshToken: data.refreshToken }));
  return null;
}

/**
 * 로그인한 사용자의 API 호출. path는 `/api`를 뺀 백엔드 경로다.
 * 401이면 토큰을 갱신해 한 번 다시 보낸다. 그 밖의 응답과 다시 로그인해야 하는 401은
 * 그대로 돌려주므로 호출한 화면에서 처리한다. 갱신 중 연결이 끊기면 예외를 던진다.
 */
export async function apiFetch(path, options = {}, { getStorage, fetch = globalThis.fetch } = {}) {
  const send = token => {
    const headers = new Headers(options.headers);
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`/api${path}`, { ...options, headers });
  };
  const used = readAccessToken(getStorage);
  const response = await send(used);
  if (response.status !== 401 || !used) return response;

  let session = readSession(getStorage);
  // 다른 요청이 이미 갱신했으면 새 토큰으로 바로 다시 보낸다.
  if (session?.accessToken === used) {
    if (!session.refreshToken) return response;
    const failure = await renewOnce(session.refreshToken, getStorage, fetch);
    if (failure) return failure.clone();
    session = readSession(getStorage);
  }
  return session?.accessToken && session.accessToken !== used ? send(session.accessToken) : response;
}

/** 서버 세션을 지우고 토큰을 버린다. 서버가 처리했는지 알 수 없으면 토큰을 두고 false를 돌려준다. */
export async function logout(deps = {}) {
  let response;
  try {
    response = await apiFetch('/auth/logout', { method: 'POST' }, deps);
  } catch {
    return false;
  }
  // 갱신까지 거절된 401은 끝난 세션이다.
  if (!response.ok && response.status !== 401) return false;
  endSession(deps.getStorage);
  return true;
}
