import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  fetchStyleTags, fetchSuggestedTags, saveBaseDesign, singleFlight,
} from './api.js';
import { newRequestKey } from './base.js';
import {
  guideMessage, initialSelections, inlineTerm, limitText, restoredSelections, saveFailureMessage, selectedTagIds,
} from './confirm.js';
import FreeText from './FreeText.jsx';
import Problem from './Problem.jsx';
import Steps from './Steps.jsx';
import { useTermsSetting } from './useTermsSetting.js';
import './taste.css';

/** 저장한 뒤 넘어갈 웨딩홀 화면. 저장한 디자인 ID와 이미지 생성 요청 키, 돌아올 때 되살릴 선택을 state로 넘기면 홀 화면이 기본 시안까지 전달한다. */
export const NEXT_PATH = '/hall';
/** 헤더의 뒤로. 취향 탐색을 다시 한다. */
export const BACK_PATH = '/taste';
const UNKNOWN = '모르겠음';

/** 용어 설명 보기 스위치. 저장에 실패하면 08(피팅 기록)과 같은 문구로 알린다. */
export function TermsToggle({ help, failed, onChange }) {
  return (
    <>
      <label className="terms">
        용어 설명 보기
        <input type="checkbox" role="switch" checked={help} onChange={event => onChange(event.target.checked)} />
      </label>
      {failed && <small role="alert">용어 설명 설정을 저장하지 못했어요. 이전 설정으로 되돌렸어요.</small>}
    </>
  );
}

/**
 * 분류 줄 바로 아래의 한 줄 설명. 고른 칩 하나의 설명이고, 모르겠음이면 안내 문구다.
 * 용어 설명 보기가 꺼져 있으면 그리지 않는다. 설명이 없어도 영역은 한 줄 높이로 남겨 칩을 바꿀 때 화면이 튀지 않게 한다.
 */
export function InlineTerm({ category, selection, help }) {
  if (!help) return null;
  const term = inlineTerm(category, selection);
  return (
    <p className="inline-term" aria-live="polite">
      {term && (term.unknown
        ? term.message
        : <><strong>{term.label}</strong> {term.description}</>)}
    </p>
  );
}

/** 03의 용어 설명 토글과 여섯 분류 줄. 설명은 토글이 켜져 있을 때 각 줄 바로 아래에만 보인다. */
export function ConfirmChoices({ categories, selections, help, helpFailed, saving, onToggle, onSelect }) {
  return (
    <>
      <TermsToggle help={help} failed={helpFailed} onChange={onToggle} />
      {categories.map(category => (
        <fieldset key={category.categoryCode} disabled={saving}>
          <legend>{category.label}</legend>
          <div className="choices">
            {[...category.tags, { tagId: null, label: UNKNOWN }].map(tag => (
              <label key={tag.tagId ?? UNKNOWN}>
                <input type="radio" name={category.categoryCode}
                  checked={(selections[category.categoryCode] ?? null) === tag.tagId}
                  onChange={() => onSelect(category.categoryCode, tag.tagId)} />
                <span>{tag.label}</span>
              </label>
            ))}
          </div>
          <InlineTerm help={help} category={category} selection={selections[category.categoryCode]} />
        </fieldset>
      ))}
    </>
  );
}

// context/design/screens/03-tags.png 배치.
export default function TasteConfirm() {
  const navigate = useNavigate();
  // 기본 시안 화면에서 돌아왔으면 직전에 낸 선택이 들어 있다.
  const returned = useLocation().state;
  const previous = useRef(returned?.selections);
  const [load, setLoad] = useState({ attempt: 0, data: null, error: null });
  const [selections, setSelections] = useState({});
  const [freeText, setFreeText] = useState(() => (typeof returned?.freeText === 'string' ? limitText(returned.freeText) : ''));
  // 08과 같이 쓴다. 저장에 실패하면 직전에 저장된 값으로 되돌리고 helpFailed로 알린다.
  const [help, toggleHelp, helpFailed] = useTermsSetting();
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  useEffect(() => {
    let ignored = false;
    Promise.all([fetchStyleTags(), fetchSuggestedTags()]).then(
      ([categories, summary]) => {
        if (ignored) return;
        setSelections(restoredSelections(categories, previous.current)
          ?? initialSelections(categories, summary.suggested));
        const guide = guideMessage(summary.feedbackCount, categories, summary.suggested);
        setLoad(previous => ({ ...previous, data: { categories, guide }, error: null }));
      },
      error => { if (!ignored) setLoad(previous => ({ ...previous, data: null, error })); },
    );
    return () => { ignored = true; };
  }, [load.attempt]);

  const save = useRef(null);
  save.current ??= singleFlight(async (tagIds, picked, text) => {
    setSaving(true);
    setNotice(null);
    let designId;
    try {
      designId = await saveBaseDesign(tagIds, text);
    } catch (error) {
      setNotice({ error });
      return;
    } finally {
      setSaving(false);
    }
    // 요청 키를 여기서 정해 넘기면, 다음 화면을 새로 고쳐도 이미지를 한 번만 만든다.
    if (mounted.current) {
      navigate(NEXT_PATH, { state: { designId, requestKey: newRequestKey(), selections: picked, freeText: text } });
    }
  });

  const categories = load.data?.categories;

  function select(categoryCode, tagId) {
    setSelections(previous => ({ ...previous, [categoryCode]: tagId }));
    setNotice(null);
  }

  function submit(event) {
    event.preventDefault();
    const tagIds = selectedTagIds(categories, selections);
    if (tagIds.length === 0) {
      setNotice({ empty: true });
      return;
    }
    save.current(tagIds, selections, freeText.trim());
  }

  return (
    <section className="taste confirm">
      <header>
        <button type="button" onClick={() => navigate(BACK_PATH)} disabled={saving}
          aria-label="취향 탐색 다시 하기">‹</button>
        <span>내 취향 확인</span>
      </header>
      <Steps step="confirm" />
      {load.error && (
        <Problem error={load.error}
          onRetry={() => setLoad(previous => ({ attempt: previous.attempt + 1, data: null, error: null }))}>
          선택지를 불러오지 못했어요.
        </Problem>
      )}
      {!load.error && !categories && <p role="status">선택지를 불러오는 중이에요.</p>}
      {categories && (
        <form onSubmit={submit} noValidate>
          <h1>이렇게 채워졌어요</h1>
          <p>{load.data.guide}</p>
          <ConfirmChoices categories={categories} selections={selections} help={help} helpFailed={helpFailed}
            saving={saving} onToggle={toggleHelp} onSelect={select} />
          <FreeText label="기타 (직접 입력)" hint="선택지로 표현하기 어려운 특징을 적어요"
            placeholder="예) 소매 끝에 작은 진주 단추가 있으면 좋겠어요" value={freeText} disabled={saving}
            onChange={value => { setFreeText(value); setNotice(null); }} />
          {notice?.empty && (
            <div className="problem" role="alert">
              <p>모두 모르겠음이면 시안을 만들 수 없어요. 한 가지 이상 골라 주세요.</p>
            </div>
          )}
          {notice?.error && <Problem error={notice.error}>{saveFailureMessage(notice.error)}</Problem>}
          {saving && <p role="status">저장하는 중이에요.</p>}
          <button type="submit" disabled={saving}>이 취향으로 계속</button>
        </form>
      )}
    </section>
  );
}
