import { useMemo } from "react";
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
import { buildWeeklyReport, RECENT_WINDOW, type WeeklyReport } from "@/features/report/weeklyReport";

// 보관함에 있는 내 번호를 이번 주 회차 통계에 겹쳐 읽어주는 화면. 읽기만 한다 - 고를 것도
// 조절할 것도 없다. 2026-11-18에 지운 "번호 분석실"과 같은 통계를 쓰지만 성격이 반대다
// (그쪽은 유저가 가중치를 돌려 번호를 추리는 작업대였다).
//
// **맨 위 "지난 회차 소식" 칸이 이 화면의 심장이다.** 매주 100% 바뀌고 100% 내 얘기라
// 다시 올 이유가 거기서 나온다. 아래 성향 다섯 칸은 몇 주에 걸쳐 천천히 변한다.
//
// 고지문("통계 참고용…")을 일부러 안 넣었다. 그건 예측성 문구를 써놓고 아래에서 변명하는
// 장치인데, 여기서는 예측으로 읽히는 말을 아예 안 쓴다("비었다"·"나올 때가 됐다" 금지).
// 구간 분포를 실제 회차 통계와 나란히 놓지 않는 것도 같은 이유다 - 41~45는 번호가 5개뿐이라
// 원래 적게 나오는데, 비교해 보여주면 "불리하다"는 거짓 읽기를 만든다.
export default function ReportScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const drawNo = useMemo(() => upcomingDrawNo(), []);
  const tickets = useMyLottoTickets((s) => s.tickets);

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
  const games = useMemo(() => Object.values(tickets).map((t) => t.numbers), [tickets]);
  const report = useMemo(() => (draws ? buildWeeklyReport(draws, games) : null), [draws, games]);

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
        />
      )}
      {report && report.totalGames > 0 && (
        <>
          <LastDrawCard report={report} onOpenVault={() => router.push("/mylotto")} />
          <HabitsCard report={report} />
          <Pressable
            style={styles.cta}
            onPress={() => router.push("/more/generator")}
            accessibilityRole="button"
          >
            <Text style={styles.ctaText}>이번 주 번호 뽑으러 가기</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** 매주 바뀌는 유일한 칸. 그래서 맨 위다. */
function LastDrawCard({ report, onOpenVault }: { report: WeeklyReport; onOpenVault: () => void }) {
  const matched = report.lastDrawMatched;
  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>지난 회차 소식</Text>
      {/* "번호 N개"라고만 쓰면 한 게임에서 N개 맞은 당첨(5등)으로 오해한다. 단위를 문장에
          박고, 게임별 실제 결과는 바로 아래 보관함 링크로 보낸다. */}
      <Text style={styles.lead}>
        {report.lastRound}회 당첨번호 6개 중 네가 고른 적 있는 번호는 {matched.length}개였어요
      </Text>
      {matched.length > 0 && (
        <View style={styles.balls}>
          {matched.map((n) => (
            <LottoBall key={n} number={n} size="small" />
          ))}
        </View>
      )}
      <Pressable onPress={onOpenVault} accessibilityRole="button" hitSlop={8}>
        <Text style={styles.link}>게임별 당첨 결과는 보관함에서 확인 ›</Text>
      </Pressable>
    </View>
  );
}

function HabitsCard({ report }: { report: WeeklyReport }) {
  const maxSector = Math.max(...report.sectors.map((s) => s.count), 1);
  const pct = (v: number) => Math.round(v * 100);
  const emptySectors = report.sectors.filter((s) => s.count === 0);

  return (
    <View style={styles.card}>
      <Text style={styles.cardLabel}>네 번호 성향</Text>

      <Text style={styles.rowLabel}>최근 {RECENT_WINDOW}회에 안 나온 번호</Text>
      {report.missingRecently.length > 0 ? (
        <>
          <Text style={styles.rowValue}>네 번호 중 {report.missingRecently.length}개</Text>
          <View style={styles.balls}>
            {report.missingRecently.slice(0, 8).map((n) => (
              <LottoBall key={n} number={n} size="xs" />
            ))}
          </View>
        </>
      ) : (
        <Text style={styles.rowValue}>
          네 번호는 전부 최근 {RECENT_WINDOW}회 안에 나온 적이 있어요
        </Text>
      )}

      {report.coldest.length > 0 && (
        <>
          <Text style={styles.rowLabel}>오래 안 나온 번호 (전체 회차 기준)</Text>
          <Text style={styles.rowValue}>
            {report.coldest.map((c) => `${c.number}번 ${c.roundsSince}회째`).join(" · ")}
          </Text>
          <Text style={styles.rowNote}>
            네 번호에 각각 {report.coldest.map((c) => `${c.myCount}번`).join(", ")} 들어있어요
          </Text>
        </>
      )}

      <Text style={styles.rowLabel}>홀짝</Text>
      <Text style={styles.rowValue}>
        너 짝 {pct(report.myEvenRatio)}% : 홀 {100 - pct(report.myEvenRatio)}%
      </Text>
      <Text style={styles.rowNote}>
        최근 {report.recentDraws}회 실제 짝 {pct(report.drawEvenRatio)}% : 홀{" "}
        {100 - pct(report.drawEvenRatio)}%
      </Text>

      {/* 실제 회차 통계와 나란히 놓지 않는다 - 구간마다 번호 개수가 달라(41~45는 5개)
          비교 자체가 거짓 읽기를 만든다. 내 분포만 보여준다. */}
      <Text style={styles.rowLabel}>구간</Text>
      {report.sectors.map((s) => (
        <View key={s.label} style={styles.sectorRow}>
          <Text style={styles.sectorLabel}>{s.label}</Text>
          <View style={[styles.bar, { flex: Math.max(s.count / maxSector, 0.01) }]} />
          <Text style={styles.sectorCount}>{s.count}개</Text>
        </View>
      ))}
      {emptySectors.length > 0 && (
        <Text style={styles.rowNote}>
          {emptySectors.map((s) => s.label).join(", ")}에서는 고른 적이 없어요
        </Text>
      )}

      <Text style={styles.rowLabel}>연속 번호</Text>
      <Text style={styles.rowValue}>
        {report.totalGames}게임 중 {report.consecutiveGames}게임에 연속 번호
      </Text>
      <Text style={styles.rowNote}>
        최근 {report.recentDraws}회 중 연속이 나온 회차는 {report.consecutiveDraws}번이에요
      </Text>
    </View>
  );
}

/** 보관함이 빈 사람. 성향 칸이 빌 수밖에 없어 그 자리를 저장 유도로 쓴다. */
function EmptyVault({
  report,
  onGenerate,
  onScan,
}: {
  report: WeeklyReport;
  onGenerate: () => void;
  onScan: () => void;
}) {
  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>아직 저장한 번호가 없어요</Text>
        <Text style={styles.lead}>번호를 저장하면 매주 네 번호로 리포트를 만들어드려요</Text>
        <View style={styles.buttonRow}>
          <Pressable style={styles.cta} onPress={onGenerate} accessibilityRole="button">
            <Text style={styles.ctaText}>번호 뽑으러 가기</Text>
          </Pressable>
          <Pressable style={styles.secondary} onPress={onScan} accessibilityRole="button">
            <Text style={styles.secondaryText}>QR 찍기</Text>
          </Pressable>
        </View>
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
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginVertical: spacing.xs },
  link: { fontSize: 12, color: colors.primary, fontWeight: "600", marginTop: spacing.xs },
  rowLabel: {
    fontSize: 13,
    fontWeight: "700",
    color: colors.textPrimary,
    marginTop: spacing.md,
  },
  rowValue: { fontSize: 14, lineHeight: 21, color: colors.textPrimary },
  rowNote: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
  sectorRow: { flexDirection: "row", alignItems: "center", gap: spacing.sm, paddingVertical: 2 },
  sectorLabel: { width: 52, fontSize: 12, color: colors.textSecondary },
  bar: { height: 10, borderRadius: radius.sm, backgroundColor: colors.primary },
  sectorCount: { width: 40, fontSize: 12, color: colors.textSecondary, textAlign: "right" },
  buttonRow: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.sm },
  cta: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  ctaText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
  secondary: {
    flex: 1,
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    alignItems: "center",
  },
  secondaryText: { fontSize: 14, fontWeight: "700", color: colors.primary },
});
