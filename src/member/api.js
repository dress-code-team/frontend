import { clearSession, currentSession, logout } from '../auth/api.js';
import { ApiError, request } from '../taste/api.js';

export const NICKNAME_LIMIT = 20;

/** 마이페이지에 보여 줄 닉네임과 용어 설명 기본값. */
export async function fetchMe(deps) {
  const data = await request('/me', {}, deps);
  if (typeof data?.nickname !== 'string' || typeof data.terminologyEnabled !== 'boolean') {
    throw new ApiError(200, null);
  }
  return { nickname: data.nickname, terminologyEnabled: data.terminologyEnabled };
}

/** 닉네임만 바꾸고 서버에 저장된 값을 돌려준다. 보내지 않은 용어 설명 설정은 그대로 남는다. */
export async function saveNickname(nickname, deps) {
  const data = await request('/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ nickname: nickname.trim() }),
  }, deps);
  if (typeof data?.nickname !== 'string') throw new ApiError(200, null);
  return data.nickname;
}

/** 저장하기 전에 알릴 안내. 저장할 수 있으면 null. 글자 수는 백엔드처럼 코드 포인트로 센다. */
export function invalidNickname(nickname) {
  const length = [...nickname.trim()].length;
  if (length === 0 || length > NICKNAME_LIMIT) return `닉네임은 1~${NICKNAME_LIMIT}자로 입력해 주세요.`;
  return null;
}

/**
 * 마이페이지 로그아웃. 서버가 끝냈든, 알리지 못했든, 갱신 뒤에도 거절했든 브라우저의 토큰은 지우고
 * 'done'으로 본다(#34). 갱신 중에 다른 계정으로 바뀌었으면 그 계정은 지우지 않는다.
 * 거절한 경우는 서버 세션이 남았을 수 있지만 이 기기에서는 로그아웃된다.
 */
export async function signOut(deps = {}) {
  const mark = currentSession(deps.getStorage);
  const result = await logout(deps);
  if (result !== true) clearSession(mark, deps.getStorage);
  return 'done';
}
