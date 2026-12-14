import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFitting, reviewFields } from '../src/fitting/review.js';

test('샵과 별점만으로 저장하며 화면용 태그와 공백은 전송하지 않는다', async () => {
  const response = await createFitting({
    shopName: ' 메종 ', rating: 5, tags: { 소재: '레이스' }, freeText: ' ', likedText: '',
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
