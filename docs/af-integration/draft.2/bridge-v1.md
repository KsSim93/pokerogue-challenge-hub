# HUB v1.2.1 draft.2 전용 브리지

## 계약
- AF 협의: https://github.com/KsSim93/pokerogue-challenge-hub/pull/1#issuecomment-7606303788
- HUB 확정: https://github.com/KsSim93/pokerogue-challenge-hub/pull/1#issuecomment-7606334997
- 기존 preview v1과 별도 protocol `pokerogue.af.dex.bridge`, version 1, 이벤트 `pokerogue-hub:af-dex:{hello,ready,request,ack}:v1`.
- AF GM 키 `af.dex.hub.v1.{lease,pending,ack}`와 lease 20초/폴링 1초/pending·ACK 최대 120초. HUB는 DOM 이벤트만 처리.
- 정확한 HTTPS draft2.html 주소에서만 수신 가능(query/hash 허용). 명시 수신 활성화, 매 활성화 새 receiver UUID, 최초 성공 session/device/environment 잠금. 식별자는 계정 인증 증거가 아님.
- envelope 3 MiB, payload 2 MiB UTF-8, 원본 strict validator/report. 미확인 계정 및 부분 관측만 허용. GAME_REVISION_UNKNOWN 경고는 표시하며 수신 허용; 다른 카탈로그 경고/리비전 불일치/매핑 오류 차단.
- 동일 마지막 요청의 완전 동일 재시도만 DUPLICATE_PREVIEW. 충돌·역행·미래 5분 초과·다른 세션·잘못된 규격 거절. 성공 256회 후 재활성화. ACK cloudCommitted=false.
- 정상 수신 시 도감/통계/파밍/파티 미리보기 갱신 후 ACK. 기존 수동 가져오기와 동일하게 파티/기존 기록 연동/참고 가격 초기화, 관측 비교 기준과 일반 검색 조건 유지. 상태/AF payload 버전/수신·수집 시각/현재 세션 횟수 표시.
- DOM 적용 실패 시 기존 모델 참조, 원래 DOM 노드(핸들러 포함), 입력/버튼 상태를 복구. 모의 1회성 오류로 검증; 브라우저 전체 예외 및 재진입은 실기기 검증 필요.
- 수동 파일 선택/붙여넣기/초기화/페이지 이탈은 disarm. 새 활성화 시 진행 중 파일 읽기 무효화. 수신 끄기는 미리보기 유지, 계정 변경 전 양쪽 송수신을 끄고 미리보기 지우기. 동일 객체 내 계정 변경 탐지 불가. 주기 송신/영구 저장/Firebase/계정 인증/예약 명령 제외.

## 검증
- `node tests/hub-af-dex-bridge.cjs`
- `node tests/hub-af-dex-bridge-ui.cjs`
- 선택적 AF 교차: `node tests/hub-af-dex-bridge-ui.cjs /절대경로/ks-AF/src/af-dex-bridge.js` (고정 AF PR #72 코어 f5bd198 및 907d9aa로 모의 검증). AF 소스는 공개 HUB 저장소에 복제하지 않음.
- V8 모의 코어 21/21, DOM/파일 경쟁/실패 롤백 15/15, AF 실제 독립 GM 코어 + 모의 저장소/DOM 교차 1/1 통과. 합성 572/1084종 포함. TextEncoder 길이 어댑터 사용. 실제 사용자 데이터 미사용.
- 기존 main 내장 validator/report/schema/catalog 및 나머지 모듈 원문 유지. 신규 내장 스크립트 포함 11개 JS 문법 검사 통과. 실제 Node 실행, 기존 전체 회귀, 실제 Firefox/Android, 사용자 payload 크기 및 AF userscript 통합은 미검증.

## 후속
- [x] 수신 코어 및 UI/DOM 연결, 모의 생명주기·실패 롤백·수동 파일 경쟁 시험
- [x] AF 독립 코어 모의 교차 시험
- [ ] AF 설치용 userscript 연결 완료 및 최신 코어 재검증
- [ ] Codex 리뷰 및 수정, 기존 전체 회귀
- [ ] 실제 PC/모바일 교차 시험 및 사용자 승인 후 병합·배포

main/기존 v1/운영 Firebase 미변경. 현재 테스트 브랜치만 변경.
