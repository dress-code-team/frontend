import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { EDIT_PATH as HALL_EDIT_PATH } from '../hall/WeddingHall.jsx';
import { TABS } from '../nav/TabBar.jsx';
import { saveTermsSetting, singleFlight } from '../taste/api.js';
import Problem from '../taste/Problem.jsx';
import { BACK_PATH as EXPLORE_PATH } from '../taste/TasteConfirm.jsx';
import { readTermsEnabled, writeTermsEnabled } from '../taste/terms.js';
import { fetchMe, invalidNickname, saveNickname, signOut } from './api.js';
import '../taste/taste.css';
import './member.css';

const PROFILE_ICON = TABS.find(tab => tab.id === 'my').icon;
// 로그아웃하면 이동하는 첫(로그인) 화면.
export const LOGIN_PATH = '/';
export const WITHDRAW_PATH = '/my/withdraw';

/**
 * 로그아웃을 끝내고 로그인 화면으로 보낸다. 서버가 거절해도 토큰은 지우므로(signOut) 'done'이면
 * 늘 이동한다. 저장소를 지우지 못하는 등 끝났는지 알 수 없을 때만 실패를 알리고 이동하지 않는다.
 */
export async function leaveAccount(navigate, onFailed, run = signOut) {
  let result;
  try {
    result = await run();
  } catch {
    result = 'failed';
  }
  if (result === 'failed') {
    onFailed();
    return false;
  }
  navigate(LOGIN_PATH, { replace: true });
  return true;
}

/**
 * 회원 정보를 읽은 값이 용어 설명 설정을 정한다. 다만 요청한 뒤 사용자가 값을 바꿨거나(바꾸면 곧 저장한다)
 * 저장 중이라면 그 값이 더 새로우므로 늦게 온 응답으로 덮어쓰지 않는다. 반영했으면 true.
 */
export function adoptServerHelp(touched, enabled, apply) {
  if (touched) return false;
  apply(enabled);
  return true;
}

// context/design/screens/11-my.png 배치.
export default function MyPage() {
  const navigate = useNavigate();
  const [load, setLoad] = useState({ attempt: 0, ready: false, error: null });
  const [nickname, setNickname] = useState(null);
  const [help, setHelp] = useState(readTermsEnabled);
  // 입력란이 닫혀 있으면 null.
  const [draft, setDraft] = useState(null);
  const [savingName, setSavingName] = useState(false);
  const [nameNotice, setNameNotice] = useState(null);
  const [savingHelp, setSavingHelp] = useState(false);
  const [helpError, setHelpError] = useState(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutFailed, setSignOutFailed] = useState(false);
  // 사용자가 용어 설명 스위치를 한 번이라도 바꿨는지. 스위치는 회원 정보를 읽기 전에는 잠겨 있어 평소에는 false다.
  const helpTouched = useRef(false);

  useEffect(() => {
    let ignored = false;
    fetchMe().then(
      me => {
        if (ignored) return;
        setNickname(me.nickname);
        adoptServerHelp(helpTouched.current, me.terminologyEnabled, enabled => {
          setHelp(enabled);
          writeTermsEnabled(enabled);
        });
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

  // 로그아웃은 요청 중에 다른 탭으로 옮겨 이 화면이 사라져도 끝까지 가야 하므로 언마운트를 따지지 않는다.
  const leave = useRef(null);
  leave.current ??= singleFlight(async () => {
    setSigningOut(true);
    setSignOutFailed(false);
    await leaveAccount(navigate, () => {
      setSignOutFailed(true);
      setSigningOut(false);
    });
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
    helpTouched.current = true;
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

      <h2>계정</h2>
      <button type="button" className="row" onClick={() => leave.current()} disabled={signingOut}>
        로그아웃
      </button>
      <Link className="row" to={WITHDRAW_PATH}>회원 탈퇴</Link>
      {signingOut && <p role="status">로그아웃하는 중이에요.</p>}
      {signOutFailed && (
        <div className="problem" role="alert"><p>로그아웃하지 못했어요. 다시 시도해 주세요.</p></div>
      )}
    </section>
  );
}
