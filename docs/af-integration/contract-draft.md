# AF ↔ Challenge HUB 연동 계약 초안 (v1.0-draft.1)

상태: **협의용 / 미확정 / 구현 전**. HUB v1.2와 AF v0.9.3에서 동일한 계약을 사용하도록 검토한다. 이번 PR은 AF 0.9.3 미리보기 수신기 및 검증 화면과 최종 계약 제안을 추가하며 운영 사이트, Firebase 규칙, AF 실행 코드는 변경하지 않는다.

## 0. AF 0.9.3 실제 초안 수신 (2026-12-09)

AF PR #56에서 구현한 `schemaVersion: 1, kind: "af-inventory-preview", source: "pokerogue-af", accountBinding: null, coverage: "unverified", rows: []` 형식을 별도 호환 입력으로 수신한다. 현재 **미리보기 전용**이며 아래 2절의 최종 계약 제안과 다른 형식이다. 같은 version 숫자라도 kind/schema 식별자로 구분한다.

- [실제 형식 가상 예시](af-preview.example.json)
- 수신 함수 `HubAfPreview.parse(jsonText, catalog)`: 순수 검증기, 결과 `{schemaVersion, kind, afVersion, capturedAt, coverage, rows, warnings, summary}`. 실패 시 예외, 성공 시에도 메모리 내 미리보기만 표시한다.
- `af-preview.html` 수동 파일/붙여넣기, 검증 오류 시 이전 미리보기 유지, 미확인/미보유 필터, ID/폼 키 검색. 새로고침·탭 종료 시 데이터 소멸. Firebase/LocalStorage/IndexedDB 쓰기, 자동 계정 귀속, 게임 페이지 수신 리스너 없음.
- 공개 고정 카탈로그 1,084종/스타터 572종 역매핑. 미매핑·비스타터·코스트/비트 모순은 경고, ID 중복·범위 위반·지원되지 않는 kind/version·추가 필드는 거부. 관측된 행 기준 요약이며 전체 계정 보유율이 아니다.
- 미리보기에서 abilityMask/eggMoveMask는 슬롯 관측값으로만 표시. caughtAttr는 원본 십진 문자열을 보존하되 폼/이로치 조합은 추정 금지.
- AF 측 currentCost는 게임 API 결과이며 챌린지 보정 가능성이 있어 현재는 관측값/비교 경고로만 사용. 패시브 활성 상태와 슬롯 보유 의미 검증 필요. AF의 1차 구현은 3번 클래식 런에만 허용되므로 HUB는 해당 수집 제한을 변경하지 않는다.
- **최종 제안과의 차이:** 계정/기기/세션 식별자, snapshotId 및 revision, gameRevision, 명시적 관측 범위, 폼·진화 별도 기록, 알기술 실제 ID, 특성 applicable, 정확한 코스트/비용의 출처는 후속 협의 대상. 미리보기 파일에는 추가하지 않아도 된다.

### 검증
V8 모의 실행에서 27개 검증 통과(TextEncoder UTF-8 길이 스텁 사용), 신규 JS 및 기존 inline/sync JS 문법 컴파일, UI DOM ID 참조 확인. 기존 index는 미리보기 링크 외 동일, sync.js 및 firestore.rules는 main과 동일. 실제 Node 런타임, PC/Android Firefox, AF 실제 내보내기 파일, Firebase 동기화 실기기 회귀는 미수행. 운영 배포/머지 보류. 재현: `node tests/af-preview-regression.cjs`.

## 1. 기준과 범위

- HUB v1.1 계열: main 61dd48b93bfe8e453c7ebfe6b0843df514bf0870.
- AF v0.9.2 main 병합본을 검토했다. 게임 데이터는 읽기만 한다.
- 공개 게임 도감 기준: [915fae1](https://github.com/pagefaultgames/pokerogue/tree/915fae1ee3b3994f29e72bfd42ce7779100252f8). 실제 실행 게임 버전과 같다고 가정하지 않는다.
- 기존 수동 기록(challenges, gens, owned, team)과 users/{uid}/records/main은 AF 데이터로 수정하지 않는다.
- 모니터링, 원격 조작, 예약 등록, 파밍 통계는 이번 범위 제외.

## 2. 데이터 계약

예시는 [af-snapshot.example.json](af-snapshot.example.json) 참조. 실제 개인 데이터가 아닌 가상 예시이다. 계약 식별자는 `pokerogue.af.dex`, `schemaVersion: 1`, 초안 상태는 `contractRevision: "draft.1"`로 구분한다. 확정 전 운영 수신기는 초안을 자동 적용하지 않는다.

### Envelope
| 필드 | 의미 |
| --- | --- |
| schema / schemaVersion / contractRevision | 계약 이름, 호환성 메이저 버전, 협의 리비전 |
| snapshotId | 캡처 시 생성한 UUID. 재전송 시 동일 ID |
| capturedAt | UTC ISO 8601 캡처 시각. 서버 시각 또는 최신성 증명은 아님 |
| source.afVersion | AF 실제 버전 |
| source.gameRevision | 런타임에서 확인한 게임/카탈로그 리비전, 미확인 null |
| source.environmentId | 공식/허용된 로컬 환경 구분용 안정적 별칭 |
| source.deviceId | 무작위 설치 UUID. 기기명·IP·사용자 이름 사용 금지 |
| source.sessionId / sequence | 수집 세션 UUID / 세션 내 단조 증가 정수 |
| account.bindingId | HUB가 발급한 게임 프로필 UUID. Firebase UID와 별개 |
| account.identityStatus | verified-local 또는 unverified. 로컬 계정 비교 성공 여부이지 서버 인증 증명 아님 |
| baseRevision | HUB가 승인한 마지막 해당 프로필 클라우드 리비전 또는 null |
| coverage | full 또는 partial, 확인한 ID 목록 및 누락 이유. full은 실제 전체 열거 검증 성공시에만 |
| starters / dexSpecies | 스타터별 해금 및 실제 종별 도감 관측 데이터 |

- 필수 envelope의 누락, 미래 메이저 버전, 잘못된 UUID/형식, 중복 ID, 허용 크기 초과는 전체 거부. 지원하지 않는 리비전은 격리.
- 모든 관측 필드는 값 또는 null(미확인). 누락된 관측 필드는 null로 취급. false, 0, 빈 배열은 실제 확인한 값일 때만 사용한다. 미확인과 미해금은 구분. 적용 대상이 아닌 필드는 applicable=false 또는 문맥상 해당 없음(최대 코스트 할인 단계 등)으로 구분.
- JSON에 BigInt 원본, 저장 데이터 전체, 게임 로그인 토큰, Firebase 토큰, 이메일, 쿠키, 사용자 이름, 세이브 키를 포함하지 않는다.
- 크기 제안: UTF-8 2 MiB 이하, starters 2,000개 이하, dexSpecies 3,000개 이하, 폼 종당 128개 이하. 엄격한 allowlist 및 타입/범위 검증 후 렌더링, 원시 문자열 HTML 삽입 금지. 계약 확정 시 실측하여 조정.

### Starter / dexSpecies
| 필드 | 제안 규칙 |
| --- | --- |
| speciesId / speciesKey | 게임 SpeciesId 정수 / enum 문자열(검증 보조; 미확인 null). 국가도감 번호 아님 |
| starterRootId | 게임이 제공하는 계열 원종. 다른 선택 가능 스타터를 원종으로 합치지 않음 |
| owned / candy | boolean 또는 null / 0 이상 정수 또는 null |
| passive | unlocked, enabled (스타터 설정), requiredCandy (해금에 필요한 총 사탕). enabled는 런 중 발동 여부와 다름 |
| abilities | slot 0,1,2 / applicable / unlocked. AbilityId는 해당 폼 기준으로 별도 매핑, 없으면 null. 슬롯 2 숨특 |
| natures | 확인된 Nature ID 전체 배열(0~24, 중복 없음), null 미확인 |
| eggMoves | 4개 슬롯(index 0~3; 3 희귀), moveId(정수 또는 null), unlocked(boolean/null). moveId가 없거나 카탈로그 불일치하면 다른 기술명에 해금 마크를 붙이지 않음 |
| cost | base, actualClassic, reductionStage(0~2), nextReductionCandy, reductionCandyByStage(1/2단계 각각의 요구량) |
| shiny | owned, variants(0/1/2 게임 variant 번호의 관측 목록). 이로치 등급과 폼/성별 조합 소유는 별개 |
| ivs | hp, atk, def, spatk, spdef, spd 각각 0~31 또는 null. 도감 IV이지 현재 전투 실능력치 아님 |
| dexSpecies | 실제 종 ID별 caught, forms(index, key, caught, starterSelectable), 필요시 폼별 특성 ID. 진화형 포획/기록 여부를 스타터 사용 가능 여부와 구분 |

패시브 해금에 필요한 사탕이 40이고 현재 32라면 부족량은 HUB가 8로 계산한다. 이미 해금된 경우 필요량 0은 사용 가능; 미확인일 때 null. 최대 할인 단계의 nextReductionCandy는 null(해당 없음). 현재 사탕은 소비할 수 있으므로 max() 병합 금지. 해금 여부도 무조건 OR 병합하지 않는다.

공개 게임 소스의 Passive.UNLOCKED=1, ENABLED=2; AbilityAttr=1/2/4; natureAttr는 getNaturesForAttr 사용(비트 n+1); eggMoves 0~15; valueReduction 0~2; caughtAttr는 BigInt이며 getFormAttr(index) 이용. 이로치/variant/폼 비트는 별개 관측이다. 실제 계정 데이터 초기화 완료 여부와 게임 런타임 API가 확인되지 않으면 null. 특히 스타터 기본 보유와 포획 횟수는 다르므로 caughtCount만으로 보유 판단 금지. getSpeciesStarterValue는 챌린지 보정이 있으므로 일반 클래식 실제 코스트는 기본 코스트/할인 단계 또는 검증된 비챌린지 API로 계산한다. 기본 코스트와 할인 비용은 실행 버전 기준, 추정치 전송 금지.

### ID 매핑
HUB는 고정 게임 리비전 SpeciesId enum 파서를 보유한다. 역맵을 추가해 speciesId → speciesKey를 정확히 일치시킨다. ID와 key가 둘 다 있으면 불일치 행은 적용하지 않고 검토 목록에 둔다. 예: DIGLETT 50, ALOLA_DIGLETT 2050, HISUI_ZORUA 6570, PALDEA_WOOPER 8194. 이름이나 1000 단위 절삭으로 매핑 금지. PICHU/PIKACHU처럼 독립 스타터 ID와 계열 root가 다를 수 있으므로 보유/코스트/해금을 임의 상속하지 않는다. 폼은 speciesId + formKey + formIndex를 함께 비교하며 카탈로그가 다르면 보류. 폼 선택 가능성은 게임 플래그로 확인, 메가/거다이 등 런 중 진화와 구분. 파서 캐시 버전 갱신 및 ID 중복/누락 테스트 필수.

## 3. 전송 인터페이스: AF는 Firestore에 직접 접속하지 않음

**2026-12-09 추가:** [미리보기 GM 브리지 v1](bridge-preview-v1.md), [요청 JSON Schema](bridge-preview-request.schema.json), [가상 요청 fixture](bridge-preview-request.example.json)를 구현/협의 대상으로 분리했다. 기존 수동 파일은 사용자 실기기에서 572종 매핑 및 경고 0건 확인. 신규 브리지 수신기는 미리보기 전용으로 구현되었고 V8 모의 테스트 17건 및 기존 27건 통과(TextEncoder 스텁). 실제 송신기 및 Firefox/Tampermonkey 통합은 미검증. 아래 최종 클라우드 계약은 별도 미확정 제안이다.

1. AF의 명시적 'HUB용 도감 내보내기'에서 읽기 전용 캡처 → JSON 다운로드/복사. 수동 가져오기를 기준 경로로 먼저 지원한다.
2. 편의 경로(협의 대상): 같은 Tampermonkey 스크립트의 게임 측/정확한 HUB URL 측 분기를 사용. 스크립트 전용 GM 저장소에 제한된 pending envelope를 저장하고 HUB 수신 탭에서만 읽는다. 게임 페이지의 window/localStorage에 토큰이나 브리지 비밀을 놓지 않는다. HUB에서 로그인과 대상 프로필을 확인한 뒤 사용자가 'AF 데이터 받기'를 눌러 JSON 전달. 게임→HUB 직접 postMessage, URL 쿼리/fragment에 데이터 삽입, 외부 서버 전송은 기본안 제외.
3. HUB의 페이지 내부 수신 인터페이스 초안: `acceptAfSnapshot(envelope, {transport, confirmedProfileId})` → 검증, 미리보기, 로컬 보존, 클라우드 반영. Tampermonkey 페이지 경계에서는 HUB 전용 이벤트 `pokerogue-hub:af-snapshot:v1`에 JSON 문자열 전달(Chrome/Firefox realm 차이 때문에 객체 직접 전달 금지). 이벤트 자체는 인증이 아니므로 임의 호출 시에도 사용자 승인과 현재 UID/프로필 검증 필수. 최대 크기/타임아웃, 정확한 사이트 경로, 한 번의 요청 ID, 리스너 cleanup 적용. UI에서 보이는 미리보기 후 승인하며, ACK는 snapshotId, 상태 및 서버 커밋에 성공한 경우 해당 프로필의 승인된 revision만 포함한다. revision은 기존 연결과 snapshotId가 일치하는 기기에서만 다음 baseRevision으로 사용한다. Firebase UID/ID token/refresh token은 반환하지 않는다.
4. 응답 상태: RECEIVED, VALIDATION_FAILED, UNMAPPED, PROFILE_MISMATCH, DUPLICATE, STALE, CONFLICT, LOCAL_SAVED, CLOUD_COMMITTED, CLOUD_FAILED. 실제 서버 커밋 성공 시에만 CLOUD_COMMITTED. 중복은 성공으로 재전송 종료할 수 있으나 기존 클라우드 저장 여부를 확인한다.
5. AF 측 업로드 실패는 전투/예약/재시작과 격리. 이번 버전 자동 수집/전송은 별도 옵트인이고 HUB 탭이 열린 상태에서만 승인 경로 사용. 백그라운드 원격 모니터링 없음.

### 계정 바인딩
HUB Google UID와 포케로그 게임 계정은 동일하지 않다. HUB 프로필 UUID는 사용자가 명시적으로 생성/선택하며 AF 기기에서 관측 가능한 안정적 게임 계정 표식에 로컬 바인딩한다. 실제 계정 표식은 전송하지 않는다. 게임 계정 변경/로그아웃/초기화 미완료시 자동 수집/전송을 중단한다. 안정적 표식의 런타임 접근은 현재 미확인; 없다면 자동 바인딩은 금지하고 별도 unverified 프로필로 수동 가져오기만 허용한다. 동일 계정의 추가 기기는 재연결 확인 필요. 자동 프로필 병합 금지. Google 로그아웃/UID 변경 시 epoch 증가, 수신 요청·타이머·구독 중단, 기존 UID의 로컬 pending 격리. 로그인 이전 데이터를 다른 UID로 자동 업로드 금지. 계정 표식이 바뀌거나 재사용 가능성이 있으면 재연결 요구. 로컬 표식은 인증 근거가 아닌 혼합 방지용이고 Firestore 권한은 Google UID만으로 검증한다.

## 4. Firestore 저장 및 충돌

기존 users/{uid}/records/main 유지. 신규 후보:
- users/{uid}/afProfiles/{profileId}: 메타데이터/manifest (schemaVersion, revision, snapshotId, shard hashes/revisions, lastCapturedAt, source, updatedAt).
- users/{uid}/afProfiles/{profileId}/dexShards/{shardId}: 정규화된 데이터 JSON, hash, updatedAt. 예: 16개 고정 shard, 종 ID modulo 16. 스타터와 종 기록 구분. shard ID와 크기 제한, 예상 키만 허용, 변경된 shard만 쓰기.
- 필요시 users/{uid}/afConfig/main: 선택된 프로필 및 프로필 목록(민감 계정명 미포함). 개인 데이터와 기존 수동 데이터 분리.

HUB는 동일한 Firebase Auth 세션으로만 접근한다. 별도 `match` 규칙에서 request.auth.uid == uid, 허용된 필드/타입/크기/문서 ID, serverTimestamp == request.time 검증. 기존 rules는 유지하고 신규 경로만 추가. 무조건 공개/list 전체 허용 금지. 직접 Firebase 콘솔 게시 전 Emulator 검증 필수. 문서 한도 고려해 UTF-8 shard 250 KiB 제한 제안; 실제 크기 실측 후 조정. JSON 안의 세부 유효성 검증은 클라이언트 책임이며 규칙으로 임의 사용자 데이터의 진실성을 인증할 수는 없다.

- 동일 snapshotId/동일 내용 해시: 중복 쓰기 없음. 동일 ID 다른 내용은 거부.
- baseRevision이 현재 클라우드 revision과 일치하고 동일 프로필/환경/카탈로그이면 변경된 shard와 manifest를 트랜잭션으로 커밋. 읽기와 쓰기는 동일 UID 및 epoch 캡처, 커밋 직전/완료 직후 재검증. Firestore에 이미 제출한 요청은 취소가 보장되지 않으므로 항상 캡처한 원래 UID 경로만 사용.
- baseRevision 미확인, 다른 기기에서 먼저 커밋, 시계 역행/미래 시각, 세션 sequence 역행은 자동 적용 금지. 서버 revision 기준 비교 및 미리보기; 명백한 오래된 스냅샷은 거부. 새 기기 최초 데이터는 명시적 확인 및 최신 클라우드 기준 재수집이 원칙. 클라이언트 시각 또는 서버 수신시각만으로 게임 상태 최신성을 증명할 수 없음.
- null/partial은 기존 확인값을 지우지 않는다. 현재 관측은 미확인, 이전 확인값은 별도 lastKnown 및 시각 표시. 누락 종을 미보유 처리하지 않는다. 완전한 데이터와 명시적으로 확인된 false/0은 유효한 새 값. 장기간 오래된 값은 표시하되 현재값으로 집계하지 않는다.
- IndexedDB(프로젝트+UID+프로필) 또는 분리된 제한 저장소에 마지막 정상 스냅샷과 pending 보존. 미로그인 수동 파일은 임시 보관/승인 전까지 클라우드 미전송. 탭 간 revision 경쟁은 트랜잭션으로 해결. 로그아웃 시 화면에서도 이전 계정 정보 제거.
- 초당/턴당 쓰기 없음. 명시적 수신/변경 시만 저장, 동일 데이터 해시 제외. 자동 옵션은 최소 60초 debounce 및 수동 수신 우선. 화면 열기/manifest 변경시에만 필요한 shard 읽기. 16개 전체 변경이면 manifest 포함 최대 17개 쓰기, 1개 변경이면 2개 쓰기(재시도 제외). 무료 할당량/실측 크기와 읽기 횟수 검토.

## 5. HUB UI 및 회귀 설계
- 기존 manual owned는 그대로 보존, 개인 도감은 AF 관측값과 출처/시각 별도 표시. AF 미연동 시 기존 UI 정상.
- 모든 필터는 true/false/null 분리. 알기술 전체 해금은 4슬롯 모두 true 및 매핑 확인일 때만; 숨특 없는 종은 해당 없음. 패시브 임박은 미해금 + 필요 사탕 확인 + 부족량 1~3 기본값(협의). 즉시 해금/코스트 감소 가능은 각각 독립 조건, 합산 구매 가능 여부는 별도.
- 비율은 확인된 적용 대상 기준 분자/분모와 미확인 수를 동시에 표시. 전체 대비 보유율은 전체 스타터 분모와 미확인 수 함께 표시(확정 보유 최소 비율). 진화/폼 관측을 스타터 단위 통계에 중복 합산 금지.
- 새 파티 추가 시 검증된 actualClassic 사용, 미확인 시 기본 코스트/수동 입력. 기존 수동 파티 값은 자동 덮어쓰기 금지. 10코스트/6마리 제약 유지 및 초과 경고·차단 정책은 협의. 실제 해금된 특성/알기술만 표시, 불확실하면 미확인.
- 모바일 세로 화면, PC/Android Firefox + Tampermonkey, 로그인/수동 기록 동기화 회귀.

## 6. 합의 후 개발 순서 및 테스트
1. 양쪽에서 필드 매핑/계정 식별/전송 방식을 확인, 계약 v1.0 확정 및 JSON Schema/fixture 공유.
2. HUB 파서/정규화/미리보기/개인 저장소/매핑 테스트. AF 0.9.3 읽기 전용 exporter 및 fixture 생산.
3. Firestore 신규 규칙 Emulator 테스트(본인 허용, 타 UID/비로그인/잘못된 키·크기 거부), 충돌 및 재시도, 기존 records 회귀.
4. UI 필터/통계/파티 빌더, PC/모바일 실기기 테스트, 양쪽 PR 한국어 Codex 리뷰 및 실제 수행 테스트 기록.
5. 운영 규칙 게시와 HUB 배포는 계약 확정 및 테스트 뒤 수행.

필수 케이스: no-AF, 미확인/미해금/해금, 0 사탕, 사탕 소비, 할인 2단계/0.25 코스트, passive 1 vs 3, hidden 없는 종, 4 알기술, 폼/리전/진화/계열, 잘못된 ID 및 카탈로그, 중복 snapshot/충돌/시계 역행, 부분 수집, 계정 전환/로그아웃 중 요청, 권한 오류/오프라인, 동시 탭/기기, 수동 기록 보존. 실제 테스트는 아직 하지 않음.

## 7. 협의가 필요한 항목
- 실제 AF 런타임에서 계정 표식 및 데이터 초기화 완료 검증 가능 여부.
- 실제 게임 리비전, 폼별 trait/egg move ID 및 선택 가능 여부 접근.
- 수동 파일 우선 + GM 브리지 승인 경로, 계정 바인딩 및 ACK/리비전 교환 방식.
- full/partial 범위와 nullable 필드, 크기 및 quota 실측, 파티 비용 검증 UX.
- 문서와 예시는 확정본이 아니다. 양쪽 합의 전 구현·운영 배포·규칙 변경 금지.
