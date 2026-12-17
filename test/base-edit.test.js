import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let Again;
let needsNewInput;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-base-edit-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ Again, needsNewInput } = await server.ssrLoadModule('/src/taste/BaseDesign.jsx'));
});

after(async () => { await server?.close(); });

const design = { designId: 5, inputDesignId: 4, tagIds: [11], freeText: '진주 단추', remaining: 5 };
const render = patch => renderToStaticMarkup(createElement(Again, { design: { ...design, ...patch }, onAgain() {} }));

test('카드에는 남은 횟수와 다시 하기만 두고 입력 칸은 없다', () => {
  const html = render();
  assert.match(html, /5번 더 수정할 수 있어요/);
  assert.match(html, /다시 하기<\/button>/);
  assert.doesNotMatch(html, /textarea|진주 단추/);
});

test('횟수를 다 쓰면 버튼 대신 안내를 보여 준다', () => {
  const html = render({ remaining: 0 });
  assert.match(html, /수정할 수 있는 횟수를 모두 썼어요/);
  assert.doesNotMatch(html, /다시 하기|<dialog/);
});

test('서버가 횟수를 알려 주지 않으면 횟수 없이 다시 할 수 있다', () => {
  const html = render({ remaining: null });
  assert.match(html, /다시 하기/);
  assert.doesNotMatch(html, /번 더 수정/);
});

test('비워 두거나 글이 그대로면 같은 입력을 쓰고, 새 글이면 저장한다', () => {
  assert.equal(needsNewInput(design, ''), false);
  assert.equal(needsNewInput(design, '진주 단추'), false);
  assert.equal(needsNewInput(design, '소매를 길게'), true);
});
