import { useEffect, useId, useRef, useState } from 'react';
import BottomSheet from '../taste/BottomSheet.jsx';
import FreeText from '../taste/FreeText.jsx';

/** 드레스 이미지에 바라는 점을 적는 시트. 적은 글은 이미지에만 쓰고 기록의 기타 글은 바꾸지 않는다. */
export default function ReferenceSheet({ remake, initialText, busy, error, onEdit, onMake, onClose }) {
  const heading = useRef(null);
  const title = useId();
  const [text, setText] = useState(initialText);
  // 키보드가 바로 올라오지 않게 입력창 대신 제목에서 시작한다.
  useEffect(() => heading.current.focus(), []);

  return (
    <BottomSheet titleId={title} onClose={onClose}>
      <div className="step-header">
        <h2 id={title} ref={heading} tabIndex={-1}>
          {remake ? '바꾸고 싶은 점이 있나요?' : '이미지에 더 담고 싶은 점이 있나요?'}
        </h2>
      </div>
      <FreeText label={`${remake ? '바꾸고' : '담고'} 싶은 점 (선택)`}
        hint={remake ? '새로 그려서 다른 부분도 조금 달라질 수 있어요' : '비워 두면 고른 드레스 특징만으로 만들어요'}
        placeholder="예) 소매를 더 길고 풍성하게 해 주세요" value={text} disabled={busy}
        onChange={value => { setText(value); onEdit(); }} />
      <p>여기 적은 글은 이미지에만 쓰고, 기록에는 저장하지 않아요.</p>
      {error && <p className="problem" role="alert">{error}</p>}
      <button type="button" className="make" disabled={busy} onClick={() => onMake(text.trim())}>
        {busy ? '준비 중…' : remake ? '새 이미지 만들기' : '이미지 만들기'}
      </button>
    </BottomSheet>
  );
}
