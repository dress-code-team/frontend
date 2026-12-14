import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFetch, logout, readAccessToken } from '../src/auth/api.js';

const storage = (value) => () => ({ getItem: () => value });
const capture = async (url, options) => ({ url, options });

test('저장한 액세스 토큰을 Authorization 헤더에 붙인다', async () => {
  const { url, options } = await apiFetch(
    '/feedbacks',
    { method: 'POST', headers: { 'Content-Type': 'application/json' } },
    { getStorage: storage('{"accessToken":"a","refreshToken":"r"}'), fetch: capture },
  );
  assert.equal(url, '/api/feedbacks');
  assert.equal(options.method, 'POST');
  assert.equal(options.headers.get('Authorization'), 'Bearer a');
  assert.equal(options.headers.get('Content-Type'), 'application/json');
});

test('토큰이 없으면 Authorization 헤더를 붙이지 않는다', async () => {
  const { options } = await apiFetch('/style-tags', {}, { getStorage: storage(null), fetch: capture });
  assert.equal(options.headers.has('Authorization'), false);
});

test('저장소가 차단됐거나 값이 깨졌으면 토큰이 없는 것으로 본다', () => {
  assert.equal(readAccessToken(() => { throw new Error('SecurityError'); }), null);
  assert.equal(readAccessToken(storage('{')), null);
});

// 저장소와 백엔드를 흉내 낸다. 'new' 액세스 토큰만 유효하다.
function backend({ refresh, session = { accessToken: 'old', refreshToken: 'r1', userId: 7 } } = {}) {
  const items = new Map([['auth-tokens', JSON.stringify(session)]]);
  const calls = [];
  const storage = {
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, value),
    removeItem: key => items.delete(key),
  };
  const reply = (status, data) => Response.json({ success: status === 200, data }, { status });
  const renewed = () => reply(200, { accessToken: 'new', refreshToken: 'r2' });
  return {
    calls,
    storage,
    saved: () => JSON.parse(storage.getItem('auth-tokens')),
    count: path => calls.filter(call => call.url === '/api' + path).length,
    deps: {
      getStorage: () => storage,
      fetch: async (url, options) => {
        calls.push({ url, options });
        if (url === '/api/auth/refresh') return (refresh ?? renewed)({ reply, renewed, storage, body: JSON.parse(options.body) });
        return options.headers.get('Authorization') === 'Bearer new' ? reply(200, url) : reply(401);
      },
    },
  };
}

test('401이면 토큰을 갱신하고 원래 요청을 그대로 한 번 다시 보낸다', async () => {
  const api = backend({ session: { accessToken: 'old', refreshToken: 'r1', userId: 7, draftSessionId: 'd' } });
  const response = await apiFetch('/me/fittings', { method: 'POST', body: '{"rating":5}' }, api.deps);
  assert.equal(response.status, 200);
  assert.deepEqual(api.calls.map(c => c.url), ['/api/me/fittings', '/api/auth/refresh', '/api/me/fittings']);
  assert.equal(api.calls[1].options.body, '{"refreshToken":"r1"}');
  assert.equal(api.calls[2].options.body, '{"rating":5}');
  assert.deepEqual(api.saved(), { accessToken: 'new', refreshToken: 'r2', userId: 7, draftSessionId: 'd' });
});

test('동시에 여러 요청이 401이어도 갱신은 한 번만 한다', async () => {
  const api = backend();
  const responses = await Promise.all(['/a', '/b', '/c'].map(path => apiFetch(path, {}, api.deps)));
  assert.deepEqual(responses.map(r => r.status), [200, 200, 200]);
  assert.equal(api.count('/auth/refresh'), 1);
});

test('갱신이 끝난 뒤에 도착한 401은 다시 갱신하지 않고 저장된 토큰을 쓴다', async () => {
  const api = backend();
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const fetch = async (url, options) => {
    if (url === '/api/slow' && options.headers.get('Authorization') === 'Bearer old') await slow;
    return api.deps.fetch(url, options);
  };
  const deps = { ...api.deps, fetch };
  const late = apiFetch('/slow', {}, deps);
  await apiFetch('/a', {}, deps);
  release();
  assert.equal((await late).status, 200);
  assert.equal(api.count('/auth/refresh'), 1);
});

test('갱신이 거절되면 토큰을 지우고 401을 돌려준다', async () => {
  const api = backend({ refresh: ({ reply }) => reply(401) });
  const responses = await Promise.all(['/a', '/b'].map(path => apiFetch(path, {}, api.deps)));
  assert.deepEqual(responses.map(r => r.status), [401, 401]);
  assert.equal(api.saved(), null);
  assert.equal(api.count('/auth/refresh'), 1);
});

test('갱신 중 서버 오류나 연결 오류에는 토큰을 남기고, 다음 요청에서 다시 갱신한다', async () => {
  let attempt = 0;
  const api = backend({ refresh: ({ reply, renewed }) => {
    attempt += 1;
    if (attempt === 1) throw new TypeError('offline');
    return attempt === 2 ? reply(503) : renewed();
  } });
  await assert.rejects(apiFetch('/a', {}, api.deps), /offline/);
  assert.equal(api.saved().refreshToken, 'r1');
  const failed = await Promise.all(['/a', '/b'].map(path => apiFetch(path, {}, api.deps)));
  assert.deepEqual(failed.map(r => r.status), [503, 503]);
  // 함께 기다린 요청이 각자 본문을 읽을 수 있다.
  for (const response of failed) assert.equal((await response.json()).success, false);
  assert.equal(api.saved().refreshToken, 'r1');
  assert.equal((await apiFetch('/a', {}, api.deps)).status, 200);
});

test('리프레시 토큰이 없으면 401을 그대로 돌려준다', async () => {
  const api = backend({ session: { accessToken: 'old' } });
  assert.equal((await apiFetch('/a', {}, api.deps)).status, 401);
  assert.equal(api.calls.length, 1);
});

test('액세스 토큰이 만료된 상태의 로그아웃은 갱신한 뒤 서버 세션을 지운다', async () => {
  const api = backend();
  assert.equal(await logout(api.deps), true);
  assert.deepEqual(api.calls.map(c => c.url), ['/api/auth/logout', '/api/auth/refresh', '/api/auth/logout']);
  assert.equal(api.calls[2].options.headers.get('Authorization'), 'Bearer new');
  assert.equal(api.saved(), null);
});

test('이미 끝난 세션의 로그아웃은 토큰을 지운다', async () => {
  const api = backend({ refresh: ({ reply }) => reply(401) });
  assert.equal(await logout(api.deps), true);
  assert.equal(api.saved(), null);
});

test('로그아웃을 서버에 알리지 못하면 토큰을 두고 실패를 알린다', async () => {
  const offline = backend();
  assert.equal(await logout({ ...offline.deps, fetch: async () => { throw new TypeError('offline'); } }), false);
  assert.equal(offline.saved().accessToken, 'old');

  const down = backend({ refresh: ({ reply }) => reply(503) });
  assert.equal(await logout(down.deps), false);
  assert.equal(down.saved().refreshToken, 'r1');
});

test('갱신하는 동안 로그아웃했으면 새 토큰을 저장하지 않고 다시 보내지 않는다', async () => {
  const api = backend({ refresh: ({ renewed, storage }) => {
    storage.removeItem('auth-tokens');
    return renewed();
  } });
  assert.equal((await apiFetch('/a', {}, api.deps)).status, 401);
  assert.equal(api.saved(), null);
  assert.equal(api.count('/a'), 1);
});
