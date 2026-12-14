# v1.2.2 자동 동기화 — 협의 초안 및 독립 개발

## 기준
- HUB 9029e1d / AF b908cd1: PC Firefox 명시 송수신 7개 항목 성공. 장시간 파밍/실제 다중 탭/Android/개별 값 대조 및 별도 보안 리뷰 미확인.
- [협의 제안](https://github.com/KsSim93/pokerogue-challenge-hub/pull/1#issuecomment-7606923596). 아래는 확정 계약 아님.

## 제안
- 양쪽 명시 opt-in, 첫 수동 정상 ACK 이후, 동일 승인 receiver/tab/AF session/device/environment에 한정. 구버전 자동 전송 불가. 기본 OFF, 새로고침/문맥 변화/수신 해제/lease 변화/수동 파일/이탈 시 해제. 별도 capability/consent 계약은 AF 회신 후 확정.
- 5분 최소 간격 제안, AF 안전 phase 입증 후 읽기 전용 수집. 타이틀 도감 수동 유지. 무변경 전송 생략, ACK 성공 데이터 기준, 한 번에 하나의 요청, 전체 snapshot만. 오류/시간 초과/256회 한도에서 자동 중단. 기존 P2 다중 탭 소유권 보호 및 파밍 정책 유지.
- HUB에서 파밍 목표/참고 가격/검색/정렬/관측 비교 기준을 유지하도록 검토; 계정 미확인 상태의 파티 및 클리어 기록 연동은 자동 승계 금지, 명확한 초기화/검토 정책 협의 필요.
- 마지막 정상 수신 및 수집 경과 시간을 표시하되 실시간 연결이나 계정 동일성으로 표현하지 않음. 기본 오래된 관측 기준 15분은 UI 제안이며 AF 주기와 함께 조정 가능.
- 기존 schema/envelope/ACK/수동 경로 유지 목표. Firebase/영구 저장/계정 인증/예약 명령 제외. 자동 송신 활성화 전 합의/리뷰/실기기 검증.

## 독립 개발 1차
- src/hub-af-receipt-freshness.js: 수신/수집 시각을 독립적으로 검증, NO_RECEIPT/RECENT_RECEIPT/AGED/CAPTURE_UNKNOWN/CLOCK_UNCERTAIN 구분. 미래 시각과 잘못된 날짜는 정상 최신 관측으로 표시하지 않음. 표시 전용이며 전송 권한·연결·계정 판정에 사용하지 않음.
- tests/hub-af-receipt-freshness.cjs: V8 12/12 통과. 실제 Node/DOM/AF 자동 송신은 미검증. 기존 페이지에 연결하지 않음.
- 다음 단계: AF 계약 회신, 수신 모드/화면 갱신 정책 확정, 자동 모드 UX/생명주기·기존 수동 기능 회귀, 양쪽 실제 시험. main/Firebase/기존 AF 및 운영 페이지 미변경.
