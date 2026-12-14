import { apiFetch } from '../auth/api.js';
import { validRating } from '../fitting/review.js';

async function read(path, signal, deps) {
  const response = await apiFetch(path, { signal }, deps);
  const body = await response.json().catch(() => null);
  if (!response.ok || !body?.success) {
    throw Object.assign(new Error(body?.code ?? '조회 실패'), { status: response.status });
  }
  return body.data;
}

export async function loadBase(signal, deps) {
  const data = await read('/me/designs?usage=BASE&size=1', signal, deps);
  if (!Array.isArray(data?.content)) throw new Error('기본 시안 목록 오류');
  if (!data.content.length) return null;
  const design = data.content[0];
  if (!Array.isArray(design?.tags)) throw new Error('기본 시안 오류');
  return {
    imageUrl: design.imageUrl,
    labels: design.tags.map(tag => tag?.label).filter(label => typeof label === 'string' && label),
  };
}

const positive = n => Number.isSafeInteger(n) && n > 0;

function validSummary(item) {
  return positive(item?.fittingId) && positive(item.rank) && positive(item.sequenceNo)
    && typeof item.shopName === 'string' && validRating(item.rating)
    && (item.matchPercent === null || (Number.isInteger(item.matchPercent)
      && item.matchPercent >= 0 && item.matchPercent <= 100))
    && Number.isInteger(item.matchedCount) && Number.isInteger(item.comparedCount)
    && item.matchedCount >= 0 && item.matchedCount <= item.comparedCount;
}

export async function loadRankings(signal, deps) {
  const data = await read('/me/fittings', signal, deps);
  if (!Array.isArray(data?.fittings) || !data.fittings.every(validSummary)) {
    throw new Error('피팅 목록 오류');
  }
  // 동점과 비교 불가까지 서버에서 순위를 확정한다.
  return data.fittings;
}

export async function loadRecord(id, signal, deps) {
  if (!/^[1-9]\d*$/.test(id)) throw Object.assign(new Error('잘못된 기록 번호'), { status: 404 });
  const data = await read('/fittings/' + id, signal, deps);
  if (!validSummary(data) || String(data.fittingId) !== id) throw new Error('피팅 기록 오류');
  // 목록과 달리 상세 응답은 참고 이미지와 첨부 사진을 따로 내려준다.
  return { ...data, imageUrl: data.imageUrl ?? photoPath(data.photos?.[0]?.url) };
}

// 주소에 포함된 호스트로 인증 정보를 전달하지 않고 API 프록시에서만 사진을 읽는다.
export function photoPath(url) {
  if (!url) return null;
  try {
    const path = new URL(url, 'https://local.invalid').pathname;
    return path.match(/(\/files\/fittings\/\d+)$/)?.[1] ?? null;
  } catch {
    return null;
  }
}

export async function loadPhoto(path, signal, deps) {
  const response = await apiFetch(path, { signal, cache: 'no-store' }, deps);
  if (!response.ok) throw new Error('사진 조회 실패');
  return response.blob();
}
