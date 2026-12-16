import { useState } from 'react';
import { useNavigate } from 'react-router';
import { withdraw } from './api.js';
import { LOGIN_PATH } from './MyPage.jsx';
import '../taste/taste.css';
import './member.css';

/**
 * 탈퇴를 요청하고 결과에 따라 이동한다. 'done'과 'login'은 로그인 화면으로 보내고,
 * 'login'이면 다시 로그인하라는 안내를 함께 넘긴다. 실패하면 이동하지 않고 알린다.
 */
export async function leaveWithdraw(navigate, onFailed, run = withdraw) {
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
  navigate(LOGIN_PATH, { replace: true, ...(result === 'login' && { state: { relogin: true } }) });
  return true;
}

// context/design/screens/12-withdraw.png 배치.
export default function Withdraw() {
  const navigate = useNavigate();
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const back = () => navigate('/my');

  // 요청 중에 화면을 벗어나도 끝까지 처리해야 하므로 언마운트를 따지지 않는다. 중복 요청은 withdraw가 막는다.
  async function submit(event) {
    event.preventDefault();
    if (!confirmed || busy) return;
    setBusy(true);
    setFailed(false);
    await leaveWithdraw(navigate, () => {
      setFailed(true);
      setBusy(false);
    });
  }

  return (
    <section className="taste withdraw" aria-busy={busy}>
      <header>
        <button type="button" onClick={back} disabled={busy} aria-label="마이페이지로 돌아가기">‹</button>
        <span>회원 탈퇴</span>
      </header>
      <h1>정말 탈퇴하시겠어요?</h1>
      <p>탈퇴하면 아래 내용이 사라져요</p>
      <ul>
        <li>기록한 드레스와 별점, 평가 글이 모두 삭제돼요</li>
        <li>만든 이미지와 첨부한 사진이 삭제돼요</li>
        <li>취향 기본 시안과 취향 분석이 삭제돼요</li>
        <li>삭제한 내용은 되돌릴 수 없어요</li>
      </ul>
      <form onSubmit={submit}>
        <label>
          <input type="checkbox" checked={confirmed} disabled={busy}
            onChange={event => setConfirmed(event.target.checked)} />
          위 내용을 확인했어요
        </label>
        <div className="bottom">
          {failed && <div className="problem" role="alert"><p>탈퇴하지 못했어요. 다시 시도해 주세요.</p></div>}
          {busy && <p role="status">탈퇴하는 중이에요.</p>}
          <button type="submit" disabled={!confirmed || busy}>탈퇴하기</button>
          <button type="button" className="cancel" onClick={back} disabled={busy}>취소</button>
        </div>
      </form>
    </section>
  );
}
