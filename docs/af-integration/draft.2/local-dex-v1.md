# HUB v1.2.3 — 개인 도감 로컬 저장 및 복원

## 분기와 범위
- 기준 main 9029e1dfba5e87baa40d213cf1b212a0a804c177 (v1.2.1 수동 송수신). v1.2.2 자동 동기화 #16에 의존하지 않는 독립 개발. 후속 통합 시 같은 HTML/UI 테스트 파일을 변경하므로 충돌 조정 및 자동 수신 회귀 필요.
- 기존 draft.2 계약/AF 스크립트/게임 저장/기존 v1/Firebase 변경 없음. 개발 후보 미배포.
- 최초 구현은 사용자의 명시적 1회 저장과 명시적 복원만 지원. 주기 저장·자동 복원·다계정 프로필·클라우드 백업·사탕 이력은 제외. 자동 갱신 저장은 향후 별도 승인/세션 경계 검토.

## 저장 모델
- 정확한 HTTPS draft2.html URL에서만 localStorage 사용(query/hash 허용), 키 `pokerogue.challenge.hub.draft2.local.v1`. 동일 출처 저장소이므로 다른 경로의 동일 출처 스크립트도 접근 가능. URL 경계는 권한/암호화 경계가 아니다.
- 단일 JSON 레코드: format=pokerogue.hub.local-dex, version=1, catalogRevision, savedAt(UTC ISO), origin=file|af, payload(원본 draft.2 JSON 문자열). 도감 JSON UTF-8 2MiB, 저장 레코드 UTF-8 5MiB 상한. 브라우저 실제 할당량은 별도 제한. AF 수신은 PREVIEW_APPLIED 후 원본 envelope payload 보존. 파일/붙여넣기 원문 보존. null/false/배열/ID 변형이나 병합 없음.
- 저장 및 복원 시 기존 strict schema/validator/catalog/report 재검증. unverified/partial/null account binding/baseRevision, 알려진 환경만 허용, 양쪽 관측 배열 비어 있으면 거부. 매핑 오류, GAME_REVISION_UNKNOWN(기존 예외) 외 진단, 고정 카탈로그 불일치, 저장 시각보다 5분 초과 미래 수집값, 미지원 저장 버전 거부. 정상 형식으로 위조된 데이터를 검출하는 인증/서명은 아니다.
- 현재 브라우저에 평문 저장. 계정 미확인. 공용 기기 저장 금지 안내. 기존 슬롯의 계정 동일성을 추정하지 않음; 교체는 명시적인 전체 교체 동의 필요. 저장 실패 시 이전 결과를 화면에서 유지. localStorage quota/권한 오류 분리, 쓰기/삭제 직후 읽기 검증. 예상 레코드와 현재 레코드 비교 후 쓰기/삭제; storage 이벤트로 동의 초기화. 다중 탭 사이 원자적 CAS는 아니므로 실제 동시 쓰기 경쟁 완전 차단 보증 불가.
- 삭제는 전용 키만 제거. 브라우저 사이트 데이터 삭제·시크릿 모드 종료·저장소 정리 등으로 유실 가능. 독립 JSON 내보내기 제공, 다운로드 성공 여부는 브라우저에서 확인. 암호화/디스크 보안 삭제는 제공하지 않음.

## 화면
- 기존 저장/미리보기 별도 상태 및 수집·저장 시각/AF 버전/출처 표시.
- 저장 동의 체크 + trusted click. 기존 저장본이 있으면 교체 별도 체크. 새 정상 입력 또는 storage 이벤트 시 기존 동의 해제. 자동 쓰기 없음.
- 현재 미리보기 없음 상태에서만 저장 도감 불러오기 가능. 명시 trusted click, 수신 해제 및 진행 중 파일 무효화, 기존 UI atomicApply 적용, 이전 저장 데이터 표시(새 AF 수신 아님), 수신 횟수 0. 복원 데이터 재저장 금지; 원본 JSON 내보내기는 가능.
- 현재 미리보기 지우기는 저장본 유지. 저장 도감 삭제는 별도 동의 필요, 현재 화면 유지. 새로고침/페이지 이탈 후 저장본 유지, 자동 복원하지 않음. 저장소 접근 실패 시 기존 파일/AF 송수신 유지.
- 420/300px 모바일 제어 배치 및 최소 44px 터치 높이 유지. CSP connect-src none, 외부 통신 및 신규 Firebase 저장 없음.

## 검증
- `node tests/hub-af-local-dex.cjs`: V8 모의 코어 25/25 (구조·카탈로그·용량·시각·교체·다중 탭 변경·오류·삭제).
- `node tests/hub-af-dex-bridge.cjs`: 기존 코어 21/21.
- `node tests/hub-af-dex-bridge-ui.cjs`: 기존 15 + 로컬 UI 16, 선택적 기존 AF b908cd1 독립 GM 교차 1 추가하여 32/32. 실제 572/1084 합성 도감의 저장/복원, 새로고침 및 pagehide/pageshow, 명시 확인, 오류 유지, 원문 내보내기 mock 검증. 선택적 교차는 AF 독립 모듈 파일 경로를 인자로 전달.
- `node tests/hub-af-local-dex-regression.cjs`: main 9029e1d 대비 기존 공통 화면 113/113 차등 회귀. 고정 git object 필요, 또는 이전 HTML 파일 경로 인자. 합성 관측만 사용.
- 합계 191개 사례. 동일 V8/모의 DOM·storage 기반, 실제 Node/browser/Android/다운로드·storage quota/경쟁·브라우저 재실행 미검증. 기존 내장 13개 원문 일치, 신규 내장 코어 소스 일치, JS 12개 문법 검사. Codex 리뷰 및 v1.2.2 통합 후 교차 검증 필요.
