import { useState } from 'react';
import { startGoogleLogin } from './google.js';

export default function LoginButton({ children }) {
  const [error, setError] = useState('');

  function login() {
    setError('');
    try {
      startGoogleLogin();
    } catch (failure) {
      setError(failure.message);
    }
  }

  return (
    <>
      <button type="button" onClick={login}>{children}</button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
