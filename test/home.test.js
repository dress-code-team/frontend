import assert from 'node:assert/strict';
import test from 'node:test';
import { loadBase, loadPhoto, loadRankings, loadRecord, photoPath } from '../src/home/api.js';

const item = {
  fittingId: 17, rank: 1, sequenceNo: 2, shopName: '블랑 드 서울',
  rating: 5, matchPercent: 83, matchedCount: 5, comparedCount: 6, imageUrl: null,
};

function api(path, data, status = 200) {
  return {
    getStorage: () => ({ getItem: () => JSON.stringify({ accessToken: 'test' }) }),
    fetch: async (url, options) => {
      assert.equal(url, '/api' + path);
      assert.equal(options.headers.get('Authorization'), 'Bearer test');
      return Response.json({ success: status === 200, data }, { status });
    },
  };
}

test('서버 순위와 고정 번호, 비교 불가와 실제 0%를 유지한다', async () => {
  const fittings = [
    item,
    { ...item, fittingId: 12, rank: 2, sequenceNo: 1, rating: 4, matchPercent: 100, matchedCount: 6 },
    { ...item, fittingId: 18, rank: 3, sequenceNo: 3, rating: 3, matchPercent: 0, matchedCount: 0 },
    { ...item, fittingId: 19, rank: 4, sequenceNo: 4, rating: 2, matchPercent: null, matchedCount: 0, comparedCount: 0 },
  ];
  assert.deepEqual(await loadRankings(null, api('/me/fittings', { fittings })), fittings);
});

test('빈 목록만 빈 화면으로 처리하고 오류와 손상된 응답은 구분한다', async () => {
  const fetch = (data, status) => loadRankings(null, api('/me/fittings', data, status));
  assert.deepEqual(await fetch({ fittings: [] }), []);
  await assert.rejects(fetch(null, 401), { status: 401 });
  await assert.rejects(fetch(null, 500), { status: 500 });
  await assert.rejects(fetch([]));
  await assert.rejects(fetch({ fittings: [{ ...item, rating: 9 }] }));
});

test('가장 최근 기본 시안의 태그와 이미지, 시안 없음', async () => {
  const base = content => loadBase(null, api('/me/designs?usage=BASE&size=1', { content }));
  assert.equal(await base([]), null);
  assert.deepEqual(await base([{ imageUrl: '/base.webp', tags: [{ label: '레이스' }] }]),
    { imageUrl: '/base.webp', labels: ['레이스'] });
});

test('첨부 사진은 호스트를 제외한 본인 인증 경로로만 요청한다', async () => {
  const path = photoPath('https://example.org/files/fittings/19');
  assert.equal(path, '/files/fittings/19');
  assert.equal(photoPath('https://example.org/files/designs/image.png'), null);
  assert.equal(photoPath(null), null);
  const blob = await loadPhoto(path, null, api(path, {}));
  assert.ok(blob.size > 0);
});

test('상세에서 참고 이미지가 없으면 첫 첨부 사진의 인증 경로를 사용한다', async () => {
  const photos = [
    { mediaId: 19, url: 'https://example.org/files/fittings/19' },
    { mediaId: 20, url: '/files/fittings/20' },
  ];
  const record = overrides => loadRecord('17', null, api('/fittings/17', { ...item, photos, ...overrides }));
  assert.equal((await record({})).imageUrl, '/files/fittings/19');
  assert.equal((await record({ imageUrl: '/base.webp' })).imageUrl, '/base.webp');
  assert.equal((await record({ photos: [] })).imageUrl, null);
  assert.equal((await record({ photos: [{ url: 'https://example.org/other' }] })).imageUrl, null);
});

test('상세는 고정 번호 대신 fittingId로 조회하고 없는 기록은 404로 구분한다', async () => {
  assert.deepEqual(await loadRecord('17', null, api('/fittings/17', item)), item);
  await assert.rejects(loadRecord('17', null, api('/fittings/17', null, 404)), { status: 404 });
  await assert.rejects(loadRecord('abc'), { status: 404 });
});
