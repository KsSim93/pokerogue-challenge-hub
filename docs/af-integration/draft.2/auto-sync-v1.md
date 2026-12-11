# HUB v1.2.2 / AF 0.9.3.11 자동 동기화 — HUB 확정안 v1

기준: HUB 9029e1d, AF 통합 4121b6c (b908cd1 동일 트리), AF #73 설계 5bbee14. PC 명시 송수신 성공. 아래는 사용자 위임에 따른 HUB 측 확정 설계이며 AF 구현 확인 및 실제 시험 전 운영 활성화하지 않는다.

## 1. 수집과 비교 정책
- 기본 OFF. 최소 300,000ms(5분) 간격, 초기판은 고정. 최초 수동 정상 ACK를 기준으로 시작하며 안전하지 않은 시점이면 다음 안전한 기회에만 시도. 무변경/실패도 수집 간격 계산에 포함. 강제 정지, 입력 추가, 지연 작업 누적, 세이브 변경 금지.
- 자동 수집은 허가된 로컬 환경의 3번 일반 클래식, 확인된 안정 phase 및 AF 처리 유휴 시점만 허용. 타이틀은 수동 유지. 실제 phase allowlist와 수집 시간 계측은 AF 담당; 미입증 phase/환경에서는 fail closed. 공식 서비스 허용 확인 전 자동 수집 활성화 금지.
- 원본 draft.2 전체 snapshot만 전송. 변경 비교는 마지막 성공 ACK의 schema/schemaVersion/contractRevision/account/baseRevision/source의 afVersion/gameRevision/environmentId/deviceId/sessionId/coverage/starters/dexSpecies 포함. snapshotId/capturedAt/source.sequence만 제외. 객체 키 정렬 및 검증된 집합 필드만 정규화, 그 외 배열 순서 보존. null/false/빈 배열 구분, 빈 관측은 자동 전송 거부. 마지막 성공 기준은 동일 승인 세션 메모리에서만 유지. 무변경은 전송하지 않으며 수신 시각 갱신하지 않음. 수동 정상 ACK도 비교 기준 갱신. pending/ACK 경쟁 시 스킵, 중복 타이머 금지.

## 2. 호환성 및 자동 승인
- 기존 protocol pokerogue.af.dex.bridge version 1, URL, draft.2 payload, 8필드 envelope/9필드 ACK, 기존 hello/ready/request/ack 및 manual ready mode preview-only는 불변. 기존 수동 전송 계속 지원.
- 신규 capability는 같은 prefix의 별도 이벤트(pokerogue-hub:af-dex:auto-hello:v1, auto-ready:v1, auto-request:v1, auto-revoke:v1), 기존 ACK 재사용. CustomEvent detail JSON 문자열만. auto-hello는 조회, auto-ready 응답은 정확히 {protocol,version,receiverId,enabled,mode:'auto-preview-v1',consentId,senderSessionId,deviceId,environmentId}. 비활성 시 enabled=false, consentId 및 3개 binding 값 null; receiverId는 현재 수동 ready 값 또는 null. protocol/version 기존과 동일. 기존 AF에서는 새 이벤트/버튼 권한이 없으므로 자동 기능 불가.
- HUB는 동일 receiver에서 수동 PREVIEW_APPLIED 1회 이후에만 별도 자동 수신 승인 버튼 활성화. 승인 시 fresh UUIDv4 consentId 발급, 최초 성공 session/device/environment 고정. 자동 수신 중에도 기존 수동 수신 가능. AF는 별도 명시 사용자 승인과 수동 ACK 기준 존재 시에만 자동 송신 가능. 사용자 승인 상태는 양쪽 메모리 한정, 자동 복원 금지.
- GM 별도 키 af.dex.hub.v1.auto-consent (수신 탭만 쓰기/정리). 정확히 {protocol,version,receiverId,tabId,consentId,senderSessionId,deviceId,environmentId,until}. until=now+20000, 기존 lease 갱신과 함께 1초마다 갱신, 유효 범위 now<until<=now+25000. lease의 receiverId/tabId 및 모든 binding 일치 필수, 다른 탭의 권한 삭제 금지. GM은 신뢰 경계가 아닌 동일 브라우저의 임시 협상; 계정 인증 아님.
- 기존 pending 래퍼 {created,raw}는 수동 그대로. 자동만 {created,raw,autoConsentId} (UUIDv4). 기존 raw envelope 그대로; AF HUB측 userscript가 새 wrapper 검증, 현재 consent/lease/binding 일치시에만 auto-request 이벤트로 전달한다. auto-request detail 정확히 {consentId,raw} JSON 문자열; raw는 기존 envelope 문자열. 기존 payload 2MiB/envelope 3MiB UTF-8 제한 유지, outer auto wrapper는 UTF-8 7MiB 상한 + raw 별도 3MiB 검사. 자동 실패 ACK는 기존 9필드/상태 사용(NOT_ARMED, SESSION_MISMATCH 등). malformed outer 무응답. 구버전 AF/HUB에는 auto-consent가 없으므로 자동 enqueue 금지. 수동 event로 자동 권한을 우회하는 fallback 금지. 같은 DOM 실행권한을 가진 악성 스크립트를 인증하거나 방어하는 수단은 아님.
- 수신 OFF/수동 파일·붙여넣기/초기화/pagehide/receiver 변경은 전체 해제. HUB 자동 OFF 또는 실패/256 한도/동기화 권한 만료는 자동 승인만 해제하고 수동 수신 유지 가능. AF 자동 OFF/문맥 변경/오류/timeout 시 자기 요청·ACK만 정리, 해당 consentId 재사용 차단 및 사용자에게 양쪽 자동 승인 해제 후 재승인 안내. HUB lease를 송신 탭이 삭제하지 않음. 수신 userscript는 자동 권한 만료/lease 손실을 감지하면 DOM auto-revoke detail {protocol,version,receiverId,consentId}로 기존 동일 동의만 폐기(새 동의 오염 금지). 최초 자동 승인 GM 등록 실패 시 폐기. 수신 측에서 만료된 pending 자동 전달 금지. 256 성공 제한은 기존 수동/자동 합산 유지. 기존 실패 ACK에는 자동 요청일 때만 자동 승인 철회; 기존 정상 화면은 유지.

## 3. HUB 갱신 UX
- 정상 자동 수신은 도감/통계/파밍 추천/관측 비교 갱신. 파밍 목표, 참고 가격 옵션, 일반 검색/필터/정렬, 비교 기준, 페이지 위치(범위 내 clamp) 유지. 리비전 불일치 차단 및 참고/실제 가격 분리 불변.
- 계정 동일성 미검증 상태에서 파티/계열 제외/기존 클리어 기록을 새 데이터에 무조건 승계하지 않는다. 자동 갱신 시 파티/수동 계열 제외/클리어 기록 연동 중 하나라도 활성 또는 편집 중이면 자동 모드 철회 + 기존 APPLY_FAILED ACK, 기존 화면/편집 그대로 유지. 사용자에게 편성·기록 보호 안내, 수동 전송 또는 편집 정리 후 재승인. 비활성/빈 상태일 때 자동 갱신 허용. 수동 전송/파일 가져오기 기존 초기화 정책 유지. 불필요한 편집 손실 방지와 계정 혼합 방지를 우선.
- 상단 수신 켜기/끄기(기존)와 자동 동기화 승인/해제(신규)를 구별. 상태는 자동 OFF/승인 대기/승인됨/중단, 마지막 정상 수신 및 수집 시각/경과, 세션 수신 횟수. '승인됨'은 실제 AF 동작/계정 연결 증거 아님. 15분 이상 지난 관측은 오래됨 안내(미전송이 정상일 수 있음), 시계 이상 별도 표기. 자동 수신 실패 시 기존 상태와 DOM 원자 복구.
- 영구 저장, Firebase, 계정 인증, 예약 명령 제외.

## 4. 검증 및 책임
- HUB 담당: 자동 승인 및 폐기 모듈, 별도 이벤트/outer 검증, 상태/편집 보호/필터 유지, 기존 수동 회귀, 실제 브라우저 및 코드 리뷰.
- AF 담당: 300초 스케줄러, 허용 환경 및 안전 phase/계측, 비교/ACK 기준, pending wrapper 및 GM consent 생명주기, sender 소유권, 기존 파밍 회귀 및 패키지 검증.
- 양쪽 시험: 구버전 조합, 양쪽 opt-in 없을 때 차단, 승인 이전/만료/다른 receiver·session·device 거절, 무변경 스킵, 사탕 갱신, 보호 대상 편집 유지, 실패/수동/자동 경쟁/256한도/다중 탭/새로고침/모바일. 실제 동작과 허용 환경 확인 및 리뷰 전에 공개 활성화 금지.

## 5. HUB 1차 구현 및 검증 (12/11)
- AF 확정 계약 수용: https://github.com/KsSim93/ks-AF/pull/73#issuecomment-7607087604 .
- 기존 수동 브리지 코어/스키마/카탈로그 원문 유지. 별도 자동 승인 어댑터 `src/hub-af-auto-sync.js`, 새 DOM 이벤트, 7MiB outer 및 기존 raw 크기 검증, 승인/receiver/session/device/environment 결속, 합산 256 한도, 일치하는 revoke만 폐기.
- 현 개발 후보는 `authorized-local` 관측만 자동 승인/수신 가능. 환경 ID는 주장일 뿐 실제 허용 환경을 인증하지 않으며 AF가 실제 환경 및 phase를 확인해야 한다. `pokerogue-web` 기존 수동 송수신은 계속 지원. 자동 빈 관측 차단은 스타터/종 도감 중 어느 한쪽이라도 빈 배열일 때로 보수 적용.
- 자동 갱신은 추천 설정·일반 필터·페이지·비교 기준 유지. 파티/타입 조건/계열 제외 텍스트/클리어 기록 승인·편집 중 자동 적용 거절 및 자동 승인 철회. 기존 DOM/모델 롤백 유지. 수동 전송은 기존 초기화 정책 유지.
- 별도 사용자 승인 버튼, 수신/수집 경과 시간과 15분 오래된 관측 안내, 30초 표시 갱신 타이머, pagehide 종료/pageshow 표시만 재개. 새로고침·파일/붙여넣기/초기화 시 승인 폐기. 기존 v1.2.1 동작/파일 형식 및 ACK 필드 불변.
- V8 모의 검증 77/77: 기존 수동 코어 21, 신규 자동 승인 코어 18, 경과 표시 12, 기존 수동 UI 15 + 신규 자동 UI 10, 기존 AF b908cd1 GM 코어와 수동 교차 1. 합성 데이터만 사용. 내장 JS 13개 문법 검사 및 기존 내장 13개(schema/catalog 포함) 원문 일치. 테스트 파일 저장.
- 실행 명령: `node tests/hub-af-dex-bridge.cjs`, `node tests/hub-af-auto-sync.cjs`, `node tests/hub-af-receipt-freshness.cjs`, `node tests/hub-af-dex-bridge-ui.cjs`. 선택적 기존 AF 수동 교차는 마지막 명령에 AF 독립 모듈 경로 추가.
- 아직 신규 AF 0.9.3.11 GM consent/자동 pending/스케줄러 연결 교차 시험, 실제 Node/Firefox/Android, 기존 113개 차등 전체 재실행, 공식 환경 허용 및 안전 수집 실측, Codex 리뷰 미완료. main/Pages/Firebase 미변경; 자동 기능 공개 활성화 금지.

## 6. 독립 회귀·반복 수신·자체 보안 검토
- 기존 main `9029e1dfba5e87baa40d213cf1b212a0a804c177` vs `8b5851b` 공통 화면 상태 차등 113/113. 합성 전체 카탈로그 572/1084 관측 데이터로 실제 내장 구조 검증 성공을 먼저 단언. 기존 파밍 목표/참고 가격, 검색·필터·정렬/페이지, 타입/세대, 편성, 기록 미존재/제외, 비교 기준, 오류 유지 및 초기화. 모든 관측 필드 조합 및 실제 클리어 기록 데이터는 미포함.
- 재실행: `node tests/hub-af-auto-sync-regression.cjs` (고정 baseline git object 필요; 또는 baseline HTML 경로를 첫 인자로 제공). V8 모의 DOM에서 실행, 실제 Node/브라우저 미실행.
- 361,041 UTF-8 bytes 합성 572/1084종: 최초 수동 1회 + 자동 31회(155분 모의 시간), 모두 PREVIEW_APPLIED, 페이지/참고 가격 유지, 마지막 정확 재시도 DOM 미변경 및 초기화/pagehide 정리. V8 전체 반복 구간 약 7.725초, 회당 198~304ms(호스트 모의 실행 값; 실제 모바일 지연 추정 아님). 고정 화면에 도달 가능한 mock DOM 객체 1,358→1,358, 리스너 24개 유지. 테스트 하네스 수신 기록 배열은 매 회 비움. GC/heap/브라우저 네이티브 메모리 및 detached 노드 측정 아님. 기존 256 합산 수신 한도 테스트 별도 유지. 내부 요청/snapshot ID 집합은 세션당 최대 512개, 마지막 수신 raw payload만 보유; 실제 브라우저 장시간 힙 프로파일 필요.
- 모바일 CSS 개선: 420px 이하 두 버튼 균등 배치, 300px 이하 한 열, 상태 텍스트 줄바꿈 및 기존 최소 44px 터치 영역 유지. 인라인 JS 원문 불변 검증. 실제 화면/스크롤/가상 키보드/Android Firefox 실측 미완료.
- 자체 소스 보안 검토: exact URL, trusted 별도 승인, local 환경 ID 한정(환경의 진실성 검증은 AF 책임), 수신 ID/session/device/environment, outer/raw 크기 및 schema 경계, 오래된 동의/철회 범위, 256 한도 및 오류 롤백. CSP connect-src none 유지, UI의 동적 출력은 textContent/DOM 생성; 신규 자동 코어에 저장/네트워크 없음. 기존 localStorage 기록 읽기는 별도 승인 경로 그대로. 동일 DOM 권한 공격/실제 계정 인증/GM CAS/동시 브라우저 경쟁은 보증하지 않음. 별도 외부 security review 아님.
- AF `a4f0ab6` 실제 HUB boot와 기존 HUB `8b5851b` 전체 strict UI 교차 모의 6/6 (PR #16 댓글 7607572339). 게임 송신 adapter, 허용 환경 실측, 전체 패키지, 실제 PC/Android 미완료. 신규 CSS는 JS 변경 없음. main/Pages/Firebase 미변경.

## 2026-12-11 읽기 전용 연동 후보 변경
- 사용자 요청과 AF #73 3f795fb에 따라 개발 후보의 자동 수신 allowlist에 정확한 pokerogue-web 추가(authorized-local 유지). 앞선 문서의 로컬 전용/공식 환경 비활성 설명은 이 변경 전 기준이다. 실제 공식 서비스 허용 여부 미확인, 공개 배포/활성화 보류. 환경 ID 자체는 인증이 아님. AF가 정확한 origin과 게임 문맥 및 안전 phase/3번 슬롯/100ms 제한을 검사. HUB 최초 수동 수신·별도 명시 승인·세션/기기/환경 고정·편집 보호·256회·기존 wire 유지. 미지원 환경 수동만 허용, 지원 환경 간 변경은 SESSION_MISMATCH 및 자동 철회.
- 고정 제품/테스트 커밋 c32f38a7ddfa309bb4c4cb42d745d0d7e4c10bc9; 자동 코어21/21, UI26/26(독립 AF 수동 교차 제외), 최신 AF 실제 어댑터 전체 strict UI 교차 4/4. 실제 AF 송신 핸들러/afQueueSafe/정책/HUB boot/GM transport와 실제 HUB 내장 validator/catalog/전체 UI 연결. 최초 수동 ACK 및 양쪽 승인, AF 실행 중 5분 무변경 미전송/변경 자동 ACK, 위험 phase/1번 슬롯 차단·정상 복귀, 편집 보호/수동 lease 유지, 101ms 초과 자동만 중단 확인. 통합판은 신규 자동 수신 시 저장/이력 동의 초기화 및 자동 저장 금지까지 확인. 모의 game scene/수집 함수/시간/DOM/GM 사용; 실제 읽기 부작용/성능/Firefox/Android 미입증. 기존 전체 차등 및 반복 수신은 이번 변경 이후 재실행하지 않음. main/Pages 변경 없음, 사용자 로컬 설치 요구 없음.
