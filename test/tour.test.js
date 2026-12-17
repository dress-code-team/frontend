import assert from 'node:assert/strict';
import test from 'node:test';
import { bubblePlacement, markTourSeen, nextStep, shouldShowTour, TOUR_STEPS, tourKey } from '../src/guide/tour.js';

function memory() {
  const items = new Map();
  return () => ({ getItem: key => items.get(key) ?? null, setItem: (key, value) => items.set(key, value) });
}
const broken = () => { throw new Error('저장소 없음'); };

test('홈, 기록, 취향 분석, 마이 순서로 네 단계를 지나면 끝난다', () => {
  assert.deepEqual(TOUR_STEPS.map(step => step.tab), ['home', 'fitting', 'report', 'my']);
  assert.deepEqual([0, 1, 2, 3].map(nextStep), [1, 2, 3, null]);
});

test('회원마다 한 번만 띄우고, 본 기록은 회원별 키에 남는다', () => {
  const storage = memory();
  assert.equal(tourKey(7), 'guide-tour-v1:7');
  assert.equal(shouldShowTour({ userId: 7 }, storage), true);
  markTourSeen(7, storage);
  assert.equal(shouldShowTour({ userId: 7 }, storage), false);
  assert.equal(shouldShowTour({ userId: 8 }, storage), true);
});

test('다시 보기는 본 뒤에도 띄운다', () => {
  const storage = memory();
  markTourSeen(7, storage);
  assert.equal(shouldShowTour({ userId: 7, replay: true }, storage), true);
});

test('회원 번호가 없거나 저장소를 쓸 수 없으면 저절로 띄우지 않고 오류도 내지 않는다', () => {
  assert.equal(shouldShowTour({ userId: undefined }, memory()), false);
  assert.equal(shouldShowTour({ userId: 7 }, broken), false);
  assert.doesNotThrow(() => markTourSeen(7, broken));
});

test('말풍선은 탭바 안에 두고 화살표는 짚는 탭의 가운데를 가리킨다', () => {
  // 가운데에 고정한 390px 탭바(데스크톱)
  const bar = { left: 445, right: 835, width: 390, top: 731 };
  for (let index = 0; index < 4; index += 1) {
    const tab = { left: bar.left + index * 97.5, width: 97.5 };
    const place = bubblePlacement(tab, bar, 800);
    assert.ok(place.left >= bar.left + 12 && place.left + place.width <= bar.right - 12);
    assert.equal(place.left + place.arrow, tab.left + tab.width / 2);
    assert.equal(place.bottom, 800 - 731 + 12);
  }
});
