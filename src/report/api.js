import { apiFetch } from '../auth/api.js';
import { TOKEN_KEY } from '../auth/google.js';
import { ApiError, request } from '../taste/api.js';
import { waitForJob } from '../taste/base.js';

const positive = n => Number.isSafeInteger(n) && n > 0;
const text = s => typeof s === 'string' && s.trim().length > 0;
const tags = list => Array.isArray(list) && list.every(text);
const valid = result => tags(result?.likedTags) && tags(result.dislikedTags)
  && Array.isArray(result.translations) && result.translations.every(p => text(p?.original) && text(p.term))
  && text(result.requestSentence);

function parseReport(data) {
  if (positive(data?.reportId) && positive(data.recordCount)) {
    if (data.status === 'SUCCEEDED' && valid(data.result)) return data;
    if (['PENDING', 'RUNNING', 'FAILED'].includes(data.status) && data.result === null) return data;
  }
  throw new ApiError(200);
}

export async function loadLatest(signal, deps) {
  const data = await request('/taste-reports/latest', { signal }, deps);
  if (data === null) return null;
  if (data?.status !== 'SUCCEEDED') throw new ApiError(200);
  return parseReport(data);
}

export function watchReport(id, signal, deps, options) {
  return waitForJob(id, {
    ...options, signal,
    async fetchJob(reportId, { signal }) {
      const data = await request(`/taste-reports/${reportId}`, { signal }, deps);
      if (data?.reportId !== reportId) throw new ApiError(200);
      return parseReport(data);
    },
  });
}

export const reportKeyFor = userId => 'taste-report:' + userId;

// 저장·수정 후 페이지를 옮겨도 같은 탭에서 분석을 이어 본다. 평가나 리포트 본문은 저장하지 않는다.
export function reportKey() {
  try {
    const session = JSON.parse(window.sessionStorage.getItem(TOKEN_KEY));
    if (session?.accessToken && positive(session.userId)) return reportKeyFor(session.userId);
  } catch { /* 저장소를 사용할 수 없으면 현재 화면에서만 조회한다. */ }
  return null;
}

export function pendingReport(key) {
  try {
    const id = key && Number(window.sessionStorage.getItem(key));
    if (positive(id)) return id;
  } catch { /* 저장소 접근 제한 */ }
  return null;
}

export function forgetReport(key, id) {
  try {
    if (key && pendingReport(key) === id) window.sessionStorage.removeItem(key);
  } catch { /* 조회 결과는 그대로 보여준다. */ }
}

export const acceptedEvent = 'taste-report-accepted';

export async function startReport(send = apiFetch) {
  const key = reportKey();
  const response = await send('/taste-reports', { method: 'POST', signal: AbortSignal.timeout(5000) });
  const body = await response.json().catch(() => null);
  const id = body?.data?.reportId;
  if (response.status !== 202 || !body?.success || !positive(id) || body.data.status !== 'PENDING') {
    throw new ApiError(response.status, body?.code);
  }
  if (key && key === reportKey()) {
    try { window.sessionStorage.setItem(key, String(id)); } catch { /* 현재 화면에서 조회 가능 */ }
    window.dispatchEvent(new CustomEvent(acceptedEvent, { detail: { key, id } }));
  }
  return id;
}
