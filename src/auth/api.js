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

// 로그인 세션을 구분하는 표식. 리프레시 토큰이 바뀌어도 같은 로그인이면 같은 표식을 쓰고,
// 다른 로그인(다른 계정이나 다시 한 로그인)은 새 표식을 받는다. 갱신 전에 보낸 요청이
// 다른 세션의 토큰으로 다시 가거나 다른 세션을 지우지 않도록 요청을 시작할 때 캡처해 둔다.
const lineages = new Map();
const lineageKey = session => session?.refreshToken || session?.accessToken || null;

function lineageOf(session) {
  const key = lineageKey(session);
  if (!key) return null;
  if (!lineages.has(key)) lineages.set(key, {});
  return lineages.get(key);
}

/** 저장된 세션이 요청을 시작할 때 캡처한 세션과 같은 로그인인지 본다. */
function isSameSession(session, origin) {
  const key = lineageKey(session);
  return key ? lineages.get(key) === origin : origin === null;
}

function endSession(getStorage = sessionStore) {
  const key = lineageKey(readSession(getStorage));
  if (key) lineages.delete(key);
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
  // 토큰만 바뀌었을 뿐 같은 로그인이므로 표식을 새 리프레시 토큰으로 옮긴다.
  const lineage = lineages.get(refreshToken);
  lineages.delete(refreshToken);
  if (lineage) lineages.set(data.refreshToken, lineage);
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
  const first = readSession(getStorage);
  const used = first?.accessToken || null;
  const origin = lineageOf(first);
  const response = await send(used);
  if (response.status !== 401 || !used) return response;

  let session = readSession(getStorage);
  // 응답을 기다리는 동안 다른 로그인으로 바뀌었으면 이 요청은 다시 보내지 않는다.
  if (!isSameSession(session, origin)) return response;
  // 다른 요청이 이미 갱신했으면 새 토큰으로 바로 다시 보낸다.
  if (session.accessToken === used) {
    if (!session.refreshToken) return response;
    const failure = await renewOnce(session.refreshToken, getStorage, fetch);
    if (failure) return failure.clone();
    session = readSession(getStorage);
    if (!isSameSession(session, origin)) return response;
  }
  return session.accessToken !== used ? send(session.accessToken) : response;
}

/**
 * 지금 로그인 세션을 가리키는 표식. 오래 걸리는 작업을 시작할 때 받아 두었다가
 * `clearSession`에 넘기면, 그 사이 다른 로그인으로 바뀐 경우 새 세션을 지우지 않는다.
 */
export const currentSession = getStorage => lineageOf(readSession(getStorage));

/** 표식의 세션이 아직 저장돼 있을 때만 토큰을 지운다. 지웠으면 true. */
export function clearSession(mark, getStorage) {
  if (!isSameSession(readSession(getStorage), mark)) return false;
  endSession(getStorage);
  return true;
}

/**
 * 서버 세션을 지우고 토큰을 버린다. 결과는 세 가지다.
 * - `true`: 로그아웃이 끝났다. 서버가 처리했거나 이미 끝난 세션(갱신 거절로 정리된 경우)이어서
 *   토큰을 지웠다. 응답을 기다리는 동안 다른 로그인으로 바뀌어 지울 것이 없는 경우도 `true`다.
 * - `'rejected'`: 토큰을 갱신한 뒤에도 서버가 401로 거절했다. 서버가 세션을 지웠는지 알 수 없어
 *   `logout()`은 새 토큰을 지우지 않는다. 마이페이지의 `signOut()`은 이 경우에도 `clearSession`으로
 *   같은 로그인의 토큰을 지우고 로그인 화면으로 보낸다(#34: 요청이 실패해도 토큰은 지운다).
 *   서버 세션은 남았을 수 있다.
 * - `'unreachable'`: 서버에 알리지 못했다(연결 오류, 갱신 중 오류, 서버 오류). `logout()`은 토큰을
 *   지우지 않는다. `signOut()`이 `clearSession`으로 지운다.
 * 로그아웃을 시작한 로그인과 같은 로그인일 때만 토큰을 지우므로, 응답을 기다리는 동안
 * 새로 로그인한 세션은 그대로 남는다.
 */
export async function logout(deps = {}) {
  const first = readSession(deps.getStorage);
  const used = first?.accessToken;
  const origin = lineageOf(first);
  let response;
  try {
    response = await apiFetch('/auth/logout', { method: 'POST' }, deps);
  } catch {
    return 'unreachable';
  }
  const current = readSession(deps.getStorage);
  const same = isSameSession(current, origin);
  if (response.ok) {
    if (same) endSession(deps.getStorage);
    return true;
  }
  if (response.status !== 401) return 'unreachable';
  // 갱신이 거절돼 세션이 정리됐거나 다른 로그인으로 바뀌었으면 이 로그아웃이 지울 것이 없다.
  if (!same) return true;
  // 같은 세션이 남아 있는데 토큰이 갱신된 뒤에도 거절됐으면 서버가 세션을 지웠는지 알 수 없다.
  if (current?.accessToken !== used) return 'rejected';
  endSession(deps.getStorage);
  return true;
}
