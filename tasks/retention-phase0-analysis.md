# 리텐션 0단계 — 분석 · 설계 보고서

작성 2026-12-04 · 범위: 분석/설계만 (코드·DB·패키지·서버 무변경)
기준 커밋: 57dd105 · runtimeVersion "5" · versionCode 4

---

## 요약 (먼저 읽을 것)

1. **신규 사용자는 알림 권한 요청을 볼 일이 거의 없다.** 권한을 묻는 길이 두 개뿐인데 둘 다
   "로또 용지가 있거나 지도를 쓰는 사람"에게만 열린다.
2. **알림을 눌러도 아무 데로도 안 간다.** 리스너가 0건이고, 서버 푸시에는 `data`가 아예 없다.
3. **저장 경로 6개 중 2개는 알림을 하나도 안 건다.** 그런데 화면은 "추첨 후 자동으로 확인해
   드려요"라고 말한다. 말과 동작이 다르다. (사양서에 없던 신규 발견)
4. 화면 방문 계측은 **이미 전부 돌고 있다.** 사양서 3-1의 "명당 지도 방문"은 추가 작업 없음.
5. 2-3장 권장안은 **(다) 조합**. 단 전제조건이 하나 붙는다(아래 2-3).

---

## 1. 알림 권한 · 알림 동선 조사

### 1-1. 권한을 **요청**하는 곳 (2곳 — 사양서 확인됨)

| 위치 | 언제 뜨나 |
|---|---|
| `src/features/mylotto/pushSubscription.ts:65-71` | 보관함에 번호를 저장할 때 (`registerResultPushSubscription` 내부) |
| `src/features/geofencing/notifications.ts:29-35` ← `useGeofencing.ts:114` | 설정에서 명당알림 토글을 켤 때 |

`pushSubscription.ts:63`에 선행 조건이 하나 더 있다 — 앱 설정 `drawAlerts`가 꺼져 있으면
**권한 자체를 묻지 않는다.** 의도된 설계다(끈 사람에게 OS 창을 띄우지 않음).

### 1-2. 권한을 **묻지 않고** "있을 때만" 동작하는 곳

- `spitto/weeklyReminder.ts:41-42`
- `stores/rankingWeeklyReminder.ts:41-42`
- `mylotto/winNotification.ts:37-38`
- `mylotto/drawReminders.ts` — **권한 확인 자체가 없다.** `scheduleNotificationAsync`를 바로
  부른다. 실제로는 `scan.tsx:201`에서 리마인더를 먼저 예약하고 `:202`에서 권한을 묻기 때문에,
  권한을 거부하면 **예약은 남고 표시만 안 되는** 유령 예약이 생긴다. 기능상 피해는 없지만
  `cancelAllDrawReminders`로만 정리된다.

### 1-3. 첫 실행 사용자가 권한 요청을 받는 조건 — **핵심 문제**

신규 사용자가 권한 팝업을 보려면 둘 중 하나를 해야 한다.

1. 추첨 전 로또 용지를 QR로 찍어 저장하거나, 생성기에서 번호를 만들어 저장
2. 설정 → 명당알림 토글 ON

홈의 빈 보관함 자리에는 `"QR을 찍으면 여기에 쌓여요"` 한 줄뿐이다
(`app/(app)/index.tsx:180-183`). **용지가 없는 사람에게 다음 행동이 없다.**
번호 생성기는 헤더 `더보기`(`app/(app)/_layout.tsx:12-20`) → 목록 6번째
(`app/(app)/more/index.tsx:28`)에 있다. 홈에서 두 번 눌러야 닿는다.

### 1-4. 저장 경로별 알림 등록 — **불일치 발견 (사양서에 없던 항목)**

| 저장 경로 | 로컬 추첨 리마인더 | 서버 결과 푸시 |
|---|---|---|
| `app/scan.tsx:192-207` 추첨 전 용지 스캔 | ✅ `scheduleDrawReminder` | ✅ |
| `app/scan.tsx:165-191` 추첨 후 용지 스캔 | — (지난 회차라 정상) | 금액 미집계분만 ✅ |
| `app/(app)/more/generator.tsx:193-210` 천재들의 한수 | ❌ | ✅ |
| `app/(app)/more/generator.tsx:506-523` 수학 분석 | ❌ | ✅ |
| `app/replay.tsx:67-75` 놓친 당첨금 | ❌ | ❌ |
| `app/ticket-entry.tsx:44-50` 번호 직접 입력 | ❌ | ❌ |

- `replay.tsx:72`와 `ticket-entry.tsx:46`은 알럿에 **"추첨 후 자동으로 확인해 드려요"**라고
  쓴다. 실제로는 `useAutoCheckTickets`가 **앱을 열었을 때만** 돌기 때문에 알림은 한 통도
  안 간다. 앱을 안 열면 영영 모른다.
- 생성기 경로는 서버 푸시만 걸고 **추첨 당일 "오늘 추첨일" 로컬 알림은 안 건다.**
  → 2-3장의 (나)안이 생각만큼 효과가 없는 직접적 이유다(아래 참조).

### 1-5. 서버 푸시 발송 대상 · 토큰

- 대상은 `mylotto_push_subscriptions` 표에 줄이 있는 기기뿐
  (`scripts/ingest/sendMylottoNotifications.ts:72-82`). **번호를 저장한 적 없으면 대상이
  아니다** — 2-3장의 전제가 코드로 확인됐다.
- 로그인 없는 익명 구조. `push_token` 하나가 식별자.
  표는 select 정책이 없어 insert만 가능(`pushSubscription.ts:87-100`).
- 토큰 갱신: `migrate_push_token` RPC로 옛 줄을 새 주소로 이관(`:31-45`).
- 해지: `unsubscribe_push_token` RPC(`:135-144`).

### 1-6. 알림 클릭 — **처리 코드 0건** (사양서 확인됨)

`addNotificationResponseReceivedListener` / `getLastNotificationResponseAsync` /
`useLastNotificationResponse` — 앱 전체 grep 결과 **호출 0건**.
세 API 모두 설치된 `expo-notifications@0.32.17`에 존재한다(확인함:
`node_modules/expo-notifications/build/NotificationsEmitter.d.ts:64,75`,
`build/index.d.ts:25`). 즉 **라이브러리는 되는데 안 쓰고 있다.**

**payload에 이동 정보가 있는가:**

| 알림 | `data` 내용 | 출처 |
|---|---|---|
| 추첨일 리마인더 | `{ type: "draw-reminder", drawNo }` | `drawReminders.ts:47` |
| 스피또 주간 | `{ type: "spitto-weekly" }` | `weeklyReminder.ts:62` |
| 명당랭킹 주간 | `{ type: "ranking-weekly" }` | `rankingWeeklyReminder.ts:67` |
| 당첨 즉시 알림 | `{ type: "win-alert" }` | `winNotification.ts:46` |
| 명당 도착(지오펜스) | **없음** | `geofencing/notifications.ts:38-44` |
| **서버 결과 푸시** | **없음** | `sendMylottoNotifications.ts:39-44, 143` |

서버 푸시는 `{ to, sound, title, body }` 네 개가 전부다. 여기서 두 가지가 더 따라 나온다.

1. 누르면 분기할 단서가 0이다.
2. **`channelId`가 없어서 Android 기본 채널로 간다.** `pushSubscription.ts:12-19`가 만들어둔
   `draw-result` 채널이 실제로는 안 쓰인다 → OS 알림 설정에서 "당첨 결과 알림"만 따로 끄는 게
   동작하지 않는다. (별개 버그. 서버 payload 변경 승인 시 같이 고칠 것)

### 1-7. 앱 설정은 켜져 있는데 OS 권한이 없는 구간

설정 화면(`app/(app)/more/settings.tsx:193-242`)은 스위치 3개를 보여주지만 **OS 권한 상태를
전혀 읽지 않는다.** 권한이 없으면 스위치가 전부 켜져 있어도 아무것도 안 온다 —
"켜 놨는데 안 와요"가 생기는 자리다. 시스템 설정으로 보내는 링크도 없다
(`Linking` 사용처는 `updateGate.ts`, `openDirections.ts`, `openNearbySearch.ts` 뿐).

---

## 2. 알림 권한 진입 UX 설계

### 2-1. 카드 위치와 노출 조건

- **위치**: `app/(app)/index.tsx:180-183`의 `styles.vaultEmpty` 자리
  (`previewGroups.length === 0`일 때). 용지가 없다는 바로 그 지점.
- **노출 조건**: OS 알림 권한 없음 **AND** 사용자가 카드를 닫은 적 없음.
- 이미 허용한 사용자에게는 표시하지 않는다.
- **거절 후**: 영구 숨김. 설정 화면 알림 섹션에 "알림이 꺼져 있어요 · 다시 켜기" 줄을 둬서
  되살릴 수 있게 한다(1-7의 문제도 같이 해결된다).

**상태 저장 방식 — 주의할 점이 하나 있다.**
`useNotificationSettings.ts:5-9` 주석이 *"새 항목을 더할 때도 기본 true를 지킬 것"*이라고
못박아 뒀다(저장된 설정에 없는 키는 초기값으로 떨어지므로 기존 유저 보호). 그래서
`dismissed: false` 같은 부정형 플래그를 그 store에 넣으면 그 규칙과 싸운다.
→ **긍정형 이름으로 넣는다: `showPermissionCard: boolean` (기본 `true`)**. 규칙과 충돌 없고
파일을 새로 만들 필요도 없다.

### 2-2. 카드 문구와 동작

- 제목: `이번 주 로또 결과 놓치지 마세요`
- 내용: `당첨번호가 발표되면 알려드립니다.`
- 버튼: `추첨 결과 알림 받기`

동작 순서:
1. 버튼을 **누른 경우에만** `Notifications.requestPermissionsAsync()`
2. granted → 2-3에서 정한 알림을 즉시 예약
3. denied → `showPermissionCard = false`로 카드만 접는다. OS 팝업을 다시 강제하지 않는다
4. 설정 화면에서 되살릴 수 있게 안내
5. OS 권한과 앱 내부 스위치(`drawAlerts` 등)는 계속 별도로 관리

### 2-3. 카드로 켠 알림이 실제로 보낼 내용 — **(가)(나)(다) 비교**

#### (가) 번호 없이도 매주 추첨 시각에 울리는 회차 단위 알림

- **구현**: `drawReminders.ts`에 번호 비의존 리마인더를 추가.
  회차는 `upcomingDrawNo()`(`src/features/generator/geniusGenerator.ts:73`),
  시각은 `estimateDrawDateTime()`(`drawReminders.ts:11`)로 계산 — **둘 다 이미 있다.**
- **기존 로직 영향 (주의 2건)**
  1. `cancelAllDrawReminders()`는 `data.type === "draw-reminder"`로 골라 지운다
     (`drawReminders.ts:68`). 같은 type을 쓰면 설정에서 추첨알림을 끌 때 같이 지워진다
     (원하는 동작). 다른 type을 쓰면 **별도 취소 경로를 반드시 같이 만들어야 한다** — 안 하면
     "껐는데 또 온다"가 된다.
  2. 기존 리마인더는 `DATE` 트리거라 **1회성**이다. 스피또/랭킹 주간 알림은 "앱 열 때마다
     재예약"(`app/_layout.tsx:109-110`)으로 이 문제를 피한다. 그런데 **리텐션 목적에는 이게
     순환 논리다** — 앱을 열어야 다음 알림이 잡히는데, 알림은 앱을 열게 하려고 보내는 것이다.
     한 주 놓치면 영영 끊긴다.
     → **`WEEKLY` 반복 트리거를 쓴다.** 주간 알림들이 반복을 안 쓴 이유는 "문구에 최신 숫자를
     박아야 해서"인데(`weeklyReminder.ts:13-15`), 이 알림은 **"오늘이 추첨일"이라는 사실
     자체가 내용**이라 숫자가 없어도 성립한다. 회차 번호를 문구에서 빼면 반복이 쓸 수 있다.
- **스팸 위험**: 주 1회(토 20:45)라 그 자체는 낮다. 다만 **권한을 주는 순간 스피또(금)·
  명당랭킹(일) 예약도 같이 살아난다** — 둘 다 "권한 있으면 자동"이기 때문이다
  (`weeklyReminder.ts:41`, `rankingWeeklyReminder.ts:41`). 즉 신규 사용자가 카드 버튼 하나를
  눌렀을 뿐인데 **주 2~3회**가 된다(랭킹은 즐겨찾기가 있어야 하므로 신규는 보통 주 2회).
  → **설계에 반드시 반영할 부수효과.** 권장: 카드 문구 밑에 "다른 알림은 설정에서 끌 수
  있어요" 한 줄을 두거나, 카드로 들어온 사용자는 첫 2주간 추첨 알림만 가게 한다.
- **효과**: 번호가 없어도 "이번 주 당첨번호"는 궁금하다. 홈이 결과 요약 화면이라
  (`app/(app)/index.tsx` hero) 열면 바로 답이 있다. **지금 홈 구조와 가장 잘 맞는다.**

#### (나) 알림 허용 직후 번호 생성기로 연결

- **구현**: 카드 버튼 → 권한 요청 → granted면 `router.push("/more/generator")`. 한 줄.
- **문제 1**: 생성기에서 **저장까지 해야** 비로소 알림 대상이 된다
  (`pushSubscription.ts`가 insert하는 줄이 있어야 서버 배치가 보낸다).
  저장까지 안 가면 **권한만 받고 0통** — 사양서가 경계한 바로 그 상태가 그대로 재현된다.
- **문제 2**: 생성기 저장 경로는 로컬 리마인더를 안 건다(1-4 표). 저장해도 추첨 **당일**
  알림은 없고 추첨 **후** 결과 푸시만 간다. → "토요일 저녁에 앱을 연다"는 행동이 안 생긴다.
- **효과**: 저장까지 간 사람에게는 (가)보다 강하다(내 번호 결과라 개인적). 하지만 깔때기가
  하나 더 붙는다.

#### (다) 조합 — **권장**

권한 허용 → (가)의 회차 알림을 **즉시 예약(보장)** → 그 자리에서 "번호도 만들어볼까요?"를
2차 유도로 제시.

- 권한만 받고 0통이 되는 경우가 **구조적으로 불가능**해진다.
- (나)의 추가 깔때기가 필수에서 선택으로 바뀐다.
- 구현 증분은 (가) + `router.push` 한 줄이라 (가)와 거의 같다.

**권장안: (다). 단 전제조건 1개** — 1-4의 불일치를 같이 고쳐야 한다. 특히
`generator.tsx`의 두 저장 경로에 `scheduleDrawReminder(drawNo)`를 붙이지 않으면 (다)의 (나)
부분이 의미를 못 가진다. `replay.tsx`·`ticket-entry.tsx`는 알럿 문구와 동작이 어긋나 있어
별개로도 고쳐야 한다.

### 2-4. 알림 클릭 처리

**앱 단독으로 지금 가능한 범위** (서버 승인 불필요):

`app/_layout.tsx`에 `useLastNotificationResponse()` 하나를 붙여 `data.type`으로 분기한다.
로컬 알림 4종은 이미 type이 있다.

| `data.type` | 이동 대상 | 근거 |
|---|---|---|
| `draw-reminder` | `/` (홈) | 홈이 "내가 됐나?"의 답이다 (2026-11-28 개편 의도) |
| `win-alert` | `/mylotto` | 어느 장이 됐는지 봐야 한다 |
| `spitto-weekly` | `/more/spitto` | |
| `ranking-weekly` | `/ranking` | |
| **없음(= 서버 결과 푸시)** | `/mylotto` | 기본값. 로컬 알림은 전부 type이 있어 안 겹친다 |

지오펜스 알림은 `data`가 없다(`geofencing/notifications.ts:38-44`) → `{ type:
"geofence-arrival", storeId }`를 추가하고 `/store/[id]`로 보낸다. **앱 코드만 고치면 된다.**

**서버 변경이 필요한 범위** (별도 승인 대상):

`sendMylottoNotifications.ts:143`의 메시지에 `data: { type: "draw-result", drawNo }`와
`channelId: "draw-result"`를 추가. 그러면 ①결과 푸시를 눌렀을 때 그 회차로 정확히 보낼 수
있고 ②1-6에서 적은 채널 미적용 버그가 같이 해결된다. **지금은 하지 않는다.**

**구현 시 함정 2개** (설계에 적어둘 것):

1. `useLastNotificationResponse`는 **콜드스타트 응답도 돌려준다.** expo-router가 마운트되기
   전에 `router.push`를 부르면 조용히 무시된다 → `rootNavigationState?.key` 준비를 기다리거나
   `useEffect` 안에서 처리해야 한다.
2. 같은 응답으로 **두 번 이동하지 않게** 처리한 응답의 `identifier`를 기억해야 한다
   (훅이 같은 값을 계속 돌려주므로 리렌더마다 push가 또 걸린다).

---

## 3. 사용자 행동 이벤트 계측

### 3-1. 새로 구현할 필요가 없는 것 — **사양서보다 한 줄 더 지워진다**

| 항목 | 상태 |
|---|---|
| `first_open` | Firebase 자동 수집 |
| `app_open` | `app/_layout.tsx:105`에서 호출 중 |
| D1/D7/D30, DAU, WAU | Firebase 콘솔 자동 |
| **명당 지도 방문** | **이미 잡힌다 — 추가 작업 없음.** `logScreenView(pathname)`가 `app/_layout.tsx:114-117`에서 **경로가 바뀔 때마다** 호출된다. `/map`, `/more/generator`, `/mylotto`, `/ranking` 등 모든 화면이 포함된다 |

참고: `screen_name`에 `/more/generator` 같은 슬래시 경로가 그대로 들어간다. Firebase가
받기는 하지만 보고서에서 읽기 불편하다. **바꾸지 않기를 권한다** — 바꾸면 이미 쌓인 데이터와
끊긴다.

### 3-2. 새로 심을 이벤트 (10개)

사양서 목록을 11개로 세면 한 개 초과한다 → `..._granted`/`..._denied`를 하나로 합쳤다.

| 이벤트 | 심을 위치 | 파라미터 | 중복 방지 |
|---|---|---|---|
| `number_generate` | `generator.tsx` 생성 핸들러 (`recordGeneratedTickets` 부르는 자리) | `source`(genius:…/math:…/band), `game_count` | 생성 1회당 1건 |
| `number_save` | **`useMyLottoTickets.addTickets` 한 곳** (`src/features/mylotto/useMyLottoTickets.ts:71`) | `source`, `count` | `added.length > 0`일 때만 |
| `ticket_scan_success` | `app/scan.tsx` `saveResult` 진입 | `status`(ok/pending), `game_count` | `RESCAN_LOCK_MS` 락이 이미 있다 |
| `notification_permission` | 카드 핸들러 + `pushSubscription.ts:67` + `geofencing/notifications.ts:33` | `result`(granted/denied), `source`(card/save/geofence) | 요청 1회당 1건 |
| `notification_click` | 2-4의 새 리스너 | `type` | 응답 `identifier` 기억 |
| `result_check` | `useAutoCheckTickets` 대조 완료 | `checked_count`, `win_count` | `isCheckingRef`가 이미 막는다 |
| `backtest_run` | `app/replay.tsx` `start` | `span` | — |
| `notification_card_shown` | 홈 카드 마운트 | — | 세션 1회 |
| `notification_card_click` | 홈 카드 버튼 | — | — |
| `session_draw` | `app/_layout.tsx` 앱 시작 | `draw_no`(= `upcomingDrawNo()`) | 세션 1회 |

**`number_save`는 호출부 4곳이 아니라 `addTickets` 안에 한 번만 넣는다.** 호출부마다 달면
새 저장 경로가 생길 때 조용히 빠진다 — 이 저장소가 `pushSubscription.ts:60-63`과
`drawReminders.ts:29-30` 주석에서 이미 같은 이유로 세워둔 규칙이다. 1-4의 불일치가 바로
그 규칙을 어긴 결과다.

**사양서 3-2의 마지막 항목은 수정이 필요하다.** `logAppOpen()`은 Firebase **표준** `app_open`
이벤트라 임의 파라미터를 붙여도 표준 보고서에 안 나온다. "다음 추첨 회차 재방문"은 위 표처럼
**별도 커스텀 이벤트(`session_draw`)**로 심어야 한다.

**구현 위치**: `src/lib/analytics.ts`에 `logEvent(name, params)` 하나 추가.
기존 lazy require 패턴(같은 파일 1-17행)을 그대로 따른다 — 구버전 껍데기 보호 규칙.

### 3-3. 개인정보

- 로또 번호를 Firebase 이벤트에 싣지 않는다. (서버 집계용 `generated_tickets`에는 이미 번호가
  올라가지만 **식별자가 전혀 없다** — `recordGeneratedTickets.ts:10-11`. 이 경계를 유지한다.)
- 별도 사용자 식별자를 만들지 않는다. Firebase 익명 앱 인스턴스 ID만 쓴다.
- **Play 데이터 보안 선언은 코드로 확인 불가 — Play Console에서 봐야 한다.** 새 이벤트는 모두
  "앱 활동" 범주 안이라 추가 선언이 필요 없을 가능성이 높지만, AD_ID 선언은 versionCode 3
  제출 때 이미 했으므로 그 상태를 함께 확인할 것.

---

## 4. 설치 대비 첫 실행 수 차이 — 판별

기존 수치: 기기 획득 63, 처음 실행 39 (최근 28일).
**이 차이를 이탈로 단정하지 않는다.** 코드만으로는 판별할 수 없다.

### 판별 순서

1. 동일 기간 **Firebase `first_open` 수**와 Play 콘솔 "처음 실행" 수를 대조
   - Firebase가 63에 가깝다 → 집계 차이. **이 항목 종료.**
   - Firebase도 39 근처다 → 실제 이탈. 3번으로.
2. (차이가 집계 방식이면 여기서 끝)
3. 실제 이탈인 경우에만 조사 — 코드에서 미리 확인한 후보:

| 후보 | 코드 근거 | 위험도 |
|---|---|---|
| **UpdateGate 오발동** | `src/features/appUpdate/updateGate.ts:28-34`. `app_update_gates`에 **현재 런타임 표식 `"5"`** 줄이 들어 있으면 **신규 설치자가 앱을 열자마자 "스토어에서 업데이트" 전체화면을 본다.** 첫 실행은 잡히고 바로 이탈한다 | **높음 · 지금 당장 확인할 것** |
| OTA 즉시 리로드 | `app/_layout.tsx:123-135`. 첫 실행에 업데이트가 있으면 다운로드 후 `reloadAsync()` — 체감 시작 시간이 그만큼 길어진다 | 중 |
| 시작 시 네트워크 | Sentry init, auth init, supabase, `trigger-draw-sync`(토 20시 이후만) | 낮~중 |
| 폰트 대기 빈 화면 | `app/_layout.tsx:191-193`. 번들 동봉 폰트라 네트워크 없음 | 낮음 |

**지금 바로 할 수 있는 확인** (읽기 전용 쿼리 한 줄):

```sql
select * from public.app_update_gates;
```

여기에 `runtime_version = '5'`가 있으면 즉시 지워야 한다. 지금 유저가 쓰는 **구버전** 표식에만
줄이 있어야 정상이다.

### 번호 생성기 위치가 첫 사용에 주는 영향

홈 → 헤더 `더보기`(`app/(app)/_layout.tsx:12-20`) → 목록 6번째
(`app/(app)/more/index.tsx:28`). **두 번 눌러야 닿고, 홈에 직접 가는 길이 없다.**
용지가 없는 신규 사용자에게 유일하게 남은 "할 일"이 가장 깊은 곳에 있다.
2-1의 카드가 이 자리를 메우는 설계이기도 하다.

---

## 5. 지표 설계

Firebase 콘솔 기본 리포트 + 커스텀 이벤트 퍼널. 별도 대시보드·서버 없음.

| 지표 | 측정 방법 |
|---|---|
| 첫 실행 전환율 | 4장 판별 결과에 따름 |
| D1/D7/D30, DAU, WAU | Firebase 자동 |
| 번호 생성률 · 저장률 | `number_generate` → `number_save` 퍼널 |
| 알림 권한 허용률 | `notification_card_shown` → `notification_card_click` → `notification_permission(result=granted)` |
| 알림 클릭률 | `notification_click` (2-4 구현 후) |
| 다음 추첨 회차 재방문율 | `session_draw`의 `draw_no` 분포 |

**표본 주의**: 월 신규 설치가 수십 명이다. 모든 지표에 n을 병기하고, 개선 전후 비교는
**방향 확인 수준**으로만 읽는다. 한두 명이 비율을 몇 %p씩 움직인다. 유의성을 말하지 않는다.

---

## 6. 수정 대상 파일 요약 (승인 후 착수)

| # | 파일 | 변경 | 기존 기능 영향 | 위험 |
|---|---|---|---|---|
| 1 | `app/_layout.tsx` | 알림 응답 리스너 추가 | 없음(신규) | 콜드스타트 타이밍·중복 이동 (2-4 함정) |
| 2 | `src/features/geofencing/notifications.ts` | `data: { type, storeId }` 추가 | 없음 | 없음 |
| 3 | `app/(app)/index.tsx` | 빈 보관함 자리에 권한 카드 | 빈 상태 UI 교체 | 이미 권한 있는 사용자에게 안 뜨는지 |
| 4 | `src/features/notifications/useNotificationSettings.ts` | `showPermissionCard: true` 추가 | 없음(기본 true 규칙 준수) | 없음 |
| 5 | `src/features/mylotto/drawReminders.ts` | 번호 비의존 WEEKLY 리마인더 | `cancelAllDrawReminders` 범위와 맞물림 | **"껐는데 또 온다" 재발 — 취소 경로 필수** |
| 6 | `app/(app)/more/generator.tsx` ×2 | `scheduleDrawReminder` 추가 | 저장 동작 변경 없음 | 같은 회차 중복 예약은 identifier가 막는다 |
| 7 | `app/replay.tsx`, `app/ticket-entry.tsx` | 리마인더+푸시 등록 추가 | 알럿 문구가 비로소 사실이 됨 | `purchased` 값 주의(생성 번호는 `false`) |
| 8 | `src/lib/analytics.ts` | `logEvent` 추가 | 없음 | lazy require 패턴 유지 필수 |
| 9 | `src/features/mylotto/useMyLottoTickets.ts` | `number_save` 1곳 | 없음 | — |
| 10 | `app/(app)/more/settings.tsx` | OS 권한 상태 + 시스템 설정 링크 | 스위치 동작 불변 | — |
| — | `scripts/ingest/sendMylottoNotifications.ts` | `data`+`channelId` | — | **별도 승인 전까지 보류** |

**전부 JS다. 새 네이티브 모듈이 없으므로 OTA로 나갈 수 있고 `runtimeVersion`을 올릴 필요가
없다.** (`expo-notifications`는 이미 들어 있다.)

### 테스트 방법

- `npm run typecheck`
- 기존 테스트가 깨지는지: `useNotificationSettings.test.ts`, `winNotification.test.ts`,
  `updateGate.test.ts`, `geniusGenerator.test.ts`
- 신규 단위 테스트: 알림 type → 경로 매핑을 순수 함수로 분리해서 테스트
- 실기기: ①권한 없는 상태로 홈 진입 → 카드 노출 ②버튼 → OS 팝업 → 허용 → 예약 확인
  (`getAllScheduledNotificationsAsync`) ③거절 → 카드 사라짐, 재진입해도 안 뜸
  ④각 알림 눌러서 이동 확인 ⑤설정에서 추첨알림 OFF → 예약 0건 확인

---

## 7. TOP 3

판단 기준: 기존 시스템을 얼마나 효과적으로 **활성화**해 실제 재방문으로 연결하는가.

### 1위 — 알림 클릭 처리 (2-4, 수정 #1·#2)

이미 보내고 있는 알림 전부에 적용된다. **새로 만드는 게 아니라, 만들어 놓고 안 쓰던 것을
연결하는 일이다.** 코드량은 가장 작고(리스너 하나 + 매핑 테이블) 영향 범위는 가장 넓다.
지금은 알림을 눌러도 홈만 열려서, 당첨 알림을 받고도 어느 장이 됐는지 찾아 들어가야 한다 —
그 한 번의 마찰이 "알림 → 재방문"을 끊는다. 서버 변경 없이 앱 단독으로 된다.

### 2위 — 저장 경로 불일치 수정 (1-4, 수정 #6·#7)

`replay`와 `ticket-entry`는 **"추첨 후 자동으로 확인해 드려요"라고 써 놓고 알림을 한 통도
안 보낸다.** 사용자를 속이는 상태이고, 동시에 이미 번호를 저장할 의향까지 보인 가장 적극적인
사용자를 놓치고 있다. 새 기능이 아니라 이미 있는 두 시스템을 빠진 자리에 연결하는 것이라
비용이 거의 없다. 2-3장 (다)안의 전제조건이기도 하다.

### 3위 — 권한 카드 + 번호 없는 회차 알림 (2-1~2-3 (다)안, 수정 #3·#4·#5)

가장 큰 구멍(용지 없는 신규 사용자에게 다음 행동이 없음)을 메운다. 다만 1·2위보다 뒤에
두는 이유는 ①구현 위험이 가장 크고(WEEKLY 트리거 + 취소 경로를 잘못 만들면 "껐는데 또 온다"가
재발한다 — 이 저장소가 이미 겪은 사고) ②권한을 받아도 **알림을 눌렀을 때 갈 곳이 없으면**
1위를 안 한 상태에서는 효과가 반감되기 때문이다. 순서상 1위 다음에 와야 한다.

**TOP 3 밖이지만 지금 즉시 확인할 것**: 4장의 `app_update_gates` 조회.
`runtime_version = '5'` 줄이 있으면 신규 설치자가 전부 막혀 있는 것이고, 그 경우 위
세 가지보다 압도적으로 우선한다.

---

## 8. 사용자 확인이 필요한 사항

1. **2-3장 방식 선택**: (가) / (나) / **(다) ← 권장**
2. `app_update_gates` 조회 결과 (4장) — 지금 확인 가능
3. Firebase 콘솔 `first_open` 수치 (4장 판별 1단계)
4. 서버 푸시 payload 변경(`data` + `channelId`) 승인 여부 — 승인 전까지 앱 단독 기본값으로 간다
5. 권한 허용 시 스피또·랭킹 알림이 같이 켜지는 부수효과(2-3)를 어떻게 다룰지
