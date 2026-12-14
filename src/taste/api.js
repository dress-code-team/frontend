import { apiFetch } from '../auth/api.js';

/** 백엔드가 돌려준 실패. status가 0이면 서버에 닿지 못한 것이다. */
export class ApiError extends Error {
  constructor(status, code) {
    super(code || `HTTP ${status}`);
    this.status = status;
    this.code = code;
  }
}

/** 공통 응답 형식에서 data만 꺼낸다. 실패하면 ApiError를 던진다. */
async function request(path, options, deps) {
  let response;
  try {
    response = await apiFetch(path, options, deps);
  } catch {
    throw new ApiError(0, null);
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) throw new ApiError(response.status, body?.code ?? null);
  return body.data;
}

/** 취향 탐색에 보여 줄 기본 이미지. 화면에 쓸 수 없는 항목은 빼고, 남는 것이 없으면 실패로 알린다. */
export async function fetchCuratedDesigns(deps) {
  const data = await request('/designs/curated', {}, deps);
  if (!Array.isArray(data?.designs)) throw new ApiError(200, null);
  const designs = data.designs
    .filter(design => Number.isSafeInteger(design?.designId)
      && typeof design.imageUrl === 'string' && design.imageUrl.trim() !== '')
    .map(design => ({
      designId: design.designId,
      imageUrl: design.imageUrl,
      labels: (Array.isArray(design.tags) ? design.tags : [])
        .map(tag => tag?.label)
        .filter(label => typeof label === 'string'),
    }));
  if (designs.length === 0) throw new ApiError(200, null);
  return designs;
}

/** 같은 이미지에 다시 보내면 백엔드가 덮어쓴다. */
export function saveFeedback(designId, preference, deps) {
  return request('/feedbacks', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ designId, preference }),
  }, deps);
}

/** 진행 중인 호출이 끝나기 전에 다시 부르면 무시한다. 버튼을 빠르게 두 번 눌러도 한 번만 보낸다. */
export function singleFlight(task) {
  let running = false;
  return async (...args) => {
    if (running) return undefined;
    running = true;
    try {
      return await task(...args);
    } finally {
      running = false;
    }
  };
}
