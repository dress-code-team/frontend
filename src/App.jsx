import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router';
import Home from './home/Home.jsx';
import Report from './report/Report.jsx';
import RecordPage from './fitting/RecordPage.jsx';
import BaseDesign from './taste/BaseDesign.jsx';
import GoogleCallback from './auth/GoogleCallback.jsx';
import { readAccessToken } from './auth/api.js';
import { CALLBACK_PATH } from './auth/google.js';
import loginBride from './assets/login-bride.webp';
import LoginButton from './auth/LoginButton.jsx';
import RequireLogin from './auth/RequireLogin.jsx';
import FittingFlow from './fitting/FittingFlow.jsx';
import MyPage, { WITHDRAW_PATH } from './member/MyPage.jsx';
import Withdraw from './member/Withdraw.jsx';
import WeddingHall, { EDIT_PATH as HALL_EDIT_PATH, NEXT_PATH as BASE_PATH } from './hall/WeddingHall.jsx';
import TabBar from './nav/TabBar.jsx';
import TasteConfirm, { NEXT_PATH as HALL_PATH } from './taste/TasteConfirm.jsx';
import TasteExplore, { NEXT_PATH as CONFIRM_PATH } from './taste/TasteExplore.jsx';
import TasteIntro from './taste/TasteIntro.jsx';
import { INTRO_PATH } from './taste/intro.js';

function GoogleLogo() {
  return <svg viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>;
}

// 반짝임의 가로·세로 위치(%), 크기(px), 시작 시각(초)
const SPARKLES = [[68, 11, 28, 0], [25, 21, 20, 0.7], [90, 4, 22, 1.4], [64, 22, 18, 2.1], [10, 7, 24, 2.8], [23, 37, 16, 3.5]];

// context/design/screens/01-login.png 배치. 상단 그림은 AI로 만든 장식이며 실존 인물이 아니다.
function Login() {
  const relogin = useLocation().state?.relogin;
  // 로그인한 채로 첫 주소에 오면 로그아웃된 것처럼 보이지 않게 홈으로 보낸다.
  // 다시 로그인하라고 보낸 경우(relogin)는 토큰이 남아 있어도 로그인 화면을 보여 준다.
  if (!relogin && readAccessToken()) return <Navigate to="/home" replace />;
  return (
    <div className="login">
      <div className="login-image"><img src={loginBride} alt="" fetchPriority="high" />
        {SPARKLES.map(([left, top, size, delay]) => <svg key={delay} viewBox="0 0 24 24" aria-hidden="true"
          style={{ left: left + '%', top: top + '%', width: size, animationDelay: delay + 's' }}>
          <path d="M12 0c1 8 4 11 12 12-8 1-11 4-12 12-1-8-4-11-12-12 8-1 11-4 12-12z" />
        </svg>)}
      </div>
      <div className="login-intro">
        <h1>드레스코드</h1>
        <p>웨딩 드레스 투어,<br />내 취향대로 기록하고 찾아요</p>
      </div>
      {relogin && <p role="status">다시 로그인해 주세요.</p>}
      <LoginButton><GoogleLogo />Google로 계속하기</LoginButton>
      <small>Google 계정으로만 로그인할 수 있어요</small>
    </div>
  );
}

const withTabs = (current, screen) => <>{screen}<TabBar current={current} /></>;

export default function App() {
  return (
    <main>
      <Routes>
        <Route path="/" element={<Login />} />
        <Route path={INTRO_PATH} element={<RequireLogin><TasteIntro /></RequireLogin>} />
        <Route path="/taste" element={<RequireLogin><TasteExplore /></RequireLogin>} />
        <Route path={CONFIRM_PATH} element={<RequireLogin><TasteConfirm /></RequireLogin>} />
        <Route path={HALL_PATH} element={<RequireLogin><WeddingHall key="start" /></RequireLogin>} />
        <Route path={HALL_EDIT_PATH} element={<RequireLogin><WeddingHall key="edit" editing /></RequireLogin>} />
        <Route path={BASE_PATH} element={<RequireLogin><BaseDesign /></RequireLogin>} />
        <Route element={<RequireLogin><Outlet /></RequireLogin>}>
          <Route path="/home" element={withTabs('home', <Home />)} />
          <Route path="/fittings/:fittingId" element={withTabs('home', <RecordPage />)} />
          <Route path="/report" element={withTabs('report', <Report />)} />
          <Route path="/my" element={withTabs('my', <MyPage />)} />
        </Route>
        <Route path={WITHDRAW_PATH} element={<RequireLogin><Withdraw /></RequireLogin>} />
        <Route path="/fittings/new/*" element={<RequireLogin><FittingFlow /></RequireLogin>} />
        <Route path={CALLBACK_PATH} element={<GoogleCallback />} />
        <Route path="*" element={<><h1>페이지를 찾을 수 없습니다</h1><Link to="/">홈으로</Link></>} />
      </Routes>
    </main>
  );
}
