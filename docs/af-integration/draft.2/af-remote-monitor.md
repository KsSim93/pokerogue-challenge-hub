# AF 원격 읽기 전용 상태 시험 후보

#39 및 #37 후속. 기존 Firebase 초기화/인증 및 AF 관측 모듈 사용 예정. 이 단계는 최신 상태 transport/rules만 구현하며 제품 UI·실제 GM 관측 연결·운영 배포는 없음.

- /users/{uid}/afMonitor/latest 단일 문서, 동일 Firebase UID만 get/create/update/delete. list 및 다른 문서 ID 금지.
- 순수 상태 enum, 층수, 종 ID, 목표별 상태(0 미지정, 1 미확인, 2 진행, 3 완료), 사탕/바우처, 예약 통계, 제한된 오류 enum. 미관측 수치는 null. 임의 메시지/원본 게임 객체, 인증 토큰, 세이브, 명령, 설정 없음.
- 서버 시간 저장, 60초 이내 실제 관측만 전송. 90초 미수신은 오래된 상태. 서버 조회 실패를 최근 데이터로 표시하지 않음. 90초 활성 게시자 교체 제한, 게시자별 sequence 단조 증가.
- publisher와 reader API 분리. UI read-only는 Firebase UID 자체의 쓰기 권한과는 구분. 계정 변경, 동의 철회 및 운영 게이트로 fail closed. 철회 시 해당 게시자 삭제 시도; 네트워크 실패 시 기존 상태는 stale 처리.
- 다음: AF 실제 읽기 관측을 독립 승인된 GM 경로로 전달(기존 localhost-only 실행 채널은 그대로), PC HUB 인증으로 게시, 모바일 HUB 조회/상태 표시. PC에 HUB 탭 유지 필요. 로그인 및 운영 규칙 승인 전 활성화 금지.
