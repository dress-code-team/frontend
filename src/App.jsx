import { Link, Route, Routes } from 'react-router';

export default function App() {
  return (
    <main>
      <Routes>
        <Route path="/" element={<><h1>드레스코드</h1><p>웨딩 투어 기록과 드레스 취향을 모아 보는 공간입니다.</p></>} />
        <Route path="*" element={<><h1>페이지를 찾을 수 없습니다</h1><Link to="/">홈으로</Link></>} />
      </Routes>
    </main>
  );
}
