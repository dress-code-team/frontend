import { mkdir, rename, rm, writeFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';

const source = process.argv[2] ?? 'http://localhost:8080/v3/api-docs';
const directory = new URL('../.api/', import.meta.url);
const snapshot = new URL('openapi.json', directory);
const temporary = new URL(`openapi-${randomUUID()}.tmp`, directory);

try {
  const response = await fetch(source, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const spec = await response.json();
  if (!spec?.openapi?.startsWith('3.') || typeof spec.info?.version !== 'string'
      || !spec.paths || typeof spec.paths !== 'object' || Array.isArray(spec.paths)) {
    throw new Error('OpenAPI 3 문서의 openapi, info.version, paths 항목을 확인하세요.');
  }

  await mkdir(directory, { recursive: true });
  try {
    await writeFile(temporary, JSON.stringify(spec, null, 2) + '\n');
    await rename(temporary, snapshot);
  } finally {
    await rm(temporary, { force: true });
  }
  console.log(`.api/openapi.json 저장 완료 (백엔드 ${spec.info.version}, 경로 ${Object.keys(spec.paths).length}개)`);
} catch (error) {
  console.error(`명세를 가져오지 못했습니다. 백엔드 실행 상태와 문서 주소를 확인하세요. ${error.message}`);
  process.exitCode = 1;
}
