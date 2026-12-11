# AF–HUB 미리보기 GM 브리지 v1 (협의안)

상태: **HUB 수신기 구현 / AF 송신기 협의 전 / 클라우드 금지**. 기존 파일 수신 성공을 토대로 실제 계정 바인딩 전에 전송 경로만 검증한다. 기존 최종 계약 초안과 별개이며 최종 클라우드 스키마로 자동 승격하지 않는다.

## 테스트 주소 및 경계
허용 URL은 정확히 https://kssim93.github.io/pokerogue-challenge-hub/preview/v1.2/ 또는 같은 경로 index.html. 쿼리와 fragment는 라우팅 검사에서 무시하되 데이터나 토큰의 전달 경로로 사용하지 않는다. HTTPS, 호스트 및 경로는 정확히 일치해야 한다. 다른 호스트·다른 경로는 제외. AF도 같은 정책을 적용해야 한다. 실제 테스트 페이지에 신규 코드가 배포된 이후에만 브리지 사용. 개발 브랜치 자체는 운영 페이지가 아니다.

AF의 동일 Tampermonkey 설치에서 게임 분기와 HUB 분기를 분리한다. 게임 분기는 실제 사용자 클릭 및 검증된 로드 상태에서 읽기 전용 캡처 후 GM 전용 임시 메일박스에 기록한다. HUB 분기는 지정 주소에서만 실행하며 게임 엔진 초기화 금지. GM 값/메타데이터를 일반 window, localStorage, URL, console에 노출하지 않는다. 브라우저/프로필 간 GM 저장소 공유를 가정하지 않는다. 별도 네트워크, Firebase, 토큰 전달 금지.

HUB 사용자가 **자동 수신 켜기** 버튼을 누르면 탭별 임시 receiverId가 생성된다. 이 ID는 라우팅/재생 방지용이며 인증 비밀이 아니다. 게임 계정 미확인이므로 현재는 메모리 미리보기만 허용한다. 동일 senderSessionId에서 반복 수신 가능; 게임 계정 변경, sender 재시작, 다른 탭 등에는 반드시 이전 pending 삭제, HUB 미리보기 지우기 및 재연결 필요. AF 측 계정 전환 검증 없이는 백그라운드 연속 수집 금지.

## 이벤트 계약
모든 이벤트는 HUB document의 CustomEvent, detail은 JSON 문자열(Firefox realm 호환 목표). 이벤트 자체는 신뢰하지 않는다.
- `pokerogue-hub:af-preview:hello:v1`: AF HUB 분기가 준비 상태 요청. payload 불필요.
- `pokerogue-hub:af-preview:ready:v1`: `{protocol:"pokerogue.af.preview.bridge",version:1,receiverId:string|null,enabled:boolean,mode:"preview-only"}`.
- `pokerogue-hub:af-preview:request:v1`: [요청 JSON Schema](bridge-preview-request.schema.json), [가상 요청](bridge-preview-request.example.json). payload는 기존 af-inventory-preview v1 JSON **문자열**. UUID v4인 requestId/snapshotId/senderSessionId/receiverId 및 양의 안전 정수 sequence. 요청 전체 UTF-8 최대 3 MiB, payload 최대 2 MiB. 동일 요청 재시도시 바이트와 ID/sequence 유지.
- `pokerogue-hub:af-preview:ack:v1`: protocol, version, receiverId, requestId, snapshotId, senderSessionId, sequence, status, cloudCommitted:false. 개인 데이터, UID, 토큰, revision 미포함.

## 상태 및 재시도
PREVIEW_APPLIED / DUPLICATE_PREVIEW: 메모리 반영 또는 최신 요청의 동일 재전송. 클라우드 성공이 아님.
NOT_ARMED / SESSION_MISMATCH / STALE / CONFLICT / VALIDATION_WARNING / VALIDATION_FAILED / APPLY_FAILED / REARM_REQUIRED: 자동 재시도 금지, 사용자가 확인한다. 잘못된 외피는 ACK 없이 무시.
첫 정상 요청의 senderSessionId를 잠금. 이전 sequence, 이전 수집 시각, 미래 5분 초과, ID 재사용, 같은 sequence의 다른 내용 거부. 카탈로그/데이터 경고가 하나라도 있으면 자동 반영하지 않는다(수동 검증은 가능). 256건 후 재연결 필요. 탭 새로고침/페이지 종료/수동 파일 가져오기/미리보기 지우기는 수신 중단. 마지막 정상 화면은 새 검증 실패로 덮어쓰지 않는다.

AF 송신기 제안: GM pending은 1개, 한 번에 1개 in-flight, 120초 TTL, ACK 5초 타임아웃, 동일 요청 최대 2회 재시도(1초/2초 지연), 상관 ID 전부 일치 확인. ACK를 기다리기 전에 리스너 등록, 타이머/리스너 정리. 두 HUB 탭에 동일 pending을 보내지 말고 명시 선택한 receiverId에만 전달. 새로고침 후 오래된 pending 자동 전송 금지. 성공/실패 후 pending 제거 또는 사용자 확인용 상태만 유지, JSON은 로그에 남기지 않음. AF 전투 타이머와 완전 분리. 현재 AF 측 구현되지 않았으므로 검증 전 자동 클라우드 쓰기 금지.

## 최종 계약으로 확장할 조건
AF가 runtime account identity, gameRevision, 실제 코스트, 폼/이로치 및 moveId를 검증한 후 별도 schema pokerogue.af.dex의 revision을 양쪽 합의한다. 클라우드 프로토콜은 profile binding, deviceId, sessionId, baseRevision, UID/epoch 및 CLOUD_COMMITTED ACK를 별도 검증해야 한다. 게임 계정 표식 미확인 시 자동 저장 금지. preview receiverId는 계정 바인딩으로 재사용하지 않는다.

## 검증 계획
수동 경로 회귀, 정상 요청, ACK 상관관계, 중복/변조/순서 역행, 세션 변경, 수신 끔/재연결, invalid payload/경고, 시간 역행, 제한 크기, 계정 전환 수동 재연결, PC/Android Firefox + Tampermonkey 실제 이벤트/GM 저장소. 가상 데이터만 공개 저장소에 포함. 
