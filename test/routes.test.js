import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router';
import { createServer } from 'vite';
import { TOKEN_KEY, startPath } from '../src/auth/google.js';

let server;
let App;
let Rankings;

before(async () => {
  server = await createServer({
    cacheDir: 'node_modules/.vite-routes-test',
    server: { middlewareMode: true, hmr: false },
    appType: 'custom',
  });
  ({ default: App } = await server.ssrLoadModule('/src/App.jsx'));
  ({ Rankings } = await server.ssrLoadModule('/src/home/Home.jsx'));
});

after(async () => { await server?.close(); });

function render(path) {
  return renderToStaticMarkup(createElement(MemoryRouter, { initialEntries: [path] }, createElement(App)));
}

test('홈에 서비스 이름을 표시한다', () => {
  assert.match(render('/'), /<h1>드레스코드<\/h1>/);
  assert.match(render('/'), /login-image"><img src="[^"]+login-bride[^"]*" alt=""/);
});

test('로그인한 채로 첫 주소에 오면 로그인 화면을 그리지 않고, 다시 로그인하라고 보낸 경우에는 그린다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    assert.doesNotMatch(render('/'), /Google로 계속하기/);
    const relogin = render({ pathname: '/', state: { relogin: true } });
    assert.match(relogin, /다시 로그인해 주세요/);
    assert.match(relogin, /Google로 계속하기/);
  });
  withTokens(null, () => assert.match(render('/'), /Google로 계속하기/));
  withTokens('{broken', () => assert.match(render('/'), /Google로 계속하기/));
});

test('홈에서 기록을 추가하고 상세 경로로 이동할 수 있다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const home = render({ pathname: '/home', state: { fittingSaved: true, cleanupFailed: true } });
    assert.match(home, /드레스 기록을 저장했어요/);
    assert.match(home, /임시 초안/);
    assert.match(home, /드레스 순위를 불러오는 중/);
    assert.match(home, /href="\/fittings\/new"/);
    assert.match(render('/fittings/17'), /드레스 순위로/);
  });
  withTokens(null, () => assert.doesNotMatch(render('/fittings/17'), /드레스 순위로/));
});

test('순위 카드와 빈 목록, 재시도, 로그인 만료를 구분한다', () => {
  const list = props => renderToStaticMarkup(createElement(MemoryRouter, null, createElement(Rankings, props)));
  const first = { fittingId: 17, rank: 1, sequenceNo: 2, shopName: '샵', rating: 5,
    matchPercent: 83, matchedCount: 5, comparedCount: 6 };
  assert.match(list({ data: [first] }), /href="\/fittings\/17".*2번 드레스.*5점 중 5점.*83%.*비교 6개 중<br\/>5개 일치/);
  assert.match(list({ data: [{ ...first, matchPercent: null }] }), /비교 불가/);
  assert.match(list({ data: [{ ...first, matchPercent: 0, matchedCount: 0 }] }), />0%</);
  assert.match(list({ data: [] }), /첫 드레스/);
  assert.match(list({ error: { status: 500 }, retry() {} }), /다시 시도/);
  assert.match(list({ error: { status: 401 } }), /로그인 화면으로/);
});

test('상세는 여섯 분류의 비교 결과와 일치율을 표시하고 비교 불가와 실제 0%를 구분한다', async () => {
  const { RecordDetail } = await server.ssrLoadModule('/src/fitting/RecordPage.jsx');
  for (const [matchPercent, matchedCount] of [[83, 5], [100, 6], [50, 3], [0, 0], [null, 0]]) {
    const data = {
      sequenceNo: 2, shopName: '샵', rating: 4, matchPercent, matchedCount,
      comparedCount: matchPercent === null ? 0 : 6, freeText: '긴 소매', likedText: '진주', dislikedText: '무게',
      photos: [{ mediaId: 1, url: '/files/fittings/1' }, { mediaId: 2, url: '/files/fittings/2' }],
      comparisons: Array.from({ length: 6 }, (_, i) => ({
        categoryCode: String(i), categoryLabel: '분류' + i, tagLabel: '선택' + i,
        result: matchPercent === null ? 'SKIPPED' : i < matchedCount ? 'MATCH' : 'DIFF',
      })),
    };
    const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement(RecordDetail, { data })));
    assert.equal((html.match(/<dt>/g) ?? []).length, 6);
    assert.equal((html.match(/>일치</g) ?? []).length, matchedCount);
    assert.equal((html.match(/>다름</g) ?? []).length, data.comparedCount - matchedCount);
    assert.equal((html.match(/>비교 제외</g) ?? []).length, 6 - data.comparedCount);
    assert.ok(html.includes(matchPercent === null ? '비교 불가' : '>' + matchPercent + '%'));
    assert.match(html, /긴 소매.*진주.*무게.*첨부 사진/);
  }
});

test('알 수 없는 경로에서 홈으로 복귀할 수 있다', () => {
  assert.match(render('/missing'), /href="\/"/);
});

test('첫 화면에 구글 로그인 버튼을 표시한다', () => {
  assert.match(render('/'), /Google로 계속하기/);
});

test('구글 콜백 경로에서 진행 상태를 표시한다', () => {
  assert.match(render('/auth/google/callback'), /로그인하는 중입니다/);
});

// terms는 이 브라우저에 남긴 용어 설명 보기 설정('true' | 'false')이다.
function withTokens(value, run, draft = null, key = 'fitting-draft-v2:1', terms = null) {
  const items = new Map([[TOKEN_KEY, value], [key, draft]]);
  globalThis.window = {
    sessionStorage: { getItem: key => items.get(key) ?? null },
    localStorage: { getItem: key => (key === 'terminology-enabled' ? terms : null) },
  };
  try {
    run();
  } finally {
    delete globalThis.window;
  }
}

test('평가에 촬영 안내와 사진을 표시하고 생성 진행 중에는 이미지 없이 계속하거나 기다린다', () => {
  const draft = { shopName: '샵', freeText: '진주', help: false, photoMediaIds: [1, 2],
    reference: { inputDesignId: 3, requestKey: 'pending' } };
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    const html = render('/fittings/new/review');
    assert.match(html, /촬영이 허용된 샵.*나만 볼 수 있어요/);
    assert.match(html, /사진 2 빼기/);
    assert.match(html, /이미지 없이 계속/);
    assert.match(html, /type="submit" disabled/);
    assert.doesNotMatch(html, /src=".*files\/fittings/);
  }, JSON.stringify(draft));
});

test('상세 첨부 주소는 인증 조회 전이나 잘못된 경로일 때 이미지 원본에 직접 노출하지 않는다', async () => {
  const { Thumbnail } = await server.ssrLoadModule('/src/home/Home.jsx');
  for (const photoUrl of ['https://example.org/files/fittings/19', '/files/fittings/19', 'https://example.org/other']) {
    const html = renderToStaticMarkup(createElement(Thumbnail, { photoUrl, alt: '피팅 사진 1' }));
    assert.match(html, photoUrl.endsWith('/other') ? /불러오지 못했어요/ : /불러오는 중/);
    assert.doesNotMatch(html, /<img|example.org|files\/fittings/);
  }
});

test('구버전 로그인은 동일 세션의 초안만 복원한다', () => {
  const draft = JSON.stringify({ shopName: '이전 샵', tags: {}, freeText: '', help: true });
  for (const draftSessionId of ['first', 'second']) {
    withTokens(JSON.stringify({ accessToken: 'a', draftSessionId }), () => {
      assert.equal(render('/fittings/new/review').includes('이전 샵'), draftSessionId === 'first');
    }, draft, 'fitting-draft-v2:session:first');
  }
});

test('평가 화면을 새로 열어도 같은 탭의 입력 초안을 복원한다', () => {
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    const review = render('/fittings/new/review');
    assert.match(review, /드레스 평가/);
    assert.match(review, /테스트샵/);
    assert.match(review, /레이스/);
    assert.match(review, /진주/);
    assert.match(review, /href="\/fittings\/new"/);
  }, JSON.stringify({ shopName: '테스트샵', tags: { 소재: '레이스' }, freeText: '진주' }));
});

test('용어 설명 보기는 저장된 설정이 기준이고, 이전 초안에 남은 값은 따르지 않는다', () => {
  const session = JSON.stringify({ accessToken: 'a', userId: 1 });
  const key = 'fitting-draft-v2:1';
  const legacy = help => JSON.stringify({ shopName: '테스트샵', tags: {}, freeText: '', help });
  // 설정이 꺼져 있으면 초안에 help: true가 남아 있어도 설명을 숨긴다.
  withTokens(session, () => {
    const form = render('/fittings/new');
    assert.doesNotMatch(form, /class="guide"/);
    assert.doesNotMatch(form, /role="switch"[^>]*checked/);
    assert.match(form, /value="테스트샵"/);
  }, legacy(true), key, 'false');
  // 설정이 켜져 있으면 초안에 help: false가 남아 있어도 설명을 보여 준다.
  withTokens(session, () => {
    const form = render('/fittings/new');
    assert.match(form, /class="guide"/);
    assert.match(form, /role="switch"[^>]*checked/);
  }, legacy(false), key, 'true');
  // 남긴 설정이 없으면 켠다. help가 없는 새 초안도 복원한다.
  withTokens(session, () => {
    const form = render('/fittings/new');
    assert.match(form, /class="guide"/);
    assert.match(form, /value="테스트샵"/);
  }, JSON.stringify({ shopName: '테스트샵', tags: {}, freeText: '' }), key);
});

test('손상된 초안은 무시하고 기록 화면에서 다시 시작한다', () => {
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    assert.doesNotMatch(render('/fittings/new/review'), /드레스 평가/);
    assert.match(render('/fittings/new'), /샵 이름/);
  }, '{');
});

test('다른 회원이나 식별자가 없는 세션에는 이전 회원의 초안을 노출하지 않는다', () => {
  for (const userId of [2, undefined]) {
    withTokens(JSON.stringify({ accessToken: 'b', userId }), () => {
      assert.doesNotMatch(render('/fittings/new/review'), /드레스 평가|이전 샵/);
      assert.doesNotMatch(render('/fittings/new'), /이전 샵/);
    }, JSON.stringify({ shopName: '이전 샵', tags: {}, freeText: '', help: true }));
  }
});

test('로그인 후 도착할 화면이 있다', () => {
  withTokens(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }), () => {
    assert.match(render('/taste'), /<h1>취향 탐색<\/h1>/);
    assert.match(render('/home'), /내 드레스 순위/);
  });
});

test('시안 없는 회원에게 startPath가 돌려주는 경로는 앱에 등록돼 있다', () => {
  const login = { hasBaseDesign: false };
  const pathname = startPath(login);
  assert.equal(pathname, '/taste/intro');
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const html = render({ pathname, state: { login } });
    assert.match(html, /내 취향을 먼저 알려주세요/);
    assert.doesNotMatch(html, /페이지를 찾을 수 없습니다/);
  });
});

test('취향 탐색 화면은 이미지를 받기 전에 불러오는 중임을 알린다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const taste = render('/taste');
    assert.match(taste, /class="taste"/);
    assert.match(taste, /role="status">드레스 이미지를 불러오는 중이에요/);
    assert.doesNotMatch(taste, /좋아요|싫어요/);
  });
});

test('내 취향 확인 화면은 선택지를 받기 전에 불러오는 중임을 알린다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const confirm = render('/taste/confirm');
    assert.match(confirm, /내 취향 확인/);
    assert.match(confirm, /role="progressbar"[^>]*aria-valuenow="33"/);
    assert.match(confirm, /role="status">선택지를 불러오는 중이에요/);
    assert.doesNotMatch(confirm, /이 취향으로 계속/);
  });
  withTokens(null, () => {
    assert.doesNotMatch(render('/taste/confirm'), /내 취향 확인/);
  });
});

test('기본 시안 화면은 넘겨받은 입력이 없으면 만든 시안을 불러온다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const base = render('/base');
    assert.match(base, /내 취향 기본 시안/);
    assert.match(base, /role="progressbar"[^>]*aria-valuenow="83"/);
    assert.match(base, /role="status">기본 시안을 불러오는 중이에요/);
    assert.doesNotMatch(base, /다시 하기|만들고 있어요/);
  });
  withTokens(null, () => {
    assert.doesNotMatch(render('/base'), /기본 시안/);
  });
});

test('토큰이 없으면 로그인이 필요한 화면을 보여주지 않는다', () => {
  withTokens(null, () => {
    assert.doesNotMatch(render('/fittings/new'), /샵 이름/);
    assert.doesNotMatch(render('/taste'), /취향 탐색<\/h1>/);
    assert.doesNotMatch(render('/home'), /내 드레스 순위/);
  });
});

test('로그인 후 기록 화면에서 여섯 분류를 미선택으로 시작한다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    assert.match(render('/home'), /href="\/fittings\/new"/);
    const form = render('/fittings/new');
    assert.equal(form.match(/<fieldset>/g)?.length, 6);
    assert.equal(form.match(/checked=""/g)?.length, 7);
    assert.match(form, /다음: 평가하기/);
    assert.doesNotMatch(render('/fittings/new/review'), /드레스 평가/);
  });
});

test('웨딩홀 화면은 등록한 값을 불러오고, 시작 흐름에서는 그동안에도 건너뛸 수 있다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const start = render('/hall');
    assert.match(start, /예식 장소는 정하셨나요/);
    assert.match(start, /다음 샵에 전할 요청 문장에 활용해요/);
    assert.match(start, /role="status">홀 정보를 불러오는 중이에요/);
    assert.match(start, /aria-valuenow="50"/);
    assert.match(start, /아직 못 정했어요/);
    assert.doesNotMatch(start, /홀 등록하기|class="tabbar"/);
    const edit = render('/my/hall');
    assert.match(edit, /aria-label="마이페이지로"/);
    assert.doesNotMatch(edit, /아직 못 정했어요|role="progressbar"|저장하기<|class="tabbar"/);
  });
  withTokens(null, () => {
    for (const path of ['/hall', '/my/hall']) assert.doesNotMatch(render(path), /예식 장소/);
  });
});

test('취향을 확인한 다음에는 웨딩홀, 그다음에는 기본 시안으로 간다', async () => {
  const confirm = await server.ssrLoadModule('/src/taste/TasteConfirm.jsx');
  const hall = await server.ssrLoadModule('/src/hall/WeddingHall.jsx');
  assert.equal(confirm.NEXT_PATH, '/hall');
  assert.equal(hall.NEXT_PATH, '/base');
});

const tabLinks = html => [...(html.match(/<nav class="tabbar"[^]*?<\/nav>/)?.[0] ?? '').matchAll(/<a [^>]*>/g)]
  .map(([tag]) => ({ href: tag.match(/href="([^"]*)"/)[1], current: tag.includes('aria-current="page"') }));

test('하단 탭 네 개를 보여주고 현재 탭만 표시한다', () => {
  const paths = ['/home', '/fittings/new', '/report', '/my'];
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    for (const [path, current] of [...paths.map(p => [p, p]), ['/fittings/new/review', '/fittings/new'], ['/fittings/17', '/home']]) {
      assert.deepEqual(tabLinks(render(path)), paths.map(href => ({ href, current: href === current })), path);
    }
  }, JSON.stringify({ shopName: '테스트샵', tags: {}, freeText: '', help: true }));
});

test('취향 탭은 리포트를 연다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    assert.match(render('/report'), /내 취향 리포트/);
  });
});

test('마이페이지는 내 정보를 읽기 전에도 메뉴를 보여 주고, 저장하는 항목은 잠근다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const my = render('/my');
    assert.match(my, /<h1>마이페이지<\/h1>/);
    assert.match(my, /내 정보를 불러오는 중/);
    assert.match(my, /<button[^>]*disabled=""[^>]*>닉네임 변경/);
    assert.match(my, /<input[^>]*role="switch"[^>]*disabled=""/);
    assert.doesNotMatch(my, /href="\/taste"|취향 탐색 다시 하기|<h2>내 취향<\/h2>/);
    assert.match(my, /<h2>내 정보<\/h2>.*href="\/my\/hall".*<h2>설정<\/h2>/);
    assert.match(my, /<h2>계정<\/h2><button[^>]*>로그아웃<\/button>/);
    assert.match(my, /<a[^>]*href="\/my\/withdraw"[^>]*>회원 탈퇴<\/a>/);
  });
});

test('리포트는 0벌에서 과거 결과를 숨기고 1벌부터 분석할 수 있다', async () => {
  const { ReportView } = await server.ssrLoadModule('/src/report/Report.jsx');
  const report = { reportId: 1, recordCount: 1, result: {
    likedTags: ['레이스'], dislikedTags: ['비즈'], translations: [{ original: '가벼워요', term: '경량' }],
    requestSentence: '가벼운 드레스를 보여 주세요.',
  } };
  const view = (count, data, job = {}) => renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(ReportView, { rankings: { data: Array(count) }, latest: { data }, job })));
  const empty = view(0, report);
  assert.match(empty, /첫 드레스 기록하기/);
  assert.doesNotMatch(empty, /복사하기|분석하기/);
  assert.match(view(1, null), /아직 기록이 적어요.*아직 완료된 분석이 없어요.*취향 분석하기/);
  assert.doesNotMatch(view(3, null), /아직 기록이 적어요/);
  const pending = view(2, report, { busy: true });
  assert.match(pending, /이전에 완료한 결과.*레이스.*비즈.*가벼워요.*경량.*가벼운 드레스를 보여 주세요.*복사하기/);
  assert.doesNotMatch(pending, /다시 분석하기/);
  assert.match(pending, /<p role="status">남긴 기록을 살펴보고 있어요<\/p><small aria-hidden="true">기다린 시간 0초/);
  assert.doesNotMatch(view(1, null, { busy: true }), /이전에 완료한 결과/);
  assert.match(view(2, report, { error: { message: '분석 실패' } }), /분석 실패.*다시 시도.*복사하기/);
  assert.match(view(2, report, { error: { status: 409, message: '분석 중' } }), /최신 결과 확인.*복사하기/);
  assert.match(view(2, report, { id: 2, error: { status: 500 } }), /분석 상태 다시 확인/);
});

test('로그인 전 화면과 취향 탐색에는 하단 탭이 없다', () => {
  for (const token of [null, JSON.stringify({ accessToken: 'a' })]) {
    withTokens(token, () => {
      for (const path of ['/', '/auth/google/callback', '/taste', '/taste/confirm', '/hall', '/my/hall', '/base', '/missing']) {
        assert.doesNotMatch(render(path), /class="tabbar"/, path);
      }
    });
  }
  withTokens(null, () => {
    for (const path of ['/home', '/fittings/new', '/fittings/17', '/report', '/my']) {
      assert.doesNotMatch(render(path), /class="tabbar"|준비 중/, path);
    }
  });
});

test('이동을 막으면 하단 탭에 링크가 없고 현재 탭 표시는 남는다', async () => {
  const { default: TabBar } = await server.ssrLoadModule('/src/nav/TabBar.jsx');
  const html = renderToStaticMarkup(createElement(MemoryRouter, null,
    createElement(TabBar, { current: 'fitting', disabled: true })));
  assert.doesNotMatch(html, /<a |href=/);
  assert.equal(html.match(/aria-disabled="true"/g)?.length, 4);
  assert.equal(html.match(/aria-current="page"/g)?.length, 1);
});

test('샵 이름이 100자를 넘어도 다른 입력까지 복원하고, 평가 화면은 열지 않는다', () => {
  const shopName = '가'.repeat(101);
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    const form = render('/fittings/new');
    assert.match(form, new RegExp(`value="${shopName}"`));
    assert.match(form, /진주 단추/);
    assert.doesNotMatch(render('/fittings/new/review'), /드레스 평가/);
  }, JSON.stringify({ shopName, tags: {}, freeText: '진주 단추', help: false }));
});

test('임시 저장에 실패한 초안은 저장소의 이전 값보다 먼저 복원하고, 회원끼리 섞지 않는다', async () => {
  const { holdDraft, releaseDraft } = await server.ssrLoadModule('/src/fitting/draft.js');
  const stale = JSON.stringify({ shopName: '이전 입력', tags: {}, freeText: '', help: false });
  holdDraft('fitting-draft-v2:1', { shopName: '최신 입력', tags: {}, freeText: '', help: false, rating: 0, likedText: '', dislikedText: '' });
  try {
    withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
      assert.match(render('/fittings/new'), /value="최신 입력"/);
    }, stale);
    withTokens(JSON.stringify({ accessToken: 'b', userId: 2 }), () => {
      assert.doesNotMatch(render('/fittings/new'), /최신 입력|이전 입력/);
    }, stale);
  } finally {
    releaseDraft('fitting-draft-v2:1');
  }
  withTokens(JSON.stringify({ accessToken: 'a', userId: 1 }), () => {
    assert.match(render('/fittings/new'), /value="이전 입력"/);
  }, stale);
});

test('식별자를 저장하지 못한 구버전 로그인도 로그인한 동안 같은 초안을 찾고, 로그아웃하면 버린다', async () => {
  const { fallbackSessionId, logout } = await server.ssrLoadModule('/src/auth/api.js');
  const { holdDraft, releaseDraft } = await server.ssrLoadModule('/src/fitting/draft.js');
  const key = 'fitting-draft-v2:session:' + fallbackSessionId();
  holdDraft(key, { shopName: '구버전 입력', tags: {}, freeText: '', help: false, rating: 0, likedText: '', dislikedText: '' });
  const session = JSON.stringify({ accessToken: 'a' });
  try {
    for (const path of ['/fittings/new', '/fittings/new']) {
      withTokens(session, () => assert.match(render(path), /value="구버전 입력"/));
    }
    await logout({ getStorage: () => ({ removeItem() {}, getItem: () => session }), fetch: async () => Response.json({ success: true }) });
    withTokens(session, () => assert.doesNotMatch(render('/fittings/new'), /구버전 입력/));
  } finally {
    releaseDraft(key);
  }
});

test('회원 탈퇴 화면은 탭바 없이 확인 전 버튼을 잠그고, 로그인하지 않으면 보여 주지 않는다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const screen = render('/my/withdraw');
    assert.match(screen, /정말 탈퇴하시겠어요/);
    assert.match(screen, /<button type="submit" disabled="">탈퇴하기<\/button>/);
    assert.doesNotMatch(screen, /class="tabbar"/);
  });
  withTokens(null, () => assert.doesNotMatch(render('/my/withdraw'), /정말 탈퇴하시겠어요/));
  const login = render({ pathname: '/', state: { relogin: true } });
  assert.match(login, /다시 로그인해 주세요/);
  assert.doesNotMatch(render('/'), /다시 로그인해 주세요/);
});

test('홈은 순위 제목 옆에 기준 링크와 정렬 안내를 두고, 시트는 열기 전에는 그리지 않는다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    const home = render('/home');
    assert.match(home, /<h2>내 드레스 순위<\/h2><button type="button" aria-haspopup="dialog">.*순위 기준<\/button>/);
    assert.match(home, /별점이 높은 순이고, 같으면 일치율 순이에요/);
    assert.doesNotMatch(home, /<dialog/);
    const open = render({ pathname: '/home', state: { sheet: true } });
    assert.match(open, /순위는 이렇게 정해져요/);
    assert.equal(open.match(/<li>/g).length, 4);
    assert.match(open, /알겠어요<\/button>/);
    // 아이콘은 장식이라 읽지 않고, 뜻을 설명하는 문장은 목록 밖 상자에 둔다.
    assert.equal(open.match(/<li><svg viewBox="0 0 24 24" aria-hidden="true">/g).length, 4);
    const text = open.slice(open.indexOf('<ul role="list">'), open.indexOf('<button type="button">알겠어요')).replace(/<[^>]+>/g, '');
    assert.equal(text, '별점이 높은 드레스가 위에 있어요'
      + '별점이 같으면 일치율이 높은 순, 비교 불가는 그 뒤예요. 일치율도 같으면 먼저 기록한 드레스가 위예요'
      + '일치율은 위쪽의 내 취향 기본 시안과 비교해요'
      + '어느 한쪽이 모르겠음인 분류는 비교에서 빠져요'
      + '비교 N개 중 M개 일치는 비교한 항목 N개 가운데 같은 것이 M개라는 뜻이에요');
    assert.match(open, /<\/ul><p><strong>비교 N개 중 M개 일치<\/strong>/);
    for (const word of ['별점', '일치율', '내 취향 기본 시안', '모르겠음']) assert.ok(open.includes(`<strong>${word}</strong>`), word);
  });
});

test('홈 제목은 가이드가 끝난 뒤 포커스를 받을 수 있다', () => {
  withTokens(JSON.stringify({ accessToken: 'a' }), () => {
    assert.match(render('/home'), /<h1 tabindex="-1">드레스코드<\/h1>/);
  });
});
