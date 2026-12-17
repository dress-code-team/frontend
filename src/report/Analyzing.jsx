import { useEffect, useState } from 'react';
import { makingMessage, waitedLabel, waitedSeconds } from '../making/progress.js';
import '../making/making.css';

// 분석은 보통 몇 초면 끝나 이미지 생성보다 문구를 빨리 바꾼다. 실제 단계가 아니라 기다린 시간에 맞춘 안내다.
export const ANALYZING_STEPS = [
  [0, '남긴 기록을 살펴보고 있어요'],
  [3, '좋았던 점과 아쉬웠던 점을 찾고 있어요'],
  [10, '다음 샵에서 할 말을 정리하고 있어요'],
  [25, '조금만 더 기다려 주세요'],
];

// 접수 번호가 나오기 전에는 0초로 두고, 번호가 나오면 다른 화면에 다녀와도 시간이 이어지게 한다.
const waited = reportId => (reportId ? waitedSeconds(`report-${reportId}`) : 0);

/** 취향을 분석하는 동안 기록을 훑어보는 움직이는 안내. */
export default function Analyzing({ reportId, previous }) {
  const [seconds, setSeconds] = useState(() => waited(reportId));

  useEffect(() => {
    const update = () => setSeconds(waited(reportId));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [reportId]);

  return (
    <div className="making-notice analyzing">
      <svg viewBox="0 0 200 150" aria-hidden="true">
        <rect className="note" x="38" y="10" width="112" height="130" rx="14" />
        {[38, 70, 102].map((y, index) => (
          <g key={y} className="entry" style={{ animationDelay: `${index * 0.8}s` }}>
            <path className="heart" d={`M62 ${y + 8} l-8 -8 a5 5 0 0 1 8 -6 a5 5 0 0 1 8 6 z`} />
            <path className="line" d={`M82 ${y - 3} H132 M82 ${y + 6} H${116 - index * 6}`} />
          </g>
        ))}
        <g className="lens">
          <circle cx="132" cy="46" r="20" />
          <path d="M147 61 L162 76" />
        </g>
      </svg>
      <p role="status">{makingMessage(seconds, ANALYZING_STEPS)}</p>
      {/* 매초 바뀌므로 화면 낭독기가 계속 읽지 않게 문구와 나눠 둔다. */}
      <small aria-hidden="true">기다린 시간 {waitedLabel(seconds)}</small>
      {previous && <small>아래는 이전에 완료한 결과예요.</small>}
    </div>
  );
}
