import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import { nextWeekdayAt } from "@/lib/nextWeekdayAt";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { buildWeeklyReport, RECENT_WINDOW } from "./weeklyReport";

// 내 번호 리포트 주간 알림. 기존 주간 알림 둘(스피또 금요일, 명당랭킹 일요일)과 같은
// 방식이되 **요일만 유저가 고른다.**
//
// 왜 앱 열 때마다 다시 예약하나: 문구에 그 시점 숫자를 박아야 열어본다. 반복(WEEKLY)
// 트리거를 쓰면 예약한 순간의 숫자가 그대로 굳어 다음 주에 틀린 말이 된다.
// identifier를 고정해 두므로 여러 번 열어도 예약이 쌓이지 않고 마지막 것이 덮어쓴다
// (drawReminders에서 같은 알림이 8개 동시 발송된 사고로 세운 규칙이다).
//
// 시각을 저녁 7시로 못박은 이유: 시각까지 고르게 하려면 시간 선택기(네이티브 부품)가
// 필요해져 이 기능이 OTA로 못 나간다.

const REMINDER_ID = "report-weekly";
const CHANNEL_ID = "report-weekly";
const NOTIFY_HOUR = 19;

async function ensureChannel() {
  if (Platform.OS !== "android") return;
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: "내 번호 리포트 알림",
    // 추첨 알림(HIGH)보다 한 단계 낮춘다. 급한 소식이 아니라 주간 정보다.
    importance: Notifications.AndroidImportance.DEFAULT,
    sound: "default",
  });
}

/**
 * 고른 요일 저녁 7시 알림을 지금 데이터로 다시 예약한다. 앱 시작 시 한 번 호출한다.
 *
 * 알림 권한을 새로 요청하지 않는다 - 이미 허용한 사람에게만 간다.
 * 보관함이 비어 있으면 예약하지 않는다 - "리포트 보러 오세요" 같은 숫자 없는 알림은
 * 무시당한다(스피또·명당랭킹이 같은 이유로 조건을 건다).
 */
export async function scheduleReportWeeklyReminder(): Promise<void> {
  const { reportWeekly, reportWeekday } = useNotificationSettings.getState();
  if (!reportWeekly) return;

  const { granted } = await Notifications.getPermissionsAsync();
  if (!granted) return;

  const games = Object.values(useMyLottoTickets.getState().tickets).map((t) => t.numbers);
  if (games.length === 0) return;

  const report = buildWeeklyReport(await getDrawsForBacktest(), games);
  if (!report) return;

  // 지난 회차에 겹친 번호가 있으면 그 얘기가 제일 내 얘기다. 없으면 0을 들이밀지 않고
  // 다른 숫자를 쓴다 - 어느 쪽이든 문구에 숫자가 들어간다.
  const body =
    report.lastDrawMatched.length > 0
      ? `내가 고른 번호 중 ${report.lastDrawMatched.length}개가 ${report.lastRound}회에 나왔어요.`
      : `내 번호 중 ${report.missingRecently.length}개가 최근 ${RECENT_WINDOW}회에 안 나왔어요.`;

  await ensureChannel();
  await Notifications.scheduleNotificationAsync({
    identifier: REMINDER_ID,
    content: {
      title: "📈 이번 주 내 번호 리포트",
      body,
      sound: true,
      // data를 달지 않는다 - 달면 예약 저장이 실패한다(drawReminders.ts 맨 위). 종류는 identifier로 안다.
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: nextWeekdayAt(reportWeekday, NOTIFY_HOUR, new Date()),
      // 안드로이드 알림채널은 trigger에 적는다. content에 적으면 예약 자체가 실패한다
      // (타입스크립트가 스프레드의 여분 속성을 검사하지 않아 컴파일은 통과한다).
      ...(Platform.OS === "android" ? { channelId: CHANNEL_ID } : {}),
    },
  });
}

/** 끄거나 요일을 바꿀 때. 안 지우면 바꾸기 전 요일 예약이 그대로 울린다. */
export async function cancelReportWeeklyReminder(): Promise<void> {
  await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => {});
}
