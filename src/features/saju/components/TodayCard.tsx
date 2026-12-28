import { StyleSheet, Text, View } from "react-native";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import type { DayReading } from "../sajuMorning";

/** 오늘 내 사주 풀이. 맨 윗줄은 아침 알림에 간 글과 같다 - 누르고 들어온 사람이 이어 읽는다. */
export function TodayCard({ reading }: { reading: DayReading }) {
  return (
    <View style={styles.card}>
      <Text style={styles.label}>오늘 내 사주 {reading.fortune.score}점</Text>
      <Text style={styles.line}>{reading.line}</Text>
      {reading.good && (
        <Text style={styles.detail}>
          <Text style={styles.strong}>좋은 점</Text> {reading.good}
        </Text>
      )}
      {reading.caution && (
        <Text style={styles.detail}>
          <Text style={styles.strong}>조심할 점</Text> {reading.caution}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.primary },
  line: { fontSize: 17, lineHeight: 25, fontWeight: "700", color: colors.textPrimary },
  detail: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  strong: { fontWeight: "700", color: colors.textPrimary },
});
