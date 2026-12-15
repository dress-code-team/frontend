import assert from 'node:assert/strict';
import test from 'node:test';
import { deleteRecord, editableRecord, recordChanges, updateRecord } from '../src/fitting/record.js';

const record = {
  fittingId: 19, shopName: '메종', rating: 3, likedText: '가볍다', dislikedText: '소매', freeText: '진주',
  designId: 71, imageUrl: '/files/designs/71.webp', photos: [{ mediaId: 2 }, { mediaId: 4 }],
  comparisons: [
    { categoryLabel: '소재', tagLabel: '레이스', tagId: 23 },
    { categoryLabel: '목선', tagLabel: null, tagId: null },
  ],
};
const before = editableRecord(record);
const changes = patch => recordChanges(before, { ...before, ...patch });

test('기존 별점과 태그, 사진을 채우고 별점만 변경하면 첨부와 평가를 전송하지 않는다', async () => {
  assert.deepEqual(before.tags, { 소재: '레이스' });
  assert.deepEqual(before.photoMediaIds, [2, 4]);
  assert.equal(before.reference.designId, 71);
  const calls = [];
  await updateRecord(19, changes({ rating: 5 }), (path, options) => {
    calls.push(path);
    assert.equal(options.method, 'PATCH');
    assert.deepEqual(JSON.parse(options.body), { rating: 5 });
    return new Response(null, { status: 200 });
  });
  assert.deepEqual(calls, ['/fittings/19']);
});

test('변경이 없으면 요청하지 않으며 명시적으로 비운 항목만 해제한다', async () => {
  await updateRecord(19, changes({ shopName: ' 메종 ', tags: { 소재: '레이스', 목선: null } }), assert.fail);
  const patch = changes({ likedText: ' ', freeText: '', reference: null, photoMediaIds: [], tags: { 소재: null } });
  await updateRecord(19, patch, (path, options) => {
    assert.equal(path, '/fittings/19');
    assert.deepEqual(JSON.parse(options.body), {
      likedText: null, freeText: null, designId: null, photoMediaIds: [], tagIds: [],
    });
    return new Response();
  });
});

test('태그를 바꾸면 전체 태그를 사전에서 확인하고 남은 사진과 교체 이미지 ID를 전송한다', async () => {
  const patch = changes({ tags: { 소재: '실크' }, reference: { designId: 84 }, photoMediaIds: [4, 5] });
  const calls = [];
  await updateRecord(19, patch, (path, options) => {
    calls.push(path);
    if (path === '/style-tags') return Response.json({ data: {
      categories: [{ label: '소재', tags: [{ label: '실크', tagId: 21 }] }],
    } });
    assert.deepEqual(JSON.parse(options.body), { tagIds: [21], designId: 84, photoMediaIds: [4, 5] });
    return new Response();
  });
  assert.deepEqual(calls, ['/style-tags', '/fittings/19']);
});

test('참고 이미지 오류와 삭제된 피팅을 구분하고 삭제 실패 후 재시도할 수 있다', async () => {
  const missing = code => Response.json({ success: false, code }, { status: 404 });
  await assert.rejects(updateRecord(19, { designId: 60 }, () => missing('DESIGN404')), { code: 'DESIGN404' });
  await assert.rejects(deleteRecord(19, () => missing('TOUR404')), { status: 404, code: 'TOUR404' });
  let calls = 0;
  const request = (path, options) => {
    assert.equal(path, '/fittings/19');
    assert.deepEqual(options, { method: 'DELETE' });
    return ++calls === 1 ? new Response(null, { status: 500 }) : Response.json({ success: true, data: null });
  };
  await assert.rejects(deleteRecord(19, request), { status: 500 });
  await deleteRecord(19, request);
  assert.equal(calls, 2);
});
