import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { selectionsByLabel } from '../src/taste/confirm.js';

let server;
let FittingTermsGuide;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-fitting-terms-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ FittingTermsGuide } = await server.ssrLoadModule('/src/fitting/FittingTerms.jsx'));
});

after(async () => { await server?.close(); });

const categories = [
  { categoryCode: 'SILHOUETTE', label: '전체 스타일', tags: [
    { tagId: 11, label: 'A라인', description: '허리에서 아래로 퍼져요' },
    { tagId: 15, label: '엠파이어', description: '가슴 바로 아래부터 떨어져요' },
  ] },
  { categoryCode: 'WAIST', label: '허리', tags: [
    { tagId: 54, label: '바스크', description: '허리선이 V자예요' },
    { tagId: 53, label: '로우', description: null },
  ] },
];

const render = (tags, props = {}) => renderToStaticMarkup(
  createElement(FittingTermsGuide, { tags, categories, failed: false, ...props }));

test('08의 분류·태그 이름을 태그 ID로 바꾸고, 사전에 없는 이름은 모르겠음으로 둔다', () => {
  assert.deepEqual(selectionsByLabel(categories, { '전체 스타일': '엠파이어', 허리: '없는 이름' }),
    { SILHOUETTE: 15, WAIST: null });
  assert.deepEqual(selectionsByLabel(categories, { 허리: null }), { SILHOUETTE: null, WAIST: null });
});

test('고른 태그의 설명만 분류 순서대로 보여 준다', () => {
  const html = render({ 허리: '바스크', '전체 스타일': '엠파이어' });
  assert.match(html, /<strong>엠파이어<\/strong> 가슴 바로 아래부터.*<strong>바스크<\/strong> 허리선이 V자/);
  assert.doesNotMatch(html, /A라인/);
});

test('모두 모르겠음이면 사전을 읽기 전이나 실패해도 고르라고 안내한다', () => {
  for (const props of [{}, { categories: null }, { categories: null, failed: true }]) {
    for (const tags of [{}, { 허리: null }]) {
      assert.match(render(tags, props), /class="guide"><p>용어를 고르면 설명을 보여 드려요/);
    }
  }
});

test('설명이 없거나 읽는 중이거나 읽지 못한 상태를 구분한다', () => {
  const tags = { 허리: '로우' };
  assert.match(render(tags), /설명을 준비하고 있어요/);
  assert.match(render(tags, { categories: null }), /불러오는 중이에요/);
  assert.match(render(tags, { categories: null, failed: true }), /불러오지 못했어요/);
});
