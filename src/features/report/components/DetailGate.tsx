import { useState, type ReactNode } from "react";
import { Alert, Pressable, StyleSheet, Text, View } from "react-native";
import { needsRewardedAd } from "@/features/ads/config";
import { showRewardedAd } from "@/features/ads/showRewardedAd";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useReportUnlock } from "../useReportUnlock";

/** 광고 한 편을 끝까지 보면 이번 회차 동안 안의 표를 보여준다. 광고가 꺼져 있으면 그냥 보여준다. */
export function DetailGate({ drawNo, children }: { drawNo: number; children: ReactNode }) {
  const unlockedDraw = useReportUnlock((s) => s.drawNo);
  const unlock = useReportUnlock((s) => s.unlock);
  // 띄울 광고가 없었던 경우. 유저 잘못이 아니니 이번에는 그냥 열되, 다음에는 다시 광고를 시도한다.
  const [openedForNow, setOpenedForNow] = useState(false);
  const [loading, setLoading] = useState(false);

  if (!needsRewardedAd("report") || unlockedDraw === drawNo || openedForNow) return <>{children}</>;

  const open = async () => {
    if (loading) return;
    setLoading(true);
    try {
      const result = await showRewardedAd();
      if (result === "earned") unlock(drawNo);
      else if (result === "unavailable") setOpenedForNow(true);
      else Alert.alert("광고를 끝까지 보지 않았어요", "끝까지 보면 이번 회차 동안 자세한 비교를 볼 수 있어요.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.title}>실제 당첨번호와 자세히 비교하기</Text>
      <Text style={styles.body}>합계, 홀짝, 저고, 구간, 끝수, 조합의 짜임, 자주 묶은 두 번호를 표로 보여드려요.</Text>
      <Pressable style={[styles.button, loading && styles.busy]} onPress={open} disabled={loading} accessibilityRole="button">
        <Text style={styles.buttonText}>{loading ? "잠시만요…" : "광고 보고 열기"}</Text>
      </Pressable>
      <Text style={styles.note}>한 번 열면 {drawNo}회 추첨 때까지 열려 있어요.</Text>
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
  note: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, textAlign: "center" },
});
