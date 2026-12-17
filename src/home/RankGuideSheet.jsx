import { useId, useLayoutEffect, useRef } from 'react';

// 항목 아이콘의 선(24×24): 별, 퍼센트, 반짝임, 물음표 원.
const STAR_ICON = 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.1 6.1-5.4-2.9-5.4 2.9 1.1-6.1-4.5-4.2 6.1-.8z';
const PERCENT_ICON = 'M19 5L5 19M6.5 9a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5zM17.5 20a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z';
const SPARKLES_ICON = 'M10 5l1.7 4.8 4.8 1.7-4.8 1.7L10 18l-1.7-4.8-4.8-1.7 4.8-1.7zM18 3v4M16 5h4M18 16v4M16 18h4';
const QUESTION_ICON = 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .9-1 1.7M12 17h.01';

// 서버의 순위 규칙(별점, 일치율, 고정 번호 순)과 비교 규칙을 그대로 풀어 쓴다.
const RULES = [
  { icon: STAR_ICON, text: <><strong>별점</strong>이 높은 드레스가 위에 있어요</> },
  {
    icon: PERCENT_ICON,
    text: <><strong>별점</strong>이 같으면 <strong>일치율</strong>이 높은 순, 비교 불가는 그 뒤예요. <strong>일치율</strong>도 같으면 먼저 기록한 드레스가 위예요</>,
  },
  { icon: SPARKLES_ICON, text: <><strong>일치율</strong>은 위쪽의 <strong>내 취향 기본 시안</strong>과 비교해요</> },
  { icon: QUESTION_ICON, text: <>어느 한쪽이 <strong>모르겠음</strong>인 분류는 비교에서 빠져요</> },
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
        {/* Safari는 글머리표를 없앤 목록을 목록으로 읽지 않아 role을 적는다. */}
        <ul role="list">
          {RULES.map(rule => (
            <li key={rule.icon}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d={rule.icon} /></svg>
              <span>{rule.text}</span>
            </li>
          ))}
        </ul>
        <p><strong>비교 N개 중 M개 일치</strong>는 비교한 항목 <strong>N</strong>개 가운데 같은 것이 <strong>M</strong>개라는 뜻이에요</p>
        <button type="button" onClick={onClose}>알겠어요</button>
      </div>
    </dialog>
  );
}
