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

export async function createFitting(draft, request = apiFetch) {
  const body = { shopName: draft.shopName.trim(), rating: draft.rating };
  for (const key of ['freeText', 'likedText', 'dislikedText']) {
    if (draft[key]?.trim()) body[key] = draft[key].trim();
  }
  return request('/me/fittings', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
