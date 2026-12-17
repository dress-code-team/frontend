import { useEffect, useId, useState } from 'react';
import { makingMessage, waitedLabel, waitedSeconds } from './progress.js';
import './making.css';

const DRESS = 'M74 38 C80 50 90 55 100 55 C110 55 120 50 126 38 L133 42 C133 66 127 84 122 100 '
  + 'C136 144 160 192 178 246 C154 260 128 264 100 264 C72 264 46 260 22 246 C40 192 64 144 78 100 C73 84 67 66 67 42 Z';

/** 이미지를 만드는 동안 보여 주는 움직이는 안내. 같은 requestKey면 다른 화면에 다녀와도 기다린 시간이 이어진다. */
export default function Making({ requestKey }) {
  const id = useId();
  const clip = `${id}-dress`;
  const light = `${id}-light`;
  const [seconds, setSeconds] = useState(() => waitedSeconds(requestKey));

  useEffect(() => {
    const update = () => setSeconds(waitedSeconds(requestKey));
    update();
    const timer = setInterval(update, 1000);
    return () => clearInterval(timer);
  }, [requestKey]);

  return (
    <div className="making-notice">
      <svg viewBox="0 0 200 280" aria-hidden="true">
        <clipPath id={clip}><path d={DRESS} /></clipPath>
        <linearGradient id={light}>
          <stop offset="0" stopColor="#f3a9c4" stopOpacity="0" />
          <stop offset=".5" stopColor="#f3a9c4" />
          <stop offset="1" stopColor="#f3a9c4" stopOpacity="0" />
        </linearGradient>
        <path className="dress" d={DRESS} />
        <g clipPath={`url(#${clip})`}><rect className="sheen" x="-130" y="0" width="120" height="280" fill={`url(#${light})`} /></g>
        <path className="folds" d="M78 100 H122 M92 104 C88 150 78 205 66 256 M108 104 C112 150 122 205 134 256" />
        <path className="outline" d={DRESS} pathLength="1" />
      </svg>
      <p role="status">{makingMessage(seconds)}</p>
      {/* 매초 바뀌므로 화면 낭독기가 계속 읽지 않게 문구와 나눠 둔다. */}
      <small aria-hidden="true">기다린 시간 {waitedLabel(seconds)}</small>
    </div>
  );
}
