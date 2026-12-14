import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOKEN_KEY } from '../src/auth/google.js';
import { EMPTY_HALL, fetchHall, invalidHall, saveHall } from '../src/hall/api.js';
import { ApiError } from '../src/taste/api.js';

const getStorage = () => ({ getItem: key => (key === TOKEN_KEY ? JSON.stringify({ accessToken: 'token' }) : null) });

function respond(status, body) {
  const calls = [];
  const fetch = async (url, options) => {
    calls.push({ url, options });
    return new Response(JSON.stringify(body), { status });
  };
  return { calls, deps: { getStorage, fetch } };
}

const ok = data => ({ success: true, code: 'COMMON200', message: '', data });

test('등록한 홀을 입력값으로 바꾸고, 등록 전이면 빈 값으로 시작한다', async () => {
  const { calls, deps } = respond(200, ok({ hallId: 1, mood: 'DARK', size: 'LARGE', name: '더채플' }));
  assert.deepEqual(await fetchHall(deps), { mood: 'DARK', size: 'LARGE', name: '더채플' });
  assert.equal(calls[0].url, '/api/me/hall');
  assert.equal((await fetchHall(respond(200, ok({ mood: 'BRIGHT', size: 'SMALL', name: null })).deps)).name, '');
  assert.deepEqual(await fetchHall(respond(200, ok(null)).deps), EMPTY_HALL);
});

test('알 수 없는 응답이나 실패는 빈 값으로 넘기지 않는다', async () => {
  for (const [status, body] of [[200, ok({})], [200, ok({ mood: 'X', size: 'SMALL' })], [500, { success: false }],
    [401, { success: false, code: 'AUTH4011' }]]) {
    await assert.rejects(fetchHall(respond(status, body).deps), error => error instanceof ApiError);
  }
});

test('홀을 저장할 때 이름의 앞뒤 공백을 지우고, 비었으면 null로 보낸다', async () => {
  for (const [name, sent] of [['  더채플 ', '더채플'], ['   ', null], ['', null]]) {
    const { calls, deps } = respond(200, ok({ hallId: 1 }));
    await saveHall({ mood: 'OUTDOOR', size: 'MEDIUM', name }, deps);
    assert.equal(calls[0].url, '/api/me/hall');
    assert.equal(calls[0].options.method, 'PUT');
    assert.deepEqual(JSON.parse(calls[0].options.body), { mood: 'OUTDOOR', size: 'MEDIUM', name: sent });
  }
  await assert.rejects(saveHall({ mood: 'DARK', size: 'SMALL', name: '' }, respond(400, { success: false, code: 'COMMON400' }).deps),
    error => error.code === 'COMMON400');
});

test('분위기와 크기는 필수이고 이름은 100자까지다', () => {
  assert.match(invalidHall(EMPTY_HALL), /분위기와 크기/);
  assert.match(invalidHall({ mood: 'DARK', size: null, name: '' }), /분위기와 크기/);
  const chosen = { mood: 'DARK', size: 'SMALL' };
  assert.equal(invalidHall({ ...chosen, name: '' }), null);
  // 이모지처럼 두 칸을 차지하는 글자도 한 글자로 센다.
  assert.equal(invalidHall({ ...chosen, name: ` ${'💒'.repeat(100)} ` }), null);
  assert.match(invalidHall({ ...chosen, name: '가'.repeat(101) }), /100자/);
});
