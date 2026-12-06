import { useCallback, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Alert, Pressable, ScrollView, Share, StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useQuery } from "@tanstack/react-query";
import { NumberPicker } from "@/components/NumberPicker";
import { LottoBall } from "@/components/LottoBall";
import { getDrawsForBacktest } from "@/features/backtest/api/backtestDrawsApi";
import { replay, hitDescription, RANK_LABEL, type ReplayHit, type ReplayResult } from "@/features/backtest/replay";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { scheduleDrawReminder } from "@/features/mylotto/drawReminders";
import { registerResultPushSubscription } from "@/features/mylotto/pushSubscription";
import { reportError } from "@/lib/errorLog";
import { logEvent } from "@/lib/analytics";
import { INSTALL_LINK_LINE } from "@/lib/appStoreLink";

const won = (amount: number) => `${amount.toLocaleString()}원`;
import { colors, spacing, radius, cardShadow, numericFont } from "@/constants/theme";

const PICK_COUNT = 6;

// 되짚을 구간. 구간을 넓힐수록 당첨 횟수가 눈에 띄게 늘어 "번호가 아니라 회차 수"라는 게
// 말이 아니라 숫자로 보인다(실측 100회 2.5번 / 300회 7.2번 / 전체 23.1번).
const SPANS: readonly { label: string; rounds: number }[] = [
  { label: "최근 100회", rounds: 100 },
  { label: "최근 300회", rounds: 300 },
  { label: "전체", rounds: Number.POSITIVE_INFINITY },
];

// 등수에 든 회차가 많으면 전부 그리지 않는다. 전 회차를 돌리면 5등만 30번 가까이 나온다.
// 최근 것부터 자르므로 잘려나가는 건 오래된 회차다.
const HIT_LIST_LIMIT = 20;

function fillRest(chosen: readonly number[]): number[] {
  const pool = Array.from({ length: 45 }, (_, i) => i + 1).filter((n) => !chosen.includes(n));
  const picked = [...chosen];
  while (picked.length < PICK_COUNT) {
    picked.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  return picked.sort((a, b) => a - b);
}

export default function ReplayScreen() {
  // 제스처바가 있는 기기에서는 마지막 줄이 그 뒤로 들어가 안 읽힌다.
  const insets = useSafeAreaInsets();
  const { data: draws, isLoading, error } = useQuery({
    queryKey: ["backtest", "draws"],
    queryFn: getDrawsForBacktest,
    staleTime: 60 * 60 * 1000,
  });

  const [selected, setSelected] = useState<number[]>([]);
  // 전체로 시작한다. 실측(982회 기준) 평균 23번 당첨에 최소도 12번이라 누가 열어도 결과가
  // 비어 있지 않다. 100회로 좁히면 200세트 중 13세트가 한 번도 등수에 못 든다.
  const [spanIndex, setSpanIndex] = useState(SPANS.length - 1);
  const [result, setResult] = useState<ReplayResult | null>(null);
  // 지난 회차를 되짚어 보다 "이 번호로 실제로 사 보겠다"가 되는 흐름이라, 저장은 다음 회차로 넣는다.
  const drawNo = useMemo(() => upcomingDrawNo(), []);
  const addTickets = useMyLottoTickets((s) => s.addTickets);
  // 결과는 버튼 아래에 생긴다. 안 옮겨주면 눌러도 화면이 그대로라 아무 일도 안 일어난 줄 안다.
  const scrollRef = useRef<ScrollView>(null);

  const complete = selected.length === PICK_COUNT;

  const start = useCallback(() => {
    if (!draws || !complete) return;
    const { rounds } = SPANS[spanIndex];
    const slice = Number.isFinite(rounds) ? draws.slice(Math.max(0, draws.length - rounds)) : draws;
    setResult(replay(selected, slice));
    logEvent("backtest_run", { span: SPANS[spanIndex].label });
  }, [draws, complete, selected, spanIndex]);

  const save = useCallback(() => {
    const added = addTickets([{ drawNo, numbers: selected, purchaseType: null, purchased: false }], "replay");
    // 저장만 하고 알림을 안 걸던 자리였다 - 아래 알럿은 "추첨 후 알려드려요"라고 말하는데
    // 실제로는 앱을 열어야만 대조가 돌아(useAutoCheckTickets) 한 통도 안 갔다.
    // 스캔 경로와 같은 두 가지를 건다: 추첨 시각 로컬 알림 + 추첨 후 결과 푸시.
    if (added.length > 0) {
      scheduleDrawReminder(drawNo).catch((err) => reportError(err, "replay-reminder"));
      // 산 번호가 아니므로 purchased=false - 서버가 이 값으로 문구를 가른다
      // (안 산 번호에 당첨을 축하하지 않는다).
      registerResultPushSubscription(
        drawNo,
        added.map((numbers) => ({ numbers, type: null })),
        false,
      );
    }
    Alert.alert(
      added.length > 0 ? "보관함에 저장했어요" : "이미 보관함에 있어요",
      added.length > 0
        ? `${drawNo}회로 넣었어요. 추첨 후 결과를 알림으로 알려드려요.`
        : `${drawNo}회에 같은 번호가 이미 저장돼 있어요.`,
    );
  }, [addTickets, drawNo, selected]);

  // 공유 문구에도 "실제로 받은 돈이 아니다"가 반드시 남아야 한다. 금액만 떼어내 퍼지면
  // 화면의 주의문구가 빠진 채로 돌아다녀 사실과 다르게 읽힌다.
  //
  // 다만 "사지 않았으니 받은 돈이 아니에요"처럼 **부정형으로 끝내지 않는다.** 이 화면이
  // 건드리는 감정은 "그때 샀더라면"이라는 아쉬움인데, 변명하듯 끝내면 그게 식는다.
  // 그래서 **"샀더라면"이라는 가정법 자체를 정직 장치로 쓴다** - 그 말이 이미 "안 샀다"를
  // 품고 있어서, 아쉬움을 살리면서도 번 돈으로 읽히지 않는다. 오해의 여지를 없애는
  // 한 줄은 따로 떼어 남긴다(붙여 쓰면 금액 뒤에 묻힌다).
  const share = useCallback(async () => {
    if (!result) return;
    logEvent("replay_share", { span: SPANS[spanIndex].label });
    const lines = [
      `내 번호 ${selected.join(", ")}`,
      `${SPANS[spanIndex].label} 회차를 전부 샀더라면 ${result.roundsPlayed}회 중 ${result.hits.length}번 당첨`,
    ];
    if (result.best) {
      lines.push(
        `최고 기록은 ${result.best.round}회 ${RANK_LABEL[result.best.rank]}` +
          (result.best.prizeKnown ? ` ${won(result.best.prize)}` : ""),
      );
    }
    lines.push(
      `다 합치면 ${won(result.totalPrize)}... 그때 살걸.`,
      "",
      "(실제로 산 건 아니에요 - 지난 회차에 내 번호를 넣어본 결과예요)",
      "",
      "당신 번호였다면 얼마였을까요? 복권명당 '놓친 당첨금'",
      INSTALL_LINK_LINE,
    );
    await Share.share({ message: lines.join("\n") });
  }, [result, selected, spanIndex]);

  // 번호나 구간을 바꾸면 지난 결과는 더 이상 그 번호의 것이 아니다.
  const pick = useCallback((next: number[]) => {
    setSelected(next);
    setResult(null);
  }, []);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
        <Text style={styles.muted}>지난 회차를 불러오는 중이에요</Text>
      </View>
    );
  }

  if (error || !draws) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>회차를 불러오지 못했어요. 잠시 뒤 다시 열어주세요.</Text>
      </View>
    );
  }

  return (
    <ScrollView
      ref={scrollRef}
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <View style={styles.header}>
        <Text style={styles.title}>내 번호가 놓친 당첨금</Text>
        <Text style={styles.subtitle}>
          번호 6개를 고르면 그 번호로 지난 회차를 전부 샀다고 치고 얼마를 받았을지 계산해 드려요.
        </Text>
      </View>

      <View style={styles.card}>
        <View style={styles.chosenRow}>
          {Array.from({ length: PICK_COUNT }, (_, i) =>
            selected[i] ? (
              <LottoBall key={selected[i]} number={selected[i]} size="small" />
            ) : (
              <View key={`empty-${i}`} style={styles.emptyBall} />
            ),
          )}
        </View>
        <Text style={styles.count}>
          {selected.length} / {PICK_COUNT}
        </Text>
      </View>

      <View style={styles.card}>
        <NumberPicker selected={selected} onChange={pick} max={PICK_COUNT} />
      </View>

      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.secondaryButton, complete && styles.buttonDisabled]}
          onPress={() => pick(fillRest(selected))}
          disabled={complete}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>나머지 자동</Text>
        </Pressable>
        <Pressable
          style={[styles.secondaryButton, selected.length === 0 && styles.buttonDisabled]}
          onPress={() => pick([])}
          disabled={selected.length === 0}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>지우기</Text>
        </Pressable>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>얼마나 거슬러 갈까요</Text>
        <View style={styles.chips}>
          {SPANS.map((s, i) => {
            const active = i === spanIndex;
            return (
              <Pressable
                key={s.label}
                onPress={() => {
                  setSpanIndex(i);
                  setResult(null);
                }}
                style={[styles.chip, active && styles.chipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{s.label}</Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <Pressable
        style={[styles.primaryButton, !complete && styles.buttonDisabled]}
        onPress={start}
        disabled={!complete}
        accessibilityRole="button"
      >
        <Text style={styles.primaryButtonText}>돌려보기</Text>
      </Pressable>

      {result && (
        <View
          style={styles.results}
          onLayout={(e) => scrollRef.current?.scrollTo({ y: e.nativeEvent.layout.y, animated: true })}
        >
          <Results result={result} ticket={selected} />
        </View>
      )}

      {/* 저장·공유는 결과 "아래"에 둔다. 예전엔 돌려보기 버튼 바로 밑에 있었는데, 결과가
          뜨면 그쪽으로 자동 스크롤되면서 저장 버튼이 화면 위로 밀려 사라졌다 - "17만원을
          놓쳤구나" 하고 마음이 움직인 바로 그 순간에 저장할 방법이 눈앞에 없었던 셈이다.
          이 화면은 체류 3분 47초로 앱에서 가장 오래 붙잡는데 보관함까지 닿는 사람은
          11%뿐이다(2026-12-06 측정). */}
      <View style={styles.buttonRow}>
        <Pressable
          style={[styles.secondaryButton, !complete && styles.buttonDisabled]}
          onPress={save}
          disabled={!complete}
          accessibilityRole="button"
        >
          <Text style={styles.secondaryButtonText}>이 번호 보관함에 저장</Text>
        </Pressable>
        {result && (
          <Pressable style={styles.secondaryButton} onPress={share} accessibilityRole="button">
            <Text style={styles.secondaryButtonText}>결과 공유하기</Text>
          </Pressable>
        )}
      </View>
      {complete && (
        // 누를 이유를 누르기 전에 보여준다. 전에는 저장을 누른 뒤에야 알럿으로 알려줬다.
        <Text style={styles.saveHint}>저장하면 토요일 추첨 뒤에 결과를 알림으로 알려드려요.</Text>
      )}

      <Text style={styles.disclaimer}>
        실제로 있었던 회차 결과로 맞춰본 금액이에요. 그때 사지 않았다면 받을 수 있는 돈은 아니에요. 번호를 바꿔도
        금액은 비슷하게 나와요 - 당첨을 늘리는 건 번호가 아니라 회차 수예요. 로또는 회차마다 독립이라 지난 기록이
        다음 회차를 바꾸지는 못해요.
      </Text>
    </ScrollView>
  );
}

function Results({ result, ticket }: { result: ReplayResult; ticket: readonly number[] }) {
  const { best, hits, rankCounts, prizeByRank, unknownByRank, prizeUnknownCount, totalPrize, roundsPlayed, from, to } =
    result;
  const total = hits.length;

  const ranks = useMemo(
    () => ([1, 2, 3, 4, 5] as const).filter((r) => rankCounts[r] > 0),
    [rankCounts],
  );

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.cardLabel}>최고 기록</Text>
        {best ? (
          <>
            <View style={styles.bestRow}>
              <Text style={styles.bestRank}>{RANK_LABEL[best.rank]}</Text>
              <Text style={styles.bestDetail}>
                {best.prizeKnown ? won(best.prize) : "금액 미확인"}
              </Text>
            </View>
            <Text style={styles.note}>
              {best.round}회 · {hitDescription(best)}
              {best.drawDate ? ` · ${best.drawDate} 추첨` : ""}
            </Text>
            <HitBalls hit={best} ticket={ticket} />
          </>
        ) : (
          <Text style={styles.muted}>
            이 구간에서는 한 번도 당첨되지 않았어요. 구간을 늘리면 거의 나옵니다.
          </Text>
        )}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>
          {from}~{to}회 · {roundsPlayed.toLocaleString()}회 돌려본 결과
        </Text>
        <View style={styles.totalRow}>
          <Text style={styles.total}>{totalPrize.toLocaleString()}</Text>
          <Text style={styles.totalUnit}>원</Text>
        </View>
        <Text style={styles.note}>{total.toLocaleString()}번 당첨됐어요.</Text>
        {ranks.map((r) => (
          <View key={r} style={styles.row}>
            <Text style={styles.rowLabel}>
              {RANK_LABEL[r]} · {rankCounts[r].toLocaleString()}번
            </Text>
            <Text style={styles.rowValue}>
              {/* 금액을 모르는 회차를 0원으로 보여주면 1등을 맞혔는데 0원이 된다. */}
              {unknownByRank[r] === rankCounts[r]
                ? "금액 미확인"
                : unknownByRank[r] > 0
                  ? `${won(prizeByRank[r])} + ${unknownByRank[r]}회 미확인`
                  : won(prizeByRank[r])}
            </Text>
          </View>
        ))}
        {prizeUnknownCount > 0 && (
          <Text style={styles.note}>
            이 중 {prizeUnknownCount}회차는 1~3등 1인 당첨금이 공개되지 않아 합계에서 빠졌어요(추첨 직후이거나 공개
            데이터가 없는 회차예요). 0원을 받았다는 뜻이 아니에요.
          </Text>
        )}
        {total === 0 && <Text style={styles.muted}>당첨된 회차가 없었어요.</Text>}
      </View>

      {hits.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>당첨된 회차</Text>
          {hits.slice(0, HIT_LIST_LIMIT).map((hit) => (
            <View key={hit.round} style={styles.hitItem}>
              <View style={styles.row}>
                <Text style={styles.rowLabel}>
                  {hit.round}회 {hit.drawDate ? `· ${hit.drawDate}` : ""}
                </Text>
                <Text style={styles.rowValue}>
                  {RANK_LABEL[hit.rank]} · {hit.prizeKnown ? won(hit.prize) : "금액 미확인"}
                </Text>
              </View>
              <HitBalls hit={hit} ticket={ticket} />
            </View>
          ))}
          {hits.length > HIT_LIST_LIMIT && (
            <Text style={styles.note}>
              최근 {HIT_LIST_LIMIT}회차만 보여드려요. 그 전에도 {hits.length - HIT_LIST_LIMIT}번 더 당첨됐어요.
            </Text>
          )}
        </View>
      )}
    </>
  );
}

/** 그 회차 당첨번호. 내 번호와 겹친 공만 진하게 둔다. */
function HitBalls({ hit, ticket }: { hit: ReplayHit; ticket: readonly number[] }) {
  return (
    <View style={styles.balls}>
      {hit.winningNumbers.map((n) => (
        <View key={n} style={ticket.includes(n) ? undefined : styles.ballMissed}>
          <LottoBall number={n} size="small" />
        </View>
      ))}
      {hit.bonusMatched && hit.bonus !== undefined && (
        <>
          <Text style={styles.plus}>+</Text>
          <LottoBall number={hit.bonus} size="small" isBonus />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.md, gap: spacing.md },
  center: { alignItems: "center", justifyContent: "center", padding: spacing.xl, gap: spacing.sm },
  header: { gap: spacing.xs },
  title: { fontSize: 20, fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.sm,
    ...cardShadow,
  },
  cardLabel: { fontSize: 14, fontWeight: "700", color: colors.textPrimary },
  chosenRow: { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: spacing.xs },
  emptyBall: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: "dashed",
    borderColor: colors.border,
  },
  count: { textAlign: "center", fontSize: 13, color: colors.textSecondary },
  chips: { flexDirection: "row", gap: spacing.sm },
  chip: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 13, fontWeight: "700", color: colors.textSecondary },
  chipTextActive: { color: "#FFFFFF" },
  buttonRow: { flexDirection: "row", gap: spacing.sm },
  primaryButton: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: "center",
  },
  primaryButtonText: { color: "#FFFFFF", fontSize: 16, fontWeight: "700" },
  secondaryButton: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.sm + 2,
    alignItems: "center",
  },
  secondaryButtonText: { color: colors.primary, fontSize: 15, fontWeight: "700" },
  buttonDisabled: { opacity: 0.4 },
  saveHint: { fontSize: 12, color: colors.textSecondary, textAlign: "center" },
  results: { gap: spacing.md },
  bestRow: { flexDirection: "row", alignItems: "baseline", gap: spacing.sm },
  bestRank: { fontSize: 30, fontWeight: "700", color: colors.primary, ...numericFont },
  bestDetail: { fontSize: 14, fontWeight: "700", color: colors.textPrimary, ...numericFont },
  totalRow: { flexDirection: "row", alignItems: "flex-end", gap: spacing.xs },
  total: { fontSize: 30, fontWeight: "700", color: colors.textPrimary, ...numericFont },
  totalUnit: { fontSize: 14, color: colors.textSecondary, paddingBottom: 5 },
  balls: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: spacing.xs },
  ballMissed: { opacity: 0.25 },
  plus: { fontSize: 13, color: colors.textSecondary, paddingHorizontal: 2 },
  hitItem: { gap: spacing.xs, paddingTop: spacing.sm, borderTopWidth: 1, borderTopColor: colors.border },
  row: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  rowLabel: { fontSize: 13, color: colors.textSecondary },
  rowValue: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, ...numericFont },
  note: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  muted: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  disclaimer: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
});
