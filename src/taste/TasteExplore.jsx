import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { fetchCuratedDesigns, saveFeedback, singleFlight } from './api.js';
import { afterSave, canChoose, imageStatusOf, resetImage } from './flow.js';
import './taste.css';

/** 다 누른 뒤 넘어갈 내 취향 확인 화면. */
export const NEXT_PATH = '/taste/confirm';
/** 첫 장에서 뒤로 누르면 가는 홈. 로그인 직후에는 브라우저의 이전 페이지가 앱 밖일 수 있고, `/`는 로그인 화면이다. */
export const EXIT_PATH = '/home';

function Problem({ error, children, onRetry }) {
  if (error.status === 401) {
    return (
      <div className="problem" role="alert">
        <p>로그인이 만료됐어요. 다시 로그인해 주세요.</p>
        <Link to="/">로그인 화면으로</Link>
      </div>
    );
  }
  return (
    <div className="problem" role="alert">
      <p>{error.status === 0 ? '서버에 연결할 수 없어요. 연결을 확인해 주세요.' : children}</p>
      <button type="button" onClick={onRetry}>다시 시도</button>
    </div>
  );
}

// context/design/screens/02-taste.png 배치.
export default function TasteExplore() {
  const navigate = useNavigate();
  const [load, setLoad] = useState({ attempt: 0, designs: null, error: null });
  const [index, setIndex] = useState(0);
  const [choices, setChoices] = useState({});
  const [saving, setSaving] = useState(null);
  const [failed, setFailed] = useState(null);
  const [image, setImage] = useState({ designId: null, status: 'loading', attempt: 0 });
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let ignored = false;
    fetchCuratedDesigns().then(
      designs => { if (!ignored) setLoad(previous => ({ ...previous, designs, error: null })); },
      error => { if (!ignored) setLoad(previous => ({ ...previous, designs: null, error })); },
    );
    return () => { ignored = true; };
  }, [load.attempt]);

  const designs = load.designs;
  const design = designs?.[index];

  function show(position) {
    setIndex(position);
    setImage(resetImage);
  }

  const choose = useRef(null);
  choose.current ??= singleFlight(async (target, position, total, preference) => {
    setSaving(preference);
    setFailed(null);
    try {
      await saveFeedback(target.designId, preference);
    } catch (error) {
      setFailed({ error, preference });
      return;
    } finally {
      setSaving(null);
    }
    setChoices(previous => ({ ...previous, [target.designId]: preference }));
    const step = afterSave(position, total, mounted.current);
    if (step === 'next') show(position + 1);
    // 다 본 뒤 브라우저 뒤로를 눌러도 다른 구성의 탐색이 다시 시작되지 않게 기록을 바꿔 넣는다.
    if (step === 'done') navigate(NEXT_PATH, { replace: true });
  });
  const imageStatus = design ? imageStatusOf(image, design.designId) : 'loading';
  const locked = !canChoose(imageStatus, saving);
  const press = preference => { if (!locked) choose.current(design, index, designs.length, preference); };
  const markImage = status => setImage(previous => ({ ...previous, designId: design.designId, status }));

  function back() {
    setFailed(null);
    if (index > 0) show(index - 1);
    else navigate(EXIT_PATH);
  }

  return (
    <section className="taste">
      <header>
        <button type="button" onClick={back} disabled={!!saving}
          aria-label={index > 0 ? '이전 드레스로' : '뒤로'}>‹</button>
        <h1>취향 탐색</h1>
      </header>
      {load.error && (
        <Problem error={load.error}
          onRetry={() => setLoad(previous => ({ attempt: previous.attempt + 1, designs: null, error: null }))}>
          드레스 이미지를 불러오지 못했어요.
        </Problem>
      )}
      {!load.error && !designs && <p role="status">드레스 이미지를 불러오는 중이에요.</p>}
      {design && (
        <>
          <div className="progress">
            <div role="progressbar" aria-label="탐색 진행" aria-valuemin={1} aria-valuemax={designs.length}
              aria-valuenow={index + 1} aria-valuetext={`${designs.length}장 중 ${index + 1}번째`}>
              <span style={{ width: `${((index + 1) / designs.length) * 100}%` }} />
            </div>
            <span aria-hidden="true">{index + 1} / {designs.length}</span>
          </div>
          <figure>
            <img key={`${design.designId}-${image.attempt}`} src={design.imageUrl}
              alt={`${design.labels.join(', ')} 드레스`}
              onLoad={() => markImage('ready')} onError={() => markImage('error')} />
            <figcaption>
              <small>이 드레스 어때요?</small>
              <strong>{design.labels.join(' · ')}</strong>
            </figcaption>
          </figure>
          <div className="actions">
            <button type="button" className="dislike" disabled={locked}
              aria-pressed={choices[design.designId] === 'DISLIKE'} onClick={() => press('DISLIKE')}>
              <span aria-hidden="true">✕</span> 싫어요
            </button>
            <button type="button" className="like" disabled={locked}
              aria-pressed={choices[design.designId] === 'LIKE'} onClick={() => press('LIKE')}>
              <span aria-hidden="true">♡</span> 좋아요
            </button>
          </div>
          {imageStatus === 'loading' && <p role="status">사진을 불러오는 중이에요.</p>}
          {imageStatus === 'error' && (
            <Problem error={{}}
              onRetry={() => setImage(previous => ({ designId: design.designId, status: 'loading', attempt: previous.attempt + 1 }))}>
              사진을 불러오지 못했어요. 사진을 본 뒤에 골라 주세요.
            </Problem>
          )}
          {saving && <p role="status">저장하는 중이에요.</p>}
          {choices[design.designId] && imageStatus === 'ready' && !saving && !failed && (
            <p role="status">{choices[design.designId] === 'LIKE' ? '좋아요' : '싫어요'}로 저장돼 있어요. 다시 누르면 바뀌어요.</p>
          )}
          {failed && (
            <Problem error={failed.error} onRetry={() => press(failed.preference)}>
              저장하지 못했어요. 다시 시도해 주세요.
            </Problem>
          )}
        </>
      )}
    </section>
  );
}
