import { View, Text, Pressable, StyleSheet } from "react-native";
import { colors, spacing, radius } from "@/constants/theme";
import { GAMES_PER_SET } from "../bandGenerator";

// 뽑기·저장·보내기 세 버튼. 코너마다 글자만 다르고 모양이 같아서 한 곳에 모았다.
//
// 생성기 화면 안에 있던 것을 2026-12-21에 여기로 뺐다 - 내 사주가 별도 화면(/more/saju)으로
// 나가면서 라우트 두 개가 같이 써야 하는데, 라우트끼리 import하면 expo-router가 화면을
// 등록하는 흐름과 얽힌다(Scoreboard를 뺀 것과 같은 이유).
//
// 처음 들어온 사람에게는 "뽑기"가 주 버튼이다 - 놀아봐야 하니까. 하지만 한 번 더 뽑은
// 사람은 이미 마음에 드는 번호를 고르는 중이고, 그때부터는 저장이 주 버튼이 된다.
// 저장만이 이 사람을 다음 주에 다시 데려오는 유일한 길이다(저장 → 추첨일 알림 → 복귀).
// 생성기 화면은 체류 3분 47초로 앱에서 가장 오래 붙잡는데 보관함까지 닿는 사람은 11%뿐이었다
// (2026-12-06 측정) - 3분 47초를 놀게 해놓고 끝날 때 아무것도 안 남기던 셈이다.
export function GeneratorActions({
  drawn,
  drawing,
  drawLabel,
  drawNote,
  onDraw,
  onSave,
  onShare,
  pickedCount,
  promoteAfter = GAMES_PER_SET,
}: {
  /** 지금까지 뽑은 게임 수. 기본 한 벌보다 많으면 한 번 이상 더 뽑았다는 뜻이다. */
  drawn: number;
  drawing: boolean;
  drawLabel: string;
  /** 뽑기 버튼에 딸린 설명. 광고를 보면 무엇을 받는지 누르기 전에 알린다. */
  drawNote?: string;
  onDraw: () => void;
  onSave: () => void;
  onShare: () => void;
  /** 유저가 눌러서 고른 게임 수. 0이면 전부 저장한다. */
  pickedCount: number;
  /**
   * 몇 게임을 넘으면 저장을 주 버튼으로 올릴지. 기본은 한 벌(5게임)이다.
   * 사주 화면은 하루 한 게임씩 쌓이므로 1을 넘긴다 - 5로 두면 닷새를 기다려야 저장이
   * 앞으로 나온다.
   */
  promoteAfter?: number;
}) {
  // 게임을 고르기 시작한 사람은 저장하려는 사람이다.
  const savePromoted = drawn > promoteAfter || pickedCount > 0;
  // 몇 게임이 들어가는지 버튼에 적는다. 전에는 "보관함에 저장"만 보고 눌렀다가 수십 게임이
  // 한꺼번에 들어갔다.
  const saveLabel = pickedCount > 0 ? `고른 ${pickedCount}게임 저장` : drawn > 1 ? `${drawn}게임 모두 저장` : "보관함에 저장";

  const drawButton = (
    <Pressable
      style={[savePromoted ? styles.secondaryButton : styles.primaryButton, drawing && styles.primaryButtonBusy]}
      onPress={onDraw}
      disabled={drawing}
      accessibilityRole="button"
    >
      <Text style={savePromoted ? styles.secondaryButtonText : styles.primaryButtonText}>{drawLabel}</Text>
    </Pressable>
  );
  const shareButton = (
    <Pressable style={styles.secondaryButton} onPress={onShare} accessibilityRole="button">
      <Text style={styles.secondaryButtonText}>번호 보내기</Text>
    </Pressable>
  );

  return (
    <>
      {savePromoted ? (
        <>
          <Pressable style={styles.primaryButton} onPress={onSave} accessibilityRole="button">
            <Text style={styles.primaryButtonText}>{saveLabel}</Text>
          </Pressable>
          <View style={styles.buttonRow}>
            {drawButton}
            {shareButton}
          </View>
        </>
      ) : (
        <>
          {drawButton}
          <View style={styles.buttonRow}>
            <Pressable style={styles.secondaryButton} onPress={onSave} accessibilityRole="button">
              <Text style={styles.secondaryButtonText}>{saveLabel}</Text>
            </Pressable>
            {shareButton}
          </View>
        </>
      )}
      {drawNote && <Text style={styles.drawNote}>{drawNote}</Text>}
      {/* 누를 이유를 누르기 전에 보여준다. 전에는 저장을 누른 뒤에야 알럿으로 알려줬다. */}
      <Text style={styles.saveHint}>
        {drawn > 1 && pickedCount === 0 ? "마음에 드는 게임을 누르면 그것만 저장해요.\n" : ""}
        저장하면 토요일 추첨 뒤에 결과를 맞춰봐 드려요.
      </Text>
    </>
  );
}

const styles = StyleSheet.create({
  primaryButton: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  primaryButtonBusy: { opacity: 0.6 },
  primaryButtonText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  buttonRow: { flexDirection: "row", gap: spacing.sm },
  secondaryButton: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
  },
  secondaryButtonText: { fontSize: 14, fontWeight: "700", color: colors.primary },
  drawNote: { fontSize: 13, lineHeight: 19, fontWeight: "600", color: colors.textPrimary, textAlign: "center" },
  saveHint: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, textAlign: "center" },
});
