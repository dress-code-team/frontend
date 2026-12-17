import { useEffect, useLayoutEffect, useRef } from 'react';
import './taste.css';

/**
 * 화면 아래에서 올라오는 시트의 틀. 열려 있을 때만 그린다. 닫기, Esc, 바깥 터치는 onClose를 부른다.
 * titleId는 안에 그리는 제목의 id다.
 */
export default function BottomSheet({ titleId, onClose, children }) {
  const dialog = useRef(null);
  const pressedOutside = useRef(false);

  // 화면에서 빠지기 전에 닫아야 열었던 버튼으로 포커스가 돌아간다.
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  // 휴대폰 키보드는 화면 아래를 덮는다. 보이는 영역에 맞춰 시트를 올리고 높이를 줄인다.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return undefined;
    const element = dialog.current;
    function fit() {
      // 두 손가락으로 확대한 것은 키보드가 아니다.
      const zoomed = viewport.scale > 1;
      const covered = zoomed ? 0 : Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      element.style.setProperty('--keyboard', `${covered}px`);
      element.style.setProperty('--visible', zoomed ? '100dvh' : `${viewport.height}px`);
    }
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, []);

  return (
    <dialog ref={dialog} className="redo" aria-labelledby={titleId}
      onCancel={event => { event.preventDefault(); onClose(); }}
      // 브라우저가 cancel을 건너뛰고 닫은 경우에도 부모의 열림 표시를 지운다.
      onClose={() => { if (dialog.current?.isConnected) onClose(); }}
      // 안쪽 상자가 시트를 꽉 채우므로, dialog 자신을 누른 것은 바깥(backdrop)이다.
      // 글을 끌어 고르다 바깥에서 손을 뗀 것은 닫지 않는다.
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget; }}
      onClick={event => { if (pressedOutside.current && event.target === event.currentTarget) onClose(); }}>
      <div>
        {children}
        <button type="button" className="dismiss" onClick={onClose}>닫기</button>
      </div>
    </dialog>
  );
}
