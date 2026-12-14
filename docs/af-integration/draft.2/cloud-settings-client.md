# #39 설정 클라우드 클라이언트 후보

Firebase modular SDK의 getDocFromServer/runTransaction을 실제 사용한다. 로그인 UID로만 users/{uid}/afSettings/profile 접근. 원격 revision과 사용자 확인된 희소 변경만 저장하고 기존 원격 필드는 보존한다. 다른 기기의 최신 revision 충돌은 덮어쓰지 않는다. 읽기 캐시, 로컬 기본값 자동 업로드, 실행 상태·토큰·예약·게임 데이터 포함을 금지한다. 저장 후 서버 재조회가 실패하면 성공을 보장하지 않고 재조회가 필요하다. emulator 테스트로 실제 SDK 트랜잭션 및 계정별 분리 확인한다. 운영 Firebase 및 사용자 UI, AF 전달, 자동 백업 이력은 아직 연결하지 않는다.
