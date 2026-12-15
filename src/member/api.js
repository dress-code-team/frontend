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
 * 마이페이지 로그아웃. 'done'이면 로그인 화면으로 보내고, 'failed'면 토큰을 둔 채 실패를 알려
 * 다시 시도하게 한다. 서버에 알리지 못했을 때는 토큰을 지우고 'done'으로 본다.
 * 갱신 뒤에도 서버가 거절한 경우만 서버 세션이 남았을 수 있어 'failed'다.
 */
export async function signOut(deps = {}) {
  const mark = currentSession(deps.getStorage);
  const result = await logout(deps);
  if (result === 'rejected') return 'failed';
  if (result === 'unreachable') clearSession(mark, deps.getStorage);
  return 'done';
}
