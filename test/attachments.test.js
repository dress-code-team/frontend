import assert from 'node:assert/strict';
import { test } from 'node:test';
import { generateReference, prepareReference, requestReport, restoreAttachments, uploadPhoto } from '../src/fitting/attachments.js';
import { createFitting } from '../src/fitting/review.js';

const created = data => Response.json({ success: true, data }, { status: 201 });
const reference = { inputDesignId: 7, requestKey: 'first' };

test('사진은 multipart file로 올리고 회원별 초안에는 유효한 ID만 남긴다', async () => {
  const file = new File(['sample'], 'sample.png', { type: 'image/png' });
  const mediaId = await uploadPhoto(file, (path, options) => {
    assert.equal(path, '/media');
    assert.equal(options.method, 'POST');
    assert.equal(options.headers, undefined);
    assert.equal(options.body.get('file'), file);
    return created({ mediaId: 31 });
  });
  assert.deepEqual(restoreAttachments({
    photoMediaIds: [mediaId, 31, '5', 0, 9], reference: { ...reference, designId: -1, url: 'untrusted' },
  }), { photoMediaIds: [31, 9], reference });
  assert.deepEqual(restoreAttachments({ reference: { designId: 32 } }), { photoMediaIds: [], reference: null });
});

test('빈 사진, 용량 초과, 잘못된 형식은 업로드하지 않고 인증 실패나 잘못된 응답도 구분한다', async () => {
  let calls = 0;
  for (const file of [{ size: 0 }, { size: 10485761 }, { size: 1, type: 'text/plain' }]) {
    await assert.rejects(uploadPhoto(file, () => calls++), { status: 400 });
  }
  assert.equal(calls, 0);
  const file = new File(['x'], 'photo.jpg', { type: 'image/jpeg' });
  await assert.rejects(uploadPhoto(file, () => new Response(null, { status: 401 })), { status: 401 });
  await assert.rejects(uploadPhoto(file, () => created({ mediaId: 0 })), { status: 201 });
});

test('피팅 생성 입력에는 사전 태그와 기타 글만 보내고 특징이 하나도 없으면 생성하지 않는다', async () => {
  const draft = { tags: { 소재: '레이스' }, freeText: ' 진주 ', shopName: '샵', likedText: '예쁘다' };
  const result = await prepareReference(draft, (path, options) => {
    if (path === '/style-tags') return Response.json({ data: {
      categories: [{ label: '소재', tags: [{ label: '레이스', tagId: 23 }] }],
    } });
    assert.equal(path, '/designs');
    assert.deepEqual(JSON.parse(options.body), { usage: 'FITTING', tagIds: [23], freeText: '진주' });
    return created({ designId: 7 });
  });
  assert.equal(result.inputDesignId, 7);
  assert.ok(result.requestKey);
  assert.equal(result.text, '진주');
  await assert.rejects(prepareReference({ tags: {}, freeText: ' ' }), { code: 'EMPTY_INPUT' });
});

test('이미지에 바라는 글은 기록의 기타 글 대신 보내고, 비우면 태그만 보낸다', async () => {
  const draft = { tags: { 소재: '레이스' }, freeText: '진주' };
  const sent = [];
  const request = (path, options) => {
    if (path === '/style-tags') return Response.json({ data: {
      categories: [{ label: '소재', tags: [{ label: '레이스', tagId: 23 }] }],
    } });
    sent.push(JSON.parse(options.body));
    return created({ designId: 7 });
  };
  assert.equal((await prepareReference(draft, request, ' 소매를 길게 ')).text, '소매를 길게');
  assert.equal((await prepareReference(draft, request, '  ')).text, '');
  assert.deepEqual(sent, [
    { usage: 'FITTING', tagIds: [23], freeText: '소매를 길게' }, { usage: 'FITTING', tagIds: [23] },
  ]);
  assert.equal(draft.freeText, '진주');
  await assert.rejects(prepareReference({ tags: {}, freeText: '진주' }, request, ''), { code: 'EMPTY_INPUT' });
});

test('새로고침해도 이미지에 적은 글은 100자까지 남고, 글이 아닌 값은 버린다', () => {
  const text = value => restoreAttachments({ reference: { ...reference, text: value } }).reference.text;
  assert.equal(text('소매를 길게'), '소매를 길게');
  assert.equal(text('가'.repeat(120)).length, 100);
  assert.equal(text(3), undefined);
});

test('생성 재시도는 같은 요청 키를 쓰고 저장은 결과 ID와 남긴 사진만 포함한다', async () => {
  let count = 0;
  const deps = { getStorage: () => ({ getItem: () => null }), fetch: async (url, options) => {
    if (url === '/api/image-generation-jobs') {
      count++;
      assert.deepEqual(JSON.parse(options.body), reference);
      if (count === 1) throw new Error('offline');
      return Response.json({ success: true, data: { jobId: 8 } });
    }
    assert.equal(url, '/api/image-generation-jobs/8');
    return Response.json({ success: true, data: { status: 'SUCCEEDED', resultDesign: { designId: 91 } } });
  } };
  const controller = new AbortController();
  controller.abort();
  assert.equal(await generateReference(reference, controller.signal, deps), null);
  assert.equal(count, 0);
  await assert.rejects(generateReference(reference, undefined, deps), { status: 0 });
  const job = await generateReference(reference, undefined, deps);
  const draft = { shopName: '샵', rating: 3, reference: { ...reference, designId: job.resultDesignId }, photoMediaIds: [31, 9] };
  const response = await createFitting(draft, (url, options) => {
    assert.equal(url, '/me/fittings');
    assert.deepEqual(JSON.parse(options.body), { shopName: '샵', rating: 3, designId: 91, photoMediaIds: [31, 9] });
    return created({ fittingId: 1 });
  });
  assert.equal(response.status, 201);
});

test('분석 요청 접수와 중복, 서버 오류, 통신 실패가 피팅 재저장으로 이어지지 않는다', async () => {
  const notice = await requestReport((path, options) => {
    assert.equal(path, '/taste-reports');
    assert.equal(options.method, 'POST');
    assert.equal(options.body, undefined);
    return Response.json({ success: true, data: { reportId: 1, status: 'PENDING' } }, { status: 202 });
  });
  assert.match(notice, /시작/);
  assert.match(await requestReport(() => new Response(null, { status: 409 })), /이미/);
  assert.match(await requestReport(() => new Response(null, { status: 500 })), /다시 저장하지/);
  assert.match(await requestReport(() => Promise.reject(new Error())), /다시 저장하지/);
});
