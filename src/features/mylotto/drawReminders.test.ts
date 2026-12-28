import fs from "fs";
import path from "path";
import * as Notifications from "expo-notifications";
import { cancelAllDrawReminders, estimateDrawDateTime, restoreDrawReminders, scheduleWeeklyDrawReminder } from "./drawReminders";
import { useMyLottoTickets } from "./useMyLottoTickets";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";

jest.mock("@react-native-async-storage/async-storage", () =>
  require("@react-native-async-storage/async-storage/jest/async-storage-mock"),
);
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("expo-notifications", () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: "date", WEEKLY: "weekly" },
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: jest.fn(async () => null),
  scheduleNotificationAsync: jest.fn(async () => ""),
  cancelScheduledNotificationAsync: jest.fn(async () => {}),
  getAllScheduledNotificationsAsync: jest.fn(),
}));

const schedule = Notifications.scheduleNotificationAsync as jest.Mock;
const scheduledIds = () => schedule.mock.calls.map(([r]) => r.identifier);

const save = (...drawNos: number[]) =>
  useMyLottoTickets.getState().addTickets(
    drawNos.map((drawNo, i) => ({ drawNo, numbers: [1, 2, 3, 4, 5, 10 + i], purchaseType: null, purchased: false })),
  );

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: estimateDrawDateTime(1256).getTime() - 86_400_000 });
  useMyLottoTickets.getState().clearAll();
  useNotificationSettings.setState({ drawAlerts: true, weeklyDrawReminder: true });
});
afterEach(() => jest.useRealTimers());

it("앱을 열면 추첨 전 회차만 회차당 하나씩 다시 예약한다", async () => {
  save(1255, 1256, 1256);
  await restoreDrawReminders();
  expect(scheduledIds()).toEqual(["draw-reminder-1256"]);
});

it("추첨 알림을 꺼둔 사람에게는 다시 예약하지 않는다", async () => {
  save(1256);
  useNotificationSettings.setState({ drawAlerts: false });
  await restoreDrawReminders();
  expect(schedule).not.toHaveBeenCalled();
});

it("저장한 번호 알림을 꺼도 주간 알림은 남긴다", async () => {
  (Notifications.getAllScheduledNotificationsAsync as jest.Mock).mockResolvedValue(
    ["draw-reminder-1256", "draw-reminder-weekly", "spitto-weekly"].map((identifier) => ({ identifier, content: {} })),
  );
  await cancelAllDrawReminders();
  expect((Notifications.cancelScheduledNotificationAsync as jest.Mock).mock.calls).toEqual([["draw-reminder-1256"]]);
});

// data를 달면 릴리스 빌드에서만 예약이 실패한다 - 개발 중에는 아무도 못 알아챈다.
it("예약 알림에는 data를 달지 않는다", async () => {
  save(1256);
  await restoreDrawReminders();
  await scheduleWeeklyDrawReminder();
  expect(schedule).toHaveBeenCalledTimes(2);
  for (const [request] of schedule.mock.calls) expect(request.content).not.toHaveProperty("data");

  for (const file of ["spitto/weeklyReminder.ts", "stores/rankingWeeklyReminder.ts", "report/reportReminder.ts", "saju/sajuMorning.ts"]) {
    expect(fs.readFileSync(path.join(__dirname, "..", file), "utf8")).not.toMatch(/^\s*data:/m);
  }
});
