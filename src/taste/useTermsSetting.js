import { useEffect, useRef, useState } from 'react';
import { fetchTermsSetting, saveTermsSetting } from './api.js';
import { readTermsEnabled, termsSaver, writeTermsEnabled } from './terms.js';

/**
 * 용어 설명 보기 설정. 회원 정보를 읽기 전에는 이 브라우저에 남긴 값으로 시작하고(없으면 켠다),
 * 회원 정보에 저장된 값이 기준이다. 읽지 못하면 앞의 값을 그대로 쓰고 화면은 막지 않는다.
 * 값을 바꾸면 브라우저에 남기고 서버 기본값도 바꾼다.
 */
export function useTermsSetting() {
  const [help, setHelp] = useState(readTermsEnabled);
  const changed = useRef(false);
  const save = useRef(null);
  save.current ??= termsSaver(saveTermsSetting);

  useEffect(() => {
    let ignored = false;
    fetchTermsSetting().then(
      enabled => {
        // 읽는 동안 사용자가 토글을 바꿨으면 그 값이 더 새롭다.
        if (ignored || changed.current) return;
        setHelp(enabled);
        writeTermsEnabled(enabled);
      },
      () => {},
    );
    return () => { ignored = true; };
  }, []);

  function change(enabled) {
    changed.current = true;
    setHelp(enabled);
    writeTermsEnabled(enabled);
    save.current(enabled);
  }

  return [help, change];
}
