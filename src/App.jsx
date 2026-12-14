import { Link, Route, Routes, useLocation } from 'react-router';
import BaseDesign from './taste/BaseDesign.jsx';
import GoogleCallback from './auth/GoogleCallback.jsx';
import { CALLBACK_PATH } from './auth/google.js';
import LoginButton from './auth/LoginButton.jsx';
import RequireLogin from './auth/RequireLogin.jsx';
import FittingFlow from './fitting/FittingFlow.jsx';
import WeddingHall, { EDIT_PATH as HALL_EDIT_PATH, NEXT_PATH as BASE_PATH } from './hall/WeddingHall.jsx';
import TabBar from './nav/TabBar.jsx';
import TasteConfirm, { NEXT_PATH as HALL_PATH } from './taste/TasteConfirm.jsx';
import TasteExplore, { NEXT_PATH as CONFIRM_PATH } from './taste/TasteExplore.jsx';

// context/design/screens/01-login.png 배치. 상단 영역은 서비스 이미지가 들어갈 자리다.
function Login() {
  return (
    <div className="login">
      <div className="login-image" aria-hidden="true" />
      <div className="login-intro">
        <h1>드레스코드</h1>
        <p>웨딩 드레스 투어,<br />내 취향대로 기록하고 찾아요</p>
      </div>
      <LoginButton>Google로 계속하기</LoginButton>
      <small>Google 계정으로만 로그인할 수 있어요</small>
    </div>
  );
}

// 화면이 만들어지기 전까지 로그인 후 도착 위치만 잡아 둔다.
function Placeholder({ title }) {
  const { login, fittingSaved, cleanupFailed } = useLocation().state ?? {};
  return (
    <>
      <h1>{title}</h1>
      {fittingSaved && <p role="status">드레스 기록을 저장했어요.</p>}
      {cleanupFailed && <p role="alert">임시 초안이 남아 있을 수 있어요. 같은 기록을 다시 저장하지 않도록 확인해 주세요.</p>}
      {login && <p role="status">{login.nickname}님, {login.isNewUser ? '가입을 환영합니다.' : '다시 오셨네요.'}</p>}
      <p>화면을 준비하고 있습니다.</p>
      <Link to="/fittings/new">드레스 기록하기</Link>
    </>
  );
}

// 하단 탭으로는 갈 수 있지만 본문이 아직 없는 화면.
function ComingSoon({ title }) {
  return (
    <>
      <h1>{title}</h1>
      <p>준비 중이에요.</p>
    </>
  );
}

const withTabs = (current, screen) => <RequireLogin>{screen}<TabBar current={current} /></RequireLogin>;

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
        <Route path="/home" element={withTabs('home', <Placeholder title="홈" />)} />
        <Route path="/report" element={withTabs('report', <ComingSoon title="취향 분석" />)} />
        <Route path="/my" element={withTabs('my', <ComingSoon title="마이" />)} />
        <Route path="/fittings/new/*" element={<RequireLogin><FittingFlow /></RequireLogin>} />
        <Route path={CALLBACK_PATH} element={<GoogleCallback />} />
        <Route path="*" element={<><h1>페이지를 찾을 수 없습니다</h1><Link to="/">홈으로</Link></>} />
      </Routes>
    </main>
  );
}
