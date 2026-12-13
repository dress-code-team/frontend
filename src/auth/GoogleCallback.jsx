import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { completeGoogleLogin, startPath } from './google.js';
import LoginButton from './LoginButton.jsx';

export default function GoogleCallback() {
  const navigate = useNavigate();
  const started = useRef(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // 인증 코드와 state는 한 번만 쓸 수 있다.
    if (started.current) return;
    started.current = true;
    completeGoogleLogin({
      search: window.location.search,
      origin: window.location.origin,
      getStorage: () => window.sessionStorage,
      fetch: window.fetch.bind(window),
    }).then(
      (login) => navigate(startPath(login), { replace: true, state: { login } }),
      (failure) => setError(failure.message),
    );
  }, [navigate]);

  if (!error) return <p role="status">로그인하는 중입니다.</p>;
  return (
    <>
      <p role="alert">{error}</p>
      <LoginButton>다시 로그인</LoginButton>
      <p><Link to="/">홈으로</Link></p>
    </>
  );
}
