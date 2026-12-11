# HUB v1.2.8 수동 예약 제안 v2 협의 후보

v1 및 draft.2 불변. 실기기 key/가격 미노출 대응. AF #75 및 HUB #21 협의. 자동 연동/실행 없음.
- format pokerogue.hub.af-queue-proposal, version 2, 기존 상위 9키 동일. 단일 항목 정확한 10키: speciesId,speciesKey,keySource,goal,costReduction,priceSource,requiredCandy,baseCost,actualClassic,reductionStage.
- catalogRevision 915fae1ee3b3994f29e72bfd42ce7779100252f8; keySource catalog, 고정 starter ID/key 일치. 관측 key가 null인 경우에만 카탈로그 키가 관측 결손을 보완하고, 실제 key가 있으면 일치 필수. 원본 수정 금지.
- strict validator/report, 원종 self/owned true/candy 안전 정수, base 1~10, actualClassic/감면 0~2 정확 일치. 알려진 게임 리비전 불일치 거절. 미확인 리비전은 빌드 동일성 증거 아님.
- passive 미해금, discount stage 0/1 및 costReduction=stage+1, requiredCandy 양의 정수, candy 미달. priceSource observed/reference; reference는 관측 null에서만 고정 starters.ts 표 사용, 관측 승격 금지. hidden applicable true/unlocked false, priceSource none/requiredCandy null/costReduction 0.
- 16KiB, UUIDv4, UTC 밀리초, 생성 및 관측 24h, 5분 시각 허용차, identityStatus unverified.
- AF: pinned catalog/table 및 현재 live id/root/보유/candy/base/actual/stage/목표 독립 검증, 관측 key 존재 시 일치. r4 이후 패시브/할인 필요량 재입력은 제거; 표시된 가격·출처/동일 계정 명시 확인, 기존 AF 완료 기준 및 노출된 실제 가격과 일치 필수. 관측 가격이 없으면 미관측으로 표시. 사탕 부족/목표/중복/계정/화면/편집/저장 원문 등록 직전 검증, 명시 동의 및 저장만. 불일치·미확인 차단.
- 독립 코어/합성 시험. 실제 사용자 파일·UUID·계정 정보 미커밋. 개발 후보 UI는 v1 기본 및 명시 v2 선택, 가격 출처 표시, 규격/목표/도감 변경 시 선택·동의 무효화, 신뢰 클릭 다운로드 및 다운로드 직전 재검증. 실제 사용자 배포 및 AF 수신은 미완료.

## AF r5~r8 협의 반영 (2026-12-11)
- r5: 등록과 실행 분리. AF 정지, 계정 도감 로드, 일반 클래식 가격 검증 가능한 안정 화면(타이틀 포함); 자동 실행/재개 대기 및 미저장 편집 차단. 등록 자체는 3번 슬롯으로 제한하지 않으나 실제 실행 제약 불변.
- r6: v2 단일 목표 제안은 기존 동일 종 하나에 신규 패시브/숨특 또는 상위 할인 병합 가능. 동일/하위 목표 및 모호한 중복 차단. 기존 목표·목록 위치 유지, 합산 사탕 기준을 AF live evaluator로 재평가, 승인 전 변경 표시. v1 append-only 유지. HUB는 예약 목록을 읽거나 병합하지 않는다.
- r8: 최신 명시 수동 도감 JSON 다운로드 원본의 snapshotId/capturedAt, 같은 기기/트레이너/종/비용/단계, 24h 및 현재 해금 비트 검증으로 숨특 적용 미관측을 보완할 수 있다. 기록 없음·다른 기기·새 수동 원본에 의해 대체된 경우·이전 AF 버전·실제 미관측 대상은 상세 도감 확인 필요. 현재 미적용/충돌/해금 차단 유지. 자동 캡처는 증거 기록을 변경하지 않는다. 파일 형식 및 HUB 판정 변경 없음.
- 근거: AF #76 최종 실기기 보고, AF 통합 0.9.3의 docs/af-queue-plan-v2.md, AF #78 병합. 사용자 r8 성공은 사용자 보고이며 자동 실행/운영 및 별도 보안 리뷰 검증을 의미하지 않는다.
