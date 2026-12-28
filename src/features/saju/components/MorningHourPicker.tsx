import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing, radius } from "@/constants/theme";
import { useNotificationSettings } from "@/features/notifications/useNotificationSettings";
import { MORNING_HOURS, setSajuMorningHour } from "../sajuMorning";

/** 아침 사주 알림 시각. 시간 선택기는 네이티브 부품이라 OTA로 못 나가서 칸으로 고르게 한다. */
export function MorningHourPicker() {
  const on = useNotificationSettings((s) => s.sajuMorning);
  const hour = useNotificationSettings((s) => s.sajuMorningHour);
  if (!on) return null;

  return (
    <View style={styles.row}>
      {MORNING_HOURS.map((h) => (
        <Pressable
          key={h}
          style={[styles.chip, h === hour && styles.chipOn]}
          onPress={() => setSajuMorningHour(h).catch(() => {})}
          accessibilityRole="button"
          accessibilityLabel={`아침 ${h}시에 받기`}
          accessibilityState={{ selected: h === hour }}
        >
          <Text style={h === hour ? styles.textOn : styles.text}>{h}시</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", gap: 6, marginTop: spacing.sm },
  chip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  text: { fontSize: 12, fontWeight: "600", color: colors.textSecondary },
  textOn: { fontSize: 12, fontWeight: "700", color: "#FFFFFF" },
});
