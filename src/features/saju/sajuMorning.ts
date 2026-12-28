import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { logEvent } from "@/lib/analytics";
import type { Chart } from "./engine/chart";
import { dayFortune, headlineReason, type DayFortune } from "./engine/daily";
import { chartOf } from "./sajuNumbers";
import { useBirthProfile } from "./useBirthProfile";

// 아침 사주 알림. 켠 사람에게만 월~금 아침, 고른 시각(한국 시각)에 그날 사주 한 줄을 보낸다.
//
// - 전부 폰 안에서 계산하고 예약한다. 생일은 서버로 가지 않는다(useBirthProfile.ts).
// - 날마다 문구가 달라 반복 예약을 못 쓴다. 2주치를 하루씩 걸고 앱을 열 때마다 다시 건다.
//   2주 동안 한 번도 안 연 사람에게는 저절로 멈춘다 - 의도한 것이다.
// - 주말은 뺀다. 토요일은 추첨, 일요일은 명당 랭킹 알림이 이미 간다.
// - 번호는 알림에 적지 않는다. 눌러서 들어온 화면에 사주 풀이와 함께 있다(2026-12-28 유저 결정).
// - data를 달지 않는다. 달면 예약 저장이 실패한다(drawReminders.ts 맨 위). 종류는 identifier로 안다.

/** 고를 수 있는 시각. "아침 알림"이라 오전만 둔다. */
export const MORNING_HOURS = [5, 6, 7, 8, 9, 10, 11] as const;

const ID_PREFIX = "saju-morning-";
const CHANNEL_ID = "saju-morning";
const WINDOW_DAYS = 14;
const DAY_MS = 86_400_000;
const KST_MS = 9 * 60 * 60 * 1000;

export interface DayReading {
  fortune: DayFortune;
  /** 그날의 한 줄. 알림과 화면이 같은 글을 쓴다. */
  line: string;
  /** 한 줄에 안 쓴 것 중 가장 센 좋은 점과 조심할 점. */
  good: string | null;
  caution: string | null;
}

const fortuneOf = (chart: Chart, dateKey: string): DayFortune => {
  const [year, month, day] = dateKey.split("-").map(Number);
  return dayFortune(chart, { year, month, day });
};

export function dayReading(chart: Chart, dateKey: string): DayReading {
  const fortune = fortuneOf(chart, dateKey);
  const yesterday = new Date(Date.parse(`${dateKey}T00:00:00Z`) - DAY_MS).toISOString().slice(0, 10);
  const yesterdayLine = headlineReason(fortuneOf(chart, yesterday))?.hint;

  // 같은 기운이 이틀 이어지면 대표 문구도 똑같다. 어제와 같은 알림은 고장으로 보이므로
  // 다음 근거를 쓴다. 같은 쪽(좋은 점/조심할 점)을 먼저 찾고, 없으면 나머지에서 고른다.
  const head = headlineReason(fortune);
  const hinted = fortune.reasons.filter((r) => r.hint);
  const pool = [
    ...(head ? [head] : []),
    ...hinted.filter((r) => r.polarity === head?.polarity),
    ...hinted,
  ];
  const line = (pool.find((r) => r.hint !== yesterdayLine) ?? pool[0])?.hint ?? "";

  const other = (polarity: "긍정" | "부정") =>
    fortune.reasons.find((r) => r.polarity === polarity && r.hint && r.hint !== line)?.hint ?? null;
  return { fortune, line, good: other("긍정"), caution: other("부정") };
}

export interface MorningNotice {
  dateKey: string;
  at: Date;
  title: string;
  body: string;
}

/** 지금부터 2주 안의 월~금 `hour`시 알림들. */
export function morningNotices(chart: Chart, now: Date, hour = 8): MorningNotice[] {
  const out: MorningNotice[] = [];
  for (let i = 0; i < WINDOW_DAYS; i += 1) {
    const dateKey = new Date(now.getTime() + KST_MS + i * DAY_MS).toISOString().slice(0, 10);
    const weekday = new Date(`${dateKey}T00:00:00Z`).getUTCDay();
    const at = new Date(`${dateKey}T${String(hour).padStart(2, "0")}:00:00+09:00`);
    if (weekday === 0 || weekday === 6 || at <= now) continue;
    const { fortune, line } = dayReading(chart, dateKey);
    out.push({ dateKey, at, title: `🔮 오늘 내 사주 ${fortune.score}점`, body: line });
  }
  return out;
}

export async function cancelSajuMorning(): Promise<void> {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  for (const n of all) {
    if (n.identifier.startsWith(ID_PREFIX)) await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
}

/** 지금 생일로 2주치를 다시 건다. 꺼져 있거나 생일·권한이 없으면 아무 일도 안 한다. */
export async function scheduleSajuMorning(): Promise<void> {
  const { birth } = useBirthProfile.getState();
  const { sajuMorning, sajuMorningHour: hour } = useNotificationSettings.getState();
  if (!sajuMorning || !birth) return;

  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: "아침 사주 알림",
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: "default",
    });
  }
  // identifier가 날짜라 같은 날 것은 덮어쓴다. 생일을 고쳐도 옛 사주가 남지 않는다.
  for (const notice of morningNotices(chartOf(birth), new Date(), hour)) {
    // 거는 도중에 껐으면 멈춘다 - 안 그러면 끈 뒤에도 온다.
    if (!useNotificationSettings.getState().sajuMorning) return cancelSajuMorning();
    // 그 사이 시각을 또 바꿨으면 새로 거는 쪽에 맡긴다. 옛 시각으로 덮어쓰면 안 된다.
    if (useNotificationSettings.getState().sajuMorningHour !== hour) return;
    await Notifications.scheduleNotificationAsync({
      identifier: `${ID_PREFIX}${notice.dateKey}`,
      content: { title: notice.title, body: notice.body, sound: true },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DATE,
        date: notice.at,
        ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
      },
    });
  }
}

/**
 * 시각을 바꾼다. 먼저 지우고 다시 건다 - 7시 반에 8시를 7시로 바꾸면 오늘 것은 새로 안 걸리는데,
 * 안 지우면 옛 8시 예약이 그대로 울린다.
 */
export async function setSajuMorningHour(hour: number): Promise<void> {
  useNotificationSettings.getState().setSajuMorningHour(hour);
  logEvent("saju_morning_hour", { hour });
  await cancelSajuMorning();
  await scheduleSajuMorning();
}

/** 스위치를 누른 순간. 켤 때만 권한을 묻고, 거절하면 켜지 않는다(false). */
export async function setSajuMorningOn(on: boolean, source: "saju" | "settings"): Promise<boolean> {
  const { setSajuMorning } = useNotificationSettings.getState();
  if (on) {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted) {
      const { granted } = await Notifications.requestPermissionsAsync();
      logEvent("notification_permission", { result: granted ? "granted" : "denied", source: "saju-morning" });
      if (!granted) return false;
    }
  }
  setSajuMorning(on);
  logEvent("saju_morning_toggle", { on: on ? "on" : "off", source });
  await (on ? scheduleSajuMorning() : cancelSajuMorning());
  return true;
}
