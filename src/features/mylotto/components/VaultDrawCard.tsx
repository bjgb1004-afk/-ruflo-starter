import { Pressable, StyleSheet, Text, View } from "react-native";
import * as WebBrowser from "expo-web-browser";
import { LottoBall } from "@/components/LottoBall";
import { TicketNumberRow } from "@/components/TicketNumberRow";
import type { DrawSummary } from "@/features/draws/api/drawHistoryApi";
import { withGameLabel } from "@/features/mylotto/groupTickets";
import type { MyLottoTicket } from "@/features/mylotto/useMyLottoTickets";
import type { WinRank } from "@/features/qr/checkWinnings";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";

const RANK_LABEL: Record<Exclude<WinRank, null>, string> = {
  1: "1등",
  2: "2등",
  3: "3등",
  4: "4등",
  5: "5등",
};

/**
 * 보관함의 회차별 카드. 홈과 스캔 화면이 같은 카드를 쓴다 - 두 곳에 같은 그림을 따로 두면
 * 한쪽만 고쳐져서 어긋난다.
 *
 * draw가 있으면(결과가 나온 회차) 동행복권 공식 사이트처럼 당첨번호와 일치하는 숫자만
 * 색공으로, 나머지는 일반 텍스트로 표시한다. draw를 아직 못 받아온 동안(로딩 중/추첨 전)은
 * 전부 색공으로 보여준다.
 */
export function VaultDrawCard({
  drawNo,
  tickets,
  draw,
  onDelete,
  maxGames,
  onMore,
}: {
  drawNo: number;
  tickets: MyLottoTicket[];
  draw: DrawSummary | null | undefined;
  onDelete: () => void;
  /** 이만큼만 보여주고 나머지는 "더 보기"로 넘긴다. 안 주면 전부 보여준다. */
  maxGames?: number;
  onMore?: () => void;
}) {
  // 잘라서 보여줄 때는 당첨된 게임을 앞에 둔다 - 여섯 번째 게임이 당첨인데 안 보이면 안 된다.
  const labeled = withGameLabel(tickets);
  const cut = maxGames !== undefined && labeled.length > maxGames;
  const shown = cut
    ? [...labeled].sort((a, b) => Number(b.ticket.rank !== null) - Number(a.ticket.rank !== null)).slice(0, maxGames)
    : labeled;
  const winningSet = draw ? new Set(draw.winning_numbers) : null;
  const qrUrl = tickets.find((t) => t.qrUrl)?.qrUrl;
  return (
    <View style={styles.vaultCard}>
      <View style={styles.vaultCardMain}>
        <View style={styles.vaultCardHeader}>
          <Text style={styles.vaultCardTitle}>{drawNo}회</Text>
          {draw && (
            <View style={styles.vaultCardWinningBalls}>
              {draw.winning_numbers.map((n) => (
                <LottoBall key={n} number={n} size="xs" />
              ))}
              <Text style={styles.vaultCardPlus}>+</Text>
              <LottoBall number={draw.bonus_number} size="xs" />
            </View>
          )}
          <Pressable hitSlop={8} onPress={onDelete}>
            <Text style={styles.vaultCardDeleteIcon}>🗑️</Text>
          </Pressable>
        </View>
        {shown.map(({ ticket, label }) => (
          <View key={ticket.id} style={styles.vaultCardGame}>
            <Text style={styles.vaultCardGameIndex}>{label}</Text>
            <TicketNumberRow
              numbers={ticket.numbers}
              winningSet={winningSet}
              ballSize="xs"
              containerStyle={styles.vaultCardBalls}
              plainTextStyle={styles.vaultCardNumberPlain}
            />
            <View
              style={[
                styles.vaultCardBadge,
                ticket.checked
                  ? ticket.rank
                    ? styles.vaultCardBadgeWin
                    : styles.vaultCardBadgeLose
                  : styles.vaultCardBadgePending,
              ]}
            >
              <Text style={styles.vaultCardBadgeText}>
                {ticket.checked ? (ticket.rank ? RANK_LABEL[ticket.rank] : "낙첨") : draw ? "확인 중" : "추첨 전"}
              </Text>
            </View>
          </View>
        ))}
        {cut && (
          <Pressable style={styles.more} onPress={onMore} accessibilityRole="button">
            <Text style={styles.moreText}>{labeled.length - shown.length}게임 더 보기 ›</Text>
          </Pressable>
        )}
      </View>
      {qrUrl && (
        // 별도 줄 대신 게임 목록 오른쪽에 세로 중앙 정렬로 붙인다 - 줄이 하나 늘면 카드가
        // 그만큼 길어진다.
        <Pressable style={styles.vaultCardOfficialLink} onPress={() => WebBrowser.openBrowserAsync(qrUrl)}>
          <Text style={styles.vaultCardOfficialLinkText}>동행복권{"\n"}원본확인</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  vaultCard: {
    flexDirection: "row",
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.sm,
    ...cardShadow,
  },
  more: { alignItems: "center", paddingVertical: spacing.xs },
  moreText: { fontSize: 12, fontWeight: "700", color: colors.primary },
  vaultCardMain: { flex: 1, gap: spacing.md },
  vaultCardHeader: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.sm },
  vaultCardTitle: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  vaultCardWinningBalls: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 3 },
  vaultCardPlus: { fontSize: 11, fontWeight: "700", color: colors.textMuted, marginHorizontal: 1 },
  vaultCardDeleteIcon: { fontSize: 16 },
  vaultCardOfficialLink: {
    alignSelf: "center",
    alignItems: "center",
    justifyContent: "center",
    paddingLeft: spacing.sm,
    borderLeftWidth: 1,
    borderLeftColor: colors.border,
  },
  vaultCardOfficialLinkText: { fontSize: 10, fontWeight: "700", color: colors.primary, textAlign: "center", lineHeight: 14 },
  vaultCardGame: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.background,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  vaultCardGameIndex: { fontSize: 13, fontWeight: "700", color: colors.textSecondary, minWidth: 18 },
  vaultCardBalls: { flexDirection: "row", flexWrap: "wrap", gap: 4, alignItems: "center" },
  vaultCardNumberPlain: { fontSize: 12, fontWeight: "600", color: colors.textPrimary },
  vaultCardBadge: { paddingHorizontal: spacing.sm, paddingVertical: 3, borderRadius: radius.pill },
  vaultCardBadgeWin: { backgroundColor: colors.gold },
  vaultCardBadgeLose: { backgroundColor: colors.rankNeutral },
  vaultCardBadgePending: { backgroundColor: colors.rankNeutral },
  vaultCardBadgeText: { color: "#fff", fontWeight: "700", fontSize: 10 },
});
