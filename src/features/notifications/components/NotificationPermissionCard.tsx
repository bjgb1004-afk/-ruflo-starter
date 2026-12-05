import { useCallback, useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import * as Notifications from "expo-notifications";
import { scheduleWeeklyDrawReminder } from "@/features/mylotto/drawReminders";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { reportError } from "@/lib/errorLog";
import { logEvent } from "@/lib/analytics";
import { colors, spacing, radius } from "@/constants/theme";

// 보관함이 빈 홈에 뜨는 카드. 용지가 없다는 바로 그 자리에서 다음 행동을 준다.
//
// 왜 첫 실행에 OS 권한 창을 바로 안 띄우나: 앱을 왜 켰는지도 모르는 시점의 권한 창은
// 대부분 거절당하고, 안드로이드는 두 번 거절당하면 앱에서 다시 물을 수조차 없다.
// 버튼을 누른 사람에게만 띄운다.
//
// 왜 권한만 받고 끝내지 않나: 서버 결과 푸시는 보관함에 번호가 있어야 대상이 된다
// (sendMylottoNotifications.ts). 번호가 없는 사람에게 권한만 받아두면 아무것도 안 와서
// "켰는데 안 오네"가 된다 - 그래서 허용 즉시 번호가 필요 없는 주간 추첨 알림을 켜고,
// 그 다음에 번호 만들기를 권한다.
export function NotificationPermissionCard() {
  const router = useRouter();
  const showCard = useNotificationSettings((s) => s.showPermissionCard);
  const setShowCard = useNotificationSettings((s) => s.setShowPermissionCard);
  const setWeeklyDrawReminder = useNotificationSettings((s) => s.setWeeklyDrawReminder);

  // null = 아직 확인 전. 확인이 끝나기 전에 그리면 이미 허용한 사람 화면에서 카드가
  // 한 번 번쩍였다 사라진다.
  const [granted, setGranted] = useState<boolean | null>(null);
  const [justEnabled, setJustEnabled] = useState(false);

  useEffect(() => {
    let alive = true;
    Notifications.getPermissionsAsync()
      .then(({ granted: g }) => {
        if (alive) setGranted(g);
      })
      .catch((err) => {
        reportError(err, "permission-card-check");
        if (alive) setGranted(true); // 모르면 카드를 안 띄우는 쪽으로
      });
    return () => {
      alive = false;
    };
  }, []);

  const visible = showCard && granted === false;

  useEffect(() => {
    if (visible) logEvent("notification_card_shown");
  }, [visible]);

  const enable = useCallback(async () => {
    logEvent("notification_card_click");
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      const ok = status === "granted";
      logEvent("notification_permission", { result: ok ? "granted" : "denied", source: "card" });

      if (!ok) {
        // 반복해서 OS 창을 강제하지 않는다. 되살리는 길은 앱 설정 한 곳.
        setShowCard(false);
        return;
      }

      setWeeklyDrawReminder(true);
      await scheduleWeeklyDrawReminder();
      setGranted(true);
      setJustEnabled(true);
    } catch (err) {
      reportError(err, "permission-card-enable");
      setShowCard(false);
    }
  }, [setShowCard, setWeeklyDrawReminder]);

  // 방금 켠 사람에게만 보이는 2차 유도. 알림은 이미 보장돼 있어 여기서 안 눌러도
  // 손해가 없다 - 그래서 건너뛰기를 같은 비중으로 둔다.
  if (justEnabled) {
    return (
      <View style={styles.card}>
        <Text style={styles.title}>알림을 켰어요 🔔</Text>
        <Text style={styles.body}>
          매주 토요일 추첨 시각에 알려드릴게요. 내 번호를 넣어두면 당첨 결과까지 알려드려요.
        </Text>
        <View style={styles.row}>
          <Pressable style={styles.button} onPress={() => router.push("/more/generator")}>
            <Text style={styles.buttonText}>번호 만들어보기</Text>
          </Pressable>
          <Pressable hitSlop={8} onPress={() => setJustEnabled(false)}>
            <Text style={styles.skip}>나중에</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  if (!visible) return null;

  return (
    <View style={styles.card}>
      <Text style={styles.title}>이번 주 로또 결과 놓치지 마세요</Text>
      <Text style={styles.body}>당첨번호가 발표되면 알려드립니다.</Text>
      <View style={styles.row}>
        <Pressable style={styles.button} onPress={enable}>
          <Text style={styles.buttonText}>추첨 결과 알림 받기</Text>
        </Pressable>
        <Pressable hitSlop={8} onPress={() => setShowCard(false)}>
          <Text style={styles.skip}>괜찮아요</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: spacing.xs,
    padding: spacing.lg,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
  },
  title: { fontSize: 15, fontWeight: "800", color: colors.textPrimary },
  body: { fontSize: 12, color: colors.textSecondary, lineHeight: 18 },
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingTop: spacing.sm },
  button: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 10,
    backgroundColor: colors.primary,
    borderRadius: radius.pill,
  },
  buttonText: { color: "#fff", fontSize: 13, fontWeight: "800" },
  skip: { fontSize: 12, color: colors.textMuted, fontWeight: "700" },
});
