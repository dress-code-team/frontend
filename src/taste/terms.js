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

/** 브라우저에 남긴 값을 지운다(회원 탈퇴). */
export function clearTermsEnabled(getStorage = browserStorage) {
  try {
    getStorage().removeItem(TERMS_KEY);
  } catch {
    // 지우지 못해도 다음 로그인에서 회원 정보의 값이 덮어쓴다.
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
 *
 * 회원 정보 조회(loaded)는 언제나 첫 저장보다 먼저 보낸 요청이라, 저장이 한 번이라도 성공한 뒤에 오면
 * 저장 전의 서버 값이다. 그 값은 쓰지 않는다. 저장 전이거나 저장이 모두 실패했다면 서버 값 그대로라
 * 복원 기준(confirmed)이 되고, 처리 중인 입력이 없으면 화면도 그 값으로 맞춘다.
 */
export function termsSync({ initial, save, onValue, onFailed }) {
  let confirmed = initial;
  // 마지막으로 입력한 값. 아직 저장 결과가 나오지 않았으면 unsettled다.
  let latest;
  let unsettled = false;
  let saved = false;
  const saver = termsSaver(save, {
    onSaved: enabled => {
      confirmed = enabled;
      saved = true;
      if (enabled === latest) unsettled = false;
    },
    onFailed: () => {
      unsettled = false;
      onValue(confirmed);
      onFailed();
    },
  });
  return {
    loaded(enabled) {
      if (saved) return;
      confirmed = enabled;
      if (!unsettled) onValue(enabled);
    },
    change(enabled) {
      latest = enabled;
      unsettled = true;
      onValue(enabled);
      return saver(enabled);
    },
  };
}
