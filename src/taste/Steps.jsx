/**
 * 시작 흐름(취향 확인 → 웨딩홀 → 기본 시안)에서 지금 어디쯤인지 보여 주는 막대.
 * 채운 정도는 와이어프레임(03-tags, 04-hall, 05-base)의 값을 따른다.
 */
export const STEP_PERCENT = { confirm: 33, hall: 50, base: 83 };

export default function Steps({ step }) {
  const percent = STEP_PERCENT[step];
  return (
    <div className="steps" role="progressbar" aria-label="시작 단계 진행"
      aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}
