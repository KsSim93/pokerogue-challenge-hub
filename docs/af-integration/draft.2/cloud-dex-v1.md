# HUB v1.2.6 — 개인 도감 클라우드 동기화 1차 후보

## 현재 범위
- 기준 #19 5d7210897ab1eda5d40bbcdb3e1496c804d39cf7. v1.2.5 화면 및 기존 sync.js/firestore.rules 무변경.
- 신규 독립 컨트롤러 src/hub-af-cloud-dex.js 및 SDK 주입형 src/hub-af-firestore-dex.js. 실서비스 SDK 초기화, UI 연결, 실제 로그인 및 운영 DB 호출은 이번 단계에 포함하지 않음. 자동 업로드/다운로드, 타이머, onSnapshot, 게임 계정 연계 없음.
- 배포 전용 규칙이 아닌 docs/af-integration/draft.2/firestore-dex-candidate.rules에 후보만 작성. 기존 /users/{uid}/records/main 규칙 원문 유지. 현재 main/Pages/Firebase 규칙 미변경.

## 데이터 계약
- /users/{uid}/personalDex/draft2 단일 슬롯. format/version/catalogRevision/revision/payload/updatedAt 여섯 필드. payload는 strict draft.2 원문 JSON, revision은 새 UUIDv4, updatedAt은 Firestore serverTimestamp. Firestore Timestamp는 어댑터에서 seconds/nanoseconds로 정규화. 기존 챌린지 기록/기존 프로필/로컬 도감/관측 이력과 별도.
- UTF-8 700,000바이트 상한. Firestore 문서 1MiB 제한에 여유 확보; 더 큰 도감은 로컬 JSON으로 유지, 분할 저장은 미구현. 앱 strict schema/catalog 검증 재사용. 후보 규칙은 UID/필드/타입/UTF8/서버 시각/버전/새 revision 제한; JSON 내용의 의미나 게임 계정 일치는 서버 규칙으로 보장하지 않음.
- Google 로그인 UID는 저장소 권한만 의미하며 실제 게임 계정과 동일하다는 증거가 아님. 같은 게임 계정임을 명시적으로 확인하는 사용자 동의 필요. 문서 원문은 평문이며 E2EE 아님. 공개 저장소에는 개인 데이터 커밋 금지.
- 공식 근거: https://firebase.google.com/docs/firestore/quotas (1MiB 문서), https://firebase.google.com/docs/reference/rules/rules.String.html (toUtf8), https://firebase.google.com/docs/firestore/manage-data/transactions (재시도/충돌).

## 흐름 및 경계
1. 명시적 확인으로 서버에서 현재 문서를 조회(getDocFromServer), 불투명 관측 토큰과 메타데이터 반환.
2. 로컬 JSON 원문 준비 시 엄격 검증 및 새 준비 토큰, 비교 대상 원문을 내부에 고정. 다른 준비로 이전 토큰 폐기.
3. 업로드는 준비 토큰 + 데이터 전송 동의 + 동일 게임 계정 확인, 기존 문서 존재 시 별도 교체 승인. 트랜잭션 읽기에서 전체 문서(revision/payload/시각 등) 일치 확인. 변경/삭제/재생성 감지 시 중단, 재조회 필요. 트랜잭션 재시도에도 동일 검증. 새 UUID와 서버 timestamp 사용.
4. 다운로드는 명시 확인 후 서버 재조회/기존 관측과 비교, 원문 JSON 반환만 함. UI 자동 복원/로컬 저장/기록 병합 없음.
5. 삭제는 기존 서버 관측 및 별도 확인 후 트랜잭션 비교 삭제. 손상/미지원 문서는 실패 폐쇄; 별도 복구/삭제 절차 미구현.
6. session()은 SDK 현재 사용자 UID, 프로젝트, 인증 변경마다 증가하는 epoch를 제공해야 함. UI는 계정 변경/페이지 종료/파일 변경에서 invalidate 및 승인 초기화. adapter는 DB projectId도 일치 확인. 읽기 전후 및 트랜잭션 재시도에서 검사. 이미 커밋된 요청은 로그아웃으로 취소할 수 없으므로 세션 변경 후 성공 표시하지 않고 다음 조회에서 확인. 네트워크 불확실한 결과도 재조회. 실패 시 자동 재시도 스케줄 없음.
7. 향후 UI는 기존 챌린지 홈 SDK를 명시 연결 또는 별도 클라우드 페이지로 분리. 개인 도감 draft2.html의 connect-src none 유지, 원문 JSON 명시 내보내기/파일 선택 경로부터 구현. 기존 Google 로그인 상태의 실제 공유/프로젝트 설정은 통합 시 검증. auth 변경 시 표시·파일·준비 상태 초기화 및 사용자 클릭 검증. 현재 UI/SDK wiring 없음.

## 검증
- node tests/hub-af-cloud-dex.cjs: V8 모의 29/29. 실제 내장 validator/catalog/local validator와 SDK mock; 정확한 UID 경로, 로그인/세션 전환, 토큰, 교체, 충돌/재시도, 삭제/다운로드, 572/1084 합성 전체 도감, 정확한 700000 UTF8 경계, 오류/동시 작업. 실제 Node/Firebase SDK/브라우저 미실행.
- tests/hub-af-cloud-rules-emulator.cjs: Firestore Rules Emulator용 24개 assertion 작성, 실제 실행 미수행. 개발자 검증용으로만 제공. @firebase/rules-unit-testing 및 firebase 설치와 loopback FIRESTORE_EMULATOR_HOST 필요, demo-pokerogue-hub-cloud-dex 프로젝트 고정. 운영 프로젝트에 실행하거나 사용자에게 로컬 게임/서버 설치 요구하지 않음. 실제 emulator, rules 검증, SDK/UI 로그인 테스트, 파일 다운로드·복원, 실제 보안 검토 이후 배포 결정.

## 2차 UI 및 기존 Google 인증 연계
- 기존 HUB 데이터 관리에 개인 도감 클라우드 패널 추가. 기존 sync.js의 Google 인증 인스턴스/프로젝트/UID/epoch를 좁은 내부 콜백으로 재사용하며 신규 로그인이나 저장소 자동 조회를 만들지 않음. `CLOUD_DEX_ENABLED=false`로 기본 비활성화. 실제 운영 Rules 배포 및 실기기 검증 후 별도 승인으로 활성화해야 함.
- 개인 도감 페이지의 CSP와 기존 AF wire 유지. 개인 도감 JSON 내보내기→HUB 홈에서 명시 파일 선택→서버 확인→검증 및 준비→전송/동일 게임 계정/교체 별도 동의→업로드. 다운로드는 원문 JSON 파일로만 반환; 자동 복원, 기존 기록·도감·이력 병합 없음.
- 내장 schema/catalog/validator/report 원문 기반의 정적 validation 모듈. 파일은 탭 메모리, 명시 작업만 실행. auth currentUser/epoch/project 검사, 로그아웃/설정 초기화 시작과 인증 콜백/오류에서 승인 무효화, pagehide/bfcache 및 비동기 파일 읽기·다운로드 경합 보호. 이미 커밋된 요청은 취소할 수 없음.
- 신규 UI 모듈의 실제 코어/어댑터 및 SDK/DOM mock 19/19. 기존 코어 29/29는 이전 커밋 실행. 비활성 게이트에서 신규 SDK controller 생성/조회/쓰기 0, 인증 없는 작업 차단, 파일·동의 초기화, 교체 충돌, 원문 다운로드, 페이지 이탈 및 오프라인 검증. 홈 inline JS 동일, draft2.html 및 운영 firestore.rules 변경 없음. 실제 Firebase 로그인과 PC/Android 브라우저 검증은 아직 미실행.
- GitHub Actions `.github/workflows/hub-dex-candidate.yml`: Node 22 전체 dependency-free tests, 별도 Java21/Firestore Emulator demo 프로젝트 및 고정 테스트 의존성 설치, loopback만 사용. 운영 Firebase 인증 정보/배포 명령 없음. `firebase.dex-emulator.json` 별도 설정. CI 실행 결과 확인 후 통과 여부 판단. 기존 24 assertion은 아직 실제 실행 성공이 확인되지 않음. 사용자 PC 설치 요구 없음.

## 3차 리뷰 및 CI
- dc2ffe3 실제 GitHub CI 48708599206: Node 전체 10개 테스트 파일 success, rules job 24/24 assertion success (실제 loopback demo emulator). Node 로그에 기존 차등 113+113(중복 범위), 반복 32회, 클라우드 core29/UI19 등 확인. 실제 사용자 데이터/운영 DB 사용 없음.
- Codex P2: sync.js URL 상수가 브라우저 URL을 가림. 실제 download 콜백을 추출해 오류 재현 후 window.URL 명시 사용으로 수정. 신규 UI 회귀 포함 20/20 V8 통과. 고정 수정본 6eed209, 신규 CI/재리뷰 미완료. 운영 비활성 gate 유지.
