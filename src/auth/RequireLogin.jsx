import { Navigate } from 'react-router';
import { readAccessToken } from './api.js';

/** 토큰이 없으면 첫 화면으로 보낸다. 만료 여부는 백엔드가 확인한다. */
export default function RequireLogin({ children }) {
  return readAccessToken() ? children : <Navigate to="/" replace />;
}
