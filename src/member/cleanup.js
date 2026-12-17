import { fallbackSessionId } from '../auth/api.js';
import { TOKEN_KEY } from '../auth/google.js';
import { draftKey, releaseDraft, sessionDraftKey } from '../fitting/draft.js';
import { tourKey } from '../guide/tour.js';
import { reportKeyFor } from '../report/api.js';
import { pendingBaseKey } from '../taste/base.js';
import { introKey } from '../taste/intro.js';

const sessionStore = () => window.sessionStorage;
const browserStorage = () => window.localStorage;

/**
 * 지금 로그인한 회원의 임시 기록을 가리키는 값. 토큰을 지우면 알 수 없으므로 요청을 보내기 전에 받아 둔다.
 * 로그인 정보가 없거나 읽을 수 없으면 null.
 */
export function readDraftOwner(getStorage = sessionStore) {
  try {
    const session = JSON.parse(getStorage().getItem(TOKEN_KEY));
    if (!session?.accessToken) return null;
    if (Number.isSafeInteger(session.userId) && session.userId > 0) return { userId: session.userId };
    return { sessionId: session.draftSessionId || fallbackSessionId() };
  } catch {
    return null;
  }
}

/**
 * 그 회원의 피팅 임시 초안, 기본 시안·리포트 생성 대기 키, 안내 화면과 사용 가이드를 본 기록을 지운다.
 * 토큰과 설정은 건드리지 않고, 다른 회원의 기록은 남긴다. 저장소를 쓸 수 없어도 예외를 던지지 않는다.
 */
export function clearMemberDrafts(owner, getStorage = sessionStore, getLocalStorage = browserStorage) {
  if (!owner) return;
  const draft = owner.userId ? draftKey(owner.userId) : sessionDraftKey(owner.sessionId);
  releaseDraft(draft);
  const keys = owner.userId ? [draft, pendingBaseKey(owner.userId), reportKeyFor(owner.userId)] : [draft];
  for (const key of keys) {
    try {
      getStorage().removeItem(key);
    } catch {
      // 하나를 지우지 못해도 나머지는 지운다.
    }
  }
  if (!owner.userId) return;
  for (const key of [tourKey(owner.userId), introKey(owner.userId)]) {
    try {
      getLocalStorage().removeItem(key);
    } catch {
      // 남아도 안내를 다시 보여 주지 않을 뿐이다.
    }
  }
}
