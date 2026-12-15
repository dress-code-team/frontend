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
