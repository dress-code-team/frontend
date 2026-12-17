// 첫 사용 말풍선 가이드의 상태와 "봤는지" 기록. 화면은 Tour.jsx가 그린다.
export const tourKey = userId => `guide-tour-v1:${userId}`;

/** 마이페이지의 "사용 가이드 다시 보기"가 홈에 넘기는 값. */
export const REPLAY_STATE = { replayGuide: true };

export const TOUR_STEPS = [
  { tab: 'home', text: '내 취향으로 만든 기본 시안과 드레스 순위를 여기서 볼 수 있어요' },
  { tab: 'fitting', text: '입어본 드레스를 선택지로 간단히 기록해요' },
  { tab: 'report', text: '기록이 쌓이면 취향 리포트와 샵에서 말할 문장이 나와요' },
  { tab: 'my', text: '내 정보와 설정은 여기에 있어요. 이 안내는 마이페이지에서 다시 볼 수 있어요' },
];

/** 다음 단계의 번호. 마지막 단계였으면 null. */
export const nextStep = index => (index + 1 < TOUR_STEPS.length ? index + 1 : null);

const browserStorage = () => window.localStorage;

/**
 * 가이드를 띄울지 정한다. 다시 보기를 눌렀으면 늘 띄운다. 그 밖에는 이 회원이 아직 안 봤을 때만이고,
 * 회원 번호가 없거나 저장소를 읽을 수 없으면 올 때마다 뜨지 않도록 띄우지 않는다.
 */
export function shouldShowTour({ userId, replay }, getStorage = browserStorage) {
  if (replay) return true;
  if (!userId) return false;
  try {
    return getStorage().getItem(tourKey(userId)) === null;
  } catch {
    return false;
  }
}

/** 건너뛰었든 끝까지 봤든 본 것으로 적는다. */
export function markTourSeen(userId, getStorage = browserStorage) {
  if (!userId) return;
  try {
    getStorage().setItem(tourKey(userId), 'seen');
  } catch {
    // 적지 못하면 다음에 한 번 더 보여 줄 뿐이다.
  }
}

const EDGE = 12;

/**
 * 말풍선을 탭 위에 놓는 값(px). 말풍선은 탭바 폭 안에 두고, 화살표는 탭 가운데를 가리킨다.
 * tab과 bar는 getBoundingClientRect 값, viewportHeight는 창 높이다.
 */
export function bubblePlacement(tab, bar, viewportHeight) {
  const width = Math.min(280, bar.width - EDGE * 2);
  const center = tab.left + tab.width / 2;
  const left = Math.min(Math.max(center - width / 2, bar.left + EDGE), bar.right - EDGE - width);
  return { left, width, bottom: viewportHeight - bar.top + EDGE, arrow: center - left };
}
