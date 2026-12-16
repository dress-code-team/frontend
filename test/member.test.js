import assert from 'node:assert/strict';
import { test } from 'node:test';
import { TOKEN_KEY } from '../src/auth/google.js';
import { fetchMe, invalidNickname, saveNickname, signOut } from '../src/member/api.js';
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

// 로그아웃 정책: 서버가 끝내든 알리지 못하든 거절하든 이 기기의 토큰은 지운다. 다른 계정으로 바뀌었으면 건드리지 않는다.
function session(logoutReply) {
  const items = new Map([[TOKEN_KEY, JSON.stringify({ accessToken: 'old', refreshToken: 'r1', userId: 7 })]]);
  const storage = {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  };
  const calls = [];
  const fetch = async (url, options) => {
    calls.push(url);
    if (url === '/api/auth/refresh') {
      return Response.json({ success: true, data: { accessToken: 'new', refreshToken: 'r2' } });
    }
    return logoutReply(options.headers.get('Authorization'));
  };
  return { calls, items, tokens: () => JSON.parse(items.get(TOKEN_KEY) ?? 'null'), deps: { getStorage: () => storage, fetch } };
}

test('로그아웃이 끝나면 토큰을 지우고 완료로 본다', async () => {
  const done = session(token => (token === 'Bearer new' ? Response.json({ success: true }) : new Response(null, { status: 401 })));
  assert.equal(await signOut(done.deps), 'done');
  assert.equal(done.tokens(), null);
});

test('서버에 알리지 못해도 토큰을 지우고 완료로 본다', async () => {
  const offline = session(() => { throw new TypeError('offline'); });
  assert.equal(await signOut(offline.deps), 'done');
  assert.equal(offline.tokens(), null);

  const down = session(() => Response.json({ success: false }, { status: 500 }));
  assert.equal(await signOut(down.deps), 'done');
  assert.equal(down.tokens(), null);
});

test('갱신한 뒤에도 거절되면 새 토큰까지 지우고 완료로 본다', async () => {
  const rejected = session(() => Response.json({ success: false, code: 'AUTH4011' }, { status: 401 }));
  assert.equal(await signOut(rejected.deps), 'done');
  assert.deepEqual(rejected.calls, ['/api/auth/logout', '/api/auth/refresh', '/api/auth/logout']);
  assert.equal(rejected.tokens(), null);
});

test('거절된 로그아웃 도중 다른 계정으로 바뀌었으면 그 계정은 지우지 않는다', async () => {
  const swapped = JSON.stringify({ accessToken: 'other', refreshToken: 'r9', userId: 8 });
  let box;
  box = session(() => {
    box.items.set(TOKEN_KEY, swapped);
    return Response.json({ success: false, code: 'AUTH4011' }, { status: 401 });
  });
  assert.equal(await signOut(box.deps), 'done');
  assert.equal(box.items.get(TOKEN_KEY), swapped);
});
