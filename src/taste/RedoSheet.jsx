import { useId, useLayoutEffect, useRef } from 'react';

/**
 * 05 "다시 하기"의 선택 시트. 열려 있을 때만 그린다. 닫기, Esc, 바깥 터치는 onClose를 부르고,
 * 뒤로 가기는 부모가 history를 보고 이 시트를 뺀다. remaining을 모르면 횟수는 적지 않는다.
 */
export default function RedoSheet({ remaining, onRemake, onExplore, onClose }) {
  const dialog = useRef(null);
  const title = useId();

  // 화면에서 빠지기 전에 닫아야 열었던 버튼으로 포커스가 돌아간다.
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="redo" aria-labelledby={title}
      onCancel={event => { event.preventDefault(); onClose(); }}
      // 브라우저가 cancel을 건너뛰고 닫은 경우에도 history의 열림 표시를 지운다.
      onClose={() => { if (dialog.current?.isConnected) onClose(); }}
      // 안쪽 상자가 시트를 꽉 채우므로, dialog 자신을 누른 것은 바깥(backdrop)이다.
      onClick={event => { if (event.target === event.currentTarget) onClose(); }}>
      <div>
        <h2 id={title}>무엇을 다시 할까요?</h2>
        {remaining != null && <p>남은 횟수 {remaining}번 · 어느 쪽을 골라도 1번 써요</p>}
        <button type="button" className="choice" onClick={onRemake}>
          <strong>이 취향으로 다시 만들기</strong>
          <span>바꾸고 싶은 점을 반영해 새 시안을 만들어요</span>
        </button>
        <button type="button" className="choice" onClick={onExplore}>
          <strong>취향 탐색 처음부터 다시 하기</strong>
          <span>취향을 다시 고르고, 시안도 새로 만들어져요</span>
        </button>
        <button type="button" className="dismiss" onClick={onClose}>닫기</button>
      </div>
    </dialog>
  );
}
