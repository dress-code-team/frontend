import { useEffect, useRef, useState } from 'react';
import { TOKEN_KEY } from '../auth/google.js';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router';
import './fitting.css';

// 사전 데이터 확정 전에는 화면용 이름만 보관하고 임시 ID는 전송하지 않는다.
const groups = [
  ['전체 스타일', ['A라인', '벨라인', '머메이드', '슬림', '엠파이어']],
  ['소재', ['실크', '새틴', '레이스', '튤', '미카도']],
  ['목선', ['하트넥', '브이넥', '스퀘어넥', '보트넥', '하이넥']],
  ['어깨', ['오프숄더', '튜브탑', '끈', '캡소매', '긴소매']],
  ['허리', ['하이', '내추럴', '로우', '바스크']],
  ['장식', ['없음', '은은하게', '보통', '화려하게']],
];

// 회원 번호를 저장하지 않던 구버전 로그인은 해당 세션에만 임시 식별자를 부여한다.
function draftOwner() {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(TOKEN_KEY));
    if (!session?.accessToken) return null;
    if (Number.isSafeInteger(session.userId) && session.userId > 0) {
      return { key: `fitting-draft-v2:${session.userId}` };
    }
    const id = session.draftSessionId || crypto.randomUUID();
    return { key: `fitting-draft-v2:session:${id}`, id };
  } catch {
    return null;
  }
}

function restoreDraft(key) {
  const empty = { shopName: '', tags: {}, freeText: '', help: true };
  if (!key) return empty;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key));
    if (typeof saved?.shopName !== 'string' || typeof saved.freeText !== 'string'
      || typeof saved.help !== 'boolean' || [...saved.shopName.trim()].length > 100
      || [...saved.freeText].length > 100) return empty;
    const tags = {};
    for (const [group, options] of groups) {
      const value = saved.tags?.[group];
      if (options.includes(value)) tags[group] = value;
    }
    return { shopName: saved.shopName, freeText: saved.freeText, help: saved.help, tags };
  } catch {
    return empty;
  }
}

export function TagSelector({ selections, onSelect }) {
  return groups.map(([group, options]) => (
    <fieldset key={group}>
      <legend>{group}</legend>
      <div className="choices">
        {[...options, '모르겠음'].map(option => (
          <label key={option}>
            <input type="radio" name={group} value={option}
              checked={(selections[group] ?? '모르겠음') === option}
              onChange={() => onSelect(group, option === '모르겠음' ? null : option)} />
            <span>{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  ));
}

function FittingForm({ draft, update }) {
  const navigate = useNavigate();
  const shop = useRef(null);
  const [error, setError] = useState('');

  function next(event) {
    event.preventDefault();
    const name = draft.shopName.trim();
    if (!name || [...name].length > 100) {
      setError(name ? '샵 이름을 100자 이내로 입력해 주세요.' : '샵 이름을 입력해 주세요.');
      shop.current.focus();
      return;
    }
    navigate('/fittings/new/review');
  }

  return (
    <form onSubmit={next}>
      <header><Link to="/home" aria-label="홈으로">‹</Link>드레스 기록</header>
      <h1>입어본 드레스를 기록해요</h1>
      <p>기억이 안 나면 모르겠음을 골라도 돼요</p>
      <label htmlFor="shop">샵 이름</label>
      <input id="shop" ref={shop} type="text" placeholder="방문한 샵 이름"
        value={draft.shopName} aria-invalid={!!error} aria-describedby="shop-help"
        onChange={e => { update({ shopName: e.target.value }); setError(''); }} />
      <small id="shop-help" role={error ? 'alert' : undefined}>{error || '이름만 적으면 돼요'}</small>
      <label className="terms">용어 설명 보기
        <input type="checkbox" role="switch" checked={draft.help}
          onChange={e => update({ help: e.target.checked })} />
      </label>
      {draft.help && <p className="guide">A라인은 허리에서 아래로 자연스럽게 퍼지고, 머메이드는 무릎 아래부터 퍼져요. 오프숄더는 어깨선이 드러나고, 바스크는 허리가 V자로 내려와요.</p>}
      <TagSelector selections={draft.tags}
        onSelect={(group, value) => update({ tags: { ...draft.tags, [group]: value } })} />
      <label htmlFor="extra">기타 (직접 입력)</label>
      <textarea id="extra" maxLength={100} rows={3} placeholder="예) 소매 끝에 작은 진주 단추가 있어요"
        value={draft.freeText} onChange={e => update({ freeText: e.target.value })} />
      <small>선택지로 표현하기 어려운 특징을 적어요</small>
      <button type="submit">다음: 평가하기</button>
    </form>
  );
}

function Review({ draft }) {
  if (!draft.shopName.trim()) return <Navigate to="/fittings/new" replace />;
  return (
    <>
      <header><Link to="/fittings/new" replace aria-label="기록으로 돌아가기">‹</Link>드레스 평가</header>
      <h1>{draft.shopName}</h1>
      <p>{Object.values(draft.tags).filter(Boolean).join(' · ')}</p>
      <p>{draft.freeText}</p>
      <p>평가와 저장 기능을 준비하고 있어요.</p>
    </>
  );
}

export default function FittingFlow() {
  const [owner] = useState(draftOwner);
  return <DraftEditor owner={owner} />;
}

function DraftEditor({ owner }) {
  const [draft, setDraft] = useState(() => restoreDraft(owner?.key));
  const [saveFailed, setSaveFailed] = useState(false);
  useEffect(() => {
    try {
      if (!owner) return;
      const storage = window.sessionStorage;
      if (owner.id) {
        const session = JSON.parse(storage.getItem(TOKEN_KEY));
        if (!session?.accessToken || session.userId || (session.draftSessionId && session.draftSessionId !== owner.id)) {
          setSaveFailed(true);
          return;
        }
        if (!session.draftSessionId) {
          storage.setItem(TOKEN_KEY, JSON.stringify({ ...session, draftSessionId: owner.id }));
        }
      }
      storage.setItem(owner.key, JSON.stringify(draft));
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }, [draft, owner]);
  const update = patch => setDraft(previous => ({ ...previous, ...patch }));
  return (
    <section className="fitting">
      {!owner && <p role="alert">초안을 임시 저장하려면 다시 로그인해 주세요.</p>}
      {saveFailed && <p role="alert">임시 저장을 할 수 없어요. 새로고침하면 입력한 내용이 사라질 수 있어요.</p>}
      <Routes>
        <Route index element={<FittingForm draft={draft} update={update} />} />
        <Route path="review" element={<Review draft={draft} />} />
        <Route path="*" element={<Navigate to="/fittings/new" replace />} />
      </Routes>
    </section>
  );
}
