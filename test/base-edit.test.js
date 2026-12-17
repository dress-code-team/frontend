import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let Again;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-base-edit-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ Again } = await server.ssrLoadModule('/src/taste/BaseDesign.jsx'));
});

after(async () => { await server?.close(); });

const design = { designId: 5, inputDesignId: 4, tagIds: [11], freeText: '진주 단추', remaining: 5 };
const render = patch => renderToStaticMarkup(createElement(Again, { design: { ...design, ...patch }, onAgain() {} }));

test('앞에서 적은 글을 채워 두고 글자 수와 남은 횟수를 보여 준다', () => {
  const html = render();
  assert.match(html, /<textarea[^>]*>진주 단추<\/textarea>/);
  assert.match(html, /5\/100자/);
  assert.match(html, /5번 더 수정할 수 있어요/);
  assert.match(html, /다시 만들기/);
});

test('횟수를 다 쓰면 글 칸과 버튼 대신 안내를 보여 준다', () => {
  const html = render({ remaining: 0 });
  assert.match(html, /수정할 수 있는 횟수를 모두 썼어요/);
  assert.doesNotMatch(html, /textarea|다시 만들기/);
});

test('서버가 횟수를 알려 주지 않으면 횟수 없이 다시 만들 수 있다', () => {
  const html = render({ remaining: null });
  assert.match(html, /다시 만들기/);
  assert.doesNotMatch(html, /번 더 수정/);
});
