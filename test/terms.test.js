import assert from 'node:assert/strict';
import { test } from 'node:test';
import { termsSaver, termsSync } from '../src/taste/terms.js';

const tick = () => new Promise(resolve => setImmediate(resolve));

function harness({ initial = true, save }) {
  const shown = [initial];
  const failures = [];
  const sync = termsSync({ initial, save, onValue: value => shown.push(value), onFailed: () => failures.push(true) });
  return { sync, shown, failures };
}

test('마지막 저장이 실패하고 더 새로운 입력이 없으면 직전에 저장된 값으로 되돌리고 알린다', async () => {
  const { sync, shown, failures } = harness({ save: async () => { throw new Error('500'); } });
  await sync.change(false);
  assert.deepEqual(shown, [true, false, true]);
  assert.deepEqual(failures, [true]);
});

test('저장에 성공한 값이 직전 확정값이 된다', async () => {
  let fail = false;
  const { sync, shown, failures } = harness({ save: async () => { if (fail) throw new Error('500'); } });
  await sync.change(false);
  fail = true;
  await sync.change(true);
  assert.deepEqual(shown, [true, false, true, false]);
  assert.equal(failures.length, 1);
});

test('실패한 사이에 더 새로운 입력이 있으면 되돌리지 않고 그 값의 결과를 따른다', async () => {
  const sent = [];
  const pending = [];
  const { sync, shown, failures } = harness({
    save: value => new Promise((resolve, reject) => { sent.push(value); pending.push({ resolve, reject }); }),
  });
  const done = sync.change(false);
  sync.change(true);
  pending[0].reject(new Error('500'));
  await tick();
  assert.deepEqual(failures, []);
  assert.deepEqual(sent, [false, true]);
  pending[1].resolve();
  await done;
  assert.deepEqual(shown, [true, false, true]);
  assert.deepEqual(failures, []);
});

test('읽어 온 서버 값이 기준이 되고, 읽는 동안 사용자가 바꿨으면 화면은 건드리지 않는다', async () => {
  const first = harness({ initial: true, save: async () => { throw new Error('500'); } });
  first.sync.loaded(false);
  assert.deepEqual(first.shown, [true, false]);
  await first.sync.change(true);
  assert.deepEqual(first.shown, [true, false, true, false]);

  const second = harness({ initial: true, save: async () => { throw new Error('500'); } });
  const pending = second.sync.change(false);
  second.sync.loaded(true);
  await pending;
  assert.deepEqual(second.shown, [true, false, true]);
  assert.equal(second.failures.length, 1);
});

test('핸들러가 없으면 실패해도 예전처럼 조용히 넘어가고 03은 그대로 쓴다', async () => {
  const save = termsSaver(async () => { throw new Error('500'); });
  await assert.doesNotReject(save(false));
});

test('첫 저장이 성공한 뒤 늦게 온 조회 값은 복원 기준을 덮어쓰지 않는다', async () => {
  let calls = 0;
  const { sync, shown, failures } = harness({
    initial: true,
    save: async () => { if (++calls === 2) throw new Error('500'); },
  });
  await sync.change(false);
  sync.loaded(true);
  await sync.change(true);
  assert.equal(shown.at(-1), false);
  assert.equal(failures.length, 1);
});

// 조회(GET)는 언제나 첫 저장보다 먼저 보낸 요청이라 server 값, 곧 첫 저장 전의 서버 값을 돌려준다.
// 조회 응답이 도착하는 시점(저장 전/저장 중/저장 끝난 뒤)과 첫 저장의 결과(성공/실패)를 모두 조합해,
// 화면·브라우저에 남긴 값·복원 기준(두 번째 저장 실패 때 돌아가는 값)이 서버 값과 어긋나지 않는지 본다.
async function order({ cache, server, arrival, outcome }) {
  let stored = server;
  const pending = [];
  const shown = [cache];
  let failed = 0;
  const sync = termsSync({
    initial: cache,
    save: value => new Promise((resolve, reject) => pending.push({ value, resolve, reject })),
    onValue: value => shown.push(value),
    onFailed: () => { failed += 1; },
  });
  const settle = async (index, ok) => {
    if (ok) {
      stored = pending[index].value;
      pending[index].resolve();
    } else {
      pending[index].reject(new Error('500'));
    }
    await tick();
  };
  if (arrival === 'before') sync.loaded(server);
  const first = sync.change(!cache);
  if (arrival === 'during') sync.loaded(server);
  await settle(0, outcome === 'success');
  if (arrival === 'after') sync.loaded(server);
  await first;
  const afterFirst = { screen: shown.at(-1), stored, failed };
  // 마지막으로 화면과 반대 값을 한 번 더 저장하다 실패하면 서버 값으로 돌아가야 한다.
  const second = sync.change(!shown.at(-1));
  await settle(1, false);
  await second;
  return { afterFirst, screenAfterSecondFailure: shown.at(-1), stored, failed };
}

for (const cache of [true, false]) {
  for (const server of [true, false]) {
    for (const arrival of ['before', 'during', 'after']) {
      for (const outcome of ['success', 'failure']) {
        const name = `조회 응답 ${arrival}, 첫 저장 ${outcome}, 브라우저 값 ${cache}, 서버 값 ${server}`;
        test(`순서 조합: ${name}`, async () => {
          const result = await order({ cache, server, arrival, outcome });
          assert.equal(result.afterFirst.screen, result.afterFirst.stored, '첫 저장과 조회가 끝난 뒤 화면과 서버가 같다');
          assert.equal(result.screenAfterSecondFailure, result.stored, '두 번째 저장이 실패하면 서버 값으로 돌아간다');
          assert.equal(result.failed, (outcome === 'failure' ? 1 : 0) + 1);
        });
      }
    }
  }
}
