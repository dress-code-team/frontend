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
export async function request(path, options, deps) {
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

/** 여섯 분류와 선택지. 화면에 쓸 수 없는 항목은 빼고, 고를 것이 없으면 실패로 알린다. */
export async function fetchStyleTags(deps) {
  const data = await request('/style-tags', {}, deps);
  if (!Array.isArray(data?.categories)) throw new ApiError(200, null);
  const categories = data.categories
    .filter(category => typeof category?.categoryCode === 'string' && typeof category.label === 'string')
    .map(category => ({
      categoryCode: category.categoryCode,
      label: category.label,
      tags: (Array.isArray(category.tags) ? category.tags : [])
        .filter(tag => Number.isSafeInteger(tag?.tagId) && typeof tag.label === 'string')
        .map(tag => ({
          tagId: tag.tagId,
          label: tag.label,
          description: typeof tag.description === 'string' && tag.description.trim() ? tag.description.trim() : null,
        })),
    }))
    .filter(category => category.tags.length > 0);
  if (categories.length === 0) throw new ApiError(200, null);
  return categories;
}

/** 취향 탐색으로 미리 채울 태그. 분류 코드별 태그 ID이고, 정하지 못한 분류는 들어 있지 않다. */
export async function fetchSuggestedTags(deps) {
  const data = await request('/feedbacks/summary', {}, deps);
  if (!Array.isArray(data?.categories)) throw new ApiError(200, null);
  const suggested = {};
  for (const category of data.categories) {
    if (typeof category?.categoryCode === 'string' && Number.isSafeInteger(category.suggestedTagId)) {
      suggested[category.categoryCode] = category.suggestedTagId;
    }
  }
  return { feedbackCount: Number.isSafeInteger(data.feedbackCount) ? data.feedbackCount : 0, suggested };
}

/** 고른 태그와 직접 적은 글을 기본 시안의 입력으로 저장하고 디자인 ID를 받는다. */
export async function saveBaseDesign(tagIds, freeText, deps) {
  const text = freeText?.trim();
  const data = await request('/designs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usage: 'BASE', tagIds, ...(text && { freeText: text }) }),
  }, deps);
  if (!Number.isSafeInteger(data?.designId)) throw new ApiError(201, null);
  return data.designId;
}

/**
 * 저장한 입력으로 기본 시안 이미지를 만들어 달라고 요청한다.
 * 같은 requestKey로 다시 보내면 백엔드가 새로 만들지 않고 같은 작업을 돌려준다.
 * baseDesignId를 주면 그 시안 그림을 바탕으로 적은 글만 반영해 고친다.
 */
export async function requestImageJob(inputDesignId, requestKey, deps, baseDesignId) {
  const data = await request('/image-generation-jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ inputDesignId, requestKey, ...(baseDesignId != null && { baseDesignId }) }),
  }, deps);
  if (!Number.isSafeInteger(data?.jobId)) throw new ApiError(202, null);
  return data.jobId;
}

/** 이미지 생성 작업의 상태. 성공이면 만들어진 디자인 ID가, 실패면 errorCode가 있다. signal로 요청을 중단할 수 있다. */
export async function fetchImageJob(jobId, { signal, ...deps } = {}) {
  const data = await request(`/image-generation-jobs/${jobId}`, { signal }, deps);
  const resultDesignId = data?.resultDesign?.designId;
  if (typeof data?.status !== 'string'
      || (data.status === 'SUCCEEDED' && !Number.isSafeInteger(resultDesignId))) {
    throw new ApiError(200, null);
  }
  return {
    status: data.status,
    resultDesignId: Number.isSafeInteger(resultDesignId) ? resultDesignId : null,
    errorCode: typeof data.errorCode === 'string' ? data.errorCode : null,
  };
}

/** 가장 최근에 만든 기본 시안의 디자인 ID. 아직 없으면 null. */
export async function fetchLatestBaseDesignId(deps) {
  const data = await request('/me/designs?usage=BASE&size=1', {}, deps);
  if (!Array.isArray(data?.content)) throw new ApiError(200, null);
  const designId = data.content[0]?.designId;
  return Number.isSafeInteger(designId) ? designId : null;
}

/**
 * 만들어진 시안의 이미지, 고른 태그와 적은 글, 다시 만들 때 쓸 입력 ID.
 * remaining은 앞으로 더 만들 수 있는 횟수이고, 서버가 알려 주지 않으면 null이다.
 */
export async function fetchDesign(designId, deps) {
  const data = await request(`/designs/${designId}`, {}, deps);
  if (!Number.isSafeInteger(data?.designId) || typeof data.imageUrl !== 'string' || data.imageUrl.trim() === '') {
    throw new ApiError(200, null);
  }
  return {
    designId: data.designId,
    imageUrl: data.imageUrl,
    inputDesignId: Number.isSafeInteger(data.inputDesignId) ? data.inputDesignId : null,
    freeText: typeof data.freeText === 'string' ? data.freeText : '',
    remaining: Number.isSafeInteger(data.remainingGenerations) ? data.remainingGenerations : null,
    tagIds: (Array.isArray(data.tags) ? data.tags : [])
      .map(tag => tag?.tagId)
      .filter(tagId => Number.isSafeInteger(tagId)),
    labels: (Array.isArray(data.tags) ? data.tags : [])
      .map(tag => tag?.label)
      .filter(label => typeof label === 'string'),
  };
}

/** 회원 정보에 저장된 용어 설명 보기 설정. */
export async function fetchTermsSetting(deps) {
  const data = await request('/me', {}, deps);
  if (typeof data?.terminologyEnabled !== 'boolean') throw new ApiError(200, null);
  return data.terminologyEnabled;
}

/** 용어 설명 보기 설정만 바꾼다. 보내지 않은 닉네임은 그대로 남는다. */
export function saveTermsSetting(enabled, deps) {
  return request('/me', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ terminologyEnabled: enabled }),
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
