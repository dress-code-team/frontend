import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { saveFailureMessage } from './confirm.js';
import FreeText from './FreeText.jsx';
import Problem from './Problem.jsx';

// 선택지 배지의 아이콘. 그림과 체크리스트.
const IMAGE_ICON = 'M5 4h14a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 9.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M5 18l5-5 3 3 3-3 4 4';
const CHECKLIST_ICON = 'M4 7l2 2 3-4M12 7h8M4 17l2 2 3-4M12 17h8';

const Badge = ({ icon }) => (
  <span className="badge" aria-hidden="true"><svg viewBox="0 0 24 24"><path d={icon} /></svg></span>
);

/** 2단계: 바꾸고 싶은 점을 적고 새 시안을 만든다. 적은 글은 시트가 들고 있어 1단계에 다녀와도 남는다. */
export function RemakeStep({ titleId, titleRef, text, onText, remaining, saving, error, onBack, onSubmit }) {
  return (
    <>
      <div className="step-header">
        <button type="button" className="back" aria-label="이전 선택으로" disabled={saving} onClick={onBack}>‹</button>
        <h2 id={titleId} ref={titleRef} tabIndex={-1}>바꾸고 싶은 점이 있나요?</h2>
      </div>
      <FreeText label="바꾸고 싶은 점 (선택)" hint="비워 두면 요청 없이 같은 취향으로 만들어요. 다른 부분도 조금 달라질 수 있어요"
        placeholder="예) 소매를 더 길고 풍성하게 해 주세요" value={text} disabled={saving} onChange={onText} />
      {error && <Problem error={error}>{saveFailureMessage(error)}</Problem>}
      {saving && <p role="status">저장하는 중이에요.</p>}
      <button type="button" className="make" disabled={saving} onClick={onSubmit}>새 시안 만들기</button>
      {remaining != null && <p className="cost">남은 횟수 {remaining}번 중 1번을 써요</p>}
    </>
  );
}

/**
 * 05 "다시 하기"의 선택 시트. 열려 있을 때만 그린다. 닫기, Esc, 바깥 터치는 onClose를 부르고,
 * 뒤로 가기는 부모가 history를 보고 이 시트를 뺀다. 단계는 history를 늘리지 않고 안에서 바꾼다.
 * remaining을 모르면 횟수는 적지 않는다.
 */
export default function RedoSheet({ initialText, remaining, saving, error, onEdit, onRemake, onExplore, onClose }) {
  const dialog = useRef(null);
  const heading = useRef(null);
  const firstChoice = useRef(null);
  const pressedOutside = useRef(false);
  const [step, setStep] = useState('choose');
  // 지금 시안에 쓴 글로 시작한다. 보이는 글이 곧 생성에 쓰는 글이다.
  const [text, setText] = useState(initialText);
  const previousStep = useRef(step);
  const title = useId();
  // 글을 고치면 이전 글로 난 저장 실패 안내는 지운다.
  const edit = value => { setText(value); onEdit(); };

  // 화면에서 빠지기 전에 닫아야 열었던 버튼으로 포커스가 돌아간다.
  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  // 단계가 바뀌면 누른 버튼이 사라지므로 포커스를 옮긴다. 키보드가 바로 뜨지 않게 입력창 대신 제목으로 간다.
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    (step === 'write' ? heading : firstChoice).current.focus();
  }, [step]);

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
    <dialog ref={dialog} className="redo" aria-labelledby={title}
      onCancel={event => { event.preventDefault(); onClose(); }}
      // 브라우저가 cancel을 건너뛰고 닫은 경우에도 history의 열림 표시를 지운다.
      onClose={() => { if (dialog.current?.isConnected) onClose(); }}
      // 안쪽 상자가 시트를 꽉 채우므로, dialog 자신을 누른 것은 바깥(backdrop)이다.
      // 글을 끌어 고르다 바깥에서 손을 뗀 것은 닫지 않는다.
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget; }}
      onClick={event => { if (pressedOutside.current && event.target === event.currentTarget) onClose(); }}>
      <div>
        {step === 'choose' ? (
          <>
            <h2 id={title}>무엇을 다시 할까요?</h2>
            {remaining != null && <p>남은 횟수 {remaining}번 · 어느 쪽을 골라도 1번 써요</p>}
            <button type="button" className="choice" ref={firstChoice} onClick={() => setStep('write')}>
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
          </>
        ) : (
          <RemakeStep titleId={title} titleRef={heading} text={text} onText={edit} remaining={remaining}
            saving={saving} error={error} onBack={() => setStep('choose')} onSubmit={() => onRemake(text.trim())} />
        )}
        <button type="button" className="dismiss" onClick={onClose}>닫기</button>
      </div>
    </dialog>
  );
}
