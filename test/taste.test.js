import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOKEN_KEY } from '../src/auth/google.js';
import {
  ApiError, fetchCuratedDesigns, fetchDesign, fetchImageJob, fetchLatestBaseDesignId, fetchStyleTags, fetchSuggestedTags,
  fetchTermsSetting, requestImageJob, saveBaseDesign, saveFeedback, saveTermsSetting, singleFlight,
} from '../src/taste/api.js';
import {
  backTarget, forgetPending, generationFailure, imageSource, newRequestKey, readEntry, readPending, rememberPending,
  waitForJob,
} from '../src/taste/base.js';
import {
  guideMessage, initialSelections, limitText, restoredSelections, saveFailureMessage, selectedDescriptions, selectedTagIds,
  textLength,
} from '../src/taste/confirm.js';
import { TERMS_KEY, readTermsEnabled, termsSaver, writeTermsEnabled } from '../src/taste/terms.js';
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

const categories = [
  { categoryCode: 'SILHOUETTE', label: '전체 스타일', tags: [
    { tagId: 11, label: 'A라인', description: '허리에서 아래로 퍼져요.' },
    { tagId: 12, label: '벨라인', description: null },
  ] },
  { categoryCode: 'MATERIAL', label: '소재', tags: [{ tagId: 23, label: '레이스', description: null }] },
];

test('태그 사전을 화면에 쓸 형태로 바꾼다', async () => {
  const { calls, deps } = respond(200, ok({ categories: [
    { categoryCode: 'SILHOUETTE', label: '전체 스타일', description: null, tags: [
      { tagId: 11, code: 'A_LINE', label: 'A라인', description: ' 허리에서 아래로 퍼져요. ' },
      { tagId: 12, code: 'BALL', label: '벨라인', description: null },
      { tagId: '13', label: '머메이드' },
      { tagId: 14 },
    ] },
    { categoryCode: 'MATERIAL', label: '소재', tags: [{ tagId: 23, label: '레이스', description: '  ' }] },
    { categoryCode: 'NECKLINE', label: '목선', tags: [] },
    { label: '어깨', tags: [{ tagId: 41, label: '오프숄더' }] },
  ] }));

  assert.deepEqual(await fetchStyleTags(deps), categories);
  assert.equal(calls[0].url, '/api/style-tags');

  for (const body of [ok({}), ok({ categories: [] }), ok({ categories: [{ categoryCode: 'X', label: 'x', tags: [] }] })]) {
    await assert.rejects(fetchStyleTags(respond(200, body).deps), error => error instanceof ApiError);
  }
});

test('탐색 결과에서 미리 채울 태그만 꺼낸다', async () => {
  const { calls, deps } = respond(200, ok({ feedbackCount: 5, categories: [
    { categoryCode: 'SILHOUETTE', suggestedTagId: 11, tags: [] },
    { categoryCode: 'MATERIAL', suggestedTagId: null, tags: [] },
    { categoryCode: 'NECKLINE', suggestedTagId: '31', tags: [] },
  ] }));

  assert.deepEqual(await fetchSuggestedTags(deps), { feedbackCount: 5, suggested: { SILHOUETTE: 11 } });
  assert.equal(calls[0].url, '/api/feedbacks/summary');
  assert.deepEqual(await fetchSuggestedTags(respond(200, ok({ categories: [] })).deps), { feedbackCount: 0, suggested: {} });
  await assert.rejects(fetchSuggestedTags(respond(200, ok({})).deps), error => error instanceof ApiError);
});

test('고른 태그를 기본 시안 입력으로 저장하고 디자인 ID를 받는다', async () => {
  const { calls, deps } = respond(201, { success: true, code: 'COMMON201', message: '', data: { designId: 9, usage: 'BASE' } });

  assert.equal(await saveBaseDesign([11, 23], '  ', deps), 9);
  assert.equal(calls[0].url, '/api/designs');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), { usage: 'BASE', tagIds: [11, 23] });

  // 적은 글은 앞뒤 공백을 빼고 함께 보낸다.
  await saveBaseDesign([11], ' 소매를 길게 ', deps);
  assert.deepEqual(JSON.parse(calls[1].options.body), { usage: 'BASE', tagIds: [11], freeText: '소매를 길게' });

  await assert.rejects(saveBaseDesign([11], '', respond(400, { success: false, code: 'DESIGN4001' }).deps),
    error => error.status === 400 && error.code === 'DESIGN4001');
  await assert.rejects(saveBaseDesign([11], '', respond(201, { success: true, data: {} }).deps), error => error instanceof ApiError);
});

test('탐색 결과로 미리 고르고, 선택지에 없는 값은 모르겠음으로 둔다', () => {
  assert.deepEqual(initialSelections(categories, { SILHOUETTE: 12, MATERIAL: 99, NECKLINE: 31 }),
    { SILHOUETTE: 12, MATERIAL: null });
  assert.deepEqual(initialSelections(categories, {}), { SILHOUETTE: null, MATERIAL: null });
});

test('미리 고른 분류가 없으면 미리 골랐다고 안내하지 않는다', () => {
  assert.match(guideMessage(5, categories, { SILHOUETTE: 12 }), /^탐색 결과로 미리 골랐어요/);
  assert.match(guideMessage(5, categories, {}), /^탐색 결과로는 아직 고르기 어려웠어요/);
  // 선택지에 없는 태그만 추천되면 화면에는 아무것도 채워지지 않는다.
  assert.match(guideMessage(5, categories, { MATERIAL: 99 }), /^탐색 결과로는 아직 고르기 어려웠어요/);
  assert.match(guideMessage(0, categories, {}), /^아직 탐색한 결과가 없어요/);
});

test('모르겠음으로 둔 분류는 빼고 분류 순서대로 저장한다', () => {
  assert.deepEqual(selectedTagIds(categories, { MATERIAL: 23, SILHOUETTE: 11 }), [11, 23]);
  assert.deepEqual(selectedTagIds(categories, { SILHOUETTE: null, MATERIAL: 23 }), [23]);
  assert.deepEqual(selectedTagIds(categories, { SILHOUETTE: null, MATERIAL: null }), []);
  assert.deepEqual(selectedTagIds(categories, {}), []);
});

test('고른 태그 중 설명이 있는 것만 보여 준다', () => {
  assert.deepEqual(selectedDescriptions(categories, { SILHOUETTE: 11, MATERIAL: 23 }),
    [{ tagId: 11, label: 'A라인', description: '허리에서 아래로 퍼져요.' }]);
  assert.deepEqual(selectedDescriptions(categories, { SILHOUETTE: 12, MATERIAL: null }), []);
});

test('저장 실패는 원인에 맞는 안내를 고른다', () => {
  const messages = ['DESIGN4001', 'DESIGN4002', 'COMMON400', 'COMMON500', null]
    .map(code => saveFailureMessage(new ApiError(400, code)));
  assert.equal(new Set(messages.slice(0, 4)).size, 4);
  assert.equal(messages[3], messages[4]);
  assert.match(messages[1], /하나만/);
});

test('이미지 생성을 입력 ID와 요청 키로 요청한다', async () => {
  const { calls, deps } = respond(202, { success: true, code: 'COMMON202', message: '', data: { jobId: 7, status: 'PENDING', inputDesignId: 9 } });

  assert.equal(await requestImageJob(9, 'key-1', deps), 7);
  assert.equal(calls[0].url, '/api/image-generation-jobs');
  assert.equal(calls[0].options.method, 'POST');
  assert.deepEqual(JSON.parse(calls[0].options.body), { inputDesignId: 9, requestKey: 'key-1' });
  // 바탕으로 삼을 시안을 주면 함께 보낸다.
  await requestImageJob(9, 'key-2', deps, 31);
  assert.deepEqual(JSON.parse(calls[1].options.body), { inputDesignId: 9, requestKey: 'key-2', baseDesignId: 31 });
  // 같은 키로 다시 보내면 200으로 같은 작업이 온다.
  assert.equal(await requestImageJob(9, 'key-1', respond(200, ok({ jobId: 7, status: 'RUNNING' })).deps), 7);
  await assert.rejects(requestImageJob(9, 'k', respond(404, { success: false, code: 'DESIGN404' }).deps),
    error => error.status === 404 && error.code === 'DESIGN404');
  await assert.rejects(requestImageJob(9, 'k', respond(202, { success: true, data: {} }).deps), error => error instanceof ApiError);
});

test('작업 상태를 화면에 쓸 형태로 바꾼다', async () => {
  const { calls, deps } = respond(200, ok({ jobId: 7, status: 'SUCCEEDED', resultDesign: { designId: 12, kind: 'GENERATED', imageUrl: 'http://x/12.png' }, errorCode: null }));
  assert.deepEqual(await fetchImageJob(7, deps), { status: 'SUCCEEDED', resultDesignId: 12, errorCode: null });
  assert.equal(calls[0].url, '/api/image-generation-jobs/7');

  assert.deepEqual(await fetchImageJob(7, respond(200, ok({ status: 'RUNNING', resultDesign: null, errorCode: null })).deps),
    { status: 'RUNNING', resultDesignId: null, errorCode: null });
  assert.deepEqual(await fetchImageJob(7, respond(200, ok({ status: 'FAILED', resultDesign: null, errorCode: 'CONTENT_REJECTED' })).deps),
    { status: 'FAILED', resultDesignId: null, errorCode: 'CONTENT_REJECTED' });
  // 성공인데 결과가 없으면 보여 줄 것이 없으므로 실패로 알린다.
  for (const body of [ok({ status: 'SUCCEEDED', resultDesign: null }), ok({})]) {
    await assert.rejects(fetchImageJob(7, respond(200, body).deps), error => error instanceof ApiError);
  }
});

test('가장 최근 기본 시안과 그 상세를 불러온다', async () => {
  const list = respond(200, ok({ content: [{ designId: 12, usage: 'BASE' }], page: 0, size: 1, totalElements: 3, totalPages: 3 }));
  assert.equal(await fetchLatestBaseDesignId(list.deps), 12);
  assert.equal(list.calls[0].url, '/api/me/designs?usage=BASE&size=1');
  assert.equal(await fetchLatestBaseDesignId(respond(200, ok({ content: [] })).deps), null);
  await assert.rejects(fetchLatestBaseDesignId(respond(200, ok({})).deps), error => error instanceof ApiError);

  const detail = respond(200, ok({ designId: 12, kind: 'GENERATED', usage: 'BASE', imageUrl: 'http://x/12.png', inputDesignId: 9,
    freeText: '진주 단추', remainingGenerations: 4, tags: [{ tagId: 13, categoryCode: 'SILHOUETTE', label: '머메이드' }, { tagId: 23, categoryCode: 'MATERIAL', label: '레이스' }] }));
  assert.deepEqual(await fetchDesign(12, detail.deps),
    { designId: 12, imageUrl: 'http://x/12.png', inputDesignId: 9, freeText: '진주 단추', remaining: 4,
      tagIds: [13, 23], labels: ['머메이드', '레이스'] });
  // 횟수를 알려 주지 않는 서버와도 동작한다.
  const older = await fetchDesign(12, respond(200, ok({ designId: 12, imageUrl: 'http://x/12.png', freeText: null, tags: [] })).deps);
  assert.equal(older.remaining, null);
  assert.equal(older.freeText, '');
  assert.equal(detail.calls[0].url, '/api/designs/12');
  // 이미지가 없는 디자인(빌더 입력)은 시안으로 보여 줄 수 없다.
  await assert.rejects(fetchDesign(9, respond(200, ok({ designId: 9, imageUrl: null, tags: [] })).deps), error => error instanceof ApiError);
});

test('앞 화면이 넘긴 생성 요청만 받아들인다', () => {
  assert.deepEqual(readEntry({ designId: 9, requestKey: 'k', extra: 1 }), { designId: 9, requestKey: 'k' });
  assert.deepEqual(readEntry({ designId: 9, requestKey: 'k', baseDesignId: 31 }), { designId: 9, requestKey: 'k', baseDesignId: 31 });
  assert.deepEqual(readEntry({ designId: 9, requestKey: 'k', baseDesignId: 'x' }), { designId: 9, requestKey: 'k' });
  for (const state of [null, undefined, {}, { designId: 9 }, { designId: '9', requestKey: 'k' }, { designId: 9, requestKey: '' }]) {
    assert.equal(readEntry(state), null);
  }
  assert.equal(newRequestKey({ randomUUID: () => 'uuid-1' }), 'uuid-1');
  assert.notEqual(newRequestKey(), newRequestKey());
});

test('작업이 끝날 때까지 상태를 다시 묻는다', async () => {
  const answers = [{ status: 'PENDING' }, { status: 'RUNNING' }, { status: 'SUCCEEDED', resultDesignId: 12 }];
  const slept = [];
  const options = { sleep: async ms => { slept.push(ms); }, intervalMs: 5 };
  assert.deepEqual(await waitForJob(7, { ...options, fetchJob: async () => answers.shift() }), { status: 'SUCCEEDED', resultDesignId: 12 });
  assert.deepEqual(slept, [5, 5]);

  assert.equal((await waitForJob(7, { ...options, fetchJob: async () => ({ status: 'FAILED', errorCode: 'INTERRUPTED' }) })).errorCode, 'INTERRUPTED');
  // 화면을 벗어났으면 더 묻지 않는다.
  const leaving = new AbortController();
  let asked = 0;
  assert.equal(await waitForJob(7, { ...options, signal: leaving.signal,
    fetchJob: async () => { asked += 1; leaving.abort(); return { status: 'RUNNING' }; } }), null);
  assert.equal(asked, 1);
  const left = new AbortController();
  left.abort();
  assert.equal(await waitForJob(7, { ...options, signal: left.signal, fetchJob: async () => { asked += 1; } }), null);
  assert.equal(asked, 1);
});

test('정해진 시간이 지나면 응답을 기다리던 요청도 멈춘다', async () => {
  // 계속 진행 중이라고만 답하는 경우.
  let asked = 0;
  assert.deepEqual(await waitForJob(7, { intervalMs: 5, timeoutMs: 40,
    fetchJob: async () => { asked += 1; return { status: 'RUNNING' }; } }), { timeout: true });
  assert.ok(asked > 1);

  // 응답이 끝내 오지 않는 경우. 요청에 넘긴 signal로 중단을 알린다.
  let signal;
  const started = Date.now();
  assert.deepEqual(await waitForJob(7, { timeoutMs: 40,
    fetchJob: (jobId, options) => { signal = options.signal; return new Promise(() => {}); } }), { timeout: true });
  assert.ok(Date.now() - started < 1000);
  assert.equal(signal.aborted, true);

  // 응답을 기다리는 중에 화면을 벗어나면 시간 초과가 아니라 중단이다.
  const leaving = new AbortController();
  setTimeout(() => leaving.abort(), 10);
  assert.equal(await waitForJob(7, { timeoutMs: 5000, signal: leaving.signal,
    fetchJob: (jobId, options) => new Promise((resolve, reject) => {
      options.signal.addEventListener('abort', () => reject(new ApiError(0, null)));
    }) }), null);
});

test('작업 상태 조회에 중단 신호를 넘긴다', async () => {
  const controller = new AbortController();
  let received;
  const deps = { getStorage: () => ({ getItem: () => null }),
    fetch: async (url, options) => { received = options.signal; return new Response(JSON.stringify({ success: true, data: { status: 'RUNNING' } })); } };
  await fetchImageJob(7, { signal: controller.signal, ...deps });
  assert.equal(received, controller.signal);
});

test('잠깐 끊긴 연결은 넘기고, 계속 끊기거나 다른 오류면 알린다', async () => {
  const options = { sleep: async () => {}, maxErrors: 3 };
  const flaky = [new ApiError(0, null), new ApiError(0, null), { status: 'SUCCEEDED', resultDesignId: 12 }];
  const next = async () => { const answer = flaky.shift(); if (answer instanceof Error) throw answer; return answer; };
  assert.equal((await waitForJob(7, { ...options, fetchJob: next })).resultDesignId, 12);

  let calls = 0;
  await assert.rejects(waitForJob(7, { ...options, fetchJob: async () => { calls += 1; throw new ApiError(0, null); } }),
    error => error.status === 0);
  assert.equal(calls, 3);
  calls = 0;
  await assert.rejects(waitForJob(7, { ...options, fetchJob: async () => { calls += 1; throw new ApiError(404, 'DESIGN404'); } }),
    error => error.code === 'DESIGN404');
  assert.equal(calls, 1);
});

test('생성 실패는 취향을 바꿀지 다시 시도할지 구분해 안내한다', () => {
  assert.equal(generationFailure('CONTENT_REJECTED').change, true);
  for (const code of ['GENERATION_FAILED', 'NOT_CONFIGURED', 'INTERRUPTED', null]) {
    assert.equal(generationFailure(code).change, false);
  }
  assert.notEqual(generationFailure('INTERRUPTED').message, generationFailure('GENERATION_FAILED').message);
});

test('용어 설명은 고른 값으로 시작하고, 고른 적이 없으면 켠다', () => {
  const values = new Map();
  const storage = () => ({ getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) });

  assert.equal(readTermsEnabled(storage), true);
  writeTermsEnabled(false, storage);
  assert.equal(values.get(TERMS_KEY), 'false');
  assert.equal(readTermsEnabled(storage), false);
  writeTermsEnabled(true, storage);
  assert.equal(readTermsEnabled(storage), true);

  // 알 수 없는 값이 들어 있거나 저장소를 쓸 수 없으면 켠 상태로 시작하고, 저장 실패는 화면을 막지 않는다.
  values.set(TERMS_KEY, 'maybe');
  assert.equal(readTermsEnabled(storage), true);
  const broken = () => { throw new Error('blocked'); };
  assert.equal(readTermsEnabled(broken), true);
  assert.doesNotThrow(() => writeTermsEnabled(false, broken));
});

test('이미지를 다시 불러올 때만 주소를 바꾼다', () => {
  assert.equal(imageSource('http://x/files/designs/a.webp', 0), 'http://x/files/designs/a.webp');
  assert.equal(imageSource('http://x/files/designs/a.webp', 2), 'http://x/files/designs/a.webp?retry=2');
  assert.equal(imageSource('http://x/a.webp?v=1', 1), 'http://x/a.webp?v=1&retry=1');
});

test('기본 시안에서 돌아오면 직전 선택을 되살리고, 되살릴 것이 없으면 탐색 결과를 쓴다', () => {
  assert.deepEqual(restoredSelections(categories, { SILHOUETTE: 12, MATERIAL: null }), { SILHOUETTE: 12, MATERIAL: null });
  // 그사이 없어진 선택지는 모르겠음으로 둔다.
  assert.deepEqual(restoredSelections(categories, { SILHOUETTE: 12, MATERIAL: 99 }), { SILHOUETTE: 12, MATERIAL: null });
  for (const previous of [undefined, null, 'x', 3, {}, { SILHOUETTE: 99 }, { SILHOUETTE: null, MATERIAL: null }]) {
    assert.equal(restoredSelections(categories, previous), null);
  }
});

test('용어 설명 설정을 회원 정보에서 읽고, 그 값만 바꿔 저장한다', async () => {
  const sent = [];
  const respond = data => ({ getStorage: () => ({ getItem: () => null }),
    fetch: async (url, options) => {
      sent.push([options.method ?? 'GET', url, options.body]);
      return new Response(JSON.stringify({ success: true, data }));
    } });

  assert.equal(await fetchTermsSetting(respond({ userId: 1, nickname: '다운', terminologyEnabled: false })), false);
  assert.equal(await fetchTermsSetting(respond({ terminologyEnabled: true })), true);
  // 값이 없거나 참·거짓이 아니면 읽지 못한 것으로 본다.
  await assert.rejects(fetchTermsSetting(respond({ nickname: '다운' })), ApiError);
  await assert.rejects(fetchTermsSetting(respond({ terminologyEnabled: 'false' })), ApiError);

  sent.length = 0;
  await saveTermsSetting(false, respond({ terminologyEnabled: false }));
  assert.deepEqual(sent, [['PATCH', '/api/me', '{"terminologyEnabled":false}']]);
});

test('용어 설명 설정은 빠르게 여러 번 바꿔도 마지막 값이 저장된다', async () => {
  const sent = [];
  let release;
  const save = termsSaver(enabled => {
    sent.push(enabled);
    return new Promise(resolve => { release = resolve; });
  });

  // 첫 요청이 끝나기 전에 세 번 더 바꾼다. 중간 값은 보내지 않고 마지막 값만 이어서 보낸다.
  save(false);
  save(true);
  save(false);
  const done = save(true);
  assert.deepEqual(sent, [false]);
  release();
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(sent, [false, true]);
  release();
  await done;
  assert.deepEqual(sent, [false, true]);

  // 마지막으로 보낸 값과 같아지면 다시 보내지 않는다.
  const same = termsSaver(async enabled => { sent.push(enabled); });
  sent.length = 0;
  same(true);
  await same(false);
  assert.deepEqual(sent, [true, false]);
});

test('용어 설명 설정 저장이 실패해도 멈추지 않고, 다음에 바꾸면 다시 보낸다', async () => {
  const sent = [];
  let fail = true;
  const save = termsSaver(async enabled => {
    sent.push(enabled);
    if (fail) throw new ApiError(0, null);
  });

  await assert.doesNotReject(save(false));
  assert.deepEqual(sent, [false]);
  fail = false;
  await save(false);
  assert.deepEqual(sent, [false, false]);
});

test('기본 시안의 뒤로는 시작 흐름이면 웨딩홀로, 아니면 홈으로 간다', () => {
  // 같은 디자인 ID와 요청 키, 직전 선택을 돌려줘야 웨딩홀에서 다시 넘어와도 이미지를 새로 만들지 않는다.
  const state = { designId: 9, requestKey: 'key-1', selections: { SILHOUETTE: 1 }, freeText: '진주 단추' };
  assert.deepEqual(backTarget(state), { path: '/hall', label: '웨딩홀로', state });
  assert.deepEqual(backTarget({ designId: 9, requestKey: 'key-1' }).state,
    { designId: 9, requestKey: 'key-1', selections: undefined, freeText: undefined });

  for (const direct of [null, undefined, {}, { designId: 9 }, { selections: { SILHOUETTE: 1 } }]) {
    assert.deepEqual(backTarget(direct), { path: '/home', label: '홈으로' });
  }
});

test('진행 중인 생성 요청을 사용자별로 기억하고, 끝나면 지운다', () => {
  const values = new Map([[TOKEN_KEY, JSON.stringify({ accessToken: 'a', userId: 1 })]]);
  const storage = () => ({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  });
  const pending = { designId: 9, requestKey: 'key-1', selections: { SILHOUETTE: 2 }, freeText: '진주 단추' };

  assert.equal(readPending(storage), null);
  rememberPending(pending, storage);
  assert.deepEqual(readPending(storage), pending);

  // 같은 탭에서 다른 계정으로 들어오면 앞 사람의 요청을 이어 보지 않는다.
  values.set(TOKEN_KEY, JSON.stringify({ accessToken: 'b', userId: 2 }));
  assert.equal(readPending(storage), null);
  values.set(TOKEN_KEY, JSON.stringify({ accessToken: 'a', userId: 1 }));
  assert.deepEqual(readPending(storage), pending);

  forgetPending(storage);
  assert.equal(readPending(storage), null);
});

test('기억한 생성 요청을 쓸 수 없으면 없는 것으로 본다', () => {
  const values = new Map([[TOKEN_KEY, JSON.stringify({ accessToken: 'a', userId: 1 })]]);
  const storage = () => ({
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  });

  for (const broken of ['{', 'null', '{"designId":9}', '{"designId":"9","requestKey":"k"}']) {
    values.set('base-pending:1', broken);
    assert.equal(readPending(storage), null);
  }

  // 로그인 정보가 없으면 기억하지 않는다.
  values.clear();
  rememberPending({ designId: 9, requestKey: 'key-1' }, storage);
  assert.equal(values.size, 0);

  // 저장소가 막혀 있어도 화면은 그대로 동작한다.
  const blocked = () => { throw new Error('blocked'); };
  assert.equal(readPending(blocked), null);
  assert.doesNotThrow(() => rememberPending({ designId: 9, requestKey: 'key-1' }, blocked));
  assert.doesNotThrow(() => forgetPending(blocked));
});

test('직접 적는 글은 이모지도 한 글자로 세어 100자까지만 받는다', () => {
  assert.equal(limitText('가'.repeat(101)), '가'.repeat(100));
  assert.equal(limitText('😀'.repeat(101)), '😀'.repeat(100));
  assert.equal(textLength('😀'.repeat(100)), 100);
});
