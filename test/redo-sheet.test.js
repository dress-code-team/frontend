import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';

let server;
let RedoSheet;
let RemakeStep;
let Again;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-redo-sheet-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ default: RedoSheet, RemakeStep } = await server.ssrLoadModule('/src/taste/RedoSheet.jsx'));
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

// 오류 안내(Problem)가 쓰는 401 링크는 여기서 그리지 않으므로 라우터 없이 그린다.
const step = patch => render(RemakeStep, {
  titleId: 't', text: '', onText: noop, remaining: 3, saving: false, error: null, onBack: noop, onSubmit: noop, ...patch,
}).replaceAll('<!-- -->', '');

test('2단계는 뒤로, 입력 칸, 100자 글자 수, 만들기와 횟수 안내를 보여 준다', () => {
  const html = step();
  assert.match(html, /aria-label="이전 선택으로"/);
  assert.match(html, /<h2 id="t"[^>]*>바꾸고 싶은 점이 있나요\?<\/h2>/);
  assert.match(html, /<textarea[^>]*><\/textarea>/);
  assert.match(html, /비워 두면 요청 없이 같은 취향으로 만들어요\. 다른 부분도 조금 달라질 수 있어요/);
  assert.match(html, /0\/100자/);
  assert.match(html, />새 시안 만들기<\/button><p class="cost">남은 횟수 3번 중 1번을 써요/);
  assert.doesNotMatch(step({ remaining: null }), /남은 횟수/);
});

test('2단계는 적은 글을 보여 주고, 저장 중에는 입력 칸과 뒤로, 만들기를 잠근다', () => {
  assert.match(step({ text: '소매를 길게' }), />소매를 길게<\/textarea>.*6\/100자/);
  const html = step({ saving: true });
  assert.match(html, /<textarea[^>]*disabled=""/);
  assert.match(html, /class="back"[^>]*disabled=""/);
  assert.match(html, /class="make" disabled=""/);
  assert.match(html, /role="status">저장하는 중이에요/);
});

test('2단계는 저장 실패를 알린다', () => {
  assert.match(step({ error: { status: 500 } }), /role="alert"><p>저장하지 못했어요\. 다시 시도해 주세요/);
});
