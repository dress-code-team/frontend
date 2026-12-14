# frontend

드레스코드의 웨딩 투어 기록 모바일 웹입니다. 서비스 소개, 구글 로그인, 잘못된 주소에서 홈으로 돌아가는 경로를 제공합니다.

**기술 구성**

| 역할 | 기술과 기준 버전 |
| --- | --- |
| 언어·UI | JavaScript(JSX), React 19.3.1, React DOM 19.3.1 |
| 빌드 | Node.js 26.15.0 LTS, Vite 8.4.2, @vitejs/plugin-react 6.3.1 |
| 화면 이동 | React Router 8.5.4 |
| API·상태 | 브라우저 내장 fetch, React 내장 useState |

**로컬 실행**

Node.js 26.15.0을 준비하고 저장소 루트에서 실행합니다.

```sh
npm ci
npm test
npm run build
npm run dev
```

터미널에 표시된 주소에서 홈을 엽니다. 개발 서버 주소는 `http://localhost:5173`이며, 구글 로그인의 redirectUri가 이 주소를 쓰므로 포트가 사용 중이면 실행에 실패합니다. 로그인하려면 백엔드를 `http://localhost:8080`에서 실행해야 합니다(`/api` 요청을 프록시합니다). 테스트는 홈과 존재하지 않는 경로를 확인합니다. 배포 대상은 `dist/`이며, 로컬에서 빌드 결과를 보려면 `npm run preview`를 실행합니다. 새 의존성을 추가할 때는 `package-lock.json`도 커밋합니다.

**운영 배포**

`main`에 병합하면 `Deploy` 워크플로가 테스트와 빌드를 실행하고, 둘 다 성공하면 승인 단계 없이 S3에 올립니다. `assets/`를 먼저, `index.html`을 `no-cache`로 나중에 올리고 CloudFront를 무효화합니다. 이전 `assets` 파일은 지우지 않습니다.

- 백엔드 변경이 필요한 프론트 변경은 백엔드를 먼저 배포한 뒤 `main`에 병합합니다.
- 배포 중에 새 배포가 들어오면 대기하며, 진행 중인 업로드는 끊지 않습니다. `main`보다 오래된 커밋은 다시 실행해도 배포되지 않습니다.
- 되돌릴 때는 revert PR을 `main`에 병합해 다시 배포합니다.
- `ai-review-gate`가 `main`의 필수 검사가 된 뒤에는 B1 자동 병합(`GITHUB_TOKEN`)으로 들어간 커밋에 `Deploy`가 실행되지 않습니다. revert PR도 같습니다. 병합 후 해당 SHA의 실행이 있는지 확인하고, 없으면 Actions → Deploy → Run workflow에서 `main`을 선택합니다.
- `production` 환경에는 `main` 브랜치 제한과 변수 `AWS_ROLE_ARN`, `AWS_REGION`, `S3_BUCKET`, `CLOUDFRONT_DISTRIBUTION_ID`, `SITE_URL`이 필요합니다. AWS 역할은 GitHub OIDC로 받으며 장기 액세스 키를 저장하지 않습니다.

**로컬 API 연동**

연동할 버전의 백엔드를 `local` 프로필로 실행하고 프론트 루트에서 아래 명령을 실행합니다.

```sh
npm run api:pull
```

기본 주소는 `http://localhost:8080/v3/api-docs`입니다. 포트를 바꿨다면 `npm run api:pull -- http://localhost:8081/v3/api-docs`처럼 문서 주소를 전달합니다. 결과는 Git에서 제외한 `.api/openapi.json`에 저장됩니다. 출력된 백엔드 리비전을 확인하고 API가 바뀌면 다시 받습니다. 명령이 실패하면 이전 파일이 남으므로 버전을 확인한 뒤 사용합니다. [첫 연동 가이드](context/api/first-integration.md)

**GitHub Flow**

이슈에 담당자·선행 작업·완료 기준을 적고 최신 `main`에서 `유형/이슈번호-영문-요약` 브랜치를 만듭니다. 이슈·커밋·PR 제목은 `유형(영역): 한국어 요약`을 사용합니다. 유형은 `feat`, `fix`, `refactor`, `test`, `docs`, `ci`, `chore` 중에서 고르고 영역은 생략할 수 있습니다.

PR 대상은 `main`입니다. 중간 PR은 `Refs #번호`, 마지막 PR은 `Closes #번호`로 이슈를 연결합니다. 리뷰 준비가 되면 변경 SHA·완료 기준·관련 문서를 기준으로 AI 검토를 요청하고, 작성자가 지적 사항을 재현해 결과를 남깁니다. 최신 커밋의 필수 CI 통과와 동료 1명 승인 후 PR 제목으로 squash merge하고 작업 브랜치를 삭제합니다.

필수 검사 이름은 `frontend-ci`입니다. 두 저장소가 공유하는 [인프라 구성 및 배포 계획](https://github.com/dress-code-team/backend/blob/main/docs/infrastructure.md)은 백엔드 저장소에서 관리합니다.

## 공통 명세

제품 수용 조건, 도메인 규칙과 API 목록은 [팀 명세 저장소](https://github.com/dress-code-team/context)에서 관리합니다. 팀 저장소 읽기 권한이 있는 계정으로 아래 명령을 앱 루트에서 실행하면 이 앱이 참조하는 버전의 문서를 받을 수 있습니다.

```bash
git submodule update --init --recursive
```

받은 문서는 `context/README.md`에서 확인합니다. 처음 복제할 때는 `git clone --recurse-submodules <앱-저장소-URL>`로 한 번에 받을 수 있습니다.
