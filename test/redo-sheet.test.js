import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let RedoSheet;
let Again;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-redo-sheet-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ default: RedoSheet } = await server.ssrLoadModule('/src/taste/RedoSheet.jsx'));
  ({ Again } = await server.ssrLoadModule('/src/taste/BaseDesign.jsx'));
});

after(async () => { await server?.close(); });

const render = (component, props) => renderToStaticMarkup(createElement(component, props));
const noop = () => {};
const sheet = remaining => render(RedoSheet, { remaining, onRemake: noop, onExplore: noop, onClose: noop });
const design = { designId: 5, inputDesignId: 4, tagIds: [11], freeText: '', remaining: 3 };
const again = (patch, open) => render(Again,
  { design: { ...design, ...patch }, onAgain: noop, sheet: { open, show: noop, close: noop, explore: noop } });

test('시트는 제목과 두 가지 선택, 닫기를 보여 준다', () => {
  const html = sheet(3);
  assert.match(html, /<dialog[^>]*aria-labelledby="([^"]+)".*<h2 id="\1">무엇을 다시 할까요\?<\/h2>/);
  assert.match(html, /이 취향으로 다시 만들기<\/strong><span>바꾸고 싶은 점을 반영해 새 시안을 만들어요/);
  assert.match(html, /취향 탐색 처음부터 다시 하기<\/strong><span>취향을 다시 고르고, 시안도 새로 만들어져요/);
  assert.match(html, />닫기<\/button>/);
});

test('남은 횟수를 알 때만 시트에 적는다', () => {
  assert.match(sheet(3).replaceAll('<!-- -->', ''), /남은 횟수 3번 · 어느 쪽을 골라도 1번 써요/);
  assert.doesNotMatch(sheet(null), /남은 횟수/);
});

test('카드는 다시 하기를 누르기 전에는 시트를 그리지 않고, 횟수를 다 쓰면 시트도 없다', () => {
  assert.match(again({}, false), /aria-haspopup="dialog">다시 하기<\/button>/);
  assert.doesNotMatch(again({}, false), /<dialog/);
  assert.match(again({}, true), /<dialog/);
  assert.doesNotMatch(again({ remaining: 0 }, true), /<dialog|다시 하기/);
});
