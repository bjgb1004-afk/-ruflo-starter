// 알림을 눌렀을 때 어디로 보낼지. 순수 함수로 떼어놔서 테스트가 가능하게 한다 -
// 이동 자체(useNotificationRouting)는 "화면이 준비됐는가" 같은 타이밍이 섞여 있어
// 테스트하기 나쁘다.
//
// 종류를 아는 길이 둘이다. 바로 보내는 알림과 서버 푸시는 data.type을 달고, 시각을 정해
// 예약하는 알림은 data를 달 수 없어(drawReminders.ts 맨 위) identifier가 곧 종류다.

const BY_TYPE: Record<string, string> = {
  // 추첨일 리마인더는 "오늘 결과 나와요"다. 홈이 곧 "내가 됐나?"의 답 화면이라 홈으로
  // 보낸다(2026-11-28 개편). 보관함으로 보내면 결과 요약을 한 번 더 찾아 들어가야 한다.
  "draw-reminder": "/",
  "draw-reminder-weekly": "/",
  // 당첨 알림은 "어느 장이 됐는지"를 봐야 하므로 보관함 전체 목록으로.
  "win-alert": "/mylotto",
  // 서버 결과 푸시(sendMylottoNotifications.ts). type이 없는 옛 발송분도 notificationType이
  // 이 이름으로 바꿔주므로 같은 곳에 간다.
  "draw-result": "/mylotto",
  "spitto-weekly": "/more/spitto",
  "ranking-weekly": "/ranking",
  "report-weekly": "/more/report",
  "saju-morning": "/more/saju",
};

/** 알림의 종류. data.type이 없으면 identifier로 알아내고, 둘 다 아니면 옛 서버 결과 푸시다. */
export function notificationType(data: unknown, identifier: string): string {
  const type = (data as { type?: unknown } | null | undefined)?.type;
  if (typeof type === "string") return type;
  if (/^draw-reminder-\d+$/.test(identifier)) return "draw-reminder";
  if (identifier.startsWith("saju-morning-")) return "saju-morning";
  return identifier in BY_TYPE ? identifier : "draw-result";
}

/**
 * 알림을 눌렀을 때 갈 곳을 고른다. 모르는 종류면 null - 아무 데로나 보내느니 그 자리에
 * 머무는 게 낫다.
 */
export function notificationRoute(data: unknown, identifier = ""): string | null {
  const type = notificationType(data, identifier);

  // 명당 도착 알림만 대상이 매번 달라서 경로에 판매점 id를 끼워 넣는다.
  if (type === "geofence-arrival") {
    const storeId = (data as { storeId?: unknown }).storeId;
    if (typeof storeId !== "string" || storeId === "") return null;
    return `/store/${storeId}`;
  }

  return BY_TYPE[type] ?? null;
}
