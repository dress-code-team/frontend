import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { BrowserRouter, MemoryRouter } from 'react-router';
import { createServer } from 'vite';
import { TOKEN_KEY } from '../src/auth/google.js';
import { clearMemberDrafts } from '../src/member/cleanup.js';
import { introKey, markIntroSeen, shouldShowIntro, startExplore } from '../src/taste/intro.js';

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

function render(state, local = memory()) {
  globalThis.window = {
    sessionStorage: memory({ [TOKEN_KEY]: JSON.stringify({ accessToken: 'a', userId: 7 }) }),
    localStorage: local,
  };
  try {
    return renderToStaticMarkup(createElement(MemoryRouter,
      { initialEntries: [{ pathname: '/taste/intro', state }] }, createElement(App)));
  } finally {
    delete globalThis.window;
  }
}

test('처음 가입한 회원에게 안내와 시작하기 버튼 하나를 보여 준다', () => {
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
test('시작하기 전에 새로 고쳐도 history state의 로그인 값으로 안내를 다시 그린다', () => {
  const local = memory();
  const reload = () => {
    globalThis.window = {
      location: { origin: 'http://localhost', href: 'http://localhost/taste/intro', pathname: '/taste/intro', search: '', hash: '' },
      history: { state: { usr: { login: newcomer }, key: 'k', idx: 0 }, replaceState() {} },
      sessionStorage: memory({ [TOKEN_KEY]: JSON.stringify({ accessToken: 'a', userId: 7 }) }),
      localStorage: local,
    };
    try {
      return renderToStaticMarkup(createElement(BrowserRouter, { window: globalThis.window }, createElement(App)));
    } finally {
      delete globalThis.window;
    }
  };
  assert.match(reload(), /시작하기/);
  assert.match(reload(), /시작하기/);
  assert.equal(local.getItem(introKey(7)), null);
  local.setItem(introKey(7), 'seen');
  assert.doesNotMatch(reload(), /시작하기/);
});

test('본 회원, 기존 회원, 다시 하기 경로에는 안내를 그리지 않는다', () => {
  const seen = memory({ [introKey(7)]: 'seen' });
  assert.doesNotMatch(render({ login: newcomer }, seen), /시작하기/);
  assert.doesNotMatch(render({ login: { isNewUser: false, hasBaseDesign: false } }), /시작하기/);
  assert.doesNotMatch(render({ login: { isNewUser: true, hasBaseDesign: true } }), /시작하기/);
  assert.doesNotMatch(render(null), /시작하기/);
});

test('시작하기는 봤다고 적고 기록을 바꿔 첫 장으로 간다', () => {
  const local = memory();
  const moves = [];
  assert.equal(shouldShowIntro({ userId: 7, login: newcomer }, () => local), true);
  startExplore(7, (...args) => moves.push(args), () => local);
  assert.deepEqual(moves, [['/taste', { replace: true }]]);
  assert.equal(shouldShowIntro({ userId: 7, login: newcomer }, () => local), false);
  assert.equal(shouldShowIntro({ userId: 8, login: newcomer }, () => local), true);
});

test('저장소를 쓸 수 없거나 회원 번호가 없어도 예외 없이 탐색으로 간다', () => {
  const moves = [];
  assert.equal(shouldShowIntro({ userId: 7, login: newcomer }, broken), false);
  assert.equal(shouldShowIntro({ login: newcomer }, () => memory()), false);
  assert.doesNotThrow(() => markIntroSeen(7, broken));
  startExplore(7, path => moves.push(path), broken);
  assert.deepEqual(moves, ['/taste']);
});

test('탈퇴 정리는 그 회원의 안내 기록만 지운다', () => {
  const local = memory({ [introKey(7)]: 'seen', [introKey(8)]: 'seen' });
  clearMemberDrafts({ userId: 7 }, () => memory(), () => local);
  assert.equal(local.getItem(introKey(7)), null);
  assert.equal(local.getItem(introKey(8)), 'seen');
  assert.doesNotThrow(() => clearMemberDrafts({ userId: 7 }, () => memory(), broken));
});
