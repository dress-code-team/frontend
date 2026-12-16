import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createServer } from 'vite';
import { TOKEN_KEY } from '../src/auth/google.js';
import { signOut } from '../src/member/api.js';

let server;
let leaveAccount;
let LOGIN_PATH;
let adoptServerHelp;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-leave-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ leaveAccount, LOGIN_PATH, adoptServerHelp } = await server.ssrLoadModule('/src/member/MyPage.jsx'));
});

after(async () => { await server?.close(); });

test('로그아웃 응답이 늦어 마이페이지를 떠난 뒤에 끝나도 로그인 화면으로 이동한다', async () => {
  const items = new Map([[TOKEN_KEY, JSON.stringify({ accessToken: 'a', refreshToken: 'r', userId: 1 })]]);
  const storage = { getItem: key => items.get(key) ?? null, removeItem: key => items.delete(key) };
  let respond;
  const fetch = () => new Promise(resolve => { respond = resolve; });
  const moves = [];
  const failures = [];
  const pending = leaveAccount((path, options) => moves.push([path, options]), () => failures.push(true),
    () => signOut({ getStorage: () => storage, fetch }));

  // 응답을 기다리는 동안 사용자가 다른 탭으로 이동해 이 화면이 사라진 상황. 이동은 아직 없다.
  await new Promise(resolve => setImmediate(resolve));
  assert.deepEqual(moves, []);
  assert.ok(items.has(TOKEN_KEY));

  respond(Response.json({ success: true }));
  assert.equal(await pending, true);
  assert.equal(items.has(TOKEN_KEY), false);
  assert.deepEqual(moves, [[LOGIN_PATH, { replace: true }]]);
  assert.deepEqual(failures, []);
});

test('거절돼도 토큰을 지우고 이동하고, 끝났는지 알 수 없을 때만 실패를 알린다', async () => {
  const moves = [];
  const failures = [];
  assert.equal(await leaveAccount(path => moves.push(path), () => failures.push(true), async () => 'done'), true);
  assert.deepEqual(moves, [LOGIN_PATH]);

  assert.equal(await leaveAccount(path => moves.push(path), () => failures.push(true), async () => {
    throw new Error('storage');
  }), false);
  assert.deepEqual(moves, [LOGIN_PATH]);
  assert.deepEqual(failures, [true]);
});

test('늦게 온 회원 정보 응답은 사용자가 바꿨거나 저장 중인 용어 설명 값을 덮어쓰지 않는다', () => {
  const applied = [];
  const apply = enabled => applied.push(enabled);

  // 바꾼 적이 없으면 서버 값을 화면과 브라우저에 반영한다.
  assert.equal(adoptServerHelp(false, true, apply), true);
  assert.deepEqual(applied, [true]);

  // 요청한 뒤 사용자가 바꿨거나 저장 중이면(바꾸면 곧 저장하므로 같은 표시를 쓴다) 반영하지 않는다.
  assert.equal(adoptServerHelp(true, false, apply), false);
  assert.deepEqual(applied, [true]);
});
