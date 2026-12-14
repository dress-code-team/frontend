import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFitting, reviewFields, TagLookupError } from '../src/fitting/review.js';

test('샵과 별점만으로 저장하며 미선택 태그와 공백은 전송하지 않는다', async () => {
  const response = await createFitting({
    shopName: ' 메종 ', rating: 5, tags: { 소재: null }, freeText: ' ', likedText: '',
  }, (path, options) => {
    assert.equal(path, '/me/fittings');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers['Content-Type'], 'application/json');
    assert.deepEqual(JSON.parse(options.body), { shopName: '메종', rating: 5 });
    return new Response(null, { status: 201 });
  });
  assert.equal(response.status, 201);
});

test('08 기타 글과 09 평가를 같은 요청에 담고 인증 오류를 전달한다', async () => {
  const draft = { shopName: '샵', rating: 1, freeText: '진주', likedText: '소재', dislikedText: '길이' };
  const response = await createFitting(draft, (_, options) => {
    assert.deepEqual(JSON.parse(options.body), draft);
    return new Response(null, { status: 401 });
  });
  assert.equal(response.status, 401);
});

test('손상된 평가만 무시하고 유효한 초안과 유니코드 2000자를 복원한다', () => {
  for (const rating of [undefined, 0, 6, 1.5, '5']) {
    assert.equal(reviewFields({ rating }).rating, null);
  }
  const likedText = '🌷'.repeat(2000);
  assert.deepEqual(reviewFields({ rating: 4, likedText, dislikedText: likedText + 'a' }),
    { rating: 4, likedText, dislikedText: '' });
});

const selectedDraft = { shopName: '샵', rating: 5, tags: { 소재: '레이스', 어깨: null, 장식: '없음' } };
const material = { label: '소재', tags: [{ label: '레이스', tagId: 823 }] };
const decoration = { label: '장식', tags: [{ label: '없음', tagId: 61 }] };

test('선택한 분류별 서버 ID를 한 번에 저장하고 모르겠음만 제외한다', async () => {
  const calls = [];
  const response = await createFitting(selectedDraft, (path, options) => {
    calls.push(path);
    if (path === '/style-tags') return Response.json({ data: { categories: [decoration, material] } });
    assert.deepEqual(JSON.parse(options.body), { shopName: '샵', rating: 5, tagIds: [823, 61] });
    return new Response(null, { status: 201 });
  });
  assert.equal(response.status, 201);
  assert.deepEqual(calls, ['/style-tags', '/me/fittings']);
});

test('사전 조회 실패나 일부 태그 누락·중복·잘못된 ID가 있으면 저장을 보내지 않는다', async () => {
  for (const categories of [
    null, [material], [material, decoration, decoration],
    [material, { label: '장식', tags: [{ label: '없음', tagId: 0 }] }],
    [material, { label: '장식', tags: [{ label: '없음', tagId: 823 }] }],
  ]) {
    const calls = [];
    await assert.rejects(createFitting(selectedDraft, path => {
      calls.push(path);
      return categories ? Response.json({ data: { categories } }) : new Response(null, { status: 503 });
    }), TagLookupError);
    assert.deepEqual(calls, ['/style-tags']);
  }
});

test('사전 인증 만료 시 저장 없이 재로그인 상태를 전달한다', async () => {
  const calls = [];
  const response = await createFitting(selectedDraft, path => {
    calls.push(path);
    return new Response(null, { status: 401 });
  });
  assert.equal(response.status, 401);
  assert.deepEqual(calls, ['/style-tags']);
});
