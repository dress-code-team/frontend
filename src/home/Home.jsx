import { useCallback, useEffect, useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import Problem from '../taste/Problem.jsx';
import { NEXT_PATH as BASE_PATH } from '../hall/WeddingHall.jsx';
import { loadBase, loadPhoto, loadRankings, loadRecord, photoPath } from './api.js';
import './home.css';

function useResource(load) {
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
            <small>{item.comparedCount}개 중 {item.matchedCount}개</small>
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

export default function Home() {
  const { login, fittingSaved, cleanupFailed, reportNotice } = useLocation().state ?? {};
  const rankings = useResource(loadRankings);
  return (
    <section className="tour-home">
      <h1>드레스코드</h1>
      {fittingSaved && <p role="status">드레스 기록을 저장했어요.</p>}
      {reportNotice && <p role="status">{reportNotice}</p>}
      {cleanupFailed && <p role="alert">임시 초안이 남아 있을 수 있어요. 같은 기록을 다시 저장하지 않도록 확인해 주세요.</p>}
      {login && <p role="status">{login.nickname}님, {login.isNewUser ? '가입을 환영합니다.' : '다시 오셨네요.'}</p>}
      <BaseCard />
      <h2>내 드레스 순위</h2>
      <Rankings {...rankings} />
      <footer><Link to="/fittings/new"><span aria-hidden="true">＋</span> 드레스 기록하기</Link></footer>
    </section>
  );
}

// #24의 비교·수정 화면을 붙이기 전에도 상세 주소에서 해당 기록을 확인할 수 있다.
export function RecordPage() {
  const { fittingId } = useParams();
  return <Record key={fittingId} id={fittingId} />;
}

function Record({ id }) {
  const load = useCallback(signal => loadRecord(id, signal), [id]);
  const { data, error, retry } = useResource(load);
  return (
    <section className="tour-home">
      <Link className="home-return" to="/home">‹ 드레스 순위로</Link>
      <h1>드레스 기록</h1>
      {error?.status === 404 ? <p role="alert">삭제되었거나 찾을 수 없는 기록이에요.</p>
        : error ? <Problem error={error} onRetry={retry}>기록을 불러오지 못했어요.</Problem>
        : !data ? <p role="status">기록을 불러오는 중이에요.</p>
        : <>
          <div className="dress-row"><Summary item={data} /></div>
          {data.photos?.length > 0 && <>
            <h2>첨부 사진</h2>
            <div className="fitting-photos">
              {data.photos.map((photo, i) => <Thumbnail key={photo.mediaId} photoUrl={photo.url} alt={`피팅 사진 ${i + 1}`} />)}
            </div>
          </>}
          {data.likedText && <><h2>좋았던 점</h2><p>{data.likedText}</p></>}
          {data.dislikedText && <><h2>싫었던 점</h2><p>{data.dislikedText}</p></>}
        </>}
    </section>
  );
}
