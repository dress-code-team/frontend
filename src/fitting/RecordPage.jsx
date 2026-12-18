import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { apiFetch } from '../auth/api.js';
import { TOKEN_KEY } from '../auth/google.js';
import { Thumbnail, useResource } from '../home/Home.jsx';
import { loadRecord } from '../home/api.js';
import Problem from '../taste/Problem.jsx';
import EditRecord from './EditRecord.jsx';
import { comparisonLabels, deleteRecord } from './record.js';
import './record.css';

function account() {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(TOKEN_KEY));
    if (session?.accessToken) return session.userId ?? session.draftSessionId ?? session.accessToken;
  } catch {
    return null;
  }
}

export function RecordDetail({ data }) {
  const number = data.sequenceNo + '번 드레스';
  return <>
    <header className="record-header">
      <Link className="home-return" to="/home" aria-label="드레스 순위로">‹</Link>
      <h1>{number}</h1>
    </header>
    {data.designId && data.imageUrl && <figure className="record-image">
      <Thumbnail url={data.imageUrl} alt={number + ' 참고 이미지'} />
      <figcaption>비슷한 느낌의 참고 이미지</figcaption>
    </figure>}
    <div className="record-overview">
      <div>
        <strong>{number}</strong>
        <span>{data.shopName}</span>
        <span className="dress-stars" role="img" aria-label={data.rating + '점'}>
          {'★'.repeat(data.rating)}<span>{'★'.repeat(5 - data.rating)}</span>
        </span>
      </div>
      <div className="dress-match">
        <small>일치율</small>
        {data.matchPercent === null ? <b>비교 불가</b> : <>
          <strong>{data.matchPercent}%</strong>
          <small>{data.comparedCount}개 중 {data.matchedCount}개</small>
        </>}
      </div>
    </div>
    <dl className="record-comparisons" aria-label="기본 시안과 비교">
      {data.comparisons.map(item => (
        <div key={item.categoryCode}>
          <dt>{item.categoryLabel}</dt>
          <dd>{item.tagLabel ?? '모르겠음'}</dd>
          <dd className="comparison-result" data-result={item.result}>{comparisonLabels[item.result]}</dd>
        </div>
      ))}
    </dl>
    {[['freeText', '기타 (직접 입력)'], ['likedText', '좋았던 점'], ['dislikedText', '싫었던 점']].map(([key, label]) =>
      data[key]?.trim() && <section key={key}><h2>{label}</h2><p>{data[key]}</p></section>)}
    {data.photos.length > 0 && <>
      <h2>첨부 사진</h2>
      <div className="fitting-photos">
        {data.photos.map((photo, i) =>
          <Thumbnail key={photo.mediaId} photoUrl={photo.url} alt={`피팅 사진 ${i + 1}`} />)}
      </div>
    </>}
  </>;
}

function DeleteDialog({ record, request, close }) {
  const dialog = useRef(null);
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const navigate = useNavigate();
  useEffect(() => {
    const element = dialog.current;
    element.showModal();
    return () => element.close();
  }, []);

  async function confirm() {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      await deleteRecord(record.fittingId, request);
      if (dialog.current) navigate('/home', { replace: true, state: { fittingDeleted: true } });
    } catch (failure) {
      if (!dialog.current) return;
      if (failure.status === 404) {
        navigate('/home', { replace: true, state: { fittingMissing: true } });
        return;
      }
      setError(failure.status === 401 ? <>로그인이 만료됐어요. <Link to="/" state={{ relogin: true }}>다시 로그인</Link></>
        : '삭제하지 못했어요. 연결을 확인하고 다시 시도해 주세요.');
      pending.current = false;
      setBusy(false);
    }
  }

  return (
    <dialog ref={dialog} aria-labelledby="delete-title" onCancel={event => {
      event.preventDefault();
      if (!pending.current) close();
    }}>
      <h2 id="delete-title">{record.sequenceNo}번 드레스를 삭제할까요?</h2>
      <p>평가와 첨부 사진, 연결한 참고 이미지가 함께 삭제돼요. 삭제한 기록은 복구할 수 없어요.</p>
      {error && <p role="alert">{error}</p>}
      <div className="record-actions">
        <button type="button" disabled={busy} onClick={close}>취소</button>
        <button type="button" className="danger" disabled={busy} onClick={confirm}>
          {busy ? '삭제 중…' : error ? '다시 시도' : '삭제'}
        </button>
      </div>
    </dialog>
  );
}

function Record({ id }) {
  const [owner] = useState(account);
  const isOwner = useCallback(() => !!owner && account() === owner, [owner]);
  const request = (path, options) => isOwner() ? apiFetch(path, options) : new Response(null, { status: 401 });
  const load = useCallback(async signal => {
    const record = await loadRecord(id, signal);
    if (!Array.isArray(record.comparisons) || record.comparisons.length !== 6
      || !record.comparisons.every(item => comparisonLabels[item?.result] && item.categoryLabel)
      || !Array.isArray(record.photos) || !record.photos.every(photo => Number.isSafeInteger(photo?.mediaId))) {
      throw new Error('피팅 상세 응답을 확인해 주세요.');
    }
    return record;
  }, [id]);
  const { data, error, retry } = useResource(load);
  const [mode, setMode] = useState('detail');
  const [notice, setNotice] = useState('');
  const editing = mode === 'edit';
  useEffect(() => { window.scrollTo(0, 0); }, [id, editing]);

  if (editing) return <EditRecord record={data} isOwner={isOwner} request={request}
    onCancel={() => setMode('detail')}
    onSaved={message => {
      setNotice('기록을 수정했어요. ' + message);
      setMode('detail');
      retry();
    }} />;

  return (
    <section className="tour-home record-detail">
      {notice && <p role="status">{notice}</p>}
      {!data && <Link className="home-return" to="/home">‹ 드레스 순위로</Link>}
      {error?.status === 404 ? <p role="alert">삭제되었거나 찾을 수 없는 기록이에요.</p>
        : error ? <Problem error={error} onRetry={retry}>기록을 불러오지 못했어요.</Problem>
        : !data ? <p role="status">기록을 불러오는 중이에요.</p>
        : <>
          <RecordDetail data={data} />
          <div className="record-actions">
            <button type="button" className="edit" onClick={() => setMode('edit')}>수정하기</button>
            <button type="button" onClick={() => setMode('delete')}>삭제하기</button>
          </div>
          {mode === 'delete' && <DeleteDialog record={data} request={request} close={() => setMode('detail')} />}
        </>}
    </section>
  );
}

export default function RecordPage() {
  const { fittingId } = useParams();
  return <Record key={fittingId} id={fittingId} />;
}
