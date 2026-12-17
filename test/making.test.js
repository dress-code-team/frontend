import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { createServer } from 'vite';
import { makingMessage, waitedLabel, waitedSeconds } from '../src/making/progress.js';

let server;
let Making;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-making-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  Making = (await server.ssrLoadModule('/src/making/Making.jsx')).default;
});

after(async () => { await server?.close(); });

test('기다린 시간에 따라 안내 문구가 바뀌고 마지막 문구에서 멈춘다', () => {
  assert.equal(makingMessage(0), '고른 스타일을 살펴보고 있어요');
  assert.equal(makingMessage(5), makingMessage(0));
  assert.equal(makingMessage(6), '드레스를 그리고 있어요');
  assert.equal(makingMessage(20), '꼼꼼히 그리느라 조금 걸려요');
  assert.equal(makingMessage(45), '조금만 더 기다려 주세요');
  assert.equal(makingMessage(300), makingMessage(45));
});

test('화면마다 다른 안내 문구를 쓸 수 있다', () => {
  const steps = [[0, '처음'], [3, '다음']];
  assert.deepEqual([0, 2, 3, 99].map(seconds => makingMessage(seconds, steps)), ['처음', '처음', '다음', '다음']);
});

test('기다린 시간은 1분부터 분을 함께 적는다', () => {
  assert.equal(waitedLabel(0), '0초');
  assert.equal(waitedLabel(59), '59초');
  assert.equal(waitedLabel(60), '1분 0초');
  assert.equal(waitedLabel(83), '1분 23초');
});

test('같은 요청은 다른 화면에 다녀와도 시간이 이어지고 새 요청은 처음부터 센다', () => {
  assert.equal(waitedSeconds('a', 1_000), 0);
  assert.equal(waitedSeconds('a', 13_500), 12);
  assert.equal(waitedSeconds('b', 13_500), 0);
  // 기기 시각이 뒤로 가도 음수로 보이지 않는다.
  assert.equal(waitedSeconds('a', 0), 0);
});

test('시작 시각은 최근 요청 20개만 기억하고 오래된 것부터 지운다', () => {
  for (let index = 0; index <= 20; index += 1) waitedSeconds(`many-${index}`, 1_000);
  // 남아 있는 요청은 시간이 이어지고, 밀려난 첫 요청은 처음부터 센다.
  assert.equal(waitedSeconds('many-1', 11_000), 10);
  assert.equal(waitedSeconds('many-20', 11_000), 10);
  assert.equal(waitedSeconds('many-0', 11_000), 0);
});

test('문구만 화면 낭독기에 알리고 매초 바뀌는 시간은 숨긴다', () => {
  const html = renderToStaticMarkup(createElement(Making, { requestKey: 'render' }));
  assert.match(html, /<p role="status">고른 스타일을 살펴보고 있어요<\/p>/);
  assert.match(html, /<small aria-hidden="true">기다린 시간 0초<\/small>/);
});
