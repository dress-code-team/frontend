import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOKEN_KEY } from '../src/auth/google.js';
import { ApiError, fetchCuratedDesigns, saveFeedback, singleFlight } from '../src/taste/api.js';
import { afterSave, canChoose, imageStatusOf, resetImage } from '../src/taste/flow.js';

const getStorage = () => ({ getItem: key => (key === TOKEN_KEY ? JSON.stringify({ accessToken: 'token' }) : null) });

function respond(status, body) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    return { ok: status >= 200 && status < 300, status, json: async () => body };
  };
  return { calls, deps: { getStorage, fetch } };
}

const ok = data => ({ success: true, code: 'COMMON200', message: '', data });

test('기본 이미지 목록을 화면에 쓸 형태로 바꾼다', async () => {
  const { calls, deps } = respond(200, ok({ designs: [
    { designId: 3, imageUrl: 'http://x/3.webp', tags: [
      { tagId: 11, categoryCode: 'SILHOUETTE', label: 'A라인' },
      { tagId: 23, categoryCode: 'MATERIAL', label: '레이스' },
    ] },
    { designId: 4, imageUrl: 'http://x/4.webp' },
    { designId: '5', imageUrl: 'http://x/5.webp', tags: [] },
    { designId: 6, tags: [] },
    { designId: 7, imageUrl: '', tags: [] },
    { designId: 8, imageUrl: '  ', tags: [] },
  ] }));

  assert.deepEqual(await fetchCuratedDesigns(deps), [
    { designId: 3, imageUrl: 'http://x/3.webp', labels: ['A라인', '레이스'] },
    { designId: 4, imageUrl: 'http://x/4.webp', labels: [] },
  ]);
  assert.equal(calls[0].url, '/api/designs/curated');
  assert.equal(calls[0].options.headers.get('Authorization'), 'Bearer token');
});

test('좋아요, 싫어요를 디자인 ID와 함께 저장한다', async () => {
  const { calls, deps } = respond(201, { success: true, code: 'COMMON201', message: '', data: { feedbackId: 1 } });

  assert.deepEqual(await saveFeedback(3, 'DISLIKE', deps), { feedbackId: 1 });
  assert.equal(calls[0].url, '/api/feedbacks');
  assert.equal(calls[0].options.method, 'POST');
  assert.equal(calls[0].options.headers.get('Content-Type'), 'application/json');
  assert.deepEqual(JSON.parse(calls[0].options.body), { designId: 3, preference: 'DISLIKE' });
});

test('실패 응답은 상태와 코드를 담은 오류로 알린다', async () => {
  const cases = [
    [respond(401, { success: false, code: 'AUTH401', message: '', data: null }), 401, 'AUTH401'],
    [respond(404, { success: false, code: 'TASTE404', message: '', data: null }), 404, 'TASTE404'],
    [respond(500, null), 500, null],
    [respond(200, { success: false, code: 'COMMON500' }), 200, 'COMMON500'],
    [respond(200, ok({})), 200, null],
    // 쓸 수 있는 이미지가 하나도 없으면 다시 불러올 수 있게 실패로 알린다.
    [respond(200, ok({ designs: [] })), 200, null],
    [respond(200, ok({ designs: [{ designId: 7, imageUrl: '' }, { designId: 'x', imageUrl: 'http://x/1.webp' }] })), 200, null],
  ];
  for (const [{ deps }, status, code] of cases) {
    await assert.rejects(fetchCuratedDesigns(deps), error =>
      error instanceof ApiError && error.status === status && error.code === code);
  }
  await assert.rejects(saveFeedback(1, 'LIKE', respond(404, { success: false, code: 'TASTE404' }).deps),
    error => error.status === 404 && error.code === 'TASTE404');
});

test('서버에 닿지 못하면 상태 0으로 알린다', async () => {
  const deps = { getStorage, fetch: async () => { throw new TypeError('network'); } };

  await assert.rejects(saveFeedback(1, 'LIKE', deps), error => error instanceof ApiError && error.status === 0);
});

test('저장이 끝나기 전에 다시 누르면 한 번만 보낸다', async () => {
  let release;
  const sent = [];
  const save = singleFlight(async preference => {
    sent.push(preference);
    await new Promise(resolve => { release = resolve; });
    return preference;
  });

  const first = save('LIKE');
  assert.equal(await save('DISLIKE'), undefined);
  release();
  assert.equal(await first, 'LIKE');
  assert.deepEqual(sent, ['LIKE']);

  // 끝난 뒤에는 다시 보낼 수 있고, 실패해도 잠기지 않는다.
  const failing = singleFlight(async () => { throw new Error('fail'); });
  await assert.rejects(failing());
  await assert.rejects(failing());
});

test('사진이 보이기 전에는 평가할 수 없다', () => {
  // 앞 장의 사진이 떠 있었어도 다음 장으로 넘어가면 다시 기다린다.
  assert.equal(imageStatusOf({ designId: 3, status: 'ready' }, 4), 'loading');
  assert.equal(imageStatusOf({ designId: null, status: 'loading' }, 3), 'loading');
  assert.equal(imageStatusOf({ designId: 3, status: 'ready' }, 3), 'ready');
  assert.equal(imageStatusOf({ designId: 3, status: 'error' }, 3), 'error');

  // 앞 장으로 돌아가면 그 장의 사진이 떠 있었더라도 새로 뜰 때까지 기다린다.
  const back = resetImage({ designId: 3, status: 'ready', attempt: 2 });
  assert.equal(imageStatusOf(back, 3), 'loading');
  assert.equal(back.attempt, 2);

  assert.equal(canChoose('loading', null), false);
  assert.equal(canChoose('error', null), false);
  assert.equal(canChoose('ready', 'LIKE'), false);
  assert.equal(canChoose('ready', null), true);
});

test('저장한 뒤 다음 장이나 다음 화면으로 가고, 화면을 벗어났으면 옮기지 않는다', () => {
  assert.equal(afterSave(0, 5, true), 'next');
  assert.equal(afterSave(4, 5, true), 'done');
  assert.equal(afterSave(0, 1, true), 'done');
  assert.equal(afterSave(4, 5, false), 'stay');
  assert.equal(afterSave(0, 5, false), 'stay');
});
