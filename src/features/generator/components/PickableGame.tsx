import type { ReactNode } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, radius, spacing } from "@/constants/theme";

/** 눌러서 고르는 게임 한 줄. 오른쪽 동그라미가 "누를 수 있다"는 표시다. */
export function PickableGame({
  picked,
  onToggle,
  children,
}: {
  picked: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  return (
    <Pressable
      style={[styles.row, picked && styles.rowPicked]}
      onPress={onToggle}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: picked }}
      accessibilityLabel="이 게임 고르기"
    >
      <View style={styles.body}>{children}</View>
      <View style={[styles.mark, picked && styles.markPicked]}>
        {picked && <Text style={styles.check}>✓</Text>}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // 고른 줄의 배경이 카드 안쪽 여백까지 번지게 바깥으로 살짝 넓힌다 - 안 넓히면 공 바로 옆에서
  // 색이 끊겨 답답해 보인다.
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.sm,
    marginHorizontal: -spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
  },
  rowPicked: { backgroundColor: colors.primaryLight },
  body: { flex: 1 },
  mark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.rankNeutral,
    alignItems: "center",
    justifyContent: "center",
  },
  markPicked: { backgroundColor: colors.primary, borderColor: colors.primary },
  check: { color: "#fff", fontSize: 13, lineHeight: 16, fontWeight: "800" },
});
