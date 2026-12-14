# #39 AF 설정 클라우드 후보: Firestore 규칙 1차

AF #100의 schema 1 고급 설정 12개와 동일한 이름·형식·범위를 사용한다. 기존 로컬 희소 values와 별개인 클라우드 레코드이며, 원격에서 기본값을 추가하거나 로컬 실행 권한을 복원하지 않는다.

경로: users/{Firebase uid}/afSettings/profile. format=pokerogue.hub.af-settings, schema=1, revision(UUIDv4), parentRevision(null 또는 직전 revision), values(비어 있지 않은 허용 필드 map), updatedAt(서버 시각). 이전 revision 불일치·필드 누락·미지원 형식·다른 uid 접근을 거절한다. false 등 명시값 보존. 신규 빈 설치에서 임의 기본값을 올리지 않는 정책은 클라이언트 명시 승인 및 로컬 dirty 추적에서 추가로 보장해야 한다. 서버는 값의 실제 사용자 선택 여부를 증명할 수 없다.

권한, 세션, 계정 식별자, 예약/receipt, 게임 세이브, 토큰, UI 위치 등은 제외한다. 기존 챌린지 및 도감 경로를 변경하지 않는다. 규칙은 demo emulator 후보에만 추가하며 운영 firestore.rules 또는 실제 Firebase 데이터에 접근하지 않는다. 실제 전송/트랜잭션 클라이언트, 로그인/게임 계정 확인, 자동 백업, 이력 및 복원 UI는 미구현. 배포 전 별도 승인 필요.
