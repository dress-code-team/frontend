import { apiFetch } from '../auth/api.js';

export const reviewLimit = 2000;

export function validRating(value) {
  return Number.isInteger(value) && value >= 1 && value <= 5;
}

export function reviewFields(draft) {
  const text = value => typeof value === 'string' && [...value].length <= reviewLimit ? value : '';
  return {
    rating: validRating(draft.rating) ? draft.rating : null,
    likedText: text(draft.likedText),
    dislikedText: text(draft.dislikedText),
  };
}

export class TagLookupError extends Error {}

function resolveTagIds(selected, categories) {
  const ids = new Set();
  for (const [group, label] of selected) {
    const groups = categories.filter(category => category?.label === group);
    const tags = groups.length === 1 && groups[0].tags;
    const matches = Array.isArray(tags) ? tags.filter(tag => tag?.label === label) : [];
    const id = matches[0]?.tagId;
    if (matches.length !== 1 || !Number.isSafeInteger(id) || id <= 0 || ids.has(id)) {
      throw new TagLookupError(group + '의 ‘' + label + '’ 태그를 확인할 수 없어요. 이전 화면에서 다시 선택해 주세요.');
    }
    ids.add(id);
  }
  return [...ids];
}

export async function selectedTagIds(draft, request = apiFetch) {
  const selected = Object.entries(draft.tags ?? {}).filter(([, value]) => value != null);
  if (selected.length) {
    let categories;
    try {
      const response = await request('/style-tags');
      if (response.status === 401) throw response;
      if (response.ok) categories = (await response.json())?.data?.categories;
    } catch (cause) {
      if (cause.status === 401) throw cause;
      throw new TagLookupError('태그 목록을 불러오지 못했어요. 잠시 후 다시 저장해 주세요.', { cause });
    }
    if (!Array.isArray(categories)) {
      throw new TagLookupError('태그 목록을 불러오지 못했어요. 잠시 후 다시 저장해 주세요.');
    }
    return resolveTagIds(selected, categories);
  }
  return [];
}

export async function createFitting(draft, request = apiFetch) {
  const body = { shopName: draft.shopName.trim(), rating: draft.rating };
  try {
    const ids = await selectedTagIds(draft, request);
    if (ids.length) body.tagIds = ids;
  } catch (error) {
    if (error.status === 401) return error;
    throw error;
  }
  if (draft.photoMediaIds?.length) body.photoMediaIds = draft.photoMediaIds;
  if (draft.reference?.designId) body.designId = draft.reference.designId;
  for (const key of ['freeText', 'likedText', 'dislikedText']) {
    if (draft[key]?.trim()) body[key] = draft[key].trim();
  }
  return request('/me/fittings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
