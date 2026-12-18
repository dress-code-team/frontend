import { apiFetch } from '../auth/api.js';
import { startReport } from '../report/api.js';
import { ApiError, fetchImageJob, requestImageJob } from '../taste/api.js';
import { newRequestKey, waitForJob } from '../taste/base.js';
import { limitText } from '../taste/confirm.js';
import { selectedTagIds } from './review.js';

const positive = id => Number.isSafeInteger(id) && id > 0;

export function restoreAttachments(saved) {
  const ids = Array.isArray(saved.photoMediaIds) ? saved.photoMediaIds.filter(positive) : [];
  const ref = saved.reference;
  const valid = positive(ref?.inputDesignId) && typeof ref.requestKey === 'string'
    && ref.requestKey.length > 0 && ref.requestKey.length <= 100;
  return {
    photoMediaIds: [...new Set(ids)],
    reference: valid ? {
      inputDesignId: ref.inputDesignId, requestKey: ref.requestKey,
      ...(positive(ref.designId) ? { designId: ref.designId } : {}),
      ...(typeof ref.text === 'string' ? { text: limitText(ref.text) } : {}),
    } : null,
  };
}

async function post(path, options, request) {
  const response = await request(path, { method: 'POST', ...options });
  const body = await response.json().catch(() => null);
  if (response.status !== 201 || !body?.success) throw new ApiError(response.status, body?.code);
  return body.data;
}

export async function uploadPhoto(file, request = apiFetch) {
  if (!file.size || file.size > 10 * 1024 * 1024) throw new ApiError(400, 'MEDIA4002');
  if (file.type && !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
    throw new ApiError(400, 'MEDIA4001');
  }
  const body = new FormData();
  body.append('file', file);
  const data = await post('/media', { body }, request);
  if (!positive(data?.mediaId)) throw new ApiError(201);
  return data.mediaId;
}

/** 고른 특징과 이미지에 바라는 글로 생성 입력을 만든다. 글은 다시 만들 때 이어서 고치도록 함께 돌려준다. */
export async function prepareReference(draft, request = apiFetch, text = draft.freeText) {
  const tagIds = await selectedTagIds(draft, request);
  const freeText = text.trim();
  if (!tagIds.length && !freeText) throw new ApiError(400, 'EMPTY_INPUT');
  const data = await post('/designs', {
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usage: 'FITTING', tagIds, ...(freeText && { freeText }) }),
  }, request);
  if (!positive(data?.designId)) throw new ApiError(201);
  return { inputDesignId: data.designId, requestKey: newRequestKey(), text: freeText };
}

// 재방문과 통신 재시도에는 초안의 키를 사용한다. 새 생성은 사용자가 직접 선택한다.
export async function generateReference(reference, signal, deps) {
  if (signal?.aborted) return null;
  const jobId = await requestImageJob(reference.inputDesignId, reference.requestKey, deps);
  if (!positive(jobId)) throw new ApiError(202);
  const job = await waitForJob(jobId, {
    signal, fetchJob: (id, options) => fetchImageJob(id, { ...deps, ...options }),
  });
  if (!job || job.timeout || job.status === 'FAILED') return job;
  if (!positive(job.resultDesignId)) throw new ApiError(200);
  return job;
}

// 피팅 저장이 끝난 뒤에만 호출한다. 분석 실패 때문에 피팅을 중복 저장하지 않는다.
export async function requestReport(request = apiFetch, editing = false) {
  try {
    await startReport(request);
    return editing ? '수정한 기록으로 취향 분석을 시작했어요.' : '새 기록으로 취향 분석을 시작했어요.';
  } catch (error) {
    if (error.status === 409) return '이미 취향을 분석하고 있어요.';
    // 피팅 저장 성공과 별개로 홈에서 안내한다.
  }
  return '취향 분석 요청을 확인하지 못했어요. 기록은 다시 저장하지 않아도 돼요.';
}
