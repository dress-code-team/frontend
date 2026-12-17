import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { HALLS, SHOPS } from '../src/names/names.js';
import { suggestNames } from '../src/names/suggest.js';

let server;
before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-names-test', server: { middlewareMode: true, hmr: false }, appType: 'custom',
  });
});
after(async () => { await server?.close(); });

test('적은 글자가 들어간 이름을 앞부분이 맞는 것부터 다섯 개까지 보여 준다', () => {
  assert.deepEqual(suggestNames(['메종 라비', '라비', '라비니움', '더라움'], '라비'), ['라비니움', '메종 라비']);
  assert.equal(suggestNames(SHOPS, '브라이').length, 5);
  assert.deepEqual(suggestNames(SHOPS, '없는 샵'), []);
  assert.deepEqual(suggestNames(SHOPS, '  '), []);
});

test('띄어쓰기와 대소문자가 달라도, 한글을 조합하는 중에도 찾는다', () => {
  assert.deepEqual(suggestNames(HALLS, '더 채플'), ['더채플앳청담']);
  assert.deepEqual(suggestNames(HALLS, 'jk아트'), ['JK아트컨벤션']);
  for (const typed of ['모닠', '모니ㅋ', '모니카']) assert.deepEqual(suggestNames(SHOPS, typed), ['모니카블랑쉬']);
  // 낱자 하나는 앞부분이 맞는 이름만 보여 준다.
  assert.ok(suggestNames(SHOPS, 'ㅎ').every(name => ['하', '헤'].includes(name[0])));
});

test('이미 다 적은 이름은 후보로 다시 보여 주지 않는다', () => {
  assert.deepEqual(suggestNames(SHOPS, '세인트'), ['세인트헬레나']);
  assert.deepEqual(suggestNames(SHOPS, '모니카블랑쉬'), []);
  // 띄어쓰기나 대소문자만 다른 이름도 다 적은 것으로 본다.
  assert.deepEqual(suggestNames(HALLS, 'jk 아트컨벤션'), []);
});

test('후보 이름은 겹치지 않고 저장할 수 있는 길이다', () => {
  for (const names of [SHOPS, HALLS]) {
    assert.equal(new Set(names).size, names.length);
    assert.ok(names.every(name => name === name.trim() && name.length > 0 && [...name].length <= 100));
  }
});

test('처음에는 목록을 닫아 두고 입력란의 속성을 그대로 넘긴다', async () => {
  const { default: NameInput } = await server.ssrLoadModule('/src/names/NameInput.jsx');
  const html = renderToStaticMarkup(createElement(NameInput,
    { id: 'shop', name: 'shop', names: SHOPS, value: '모니카', onChange() {}, 'aria-describedby': 'shop-help' }));
  for (const given of ['id="shop"', 'name="shop"', 'aria-describedby="shop-help"']) assert.ok(html.includes(given), given);
  assert.match(html, /role="combobox"[^>]*aria-expanded="false"/);
  assert.doesNotMatch(html, /listbox/);
});
