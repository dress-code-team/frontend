import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router';
import {
  fetchStyleTags, fetchSuggestedTags, fetchTermsSetting, saveBaseDesign, saveTermsSetting, singleFlight,
} from './api.js';
import { newRequestKey } from './base.js';
import {
  initialSelections, restoredSelections, saveFailureMessage, selectedDescriptions, selectedTagIds,
} from './confirm.js';
import Problem from './Problem.jsx';
import Steps from './Steps.jsx';
import { readTermsEnabled, termsSaver, writeTermsEnabled } from './terms.js';
import './taste.css';

/** 저장한 뒤 넘어갈 웨딩홀 화면. 저장한 디자인 ID와 이미지 생성 요청 키, 돌아올 때 되살릴 선택을 state로 넘기면 홀 화면이 기본 시안까지 전달한다. */
export const NEXT_PATH = '/hall';
/** 헤더의 뒤로. 취향 탐색을 다시 한다. */
export const BACK_PATH = '/taste';
const UNKNOWN = '모르겠음';

// context/design/screens/03-tags.png 배치.
export default function TasteConfirm() {
  const navigate = useNavigate();
  // 기본 시안 화면에서 돌아왔으면 직전에 낸 선택이 들어 있다.
  const previous = useRef(useLocation().state?.selections);
  const [load, setLoad] = useState({ attempt: 0, data: null, error: null });
  const [selections, setSelections] = useState({});
  // 회원 정보를 읽기 전에는 이 브라우저에 남긴 값으로 시작하고, 남긴 값이 없으면 켠다.
  const [help, setHelp] = useState(readTermsEnabled);
  const helpChanged = useRef(false);
  const saveHelp = useRef(null);
  saveHelp.current ??= termsSaver(saveTermsSetting);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);
  const mounted = useRef(false);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  // 회원 정보에 저장된 값이 기준이다. 읽지 못하면 위의 값을 그대로 쓰고 화면은 막지 않는다.
  useEffect(() => {
    let ignored = false;
    fetchTermsSetting().then(
      enabled => {
        // 읽는 동안 사용자가 토글을 바꿨으면 그 값이 더 새롭다.
        if (ignored || helpChanged.current) return;
        setHelp(enabled);
        writeTermsEnabled(enabled);
      },
      () => {},
    );
    return () => { ignored = true; };
  }, []);

  useEffect(() => {
    let ignored = false;
    Promise.all([fetchStyleTags(), fetchSuggestedTags()]).then(
      ([categories, summary]) => {
        if (ignored) return;
        setSelections(restoredSelections(categories, previous.current)
          ?? initialSelections(categories, summary.suggested));
        setLoad(previous => ({ ...previous, data: { categories, feedbackCount: summary.feedbackCount }, error: null }));
      },
      error => { if (!ignored) setLoad(previous => ({ ...previous, data: null, error })); },
    );
    return () => { ignored = true; };
  }, [load.attempt]);

  const save = useRef(null);
  save.current ??= singleFlight(async (tagIds, picked) => {
    setSaving(true);
    setNotice(null);
    let designId;
    try {
      designId = await saveBaseDesign(tagIds);
    } catch (error) {
      setNotice({ error });
      return;
    } finally {
      setSaving(false);
    }
    // 요청 키를 여기서 정해 넘기면, 다음 화면을 새로 고쳐도 이미지를 한 번만 만든다.
    if (mounted.current) navigate(NEXT_PATH, { state: { designId, requestKey: newRequestKey(), selections: picked } });
  });

  const categories = load.data?.categories;

  function toggleHelp(enabled) {
    helpChanged.current = true;
    setHelp(enabled);
    writeTermsEnabled(enabled);
    saveHelp.current(enabled);
  }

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
    save.current(tagIds, selections);
  }

  const descriptions = categories ? selectedDescriptions(categories, selections) : [];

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
          <p>
            {load.data.feedbackCount > 0
              ? '탐색 결과로 미리 골랐어요. 피팅 기록과 같은 선택지예요'
              : '아직 탐색한 결과가 없어요. 마음에 드는 것을 직접 골라 주세요'}
          </p>
          <label className="terms">
            용어 설명 보기
            <input type="checkbox" role="switch" checked={help} onChange={event => toggleHelp(event.target.checked)} />
          </label>
          {help && (
            <div className="guide">
              {descriptions.length > 0
                ? descriptions.map(tag => <p key={tag.tagId}><strong>{tag.label}</strong> {tag.description}</p>)
                : <p>{selectedTagIds(categories, selections).length > 0
                  ? '고른 용어의 설명을 준비하고 있어요.'
                  : '용어를 고르면 설명을 보여 드려요.'}</p>}
            </div>
          )}
          {categories.map(category => (
            <fieldset key={category.categoryCode} disabled={saving}>
              <legend>{category.label}</legend>
              <div className="choices">
                {[...category.tags, { tagId: null, label: UNKNOWN }].map(tag => (
                  <label key={tag.tagId ?? UNKNOWN}>
                    <input type="radio" name={category.categoryCode}
                      checked={(selections[category.categoryCode] ?? null) === tag.tagId}
                      onChange={() => select(category.categoryCode, tag.tagId)} />
                    <span>{tag.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ))}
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
