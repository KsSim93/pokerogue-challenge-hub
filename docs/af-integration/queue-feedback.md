# 같은 세션에서 예약 결과 확인하기

HUB #28의 수동 파일은 여러 관측 이력을 담는다. 이 모듈은 AF #88에서 저장한 예약 한 건에 대한 실시간 회신을 다룬다. 파일 규격은 그대로 유지한다. 현재는 격리 검증용이며 HUB 페이지와 AF 설치본에는 연결하지 않았다.

## 연결 조건

- AF가 직접 등록 시 observationId를 발급한다. fromSaved(reply, pending, live)는 저장 응답을 독립적으로 보관한 발신 정보와 대조하고 proposalId, speciesId, sessionId, deviceId, receiverId, savedAt, goalKeys, state='saved'를 고정한다. 목표 목록에는 병합된 기존 목표까지 포함한다. 같은 종을 다시 등록하면 새 관측으로 처리한다.
- 양쪽에서 channel(registration, live)을 생성한다. live는 매번 현재 연결에서 동일한 식별자와 until, consent, sameAccount를 읽는다. until은 도감 수신 연결의 만료 시각이다. 최초 제안의 5분 유효기간을 연장하지 않는다.
- sameAccount는 신뢰할 수 있는 별도 계정 확인 결과가 필요하다. 도감의 unverified 표시, 같은 브라우저, 수신 데이터 자체로 인증할 수 없다. 확인이 불가능하면 연결하지 않는다. 현재 #88의 saved 응답만으로는 이 조건을 충족하지 않는다.
- 송신 측은 관측마다 증가하는 sequence와 누적 활동 시간, active, afQueueCheck 결과를 encode에 전달한다. null이면 보내지 않는다. 수신 측은 receive로 검증한 뒤 summary를 textContent에 표시한다. 연결이 끊기면 화면을 비우고 채널을 폐기한다. 다시 연결할 때 이전 승인 상태를 재사용하지 않는다.

## 판정 기준

AF 073d77b은 통상 5초 간격으로 관측한다. 15초를 넘긴 공백은 누적하지 않는다. 직접 등록한 예약은 통계 키에 관측 ID를 포함한다. 수동 등록과 이전 버전의 통계 키는 유지한다. 이 키와 이름, 계정 정보는 전달하지 않는다. 시작부터 완료된 목표는 통계 행이 없을 수 있어 임의로 시간을 생성하지 않는다.

진행 상태는 active, paused, completed, failed 중 하나다. 충족 조건 수는 사탕 비율이나 완료 예상 시간이 아니다. 패시브와 할인 비용이 동시에 필요하면 합산 조건도 확인한다. 알기술은 완료와 별개다. 예약 완료가 실제 해금을 의미하지 않는다.

실패는 명시적인 예약 삭제, 목표 변경, 최종 런 실패가 확인된 경우에만 보낸다. 일시정지, 데이터 부재, 탭 중단, 자동 재시작은 실패 근거가 아니다. 기존 통계에 실패 사유가 없어 해당 이벤트의 실제 연결은 별도 작업이다.

## 재현

기본 검사는 node --test tests/hub-af-queue-feedback.cjs 로 실행한다. AF_FEEDBACK_SOURCE 환경 변수에 AF 073d77b의 src/pokerogue-auto-farmer.js 경로를 지정하면 파일 해시 확인 후 합성 데이터로 실제 판정·관측 함수까지 검사한다.


## 동일 세션의 표시 기록 복원

- 별도 localConsent가 있는 경우에만 checkpoint()로 마지막 회신을 직렬화한다. 저장 위치와 철회 시 삭제는 호출부가 담당한다. 이 모듈 자체는 저장소를 읽거나 쓰지 않는다.
- 초기화한 채널에서 같은 계정·기기·세션·수신자·제안·관측·종과 유효한 연결을 확인한 뒤 restore(raw)를 한 번 호출한다. 새 탭이나 세션 교체 시 이전 기록을 자동 승계하지 않는다. 이미 받은 최신 회신이 있으면 복원을 거부한다.
- 24시간 이상 지난 기록을 거부한다. 복원 기록에는 출처를 표시하며, 5분 이상 지난 비종료 기록은 새 관측 대기로 표시한다. 로컬 기록은 인증 근거가 될 수 없으며 다음 예약의 등록·실행 조건으로 사용하지 않는다.

## 브라우저 어댑터와 검증

src/hub-af-feedback-bridge.js는 userscript에서 호출하는 어댑터다. 페이지 전역에서 계정 확인 플래그를 가져오지 않는다. 현재 설치본에는 포함되지 않으며 모의 연결에서만 호출한다.

- AF 측은 저장이 확인된 예약마다 sender를 한 번 생성한다. 기존 관측 직후 observe(job, rows, afQueueStatsKey, status)를 호출한다. 같은 관측을 반복해도 시각을 새로 찍지 않는다. 명시적인 실패만 publish(job, null, null, reason)으로 전달한다. gm은 동기 get, set, remove를 제공하며 연결 해제 시 호출부가 dispose로 전송 값을 삭제한다. AF 측에 추가 타이머가 없다.
- HUB 측은 유효한 saved 응답을 받은 직후 mount에 원래 제안 정보와 검증된 연결, 문서와 창을 전달한다. 기존 queueDirectStatus 다음에 상태를 표시한다. 한 번에 한 건을 표시하며 전환 전에 기존 패널을 dispose한다. 5초 간격으로 현재 회신을 확인하고 페이지를 떠나면 패널과 타이머를 정리한다. 연결 해제 버튼에서도 dispose를 직접 호출해야 한다.
- 로컬 기록은 선택 사항이다. storage를 전달하고 localConsent가 참일 때만 저장한다. 별도의 보관 기간 관리와 전체 삭제는 호출부에서 담당한다. 최신 응답을 읽을 수 없는 경우 이전 기록을 게임 동작의 근거로 사용하지 않는다.
- AF_FEEDBACK_SOURCE에 AF 073d77b의 소스를 지정하고 node --test tests/hub-af-queue-feedback.cjs tests/hub-af-feedback-bridge.cjs 를 실행하면 AF의 목표 판정과 통계 함수에서 시작해 모의 GM에 기록된 회신까지 확인한다.
- Firefox와 Playwright가 준비된 환경에서는 node tests/browser/hub-af-feedback-firefox.cjs <HUB #31의 draft2.html 경로> 로 실행한다. 6167c5b의 HTML을 해시로 검증한 뒤 네트워크 요청을 가로채고 390×844 화면에서 탭 두 개와 모의 GM을 사용한다. 실제 계정 인증이나 Tampermonkey 권한을 검증하는 시험은 별개다.
