import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOKEN_KEY } from '../src/auth/google.js';
import { fetchMe, invalidNickname, saveNickname } from '../src/member/api.js';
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

test('내 정보에서 닉네임과 용어 설명 기본값을 한 번에 읽는다', async () => {
  const { calls, deps } = respond(200, ok({ userId: 1, nickname: '다운', terminologyEnabled: false, hasHall: true }));
  assert.deepEqual(await fetchMe(deps), { nickname: '다운', terminologyEnabled: false });
  assert.deepEqual(calls.map(call => call.url), ['/api/me']);
  for (const data of [null, { nickname: '다운' }, { terminologyEnabled: true }]) {
    await assert.rejects(fetchMe(respond(200, ok(data)).deps), ApiError);
  }
});

test('닉네임은 앞뒤 공백을 지워 그 값만 보내고, 저장된 값을 돌려받는다', async () => {
  const { calls, deps } = respond(200, ok({ userId: 1, nickname: '새 이름', terminologyEnabled: true }));
  assert.equal(await saveNickname('  새 이름 ', deps), '새 이름');
  assert.equal(calls[0].url, '/api/me');
  assert.equal(calls[0].options.method, 'PATCH');
  assert.deepEqual(JSON.parse(calls[0].options.body), { nickname: '새 이름' });
  await assert.rejects(saveNickname('이름', respond(400, { success: false, code: 'COMMON400' }).deps),
    error => error.code === 'COMMON400');
});

test('닉네임은 공백을 뺀 1~20자다', () => {
  for (const name of ['가', '가'.repeat(20), '👰'.repeat(20), `  ${'가'.repeat(20)}  `]) {
    assert.equal(invalidNickname(name), null, name);
  }
  for (const name of ['', '   ', '가'.repeat(21)]) assert.match(invalidNickname(name), /1~20자/);
});
