import { useEffect, useRef, useState } from 'react';
import { fetchTermsSetting, saveTermsSetting } from './api.js';
import { readTermsEnabled, termsSync, writeTermsEnabled } from './terms.js';

/**
 * 용어 설명 보기 설정. 회원 정보를 읽기 전에는 이 브라우저에 남긴 값으로 시작하고(없으면 켠다),
 * 회원 정보에 저장된 값이 기준이다. 읽지 못하면 앞의 값을 그대로 쓰고 화면은 막지 않는다.
 * 값을 바꾸면 브라우저에 남기고 서버 기본값도 바꾼다. 마지막 저장이 실패하면 직전에 저장된 값으로
 * 되돌리고 failed를 true로 돌려준다.
 */
export function useTermsSetting() {
  const [help, setHelp] = useState(readTermsEnabled);
  const [failed, setFailed] = useState(false);
  const sync = useRef(null);
  sync.current ??= termsSync({
    initial: help,
    save: saveTermsSetting,
    onValue: enabled => {
      setHelp(enabled);
      writeTermsEnabled(enabled);
    },
    onFailed: () => setFailed(true),
  });

  useEffect(() => {
    let ignored = false;
    fetchTermsSetting().then(
      enabled => { if (!ignored) sync.current.loaded(enabled); },
      () => {},
    );
    return () => { ignored = true; };
  }, []);

  function change(enabled) {
    setFailed(false);
    sync.current.change(enabled);
  }

  return [help, change, failed];
}
