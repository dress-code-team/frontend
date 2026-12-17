import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFetch, clearSession, currentSession, logout, readAccessToken } from '../src/auth/api.js';
import { createFitting } from '../src/fitting/review.js';
import { saveBaseDesign } from '../src/taste/api.js';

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

test('로그아웃을 서버에 알리지 못하면 토큰을 두고 unreachable을 돌려준다', async () => {
  const offline = backend();
  assert.equal(await logout({ ...offline.deps, fetch: async () => { throw new TypeError('offline'); } }), 'unreachable');
  assert.equal(offline.saved().accessToken, 'old');

  // 갱신 중 서버 오류, 갱신 중 연결 오류, 로그아웃 자체의 서버 오류도 알리지 못한 것이다.
  const down = backend({ refresh: ({ reply }) => reply(503) });
  assert.equal(await logout(down.deps), 'unreachable');
  assert.equal(down.saved().refreshToken, 'r1');

  const dropped = backend({ refresh: () => { throw new TypeError('offline'); } });
  assert.equal(await logout(dropped.deps), 'unreachable');
  assert.equal(dropped.saved().refreshToken, 'r1');

  const broken = backend({ session: { accessToken: 'new', refreshToken: 'r2', userId: 7 } });
  const failing = { ...broken.deps, fetch: async () => Response.json({ success: false }, { status: 500 }) };
  assert.equal(await logout(failing), 'unreachable');
  assert.equal(broken.saved().accessToken, 'new');
});

test('알리지 못한 로그아웃은 시작할 때의 세션일 때만 clearSession으로 지운다', async () => {
  const api = backend();
  const mark = currentSession(api.deps.getStorage);
  assert.equal(clearSession(mark, api.deps.getStorage), true);
  assert.equal(api.saved(), null);

  // 기다리는 동안 다른 계정이 로그인했으면 지우지 않는다.
  const swapped = backend();
  const early = currentSession(swapped.deps.getStorage);
  login(swapped, other);
  assert.equal(clearSession(early, swapped.deps.getStorage), false);
  assert.deepEqual(swapped.saved(), other);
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

// ---- 응답을 기다리는 동안 로그인 세션이 바뀌는 경우 (PR #47 리뷰) ----

const other = { accessToken: 'b-access', refreshToken: 'b-refresh', userId: 8 };
const login = (api, session) => api.storage.setItem('auth-tokens', JSON.stringify(session));
const usedTokens = api => api.calls.map(call => new Headers(call.options.headers).get('Authorization'));
const postsTo = (api, path) => api.calls.filter(call => call.url === '/api' + path && call.options.method === 'POST');
const draft = { shopName: '웨딩샵', rating: 5 };

// 호출 하나를 가로채 응답이 돌아오기 직전에 저장소를 다른 계정으로 바꾼다.
function swapBefore(api, matches, session = other) {
  return {
    ...api.deps,
    fetch: async (url, options) => {
      const response = await api.deps.fetch(url, options);
      if (matches(url, options)) login(api, session);
      return response;
    },
  };
}

test('401을 받기 직전에 다른 계정으로 바뀌면 이전 요청을 다시 보내지 않는다 (피팅 저장)', async () => {
  const api = backend({ session: { accessToken: 'old', refreshToken: 'r1', userId: 7 } });
  const deps = swapBefore(api, url => url === '/api/me/fittings');
  const response = await createFitting(draft, (path, options) => apiFetch(path, options, deps));
  assert.equal(response.status, 401);
  assert.equal(postsTo(api, '/me/fittings').length, 1);
  assert.equal(api.count('/auth/refresh'), 0);
  assert.equal(usedTokens(api).includes('Bearer b-access'), false);
  assert.deepEqual(api.saved(), other);
});

test('갱신 응답이 도착하기 직전에 다른 계정으로 바뀌면 이전 요청을 다시 보내지 않는다 (피팅 저장)', async () => {
  const api = backend({
    session: { accessToken: 'old', refreshToken: 'r1', userId: 7 },
    refresh: ({ renewed, storage }) => {
      storage.setItem('auth-tokens', JSON.stringify(other));
      return renewed();
    },
  });
  const response = await createFitting(draft, (path, options) => apiFetch(path, options, api.deps));
  assert.equal(response.status, 401);
  assert.equal(postsTo(api, '/me/fittings').length, 1);
  assert.equal(usedTokens(api).includes('Bearer b-access'), false);
  assert.equal(usedTokens(api).includes('Bearer new'), false);
  // 이전 계정의 갱신 결과가 새 계정의 저장소를 덮어쓰지 않는다.
  assert.deepEqual(api.saved(), other);
});

test('같은 세션의 늦은 401은 갱신 없이 새 토큰으로 한 번 다시 보낸다 (피팅 저장)', async () => {
  const api = backend();
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const deps = {
    ...api.deps,
    fetch: async (url, options) => {
      if (url === '/api/me/fittings' && options.headers.get('Authorization') === 'Bearer old') await slow;
      return api.deps.fetch(url, options);
    },
  };
  const late = createFitting(draft, (path, options) => apiFetch(path, options, deps));
  await apiFetch('/a', {}, deps);
  release();
  assert.equal((await late).status, 200);
  assert.equal(postsTo(api, '/me/fittings').length, 2);
  assert.equal(api.count('/auth/refresh'), 1);
  assert.equal(usedTokens(api).at(-1), 'Bearer new');
});

test('401을 받기 직전에 다른 계정으로 바뀌면 기본 시안도 다시 저장하지 않는다 (05)', async () => {
  const api = backend({ session: { accessToken: 'old', refreshToken: 'r1', userId: 7 } });
  const deps = swapBefore(api, url => url === '/api/designs');
  await assert.rejects(saveBaseDesign([1, 2], '', deps), { status: 401 });
  assert.equal(postsTo(api, '/designs').length, 1);
  assert.equal(api.count('/auth/refresh'), 0);
  assert.equal(usedTokens(api).includes('Bearer b-access'), false);
});

test('갱신 응답이 도착하기 직전에 다른 계정으로 바뀌면 기본 시안도 다시 저장하지 않는다 (05)', async () => {
  const api = backend({
    session: { accessToken: 'old', refreshToken: 'r1', userId: 7 },
    refresh: ({ renewed, storage }) => {
      storage.setItem('auth-tokens', JSON.stringify(other));
      return renewed();
    },
  });
  await assert.rejects(saveBaseDesign([1, 2], '', api.deps), { status: 401 });
  assert.equal(postsTo(api, '/designs').length, 1);
  assert.equal(usedTokens(api).includes('Bearer new'), false);
  assert.deepEqual(api.saved(), other);
});

test('같은 세션의 늦은 401은 기본 시안도 새 토큰으로 한 번 다시 저장한다 (05)', async () => {
  const api = backend();
  const data = await saveBaseDesign([1, 2], '', api.deps).catch(error => error);
  // 모의 백엔드는 본문을 돌려주지 않아 응답 검증에서 실패하지만, 요청은 갱신 뒤 한 번만 다시 갔다.
  assert.ok(data);
  assert.equal(postsTo(api, '/designs').length, 2);
  assert.equal(api.count('/auth/refresh'), 1);
  assert.equal(usedTokens(api).at(-1), 'Bearer new');
});

test('로그아웃이 200으로 끝난 뒤 새 계정이 저장돼도 새 로그인 정보를 지우지 않는다', async () => {
  const api = backend({ session: { accessToken: 'new', refreshToken: 'r2', userId: 7 } });
  const deps = swapBefore(api, url => url === '/api/auth/logout');
  assert.equal(await logout(deps), true);
  assert.deepEqual(api.saved(), other);
});

test('같은 계정으로 다시 로그인해도 늦게 끝난 로그아웃이 새 세션을 지우지 않는다', async () => {
  const api = backend({ session: { accessToken: 'new', refreshToken: 'r2', userId: 7 } });
  const relogin = { accessToken: 'again', refreshToken: 'r-again', userId: 7 };
  const deps = swapBefore(api, url => url === '/api/auth/logout', relogin);
  assert.equal(await logout(deps), true);
  assert.deepEqual(api.saved(), relogin);
});

test('로그아웃 도중 같은 세션의 토큰만 갱신되면 정상적으로 지운다', async () => {
  const api = backend();
  const [loggedOut, other401] = await Promise.all([logout(api.deps), apiFetch('/a', {}, api.deps)]);
  assert.equal(loggedOut, true);
  assert.equal(other401.status, 200);
  assert.equal(api.count('/auth/refresh'), 1);
  assert.equal(api.saved(), null);
});

test('갱신 뒤 다시 보낸 로그아웃이 401이면 새 토큰을 두고 rejected를 돌려준다', async () => {
  const api = backend();
  const deps = {
    ...api.deps,
    fetch: async (url, options) => {
      if (url === '/api/auth/logout') {
        api.calls.push({ url, options });
        return Response.json({ success: false, code: 'AUTH4011' }, { status: 401 });
      }
      return api.deps.fetch(url, options);
    },
  };
  assert.equal(await logout(deps), 'rejected');
  assert.deepEqual(api.calls.map(c => c.url), ['/api/auth/logout', '/api/auth/refresh', '/api/auth/logout']);
  assert.deepEqual(api.saved(), { accessToken: 'new', refreshToken: 'r2', userId: 7 });
  // 새 토큰이 남아 있으므로 다시 시도할 수 있다.
  assert.equal(await logout(api.deps), true);
  assert.equal(api.saved(), null);
});

test('기본 시안의 글을 지우고 저장하면 freeText를 보내지 않는다', async () => {
  let body;
  await saveBaseDesign([11], '', {
    getStorage: () => ({ getItem: () => null }),
    fetch: async (url, options) => {
      body = JSON.parse(options.body);
      return Response.json({ success: true, data: { designId: 9 } }, { status: 201 });
    },
  });
  assert.deepEqual(body, { usage: 'BASE', tagIds: [11] });
});
