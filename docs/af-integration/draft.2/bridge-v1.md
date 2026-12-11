# HUB v1.2.1 draft.2 전용 브리지 (독립 수신 코어)

## 확정 계약 및 제한

- AF 협의: https://github.com/KsSim93/pokerogue-challenge-hub/pull/1#issuecomment-7606303788
- HUB 회신: https://github.com/KsSim93/pokerogue-challenge-hub/pull/1#issuecomment-7606334997
- 기존 preview v1과 별도 protocol `pokerogue.af.dex.bridge`, version 1, 이벤트 `pokerogue-hub:af-dex:{hello,ready,request,ack}:v1`.
- GM 키 `af.dex.hub.v1.{lease,pending,ack}`는 AF transport 담당. lease 20초, 폴링 1초, pending/ACK 최대 120초. HUB 코어는 GM 접근하지 않음.
- 정확한 HTTPS draft2.html 주소만 허용(query/hash 허용). 수신 활성화는 명시 사용자 승인. 새 receiver UUID, session/device/environment 고정. 식별자는 인증 증거 아님.
- envelope 3 MiB, payload 2 MiB UTF-8, 원본 draft.2 strict validator 및 report 적용. 미확인 계정/부분 관측만 지원. 기존 수동 가져오기 보존.
- `GAME_REVISION_UNKNOWN`은 정상 미확인 상태에도 존재하는 비차단 경고이며 화면에 유지. 그 외 카탈로그 경고 및 매핑 불일치 거절. 리비전 차이는 차단. 추정값을 관측값으로 변경하지 않음.
- 동일 마지막 요청의 완전 동일 재시도만 DUPLICATE_PREVIEW. 충돌/역행/미래 5분 초과/다른 세션/잘못된 규격 거절. 수신 성공 256회 후 재활성화. 모든 ACK cloudCommitted=false.
- 수신 코어의 apply는 동기적 원자적 계약: 실제 UI 갱신 성공 후에만 반환, 실패 시 기존 정상 미리보기와 상태 유지. 현 단계에서는 모의 apply로 검증. DOM 적용 및 rollback은 별도 후속 작업.
- 수신 중지/페이지 이탈/수동 파일 선택/초기화 시 disarm 필요. 계정 변경 전 사용자가 양쪽 송수신 해제 및 미리보기 초기화. 동일 객체 내 계정 전환은 완전 탐지 불가.
- 영구 저장/자동 주기/예약 명령/Firebase/계정 인증 제외.

## 검증

- 테스트: `node tests/hub-af-dex-bridge.cjs`
- 기존 main c9a6368 HTML의 실제 내장 validator/report/schema/catalog를 사용하는 V8 모의 21/21 통과. 합성 572 스타터/1084종 도감 포함. 실제 사용자 JSON은 사용하거나 저장하지 않음.
- V8 실행에서 TextEncoder UTF-8 길이 모의 사용. 새 코어의 실제 UTF-8 크기 경계 테스트 포함.
- Node 명령, 브라우저 DOM, GM 전송, Android, 기존 전체 회귀, 실제 전송량 및 UI 원자성은 아직 미검증.

## 후속 체크리스트

- [ ] 테스트 페이지에 수신 켜기/끄기 및 상태 UI 연결(기존 동작 유지, 초기화 정책 명시)
- [ ] DOM 이벤트 및 페이지 생명주기, 수동 가져오기 경쟁 조건, 실패 시 UI 원자성 검증
- [ ] AF 독립 브랜치와 합성 전체 규모/실제 PC 교차 검증
- [ ] 기존 회귀 및 Codex 리뷰
- [ ] 사용자 확인 후 병합 및 테스트 배포

현재 코어만 별도 브랜치에 구현하며 공개 페이지 변경/배포 없음.
