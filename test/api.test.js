import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFetch, readAccessToken } from '../src/auth/api.js';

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
