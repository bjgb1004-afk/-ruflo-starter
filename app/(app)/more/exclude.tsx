import { useCallback, useMemo, useState } from "react";
import { ActivityIndicator, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { useQuery } from "@tanstack/react-query";
import { LottoBall } from "@/components/LottoBall";
import { NumberPicker } from "@/components/NumberPicker";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useResponsive, getResponsiveFontSize } from "@/utils/responsive";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { totalCombinations } from "@/features/backtest/pascal";
import { KOREA_LOTTO_6_45 } from "@/features/backtest/types";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { GeneratorActions } from "@/features/generator/components/GeneratorActions";
import { recordGeneratedTickets } from "@/features/generator/recordGeneratedTickets";
import { PickableGame } from "@/features/generator/components/PickableGame";
import { useDrawGate } from "@/features/generator/useDrawGate";
import { useGamePicks } from "@/features/generator/useGamePicks";
import { saveGamesToVault } from "@/features/mylotto/saveGames";
import {
  MAX_FIXED,
  SECTORS,
  buildPool,
  conditionFilters,
  countRemaining,
  pickGames,
  toggleNumber,
  type ExcludeConditions,
} from "@/features/exclude/excludePicker";
import { logEvent } from "@/lib/analytics";
import { INSTALL_LINK_LINE } from "@/lib/appStoreLink";

// "쓰기 싫은 번호를 빼고 뽑는다."
//
// 이 화면의 핵심은 **남은 조합 수**다. 조건을 조일 때마다 숫자가 줄어드는 게 눈에 보이고,
// 너무 많이 빼면 0이 되는 것까지 정직하게 보여준다. 그 숫자는 추정이 아니라 정확한 값이다 -
// countRemaining이 814만 개를 다 만들지 않고 파스칼 삼각형식으로 세고, 우리가 쓰는
// 조건(번호·구간·최근 제외, 꼭 넣기, 홀짝, 합계)은 마침 그 셈으로 정확히 표현되는 것들이다.
//
// 가중치는 없다. 2026-11-18에 지운 "번호 분석실"이 어려웠던 건 가중치 8종을 돌리게 한 것
// 때문이었다. 여기서는 유저가 뺀 것만 빠지고, 남은 것 안에서는 전부 똑같이 뽑힌다.
//
// "유리한 조합"이라고 말하지 않는다. 조건은 조합의 모양을 고를 뿐 확률을 바꾸지 않는다.
const RULE = KOREA_LOTTO_6_45;
const EXCLUDE_SOURCE = "exclude";
const GAMES_PER_PICK = 5;
const TOTAL = totalCombinations(RULE);

/**
 * 최근 몇 회차를 뺄지. 10회를 넘기면 남는 번호가 급격히 줄어(45개 중 33개쯤이 이미 나왔다)
 * 조합이 거의 없어진다 - 그래서 10회에서 끊는다. 실제로 몇 개가 남는지는 화면이 센다.
 */
const RECENT_OPTIONS: readonly { label: string; value: number }[] = [
  { label: "안 뺌", value: 0 },
  { label: "최근 3회", value: 3 },
  { label: "최근 5회", value: 5 },
  { label: "최근 8회", value: 8 },
  { label: "최근 10회", value: 10 },
];

/** 홀짝 칸. 6개를 뽑으니 홀수 개수만 정하면 짝수는 따라 정해진다. */
const ODD_OPTIONS: readonly { label: string; value: readonly [number, number] | null }[] = [
  { label: "상관없음", value: null },
  { label: "6:0", value: [6, 0] },
  { label: "5:1", value: [5, 1] },
  { label: "4:2", value: [4, 2] },
  { label: "3:3", value: [3, 3] },
  { label: "2:4", value: [2, 4] },
  { label: "1:5", value: [1, 5] },
  { label: "0:6", value: [0, 6] },
];

/** 합계 칸. 6/45의 합계는 21~255이고, 과거 회차는 대부분 100~180 사이에 모여 있다. */
const SUM_OPTIONS: readonly { label: string; value: readonly [number, number] | null }[] = [
  { label: "상관없음", value: null },
  { label: "100 미만", value: [21, 99] },
  { label: "100~140", value: [100, 140] },
  { label: "141~180", value: [141, 180] },
  { label: "180 초과", value: [181, 255] },
];

const ENDINGS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0];

const BOARD_MODES = [
  { id: "exclude", label: "뺄 번호" },
  { id: "fix", label: "꼭 넣을 번호" },
] as const;

export default function ExcludeScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const drawNo = useMemo(() => upcomingDrawNo(), []);

  const {
    data: draws,
    isLoading,
    error,
  } = useQuery({
    queryKey: ["backtest", "draws"],
    queryFn: getDrawsForBacktest,
    staleTime: 60 * 60 * 1000,
  });

  const [conditions, setConditions] = useState<ExcludeConditions>({
    recentDraws: 0,
    excludedSectors: [],
    excludedEndings: [],
    oddEven: null,
    sumRange: null,
    excluded: [],
    fixed: [],
  });
  const [boardMode, setBoardMode] = useState<"exclude" | "fix">("exclude");
  const [games, setGames] = useState<number[][]>([]);
  // 조건이 아주 좁아 마지막 뽑기에서 5게임을 못 채웠다. 더 눌러도 나올 게 없다.
  const [ranDry, setRanDry] = useState(false);
  const picks = useGamePicks(games);
  // 첫 5게임은 늘 공짜다(다른 코너가 열자마자 5게임을 보여주는 것과 같다). 광고를 걸면
  // (REWARDED_PLACES) 그 다음 "더 뽑기"부터 걸린다.
  const gate = useDrawGate("exclude", EXCLUDE_SOURCE, drawNo, `${GAMES_PER_PICK}게임`);

  const pool = useMemo(() => (draws ? buildPool(draws, conditions) : []), [draws, conditions]);
  const filters = useMemo(() => conditionFilters(conditions), [conditions]);
  // 조건을 만질 때마다 다시 센다. 풀이 커도 즉시 끝나는 셈이라 부담이 없다.
  const remaining = useMemo(
    () => (draws ? countRemaining(pool, filters, conditions.fixed) : 0),
    [draws, filters, pool, conditions.fixed],
  );

  // 조건이 바뀌면 이미 뽑아둔 번호는 그 조건으로 뽑은 게 아니다 - 지워서 섞이지 않게 한다.
  const update = useCallback((patch: Partial<ExcludeConditions>) => {
    setGames([]);
    setRanDry(false);
    setConditions((c) => ({ ...c, ...patch }));
  }, []);

  // 최근 회차·구간 조건 때문에 이미 빠진 번호. 번호판에서 흐리게 보여준다.
  const faded = useMemo(
    () => (draws ? Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !pool.includes(n)) : []),
    [draws, pool],
  );

  const pressNumber = useCallback(
    (n: number) => update(toggleNumber(conditions, n, boardMode)),
    [update, conditions, boardMode],
  );

  const toggleSector = useCallback((label: string) => {
    setGames([]);
    setRanDry(false);
    setConditions((c) => ({
      ...c,
      excludedSectors: c.excludedSectors.includes(label)
        ? c.excludedSectors.filter((l) => l !== label)
        : [...c.excludedSectors, label],
    }));
  }, []);

  // 앞서 뽑은 것 아래에 붙인다. 전에는 "다시 뽑기"가 앞 번호를 지워서, 마음에 들던 번호가
  // 한 번 누른 것으로 사라졌다. 겹친 게 나올 수 있어 넉넉히 뽑아 거른다.
  const pick = useCallback(() => {
    const seen = new Set(games.map((g) => g.join(",")));
    const fresh = pickGames(pool, filters, games.length + GAMES_PER_PICK, Math.random, conditions.fixed)
      .filter((g) => !seen.has(g.join(",")))
      .slice(0, GAMES_PER_PICK);
    setRanDry(fresh.length < GAMES_PER_PICK);
    if (fresh.length === 0) return;
    setGames([...games, ...fresh]);
    recordGeneratedTickets(EXCLUDE_SOURCE, drawNo, fresh);
    logEvent("number_generate", { source: EXCLUDE_SOURCE, game_count: fresh.length });
  }, [games, pool, filters, drawNo, conditions.fixed]);

  // 뽑을 수 있는 조합을 이미 다 보여줬으면 광고를 보여주고 빈손으로 끝내면 안 된다.
  const exhausted = games.length > 0 && (ranDry || games.length >= remaining);

  const save = useCallback(() => {
    saveGamesToVault({ drawNo, games: picks.chosen, source: "generator-exclude", purchased: false });
  }, [picks.chosen, drawNo]);

  const share = useCallback(async () => {
    logEvent("generator_share", { source: EXCLUDE_SOURCE });
    const lines = picks.chosen.map((g, i) => `${i + 1}. ${g.join(", ")}`).join("\n");
    await Share.share({
      message: `${drawNo}회 내 조건으로 뽑은 번호\n${lines}\n\n${INSTALL_LINK_LINE}`,
    });
  }, [picks.chosen, drawNo]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: getResponsiveFontSize(20, breakpoint) }]}>
          {drawNo}회 번호 제외 뽑기
        </Text>
        <Text style={styles.subtitle}>
          쓰기 싫은 번호를 빼고, 남은 것 안에서만 뽑아요. 남은 것끼리는 전부 똑같이 뽑혀요.
        </Text>
        <Pressable onPress={() => router.push("/ticket-entry")} accessibilityRole="button" hitSlop={8}>
          <Text style={styles.link}>✍️ 번호 6개를 내가 직접 고르기 ›</Text>
        </Pressable>
      </View>

      {isLoading && <ActivityIndicator style={styles.spinner} color={colors.primary} />}
      {error != null && (
        <Text style={styles.notice}>회차 정보를 불러오지 못했어요. 잠시 뒤 다시 열어주세요.</Text>
      )}

      {draws && (
        <>
          <View style={styles.card}>
            <Text style={styles.cardLabel}>번호 직접 누르기</Text>
            <ChipRow
              options={BOARD_MODES.map((m) => ({ label: m.label, selected: m.id === boardMode }))}
              onPress={(i) => setBoardMode(BOARD_MODES[i].id)}
            />
            <Text style={styles.boardHint}>
              {boardMode === "exclude"
                ? `누른 번호는 안 나와요 · 뺀 번호 ${conditions.excluded.length}개`
                : `누른 번호는 모든 게임에 들어가요 · ${conditions.fixed.length} / ${MAX_FIXED}개`}
            </Text>
            <NumberPicker
              selected={conditions.fixed}
              crossed={conditions.excluded}
              faded={faded}
              onPressNumber={pressNumber}
            />
            {conditions.excluded.length + conditions.fixed.length > 0 && (
              <Pressable onPress={() => update({ excluded: [], fixed: [] })} accessibilityRole="button" hitSlop={8}>
                <Text style={styles.link}>번호판 지우기</Text>
              </Pressable>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>최근 나온 번호 빼기</Text>
            <ChipRow
              options={RECENT_OPTIONS.map((o) => ({
                label: o.label,
                selected: conditions.recentDraws === o.value,
              }))}
              onPress={(i) => update({ recentDraws: RECENT_OPTIONS[i].value })}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>구간 빼기</Text>
            <ChipRow
              options={SECTORS.map((s) => ({
                label: s.label,
                selected: conditions.excludedSectors.includes(s.label),
              }))}
              onPress={(i) => toggleSector(SECTORS[i].label)}
            />
            <Text style={styles.note}>누른 구간이 빠져요.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>끝수 빼기</Text>
            <ChipRow
              options={ENDINGS.map((e) => ({
                label: `${e}끝`,
                selected: conditions.excludedEndings.includes(e),
              }))}
              onPress={(i) => {
                const e = ENDINGS[i];
                const now = conditions.excludedEndings;
                update({ excludedEndings: now.includes(e) ? now.filter((x) => x !== e) : [...now, e] });
              }}
            />
            <Text style={styles.note}>끝자리가 같은 번호가 한 번에 빠져요. 3끝이면 3, 13, 23, 33, 43이에요.</Text>
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>홀짝 (홀수 : 짝수)</Text>
            <ChipRow
              options={ODD_OPTIONS.map((o) => ({
                label: o.label,
                selected: sameTuple(conditions.oddEven, o.value),
              }))}
              onPress={(i) => update({ oddEven: ODD_OPTIONS[i].value })}
            />
          </View>

          <View style={styles.card}>
            <Text style={styles.cardLabel}>여섯 개를 더한 값</Text>
            <ChipRow
              options={SUM_OPTIONS.map((o) => ({
                label: o.label,
                selected: sameTuple(conditions.sumRange, o.value),
              }))}
              onPress={(i) => update({ sumRange: SUM_OPTIONS[i].value })}
            />
          </View>

          <View style={styles.summary}>
            <Text style={styles.summaryLine}>쓸 수 있는 번호 {pool.length}개</Text>
            <Text style={styles.summaryBig}>남은 조합 {remaining.toLocaleString()}가지</Text>
            <Text style={styles.summaryNote}>
              6개를 고르는 방법 {TOTAL.toLocaleString()}가지 중 {percent(remaining)}예요.
            </Text>
          </View>

          {remaining === 0 ? (
            <Text style={styles.empty}>
              조건을 만족하는 조합이 하나도 없어요. 위에서 뭔가를 풀어주세요.
            </Text>
          ) : games.length === 0 ? (
            <Pressable style={styles.cta} onPress={pick} accessibilityRole="button">
              <Text style={styles.ctaText}>{GAMES_PER_PICK}게임 뽑기</Text>
            </Pressable>
          ) : (
            <>
              <View style={styles.card}>
                {games.map((g, i) => (
                  <PickableGame key={g.join(",")} picked={picks.isPicked(g)} onToggle={() => picks.toggle(g)}>
                    <View style={styles.game}>
                      <Text style={styles.letter}>{i + 1}</Text>
                      <View style={styles.balls}>
                        {g.map((n) => (
                          <LottoBall key={n} number={n} size="small" />
                        ))}
                      </View>
                    </View>
                  </PickableGame>
                ))}
                {exhausted && (
                  <Text style={styles.note}>이 조건으로 찾을 수 있는 {games.length}게임을 전부 보여드렸어요.</Text>
                )}
              </View>
              <GeneratorActions
                drawn={games.length}
                drawing={gate.drawing || exhausted}
                drawLabel={exhausted ? "더 뽑을 조합이 없어요" : gate.label}
                onDraw={() => gate.draw(pick)}
                onSave={save}
                onShare={share}
                pickedCount={picks.pickedCount}
                promoteAfter={0}
              />
            </>
          )}
        </>
      )}
    </ScrollView>
  );
}

function percent(remaining: number): string {
  if (remaining === 0) return "0%";
  const pct = (remaining / TOTAL) * 100;
  // 0.1%보다 작아지면 소수점 한 자리로는 전부 "0.0%"가 되어 조여지는 게 안 보인다.
  return pct < 0.1 ? `${pct.toFixed(4)}%` : `${pct.toFixed(1)}%`;
}

function sameTuple(
  a: readonly [number, number] | null,
  b: readonly [number, number] | null,
): boolean {
  if (a === null || b === null) return a === b;
  return a[0] === b[0] && a[1] === b[1];
}

function ChipRow({
  options,
  onPress,
}: {
  options: readonly { label: string; selected: boolean }[];
  onPress: (index: number) => void;
}) {
  return (
    <View style={styles.chipRow}>
      {options.map((o, i) => (
        <Pressable
          key={o.label}
          style={[styles.chip, o.selected && styles.chipOn]}
          onPress={() => onPress(i)}
          accessibilityRole="button"
        >
          <Text style={o.selected ? styles.chipTextOn : styles.chipText}>{o.label}</Text>
        </Pressable>
      ))}
    </View>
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
  note: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs },
  link: { fontSize: 13, color: colors.primary, fontWeight: "600", marginTop: spacing.xs },
  boardHint: { fontSize: 12, color: colors.textSecondary, marginVertical: spacing.xs },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: spacing.xs },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipOn: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "600", color: colors.textSecondary },
  chipTextOn: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    borderWidth: 1,
    borderColor: colors.primary,
  },
  summaryLine: { fontSize: 13, color: colors.textSecondary },
  summaryBig: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  summaryNote: { fontSize: 12, lineHeight: 18, color: colors.textMuted },
  empty: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.textPrimary,
    textAlign: "center",
    paddingVertical: spacing.md,
  },
  game: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 2 },
  letter: { width: 22, fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
  cta: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: "center",
  },
  ctaText: { fontSize: 15, fontWeight: "700", color: "#FFFFFF" },
});
