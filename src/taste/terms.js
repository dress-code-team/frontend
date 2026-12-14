/**
 * 용어 설명 보기 설정을 브라우저에 넣어 두는 자리. 설정은 회원 정보(GET·PATCH /me)에 저장하고,
 * 여기 둔 값은 회원 정보를 읽기 전과 읽지 못했을 때 쓴다.
 */
export const TERMS_KEY = 'terminology-enabled';

const browserStorage = () => window.localStorage;

/** 회원 정보를 읽기 전에 보여 줄 값. 이 브라우저에 남긴 값이 있으면 그 값이고, 없거나 읽을 수 없으면 켠다. */
export function readTermsEnabled(getStorage = browserStorage) {
  try {
    return getStorage().getItem(TERMS_KEY) !== 'false';
  } catch {
    return true;
  }
}

/** 회원 정보를 읽지 못할 때 쓰도록 브라우저에도 남긴다. 저장소를 쓸 수 없어도 화면의 토글은 그대로 동작한다. */
export function writeTermsEnabled(enabled, getStorage = browserStorage) {
  try {
    getStorage().setItem(TERMS_KEY, String(enabled));
  } catch {
    // 남기지 못해도 회원 정보에는 저장한다.
  }
}

/**
 * 토글을 바꿀 때마다 부르는 저장 함수를 만든다. 한 번에 하나씩 보내고, 보내는 동안 값이 또 바뀌면
 * 끝난 뒤 마지막 값만 다시 보낸다. 그래서 빠르게 여러 번 눌러도 마지막 값이 저장된다.
 * 저장에 실패하면 그 값은 버린다. 화면은 막지 않고, 다음에 바꿀 때 다시 보낸다.
 */
export function termsSaver(save) {
  let wanted;
  let running = null;
  async function drain() {
    let sent;
    while (sent !== wanted) {
      sent = wanted;
      try {
        await save(sent);
      } catch {
        // 브라우저에 남긴 값으로 이번 기기에서는 유지된다.
      }
    }
    running = null;
  }
  return enabled => {
    wanted = enabled;
    running ??= drain();
    return running;
  };
}
