// 서버는 진행률을 알려 주지 않는다. 문구는 실제 단계가 아니라 기다린 시간에 맞춘 안내다.
const STEPS = [
  [0, '고른 스타일을 살펴보고 있어요'],
  [6, '드레스를 그리고 있어요'],
  [20, '꼼꼼히 그리느라 조금 걸려요'],
  [45, '조금만 더 기다려 주세요'],
];

/** 기다린 시간(초)에 보여 줄 문구. */
export function makingMessage(seconds, steps = STEPS) {
  return steps.findLast(([from]) => seconds >= from)?.[1] ?? steps[0][1];
}

/** 기다린 시간. 1분부터는 분을 함께 적는다. */
export function waitedLabel(seconds) {
  const minutes = Math.floor(seconds / 60);
  return minutes > 0 ? `${minutes}분 ${seconds % 60}초` : `${seconds}초`;
}

// 다른 화면에 다녀와도 시간이 이어지도록 요청마다 처음 본 시각을 둔다. 새로고침하면 다시 센다.
// 끝난 요청의 기록이 계속 쌓이지 않게 최근 것만 남긴다.
const KEPT = 20;
const starts = new Map();

/** 이 요청을 기다린 시간(초). */
export function waitedSeconds(requestKey, now = Date.now()) {
  if (!starts.has(requestKey)) {
    starts.set(requestKey, now);
    if (starts.size > KEPT) starts.delete(starts.keys().next().value);
  }
  return Math.max(0, Math.floor((now - starts.get(requestKey)) / 1000));
}
