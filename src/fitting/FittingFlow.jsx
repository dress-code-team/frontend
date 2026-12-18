import { useCallback, useEffect, useRef, useState } from 'react';
import Attachments from './Attachments.jsx';
import FittingTerms from './FittingTerms.jsx';
import { requestReport, restoreAttachments } from './attachments.js';
import { apiFetch, fallbackSessionId } from '../auth/api.js';
import { TOKEN_KEY } from '../auth/google.js';
import NameInput from '../names/NameInput.jsx';
import { SHOPS } from '../names/names.js';
import TabBar from '../nav/TabBar.jsx';
import { useTermsSetting } from '../taste/useTermsSetting.js';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router';
import './fitting.css';
import { draftKey, heldDraft, holdDraft, releaseDraft, sessionDraftKey } from './draft.js';
import { createFitting, reviewFields, reviewLimit, TagLookupError, validRating } from './review.js';

const shopLimit = 100;
const tooLong = name => [...name.trim()].length > shopLimit;

// 기존 초안의 분류와 선택지 이름을 저장 시 서버 사전의 ID로 변환한다.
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
      return { key: draftKey(session.userId) };
    }
    const id = session.draftSessionId || fallbackSessionId();
    return { key: sessionDraftKey(id), id };
  } catch {
    return null;
  }
}

function restoreDraft(key) {
  // 용어 설명 보기는 회원 설정이 기준이라 초안에 넣지 않는다. 이전 초안에 남은 값은 읽어도 쓰지 않는다.
  const empty = { shopName: '', tags: {}, freeText: '', ...reviewFields({}) };
  if (!key) return empty;
  try {
    const saved = JSON.parse(window.sessionStorage.getItem(key));
    if (typeof saved?.shopName !== 'string' || typeof saved.freeText !== 'string'
      || [...saved.freeText].length > 100) return empty;
    const tags = {};
    for (const [group, options] of groups) {
      const value = saved.tags?.[group];
      if (options.includes(value)) tags[group] = value;
    }
    return { shopName: saved.shopName, freeText: saved.freeText, tags,
      ...reviewFields(saved), ...restoreAttachments(saved) };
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

function FittingForm({ draft, update, help, onHelp, helpFailed }) {
  const navigate = useNavigate();
  const shop = useRef(null);
  const [error, setError] = useState('');

  function next(event) {
    event.preventDefault();
    const name = draft.shopName.trim();
    if (!name || tooLong(name)) {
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
      <NameInput id="shop" inputRef={shop} names={SHOPS} placeholder="방문한 샵 이름"
        value={draft.shopName} aria-invalid={!!error} aria-describedby="shop-help"
        onChange={shopName => { update({ shopName }); setError(''); }} />
      <small id="shop-help" role={error ? 'alert' : undefined}>{error || '이름만 적으면 돼요'}</small>
      <label className="terms">용어 설명 보기
        <input type="checkbox" role="switch" checked={help}
          onChange={e => onHelp(e.target.checked)} />
      </label>
      {helpFailed && <small role="alert">용어 설명 설정을 저장하지 못했어요. 이전 설정으로 되돌렸어요.</small>}
      {help && <FittingTerms tags={draft.tags} />}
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

export function ReviewFields({ draft, update, saving, busy, setBusy, request, isOwner, setError }) {
  return (
    <>
      <fieldset disabled={saving}>
        <legend>별점</legend>
        <div className="stars">
          {[1, 2, 3, 4, 5].map(score => (
            <label key={score}>
              <input type="radio" name="rating" value={score} aria-label={score + '점'}
                checked={draft.rating === score} onChange={() => { update({ rating: score }); setError(''); }} />
              <span aria-hidden="true">{score <= draft.rating ? '★' : '☆'}</span>
            </label>
          ))}
          <strong>{draft.rating ? draft.rating + '점' : '선택 전'}</strong>
        </div>
      </fieldset>
      <Attachments draft={draft} update={update} saving={saving} busy={busy} setBusy={setBusy}
        request={request} isOwner={isOwner} />
      {['likedText', 'dislikedText'].map(key => (
        <div key={key}>
          <label htmlFor={key}>{key === 'likedText' ? '좋았던 점' : '싫었던 점'} (선택)</label>
          <textarea id={key} rows={3} disabled={saving} value={draft[key]}
            placeholder={key === 'likedText' ? '예) 허리선이 예쁘고 가벼웠어요' : '예) 소매가 조금 답답했어요'}
            onChange={e => update({ [key]: [...e.target.value].slice(0, reviewLimit).join('') })} />
          <small>{[...draft[key]].length} / {reviewLimit}</small>
        </div>
      ))}
    </>
  );
}

function Review({ draft, update, owner, lockRoute }) {
  const navigate = useNavigate();
  const location = useLocation();
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState('');
  const isOwner = useCallback(() => !!owner && draftOwner()?.key === owner.key, [owner]);
  const request = (path, options) => isOwner() ? apiFetch(path, options) : new Response(null, { status: 401 });
  const waiting = draft.reference && !draft.reference.designId;
  const [error, setError] = useState('');
  const [needsLogin, setNeedsLogin] = useState(false);
  const tags = Object.values(draft.tags).filter(Boolean).join(' · ');
  // 복원한 초안의 샵 이름이 비었거나 너무 길면 08에서 고치게 한다.
  if (!draft.shopName.trim() || tooLong(draft.shopName)) return <Navigate to="/fittings/new" replace />;

  async function submit(event) {
    event.preventDefault();
    if (pending.current || busy || waiting) return;
    if (!validRating(draft.rating)) {
      setError('별점을 선택해 주세요.');
      event.currentTarget.elements.rating[0].focus();
      return;
    }
    if (!isOwner()) {
      setNeedsLogin(true);
      setError('로그인 정보를 확인할 수 없어요. 다시 로그인해 주세요.');
      return;
    }
    const form = event.currentTarget;
    pending.current = true;
    lockRoute(location);
    setSaving(true);
    setError('');
    try {
      // 태그 사전 응답을 기다리는 동안 계정이 바뀌면 저장하지 않는다.
      const response = await createFitting(draft, request);
      if (response.status === 201) {
        // 저장소 오류가 나더라도 완료된 요청을 다시 보내지 않는다.
        let cleanupFailed = false;
        try {
          const storage = window.sessionStorage;
          if (form.isConnected || heldDraft(owner.key) === draft || storage.getItem(owner.key) === JSON.stringify(draft)) {
            releaseDraft(owner.key);
            storage.removeItem(owner.key);
          }
        } catch {
          cleanupFailed = true;
        }
        const reportNotice = await requestReport(request);
        if (form.isConnected) navigate('/home', { replace: true, state: { fittingSaved: true, cleanupFailed, reportNotice } });
      } else if (response.status === 401) {
        setNeedsLogin(true);
        setError('로그인이 만료됐어요. 다시 로그인해 주세요.');
      } else if (response.status === 404 && draft.reference) {
        setError('참고 이미지를 연결할 수 없어요. 이미지를 빼거나 다시 만들어 주세요.');
      } else if (response.status === 400) {
        setError(draft.photoMediaIds?.length ? '첨부 사진과 입력 내용을 확인해 주세요.' : '샵 이름과 평가 내용을 확인해 주세요.');
      } else {
        setError('저장하지 못했어요. 잠시 후 다시 시도해 주세요.');
      }
    } catch (error) {
      setError(error instanceof TagLookupError ? error.message
        : '저장 결과를 확인하지 못했어요. 네트워크 연결을 확인해 주세요.');
    } finally {
      lockRoute(null);
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="review" aria-busy={saving}>
      <header>{!saving && !busy && <Link to="/fittings/new" replace aria-label="기록으로 돌아가기">‹</Link>}드레스 평가</header>
      <div className="summary">
        <h1>{draft.shopName.trim()}</h1>
        {draft.freeText && <p>{draft.freeText}</p>}
        {tags && <p>선택한 태그 · {tags}</p>}
      </div>
      <ReviewFields draft={draft} update={update} saving={saving} busy={busy} setBusy={setBusy}
        request={request} isOwner={isOwner} setError={setError} />
      {error && <p role="alert">{error} {needsLogin && <Link to="/" state={{ relogin: true }}>로그인 화면</Link>}</p>}
      <button type="submit" disabled={saving || !!busy || !!waiting}>{saving ? '저장 중…' : '저장하고 홈으로'}</button>
    </form>
  );
}

export default function FittingFlow() {
  const [owner] = useState(draftOwner);
  return <DraftEditor owner={owner} />;
}

function DraftEditor({ owner }) {
  // 저장 중 브라우저 뒤로 가기로 08과 09를 오가도 제출 상태를 유지한다.
  const [lockedRoute, lockRoute] = useState(null);
  const location = useLocation();
  // 메모리에 남은 초안이 있으면 저장소의 것보다 최신이다.
  const [draft, setDraft] = useState(() => heldDraft(owner?.key) ?? restoreDraft(owner?.key));
  const [saveFailed, setSaveFailed] = useState(false);
  // 08에서 바꾼 값은 서버 기본값으로 저장돼 마이페이지·취향 확인(03)과 같이 쓴다.
  const [help, setHelp, helpFailed] = useTermsSetting();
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
      releaseDraft(owner.key);
      setSaveFailed(false);
    } catch {
      holdDraft(owner.key, draft);
      setSaveFailed(true);
    }
  }, [draft, owner]);
  const update = useCallback(patch => setDraft(previous => ({
    ...previous, ...patch,
    // 이미지 생성에 쓰인 특징을 수정하면 이전 결과와 진행 중인 요청을 연결하지 않는다.
    ...(('tags' in patch || 'freeText' in patch) && { reference: null }),
  })), []);
  return (
    <>
      <section className="fitting">
        {!owner && <p role="alert">초안을 임시 저장하려면 다시 로그인해 주세요.</p>}
        {saveFailed && <p role="alert">임시 저장을 할 수 없어요. 새로고침하면 입력한 내용이 사라질 수 있어요.</p>}
        <Routes location={lockedRoute ?? location}>
          <Route index element={<FittingForm draft={draft} update={update} help={help} onHelp={setHelp} helpFailed={helpFailed} />} />
          <Route path="review" element={<Review draft={draft} update={update} owner={owner} lockRoute={lockRoute} />} />
          <Route path="*" element={<Navigate to="/fittings/new" replace />} />
        </Routes>
      </section>
      {/* 저장 중에는 다른 화면으로 넘어가지 못하게 한다. */}
      <TabBar current="fitting" disabled={!!lockedRoute} />
    </>
  );
}
