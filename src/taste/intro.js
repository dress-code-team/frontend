// 기본 시안이 없는 회원이 로그인 직후 취향 탐색 전에 보는 안내 화면의 대상과 이동. 화면은 TasteIntro.jsx가 그린다.
export const INTRO_PATH = '/taste/intro';

/** 로그인 직후이고 기본 시안이 없는지. 직접 진입과 다시 하기 경로에는 로그인 값이 없다. */
export const shouldShowIntro = login => Boolean(login) && !login.hasBaseDesign;

/** 첫 장으로 간다. 뒤로 가기에 안내가 남지 않게 기록을 바꿔 넣는다. */
export function startExplore(navigate) {
  navigate('/taste', { replace: true });
}
