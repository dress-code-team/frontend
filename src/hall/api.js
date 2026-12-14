import { ApiError, request } from '../taste/api.js';

export const MOODS = [['BRIGHT', '밝은 홀'], ['DARK', '어두운 홀'], ['OUTDOOR', '야외·가든']];
export const SIZES = [['SMALL', '소규모'], ['MEDIUM', '중간'], ['LARGE', '대규모']];
export const NAME_LIMIT = 100;
export const EMPTY_HALL = { mood: null, size: null, name: '' };

const isCode = (options, value) => options.some(([code]) => code === value);

/** 내 웨딩홀. 등록한 적이 없으면 빈 입력값이다. */
export async function fetchHall(deps) {
  const data = await request('/me/hall', {}, deps);
  if (data === null) return EMPTY_HALL;
  if (!isCode(MOODS, data?.mood) || !isCode(SIZES, data.size)) throw new ApiError(200, null);
  return { mood: data.mood, size: data.size, name: typeof data.name === 'string' ? data.name : '' };
}

/** 보낸 값으로 전체를 덮어쓴다. 이름을 비우면 저장된 이름이 지워지므로 null로 분명히 보낸다. */
export function saveHall({ mood, size, name }, deps) {
  return request('/me/hall', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ mood, size, name: name.trim() || null }),
  }, deps);
}

/** 저장하기 전에 알릴 안내. 저장할 수 있으면 null. */
export function invalidHall({ mood, size, name }) {
  if (!mood || !size) return '분위기와 크기를 골라 주세요.';
  if ([...name.trim()].length > NAME_LIMIT) return `홀 이름은 ${NAME_LIMIT}자 이내로 입력해 주세요.`;
  return null;
}
