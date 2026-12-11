# HUB v1.2.8 수동 예약 제안 v2 협의 후보

v1 및 draft.2 불변. 실기기 key/가격 미노출 대응. AF #75 및 HUB #21 협의. 자동 연동/실행 없음.
- format pokerogue.hub.af-queue-proposal, version 2, 기존 상위 9키 동일. 단일 항목 정확한 10키: speciesId,speciesKey,keySource,goal,costReduction,priceSource,requiredCandy,baseCost,actualClassic,reductionStage.
- catalogRevision 915fae1ee3b3994f29e72bfd42ce7779100252f8; keySource catalog, 고정 starter ID/key 일치. 관측 key가 null인 경우에만 카탈로그 키가 관측 결손을 보완하고, 실제 key가 있으면 일치 필수. 원본 수정 금지.
- strict validator/report, 원종 self/owned true/candy 안전 정수, base 1~10, actualClassic/감면 0~2 정확 일치. 알려진 게임 리비전 불일치 거절. 미확인 리비전은 빌드 동일성 증거 아님.
- passive 미해금, discount stage 0/1 및 costReduction=stage+1, requiredCandy 양의 정수, candy 미달. priceSource observed/reference; reference는 관측 null에서만 고정 starters.ts 표 사용, 관측 승격 금지. hidden applicable true/unlocked false, priceSource none/requiredCandy null/costReduction 0.
- 16KiB, UUIDv4, UTC 밀리초, 생성 및 관측 24h, 5분 시각 허용차, identityStatus unverified.
- AF: pinned catalog/table 및 현재 live id/root/보유/candy/base/actual/stage/목표 독립 검증, 관측 key 존재 시 일치. 패시브/할인은 실제 게임 UI 필요량을 직접 확인한 숫자를 입력하여 제안 requiredCandy와 일치할 때만 진행, live 관측 가격이 있으면 그 값도 일치. 사탕 부족/목표/중복/계정/슬롯/편집/저장 원문 등록 직전 검증, 명시 동의 및 저장만. 불일치·미확인 차단. AF 구현 및 교차 검증 전 배포 금지.
- 독립 코어/합성 시험. 실제 사용자 파일·UUID·계정 정보 미커밋. 개발 후보 UI는 v1 기본 및 명시 v2 선택, 가격 출처 표시, 규격/목표/도감 변경 시 선택·동의 무효화, 신뢰 클릭 다운로드 및 다운로드 직전 재검증. 실제 사용자 배포 및 AF 수신은 미완료.
