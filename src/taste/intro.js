// 처음 가입한 회원이 취향 탐색 전에 보는 안내 화면의 대상과 "봤는지" 기록. 화면은 TasteIntro.jsx가 그린다.
export const INTRO_PATH = '/taste/intro';
export const introKey = userId => `taste-intro-v1:${userId}`;

const browserStorage = () => window.localStorage;

/** 이번 로그인에서 가입했고 아직 기본 시안이 없는 회원인지. 다시 하기 경로에는 로그인 값이 없다. */
export const isFirstTaste = login => login?.isNewUser === true && !login.hasBaseDesign;

/** 사용 가이드(guide/tour.js)처럼, 회원 번호가 없거나 저장소를 읽을 수 없으면 띄우지 않는다. */
export function shouldShowIntro({ userId, login }, getStorage = browserStorage) {
  if (!userId || !isFirstTaste(login)) return false;
  try {
    return getStorage().getItem(introKey(userId)) === null;
  } catch {
    return false;
  }
}

export function markIntroSeen(userId, getStorage = browserStorage) {
  if (!userId) return;
  try {
    getStorage().setItem(introKey(userId), 'seen');
  } catch {
    // 적지 못해도 탐색은 시작한다.
  }
}

/** 봤다고 적고 첫 장으로 간다. 뒤로 가기에 안내가 남지 않게 기록을 바꿔 넣는다. */
export function startExplore(userId, navigate, getStorage = browserStorage) {
  markIntroSeen(userId, getStorage);
  navigate('/taste', { replace: true });
}
