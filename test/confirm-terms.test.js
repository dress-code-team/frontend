import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { termsSync } from '../src/taste/terms.js';

let server;
let TermsToggle;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-confirm-terms-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ TermsToggle } = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx'));
});

after(async () => { await server?.close(); });

const NOTICE = /role="alert">용어 설명 설정을 저장하지 못했어요\. 이전 설정으로 되돌렸어요\./;

// useTermsSetting처럼 termsSync의 결과를 상태로 받아 03의 토글을 그린다.
function screen(save) {
  const state = { help: true, failed: false };
  const sync = termsSync({
    initial: state.help,
    save,
    onValue: help => { state.help = help; },
    onFailed: () => { state.failed = true; },
  });
  const render = () => renderToStaticMarkup(createElement(TermsToggle, { ...state, onChange() {} }));
  return { sync, render };
}

test('03에서 용어 설정 저장이 실패하면 안내하고 토글을 직전 값으로 되돌린다', async () => {
  const { sync, render } = screen(async () => { throw new Error('500'); });
  const saving = sync.change(false);
  assert.doesNotMatch(render(), /checked/);
  await saving;
  assert.match(render(), /role="switch" checked=""/);
  assert.match(render(), NOTICE);
});

test('03에서 용어 설정 저장이 성공하면 바꾼 값을 유지하고 안내하지 않는다', async () => {
  const sent = [];
  const { sync, render } = screen(async value => { sent.push(value); });
  await sync.change(false);
  assert.deepEqual(sent, [false]);
  assert.doesNotMatch(render(), /checked/);
  assert.doesNotMatch(render(), NOTICE);
});
