import { apiFetch } from '../auth/api.js';
import { selectedTagIds } from './review.js';
import { ApiError } from '../taste/api.js';

export const comparisonLabels = { MATCH: '일치', DIFF: '다름', SKIPPED: '비교 제외' };

export function editableRecord(record) {
  const tags = {};
  for (const item of record.comparisons) {
    if (item.tagId != null) tags[item.categoryLabel] = item.tagLabel;
  }
  return {
    shopName: record.shopName,
    rating: record.rating,
    tags,
    freeText: record.freeText ?? '',
    likedText: record.likedText ?? '',
    dislikedText: record.dislikedText ?? '',
    photoMediaIds: record.photos.map(photo => photo.mediaId),
    reference: record.designId == null ? null : {
      existing: true, designId: record.designId, imageUrl: record.imageUrl,
    },
  };
}

export function recordChanges(before, draft) {
  const changes = {};
  if (draft.shopName.trim() !== before.shopName) changes.shopName = draft.shopName.trim();
  if (draft.rating !== before.rating) changes.rating = draft.rating;
  for (const key of ['freeText', 'likedText', 'dislikedText']) {
    if (draft[key] !== before[key]) changes[key] = draft[key].trim() || null;
  }
  const groups = new Set([...Object.keys(before.tags), ...Object.keys(draft.tags)]);
  if ([...groups].some(key => (before.tags[key] ?? null) !== (draft.tags[key] ?? null))) {
    changes.tags = draft.tags;
  }
  if (before.photoMediaIds.length !== draft.photoMediaIds.length
    || before.photoMediaIds.some((id, i) => id !== draft.photoMediaIds[i])) {
    changes.photoMediaIds = draft.photoMediaIds;
  }
  if (before.reference?.designId !== draft.reference?.designId) {
    changes.designId = draft.reference?.designId ?? null;
  }
  return changes;
}

async function mutate(id, options, request) {
  const response = await request('/fittings/' + id, options);
  if (response.status !== 200) {
    const body = await response.json().catch(() => null);
    throw new ApiError(response.status, body?.code);
  }
}

export async function updateRecord(id, changes, request = apiFetch) {
  const { tags, ...body } = changes;
  // 배열은 기존 값을 통째로 교체하므로 선택이 바뀐 경우에만 사전을 확인한다.
  if (tags) body.tagIds = await selectedTagIds({ tags }, request);
  if (!Object.keys(body).length) return;
  return mutate(id, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  }, request);
}

export function deleteRecord(id, request = apiFetch) {
  return mutate(id, { method: 'DELETE' }, request);
}
