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
