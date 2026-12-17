import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';
import { TOKEN_KEY } from '../src/auth/google.js';
import { heldDraft, holdDraft } from '../src/fitting/draft.js';
import { withdraw } from '../src/member/api.js';
import { TERMS_KEY } from '../src/taste/terms.js';

let server;
let leaveWithdraw;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-withdraw-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ leaveWithdraw } = await server.ssrLoadModule('/src/member/Withdraw.jsx'));
});

after(async () => { await server?.close(); });

const MINE = ['fitting-draft-v2:1', 'base-pending:1', 'taste-report:1'];
const OTHERS = ['fitting-draft-v2:2', 'base-pending:2', 'taste-report:2'];
const session = (userId, name = 'a') => JSON.stringify({ accessToken: name, refreshToken: name + '-r', userId });

function memory(entries) {
  const items = new Map(entries);
  return {
    items,
    getItem: key => items.get(key) ?? null,
    setItem: (key, value) => items.set(key, String(value)),
    removeItem: key => items.delete(key),
  };
}

function setup(respond) {
  const tab = memory([[TOKEN_KEY, session(1)], ...[...MINE, ...OTHERS].map(key => [key, '1'])]);
  const local = memory([[TERMS_KEY, 'false'], ['guide-tour-v1:1', 'seen'], ['guide-tour-v1:2', 'seen']]);
  const calls = [];
  const fetch = async (path, options) => {
    calls.push([options.method, path]);
    return respond(path, calls.length);
  };
  return { tab, local, calls, deps: { getStorage: () => tab, getLocalStorage: () => local, fetch } };
}

const ok = () => Response.json({ success: true, code: 'COMMON200', data: null });
const status = code => () => Response.json({ success: false }, { status: code });
const untouched = ({ tab, local }) => {
  for (const key of [...MINE, ...OTHERS]) assert.ok(tab.items.has(key), key);
  assert.equal(local.items.get(TERMS_KEY), 'false');
};

test('탈퇴하면 토큰·초안·대기 키·용어 설정을 지우고 다른 회원의 기록은 남긴다', async () => {
  const state = setup(ok);
  holdDraft('fitting-draft-v2:1', { shopName: '보관' });
  assert.equal(await withdraw(state.deps), 'done');
  assert.deepEqual(state.calls, [['DELETE', '/api/me']]);
  assert.deepEqual([...state.tab.items.keys()], OTHERS);
  assert.equal(state.local.items.has(TERMS_KEY), false);
  assert.equal(heldDraft('fitting-draft-v2:1'), undefined);
});

test('회원 번호가 없는 구버전 로그인은 그 세션의 초안을 지운다', async () => {
  const state = setup(ok);
  state.tab.items.set(TOKEN_KEY, JSON.stringify({ accessToken: 'old', draftSessionId: 's1' }));
  state.tab.items.set('fitting-draft-v2:session:s1', '1');
  assert.equal(await withdraw(state.deps), 'done');
  assert.equal(state.tab.items.has('fitting-draft-v2:session:s1'), false);
  assert.equal(state.tab.items.has(TOKEN_KEY), false);
});

test('401이면 토큰만 지우고 초안과 설정은 남긴다', async () => {
  // 갱신이 거절된 경우와, 갱신에 성공한 뒤 다시 보낸 요청이 401인 경우.
  const refused = setup(status(401));
  const retried = setup((path, count) => (count === 2
    ? Response.json({ data: { accessToken: 'b', refreshToken: 'b-r' } })
    : status(401)()));
  for (const state of [refused, retried]) {
    assert.equal(await withdraw(state.deps), 'login');
    assert.equal(state.tab.items.has(TOKEN_KEY), false);
    untouched(state);
  }
  assert.equal(retried.calls.length, 3);
});

test('서버 오류와 네트워크 오류에는 세션을 유지하고 다시 시도할 수 있다', async () => {
  for (const respond of [status(500), () => { throw new TypeError('network'); }]) {
    let fail = true;
    const state = setup(path => (fail ? respond(path) : ok()));
    assert.equal(await withdraw(state.deps), 'failed');
    assert.equal(state.tab.items.get(TOKEN_KEY), session(1));
    untouched(state);
    fail = false;
    assert.equal(await withdraw(state.deps), 'done');
    assert.equal(state.calls.length, 2);
  }
});

test('응답 전에 다시 눌러도 요청은 한 번만 보내고 결과를 같이 받는다', async () => {
  let respond;
  const state = setup(() => new Promise(resolve => { respond = resolve; }));
  const first = withdraw(state.deps);
  const second = withdraw(state.deps);
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(state.calls.length, 1);
  respond(ok());
  assert.deepEqual(await Promise.all([first, second]), ['done', 'done']);
});

test('응답 전에 다른 계정으로 로그인했으면 그 토큰과 설정은 남기고 탈퇴한 회원의 기록만 지운다', async () => {
  for (const [response, result] of [[ok, 'done'], [status(401), 'login']]) {
    let respond;
    const state = setup(() => new Promise(resolve => { respond = resolve; }));
    const pending = withdraw(state.deps);
    state.tab.items.set(TOKEN_KEY, session(2, 'next'));
    respond(response());
    assert.equal(await pending, result);
    assert.equal(state.tab.items.get(TOKEN_KEY), session(2, 'next'));
    assert.equal(state.local.items.get(TERMS_KEY), 'false');
    for (const key of OTHERS) assert.ok(state.tab.items.has(key), key);
    for (const key of MINE) assert.equal(state.tab.items.has(key), result === 'login', key);
    assert.equal(state.calls.length, 1);
  }
});

test('화면을 벗어난 뒤에 응답이 와도 정리하고 로그인 화면으로 이동한다', async () => {
  let respond;
  const state = setup(() => new Promise(resolve => { respond = resolve; }));
  const moves = [];
  const failures = [];
  const pending = leaveWithdraw((path, options) => moves.push([path, options]), () => failures.push(true),
    () => withdraw(state.deps));
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(moves, []);
  respond(ok());
  assert.equal(await pending, true);
  assert.equal(state.tab.items.has(TOKEN_KEY), false);
  assert.deepEqual(moves, [['/', { replace: true }]]);
  assert.deepEqual(failures, []);
});

test('401은 다시 로그인 안내를 넘겨 이동하고, 실패는 이동하지 않는다', async () => {
  const moves = [];
  const failures = [];
  const navigate = (path, options) => moves.push([path, options]);
  await leaveWithdraw(navigate, () => failures.push(true), async () => 'login');
  assert.deepEqual(moves, [['/', { replace: true, state: { relogin: true } }]]);
  await leaveWithdraw(navigate, () => failures.push(true), async () => 'failed');
  assert.equal(moves.length, 1);
  assert.deepEqual(failures, [true]);
});

test('탈퇴하면 그 회원의 가이드 본 기록만 지우고, 로그인 만료(401)에서는 남긴다', async () => {
  const done = setup(ok);
  assert.equal(await withdraw(done.deps), 'done');
  assert.deepEqual([...done.local.items.keys()], ['guide-tour-v1:2']);

  const expired = setup(status(401));
  assert.equal(await withdraw(expired.deps), 'login');
  assert.equal(expired.local.items.get('guide-tour-v1:1'), 'seen');
});
