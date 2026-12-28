import * as Notifications from "expo-notifications";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { chartOf } from "./sajuNumbers";
import { cancelSajuMorning, dayReading, morningNotices, scheduleSajuMorning, setSajuMorningHour, setSajuMorningOn } from "./sajuMorning";
import { useBirthProfile } from "./useBirthProfile";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { DEFAULT: 3 },
  SchedulableTriggerInputTypes: { DATE: "date" },
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: false })),
  setNotificationChannelAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => ""),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
}));

const birth = { calendar: "solar", year: 1988, month: 5, day: 17, gender: "male" } as never;
const schedule = Notifications.scheduleNotificationAsync as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  useBirthProfile.setState({ birth });
  useNotificationSettings.setState({ sajuMorning: true, sajuMorningHour: 8 });
});

it("2주 안의 월~금 한국 아침 8시에만, 이미 지난 오늘은 빼고 건다", () => {
  // 2026-12-28(월) 09:00 KST
  const list = morningNotices(chartOf(birth), new Date("2026-12-28T00:00:00Z"));
  expect(list.map((n) => n.dateKey)).toEqual([
    "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01",
    "2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08",
  ]);
  expect(list[0].at.toISOString()).toBe("2026-12-28T23:00:00.000Z");
  // 07:00 KST면 오늘 것도 건다.
  expect(morningNotices(chartOf(birth), new Date("2026-12-27T22:00:00Z"))[0].dateKey).toBe("2026-12-28");
});

it("문구는 비지 않고, 화면의 오늘 풀이와 같고, 이틀 연속 같지 않다", () => {
  const chart = chartOf(birth);
  let previous = "";
  let repeats = 0;
  for (let i = 0; i < 400; i += 1) {
    const key = new Date(Date.UTC(2026, 11, 28 + i)).toISOString().slice(0, 10);
    const r = dayReading(chart, key);
    expect(r.line).not.toBe("");
    expect([r.good, r.caution]).not.toContain(r.line);
    if (r.line === previous) repeats += 1;
    previous = r.line;
  }
  expect(repeats).toBeLessThanOrEqual(4);
  const [first] = morningNotices(chart, new Date("2026-12-28T00:00:00Z"));
  expect(first.body).toBe(dayReading(chart, first.dateKey).line);
});
it("꺼져 있거나 생일이 없으면 걸지 않는다", async () => {
  useNotificationSettings.setState({ sajuMorning: false });
  await scheduleSajuMorning();
  useNotificationSettings.setState({ sajuMorning: true });
  useBirthProfile.setState({ birth: null });
  await scheduleSajuMorning();
  expect(schedule).not.toHaveBeenCalled();
});

it("권한을 거절하면 켜지지 않는다", async () => {
  useNotificationSettings.setState({ sajuMorning: false });
  (Notifications.getPermissionsAsync as jest.Mock).mockResolvedValueOnce({ granted: false });
  expect(await setSajuMorningOn(true, "saju")).toBe(false);
  expect(useNotificationSettings.getState().sajuMorning).toBe(false);
});

it("시각을 바꾸면 옛 예약을 먼저 지우고 새 시각으로 건다. 연달아 바꿔도 마지막 것이 남는다", async () => {
  jest.useFakeTimers({ now: new Date("2026-12-27T22:30:00Z"), doNotFake: ["nextTick", "setImmediate"] }); // 월 07:30 KST
  const pending = new Map<string, Date>([["saju-morning-2026-12-28", new Date("2026-12-27T23:00:00Z")]]);
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockImplementation(async () =>
    [...pending.keys()].map((identifier) => ({ identifier })),
  );
  (Notifications.cancelScheduledNotificationAsync as jest.Mock).mockImplementation(async (id) => pending.delete(id));
  schedule.mockImplementation(async (r) => pending.set(r.identifier, r.trigger.date));

  await Promise.all([setSajuMorningHour(9), setSajuMorningHour(7)]);
  jest.useRealTimers();
  expect(pending.has("saju-morning-2026-12-28")).toBe(false);
  expect(pending.size).toBe(9);
  for (const date of pending.values()) expect(date.toISOString()).toMatch(/T22:00:00/);
});

it("끄면 사주 알림만 지운다", async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValue(
    ["saju-morning-2026-12-29", "draw-reminder-weekly"].map((identifier) => ({ identifier })),
  );
  await cancelSajuMorning();
  expect((Notifications.cancelScheduledNotificationAsync as jest.Mock).mock.calls).toEqual([["saju-morning-2026-12-29"]]);
});
