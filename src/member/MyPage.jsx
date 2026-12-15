import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router';
import { EDIT_PATH as HALL_EDIT_PATH } from '../hall/WeddingHall.jsx';
import { TABS } from '../nav/TabBar.jsx';
import { saveTermsSetting, singleFlight } from '../taste/api.js';
import Problem from '../taste/Problem.jsx';
import { BACK_PATH as EXPLORE_PATH } from '../taste/TasteConfirm.jsx';
import { readTermsEnabled, writeTermsEnabled } from '../taste/terms.js';
import { fetchMe, invalidNickname, saveNickname } from './api.js';
import '../taste/taste.css';
import './member.css';

const PROFILE_ICON = TABS.find(tab => tab.id === 'my').icon;

// context/design/screens/11-my.png 배치.
export default function MyPage() {
  const [load, setLoad] = useState({ attempt: 0, ready: false, error: null });
  const [nickname, setNickname] = useState(null);
  const [help, setHelp] = useState(readTermsEnabled);
  // 입력란이 닫혀 있으면 null.
  const [draft, setDraft] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [nameNotice, setNameNotice] = useState(null);
  const [savingHelp, setSavingHelp] = useState(false);
  const [helpError, setHelpError] = useState(null);

  useEffect(() => {
    let ignored = false;
    fetchMe().then(
      me => {
        if (ignored) return;
        setNickname(me.nickname);
        setHelp(me.terminologyEnabled);
        writeTermsEnabled(me.terminologyEnabled);
        setLoad(previous => ({ ...previous, ready: true, error: null }));
      },
      error => { if (!ignored) setLoad(previous => ({ ...previous, error })); },
    );
    return () => { ignored = true; };
  }, [load.attempt]);

  const submitName = useRef(null);
  submitName.current ??= singleFlight(async input => {
    setSavingName(true);
    setNameNotice(null);
    try {
      setNickname(await saveNickname(input));
      setDraft(null);
    } catch (error) {
      setNameNotice({ error });
    } finally {
      setSavingName(false);
    }
  });

  function submit(event) {
    event.preventDefault();
    const invalid = invalidNickname(draft);
    if (invalid) {
      setNameNotice({ invalid });
      return;
    }
    submitName.current(draft);
  }

  function toggleName() {
    setDraft(draft === null ? nickname : null);
    setNameNotice(null);
  }

  // 저장하는 동안 토글을 잠가 요청이 겹치지 않게 하고, 실패하면 이전 값으로 되돌린다.
  async function toggleHelp(enabled) {
    setHelp(enabled);
    setSavingHelp(true);
    setHelpError(null);
    try {
      await saveTermsSetting(enabled);
      writeTermsEnabled(enabled);
    } catch (error) {
      setHelp(!enabled);
      setHelpError(error);
    } finally {
      setSavingHelp(false);
    }
  }

  return (
    <section className="taste my">
      <header><h1>마이페이지</h1></header>
      <div className="profile">
        <span aria-hidden="true"><svg viewBox="0 0 24 24"><path d={PROFILE_ICON} /></svg></span>
        {nickname !== null && <strong>{nickname}님</strong>}
        {!load.ready && !load.error && <p role="status">내 정보를 불러오는 중이에요.</p>}
      </div>
      {load.error && (
        <Problem error={load.error}
          onRetry={() => setLoad(previous => ({ attempt: previous.attempt + 1, ready: false, error: null }))}>
          내 정보를 불러오지 못했어요.
        </Problem>
      )}

      <h2>내 정보</h2>
      <button type="button" className="row" onClick={toggleName} disabled={!load.ready || savingName}
        aria-expanded={draft !== null}>
        닉네임 변경
      </button>
      {draft !== null && (
        <form onSubmit={submit} noValidate>
          <label htmlFor="nickname">새 닉네임 (1~20자)</label>
          <input id="nickname" type="text" value={draft} disabled={savingName} autoFocus
            onChange={event => { setDraft(event.target.value); setNameNotice(null); }} />
          {nameNotice?.invalid && <div className="problem" role="alert"><p>{nameNotice.invalid}</p></div>}
          {nameNotice?.error && (
            <Problem error={nameNotice.error}>
              {nameNotice.error.code === 'COMMON400' ? '닉네임을 확인해 주세요.' : '저장하지 못했어요. 다시 시도해 주세요.'}
            </Problem>
          )}
          {savingName && <p role="status">저장하는 중이에요.</p>}
          <button type="submit" disabled={savingName}>저장하기</button>
        </form>
      )}

      <h2>내 취향</h2>
      <Link className="row" to={EXPLORE_PATH}>
        <span>취향 탐색 다시 하기<small>기본 시안이 새로 만들어져요</small></span>
      </Link>
      <Link className="row" to={HALL_EDIT_PATH}>웨딩홀 정보 수정</Link>

      <h2>설정</h2>
      <label className="row">
        <span>용어 설명 기본값<small>선택지마다 설명을 보여줘요</small></span>
        <input type="checkbox" role="switch" checked={help} disabled={!load.ready || savingHelp}
          onChange={event => toggleHelp(event.target.checked)} />
      </label>
      {helpError && <Problem error={helpError}>설정을 저장하지 못했어요. 다시 시도해 주세요.</Problem>}
    </section>
  );
}
