# 개인 도감 계정 연결 및 snapshot 계약 draft.2 (협의 제안)

기존 미리보기 v1 수동/GM 전달과 별도. 실제 게임 계정 식별 및 런타임 메타데이터 검증 전 운영 자동 저장 금지. 이 문서와 snapshot.schema.json, fixtures.json은 고정 커밋으로 양쪽에서 공유하고 합의 후 확정한다.

## 연결 절차 및 권한 경계
1. HUB의 기존 Google 로그인 후 UID 범위 안에서 게임 프로필 UUID(bindingId) 생성/선택. 프로필 생성과 연결 승인은 명시적 사용자 동작. 연결마다 bindingGeneration을 증가시켜 이전 pending을 무효화한다. 최초 기기 승인과 추가 기기 연결은 개별적으로 확인한다.
2. AF는 게임의 안정적인 계정 표식 및 데이터 초기화 완료를 로컬에서 읽기 전용으로 확인. 표식 자체/해시/게임 사용자명/인증 토큰을 전송하지 않는다. 설치 UUID(deviceId), 환경 별칭, 로컬 연결 정보는 GM 전용 저장소에만 보관. 새 로그인/계정 전환/불확실한 표식은 수집 중단, pending 제거, 재연결 요구. 동일한 기기라 해도 계정 비교 없이는 연결 재사용 금지.
3. verified-local은 AF가 로컬 비교를 수행했다는 관측 주장이지 인증 증명이 아니다. 페이지 CustomEvent, ready/ACK, snapshot의 bindingId를 인증 근거로 사용하지 않는다. 브리지에서 받은 데이터만으로 localBindingVerified 플래그를 생성해서는 안 된다. 실제 격리된 userscript 연결·사용자 승인·현재 Google UID/epoch 일치의 신뢰 경계를 설계하고 검증할 때까지 운영 전송은 금지한다.
4. 게임 표식 또는 계정 전환 감지가 불가능하면 unverified 상태 유지. bindingId, bindingGeneration, baseRevision은 null. 수동 미리보기만 허용하며 자동 데이터 수집/클라우드 금지.
5. 로그아웃/Google UID 변경/프로필 변경 시 epoch 증가, 구독/수신 중단, 화면 및 임시값 정리. 원래 UID에 캡처한 작업만 처리하고 새 UID에 이전 pending을 적용하지 않는다. Firebase 토큰은 HUB 밖으로 보내지 않는다.

## 규격
snapshot.schema.json 및 fixtures.json 참조. 모든 필드는 명시하고 미확인 null, false/0 구별. 스타터와 실제 종 관측 분리. partial은 관측 ID와 이유 필수, full은 검증된 전체 카탈로그와 목록 일치 증명 후에만 허용. ID/폼/비용/특성·알기술 실제 ID 검증은 런타임 리비전 카탈로그와 대조해야 한다. 현재 구조 검증기만 구현했으며 게임 데이터 정확성의 보증은 아님. 비용의 최대 할인 이후 nextReductionCandy=null. 배열 슬롯 번호 중복 금지. 폼 key/index 조합과 이로치 조합은 추정 금지. schemaRevision draft.2는 협의 전 운영 수신 금지.

## 저장 심사 및 충돌
af-dex-draft-validator.js는 순수 구조 검증(parse) 및 테스트용 사전 심사(evaluate)를 제공. ELIGIBLE_FOR_REVIEW조차 저장 허가가 아니다. 실제 연결의 신뢰 검증, canonical hash 및 snapshotId 중복 내용 비교, full 범위 검증, 폼/코스트/기술 대조, Firestore transaction/UID rules, 다중 기기 충돌 검증 별도 필요. 동일 snapshotId는 DUPLICATE_REVIEW, 내용이 다르면 최종 저장 계층에서 거부. baseRevision 불일치는 충돌, 기존 데이터로 임의 재시도 금지. null/partial은 lastKnown 값과 분리하고 0/false·사탕 감소는 정상 새 값. 캡처 시각만 최신성을 보증하지 않음.

## 브리지와 배포
미리보기 테스트 URL의 query/fragment는 무시하되 정확한 HTTPS 호스트·경로 제한 유지. 운영 Firebase 및 records/main 변경 없음. 기존 preview 이벤트는 그대로 두고 draft.2와 실제 클라우드용 전송은 별도 프로토콜 합의 후 개발한다. AF 측에 요청: 안정적 게임 계정 표식의 접근 가능 여부/전환 감지(원문 미전송), 초기화 완료와 리비전 확인, 데이터 필드 매핑 및 계정 연결 신뢰 경계, URL 정책 동기화. 이를 확인하기 전에는 자동 주기 수집 활성화 금지.
