import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { createServer } from 'vite';

let server;
let App;

before(async () => {
  server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: 'custom' });
  ({ default: App } = await server.ssrLoadModule('/src/App.jsx'));
});

after(async () => { await server?.close(); });

function render(path) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
}

test('홈에 서비스 이름을 표시한다', () => {
  assert.match(render('/'), /<h1>드레스코드<\/h1>/);
});

test('알 수 없는 경로에서 홈으로 복귀할 수 있다', () => {
  assert.match(render('/missing'), /href="\/"/);
});
