import { fetchImageJob } from './api.js';

/** 이미지 생성 요청 키. 사용자가 만들기를 한 번 누를 때마다 하나를 쓴다. */
export function newRequestKey(source = globalThis.crypto) {
  return source.randomUUID();
}

/** 앞 화면이 넘긴 생성 요청. 형식이 맞지 않으면 null이고, 그때는 이미 만든 시안을 불러온다. */
export function readEntry(state) {
  const { designId, requestKey } = state ?? {};
  return Number.isSafeInteger(designId) && typeof requestKey === 'string' && requestKey
    ? { designId, requestKey }
    : null;
}

const wait = ms => new Promise(resolve => { setTimeout(resolve, ms); });

/**
 * 작업이 끝날 때까지 상태를 다시 묻는다. 끝난 작업을 돌려주고, 화면을 벗어났으면 null,
 * 너무 오래 걸리면 { timeout: true }를 돌려준다. 연결이 잠깐 끊긴 것은 몇 번까지 넘긴다.
 */
export async function waitForJob(jobId, {
  fetchJob = fetchImageJob, sleep = wait, isCancelled = () => false,
  intervalMs = 2000, maxAttempts = 150, maxErrors = 3,
} = {}) {
  let errors = 0;
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    if (isCancelled()) return null;
    try {
      const job = await fetchJob(jobId);
      errors = 0;
      if (job.status === 'SUCCEEDED' || job.status === 'FAILED') return job;
    } catch (error) {
      errors += 1;
      if (error.status !== 0 || errors >= maxErrors) throw error;
    }
    await sleep(intervalMs);
  }
  return isCancelled() ? null : { timeout: true };
}

/** 생성 실패 안내. 취향을 바꿔야 하는 경우(change)와 다시 시도하면 되는 경우를 구분한다. */
export function generationFailure(errorCode) {
  if (errorCode === 'CONTENT_REJECTED') {
    return { message: '이 조합으로는 이미지를 만들 수 없어요. 취향을 조금 바꿔 주세요.', change: true };
  }
  if (errorCode === 'INTERRUPTED') {
    return { message: '이미지를 만드는 중에 작업이 멈췄어요. 다시 시도해 주세요.', change: false };
  }
  return { message: '이미지를 만들지 못했어요. 잠시 뒤 다시 시도해 주세요.', change: false };
}
