import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { fetchDesign, fetchLatestBaseDesignId, requestImageJob } from './api.js';
import { generationFailure, newRequestKey, readEntry, waitForJob } from './base.js';
import Problem from './Problem.jsx';
import Steps from './Steps.jsx';
import './taste.css';

const HOME_PATH = '/home';
const CONFIRM_PATH = '/taste/confirm';
const EXPLORE_PATH = '/taste';

// context/design/screens/05-base.png 배치. 대기와 실패 화면은 와이어프레임에 없어 새로 만들었다.
export default function BaseDesign() {
  const navigate = useNavigate();
  const location = useLocation();
  // 취향 확인에서 넘어왔으면 그 입력으로 만들고, 아니면 이미 만든 시안을 불러온다.
  const entry = readEntry(location.state);
  const inputDesignId = entry?.designId;
  const requestKey = entry?.requestKey;
  const [attempt, setAttempt] = useState(0);
  const [view, setView] = useState({ phase: inputDesignId ? 'waiting' : 'loading' });

  useEffect(() => {
    const leaving = new AbortController();
    const show = next => { if (!leaving.signal.aborted) setView(next); };
    (async () => {
      try {
        let designId;
        if (inputDesignId) {
          show({ phase: 'waiting' });
          const jobId = await requestImageJob(inputDesignId, requestKey);
          const job = await waitForJob(jobId, { signal: leaving.signal });
          if (!job) return;
          if (job.timeout) { show({ phase: 'slow' }); return; }
          if (job.status === 'FAILED') { show({ phase: 'failed', errorCode: job.errorCode }); return; }
          designId = job.resultDesignId;
        } else {
          show({ phase: 'loading' });
          designId = await fetchLatestBaseDesignId();
          if (designId == null) { show({ phase: 'empty' }); return; }
        }
        show({ phase: 'done', design: await fetchDesign(designId) });
      } catch (error) {
        show({ phase: 'problem', error });
      }
    })();
    return () => leaving.abort();
  }, [inputDesignId, requestKey, attempt]);

  // 사용자가 고른 다시 만들기는 새 요청 키를 써서 새 작업이 된다. 키를 기록에 넣어 새로 고쳐도 다시 만들지 않는다.
  function generate(designId) {
    navigate(location.pathname, { replace: true, state: { designId, requestKey: newRequestKey() } });
  }
  // 전송 실패나 지연은 같은 요청 키로 다시 물어 같은 작업을 이어 본다.
  const retry = () => setAttempt(previous => previous + 1);

  const failure = view.phase === 'failed' ? generationFailure(view.errorCode) : null;
  const design = view.design;

  return (
    <section className="taste base">
      <header>
        <button type="button" onClick={() => navigate(entry ? CONFIRM_PATH : HOME_PATH)}
          aria-label={entry ? '내 취향 확인으로' : '홈으로'}>‹</button>
        <span>내 취향 기본 시안</span>
      </header>
      <Steps step="base" />
      {view.phase === 'loading' && <p role="status">기본 시안을 불러오는 중이에요.</p>}
      {view.phase === 'waiting' && (
        <>
          <h1>기본 시안을 만들고 있어요</h1>
          <p role="status">고른 취향으로 이미지를 그리는 중이에요. 조금 걸릴 수 있으니 화면을 닫지 말고 기다려 주세요.</p>
          <div className="canvas waiting" aria-hidden="true" />
        </>
      )}
      {view.phase === 'slow' && (
        <>
          <h1>아직 만들고 있어요</h1>
          <div className="problem" role="alert">
            <p>평소보다 오래 걸리고 있어요. 잠시 뒤 다시 확인해 주세요.</p>
            <button type="button" onClick={retry}>다시 확인</button>
          </div>
        </>
      )}
      {failure && (
        <>
          <h1>기본 시안을 만들지 못했어요</h1>
          <div className="problem" role="alert">
            <p>{failure.message}</p>
            {failure.change
              ? <Link to={CONFIRM_PATH}>취향 다시 고르기</Link>
              : <button type="button" onClick={() => generate(inputDesignId)}>다시 시도</button>}
          </div>
        </>
      )}
      {view.phase === 'problem' && (
        <Problem error={view.error} onRetry={retry}>기본 시안을 불러오지 못했어요.</Problem>
      )}
      {view.phase === 'empty' && (
        <>
          <h1>아직 기본 시안이 없어요</h1>
          <p>취향을 탐색하면 내 취향으로 기본 시안을 만들어 드려요.</p>
          <Link className="primary" to={EXPLORE_PATH}>취향 탐색하기</Link>
        </>
      )}
      {view.phase === 'done' && (
        <>
          <h1>내 취향으로 기본 시안을 만들었어요</h1>
          <p>입어본 드레스와 얼마나 맞는지 이 시안으로 비교해요</p>
          <figure className="canvas">
            <img src={design.imageUrl} alt={`${design.labels.join(', ')} 기본 시안`} />
            <figcaption>비슷한 느낌의 참고 이미지</figcaption>
          </figure>
          <ul className="tags" aria-label="고른 취향">
            {design.labels.map(label => <li key={label}>{label}</li>)}
          </ul>
          {design.inputDesignId != null && (
            <div className="again">
              <p>마음에 들지 않으세요?<br />다시 만들까요?</p>
              <button type="button" onClick={() => generate(design.inputDesignId)}>다시 만들기</button>
            </div>
          )}
          <small>모르겠음으로 남긴 분류는 일치율에서 빼요</small>
          <Link className="primary" to={HOME_PATH}>홈으로 가기</Link>
        </>
      )}
    </section>
  );
}
