import { Alert, Linking, StyleSheet, Switch, Text, View } from "react-native";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { setSajuMorningOn } from "../sajuMorning";
import { MorningHourPicker } from "./MorningHourPicker";

export function MorningSwitch() {
  const on = useNotificationSettings((s) => s.sajuMorning);
  const hour = useNotificationSettings((s) => s.sajuMorningHour);
  const toggle = async (next: boolean) => {
    const done = await setSajuMorningOn(next, "saju").catch(() => true);
    if (done) return;
    // 두 번 거절한 폰은 앱에서 다시 못 묻는다. 스위치가 말없이 안 켜지면 고장으로 보인다.
    Alert.alert("알림이 꺼져 있어요", "휴대폰 설정에서 복권명당 알림을 켜야 받을 수 있어요.", [
      { text: "닫기", style: "cancel" },
      { text: "설정 열기", onPress: () => Linking.openSettings().catch(() => {}) },
    ]);
  };

  return (
    <View style={styles.card}>
      <View style={styles.row}>
        <View style={styles.texts}>
          <Text style={styles.title}>아침마다 받기</Text>
          <Text style={styles.sub}>월~금 아침 {hour}시에 오늘 내 사주를 알려드려요. 누르면 번호도 바로 보여요.</Text>
        </View>
        <Switch value={on} onValueChange={toggle} accessibilityLabel="아침마다 받기" />
      </View>
      <MorningHourPicker />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    ...cardShadow,
  },
  texts: { flex: 1, gap: 2 },
  title: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  sub: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
});
