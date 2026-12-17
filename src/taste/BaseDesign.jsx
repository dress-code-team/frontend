import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Making from '../making/Making.jsx';
import { fetchDesign, fetchLatestBaseDesignId, requestImageJob } from './api.js';
import {
  HOME_PATH, backTarget, forgetPending, generationFailure, imageSource, newRequestKey, readEntry, readPending,
  rememberPending, waitForJob,
} from './base.js';
import Problem from './Problem.jsx';
import Steps from './Steps.jsx';
import './taste.css';

const CONFIRM_PATH = '/taste/confirm';
const EXPLORE_PATH = '/taste';

// context/design/screens/05-base.png 배치. 대기와 실패 화면은 와이어프레임에 없어 새로 만들었다.
export default function BaseDesign() {
  const navigate = useNavigate();
  const location = useLocation();
  // 만드는 동안 다른 화면에 다녀오면 앞 화면이 넘긴 값이 없다. 그때는 기억해 둔 요청을 이어 본다.
  const [resumed, setResumed] = useState(readPending);
  const flow = readEntry(location.state) ? location.state : resumed;
  // 앞 화면에서 넘어왔거나 이어 볼 요청이 있으면 그 입력으로 만들고, 아니면 이미 만든 시안을 불러온다.
  const entry = readEntry(flow);
  const inputDesignId = entry?.designId;
  const requestKey = entry?.requestKey;
  // 취향 확인으로 돌아갈 때 방금 낸 선택을 되살리도록 그대로 돌려준다.
  const selections = flow?.selections;
  const toConfirm = { state: { selections } };
  const back = backTarget(flow);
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
          rememberPending({ designId: inputDesignId, requestKey, selections });
          let jobId;
          try {
            jobId = await requestImageJob(inputDesignId, requestKey);
          } catch (error) {
            // 서버가 받지 않은 요청(입력이 지워진 경우 등)은 어떤 경로로 들어왔든 더 이어 볼 수 없으니 지운다.
            const refused = error.status >= 400 && error.status < 500 && error.status !== 401;
            if (refused) forgetPending();
            // 기억해 둔 요청을 이어 보던 중이면 이미 만든 시안을 불러온다.
            if (refused && flow === resumed) {
              if (!leaving.signal.aborted) setResumed(null);
              return;
            }
            throw error;
          }
          const job = await waitForJob(jobId, { signal: leaving.signal });
          if (!job) return;
          if (job.timeout) { show({ phase: 'slow' }); return; }
          forgetPending();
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
    navigate(location.pathname, { replace: true, state: { designId, requestKey: newRequestKey(), selections } });
  }
  // 전송 실패나 지연은 같은 요청 키로 다시 물어 같은 작업을 이어 본다.
  const retry = () => setAttempt(previous => previous + 1);

  const failure = view.phase === 'failed' ? generationFailure(view.errorCode) : null;
  const design = view.design;

  return (
    <section className="taste base">
      <header>
        <button type="button" onClick={() => navigate(back.path, { state: back.state })}
          aria-label={back.label}>‹</button>
        <span>내 취향 기본 시안</span>
      </header>
      <Steps step="base" />
      {view.phase === 'loading' && <p role="status">기본 시안을 불러오는 중이에요.</p>}
      {view.phase === 'waiting' && (
        <>
          <h1>기본 시안을 만들고 있어요</h1>
          <p>조금 걸릴 수 있으니 화면을 닫지 말고 기다려 주세요.</p>
          <Making key={requestKey} requestKey={requestKey} />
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
              ? <Link to={CONFIRM_PATH} state={toConfirm.state}>취향 다시 고르기</Link>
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
        <Finished key={design.designId} design={design} onAgain={() => generate(design.inputDesignId)} />
      )}
    </section>
  );
}

// 만들어진 시안. 이미지 파일을 받지 못하면 새로 만들지 않고 같은 이미지를 다시 불러온다.
function Finished({ design, onAgain }) {
  const [image, setImage] = useState({ failed: false, attempt: 0 });
  return (
    <>
      <h1>{image.failed ? '기본 시안 이미지를 불러오지 못했어요' : '내 취향으로 기본 시안을 만들었어요'}</h1>
      {image.failed ? (
        <div className="problem" role="alert">
          <p>만들어 둔 시안은 그대로 있어요. 이미지만 다시 불러와 주세요.</p>
          <button type="button" onClick={() => setImage(previous => ({ failed: false, attempt: previous.attempt + 1 }))}>
            이미지 다시 불러오기
          </button>
        </div>
      ) : (
        <>
          <p>입어본 드레스와 얼마나 맞는지 이 시안으로 비교해요</p>
          <figure className="canvas">
            <img key={image.attempt} src={imageSource(design.imageUrl, image.attempt)}
              alt={`${design.labels.join(', ')} 기본 시안`}
              onError={() => setImage(previous => ({ ...previous, failed: true }))} />
            <figcaption>비슷한 느낌의 참고 이미지</figcaption>
          </figure>
        </>
      )}
      <ul className="tags" aria-label="고른 취향">
        {design.labels.map(label => <li key={label}>{label}</li>)}
      </ul>
      {/* 다시 불러와도 안 되면 파일이 없는 것일 수 있어, 그때는 다시 만들 수 있게 한다. */}
      {design.inputDesignId != null && (!image.failed || image.attempt > 0) && (
        <div className="again">
          <p>마음에 들지 않으세요?<br />다시 만들까요?</p>
          <button type="button" onClick={onAgain}>다시 만들기</button>
        </div>
      )}
      <small>모르겠음으로 남긴 분류는 일치율에서 빼요</small>
      <Link className="primary" to={HOME_PATH}>홈으로 가기</Link>
    </>
  );
}
