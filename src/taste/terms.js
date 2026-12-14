/** 용어 설명 보기 설정을 넣어 두는 자리. 로그아웃해도 남도록 localStorage에 둔다. */
export const TERMS_KEY = 'terminology-enabled';

const browserStorage = () => window.localStorage;

/**
 * 용어 설명을 처음에 켤지. 사용자가 고른 값이 있으면 그 값이고, 없거나 읽을 수 없으면 켠다.
 * GET /me의 terminologyEnabled가 생기면 여기서 그 값을 쓴다.
 */
export function readTermsEnabled(getStorage = browserStorage) {
  try {
    return getStorage().getItem(TERMS_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** 사용자가 바꾼 값을 다음 진입에도 쓰도록 남긴다. 저장소를 쓸 수 없으면 이번 화면에서만 적용된다. */
export function writeTermsEnabled(enabled, getStorage = browserStorage) {
  try {
    getStorage().setItem(TERMS_KEY, String(enabled));
  } catch {
    // 저장하지 못해도 화면의 토글은 그대로 동작한다.
  }
}
