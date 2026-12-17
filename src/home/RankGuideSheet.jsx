import { useId, useLayoutEffect, useRef } from 'react';

// 서버의 순위 규칙(별점, 일치율, 고정 번호 순)과 비교 규칙을 그대로 풀어 쓴다.
const RULES = [
  '별점이 높은 드레스가 위에 있어요',
  '별점이 같으면 일치율이 높은 순, 비교 불가는 그 뒤예요. 일치율도 같으면 먼저 기록한 드레스가 위예요',
  '일치율은 위쪽의 내 취향 기본 시안과 비교해요. 어느 한쪽이 모르겠음인 분류는 빠져요',
  '“비교 N개 중 M개 일치”는 비교한 항목 N개 가운데 같은 것이 M개라는 뜻이에요',
];

/**
 * 순위 기준 설명 시트. 열려 있을 때만 그린다. 버튼, Esc, 바깥 터치는 onClose를 부르고,
 * 뒤로 가기는 부모가 history를 보고 이 시트를 뺀다.
 */
export default function RankGuideSheet({ onClose }) {
  const dialog = useRef(null);
  const pressedOutside = useRef(false);
  const title = useId();

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="rank-guide" aria-labelledby={title}
      onCancel={event => { event.preventDefault(); onClose(); }}
      // 브라우저가 cancel을 건너뛰고 닫은 경우에도 history의 열림 표시를 지운다.
      onClose={() => { if (dialog.current?.isConnected) onClose(); }}
      // 안쪽 상자가 시트를 꽉 채우므로, dialog 자신을 누른 것은 바깥(backdrop)이다.
      // 안에서 끌기 시작해 바깥에서 손을 뗀 것은 닫지 않는다.
      onPointerDown={event => { pressedOutside.current = event.target === event.currentTarget; }}
      onClick={event => { if (pressedOutside.current && event.target === event.currentTarget) onClose(); }}>
      <div>
        <h2 id={title}>순위는 이렇게 정해져요</h2>
        <ul>{RULES.map(rule => <li key={rule}>{rule}</li>)}</ul>
        <button type="button" onClick={onClose}>알겠어요</button>
      </div>
    </dialog>
  );
}
