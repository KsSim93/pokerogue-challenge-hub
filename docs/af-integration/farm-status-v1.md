# HUB v1.2.10 — AF 파밍 진행·완료 결과 v1 협의 초안

2026-12-14. AF 0.9.3.19의 afQueueStatsKey/Read/Observe/Tick, runSummary에 있는 예약 통계 재사용 가능 여부를 AF 담당이 확인한다. 자동화 로드맵 9·10번의 읽기 전용 경로부터 분리한다. 원본 통계 키·계정·트레이너 마커는 전송하지 않는다. 자동 전송, 저장, 예약 등록, 게임 입력, Firebase 변경은 이번 범위 밖이다.

## 파일 규격 후보
- 정확한 상위 8키: format="pokerogue.af.farm-status", version=1, snapshotId(UUIDv4), capturedAt(UTC ISO 밀리초), source, identityStatus="unverified", active, completed.
- source 정확한 3키: afVersion(ASCII 1~64자), sessionId(UUIDv4), sequence(양의 안전 정수). 계정·이메일·기기명·토큰 금지.
- active/completed 각각 최대 50개. 각 행 정확한 8키: observationId(UUIDv4, 예약 실행 관측별 안정 ID), speciesId(양의 안전 정수), state(active/paused/completed), startedAt(UTC), completedAt(UTC 또는 null), elapsedMs(0 이상 안전 정수), baseCandy 및 candy(0 이상 안전 정수 또는 null). 양쪽 배열 중복 observationId 차단. 내부 예약 원문 키를 ID로 노출하지 않는다.
- startedAt <= capturedAt, 완료 시 startedAt <= completedAt <= capturedAt. 미완료 completedAt=null. elapsedMs는 실제 활동 누적 시간 관측이며 벽시계/ETA와 구별. candy/baseCandy 중 하나라도 null이면 순변화도 null. 순변화는 잔액 차이며 실제 획득/소비량 아님. AF 예약 완료와 실제 패시브 해금은 별개.
- UTF-8 64KiB, 관측 시각 24h 이내 및 미래 5분 허용. 과거 완료 행 허용. 명시 읽기 전용 파일 후보, 전송 권한 부여 아님. 목표 비율·복합 목표별 달성 상태는 AF 관측 정의 협의 후 확장.
- HUB는 strict parser 및 합성 회귀를 제공하고 AF 합의 후 파일 UI와 상태 표시를 구현한다. 실제 AF 수집 가능성, 안정 observationId, 종 ID/미확인 처리, 갱신 주기 및 기존 저장본 호환성 회신 필요. 계정 동일성 인증은 별도 문제이며 이번 계약으로 보장하지 않는다.
