import { TOKEN_KEY } from './google.js';

/** 저장한 액세스 토큰. 없거나 저장소를 읽을 수 없으면 null. */
export function readAccessToken(getStorage = () => window.sessionStorage) {
  try {
    return JSON.parse(getStorage().getItem(TOKEN_KEY))?.accessToken || null;
  } catch {
    return null;
  }
}

/**
 * 로그인한 사용자의 API 호출. path는 `/api`를 뺀 백엔드 경로다.
 * 응답은 그대로 돌려주므로 401을 포함한 오류는 호출한 화면에서 처리한다.
 */
export function apiFetch(path, options = {}, { getStorage, fetch = globalThis.fetch } = {}) {
  const headers = new Headers(options.headers);
  const token = readAccessToken(getStorage);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  return fetch(`/api${path}`, { ...options, headers });
}
