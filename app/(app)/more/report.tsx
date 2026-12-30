import { useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { LottoBall } from "@/components/LottoBall";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useResponsive, getResponsiveFontSize } from "@/utils/responsive";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { NumberStatsCards } from "@/features/report/components/NumberStatsCards";
import { PERIODS, buildNumberStats, type NumberStats } from "@/features/report/numberStats";
import { bestMissedPrize, type MissedPrize } from "@/features/report/missedPrize";
import { buildWeeklyReport, type WeeklyReport } from "@/features/report/weeklyReport";

// 보관함에 있는 내 번호를 이번 주 회차 통계에 겹쳐 읽어주는 화면. 2026-11-18에 지운 "번호
// 분석실"과 같은 통계를 쓰지만 성격이 반대다(그쪽은 유저가 가중치를 돌려 번호를 추리는
// 작업대였다). 여기서 고를 수 있는 건 **비교 기간 하나뿐**이다.
//
// **맨 위 "지난 회차 소식" 칸이 이 화면의 심장이다.** 매주 100% 바뀌고 100% 내 얘기라
// 다시 올 이유가 거기서 나온다.
//
// 2026-12-23: 성향 다섯 줄짜리 카드를 숫자 표로 바꿨다("분석이 약하다" 지적). 세는 일은
// 전부 numberStats.ts가 하고 여기는 배치만 한다.
//
// 고지문("통계 참고용…")을 일부러 안 넣었다. 그건 예측성 문구를 써놓고 아래에서 변명하는
// 장치인데, 여기서는 예측으로 읽히는 말을 아예 안 쓴다("비었다"·"나올 때가 됐다" 금지).
// 구간·끝수처럼 칸마다 번호 개수가 다른 표에는 "기준"을 같이 적는다 - 41~45는 번호가
// 5개뿐이라, 기준 없이 실제 비율만 놓으면 "불리한 구간"이라는 거짓 읽기가 생긴다.
export default function ReportScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const drawNo = useMemo(() => upcomingDrawNo(), []);
  const tickets = useMyLottoTickets((s) => s.tickets);
  const [period, setPeriod] = useState(PERIODS[PERIODS.length - 1].value);

  const {
    data: draws,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["backtest", "draws"],
    queryFn: getDrawsForBacktest,
    staleTime: 60 * 60 * 1000,
  });

  // 산 것과 저장만 한 것을 구분하지 않는다 - 주제가 "내가 고른 번호의 성향"이라 섞어도
  // 거짓이 되지 않는다(수익률 화면은 다르다, mylotto/stats.ts 참고).
  const games = useMemo(
    () => Object.values(tickets).map((t) => ({ drawNo: t.drawNo, numbers: t.numbers })),
    [tickets],
  );
  const report = useMemo(
    () => (draws ? buildWeeklyReport(draws, games.map((g) => g.numbers)) : null),
    [draws, games],
  );
  const stats = useMemo(
    () => (draws ? buildNumberStats(draws, games, period) : null),
    [draws, games, period],
  );
  const missed = useMemo(
    () => (draws ? bestMissedPrize(draws, games.map((g) => g.numbers)) : null),
    [draws, games],
  );

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: getResponsiveFontSize(20, breakpoint) }]}>
          {drawNo}회 내 번호 리포트
        </Text>
        {report && (
          <Text style={styles.subtitle}>
            {report.totalGames > 0
              ? `보관함 ${report.totalGames}게임 · 고른 번호 ${report.totalNumbers}개 기준 · ${report.lastRound}회까지 반영`
              : `${report.lastRound}회까지 반영`}
          </Text>
        )}
      </View>

      {isLoading && <ActivityIndicator style={styles.spinner} color={colors.primary} />}
      {error != null && (
        <Text style={styles.notice}>회차 정보를 불러오지 못했어요. 잠시 뒤 다시 열어주세요.</Text>
      )}
      {report && report.totalGames === 0 && (
        <EmptyVault
          report={report}
          onGenerate={() => router.push("/more/generator")}
          onScan={() => router.push("/scan")}
          onTryNumbers={() => router.push("/replay")}
        />
      )}
      {report && stats && (
        <>
          <LastDrawCard report={report} stats={stats} onOpenVault={() => router.push("/mylotto")} />
          <NumberStatsCards
            drawNo={drawNo}
            stats={stats}
            period={period}
            onPeriodChange={setPeriod}
            // 실제 성적보다 먼저 나오면 "샀더라면" 금액이 진짜 당첨금으로 읽힌다.
            afterChecks={
              missed && missed.result.totalPrize > 0 ? (
                <MissedPrizeCard
                  missed={missed}
                  onOpen={() => router.push({ pathname: "/replay", params: { numbers: missed.numbers.join(",") } })}
                  onTryOther={() => router.push("/replay")}
                />
              ) : null
            }
          />
          <Pressable
            style={styles.cta}
            onPress={() => router.push("/more/generator")}
            accessibilityRole="button"
          >
            <Text style={styles.ctaText}>이번 주 번호 뽑으러 가기</Text>
          </Pressable>
          <Pressable
            style={styles.secondary}
            onPress={() => router.push("/more/exclude")}
            accessibilityRole="button"
          >
            <Text style={styles.secondaryText}>이걸 보고 번호 추리기</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** 매주 바뀌는 유일한 칸. 그래서 맨 위다. */
function LastDrawCard({
  report,
  stats,
  onOpenVault,
}: {
  report: WeeklyReport;
  stats: NumberStats;
  onOpenVault: () => void;
}) {
  const matched = report.lastDrawMatched;
  const { games, bestMatch } = stats.lastRoundGames;
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>지난 회차 소식</Text>
      {/* "번호 N개"라고만 쓰면 한 게임에서 N개 맞은 당첨(5등)으로 오해한다. 단위를 문장에
          박고, 그 회차에 실제로 넣은 게임의 결과는 바로 아래 줄에 따로 적는다. */}
      <Text style={styles.lead}>
        {report.lastRound}회 당첨번호 6개 중 내가 고른 적 있는 번호는 {matched.length}개였어요
      </Text>
      {matched.length > 0 && (
        <View style={styles.balls}>
          {matched.map((n) => (
            <LottoBall key={n} number={n} size="small" />
          ))}
        </View>
      )}
      <Text style={styles.rowNote}>
        {games > 0
          ? `${report.lastRound}회에 넣은 내 게임 ${games}개 · 한 게임 최고 ${bestMatch}개 일치`
          : `${report.lastRound}회에 넣은 게임은 없어요`}
      </Text>
      <Pressable onPress={onOpenVault} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.link}>게임별 당첨 결과는 보관함에서 확인 ›</Text>
      </Pressable>
    </View>
  );
}

/** 놓친 당첨금 화면의 결과를 내 보관함 번호로 미리 보여준다. 금액 뒤에 변명을 붙이지 않고 "샀더라면"으로 말한다. */
function MissedPrizeCard({
  missed,
  onOpen,
  onTryOther,
}: {
  missed: MissedPrize;
  onOpen: () => void;
  onTryOther: () => void;
}) {
  const { numbers, result } = missed;
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>💸 놓친 당첨금</Text>
      <Text style={styles.lead}>{result.from}회부터 매주 샀더라면, 내 번호 중 가장 많이 받았을 번호예요</Text>
      <Text style={styles.amount}>
        {result.totalPrize.toLocaleString()}
        <Text style={styles.amountUnit}>원</Text>
      </Text>
      <View style={styles.balls}>
        {numbers.map((n) => (
          <LottoBall key={n} number={n} size="small" />
        ))}
      </View>
      <Text style={styles.rowNote}>
        {result.roundsPlayed.toLocaleString()}회 가운데 {result.hits.length}번 당첨
        {result.best ? ` · 최고 ${result.best.rank}등(${result.best.round}회)` : ""}
      </Text>
      <View style={styles.linkRow}>
        <Pressable onPress={onOpen} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.link}>회차별로 자세히 보기 ›</Text>
        </Pressable>
        <Pressable onPress={onTryOther} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.link}>다른 번호도 넣어보기 ›</Text>
        </Pressable>
      </View>
    </View>
  );
}

/** 보관함이 빈 사람. 표가 빌 수밖에 없어 그 자리를 저장 유도로 쓴다. */
function EmptyVault({
  report,
  onGenerate,
  onScan,
  onTryNumbers,
}: {
  report: WeeklyReport;
  onGenerate: () => void;
  onScan: () => void;
  onTryNumbers: () => void;
}) {
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>아직 저장한 번호가 없어요</Text>
        <Text style={styles.lead}>번호를 저장하면 매주 내 번호로 리포트를 만들어드려요</Text>
        <View style={styles.buttonRow}>
          <Pressable style={[styles.cta, styles.half]} onPress={onGenerate} accessibilityRole="button">
            <Text style={styles.ctaText}>번호 뽑으러 가기</Text>
          </Pressable>
          <Pressable style={[styles.secondary, styles.half]} onPress={onScan} accessibilityRole="button">
            <Text style={styles.secondaryText}>QR 찍기</Text>
          </Pressable>
        </View>
        <Pressable style={styles.secondary} onPress={onTryNumbers} accessibilityRole="button">
          <Text style={styles.secondaryText}>번호 6개 넣고 놓친 당첨금 보기</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>그동안은 전체 통계만</Text>
        <Text style={styles.rowLabel}>최근 {report.recentDraws}회에 많이 나온 번호</Text>
        <View style={styles.balls}>
          {report.hotRecently.map((n) => (
            <LottoBall key={n} number={n} size="small" />
          ))}
        </View>
        <Text style={styles.rowLabel}>오래 안 나온 번호 (전체 회차 기준)</Text>
        <Text style={styles.rowValue}>
          {report.coldestOverall.map((c) => `${c.number}번 ${c.roundsSince}회째`).join(" · ")}
        </Text>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs },
  title: { fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  spinner: { marginTop: spacing.xl },
  notice: { fontSize: 13, color: colors.textSecondary, textAlign: "center", marginTop: spacing.lg },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  cardLabel: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  lead: { fontSize: 15, lineHeight: 22, color: colors.textPrimary, marginTop: spacing.xs },
  // 은행 앱 잔액처럼: 폰 기본 글꼴, 굵고 진한 색, 자릿수 폭이 같은 숫자.
  amount: {
    fontSize: 30,
    lineHeight: 38,
    fontWeight: "800",
    letterSpacing: -0.5,
    fontVariant: ["tabular-nums"],
    color: colors.textPrimary,
  },
  amountUnit: { fontSize: 22, fontWeight: "700" },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: spacing.xs },
  link: { fontSize: 12, color: colors.primary, fontWeight: "600", marginTop: spacing.xs },
  rowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  rowValue: { fontSize: 14, lineHeight: 21, color: colors.textPrimary },
  rowNote: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  linkRow: { flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: spacing.lg },
  buttonRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  half: { flex: 1 },
  cta: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  ctaText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  secondary: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
  },
  secondaryText: { fontSize: 14, fontWeight: "700", color: colors.primary },
});
