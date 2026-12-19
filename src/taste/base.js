import { TOKEN_KEY } from '../auth/google.js';
import { fetchImageJob } from './api.js';

/** 이미지 생성 요청 키. 사용자가 만들기를 한 번 누를 때마다 하나를 쓴다. */
export function newRequestKey(source = globalThis.crypto) {
  return source.randomUUID();
}

/** 앞 화면이 넘긴 생성 요청. 형식이 맞지 않으면 null이고, 그때는 이미 만든 시안을 불러온다. */
export function readEntry(state) {
  const { designId, requestKey, baseDesignId } = state ?? {};
  return Number.isSafeInteger(designId) && typeof requestKey === 'string' && requestKey
    ? { designId, requestKey, ...(Number.isSafeInteger(baseDesignId) && { baseDesignId }) }
    : null;
}

const PENDING_KEY = 'base-pending';
const sessionStore = () => window.sessionStorage;
export const pendingBaseKey = userId => `${PENDING_KEY}:${userId}`;

// 로그인한 사용자별로 따로 둔다. 같은 탭에서 다른 계정으로 들어와도 남의 요청을 이어 보지 않는다.
function pendingKey(storage) {
  const userId = JSON.parse(storage.getItem(TOKEN_KEY))?.userId;
  return Number.isSafeInteger(userId) ? pendingBaseKey(userId) : null;
}

/**
 * 아직 끝나지 않은 생성 요청을 기억한다. 만드는 동안 다른 화면에 다녀오면 앞 화면이 넘긴 값이 사라지므로,
 * 돌아왔을 때 같은 요청 키로 이어 보려고 둔다. 저장소를 쓸 수 없으면 기억하지 않는다.
 */
export function rememberPending({ designId, requestKey, baseDesignId, selections, freeText }, getStorage = sessionStore) {
  try {
    const storage = getStorage();
    const key = pendingKey(storage);
    if (key) storage.setItem(key, JSON.stringify({ designId, requestKey, baseDesignId, selections, freeText }));
  } catch {
    // 기억하지 못해도 이 화면에서는 그대로 만든다.
  }
}

/** 기억해 둔 생성 요청. 없거나 형식이 맞지 않으면 null. */
export function readPending(getStorage = sessionStore) {
  try {
    const storage = getStorage();
    const key = pendingKey(storage);
    const saved = key ? JSON.parse(storage.getItem(key)) : null;
    const entry = readEntry(saved);
    return entry ? { ...entry, selections: saved.selections, freeText: saved.freeText } : null;
  } catch {
    return null;
  }
}

/** 시안이 완성됐거나 생성이 실패로 끝나 더 이어 볼 것이 없을 때 지운다. */
export function forgetPending(getStorage = sessionStore) {
  try {
    const storage = getStorage();
    const key = pendingKey(storage);
    if (key) storage.removeItem(key);
  } catch {
    // 지우지 못해도 다음에 같은 요청 키로 물으면 끝난 작업이 돌아온다.
  }
}

/** 시작 흐름에서 기본 시안 바로 앞에 있는 웨딩홀 화면. */
export const HALL_PATH = '/hall';
export const HOME_PATH = '/home';

/**
 * 헤더의 뒤로가 갈 곳. 시작 흐름으로 들어왔으면 바로 앞의 웨딩홀 화면이다.
 * 같은 디자인 ID와 요청 키를 돌려주므로, 거기서 다시 넘어와도 이미지를 새로 만들지 않는다.
 * 이미 만든 시안을 보러 들어왔으면 홈이다.
 */
export function backTarget(state) {
  const entry = readEntry(state);
  return entry
    ? { path: HALL_PATH, label: '웨딩홀로', state: { ...entry, selections: state.selections, freeText: state.freeText } }
    : { path: HOME_PATH, label: '홈으로' };
}

const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });
const STOPPED = Symbol('stopped');

/**
 * 작업이 끝날 때까지 상태를 다시 묻는다. 끝난 작업을 돌려주고, 화면을 벗어났으면(signal) null,
 * timeoutMs가 지나도 끝나지 않으면 { timeout: true }를 돌려준다. 연결이 잠깐 끊긴 것은 몇 번까지 넘긴다.
 * 시간은 응답 횟수가 아니라 흐른 시간으로 재므로, 응답이 오지 않는 요청도 제때 멈춘다.
 */
export async function waitForJob(jobId, {
  fetchJob = fetchImageJob, sleep = wait, signal,
  intervalMs = 2000, timeoutMs = 5 * 60 * 1000, maxErrors = 3,
} = {}) {
  if (signal?.aborted) return null;
  // 화면을 벗어나거나 시간이 다 되면 진행 중인 요청과 대기를 함께 멈춘다.
  const limit = new AbortController();
  let timedOut = false;
  const leave = () => limit.abort();
  signal?.addEventListener('abort', leave, { once: true });
  const timer = setTimeout(() => { timedOut = true; limit.abort(); }, timeoutMs);
  const stopped = new Promise(resolve => {
    limit.signal.addEventListener('abort', () => resolve(STOPPED), { once: true });
  });
  try {
    let errors = 0;
    while (!limit.signal.aborted) {
      try {
        const job = await Promise.race([fetchJob(jobId, { signal: limit.signal }), stopped]);
        if (job === STOPPED) break;
        errors = 0;
        if (job.status === 'SUCCEEDED' || job.status === 'FAILED') return job;
      } catch (error) {
        if (limit.signal.aborted) break;
        errors += 1;
        if (error.status !== 0 || errors >= maxErrors) throw error;
      }
      await Promise.race([sleep(intervalMs), stopped]);
    }
    return timedOut ? { timeout: true } : null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', leave);
  }
}

/**
 * 다시 불러올 때 쓸 이미지 주소. 실패한 응답을 브라우저가 기억해 두었을 수 있어 주소를 조금 바꾼다.
 * 처음에는 원래 주소 그대로 써서 저장된 이미지를 다시 받지 않는다.
 */
export function imageSource(imageUrl, attempt) {
  if (attempt === 0) return imageUrl;
  return `${imageUrl}${imageUrl.includes('?') ? '&' : '?'}retry=${attempt}`;
}

/** 생성 실패 안내. 취향을 바꿔야 하는 경우(change)와 다시 시도하면 되는 경우를 구분한다. */
export function generationFailure(errorCode) {
  if (errorCode === 'CONTENT_REJECTED') {
    return { message: '이 내용으로는 이미지를 만들 수 없어요. 고른 취향이나 적은 글을 바꿔 주세요.', change: true };
  }
  if (errorCode === 'INTERRUPTED') {
    return { message: '이미지를 만드는 중에 작업이 멈췄어요. 다시 시도해 주세요.', change: false };
  }
  return { message: '이미지를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.', change: false };
}
