import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Problem from '../taste/Problem.jsx';
import Tour from '../guide/Tour.jsx';
import { markTourSeen, shouldShowTour } from '../guide/tour.js';
import { readDraftOwner } from '../member/cleanup.js';
import { NEXT_PATH as BASE_PATH } from '../hall/WeddingHall.jsx';
import { loadBase, loadPhoto, loadRankings, photoPath } from './api.js';
import RankGuideSheet from './RankGuideSheet.jsx';
import './home.css';

export function useResource(load) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState({});
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    load(signal).then(
      data => { if (!signal.aborted) setResult({ data }); },
      error => { if (!signal.aborted) setResult({ error }); },
    );
    return () => controller.abort();
  }, [load, attempt]);
  return {
    ...result,
    retry() {
      setResult({});
      setAttempt(n => n + 1);
    },
  };
}

export function Thumbnail({ url, photoUrl, alt = '' }) {
  // 첨부 전용 주소는 인증 경로로 읽을 수 없더라도 img src로 직접 사용하지 않는다.
  const path = photoPath(photoUrl ?? url);
  const [src, setSrc] = useState(path ? undefined : (url ?? null));
  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    let objectUrl;
    loadPhoto(path, controller.signal).then(blob => {
      if (controller.signal.aborted) return;
      objectUrl = URL.createObjectURL(blob);
      setSrc(objectUrl);
    }).catch(() => {
      if (!controller.signal.aborted) setSrc(null);
    });
    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [path]);

  return (
    <span className="dress-thumb" aria-hidden={alt ? undefined : true}>
      {src ? <img src={src} alt={alt} onError={() => setSrc(null)} /> : alt ? (
        <small>{src === undefined ? '불러오는 중…' : '사진을 불러오지 못했어요.'}</small>
      ) : (
        <svg viewBox="0 0 32 40" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round">
          <path d="M9 3v6l4 7C8 21 6 26 3 35q13 5 26 0c-3-9-5-14-10-19l4-7V3M9 9q4-3 7 1 3-4 7-1M13 16h6M15 20l-4 14m6-14 4 14" />
        </svg>
      )}
    </span>
  );
}

function BaseCard() {
  const { data, error, retry } = useResource(loadBase);
  if (error) return <Problem error={error} onRetry={retry}>기본 시안을 불러오지 못했어요.</Problem>;
  if (data === undefined) return <p role="status">기본 시안을 불러오는 중이에요.</p>;
  return (
    <Link className="home-base" to={data ? BASE_PATH : '/taste'}>
      <Thumbnail key={data?.imageUrl} url={data?.imageUrl} />
      <span>
        <small>내 취향 기본 시안</small>
        <strong>{data ? data.labels.join(' · ') || '기본 시안 보기' : '내 취향 찾기'}</strong>
        <small>{data ? '일치율의 기준이에요' : '취향을 고르면 드레스와 비교할 수 있어요'}</small>
      </span>
      <span aria-hidden="true">›</span>
    </Link>
  );
}

function Summary({ item }) {
  return (
    <>
      <span className="dress-rank" aria-label={item.rank + '위'}>{item.rank}</span>
      <Thumbnail key={item.imageUrl} url={item.imageUrl} />
      <span className="dress-info">
        <strong>{item.sequenceNo}번 드레스</strong>
        <span>{item.shopName}</span>
        <span className="dress-stars" role="img" aria-label={'별점 5점 중 ' + item.rating + '점'}>
          {'★'.repeat(item.rating)}<span>{'★'.repeat(5 - item.rating)}</span>
        </span>
      </span>
      <span className="dress-match">
        <small>일치율</small>
        {item.matchPercent === null ? <b>비교 불가</b> : (
          <>
            <strong>{item.matchPercent}%</strong>
            <small>비교 {item.comparedCount}개 중<br />{item.matchedCount}개 일치</small>
          </>
        )}
      </span>
    </>
  );
}

export function Rankings({ data, error, retry }) {
  if (error) return <Problem error={error} onRetry={retry}>드레스 순위를 불러오지 못했어요.</Problem>;
  if (!data) return <p role="status">드레스 순위를 불러오는 중이에요.</p>;
  if (!data.length) return (
    <div className="dress-empty">
      <Thumbnail />
      <strong>아직 기록한 드레스가 없어요</strong>
      <p>첫 드레스를 기록하면 여기에 순위가 표시돼요.</p>
    </div>
  );
  return (
    <ol className="dress-list">
      {data.map(item => (
        <li key={item.fittingId}>
          <Link className="dress-row" to={'/fittings/' + item.fittingId}>
            <Summary item={item} />
          </Link>
        </li>
      ))}
    </ol>
  );
}

/** 순위 제목과 기준 설명. 시트는 history에 한 칸을 더해 열어, 뒤로 가기로도 닫힌다. */
function RankingHeading() {
  const location = useLocation();
  const navigate = useNavigate();
  const open = location.state?.sheet === true;
  const closing = useRef(false);
  useEffect(() => { closing.current = false; }, [open]);

  function show(event) {
    // Safari는 누른 버튼에 포커스를 주지 않아, 닫은 뒤 돌아올 자리를 직접 잡는다.
    event.currentTarget.focus();
    navigate(location.pathname, { state: { ...location.state, sheet: true } });
  }
  // 닫기를 두 번 받아도 history는 한 칸만 되돌린다.
  function close() {
    if (closing.current) return;
    closing.current = true;
    navigate(-1);
  }

  return (
    <>
      <div className="rank-heading">
        <h2>내 드레스 순위</h2>
        <button type="button" aria-haspopup="dialog" onClick={show}>
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 11v5M12 8h.01" /></svg>
          순위 기준
        </button>
      </div>
      <p>별점이 높은 순이고, 같으면 일치율 순이에요</p>
      {open && <RankGuideSheet onClose={close} />}
    </>
  );
}

/** 처음 홈에 온 회원과 다시 보기를 누른 회원에게만 가이드를 띄운다. */
function FirstVisitGuide({ returnFocus }) {
  const location = useLocation();
  const navigate = useNavigate();
  const replay = location.state?.replayGuide === true;
  const [userId] = useState(() => readDraftOwner()?.userId);
  const [open, setOpen] = useState(() => shouldShowTour({ userId, replay }));
  // 다시 보기 표시는 바로 지워, 새로 고치거나 뒤로 왔을 때 또 뜨지 않게 한다.
  useEffect(() => {
    if (!replay) return;
    const { replayGuide, ...state } = location.state;
    setOpen(true);
    navigate(location.pathname, { replace: true, state });
  }, [replay]);
  const done = useCallback(() => {
    markTourSeen(userId);
    setOpen(false);
  }, [userId]);
  return open && <Tour onDone={done} returnFocus={returnFocus} />;
}

export default function Home() {
  const { login, fittingDeleted, fittingMissing, fittingSaved, cleanupFailed, reportNotice } = useLocation().state ?? {};
  const rankings = useResource(loadRankings);
  // 가이드가 끝나면 포커스를 제목으로 보낸다.
  const title = useRef(null);
  return (
    <section className="tour-home">
      <FirstVisitGuide returnFocus={title} />
      <h1 ref={title} tabIndex={-1}>드레스코드</h1>
      {fittingDeleted && <p role="status">드레스 기록을 삭제했어요.</p>}
      {fittingMissing && <p role="status">이미 삭제되었거나 찾을 수 없는 기록이에요.</p>}
      {fittingSaved && <p role="status">드레스 기록을 저장했어요.</p>}
      {reportNotice && <p role="status">{reportNotice}</p>}
      {cleanupFailed && <p role="alert">임시 초안이 남아 있을 수 있어요. 같은 기록을 다시 저장하지 않도록 확인해 주세요.</p>}
      {login && <p role="status">{login.nickname}님, {login.isNewUser ? '가입을 환영합니다.' : '다시 오셨네요.'}</p>}
      <BaseCard />
      <RankingHeading />
      <Rankings {...rankings} />
      <footer><Link to="/fittings/new"><span aria-hidden="true">＋</span> 드레스 기록하기</Link></footer>
    </section>
  );
}
