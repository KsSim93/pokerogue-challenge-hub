# HUB → AF 예약 제안 v1 (협의 후보)

## 목적 및 범위
- 현재 HUB의 검증된 도감 기반 파밍 추천을 AF의 기존 예약 편집 흐름으로 전달하는 사용자 승인형 제안. AF #73의 전투/자동 동기화 변경과 분리.
- 초기 버전은 파일 JSON 한 건 수동 전달만 제안한다. 자동 GM 송신/수신, 자동 예약 저장/병합, 자동 실행/재시작, 게임 입력, Firebase 경유 없음. AF가 실제 import 기능을 구현하기 전에는 파일을 기존 AF 저장소에 직접 넣지 않는다.
- 기존 AF schema=2 예약 목록 및 afQueueV2Normalize/afQueueV2Read/afQueueSave를 확인: speciesId 기준 중복, 최대 50개, 복합 goals, 기존 수동 편집/안전 경계. 기존 normalize는 관대한 변환/병합을 하므로 외부 제안 검증기로 직접 사용하지 않는다.

## 파일 계약 초안
정확한 필드: format='pokerogue.hub.af-queue-proposal', version=1, proposalId(UUIDv4), createdAt(UTC ISO), catalogRevision(40자 lower hex), snapshotId(UUIDv4), capturedAt(UTC ISO), identityStatus='unverified', items(1개 배열).
items 원소: speciesId(양의 안전 정수), speciesKey(정확한 enum), goal('passive'|'discount'|'hidden'), costReduction(0 또는 1/2). passive/hidden이면 costReduction=0, discount면 관측 reductionStage+1.
- UTF8 16 KiB 상한, 정확한 키/타입/열거/UUID/시각, 생성 후 24시간 이내 사용 후보. 시계 역행/미래 5분 초과 차단. HUB 캡처는 생성일로부터 최대 24시간 경과 허용, 서버/계정 증명 아님.
- HUB는 정상 검증된 원문과 strict catalog에서 실제 보유·매핑 및 관측 추천인지 확인. 참고 가격, 알기술(별도 수집), 미확인값, 이미 완료 목표는 초기 후보 제외. 숨특은 적용 가능 및 미해금 관측만. 사탕 부족량은 참고 표시일 뿐 예약 숫자에 복사하지 않음. 새 도감 수신 시 제안 무효화.
- 개인정보 최소화: Google UID, 게임 계정 ID, device/sessionId, 전체 도감, 사탕 잔액, 로그인 정보 포함하지 않음. snapshotId는 관측 참조만.

## AF 측 협의 요청
- 별도 파일 선택→strict parse→현재 로드된 게임/보유 스타터 ID와 enum/폼 검증→현재 목표 상태 확인→사용자에게 기존 예약과 제안 차이 표시→명시 저장 버튼. 동일 계정인지 직접 확인, 기존 예약과 충돌/이름 기반 미해결 예약/편집 중/50개 한도는 자동 병합하지 말고 거부/수동 편집 유도.
- AF가 목표를 기존 schema2로 변환: target은 현재 게임에서 확인한 표기, speciesId는 정확히 일치, goals={candy:null,passive:goal==='passive',hidden:goal==='hidden',natures:[],natureMode:'all',eggMask:0,costReduction}, review=[]. passive/cost 실제 소요량은 AF 기존 live 계산에서 확인; 외부 가격/사탕값으로 덮어쓰지 않음. 완료/조회 불가/잘못된 슬롯/환경에서는 추가 차단.
- 예약 적용은 AF 정지 상태 및 명시 안전 편집 경계에서만, 기존 queue state/활성 목표/우선 실행 설정/게임 세이브는 변경하지 않음. 기존 afQueueSave 경로와 직전 목록 일치 검증, 실패 시 기존 목록 유지. 이후 파밍 실행은 별도 기존 사용자 동작.
- 재전송 ID는 세션 내 중복 차단, 재시작 후에도 동일 speciesId 기존 예약 충돌로 차단. 별도의 자동 실행 권한 없음.
- HUB와 AF 각각 초안 리뷰, strict 공통 fixture, 실제 제품 코드 교차/기존 회귀/브라우저 시험 후 계약 확정. 공식 환경 사용 가능 여부 및 출시 정책 별도 검토.

## 1차 구현 결과
- HUB 제안 생성/엄격 파싱 코어 `src/hub-af-queue-proposal.js`, 테스트 `tests/hub-af-queue-proposal.cjs` 추가. 실제 내장 schema/report/catalog/local validator 및 HubAfFarm.recommendations 연결, 관측 가격만 허용, 18/18 V8 모의 통과. 초기 합성 테스트에서 TextEncoder 미주입 및 스키마 위반 사례(적용 불가 특성 unlocked 값, 최대 할인 nextReductionCandy)를 수정 후 통과. 실제 Node/브라우저 미실행.
- 사용자 화면 및 AF importer는 아직 미구현. AF 계약 협의 전 자동 전송/실행/저장 없음. 기존 HUB 화면/운영 Firebase/AF 파일 변경 없음. 이 브랜치는 #20 P2 수정본 b981134 기반.

## 2차 HUB 파일 제안 UI
- 별도 후보 확인 버튼, 관측 목표/정확한 포켓몬 선택, 명시 계정 확인 및 다운로드. 현재 도감·목표 변경/초기화 시 선택·동의 폐기, 다운로드 직전 strict 재검증 및 24시간 제한. 기존 도감/예약/저장소/Firebase/자동 전송 불변. AF 계약 회신 전 후보 UI이며 미배포.
- 기존 실제 HTML DOM mock에 파일 생성/신뢰 클릭/관측 제외/목표·도감 변경/만료/초기화 회귀 추가. v1.2.7 브랜치도 Node 및 demo Firestore CI 대상.

## AF #74 협의 반영 (493bf95)
- AF 제안 수용: 원본 관측도 가져오는 시점 기준 24시간 이내(`STALE_SNAPSHOT`), enum 첫 글자 A-Z. 동일 리비전/시계 오차/크기/단일 목표 유지.
- 패시브·할인은 필요 사탕이 양의 정수이며 부족량이 있는 경우만 제안. 사탕 충분한 미해금은 게임에서 직접 해금하도록 기존 일반 추천은 유지. 숨특도 사탕 관측 및 정확한 스타터 원종이 확인된 경우만 제안. AF는 현재 live 상태에서 다시 검증. 일반 추천 화면의 의미는 변경하지 않음.

검증: HUB 코어 22/22, 기존+신규 DOM mock 63/63, AF 493bf95 실제 파서/순수 preview에 HUB 생성 파일 3개(패시브/할인/숨특) 교차 모의 성공. 실제 AF importer/게임/브라우저는 미검증.
