// 임시 저장에 실패한 초안. 탭을 옮겨 화면이 사라져도 최신 입력이 남게 메모리에 둔다.
// 저장에 성공하면 바로 지우므로, 평소에는 sessionStorage만 쓴다. 새로고침하면 사라진다.
const held = new Map();

export const holdDraft = (key, draft) => { held.set(key, draft); };
export const heldDraft = key => held.get(key);
export const releaseDraft = key => { held.delete(key); };
