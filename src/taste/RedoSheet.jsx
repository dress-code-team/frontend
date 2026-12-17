import { useId, useLayoutEffect, useRef } from 'react';

// 선택지 배지의 아이콘. 그림과 체크리스트.
const IMAGE_ICON = 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 9.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M5 18l5-5 3 3 3-3 4 4';
const CHECKLIST_ICON = 'M4 7l2 2 3-4M12 7h8M4 17l2 2 3-4M12 17h8';

const Badge = ({ icon }) => (
  <span className="badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={icon} /></svg></span>
);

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
          <Badge icon={IMAGE_ICON} />
          <span className="copy">
            <strong>이 취향으로 다시 만들기</strong>
            <span>바꾸고 싶은 점을 반영해 새 시안을 만들어요</span>
          </span>
        </button>
        <button type="button" className="choice" onClick={onExplore}>
          <Badge icon={CHECKLIST_ICON} />
          <span className="copy">
            <strong>취향 탐색 처음부터 다시 하기</strong>
            <span>취향을 다시 고르고, 시안도 새로 만들어져요</span>
          </span>
        </button>
        <button type="button" className="dismiss" onClick={onClose}>닫기</button>
      </div>
    </dialog>
  );
}
