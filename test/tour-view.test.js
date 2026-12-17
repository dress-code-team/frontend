import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import * as React from 'react';
import { createServer } from 'vite';

let server;
let Tour;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-tour-view-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ default: Tour } = await server.ssrLoadModule('/src/guide/Tour.jsx'));
});

after(async () => { await server?.close(); });

// DOM 테스트 도구가 없어, hook을 직접 채워 Tour를 함수로 부른다. layout effect는 모아 두고 테스트가 실행한다.
// React 내부 값을 쓰므로 React를 올릴 때 깨질 수 있다.
const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
function draw(props) {
  const layoutEffects = [];
  const previous = internals.H;
  internals.H = {
    useState: initial => [initial, () => {}],
    useRef: initial => ({ current: initial }),
    useId: () => 'id',
    useCallback: callback => callback,
    useEffect: () => {},
    useLayoutEffect: effect => { layoutEffects.push(effect); },
  };
  try { return { tree: Tour(props), layoutEffects }; } finally { internals.H = previous; }
}

function find(node, match) {
  if (Array.isArray(node)) return node.reduce((found, child) => found ?? find(child, match), null);
  if (!node?.props) return null;
  return match(node) ? node : find(node.props.children, match);
}

test('늦게 온 close 이벤트는 시트가 다시 열려 있으면 무시하고, 실제로 닫혔으면 끝낸다', () => {
  let done = 0;
  const { tree } = draw({ onDone: () => { done += 1; }, returnFocus: { current: null } });
  const dialog = tree.props.ref;

  dialog.current = { isConnected: true, open: true };
  tree.props.onClose();
  assert.equal(done, 0);

  dialog.current = { isConnected: true, open: false };
  tree.props.onClose();
  assert.equal(done, 1);
});

test('가이드가 내려가면 dialog를 닫은 뒤 포커스를 홈 제목으로 보낸다', () => {
  const calls = [];
  const { tree, layoutEffects } = draw({
    onDone: () => {}, returnFocus: { current: { focus: () => calls.push('title') } },
  });
  tree.props.ref.current = { showModal: () => calls.push('open'), close: () => calls.push('close') };
  find(tree, node => node.props.className === 'tour-next').props.ref.current = { focus: () => calls.push('next') };

  const cleanup = layoutEffects[0]();
  assert.deepEqual(calls, ['open', 'next']);
  cleanup();
  assert.deepEqual(calls, ['open', 'next', 'close', 'title']);
});

test('close 이벤트가 두 번 오거나 건너뛰기 뒤에 와도 onDone은 한 번만 불린다', () => {
  let done = 0;
  const { tree } = draw({ onDone: () => { done += 1; }, returnFocus: { current: null } });
  tree.props.ref.current = { isConnected: true, open: false };
  tree.props.onClose();
  tree.props.onClose();
  find(tree, node => node.props.children === '건너뛰기').props.onClick();
  tree.props.onCancel({ preventDefault() {} });
  assert.equal(done, 1);
});

test('화면에서 빠진 dialog의 close 이벤트는 무시한다', () => {
  let done = 0;
  const { tree } = draw({ onDone: () => { done += 1; }, returnFocus: { current: null } });
  tree.props.ref.current = { isConnected: false, open: false };
  tree.props.onClose();
  assert.equal(done, 0);
});
