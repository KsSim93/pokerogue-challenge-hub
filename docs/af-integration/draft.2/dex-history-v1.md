# HUB v1.2.4 — 도감 관측 이력 v1

## 범위와 의존성
- #17의 P2 수정본 9aa1e1085bb350acf7a820f73e6300c9263bc87e 기준 stacked branch. #16 자동 동기화와 독립. #17 병합 후 #18 base 조정/충돌 확인, #16과 통합 후 최종 회귀 필요.
- AF 계약/게임 상태/기존 v1/Firebase 변경 없음. 기존 로컬 도감 저장본과 이력 분리.
- 관측 추가는 같은 계정이라는 사용자의 명시 확인 및 trusted click 전용. 자동 수집/자동 기록/자동 저장/자동 복원 없음.
- 현재 탭 메모리만 사용, 최대 24개 스냅샷 및 원문 UTF-8 합계 8 MiB, 개별 2 MiB. 한도 도달 시 이전 자료를 자동 삭제하지 않음. 이력 전용 JSON 파일 내보내기 및 명시 복원으로 재사용. 브라우저 새로고침/pagehide 시 메모리 이력 제거. 영구 이력 저장은 별도 후속. 다운로드 파일은 평문 개인 도감 데이터를 포함하므로 사용자 보관 주의.

## 비교
- strict schema/catalog/local-dex validator 재사용. 같은 deviceId/environmentId/gameRevision/afVersion만 한 시계열에 허용. 다른 AF sessionId는 추가 별도 확인. 계정 인증 아님, 같은 ID라도 계정 일치 보장 불가. unknown revision은 기존 관측 예외만 허용하며 비교는 사용자 확인에 근거. 스냅샷 ID 중복, 수집 시각 역순/동일, 동일 세션 sequence 역순/재사용, 미래 5분 초과 거절.
- 공통 스타터의 양쪽 owned=true 및 정수 사탕 잔액만 비교. 증가합/감소합/순변화는 관측 구간별 잔액 차이의 합이며 실제 총획득/소비/파밍 효율이 아님. 미보유/미확인/누락은 0 처리 금지. BigInt 합계는 십진 문자열. 포켓몬별 순변화 상위 20 UI, 상세 구간 24건 페이지.
- 패시브 unlocked, 코스트 할인 단계, 양쪽 applicable=true 특성 slot, 동일 index 및 동일 moveId 알기술 slot, 관측 성격 배열 차이, 보유/이로치 상태 변화. unknown→known은 해금 이벤트 아님. moveId 미확인 시 슬롯 관측으로 표시. 감소는 상태 변화이며 실제 해금 취소 단정 금지. 할인 단계 증가는 변화 건수(할인 단계 수 합 아님).
- 일별/주별 한국시간(+09:00), 월요일 주 시작, 전체 관측 구간을 종료 관측일에 배정. 실제 발생 날짜/경과별 분배 아님. 모든 변화는 관측값 기반.

## 파일
- format pokerogue.hub.dex-history, version 1, catalogRevision, payloads(원문 문자열 배열) 4개 필드. 최대 UTF-8 18 MiB 파일. 정확한 버전/카탈로그/필드/각 payload/출처/시간/중복/개수·총량 검증. 임시 시계열 검증 이후에만 적용. 기존 이력에는 병합하지 않음. 파일 전체 계정 확인 별도 동의. 파일 읽기 generation으로 늦은 복원 무효화. 평문 파일, 진위 인증/암호화 아님.
- UI 이력 전체 지우기는 별도 동의, 현재 미리보기/저장본/AF 연결 유지. 현재 미리보기 지워도 이력 유지. 새로운 정상 도감은 이력 자동 추가하지 않으며 이전 추가 동의 초기화.

## 검증
- V8 모의 220/220: 이력 코어 18 + 로컬 저장 코어 25 + 수신 코어 21 + UI 43(기존 15/로컬 17/이력 10/기존 AF 수동 교차 1) + v1.2.1 대비 기존 기능 113 차등.
- 테스트: node tests/hub-af-dex-history.cjs; node tests/hub-af-local-dex.cjs; node tests/hub-af-dex-bridge.cjs; node tests/hub-af-dex-bridge-ui.cjs [AF 독립 모듈 경로]; node tests/hub-af-local-dex-regression.cjs [baseline HTML 경로].
- 실제 Node/브라우저/Android/파일 선택 및 다운로드/대용량 이력 메모리·렌더링 미실행. 내장 모듈 원문 유지, 신규 history/local 소스 일치, JS 문법 확인. Codex 리뷰 및 #16/#17 통합, 실제 사용자 시험 필요.
