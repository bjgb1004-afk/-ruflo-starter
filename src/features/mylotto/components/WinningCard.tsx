import { forwardRef } from "react";
import { View, Text, StyleSheet, type LayoutChangeEvent } from "react-native";
import type { MyLottoTicket } from "@/features/mylotto/useMyLottoTickets";
import type { DrawSummary } from "@/features/draws/api/drawHistoryApi";
import { LottoBall, getBallSizePx } from "@/components/LottoBall";
import { useResponsive } from "@/utils/responsive";
import { colors, spacing, radius, numericFont } from "@/constants/theme";

interface Props {
  ticket: MyLottoTicket;
  /** 맞은 번호만 색칠하는 데 쓴다. 아직 못 받았으면 전부 색칠한다. */
  draw?: Pick<DrawSummary, "winning_numbers" | "bonus_number">;
  onLayout?: (event: LayoutChangeEvent) => void;
}

/** 이 등수에 실제로 보탬이 된 번호인가. 보너스 번호는 2등을 정할 때만 쓰인다. */
export function isMatched(n: number, ticket: MyLottoTicket, draw: Props["draw"]): boolean {
  if (!draw) return true;
  return draw.winning_numbers.includes(n) || (ticket.rank === 2 && n === draw.bonus_number);
}

// 캡처 전용 카드. 화면 밖(captureOffscreen)에 렌더링된 뒤 view-shot으로 캡처되므로
// 스크롤/터치 등 상호작용은 필요 없고, 공유했을 때 보기 좋은 고정 레이아웃만 신경 쓴다.
export const WinningCard = forwardRef<View, Props>(function WinningCard({ ticket, draw, onLayout }, ref) {
  const { breakpoint } = useResponsive();
  const ballSize = getBallSizePx("small", breakpoint);
  // collapsable={false}가 없으면 새 아키텍처가 글자·공을 이 View의 자식이 아니라 형제로 옮겨 붙인다.
  // 화면으로는 똑같이 보이지만 캡처는 이 View만 찍어서 바탕색만 있는 그림이 공유됐다(2026-12-26).
  return (
    <View ref={ref} collapsable={false} style={styles.card} onLayout={onLayout}>
      <View style={styles.body}>
        <Text style={styles.draw}>제 {ticket.drawNo}회 로또 당첨 결과</Text>
        <View style={styles.dashed} />
        <View style={styles.stamp}>
          <Text style={styles.rank}>{ticket.rank}등 당첨</Text>
        </View>
        {/* 1~3등은 금액 집계가 번호보다 늦다. 0원이라고 적지 않는다. */}
        {ticket.prizeAmount > 0 && <Text style={styles.amount}>{ticket.prizeAmount.toLocaleString()}원</Text>}
        <View style={styles.numbersRow}>
          {ticket.numbers.map((n) =>
            isMatched(n, ticket, draw) ? (
              <LottoBall key={n} number={n} size="small" />
            ) : (
              <View key={n} style={[styles.plainBall, { width: ballSize, height: ballSize }]}>
                <Text style={styles.plainBallText}>{n}</Text>
              </View>
            ),
          )}
        </View>
      </View>
      <View style={styles.band}>
        <Text style={styles.bandText}>복권명당 · 내 주변 로또 명당</Text>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  // 모서리를 둥글리지 않는다 - 바깥이 투명해져 받는 앱에 따라 검게 보인다.
  card: { width: 320, backgroundColor: colors.surface, borderWidth: 2, borderColor: colors.gold },
  body: { alignItems: "center", paddingHorizontal: spacing.lg, paddingVertical: spacing.xl },
  draw: { fontSize: 14, color: colors.textSecondary, fontWeight: "600" },
  dashed: {
    alignSelf: "stretch",
    borderBottomWidth: 1,
    borderStyle: "dashed",
    borderColor: colors.rankNeutral,
    marginTop: spacing.md,
    marginBottom: spacing.lg,
  },
  stamp: {
    borderWidth: 2,
    borderColor: colors.seal,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.xs,
  },
  rank: { fontSize: 24, color: colors.seal, fontWeight: "800" },
  amount: { marginTop: spacing.md, fontSize: 34, color: colors.textPrimary, fontFamily: numericFont.bold },
  numbersRow: { flexDirection: "row", gap: spacing.xs, marginTop: spacing.lg, justifyContent: "center" },
  plainBall: { borderRadius: 50, alignItems: "center", justifyContent: "center", backgroundColor: "#EDEDED" },
  plainBallText: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  // 앱 아이콘과 같은 빨강
  band: { backgroundColor: "#EC192A", paddingVertical: spacing.md, alignItems: "center" },
  bandText: { color: "#fff", fontSize: 13, fontWeight: "700" },
});
