import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { createServer } from 'vite';
import { TOKEN_KEY, startPath } from '../src/auth/google.js';
import { startExplore } from '../src/taste/intro.js';

let server;
let App;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-intro-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ default: App } = await server.ssrLoadModule('/src/App.jsx'));
});

after(async () => { await server?.close(); });

function memory(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: key => map.get(key) ?? null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: key => map.delete(key),
  };
}
const broken = () => { throw new Error('blocked'); };
const newcomer = { isNewUser: true, hasBaseDesign: false };
const returning = { isNewUser: false, hasBaseDesign: false };

function render(state, local = memory(), pathname = '/taste/intro') {
  globalThis.window = {
    sessionStorage: memory({ [TOKEN_KEY]: JSON.stringify({ accessToken: 'a', userId: 7 }) }),
    localStorage: local,
  };
  try {
    return renderToStaticMarkup(createElement(MemoryRouter,
      { initialEntries: [{ pathname, state }] }, createElement(App)));
  } finally {
    delete globalThis.window;
  }
}

test('기본 시안이 없는 회원에게 안내와 시작하기 버튼 하나를 보여 준다', () => {
  const html = render({ login: newcomer });
  assert.match(html, /<h1 tabindex="-1">내 취향을 먼저 알려주세요<\/h1>/);
  assert.match(html, /기본 시안을 만들어 드려요\.<br\/>이 시안이 드레스를 비교하는 기준이 돼요/);
  assert.match(html, /정답은 없어요\. 나중에 언제든 다시 할 수 있어요/);
  assert.deepEqual(html.match(/<button[^>]*>[^<]*<\/button>/g),
    ['<button type="button" class="primary">시작하기</button>']);
  // 알약 줄은 화면 낭독기에 한 문장으로만 읽힌다.
  assert.match(html, /<p class="intro-reader">취향 고르기, 기본 시안, 드레스 순위 순서<\/p>/);
  assert.match(html, /<div class="intro-flow" aria-hidden="true">/);
});

// 새로 고침은 브라우저에 남은 history state와 저장소로 앱을 처음부터 다시 그리는 것이다.
test('새로 고쳐도 history state의 로그인 값으로 안내를 다시 그린다', () => {
  const reload = () => {
    globalThis.window = {
      location: { origin: 'http://localhost', href: 'http://localhost/taste/intro', pathname: '/taste/intro', search: '', hash: '' },
      history: { state: { usr: { login: newcomer }, key: 'k', idx: 0 }, replaceState() {} },
      sessionStorage: memory({ [TOKEN_KEY]: JSON.stringify({ accessToken: 'a', userId: 7 }) }),
      localStorage: memory(),
    };
    try {
      return renderToStaticMarkup(createElement(BrowserRouter, { window: globalThis.window }, createElement(App)));
    } finally {
      delete globalThis.window;
    }
  };
  assert.match(reload(), /시작하기/);
  assert.match(reload(), /시작하기/);
});

test('기본 시안이 없으면 가입 여부와 상관없이 안내를 그린다', () => {
  for (const login of [newcomer, returning]) assert.match(render({ login }), /시작하기/);
});

test('기본 시안이 있거나 로그인 값이 없으면 안내를 그리지 않는다', () => {
  assert.doesNotMatch(render({ login: { isNewUser: false, hasBaseDesign: true } }), /시작하기/);
  assert.doesNotMatch(render({ login: { isNewUser: true, hasBaseDesign: true } }), /시작하기/);
  // 직접 진입
  assert.doesNotMatch(render(null), /시작하기/);
});

// 다시 하기는 로그인 값 없이 /taste로 간다.
test('다시 하기로 가는 취향 탐색에는 안내가 없다', () => {
  const html = render(null, memory(), '/taste');
  assert.match(html, /<h1>취향 탐색<\/h1>/);
  assert.doesNotMatch(html, /시작하기/);
});

test('시작하기는 기록을 바꿔 첫 장으로 간다', () => {
  const moves = [];
  startExplore((...args) => moves.push(args));
  assert.deepEqual(moves, [['/taste', { replace: true }]]);
});

// 안내를 보고 나갔든 시작하기를 눌렀든, 브라우저에 남기는 기록이 없어 다시 로그인하면 또 보인다.
test('시안을 만들기 전에는 다시 로그인할 때마다 안내를 보여 준다', () => {
  const local = memory();
  for (const login of [newcomer, returning, returning]) {
    assert.equal(startPath(login), '/taste/intro');
    assert.match(render({ login }, local), /시작하기/);
    startExplore(() => {});
  }
});

test('저장소를 막아도 안내를 보여 준다', () => {
  assert.match(render({ login: returning }, { getItem: broken, setItem: broken, removeItem: broken }), /시작하기/);
});
