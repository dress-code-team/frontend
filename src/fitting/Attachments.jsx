import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { Thumbnail } from '../home/Home.jsx';
import Making from '../making/Making.jsx';
import { fetchDesign } from '../taste/api.js';
import { generationFailure } from '../taste/base.js';
import { generateReference, prepareReference, uploadPhoto } from './attachments.js';
import ReferenceSheet from './ReferenceSheet.jsx';
import { TagLookupError } from './review.js';

function message(error) {
  if (error.status === 401) return <>로그인이 만료됐어요. <Link to="/" state={{ relogin: true }}>다시 로그인</Link></>;
  if (error instanceof TagLookupError) return error.message;
  if (error.code === 'EMPTY_INPUT') return '드레스 특징을 고르거나 담고 싶은 점을 적어 주세요.';
  if (error.code === 'MEDIA4001') return 'JPG, PNG, WEBP 사진을 선택해 주세요.';
  if (error.code === 'MEDIA4002') return '비어 있지 않은 10MB 이하의 사진을 선택해 주세요.';
  return '요청을 완료하지 못했어요. 잠시 후 다시 시도해 주세요.';
}

function Reference({ reference, update, isOwner, previous, onRemake }) {
  const [attempt, retry] = useState(0);
  const [view, setView] = useState({});
  const { inputDesignId, requestKey, designId, text } = reference;

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const deps = {
      fetch(url, options) {
        if (!isOwner()) return new Response(null, { status: 401 });
        const timeout = AbortSignal.timeout(30000);
        return fetch(url, { ...options, signal: AbortSignal.any([options.signal ?? signal, timeout]) });
      },
    };
    setView({});
    async function run() {
      if (designId) {
        const design = await fetchDesign(designId, deps);
        if (!signal.aborted) setView({ url: design.imageUrl });
        return;
      }
      const job = await generateReference({ inputDesignId, requestKey }, signal, deps);
      if (signal.aborted || !job) return;
      if (job.timeout) setView({ error: '아직 만들고 있어요. 잠시 뒤 결과를 다시 확인해 주세요.' });
      else if (job.status === 'FAILED') setView({ failed: generationFailure(job.errorCode).message });
      else if (isOwner()) update({ reference: { inputDesignId, requestKey, text, designId: job.resultDesignId } });
    }
    run().catch(error => {
      if (!signal.aborted) setView({ error: message(error) });
    });
    return () => controller.abort();
  }, [inputDesignId, requestKey, designId, text, attempt, isOwner, update]);

  return <>
    {view.url ? <img className="reference-preview" src={view.url} alt="생성한 피팅 참고 이미지"
      onError={() => setView({ error: '이미지를 불러오지 못했어요.' })} />
      : view.failed || view.error ? <p role="alert">{view.failed || view.error}</p>
      : designId ? <p className="making" role="status">이미지를 불러오고 있어요.</p>
      : <Making key={requestKey} requestKey={requestKey} />}
    <div className="reference-actions">
      {view.error && <button type="button" onClick={() => retry(n => n + 1)}>다시 확인</button>}
      {(designId || view.failed) && <button type="button" aria-haspopup="dialog"
        onClick={onRemake}>다시 만들기</button>}
      <button type="button" onClick={() => update({ reference: previous ?? null })}>
        {previous ? '기존 이미지 유지' : designId ? '이미지 빼기' : '이미지 없이 계속'}
      </button>
    </div>
  </>;
}

export default function Attachments({ draft, update, saving, busy, setBusy, request, isOwner }) {
  const { reference, photoMediaIds: photos = [] } = draft;
  const picker = useRef(null);
  const [sheet, setSheet] = useState(false);
  const turn = useRef(0);
  const [imageError, setImageError] = useState('');
  const [photoError, setPhotoError] = useState('');
  const active = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    active.current = controller;
    return () => controller.abort();
  }, []);

  function send(path, options) {
    const signal = AbortSignal.any([active.current.signal, AbortSignal.timeout(60000)]);
    return request(path, { ...options, signal });
  }

  function openSheet() {
    setImageError('');
    setSheet(true);
  }

  // 준비하는 중에 시트를 닫으면 그 요청으로는 만들지 않는다.
  function closeSheet() {
    turn.current += 1;
    setSheet(false);
  }

  async function make(text) {
    if (busy) return;
    const mine = ++turn.current;
    setImageError('');
    setBusy('design');
    try {
      const reference = await prepareReference(draft, send, text);
      if (active.current.signal.aborted || mine !== turn.current || !isOwner()) return;
      update({ reference });
      setSheet(false);
    } catch (error) {
      if (mine === turn.current) setImageError(message(error));
    } finally {
      setBusy('');
    }
  }

  async function upload(event) {
    const files = Array.from(event.target.files);
    event.target.value = '';
    if (busy || !files.length) return;
    setPhotoError('');
    const ids = [...photos];
    try {
      for (const [index, file] of files.entries()) {
        if (active.current.signal.aborted) return;
        setBusy(`사진 올리는 중 · ${index + 1}/${files.length}`);
        try {
          const id = await uploadPhoto(file, send);
          if (active.current.signal.aborted || !isOwner()) return;
          if (!ids.includes(id)) ids.push(id);
          update({ photoMediaIds: [...ids] });
        } catch (error) {
          setPhotoError(<>{file.name} 첨부 실패. {message(error)}</>);
          if (error.status === 401) return;
        }
      }
    } finally {
      setBusy('');
    }
  }

  return <>
    <fieldset className="attachments" disabled={saving || !!busy}>
      <legend>드레스 이미지</legend>
      {reference?.existing ? <>
        {reference.imageUrl && <img className="reference-preview" src={reference.imageUrl} alt="기존 피팅 참고 이미지" />}
        <div className="reference-actions">
          <button type="button" aria-haspopup="dialog" onClick={openSheet}>새로 만들기</button>
          <button type="button" onClick={() => update({ reference: null })}>이미지 빼기</button>
        </div>
      </> : reference ? <Reference reference={reference} update={update} isOwner={isOwner}
        previous={draft.originalReference} onRemake={openSheet} />
        : <button type="button" aria-haspopup="dialog" onClick={openSheet}>{busy === 'design' ? '준비 중…' : '이미지 만들기'}</button>}
      <small>선택한 드레스 특징과 적은 글로 참고 이미지를 만들어요.</small>
    </fieldset>
    {/* fieldset 안에 두면 준비하는 동안 닫기 버튼까지 눌리지 않는다. */}
    {sheet && <ReferenceSheet remake={!!reference} initialText={reference?.text ?? draft.freeText}
      busy={busy === 'design'} error={imageError} onEdit={() => setImageError('')} onMake={make} onClose={closeSheet} />}
    <fieldset className="attachments" disabled={saving || !!busy}>
      <legend>사진 <span>(선택)</span></legend>
      {photos.length > 0 && <div className="fitting-photos">
        {photos.map((id, index) => <div key={id}>
          <Thumbnail photoUrl={`/files/fittings/${id}`} alt={`첨부 사진 ${index + 1}`} />
          <button type="button" aria-label={`사진 ${index + 1} 빼기`}
            onClick={() => update({ photoMediaIds: photos.filter(item => item !== id) })}>빼기</button>
        </div>)}
      </div>}
      <input hidden ref={picker} type="file" multiple accept="image/jpeg,image/png,image/webp" onChange={upload} />
      <button type="button" className="photo-add" aria-describedby="photo-help" onClick={() => picker.current.click()}>
        {busy && busy !== 'design' ? busy : '＋ 사진 첨부'}
      </button>
      <small id="photo-help">촬영이 허용된 샵에서만 찍어 주세요. 올린 사진은 나만 볼 수 있어요. JPG, PNG, WEBP 한 장당 최대 10MB</small>
      {photoError && <p role="alert">{photoError}</p>}
    </fieldset>
  </>;
}
