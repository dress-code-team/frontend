import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAuthUrl, completeGoogleLogin, startGoogleLogin, startPath, TOKEN_KEY } from '../src/auth/google.js';

const origin = 'http://localhost:5173';
const redirectUri = `${origin}/auth/google/callback`;

function memoryStorage(entries = { 'google-oauth-state': 'abc' }) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, value),
    removeItem: (key) => map.delete(key),
  };
}

function reply(body) {
  return async () => ({ json: async () => body });
}

const neverFetch = async () => assert.fail('백엔드를 호출하면 안 된다');

test('구글 인증 주소에 redirectUri와 state를 담는다', () => {
  const url = new URL(buildAuthUrl(origin, 'abc'));
  assert.equal(url.searchParams.get('redirect_uri'), redirectUri);
  assert.equal(url.searchParams.get('response_type'), 'code');
  assert.equal(url.searchParams.get('state'), 'abc');
});

test('재로그인 시 회원 ID와 새 토큰을 저장하고 같은 회원의 초안을 유지한다', async () => {
  const storage = memoryStorage();
  storage.setItem(TOKEN_KEY, JSON.stringify({ accessToken: 'old', userId: 1 }));
  storage.setItem('fitting-draft-v2:1', '{"shopName":"이전 샵"}');
  let request;
  const login = await completeGoogleLogin({
    search: '?code=c1&state=abc', origin, getStorage: () => storage,
    fetch: async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return reply({ success: true, data: { accessToken: 'a', refreshToken: 'r', isNewUser: false, user: { userId: 1, nickname: '민지' }, hasBaseDesign: false } })();
    },
  });
  assert.deepEqual(request, { url: '/api/auth/google', body: { code: 'c1', redirectUri } });
  assert.deepEqual(login, { isNewUser: false, nickname: '민지', hasBaseDesign: false });
  assert.deepEqual(JSON.parse(storage.getItem(TOKEN_KEY)), { accessToken: 'a', refreshToken: 'r', userId: 1 });
  assert.equal(storage.getItem('fitting-draft-v2:1'), '{"shopName":"이전 샵"}');
});

test('state가 다르거나 저장된 state가 없으면 거부한다', async () => {
  for (const storage of [memoryStorage(), memoryStorage({})]) {
    await assert.rejects(
      completeGoogleLogin({ search: '?code=c1&state=other', origin, getStorage: () => storage, fetch: neverFetch }),
      /확인할 수 없습니다/,
    );
  }
});

test('로그인 취소를 안내한다', async () => {
  await assert.rejects(
    completeGoogleLogin({ search: '?error=access_denied&state=abc', origin, getStorage: () => memoryStorage(), fetch: neverFetch }),
    /취소/,
  );
});

test('AUTH4001과 서버 연결 실패를 안내한다', async () => {
  const run = (fetch) => completeGoogleLogin({ search: '?code=c1&state=abc', origin, getStorage: () => memoryStorage(), fetch });
  await assert.rejects(run(reply({ success: false, code: 'AUTH4001' })), /만료됐거나 잘못/);
  await assert.rejects(run(async () => { throw new TypeError('network'); }), /잠시 후/);
});

test('기본 시안 유무로 시작 화면을 정한다', () => {
  assert.equal(startPath({ hasBaseDesign: true }), '/home');
  assert.equal(startPath({ hasBaseDesign: false }), '/taste/intro');
  // 가입 여부는 보지 않는다.
  for (const isNewUser of [true, false]) {
    assert.equal(startPath({ hasBaseDesign: false, isNewUser }), '/taste/intro');
    assert.equal(startPath({ hasBaseDesign: true, isNewUser }), '/home');
  }
});

test('로그인 값이 없으면 예외 없이 홈을 돌려준다', () => {
  assert.equal(startPath(null), '/home');
  assert.equal(startPath(undefined), '/home');
});

test('이전 콜백을 거절해도 진행 중인 로그인은 성공하고, state는 한 번만 쓴다', async () => {
  const storage = memoryStorage({ 'google-oauth-state': 'current' });
  const fetch = reply({ success: true, data: { accessToken: 'a', refreshToken: 'r', isNewUser: false, user: { nickname: '민지' }, hasBaseDesign: false } });
  const run = (state) => completeGoogleLogin({ search: `?code=c1&state=${state}`, origin, getStorage: () => storage, fetch });
  await assert.rejects(run('old'), /확인할 수 없습니다/);
  assert.equal((await run('current')).nickname, '민지');
  await assert.rejects(run('current'), /확인할 수 없습니다/);
});

test('일치하는 취소 콜백도 state를 소비한다', async () => {
  const storage = memoryStorage();
  await assert.rejects(
    completeGoogleLogin({ search: '?error=access_denied&state=abc', origin, getStorage: () => storage, fetch: neverFetch }),
    /취소/,
  );
  assert.equal(storage.getItem('google-oauth-state'), null);
});

test('저장소가 차단되면 로그인 시작과 콜백에서 허용 방법을 안내한다', async () => {
  const blocked = () => { throw new DOMException('blocked', 'SecurityError'); };
  const browser = {
    get sessionStorage() { return blocked(); },
    location: { origin, assign: () => assert.fail('이동하면 안 된다') },
  };
  assert.throws(() => startGoogleLogin(browser), /사이트 데이터 저장을 허용/);
  await assert.rejects(
    completeGoogleLogin({ search: '?code=c1&state=abc', origin, getStorage: blocked, fetch: neverFetch }),
    /사이트 데이터 저장을 허용/,
  );
});
