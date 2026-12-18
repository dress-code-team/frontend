import { Link } from 'react-router';

/** 실패 안내. 로그인이 풀렸으면 로그인 화면으로, 그 밖에는 다시 시도하게 한다. */
export default function Problem({ error, children, onRetry }) {
  if (error.status === 401) {
    return (
      <div className="problem" role="alert">
        <p>로그인이 만료됐어요. 다시 로그인해 주세요.</p>
        <Link to="/" state={{ relogin: true }}>로그인 화면으로</Link>
      </div>
    );
  }
  return (
    <div className="problem" role="alert">
      <p>{error.status === 0 ? '서버에 연결할 수 없어요. 연결을 확인해 주세요.' : children}</p>
      {onRetry && <button type="button" onClick={onRetry}>다시 시도</button>}
    </div>
  );
}
