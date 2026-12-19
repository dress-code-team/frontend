import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import Making from '../making/Making.jsx';
import { fetchDesign, fetchLatestBaseDesignId, requestImageJob, saveBaseDesign, singleFlight } from './api.js';
import {
  HOME_PATH, backTarget, forgetPending, generationFailure, imageSource, newRequestKey, readEntry, readPending,
  rememberPending, waitForJob,
} from './base.js';
import { saveFailureMessage } from './confirm.js';
import Problem from './Problem.jsx';
import RedoSheet from './RedoSheet.jsx';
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
  const baseDesignId = entry?.baseDesignId;
  // 취향 확인으로 돌아갈 때 방금 낸 선택을 되살리도록 그대로 돌려준다.
  const selections = flow?.selections;
  const freeText = flow?.freeText;
  const toConfirm = { state: { selections, freeText } };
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
          rememberPending({ designId: inputDesignId, requestKey, baseDesignId, selections, freeText });
          let jobId;
          try {
            jobId = await requestImageJob(inputDesignId, requestKey, undefined, baseDesignId);
          } catch (error) {
            // 서버가 받지 않은 요청(입력이 지워진 경우 등)은 어떤 경로로 들어왔든 더 이어 볼 수 없으니 지운다.
            const refused = error.status >= 400 && error.status < 500 && error.status !== 401;
            if (refused) forgetPending();
            // 기억해 둔 요청을 이어 보던 중이면 이미 만든 시안을 불러온다.
            if (refused && flow === resumed) {
              if (!leaving.signal.aborted) setResumed(null);
              return;
            }
            // 횟수를 다 쓴 것은 다시 시도해도 같으므로 지금 있는 시안으로 안내한다.
            if (error.status === 429) { show({ phase: 'limit' }); return; }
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
  // base는 바탕으로 삼아 고칠 시안. 없으면 새로 그린다.
  function generate(designId, text = freeText, editing = location.state?.editing, base = baseDesignId) {
    navigate(location.pathname, {
      replace: true,
      state: { designId, requestKey: newRequestKey(), baseDesignId: base, selections, freeText: text, editing },
    });
  }
  // 새로 만들지 못했을 때 이미 있는 시안으로 돌아간다.
  function showLatest() {
    forgetPending();
    setResumed(null);
    navigate(location.pathname, { replace: true, state: null });
  }
  // 다시 하기 시트는 history에 한 칸을 더해 열어, 뒤로 가기로도 닫힌다.
  const sheetOpen = location.state?.sheet === true;
  const afterClose = useRef(null);
  const openSheet = () => navigate(location.pathname, { state: { ...location.state, sheet: true } });
  // 뒤로 가기가 끝난 뒤에 then을 실행한다. 먼저 실행하면 시트의 칸이 history에 남는다.
  function closeSheet(then = () => {}) {
    if (afterClose.current) return;
    afterClose.current = then;
    navigate(-1);
  }
  useEffect(() => {
    if (sheetOpen) return;
    const then = afterClose.current;
    afterClose.current = null;
    then?.();
  }, [sheetOpen]);
  // 시트의 칸을 탐색 화면으로 바꿔, 뒤로 가면 바로 이 화면이 나오게 한다.
  function explore() {
    if (!afterClose.current) navigate(EXPLORE_PATH, { replace: true });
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
            {location.state?.editing && <button type="button" onClick={showLatest}>이전 시안 보기</button>}
          </div>
        </>
      )}
      {view.phase === 'limit' && (
        <>
          <h1>더 만들 수 없어요</h1>
          <div className="problem" role="alert">
            <p>기본 시안을 만들 수 있는 횟수를 모두 썼어요. 마지막으로 만든 시안은 계속 볼 수 있어요.</p>
            <button type="button" onClick={showLatest}>지금 시안 보기</button>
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
        <Finished key={design.designId} design={design} onAgain={(designId, text, base) => generate(designId, text, true, base)}
          sheet={{ open: sheetOpen, show: openSheet, close: closeSheet, explore }} />
      )}
    </section>
  );
}

// 만들어진 시안. 이미지 파일을 받지 못하면 새로 만들지 않고 같은 이미지를 다시 불러온다.
function Finished({ design, onAgain, sheet }) {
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
        <Again design={design} onAgain={onAgain} sheet={sheet} />
      )}
      <small>모르겠음으로 남긴 분류는 일치율에서 빼요</small>
      <Link className="primary" to={HOME_PATH}>홈으로 가기</Link>
    </>
  );
}

/** 지금 시안에 쓴 글. 문자열이 아니면 빈 글로 본다. */
const designText = design => (typeof design.freeText === 'string' ? design.freeText.trim() : '');

/** 보이는 글이 지금 시안의 글과 다르면(지운 것도 포함) 새 입력을 저장한다. 같으면 같은 입력으로 다시 만든다. */
export const needsNewInput = (design, text) => text !== designText(design);

/** 남은 횟수와 다시 하기. 고른 태그는 그대로 두고 시트에서 적은 글만 바꾼다. remaining을 모르면 횟수는 적지 않는다. */
export function Again({ design, onAgain, sheet }) {
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const mounted = useRef(false);
  const closed = useRef(0);
  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);
  // 시트를 닫은 횟수를 센다. 저장하는 중에 닫았으면 그 저장으로는 만들지 않는다.
  useEffect(() => {
    if (sheet?.open) return;
    closed.current += 1;
    setError(null);
  }, [sheet?.open]);

  const remake = useRef(null);
  remake.current ??= singleFlight(async (text, close) => {
    if (!needsNewInput(design, text)) {
      // 글이 그대로면 고칠 것이 없으므로 같은 입력으로 새로 그린다.
      close(() => onAgain(design.inputDesignId, designText(design), null));
      return;
    }
    const opened = closed.current;
    setSaving(true);
    setError(null);
    try {
      const designId = await saveBaseDesign(design.tagIds, text);
      // 글을 바꿨으면 지금 시안 그림을 바탕으로 그 부분만 고친다. 글을 지웠으면 새로 그린다.
      if (mounted.current && opened === closed.current) close(() => onAgain(designId, text, text ? design.designId : null));
    } catch (failure) {
      if (opened === closed.current) setError(failure);
    } finally {
      setSaving(false);
    }
  });

  if (design.remaining === 0) {
    return <p className="again">수정할 수 있는 횟수를 모두 썼어요. 이 시안을 계속 쓸 수 있어요.</p>;
  }
  return (
    <div className="again">
      <div className="row">
        <span>{design.remaining != null && `${design.remaining}번 더 수정할 수 있어요`}</span>
        <button type="button" disabled={saving} aria-haspopup="dialog" onClick={sheet?.show}>다시 하기</button>
      </div>
      {sheet?.open && (
        <RedoSheet initialText={designText(design)} remaining={design.remaining} saving={saving} error={error} onClose={() => sheet.close()}
          onExplore={sheet.explore} onEdit={() => setError(null)} onRemake={text => remake.current(text, sheet.close)} />
      )}
    </div>
  );
}
