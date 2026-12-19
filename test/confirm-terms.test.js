import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { termsSync } from '../src/taste/terms.js';

let server;
let TermsToggle;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-confirm-terms-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ TermsToggle } = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx'));
});

after(async () => { await server?.close(); });

const NOTICE = /role="alert">용어 설명 설정을 저장하지 못했어요\. 이전 설정으로 되돌렸어요\./;

// useTermsSetting처럼 termsSync의 결과를 상태로 받아 03의 토글을 그린다.
function screen(save) {
  const state = { help: true, failed: false };
  const sync = termsSync({
    initial: state.help,
    save,
    onValue: help => { state.help = help; },
    onFailed: () => { state.failed = true; },
  });
  const render = () => renderToStaticMarkup(createElement(TermsToggle, { ...state, onChange() {} }));
  return { sync, render };
}

test('03에서 용어 설정 저장이 실패하면 안내하고 토글을 직전 값으로 되돌린다', async () => {
  const { sync, render } = screen(async () => { throw new Error('500'); });
  const saving = sync.change(false);
  assert.doesNotMatch(render(), /checked/);
  await saving;
  assert.match(render(), /role="switch" checked=""/);
  assert.match(render(), NOTICE);
});

test('03에서 용어 설정 저장이 성공하면 바꾼 값을 유지하고 안내하지 않는다', async () => {
  const sent = [];
  const { sync, render } = screen(async value => { sent.push(value); });
  await sync.change(false);
  assert.deepEqual(sent, [false]);
  assert.doesNotMatch(render(), /checked/);
  assert.doesNotMatch(render(), NOTICE);
});

// 분류 줄 아래 인라인 설명.
test('분류 줄 아래에 고른 칩의 설명을 보이고, 칩을 바꾸면 설명이 바뀐다', async () => {
  const { InlineTerm } = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx');
  const category = { categoryCode: 'SILHOUETTE', label: '전체 스타일', tags: [
    { tagId: 11, label: 'A라인', description: '허리에서 아래로 퍼져요.' },
    { tagId: 12, label: '벨라인', description: null },
    { tagId: 13, label: '머메이드', description: '무릎 아래에서 퍼져요.' },
  ] };
  const render = selection => renderToStaticMarkup(createElement(InlineTerm, { category, selection, help: true }));
  assert.match(render(11), /aria-live="polite"><strong>A라인<\/strong> 허리에서 아래로 퍼져요\.<\/p>/);
  assert.match(render(13), /<strong>머메이드<\/strong> 무릎 아래에서 퍼져요\./);
  assert.doesNotMatch(render(13), /A라인/);
  // 설명이 없는 칩이나 고르지 않은 상태는 비어 있되 영역은 남는다.
  assert.match(render(12), /class="inline-term" aria-live="polite"><\/p>/);
  assert.match(render(undefined), /class="inline-term" aria-live="polite"><\/p>/);
  assert.match(render(null), /괜찮아요\. 샵에서 입어 보며 정해도 돼요\./);
});

test('용어 설명 보기가 꺼져 있으면 인라인 설명을 그리지 않는다', async () => {
  const { InlineTerm } = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx');
  const category = { categoryCode: 'NECK', label: '목선', tags: [{ tagId: 1, label: '스퀘어넥', description: '네모나게 파여요.' }] };
  for (const selection of [1, null, undefined]) {
    assert.equal(renderToStaticMarkup(createElement(InlineTerm, { category, selection, help: false })), '');
  }
});

// 03의 토글과 여섯 분류 줄을 실제로 그려 본다.
const screenCategories = [
  { categoryCode: 'SILHOUETTE', label: '전체 스타일', tags: [
    { tagId: 11, label: 'A라인', description: '허리에서 아래로 퍼져요.' },
    { tagId: 12, label: '벨라인', description: null },
  ] },
  { categoryCode: 'NECK', label: '목선', tags: [
    { tagId: 31, label: '스퀘어넥', description: '네모나게 파여요.' },
    { tagId: 32, label: '하이넥', description: '목을 덮어요.' },
  ] },
];

async function renderChoices(selections, help) {
  const { ConfirmChoices } = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx');
  return renderToStaticMarkup(createElement(ConfirmChoices, {
    categories: screenCategories, selections, help, helpFailed: false, saving: false, onToggle() {}, onSelect() {},
  }));
}

// 분류 줄(fieldset)별로 나눠 그 줄의 설명 영역만 꺼낸다.
const rows = html => html.split('<fieldset').slice(1);

test('03은 상단 설명 상자 없이 그 분류 줄 아래에 고른 칩의 설명을 보인다', async () => {
  const html = await renderChoices({ SILHOUETTE: 11, NECK: 32 }, true);
  assert.doesNotMatch(html, /class="guide"|용어를 고르면 설명을 보여 드려요|설명을 준비하고 있어요/);
  const [silhouette, neck] = rows(html);
  assert.match(silhouette, /class="inline-term"[^>]*><strong>A라인<\/strong> 허리에서 아래로 퍼져요\.<\/p><\/fieldset>/);
  assert.match(neck, /class="inline-term"[^>]*><strong>하이넥<\/strong> 목을 덮어요\.<\/p><\/fieldset>/);
  assert.doesNotMatch(silhouette, /하이넥/);
  assert.doesNotMatch(neck, /A라인<\/strong>/);
});

test('03에서 칩을 바꾸면 그 줄의 설명이 바뀌고, 설명이 없거나 모르겠음이면 각각 비우거나 안내한다', async () => {
  const [, neckBefore] = rows(await renderChoices({ SILHOUETTE: 11, NECK: 31 }, true));
  assert.match(neckBefore, /<strong>스퀘어넥<\/strong> 네모나게 파여요\./);
  const [, neckAfter] = rows(await renderChoices({ SILHOUETTE: 11, NECK: 32 }, true));
  assert.match(neckAfter, /<strong>하이넥<\/strong>/);
  assert.doesNotMatch(neckAfter, /스퀘어넥<\/strong>/);
  const [belline, unknown] = rows(await renderChoices({ SILHOUETTE: 12, NECK: null }, true));
  assert.match(belline, /class="inline-term" aria-live="polite"><\/p>/);
  assert.match(unknown, /괜찮아요\. 샵에서 입어 보며 정해도 돼요\./);
});

test('03에서 용어 설명 보기가 꺼져 있으면 설명 줄이 없다', async () => {
  const html = await renderChoices({ SILHOUETTE: 11, NECK: null }, false);
  assert.doesNotMatch(html, /inline-term|aria-live|허리에서 아래로|괜찮아요/);
  assert.match(html, /role="switch"/);
});
