import { useEffect, useId, useRef, useState } from 'react';
import BottomSheet from './BottomSheet.jsx';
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
      <FreeText label="바꾸고 싶은 점 (선택)" hint="적은 점만 지금 시안에서 고쳐요. 비우거나 그대로 두면 같은 취향으로 새로 그려요"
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
  const heading = useRef(null);
  const firstChoice = useRef(null);
  const [step, setStep] = useState('choose');
  // 지금 시안에 쓴 글로 시작한다. 보이는 글이 곧 생성에 쓰는 글이다.
  const [text, setText] = useState(initialText);
  const previousStep = useRef(step);
  const title = useId();
  // 글을 고치면 이전 글로 난 저장 실패 안내는 지운다.
  const edit = value => { setText(value); onEdit(); };

  // 단계가 바뀌면 누른 버튼이 사라지므로 포커스를 옮긴다. 키보드가 바로 뜨지 않게 입력창 대신 제목으로 간다.
  useEffect(() => {
    if (previousStep.current === step) return;
    previousStep.current = step;
    (step === 'write' ? heading : firstChoice).current.focus();
  }, [step]);

  return (
    <BottomSheet titleId={title} onClose={onClose}>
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
    </BottomSheet>
  );
}
