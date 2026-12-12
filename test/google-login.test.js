import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildAuthUrl, completeGoogleLogin, startPath, TOKEN_KEY } from '../src/auth/google.js';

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

test('code와 redirectUri를 보내고 토큰을 저장한다', async () => {
  const storage = memoryStorage();
  let request;
  const login = await completeGoogleLogin({
    search: '?code=c1&state=abc', origin, storage,
    fetch: async (url, options) => {
      request = { url, body: JSON.parse(options.body) };
      return reply({ success: true, data: { accessToken: 'a', refreshToken: 'r', isNewUser: false, user: { userId: 1, nickname: '민지' }, hasBaseDesign: false } })();
    },
  });
  assert.deepEqual(request, { url: '/api/auth/google', body: { code: 'c1', redirectUri } });
  assert.deepEqual(login, { isNewUser: false, nickname: '민지', hasBaseDesign: false });
  assert.deepEqual(JSON.parse(storage.getItem(TOKEN_KEY)), { accessToken: 'a', refreshToken: 'r' });
});

test('state가 다르거나 저장된 state가 없으면 거부한다', async () => {
  for (const storage of [memoryStorage(), memoryStorage({})]) {
    await assert.rejects(
      completeGoogleLogin({ search: '?code=c1&state=other', origin, storage, fetch: neverFetch }),
      /확인할 수 없습니다/,
    );
  }
});

test('로그인 취소를 안내한다', async () => {
  await assert.rejects(
    completeGoogleLogin({ search: '?error=access_denied&state=abc', origin, storage: memoryStorage(), fetch: neverFetch }),
    /취소/,
  );
});

test('AUTH4001과 서버 연결 실패를 안내한다', async () => {
  const run = (fetch) => completeGoogleLogin({ search: '?code=c1&state=abc', origin, storage: memoryStorage(), fetch });
  await assert.rejects(run(reply({ success: false, code: 'AUTH4001' })), /만료됐거나 잘못/);
  await assert.rejects(run(async () => { throw new TypeError('network'); }), /잠시 후/);
});

test('기본 시안 유무로 시작 화면을 정한다', () => {
  assert.equal(startPath({ hasBaseDesign: true }), '/home');
  assert.equal(startPath({ hasBaseDesign: false }), '/taste');
});
