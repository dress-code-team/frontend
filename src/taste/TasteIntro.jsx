import { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router';
import { readDraftOwner } from '../member/cleanup.js';
import { shouldShowIntro, startExplore } from './intro.js';
import './taste.css';
import './intro.css';

const FLOW = ['취향 고르기', '기본 시안', '드레스 순위'];

/** 대상이 아니면 바로 취향 탐색으로 넘긴다. */
export default function TasteIntro() {
  const navigate = useNavigate();
  // 로그인 값(GoogleCallback.jsx가 넘긴다)은 history state에 있어 새로 고쳐도 남는다.
  // 직접 들어와 값이 없으면 shouldShowIntro가 false라 /taste로 넘긴다.
  const { login } = useLocation().state ?? {};
  const [userId] = useState(() => readDraftOwner()?.userId);
  const [show] = useState(() => shouldShowIntro({ userId, login }));
  const title = useRef(null);
  useEffect(() => { title.current?.focus(); }, []);

  if (!show) return <Navigate to="/taste" replace />;
  return (
    <section className="taste intro">
      <div className="intro-body">
        <span className="intro-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 6.9a4.3 4.3 0 0 1 7.5 2.9C19.5 15.4 12 20 12 20z" /></svg>
        </span>
        <h1 ref={title} tabIndex={-1}>내 취향을 먼저 알려주세요</h1>
        <p>취향에 맞는 기본 시안을 만들어 드려요.<br />이 시안이 드레스를 비교하는 기준이 돼요.</p>
        <p className="intro-reader">{FLOW.join(', ')} 순서</p>
        {/* 화살표는 다음 알약과 묶어, 줄이 바뀌어도 줄 끝에 남지 않게 한다. */}
        <div className="intro-flow" aria-hidden="true">
          {FLOW.map((label, index) => (
            <span key={label}>{index > 0 && <i>→</i>}<b>{label}</b></span>
          ))}
        </div>
      </div>
      <small>정답은 없어요. 나중에 언제든 다시 할 수 있어요.</small>
      <button type="button" className="primary" onClick={() => startExplore(userId, navigate)}>시작하기</button>
    </section>
  );
}
