import { useCallback, useRef, useState } from 'react';
import { Link } from 'react-router';
import { ReviewFields, TagSelector } from './FittingFlow.jsx';
import NameInput from '../names/NameInput.jsx';
import { SHOPS } from '../names/names.js';
import { requestReport } from './attachments.js';
import { editableRecord, recordChanges, updateRecord } from './record.js';
import { TagLookupError } from './review.js';

export default function EditRecord({ record, onCancel, onSaved, request, isOwner }) {
  const [initial] = useState(() => editableRecord(record));
  const [draft, setDraft] = useState(() => ({ ...initial, originalReference: initial.reference }));
  const [busy, setBusy] = useState('');
  const [saving, setSaving] = useState(false);
  const pending = useRef(false);
  const [error, setError] = useState('');
  const update = useCallback(patch => {
    setDraft(previous => {
      const next = { ...previous, ...patch };
      if (('tags' in patch || 'freeText' in patch) && previous.reference && !previous.reference.existing) {
        next.reference = initial.reference;
      }
      return next;
    });
  }, [initial]);
  const changes = recordChanges(initial, draft);
  const waiting = draft.reference && !draft.reference.designId;
  const disabled = saving || !!busy || !!waiting || !Object.keys(changes).length;

  async function submit(event) {
    event.preventDefault();
    if (pending.current || disabled) return;
    const form = event.currentTarget;
    if (!draft.shopName.trim() || [...draft.shopName.trim()].length > 100) {
      setError('샵 이름을 1~100자로 입력해 주세요.');
      form.elements.shop.focus();
      return;
    }
    pending.current = true;
    setSaving(true);
    setError('');
    try {
      await updateRecord(record.fittingId, changes, request);
      const notice = await requestReport(request, true);
      if (form.isConnected) onSaved(notice);
    } catch (failure) {
      if (failure.status === 401) setError(<>다시 로그인해 주세요. <Link to="/" state={{ relogin: true }}>로그인 화면</Link></>);
      else if (failure.code === 'DESIGN404') setError('연결할 수 없는 이미지예요. 다시 만들거나 빼 주세요.');
      else if (failure.status === 404) setError(<>기록을 찾을 수 없어요. <Link to="/home">순위로 돌아가기</Link></>);
      else if (failure instanceof TagLookupError) setError(failure.message);
      else if (failure.status === 400) setError('입력한 내용과 첨부 사진을 확인해 주세요.');
      else setError('수정 결과를 확인하지 못했어요. 연결을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  return (
    <section className="fitting">
      <form className="review record-edit" onSubmit={submit} aria-busy={saving}>
        <header>
          <button type="button" aria-label="수정 취소" disabled={saving} onClick={onCancel}>‹</button>
          {record.sequenceNo}번 드레스 수정
        </header>
        <fieldset disabled={saving || !!busy}>
          <label htmlFor="shop">샵 이름</label>
          <NameInput id="shop" name="shop" names={SHOPS} value={draft.shopName}
            onChange={shopName => update({ shopName })} />
          <TagSelector selections={draft.tags}
            onSelect={(group, value) => update({ tags: { ...draft.tags, [group]: value } })} />
          <label htmlFor="extra">기타 (직접 입력)</label>
          <textarea id="extra" rows={3} value={draft.freeText}
            onChange={event => update({ freeText: [...event.target.value].slice(0, 100).join('') })} />
        </fieldset>
        <ReviewFields draft={draft} update={update} saving={saving} busy={busy} setBusy={setBusy}
          request={request} isOwner={isOwner} setError={setError} />
        {error && <p role="alert">{error}</p>}
        <div className="record-actions">
          <button type="button" disabled={saving} onClick={onCancel}>취소</button>
          <button type="submit" disabled={disabled}>{saving ? '저장 중…' : '수정 저장'}</button>
        </div>
      </form>
    </section>
  );
}
