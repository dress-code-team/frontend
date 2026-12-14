import { Link } from 'react-router';
import './nav.css';

// 아이콘은 컬러 프로토타입의 하단 탭에서 가져왔다.
export const TABS = [
  { id: 'home', label: '홈', path: '/home', icon: 'M3 11l9-8 9 8v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z' },
  { id: 'fitting', label: '기록', path: '/fittings/new', icon: 'M12 20S3 14.5 3 8.5A4.5 4.5 0 0 1 12 6a4.5 4.5 0 0 1 9 2.5C21 14.5 12 20 12 20z' },
  { id: 'report', label: '취향 분석', path: '/report', icon: 'M4 20V10M10 20V4M16 20v-8M22 20H2' },
  { id: 'my', label: '마이', path: '/my', icon: 'M20 21a8 8 0 0 0-16 0M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8' },
];

/**
 * 하단 탭. current는 강조할 탭의 id로, 화면마다 정해 넘긴다(드레스 상세는 home).
 * disabled면 저장 중처럼 화면을 벗어나면 안 되는 동안 링크를 없앤다.
 */
export default function TabBar({ current, disabled = false }) {
  return (
    <nav className="tabbar" aria-label="주요 화면">
      {TABS.map(tab => {
        const Item = disabled ? 'span' : Link;
        return (
          <Item key={tab.id} {...(disabled ? { 'aria-disabled': true } : { to: tab.path })}
            aria-current={tab.id === current ? 'page' : undefined}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d={tab.icon} /></svg>
            {tab.label}
          </Item>
        );
      })}
    </nav>
  );
}
