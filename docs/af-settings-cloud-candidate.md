# AF 설정 클라우드 후보 (#39)

- 기존 `users/{uid}/afSettings/profile`, `previous` 규격을 재사용한다. 전체 v2를 엄격 검증한 뒤 기존 sparse 서버 values를 편집기에 반영한다. 부분 서버 설정을 전체 v2로 변환할 때 기본값을 합성하지 않는다.
- 로컬 백업(개인 도감 탭과 동일 origin) ➝ 메인 HUB 편집기 ➝ 서버 조회/수동 저장. 반대로 서버에서 조회한 전체 12개 값만 로컬 이력으로 명시적으로 백업하고 AF 직접 복원 수신을 사용한다. 계정 없는 로컬 백업과 Google 계정 클라우드 저장을 구분한다. 게임 계정 동일성은 주장하지 않는다.
- 운영 플래그 CLOUD_SETTINGS_ENABLED=false 유지. 실제 로그인, Firebase 호출·배포, 설정 동기화 활성화 없음. 비교·저장·복원은 사용자 요청으로만 수행하며 주기 폴링 및 자동 쓰기 없음.
- `firestore.af-settings.candidate.rules`는 현재 저장소 rules의 복사본을 기반으로 설정 match를 추가한 검토용 파일이다. 실제 프로젝트에 배포할 때는 운영 규칙과 재비교하고 설정 match만 병합한다. CLI/emulator 검증 전 활성화 금지. 기존 records/main 및 afMonitor/latest 변경 없음.
- 같은 계정/프로젝트/로그인 epoch 재확인, server-only 읽기, CAS 리비전, 이전 문서와 새 head의 원자적 연결을 검사한다. 계정 전환이 커밋 직후 일어나면 성공을 표시하지 않지만 이미 커밋된 이전 계정 쓰기를 취소할 수 있다는 뜻은 아니다.
- 실제 emulator 테스트는 loopback의 demo 프로젝트에서만 실행한다. 운영 Firebase 연결 금지. 로컬 이전 이력은 명시적 승인 전에는 변경하지 않는다.

## 테스트
`node --test tests/hub-af-settings-cloud.cjs tests/hub-af-settings-cloud-integration.cjs` (합성 SDK/DOM) 및 기존 설정 회귀.
`RUN_AF_SETTINGS_RULES_EMULATOR=1 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 node --test tests/hub-af-settings-rules-emulator.cjs` (별도의 로컬 emulator와 SDK 설치 필요).
