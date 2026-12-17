import { Link, Outlet, Route, Routes, useLocation } from 'react-router';
import Home from './home/Home.jsx';
import Report from './report/Report.jsx';
import RecordPage from './fitting/RecordPage.jsx';
import BaseDesign from './taste/BaseDesign.jsx';
import GoogleCallback from './auth/GoogleCallback.jsx';
import { CALLBACK_PATH } from './auth/google.js';
import loginDresses from './assets/login-dresses.webp';
import LoginButton from './auth/LoginButton.jsx';
import RequireLogin from './auth/RequireLogin.jsx';
import FittingFlow from './fitting/FittingFlow.jsx';
import MyPage, { WITHDRAW_PATH } from './member/MyPage.jsx';
import Withdraw from './member/Withdraw.jsx';
import WeddingHall, { EDIT_PATH as HALL_EDIT_PATH, NEXT_PATH as BASE_PATH } from './hall/WeddingHall.jsx';
import TabBar from './nav/TabBar.jsx';
import TasteConfirm, { NEXT_PATH as HALL_PATH } from './taste/TasteConfirm.jsx';
import TasteExplore, { NEXT_PATH as CONFIRM_PATH } from './taste/TasteExplore.jsx';

// 반짝임의 가로·세로 위치(%), 크기(px), 시작 시각(초)
const SPARKLES = [[62, 25, 28, 0], [30, 32, 20, 0.7], [90, 4, 22, 1.4], [70, 44, 18, 2.1], [34, 15, 24, 2.8], [67, 5, 16, 3.5]];

// context/design/screens/01-login.png 배치. 상단 그림은 서비스 기본 이미지의 드레스 세 벌을 그림체로 다시 칠한 장식이다.
function Login() {
  const relogin = useLocation().state?.relogin;
  return (
    <div className="login">
      <div className="login-image"><img src={loginDresses} alt="" fetchPriority="high" />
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
      <LoginButton>Google로 계속하기</LoginButton>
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
