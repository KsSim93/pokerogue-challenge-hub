# PokéRogue Challenge HUB v1.2.8

[사이트 열기](https://kssim93.github.io/pokerogue-challenge-hub/)

18타입/9세대 챌린지, 스타터 도감, 특성 역검색, 10코스트 파티 빌더. 개인 기록은 공개 저장소에 커밋하지 않습니다.

## 개인 도감 및 AF 연동

[개인 도감 및 파밍 관리](https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/draft2.html) · [별도 수동 시험 페이지](https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/manual-test-1.2.8.html)

- AF draft.2 도감 JSON 가져오기 또는 명시 수동 전송, 관측 기반 필터·파밍 추천·파티 구성.
- 브라우저 로컬 도감은 명시 저장·복원·삭제만 지원하며 기존 챌린지 기록과 별도입니다. 평문 저장이므로 공용 기기에서는 사용하지 마세요.
- 사탕·해금 이력은 탭에서 명시 추가하고 JSON으로 내보냅니다. 사탕 잔액 차이는 실제 획득량이 아닙니다.
- 예약 제안 v1/v2는 AF 지원판에 수동 파일로 가져옵니다. 참고 가격과 관측값을 구분하고 동일 계정 및 AF 현재 검증 결과를 확인한 뒤 등록하세요. 자동 시작하지 않습니다.
- 자동 도감 수신과 개인 도감 Firebase 저장은 현재 비활성입니다. 기존 챌린지 기록의 Google 동기화는 아래 설명과 같이 유지됩니다.
- 실제 Android 통합판/운영 Firebase 개인 도감은 미검증입니다. 기존 v1.2.7/1.2.8 시험 페이지와 AF 설치판을 보존합니다.

## Google 계정 동기화 (기존 챌린지 기록 최초 설정)

1. [Firebase 콘솔](https://console.firebase.google.com/)에서 프로젝트를 생성합니다. Spark 무료 요금제를 사용하고 Google Analytics는 필요하지 않으면 끕니다.
2. 프로젝트 개요의 웹 앱(</>) 추가에서 앱을 등록합니다. Firebase Hosting은 설정할 필요가 없습니다. 표시된 `firebaseConfig` 객체를 복사합니다. 프로젝트 설정 > 일반 > 내 앱에서도 다시 확인할 수 있습니다.
3. Authentication > 시작하기 > Sign-in method에서 Google 제공업체를 활성화하고 지원 이메일을 선택합니다.
4. Authentication > Settings > Authorized domains에 `kssim93.github.io`를 추가합니다. https:// 또는 경로는 제외합니다.
5. Firestore Database에서 Standard edition 데이터베이스를 프로덕션 모드로 생성합니다. Rules 탭에서 이 저장소의 [firestore.rules](firestore.rules) 전체 내용으로 교체한 뒤 게시합니다. 테스트 모드 또는 전체 공개 규칙을 사용하지 마세요.
6. 허브의 데이터 관리 > 클라우드 동기화 > 최초 연결 설정에 firebaseConfig를 붙여넣고 Firebase 연결 > Google 로그인을 누릅니다. 현재 기록이 있다면 최초 업로드를 직접 승인합니다.
7. 다른 기기에서 같은 Firebase 설정을 입력하고 같은 Google 계정으로 로그인합니다. 빈 기록이라면 클라우드에서 가져오고, 기존 기록과 충돌할 경우 보존할 쪽을 선택합니다.

웹 앱 설정은 공개용 클라이언트 구성입니다. 서비스 계정 JSON, 비밀번호, OAuth 클라이언트 비밀키는 입력하거나 공개 저장소에 저장하지 마세요. 인증과 Firestore Security Rules가 데이터 접근을 제어합니다. Firebase 프로젝트를 삭제하거나 규칙을 완화하지 마세요.

## 동기화 동작

- 챌린지 클리어 상태, 날짜, 파티, 메모, 보유 포켓몬 및 파티 빌더를 저장합니다.
- 기록 변경 후 약 1초, 네트워크 복구, 화면 복귀, 활성 탭에서 45초마다 확인합니다.
- Firestore 트랜잭션으로 마지막 동기화 데이터와 비교합니다. 두 기기의 기록이 모두 달라지면 선택 전에는 덮어쓰지 않습니다.
- 자동 다운로드 전 기존 로컬 기록을 백업합니다. 데이터 관리 화면에서 다운로드할 수 있습니다.
- 인터넷이 끊기거나 인증에 실패해도 기존 로컬 기록을 사용합니다. 도감 캐시는 기기별로 보관합니다.
- Firestore 무료 할당량은 [공식 요금 안내](https://firebase.google.com/docs/firestore/pricing)를 참고하세요.

## 참고

Firebase 프로젝트 생성 및 인증/규칙 게시 후 실제 PC/모바일 동기화 검증이 필요합니다.
게임 서버 또는 세이브 데이터에는 접근하지 않습니다.

## 개발 검증

버전별 preview 브랜치와 main push에서 Node 회귀, 격리 demo Firestore Rules, 실제 Firefox 브라우저 회귀를 실행합니다. 브라우저 시험은 합성 기록·도감 및 로컬 응답으로 진행하며 게임 서버나 운영 Firebase에는 연결하지 않습니다. main push 시험은 배포 후 검증도 수행하며, 병합 전 후보 브랜치의 최신 SHA 검증을 별도로 통과해야 합니다.
