import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LottoBall } from "@/components/LottoBall";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { GeneratorActions } from "@/features/generator/components/GeneratorActions";
import { PickableGame } from "@/features/generator/components/PickableGame";
import { recordGeneratedTickets } from "@/features/generator/recordGeneratedTickets";
import { useGamePicks } from "@/features/generator/useGamePicks";
import { BallMachine } from "@/features/machine/components/BallMachine";
import { AIR_FROM, STAGE, prepareMachinePlan, shuffledLabels, type MachinePlan } from "@/features/machine/machinePlan";
import { saveGamesToVault } from "@/features/mylotto/saveGames";
import { logEvent } from "@/lib/analytics";
import { INSTALL_LINK_LINE } from "@/lib/appStoreLink";
import { getResponsiveFontSize, useResponsive } from "@/utils/responsive";

// 로또 추첨기. 토요일 추첨 방송과 같은 순서로 공이 나온다: 투입구 → 바람으로 섞기 → 고리가
// 꼭대기에서 하나씩 잡기 → S자 진열대 → 여섯 개 뒤에 보너스.
//
// 분석도 조건도 없다. 보는 재미가 전부인 화면이라 설명을 붙이지 않는다. 한 판이 한 게임이고,
// 뽑은 번호는 아래에 쌓인다. "더 뽑기"에 광고를 걸지 않는다 - 다른 화면은 5게임에 한 번이지만
// 여기는 한 게임마다 눌러야 해서, 걸면 누를 때마다 광고가 된다.
const MACHINE_SOURCE = "machine";
const STUDIO_PAD = 10;

interface Round {
  id: number;
  plan: MachinePlan;
  labels: number[];
}

const ORDINAL = ["첫 번째", "두 번째", "세 번째", "네 번째", "다섯 번째", "여섯 번째"];

let roundId = 0;
/** 나온 순서대로 번호 6개, 그리고 보너스. */
const drawnOrder = (r: Round) => r.plan.picks.map((b) => r.labels[b]);

export default function MachineScreen() {
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const stageWidth = Math.min(windowWidth - spacing.lg * 2, 420) - STUDIO_PAD * 2;
  const drawNo = useMemo(() => upcomingDrawNo(), []);

  const clock = useRef(new Animated.Value(0)).current;
  const fade = useRef(new Animated.Value(0)).current;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const next = useRef<Round | null>(null);
  /** 지금 도는 판. 새 판을 채우는 짧은 사이에 "바로 결과"를 눌러 지난 판이 또 저장되는 걸 막는다. */
  const playing = useRef<Round | null>(null);
  const cancelPrepare = useRef<() => void>(() => {});
  /** 다음 판을 눌렀는데 아직 계산이 안 끝났을 때, 끝나면 이걸 부른다. */
  const waiting = useRef<((r: Round) => void) | null>(null);

  const [round, setRound] = useState<Round | null>(null);
  const [phase, setPhase] = useState<"ready" | "running" | "done">("ready");
  /** 지금까지 받침대에 도착한 공 수. */
  const [landed, setLanded] = useState(0);
  const [mixing, setMixing] = useState(false);
  const [games, setGames] = useState<number[][]>([]);
  const picks = useGamePicks(games);

  const prepare = useCallback(() => {
    cancelPrepare.current();
    cancelPrepare.current = prepareMachinePlan(Math.random, (plan) => {
      const r: Round = { id: ++roundId, plan, labels: shuffledLabels(Math.random) };
      const take = waiting.current;
      waiting.current = null;
      if (take) take(r);
      else next.current = r;
    });
  }, []);

  useEffect(() => {
    waiting.current = (r) => {
      setRound(r);
      Animated.timing(fade, { toValue: 1, duration: 160, useNativeDriver: true }).start();
    };
    prepare();
    const pending = timers.current;
    return () => {
      cancelPrepare.current();
      pending.forEach(clearTimeout);
      clock.stopAnimation();
    };
  }, [clock, fade, prepare]);

  const finish = useCallback(
    (r: Round) => {
      if (playing.current !== r) return;
      playing.current = null;
      timers.current.forEach(clearTimeout);
      timers.current.length = 0;
      const game = drawnOrder(r).slice(0, 6).sort((a, b) => a - b);
      setLanded(r.plan.picks.length);
      setPhase("done");
      setGames((g) => [game, ...g.filter((x) => x.join() !== game.join())]);
      recordGeneratedTickets(MACHINE_SOURCE, drawNo, [game]);
      logEvent("number_generate", { source: MACHINE_SOURCE, game_count: 1 });
      AccessibilityInfo.announceForAccessibility(`뽑은 번호 ${game.join(", ")}`);
      // 다음 판을 미리 만들어 두면 "한 번 더"를 눌렀을 때 바로 돈다.
      prepare();
    },
    [drawNo, prepare],
  );

  const play = useCallback(
    async (r: Round) => {
      playing.current = r;
      setLanded(0);
      setMixing(false);
      setPhase("running");
      if (await AccessibilityInfo.isReduceMotionEnabled()) {
        clock.setValue(r.plan.duration);
        finish(r);
        return;
      }
      timers.current.push(setTimeout(() => setMixing(true), AIR_FROM * 1000));
      r.plan.arrivals.forEach((at, i) => {
        timers.current.push(
          setTimeout(() => {
            setLanded(i + 1);
            void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
          }, at * 1000),
        );
      });
      Animated.timing(clock, {
        toValue: r.plan.duration,
        duration: r.plan.duration * 1000,
        easing: Easing.linear,
        useNativeDriver: true,
      }).start(({ finished }) => finished && finish(r));
    },
    [clock, finish],
  );

  const start = useCallback(() => {
    if (!round || phase === "running") return;
    if (phase === "ready") {
      void play(round);
      return;
    }
    // 지난 판의 공을 거두고 새 판을 채운다.
    setPhase("running");
    setLanded(0);
    setMixing(false);
    const swap = (fresh: Round) => {
      clock.setValue(0);
      setRound(fresh);
      Animated.timing(fade, { toValue: 1, duration: 170, useNativeDriver: true }).start(() => void play(fresh));
    };
    Animated.timing(fade, { toValue: 0, duration: 130, useNativeDriver: true }).start(() => {
      const fresh = next.current;
      next.current = null;
      if (fresh) swap(fresh);
      else waiting.current = swap;
    });
  }, [round, phase, play, clock, fade]);

  const skip = useCallback(() => {
    const r = playing.current;
    if (!r) return;
    clock.stopAnimation();
    clock.setValue(r.plan.duration);
    finish(r);
  }, [clock, finish]);

  const save = useCallback(() => {
    void saveGamesToVault({ drawNo, games: picks.chosen, source: "generator-machine", purchased: false });
  }, [picks.chosen, drawNo]);

  const share = useCallback(async () => {
    logEvent("generator_share", { source: MACHINE_SOURCE });
    const lines = picks.chosen.map((g, i) => `${i + 1}. ${g.join(", ")}`).join("\n");
    await Share.share({ message: `${drawNo}회 로또 추첨기로 뽑은 번호\n${lines}\n\n${INSTALL_LINK_LINE}` });
  }, [picks.chosen, drawNo]);

  const out = round ? drawnOrder(round) : [];
  const status =
    phase === "running"
      ? landed === 0
        ? mixing
          ? "공을 섞고 있어요"
          : "공 45개를 넣고 있어요"
        : landed <= 6
          ? `${ORDINAL[landed - 1]} 번호 ${out[landed - 1]}번`
          : `보너스 번호 ${out[6]}번`
      : phase === "done"
        ? `${drawNo}회에 쓸 내 번호가 나왔어요`
        : "추첨 방송처럼 공이 나와요";

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <Text style={[styles.status, { fontSize: getResponsiveFontSize(18, breakpoint) }]}>{status}</Text>
      <View style={[styles.studio, { width: stageWidth + STUDIO_PAD * 2, height: (STAGE.height * stageWidth) / STAGE.width + STUDIO_PAD * 2 }]}>
        <Animated.View style={{ opacity: fade }}>
          {round && <BallMachine key={round.id} plan={round.plan} labels={round.labels} clock={clock} width={stageWidth} />}
        </Animated.View>
      </View>

      {phase === "running" ? (
        <Pressable style={styles.skip} onPress={skip} accessibilityRole="button">
          <Text style={styles.skipText}>바로 결과 보기</Text>
        </Pressable>
      ) : games.length === 0 ? (
        <Pressable style={[styles.cta, !round && styles.busy]} onPress={start} disabled={!round} accessibilityRole="button">
          <Text style={styles.ctaText}>공 뽑기</Text>
        </Pressable>
      ) : (
        <GeneratorActions
          drawn={games.length}
          drawing={false}
          drawLabel="한 번 더 뽑기"
          onDraw={start}
          onSave={save}
          onShare={share}
          pickedCount={picks.pickedCount}
          promoteAfter={2}
        />
      )}

      {games.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.cardLabel}>뽑은 번호</Text>
          {games.map((g, i) => (
            <PickableGame key={g.join(",")} picked={picks.isPicked(g)} onToggle={() => picks.toggle(g)}>
              <View style={styles.game}>
                <Text style={styles.order}>{games.length - i}</Text>
                <View style={styles.balls}>
                  {g.map((n) => (
                    <LottoBall key={n} number={n} size="small" />
                  ))}
                </View>
              </View>
            </PickableGame>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  studio: { alignSelf: "center", padding: STUDIO_PAD, borderRadius: radius.lg, backgroundColor: "#1B2233", overflow: "hidden" },
  status: { fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  cta: { paddingVertical: spacing.lg, borderRadius: radius.md, backgroundColor: colors.primary, alignItems: "center" },
  busy: { opacity: 0.6 },
  ctaText: { fontSize: 17, fontWeight: "700", color: "#FFFFFF" },
  skip: {
    paddingVertical: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: "center",
  },
  skipText: { fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.lg, gap: spacing.xs, ...cardShadow },
  cardLabel: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  game: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 2 },
  order: { width: 22, fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
});
