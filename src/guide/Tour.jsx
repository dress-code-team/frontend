import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { TABS } from '../nav/TabBar.jsx';
import { bubblePlacement, nextStep, TOUR_STEPS } from './tour.js';
import './tour.css';

/**
 * 하단 탭을 차례로 짚는 말풍선 가이드. showModal로 열어 뒤 화면은 조작할 수 없다.
 * 건너뛰기, 완료, Esc(안드로이드의 뒤로 제스처 포함), 화면 이동은 모두 onDone을 부른다.
 */
export default function Tour({ onDone, returnFocus }) {
  const dialog = useRef(null);
  const next = useRef(null);
  const [index, setIndex] = useState(0);
  const [place, setPlace] = useState(null);
  const textId = useId();
  // 버튼, Esc, close 이벤트, 화면 이동이 겹쳐도 끝내기는 한 번만 한다.
  const finished = useRef(false);
  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    onDone();
  }, [onDone]);
  const step = TOUR_STEPS[index];
  const last = nextStep(index) === null;

  useLayoutEffect(() => {
    const element = dialog.current;
    element.showModal();
    next.current.focus();
    return () => {
      element.close();
      // 첫 방문과 다시 보기는 열기 전 자리가 없어, close()에 맡기면 body로 간다.
      returnFocus.current?.focus();
    };
  }, []);

  // 탭바의 실제 위치를 재므로 safe-area와 가운데 고정 레이아웃을 따로 계산하지 않는다.
  useLayoutEffect(() => {
    function measure() {
      const bar = document.querySelector('.tabbar');
      const tab = bar?.children[TABS.findIndex(item => item.id === step.tab)];
      if (!tab) return;
      const rect = tab.getBoundingClientRect();
      setPlace({
        spot: { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
        ...bubblePlacement(rect, bar.getBoundingClientRect(), window.innerHeight),
      });
    }
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [step]);

  // history는 늘리지 않는다. 뒤로 가기로 화면이 바뀌면 건너뛴 것으로 본다.
  // 다른 화면으로 가면 라우터가 popstate를 받자마자 이 화면을 내려 리스너가 불리기 전에 사라진다.
  // 그래서 내려갈 때 경로가 바뀌었는지도 본다. popstate는 화면이 남는 이동(홈에서 홈)을 맡는다.
  useEffect(() => {
    const path = window.location.pathname;
    window.addEventListener('popstate', finish);
    return () => {
      window.removeEventListener('popstate', finish);
      if (window.location.pathname !== path) finish();
    };
  }, [finish]);

  return (
    <dialog ref={dialog} className="tour" aria-label="사용 가이드" aria-describedby={textId}
      onCancel={event => { event.preventDefault(); finish(); }}
      // close 이벤트는 늦게 온다. StrictMode가 effect를 다시 실행해 이미 다시 열렸다면 닫힌 것이 아니다.
      onClose={() => { if (dialog.current?.isConnected && !dialog.current.open) finish(); }}>
      <div className="tour-spot" style={place?.spot} aria-hidden="true" />
      <div className="tour-bubble" style={place && { left: place.left, width: place.width, bottom: place.bottom }}>
        <p id={textId} aria-live="polite">{step.text}</p>
        <div>
          <span>{index + 1} / {TOUR_STEPS.length}</span>
          {!last && <button type="button" onClick={finish}>건너뛰기</button>}
          <button type="button" ref={next} className="tour-next"
            onClick={() => (last ? finish() : setIndex(nextStep(index)))}>
            {last ? '완료' : '다음'}
          </button>
        </div>
        {place && <i style={{ left: place.arrow }} aria-hidden="true" />}
      </div>
    </dialog>
  );
}
