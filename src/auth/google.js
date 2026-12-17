import { INTRO_PATH, shouldShowIntro } from '../taste/intro.js';

// 클라이언트 ID는 브라우저에 공개되는 값이다. 시크릿은 백엔드에만 둔다.
const CLIENT_ID = '686755840513-h7h0prnifkjml7gasoj625m0cjdk0kph.apps.googleusercontent.com';
export const CALLBACK_PATH = '/auth/google/callback';
const STATE_KEY = 'google-oauth-state';
export const TOKEN_KEY = 'auth-tokens';

const FAILED = '로그인하지 못했습니다. 잠시 후 다시 시도해 주세요.';
const STORAGE_BLOCKED = '로그인하려면 브라우저에서 사이트 데이터 저장을 허용해 주세요.';

// 저장이 차단된 브라우저는 sessionStorage를 읽는 것만으로도 예외를 던진다.
function withStorage(action) {
  try {
    return action();
  } catch {
    throw new Error(STORAGE_BLOCKED);
  }
}

export function buildAuthUrl(origin, state) {
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: origin + CALLBACK_PATH,
    response_type: 'code',
    scope: 'openid profile',
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${query}`;
}

export function startGoogleLogin(browser = window) {
  const state = crypto.randomUUID();
  withStorage(() => browser.sessionStorage.setItem(STATE_KEY, state));
  browser.location.assign(buildAuthUrl(browser.location.origin, state));
}

/** 기본 시안이 없으면 취향 탐색 안내, 있으면 홈에서 시작한다. */
// login이 없으면 안내 대상이 아니므로 예외 없이 /home을 돌려준다. 의도한 안전한 기본값이다.
// 호출부(GoogleCallback.jsx)는 로그인에 성공했을 때만 부르며 항상 객체를 넘긴다.
// /taste/intro(INTRO_PATH)는 App.jsx에 등록된 경로다.
export function startPath(login) {
  return shouldShowIntro(login) ? INTRO_PATH : '/home';
}

/** 콜백 주소를 확인하고 백엔드에 로그인한다. 실패하면 화면에 보여줄 문구를 담아 던진다. */
export async function completeGoogleLogin({ search, origin, getStorage, fetch }) {
  const params = new URLSearchParams(search);
  const storage = withStorage(getStorage);
  const expected = withStorage(() => storage.getItem(STATE_KEY));

  // 이전 콜백을 다시 열어도 진행 중인 로그인의 state는 남겨 둔다.
  if (!expected || params.get('state') !== expected) {
    throw new Error('로그인 요청을 확인할 수 없습니다. 다시 로그인해 주세요.');
  }
  withStorage(() => storage.removeItem(STATE_KEY));
  if (params.get('error') === 'access_denied') throw new Error('구글 로그인을 취소했습니다.');
  const code = params.get('code');
  if (!code) throw new Error(FAILED);

  let body;
  try {
    const response = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code, redirectUri: origin + CALLBACK_PATH }),
    });
    body = await response.json();
  } catch {
    throw new Error(FAILED);
  }

  if (body.code === 'AUTH4001') {
    throw new Error('구글 인증이 만료됐거나 잘못됐습니다. 다시 로그인해 주세요.');
  }
  if (!body.success) throw new Error(FAILED);

  const { accessToken, refreshToken, isNewUser, user, hasBaseDesign } = body.data;
  withStorage(() => storage.setItem(TOKEN_KEY, JSON.stringify({ accessToken, refreshToken, userId: user.userId })));
  return { isNewUser, nickname: user.nickname, hasBaseDesign };
}
