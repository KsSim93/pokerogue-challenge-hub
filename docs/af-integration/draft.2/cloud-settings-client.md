# #39 설정 클라우드 클라이언트 후보

Firebase modular SDK의 getDocFromServer/runTransaction을 실제 사용한다. 로그인 UID로만 users/{uid}/afSettings/profile 접근. 원격 revision과 사용자 확인된 희소 변경만 저장하고 기존 원격 필드는 보존한다. 다른 기기의 최신 revision 충돌은 덮어쓰지 않는다. 읽기 캐시, 로컬 기본값 자동 업로드, 실행 상태·토큰·예약·게임 데이터 포함을 금지한다. 저장 후 서버 재조회가 실패하면 성공을 보장하지 않고 재조회가 필요하다. emulator 테스트로 실제 SDK 트랜잭션 및 계정별 분리 확인한다. 운영 Firebase 및 사용자 UI, AF 전달, 자동 백업 이력은 아직 연결하지 않는다.

## 직전 리비전 원자적 보존 후보

동일 UID의 `users/{uid}/afSettings/previous` 고정 문서 1개만 보존한다. 실제 변경이 있는 profile 업데이트 트랜잭션에서 이전 profile 원본과 새 profile을 함께 기록하며 no-op은 이력을 바꾸지 않는다. emulator 후보 규칙은 정확한 이전 원본 및 동일 원자적 profile 갱신을 양쪽에서 검사한다. 독립 이력 쓰기, 다른 UID, 목록, 삭제는 거절한다. readPrevious(expectedRevision)는 서버 head/previous/head 재조회 및 부모 revision 확인을 거친 과거 보기만 반환한다. 기존 이력 없는 데이터는 null, 불일치는 오류로 처리한다. 실제 복원은 추후 사용자 선택과 현재 revision CAS 필요. 운영 규칙, 클라우드 배포 게이트, AF 실행 권한은 변경하지 않는다. 무제한 이력이 아닌 직전 한 버전만 지원한다.
