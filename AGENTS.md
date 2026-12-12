# 팀 명세 참조

화면을 구현하거나 리뷰할 때는 앱이 고정한 서브모듈의 [디자인 가이드](context/DESIGN.md)에서 해당 화면 번호와 와이어프레임 PNG를 확인한다. 색상·타이포그래피와 배치는 가이드를 따르고, API 필드·오류 처리는 아래 연동 절차로 검증한다.

화면 흐름이나 API 호출을 변경할 때 앱이 참조하는 `context/README.md`에서 관련 명세를 찾는다. API 변경 리뷰에는 `context/skills/review-api-change/SKILL.md`를 참고한다. 서브모듈 디렉터리가 비어 있으면 앱 루트의 README에 있는 초기화 명령을 확인한다.

API 호출을 구현·리뷰할 때는 [첫 연동 가이드](context/api/first-integration.md)를 읽고 연동 대상 서버에서 `npm run api:pull`로 `.api/openapi.json`을 갱신한다. `info.version`을 확인한 뒤 해당 작업의 필드명·타입·필수 여부와 응답 코드를 확인한다. 명세에 없는 필드는 백엔드 담당자에게 확인할 내용으로 남긴다.
