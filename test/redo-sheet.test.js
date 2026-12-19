import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import * as React from 'react';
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
  assert.match(html, /적은 점만 지금 시안에서 고쳐요\. 비우거나 그대로 두면 같은 취향으로 새로 그려요/);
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

// DOM 테스트 도구가 없어, hook을 직접 채워 컴포넌트를 함수로 부른다. 상태는 다시 그려도 남고 effect는 실행하지 않는다.
// React 내부 값을 쓰므로 React를 올릴 때 깨질 수 있다.
const internals = React.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE;
function mount(component) {
  const slots = [];
  return props => {
    let index = 0;
    const slot = initial => {
      const at = index++;
      if (!(at in slots)) slots[at] = initial();
      return at;
    };
    const previous = internals.H;
    internals.H = {
      useState: initial => {
        const at = slot(() => initial);
        return [slots[at], next => { slots[at] = next; }];
      },
      useRef: initial => slots[slot(() => ({ current: initial }))],
      useId: () => 'id',
      useEffect: () => {},
      useLayoutEffect: () => {},
    };
    try { return component(props); } finally { internals.H = previous; }
  };
}

function find(node, match) {
  if (Array.isArray(node)) return node.reduce((found, child) => found ?? find(child, match), null);
  if (!node?.props) return null;
  return match(node) ? node : find(node.props.children, match);
}

// 카드가 연 시트를 2단계까지 진행한다. card()와 step()은 지금 상태로 다시 그린 값을 준다.
function openSheet(patch, { onAgain = noop, close = noop } = {}) {
  const card = mount(Again);
  const redo = mount(RedoSheet);
  const cardProps = {
    design: { ...design, ...patch }, onAgain, sheet: { open: true, show: noop, close, explore: noop },
  };
  const sheetProps = () => find(card(cardProps), node => node.type === RedoSheet).props;
  const view = () => redo(sheetProps());
  const step = () => find(view(), node => node.type === RemakeStep).props;
  const enter = () => find(view(), node => node.props.className === 'choice').props.onClick();
  enter();
  return { sheetProps, step, enter };
}

async function failSave(t) {
  t.mock.method(globalThis, 'fetch', async () => Response.json({ success: false, code: 'COMMON500' }, { status: 500 }));
  const sheetView = openSheet({ freeText: '진주 단추' });
  sheetView.step().onText('소매를 길게');
  sheetView.step().onSubmit();
  // 가짜 응답을 다 읽고 실패가 상태에 담길 때까지 기다린다.
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(sheetView.step().error?.status, 500);
  return sheetView;
}

test('저장에 실패한 뒤 글을 고치면 오류가 사라진다', async t => {
  const { step } = await failSave(t);
  step().onText('소매를 짧게');
  assert.equal(step().error, null);
  assert.equal(step().text, '소매를 짧게');
});

test('1단계에 다녀와도 글과 오류는 남고, 글을 고치면 오류가 사라진다', async t => {
  const { step, enter } = await failSave(t);
  step().onBack();
  enter();
  assert.equal(step().text, '소매를 길게');
  assert.equal(step().error?.status, 500);
  step().onText('소매를 짧게');
  step().onBack();
  enter();
  assert.equal(step().error, null);
});

test('시트는 적은 글의 앞뒤 공백을 떼고 넘긴다', () => {
  for (const [typed, sent] of [['   ', ''], [' \n ', ''], ['  소매를  더 길게 \n', '소매를  더 길게']]) {
    const redo = mount(RedoSheet);
    const made = [];
    const props = { initialText: '', remaining: 3, saving: false, error: null, onEdit: noop,
      onRemake: text => made.push(text), onExplore: noop, onClose: noop };
    const step = () => find(redo(props), node => node.type === RemakeStep).props;
    find(redo(props), node => node.props.className === 'choice').props.onClick();
    step().onText(typed);
    step().onSubmit();
    assert.deepEqual(made, [sent]);
  }
});

test('시안의 글이 null이나 undefined면 빈 글로 채우고 같은 입력으로 만든다', () => {
  for (const freeText of [null, undefined]) {
    const made = [];
    const { step } = openSheet({ freeText }, { onAgain: (...args) => made.push(args), close: then => then() });
    assert.equal(step().text, '');
    step().onSubmit();
    assert.deepEqual(made, [[4, '', null]]);
  }
});
