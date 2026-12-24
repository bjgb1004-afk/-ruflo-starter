import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { useMyLottoTickets } from "./useMyLottoTickets";

// ⚠️ **시각을 정해 예약하는 알림에는 content.data를 달지 않는다.** 달면 저장이 통째로 실패한다.
// 릴리스 빌드의 코드 축소(R8)가 expo-notifications의 저장 코드(NotificationContent.writeObject)를
// 지워서, data(JSONObject)를 저장하려는 순간 "Failed to schedule the notification.
// org.json.JSONObject"가 난다. 2026-09-18 빌드부터 석 달 동안 예약 알림이 하나도 안 갔다
// (2026-12-25 확인). 개발 빌드에서는 멀쩡하다. 알림의 종류는 identifier로 구별한다
// (notificationRoute.ts의 notificationType). 즉시 보내는 알림은 저장을 안 거쳐 data를 달아도 된다.

// 로또 6/45는 1회차(2002-12-07 20:45 KST)부터 매주 토요일 같은 시각에 추첨한다.
// 회차 번호만으로 추첨 일시를 역산할 수 있어, 아직 draw_history에 없는(미래) 회차라도
// API 호출 없이 정확한 알림 시각을 계산할 수 있다.
const FIRST_DRAW_MS = Date.parse("2002-12-07T20:45:00+09:00");
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

export function estimateDrawDateTime(drawNo: number): Date {
  return new Date(FIRST_DRAW_MS + (drawNo - 1) * WEEK_MS);
}

const REMINDER_CHANNEL_ID = "draw-reminder";

async function ensureReminderChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(REMINDER_CHANNEL_ID, {
    name: "추첨일 알림",
    importance: Notifications.AndroidImportance.HIGH,
    sound: "default",
  });
}

// 보관함에 저장한 회차의 추첨 시각에 맞춰 로컬 알림을 예약한다. 이미 지난 회차(과거 회차를
// 나중에 스캔한 경우)는 예약할 필요가 없어 조용히 넘어간다.
//
// 설정 스위치는 호출하는 화면이 아니라 여기서 본다 - 부르는 자리가 여러 곳이라(스캔,
// 생성기) 호출부마다 조건을 달면 새 저장 경로를 붙일 때 조용히 빠진다.
export async function scheduleDrawReminder(drawNo: number): Promise<void> {
  if (!useNotificationSettings.getState().drawAlerts) return;

  const drawAt = estimateDrawDateTime(drawNo);
  if (drawAt.getTime() <= Date.now()) return;

  await ensureReminderChannel();
  await Notifications.scheduleNotificationAsync({
    // 회차 고유 identifier로 고정해, 같은 회차 용지를 여러 장 스캔해도(한 번에 여러 장
    // 구매) 매번 새 알림이 쌓이지 않고 마지막 예약이 이전 것을 덮어쓰게 한다 - 안 그러면
    // 추첨 시각에 동일한 알림이 스캔한 장수만큼 한꺼번에 울린다(실제로 8개 동시 발송된 사례).
    identifier: `draw-reminder-${drawNo}`,
    content: {
      title: "🎟️ 오늘은 로또 추첨일이에요!",
      body: `${drawNo}회 추첨 결과가 곧 나와요. 내 복권 보관함에서 당첨을 확인해보세요.`,
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: drawAt,
      // 안드로이드 알림채널은 trigger에 적는다. content에 적으면 예약 자체가 실패한다.
      ...(Platform.OS === "android" ? { channelId: REMINDER_CHANNEL_ID } : {}),
    },
  });
}

// ───────────────────────────────────────────────────────────────────────────
// 번호 없이도 오는 주간 추첨 알림
//
// 위 scheduleDrawReminder는 "보관함에 저장한 회차"가 있어야 예약된다. 그래서 로또 용지가
// 없는 사람(앱을 막 깐 사람 대부분)은 알림을 받을 길이 아예 없었다 - 권한을 받아놔도
// 보낼 게 없는 상태다.
//
// 왜 DATE가 아니라 WEEKLY 반복인가: DATE는 한 번 울리고 끝이라 다음 주 것을 잡으려면
// 앱을 다시 열어야 한다. 그런데 이 알림의 목적이 바로 앱을 열게 하는 것이라, 한 주만
// 놓쳐도 영영 끊긴다(스피또·명당랭킹 주간알림이 "앱 열 때마다 재예약"을 쓰는 건 문구에
// 최신 숫자를 박아야 해서다 - 이 알림은 "오늘이 추첨일"이라는 사실 자체가 내용이라
// 숫자가 없어도 성립하므로 반복을 쓸 수 있다).
//
// identifier를 회차 번호가 아닌 말로 끝낸다. cancelAllDrawReminders는 "draw-reminder-숫자"만
// 지우므로 이건 안 건드린다 - 같이 지우면 "저장한 번호 알림"과 "주간 추첨 알림"이 한 스위치에 묶여버린다 -
// 유저 눈에 둘은 다른 알림이고 설정에도 따로 있다.
const WEEKLY_REMINDER_ID = "draw-reminder-weekly";
const DRAW_WEEKDAY = 7; // 1=일 … 7=토
// 판매는 토요일 20시에 끝난다. 전에는 추첨 시각(20:45)에 울려서 살 사람에게는 이미 늦었고,
// 번호를 저장한 사람에게는 위 알림과 똑같은 말이 같은 시각에 두 번 갔다(2026-12-25에 옮김).
const DRAW_HOUR = 17;
const DRAW_MINUTE = 0;

/**
 * 매주 토요일 오후 5시, 판매 마감 전 알림을 예약한다. 설정에서 직접 켠 사람에게만 간다.
 * identifier가 고정이라 여러 번 불러도 쌓이지 않고 마지막 것이 덮어쓴다.
 *
 * 권한을 새로 요청하지 않는다 - 요청은 권한 카드와 보관함 저장 흐름이 맡는다.
 *
 * WEEKLY 트리거는 **기기 현지 시각**으로 운다. 거의 모든 사용자가 한국이라 17시가
 * 맞지만, 해외에 있으면 그쪽 17시에 울린다. 회차 번호를 문구에 안 넣은 덕에 틀린 말이
 * 되지는 않는다.
 */
export async function scheduleWeeklyDrawReminder(): Promise<void> {
  if (!useNotificationSettings.getState().weeklyDrawReminder) return;

  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  await ensureReminderChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: WEEKLY_REMINDER_ID,
    content: {
      title: "🎟️ 오늘은 로또 추첨일이에요!",
      // 회차 번호를 적지 않는다 - 반복 예약이라 예약한 순간의 숫자가 그대로 박혀서
      // 다음 주부터 틀린 회차를 말하게 된다.
      body: "판매는 저녁 8시까지, 당첨번호는 8시 45분쯤 나와요.",
      sound: true,
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
      weekday: DRAW_WEEKDAY,
      hour: DRAW_HOUR,
      minute: DRAW_MINUTE,
      // 안드로이드 알림채널은 trigger에 적는다. content에 적으면 예약 자체가 실패한다.
      ...(Platform.OS === "android" ? { channelId: REMINDER_CHANNEL_ID } : {}),
    },
  });
}

/** 설정에서 주간 추첨 알림을 끌 때. 반복 예약이라 안 지우면 영원히 운다. */
export async function cancelWeeklyDrawReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(WEEKLY_REMINDER_ID).catch(() => {});
}

// ───────────────────────────────────────────────────────────────────────────

/**
 * 예약해둔 추첨일 알림을 전부 취소한다. 설정에서 스위치를 끌 때 쓴다 - 앞으로 예약을
 * 안 하는 것만으로는 부족하다(이미 예약된 것이 추첨 시각에 그대로 울린다).
 *
 * 주간 추첨 알림(draw-reminder-weekly)은 여기서 안 지운다 - 별개 스위치이고
 * cancelWeeklyDrawReminder가 따로 맡는다.
 */
export async function cancelAllDrawReminders(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of all) {
    if (!/^draw-reminder-\d+$/.test(n.identifier)) continue;
    await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}

/**
 * 보관함에 있는 아직 추첨 전 회차의 알림을 다시 건다. 앱 시작 시 한 번 부른다.
 *
 * 저장하는 순간에만 예약하면, 그때 실패했거나 앱 업데이트로 예약이 날아간 회차는 영영 안 울린다.
 * identifier가 회차마다 고정이라 여러 번 불러도 쌓이지 않는다.
 */
export async function restoreDrawReminders(): Promise<void> {
  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  const drawNos = new Set(Object.values(useMyLottoTickets.getState().tickets).map((t) => t.drawNo));
  for (const drawNo of drawNos) await scheduleDrawReminder(drawNo);
}
