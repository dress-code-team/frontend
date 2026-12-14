import test from 'node:test';
import assert from 'node:assert/strict';
import { TOKEN_KEY } from '../src/auth/google.js';
import { forgetReport, loadLatest, pendingReport, reportKey, startReport, watchReport } from '../src/report/api.js';

const completed = { reportId: 7, recordCount: 1, status: 'SUCCEEDED', result: {
  likedTags: ['레이스'], dislikedTags: [], translations: [{ original: '부드러워요', term: '실크' }],
  requestSentence: '부드러운 드레스를 보여 주세요.',
} };
const ok = data => Response.json({ success: true, data });
const noWait = { intervalMs: 0 };

test('최근 성공본은 성공 이력 없음, 정상 결과, 잘못된 결과를 구분한다', async () => {
  const latest = data => loadLatest(undefined, { fetch(path) {
    assert.equal(path, '/api/taste-reports/latest');
    return ok(data);
  } });
  assert.equal(await latest(null), null);
  assert.deepEqual(await latest(completed), completed);
  await assert.rejects(latest({ ...completed, status: 'FAILED', result: null }));
  await assert.rejects(latest({ ...completed, result: { ...completed.result, translations: [null] } }));
});

test('접수 ID로 순차 조회하고 성공과 실패에서 멈춘다', async () => {
  for (const end of ['SUCCEEDED', 'FAILED']) {
    const states = ['PENDING', 'RUNNING', end];
    const final = await watchReport(7, undefined, { fetch(path) {
      assert.equal(path, '/api/taste-reports/7');
      const status = states.shift();
      return ok(status === 'SUCCEEDED' ? completed : { ...completed, status, result: null });
    } }, noWait);
    assert.equal(final.status, end);
    assert.equal(states.length, 0);
  }
});

test('화면을 떠나면 진행 중인 조회 요청이 취소된다', async () => {
  const controller = new AbortController();
  let requested;
  const job = watchReport(7, controller.signal, { fetch(path, { signal }) {
    requested = signal;
    return new Promise(() => {});
  } });
  controller.abort();
  assert.equal(await job, null);
  assert.equal(requested.aborted, true);
});

test('다른 ID의 응답, 404와 409는 새 작업으로 오인하지 않는다', async () => {
  await assert.rejects(watchReport(8, undefined, { fetch: () => ok(completed) }), { status: 200 });
  await assert.rejects(watchReport(7, undefined, { fetch: () => Response.json({ code: 'TASTE404' }, { status: 404 }) }),
    { status: 404, code: 'TASTE404' });
  await assert.rejects(startReport(() => Response.json({ code: 'TASTE409' }, { status: 409 })),
    { status: 409, code: 'TASTE409' });
});

test('회원별로 접수 ID만 기억하고 이전 작업 종료 시 새 ID를 보존한다', async t => {
  const storage = new Map();
  globalThis.window = new EventTarget();
  t.after(() => { delete globalThis.window; });
  window.sessionStorage = { getItem: k => storage.get(k), setItem: (k, v) => storage.set(k, v), removeItem: k => storage.delete(k) };
  const login = userId => storage.set(TOKEN_KEY, JSON.stringify({ accessToken: 'test', userId }));
  login(1);
  const owner = reportKey();
  for (const reportId of [7, 8]) {
    await startReport(() => Response.json({ success: true, data: { reportId, status: 'PENDING' } }, { status: 202 }));
  }
  forgetReport(owner, 7);
  assert.equal(storage.get(owner), '8');
  login(2);
  assert.equal(pendingReport(reportKey()), null);
  login(1);
  forgetReport(owner, 8);
  assert.equal(pendingReport(owner), null);
});
