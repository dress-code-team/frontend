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
 * 알아야 하면 handlers로 받는다. onSaved(값)은 저장된 값마다, onFailed(값)은 더 새로운 값이 없는
 * 마지막 값이 실패했을 때만 부른다. 그 사이 새 값이 들어왔으면 그 값의 결과가 대신 알려진다.
 */
export function termsSaver(save, { onSaved, onFailed } = {}) {
  let wanted;
  let running = null;
  async function drain() {
    let sent;
    while (sent !== wanted) {
      sent = wanted;
      try {
        await save(sent);
        onSaved?.(sent);
      } catch {
        // 브라우저에 남긴 값으로 이번 기기에서는 유지된다.
        if (sent === wanted) onFailed?.(sent);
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

/**
 * 08처럼 화면에 보여 주는 용어 설명 설정. 서버에 저장된 마지막 값(confirmed)을 기억해 두었다가,
 * 마지막 저장이 실패하고 더 새로운 입력이 없으면 그 값으로 되돌리고 onFailed로 알린다.
 * onValue(값)은 화면과 브라우저에 남긴 값을 함께 바꾸는 함수다.
 */
export function termsSync({ initial, save, onValue, onFailed }) {
  let confirmed = initial;
  let changed = false;
  const saver = termsSaver(save, {
    onSaved: enabled => { confirmed = enabled; },
    onFailed: () => {
      onValue(confirmed);
      onFailed();
    },
  });
  return {
    // 회원 정보에서 읽은 값은 서버 값이라 기준으로 삼는다. 읽는 동안 사용자가 바꿨다면 그 값이 더 새롭다.
    loaded(enabled) {
      confirmed = enabled;
      if (!changed) onValue(enabled);
    },
    change(enabled) {
      changed = true;
      onValue(enabled);
      return saver(enabled);
    },
  };
}
