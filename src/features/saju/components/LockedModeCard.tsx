import { useState } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { requestDraw } from "@/features/generator/requestDraw";
import { logEvent } from "@/lib/analytics";
import { SAJU_MODES, openWeekdayOf, type SajuMode } from "../sajuNumbers";

/**
 * 아직 안 열린 방식을 눌렀을 때 번호 자리에 뜨는 카드. 광고를 끝까지 보면 5분 무제한이 켜지고,
 * 그걸 본 화면(saju.tsx)이 오늘 하루 전부 연다. 띄울 광고가 없으면 이 방식만 그냥 연다.
 */
export function LockedModeCard({
  mode,
  drawNo,
  onOpenForNow,
}: {
  mode: SajuMode;
  drawNo: number;
  onOpenForNow: () => void;
}) {
  const [loading, setLoading] = useState(false);
  const label = SAJU_MODES.find((m) => m.id === mode)!.label;

  const open = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const result = await requestDraw(null, drawNo);
      logEvent("saju_unlock", { mode, result });
      if (result === "ad-unavailable" || result === "ads-off") onOpenForNow();
      else if (result === "dismissed") {
        Alert.alert("광고를 끝까지 보지 않았어요", "끝까지 보면 오늘 하루 5가지가 모두 열려요.");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>
        🔒 {label} · {openWeekdayOf(mode)}에 무료로 열려요
      </Text>
      <Text style={styles.body}>광고 한 편이면 오늘 하루 5가지가 모두 열리고, 5분 동안 마음껏 뽑아요.</Text>
      <Pressable
        style={[styles.button, loading && styles.busy]}
        onPress={open}
        disabled={loading}
        accessibilityRole="button"
      >
        <Text style={styles.buttonText}>{loading ? "잠시만요…" : "광고 보고 지금 열기"}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
    ...cardShadow,
  },
  title: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  body: { fontSize: 13, lineHeight: 20, color: colors.textSecondary },
  button: {
    marginTop: spacing.xs,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  busy: { opacity: 0.6 },
  buttonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
