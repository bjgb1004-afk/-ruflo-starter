// 알림을 눌렀을 때 어디로 보낼지. 순수 함수로 떼어놔서 테스트가 가능하게 한다 -
// 이동 자체(useNotificationRouting)는 "화면이 준비됐는가" 같은 타이밍이 섞여 있어
// 테스트하기 나쁘다.
//
// 알림마다 content.data.type을 심어두는 규칙이 이미 있다(drawReminders.ts:47 등).
// 여기서는 그 type만 보고 경로를 고른다.

/** 서버 푸시(sendMylottoNotifications.ts)에는 data가 아예 없다 - 그 경우의 기본 도착지. */
const FALLBACK = "/mylotto";

const BY_TYPE: Record<string, string> = {
  // 추첨일 리마인더는 "오늘 결과 나와요"다. 홈이 곧 "내가 됐나?"의 답 화면이라 홈으로
  // 보낸다(2026-11-28 개편). 보관함으로 보내면 결과 요약을 한 번 더 찾아 들어가야 한다.
  "draw-reminder": "/",
  "draw-reminder-weekly": "/",
  // 당첨 알림은 "어느 장이 됐는지"를 봐야 하므로 보관함 전체 목록으로.
  "win-alert": "/mylotto",
  // 서버 결과 푸시(sendMylottoNotifications.ts). 아래 FALLBACK과 같은 곳이지만, 서버가
  // type을 달기 시작하면 FALLBACK 경로를 안 타므로 이름을 여기 적어둬야 한다 - 없으면
  // "모르는 type"이 되어 아무 데도 안 간다. data가 없는 옛 발송분은 계속 FALLBACK으로
  // 같은 곳에 가므로, 두 형태가 섞여 있어도 동작이 같다.
  "draw-result": "/mylotto",
  "spitto-weekly": "/more/spitto",
  "ranking-weekly": "/ranking",
  "report-weekly": "/more/report",
};

/**
 * 알림 payload의 data에서 갈 곳을 고른다. 모르는 type이면 null - 아무 데로나
 * 보내느니 그 자리에 머무는 게 낫다.
 *
 * data가 비어 있으면(= 서버 결과 푸시) 보관함으로 보낸다. 로컬 알림은 전부 type을
 * 달고 있으므로 이 기본값과 겹치지 않는다.
 */
export function notificationRoute(data: unknown): string | null {
  if (data == null || typeof data !== "object") return FALLBACK;

  const type = (data as { type?: unknown }).type;
  if (typeof type !== "string") return FALLBACK;

  // 명당 도착 알림만 대상이 매번 달라서 경로에 판매점 id를 끼워 넣는다.
  if (type === "geofence-arrival") {
    const storeId = (data as { storeId?: unknown }).storeId;
    if (typeof storeId !== "string" || storeId === "") return null;
    return `/store/${storeId}`;
  }

  return BY_TYPE[type] ?? null;
}
