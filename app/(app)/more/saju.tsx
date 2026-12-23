import { useCallback, useEffect, useMemo, useState } from "react";
import { ScrollView, View, Text, Pressable, StyleSheet, Share, Alert } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { LottoBall } from "@/components/LottoBall";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useResponsive, getResponsiveFontSize } from "@/utils/responsive";
import { upcomingDrawNo } from "@/features/generator/geniusGenerator";
import { kstDateKey } from "@/features/generator/bandGenerator";
import { useMyLottoTickets } from "@/features/mylotto/useMyLottoTickets";
import { needsAdForDraw, requestDraw, type DrawPermission } from "@/features/generator/requestDraw";
import { useDrawCredits } from "@/features/generator/useDrawCredits";
import { recordGeneratedTickets } from "@/features/generator/recordGeneratedTickets";
import { GeneratorActions } from "@/features/generator/components/GeneratorActions";
import { registerResultPushSubscription } from "@/features/mylotto/pushSubscription";
import { scheduleDrawReminder } from "@/features/mylotto/drawReminders";
import { reportError } from "@/lib/errorLog";
import { logEvent } from "@/lib/analytics";
import { INSTALL_LINK_LINE } from "@/lib/appStoreLink";
import { BirthForm } from "@/features/saju/components/BirthForm";
import { useBirthProfile } from "@/features/saju/useBirthProfile";
import { useSajuDaily } from "@/features/saju/useSajuDaily";
import { DrawOptionsCard } from "@/features/saju/components/DrawOptionsCard";
import { LuckyCard } from "@/features/saju/components/LuckyCard";
import {
  SAJU_MODES,
  birthKeyOf,
  chartOf,
  drawSajuGames,
  optionsKeyOf,
  type SajuDraw,
  type SajuMode,
  type SajuOptions,
} from "@/features/saju/sajuNumbers";
import type { Chart } from "@/features/saju/engine/chart";
import { dayFortune } from "@/features/saju/engine/daily";
import { ELEMENTS, analyzeElements, type ElementProfile } from "@/features/saju/engine/elements";
import { ELEMENT_HANJA, pillarText } from "@/features/saju/engine/ganzhi";

// 내 사주 번호. 생성기 안의 탭으로 시작했다가 2026-12-21에 화면을 따로 뺐다.
//
// **다른 코너와 성격이 다르다.** 천재들의 한수·번호대는 회차 단위(주 1회)로 바뀌고 전원이
// 같은 번호를 보지만, 여기는 **날마다** 바뀌고 **사람마다** 다르다. 매일 와야 하는 기능이라
// 입구가 얕아야 하는데 생성기 탭은 홈 → 생성기 → 탭 전환으로 세 단계였다.
//
// 성적표·"이번 회차 나간 번호"를 일부러 안 올렸다. 둘 다 회차 단위라 매일 보는 화면 맨 위에
// 있으면 자기 번호를 보려고 스크롤을 해야 한다. 게다가 사주는 게임 수가 쓰는 사람 수만큼
// 늘어서 그 표의 코너 비교를 망친다 - 집계는 계속 보내되 표는 생성기 화면에 둔다.
//
// 2026-12-23에 뽑기 방식을 하나에서 여섯으로 늘리고(재물운·귀인·부족한 기운·올해 운·궁합),
// 넣을 번호/뺄 번호, 한 번에 뽑을 게임 수, 그리고 번호 아래에 "사러 가기 좋은 날·시간"을
// 붙였다. 방식을 바꿔도 앞서 뽑은 번호는 그대로 남는다(useSajuDaily가 방식별로 기억한다).
//
// 번호보다 원국(사주 네 기둥·오행)을 먼저 깐다. "이건 네 사주다"를 먼저 박아야 뒤의 번호가
// 내 얘기로 읽힌다. **가짜 로딩은 쓰지 않는다** - 계산은 즉시 끝나고 여기 적히는 건 전부
// 실제 계산값이다(경쟁앱 점신은 기다림을 지어내 광고를 끼우지만, 체류를 늘려도 우리 배너는
// 루트 한 곳이라 노출이 안 는다).
const SAJU_SOURCE = "saju";

// 광고를 봐야 하는 버튼인지에 따라 문구가 달라진다. 유저가 누르기 전에 알아야 한다.
function drawButtonLabel(base: string, needsAd: boolean): string {
  return needsAd ? `광고 보고 ${base}` : base;
}

function drawNotice(permission: DrawPermission): string | null {
  if (permission === "rewarded") return "고마워요! 앞으로 5분은 광고 없이 마음껏 뽑을 수 있어요.";
  if (permission === "ad-unavailable") return "지금은 보여드릴 광고가 없어서 한 번 그냥 드려요.";
  return null;
}

export default function SajuScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const insets = useSafeAreaInsets();
  const drawNo = useMemo(() => upcomingDrawNo(), []);
  const dateKey = useMemo(() => kstDateKey(), []);

  const birth = useBirthProfile((s) => s.birth);
  const setBirth = useBirthProfile((s) => s.setBirth);
  const partner = useBirthProfile((s) => s.partner);
  const setPartner = useBirthProfile((s) => s.setPartner);
  const daily = useSajuDaily();
  const addTickets = useMyLottoTickets((s) => s.addTickets);
  const credits = useDrawCredits();
  const [drawing, setDrawing] = useState(false);
  const [mode, setMode] = useState<SajuMode>("today");
  const [include, setInclude] = useState<number[]>([]);
  const [exclude, setExclude] = useState<number[]>([]);
  const [perDraw, setPerDraw] = useState(1);

  // 생일이 안 바뀌면 원국도 안 바뀐다 - 태어난 순간으로 고정이라 매번 다시 셀 이유가 없다.
  const chart = useMemo(() => (birth ? chartOf(birth) : null), [birth]);
  const birthKey = useMemo(() => (birth ? birthKeyOf(birth) : ""), [birth]);
  const profile = useMemo(() => (chart ? analyzeElements(chart) : null), [chart]);

  const options: SajuOptions = useMemo(
    () => ({
      mode,
      include,
      exclude,
      partner: partner ? chartOf(partner) : null,
      partnerKey: partner ? birthKeyOf(partner) : "",
    }),
    [mode, include, exclude, partner],
  );
  // 궁합은 상대 생일을 받기 전에는 뽑을 수 없다.
  const needsPartner = mode === "match" && !partner;

  // "오늘 몇 번 뽑았나"는 날짜 **그리고 생일**로 묶는다. 날짜만으로 묶으면 생일을 고친
  // 뒤에도 회수가 남아서 새 사주로 들어가자마자 번호가 여러 개 뜬다(2026-12-21 실기기 버그).
  // 뽑기 방식과 넣고 뺀 번호도 같은 이유로 들어간다 - 조건이 다르면 다른 번호다.
  const scopeKey = useMemo(
    () => `${dateKey}|${birthKey}${optionsKeyOf(options)}`,
    [dateKey, birthKey, options],
  );
  const { nth } = daily.today(scopeKey);

  // 오늘 뽑은 조합 전부(0번째부터 nth번째까지). 다시 뽑아도 앞의 것이 사라지지 않는다 -
  // 다른 코너와 같은 동작이고, 저장할 때 한꺼번에 넣을 수 있다.
  const draws: SajuDraw[] = useMemo(() => {
    if (!chart || needsPartner) return [];
    return drawSajuGames(chart, dateKey, birthKey, nth + 1, options);
  }, [chart, dateKey, birthKey, nth, options, needsPartner]);

  // 성적표 집계. 늘어난 만큼만 보낸다 - 앱을 다시 열어도 같은 번호를 또 세지 않는다
  // (저장소가 "오늘 몇 개까지 보냈는지"를 폰에 기억한다).
  useEffect(() => {
    if (draws.length === 0) return;
    const fresh = useSajuDaily.getState().markRecorded(scopeKey, draws.length);
    if (fresh <= 0) return;
    const games = draws.slice(draws.length - fresh).map((d) => d.numbers);
    recordGeneratedTickets(SAJU_SOURCE, drawNo, games);
    logEvent("number_generate", { source: SAJU_SOURCE, game_count: games.length });
  }, [draws, drawNo, scopeKey]);

  const reroll = useCallback(async () => {
    if (drawing) return;
    setDrawing(true);
    try {
      const permission = await requestDraw(SAJU_SOURCE, drawNo);
      useSajuDaily.getState().redraw(scopeKey, perDraw);
      const notice = drawNotice(permission);
      if (notice) Alert.alert(`${perDraw}게임 더 뽑았어요`, notice);
    } finally {
      setDrawing(false);
    }
  }, [drawing, drawNo, scopeKey, perDraw]);

  const modeLabel = SAJU_MODES.find((m) => m.id === mode)!.label;
  const share = useCallback(async () => {
    logEvent("generator_share", { source: SAJU_SOURCE });
    const lines = draws.map((d, i) => `${i + 1}. ${d.numbers.join(", ")}`).join("\n");
    await Share.share({
      message: `${drawNo}회 내 사주 번호 - ${modeLabel} (${dateKey})\n${lines}\n\n${draws[0]?.reason ?? ""}\n${INSTALL_LINK_LINE}`,
    });
  }, [draws, drawNo, dateKey, modeLabel]);

  const save = useCallback(() => {
    const added = addTickets(
      draws.map((d) => ({ drawNo, numbers: d.numbers, purchaseType: null, purchased: false })),
      "generator-saju",
    );
    if (added.length > 0) {
      scheduleDrawReminder(drawNo).catch((err) => reportError(err, "saju-reminder"));
      registerResultPushSubscription(
        drawNo,
        added.map((numbers) => ({ numbers, type: null })),
        false,
      );
    }
    Alert.alert(
      added.length > 0 ? "보관함에 저장했어요" : "이미 보관함에 있어요",
      added.length > 0
        ? `${drawNo}회 ${added.length}게임을 보관함에 넣었어요. 추첨 후 결과를 알림으로 알려드려요.`
        : `${drawNo}회에 같은 번호가 이미 저장돼 있어요.`,
    );
  }, [addTickets, draws, drawNo]);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      {!birth || !chart || !profile ? (
        <>
          <View style={styles.header}>
            <Text style={[styles.title, { fontSize: getResponsiveFontSize(20, breakpoint) }]}>내 사주 번호</Text>
            <Text style={styles.subtitle}>
              생일을 한 번만 넣으면, 그날 기운에 맞춘 번호를 매일 뽑아드려요. 사람마다 다르고 날마다 달라요.
            </Text>
          </View>
          <BirthForm onSubmit={setBirth} />
        </>
      ) : (
        <>
          <SajuHeader chart={chart} profile={profile} drawNo={drawNo} dateKey={dateKey} breakpoint={breakpoint} />
          <DrawOptionsCard
            mode={mode}
            onModeChange={setMode}
            include={include}
            onIncludeChange={setInclude}
            exclude={exclude}
            onExcludeChange={setExclude}
            perDraw={perDraw}
            onPerDrawChange={setPerDraw}
          />
          {needsPartner ? (
            <>
              <Text style={styles.subtitle}>같이 번호를 고를 상대의 생일을 넣어주세요.</Text>
              <BirthForm onSubmit={setPartner} submitLabel="궁합 번호 받기" />
            </>
          ) : (
            <SajuResult
              draws={draws}
              drawNo={drawNo}
              drawing={drawing}
              perDraw={perDraw}
              needsAd={needsAdForDraw(credits, SAJU_SOURCE, drawNo)}
              onDraw={reroll}
              onSave={save}
              onShare={share}
            />
          )}
          {mode === "match" && partner && (
            <Pressable
              style={styles.edit}
              onPress={() => useBirthProfile.getState().clearPartner()}
              accessibilityRole="button"
            >
              <Text style={styles.editText}>상대 생일 다시 넣기</Text>
            </Pressable>
          )}
          <LuckyCard
            chart={chart}
            profile={profile}
            dateKey={dateKey}
            drawNo={drawNo}
            onOpenMap={() => router.push("/map")}
          />
          <Pressable
            style={styles.edit}
            onPress={() => useBirthProfile.getState().clearBirth()}
            accessibilityRole="button"
          >
            <Text style={styles.editText}>내 생일 다시 넣기</Text>
          </Pressable>
        </>
      )}
    </ScrollView>
  );
}

/** 번호보다 먼저 "이건 네 사주다"를 깐다. 전부 실제 계산값이다. 뽑기 방식과 상관없이 같다. */
function SajuHeader({
  chart,
  profile,
  drawNo,
  dateKey,
  breakpoint,
}: {
  chart: Chart;
  profile: ElementProfile;
  drawNo: number;
  dateKey: string;
  breakpoint: "small" | "medium" | "large";
}) {
  const today = useMemo(() => {
    const [year, month, day] = dateKey.split("-").map(Number);
    return dayFortune(chart, { year, month, day });
  }, [chart, dateKey]);

  return (
    <>
      <View style={styles.header}>
        <Text style={[styles.title, { fontSize: getResponsiveFontSize(20, breakpoint) }]}>
          {drawNo}회 내 사주 번호
        </Text>
        <Text style={styles.subtitle}>
          오늘({dateKey}) 일진은 {pillarText(today.pillar)}일 · 나에게 {today.score}점, {today.grade}이에요.
        </Text>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardLabel}>내 사주</Text>
        <View style={styles.pillars}>
          {[
            { label: "년", pillar: pillarText(chart.year) },
            { label: "월", pillar: pillarText(chart.month) },
            { label: "일", pillar: pillarText(chart.day) },
            { label: "시", pillar: chart.hour ? pillarText(chart.hour) : "모름" },
          ].map((p) => (
            <View key={p.label} style={styles.pillar}>
              <Text style={styles.pillarLabel}>{p.label}</Text>
              <Text style={styles.pillarValue}>{p.pillar}</Text>
            </View>
          ))}
        </View>
        {!chart.timeKnown && <Text style={styles.note}>태어난 시간을 몰라 년·월·일 세 기둥으로 봤어요.</Text>}
        <Text style={styles.line}>
          오행 {ELEMENTS.map((e) => `${e} ${Math.round(profile.ratios[e] * 100)}%`).join(" · ")}
        </Text>
        <Text style={styles.line}>
          나에게 필요한 기운은{" "}
          <Text style={styles.strong}>
            {profile.favorable}({ELEMENT_HANJA[profile.favorable]})
          </Text>
          이에요.
        </Text>
      </View>
    </>
  );
}

function SajuResult({
  draws,
  drawNo,
  drawing,
  perDraw,
  needsAd,
  onDraw,
  onSave,
  onShare,
}: {
  draws: SajuDraw[];
  drawNo: number;
  drawing: boolean;
  perDraw: number;
  needsAd: boolean;
  onDraw: () => void;
  onSave: () => void;
  onShare: () => void;
}) {
  // 풀이는 한 게임만 펼친다. 다섯 게임을 다 풀면 서른 줄이라 번호가 묻힌다.
  const [opened, setOpened] = useState(0);

  return (
    <>
      <View style={styles.card}>
        <Text style={styles.reason}>{draws[0]?.reason}</Text>

        {draws.map((d, i) => (
          <Pressable
            key={i}
            onPress={() => setOpened(opened === i ? -1 : i)}
            accessibilityRole="button"
            accessibilityLabel={`${i + 1}번째 게임 풀이 ${opened === i ? "접기" : "보기"}`}
          >
            <View style={styles.game}>
              <Text style={styles.letter}>{i + 1}</Text>
              <View style={styles.balls}>
                {d.numbers.map((n) => (
                  <LottoBall key={n} number={n} size="small" />
                ))}
              </View>
            </View>
            {opened === i && (
              <View style={styles.picks}>
                {d.picks.map((p) => (
                  <Text key={p.number} style={styles.pick}>
                    <Text style={styles.strong}>{p.number}</Text> {p.element}({ELEMENT_HANJA[p.element]}) ·{" "}
                    {p.why.length > 0 ? p.why.join(", ") : "고르게 섞은 번호"}
                  </Text>
                ))}
              </View>
            )}
          </Pressable>
        ))}
        {/* 토요일 추첨이 끝난 뒤에 열면 같은 번호라도 다음 회차용이 된다 - 어느 추첨인지
            적어두지 않으면 헷갈린다. */}
        <Text style={styles.drawNote}>{drawNo}회 추첨에 쓸 번호예요. 게임을 누르면 번호 풀이가 나와요.</Text>
      </View>

      <GeneratorActions
        drawn={draws.length}
        drawing={drawing}
        drawLabel={drawing ? "잠시만요…" : drawButtonLabel(`${perDraw}게임 더 뽑기`, needsAd)}
        onDraw={onDraw}
        onSave={onSave}
        onShare={onShare}
        promoteAfter={1}
      />
    </>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  header: { gap: spacing.xs },
  title: { fontWeight: "700", color: colors.textPrimary },
  subtitle: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  cardLabel: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  pillars: { flexDirection: "row", gap: spacing.sm, marginTop: spacing.xs },
  pillar: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  pillarLabel: { fontSize: 11, color: colors.textMuted },
  pillarValue: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  note: { fontSize: 11, color: colors.textMuted, marginTop: spacing.xs },
  line: { fontSize: 13, lineHeight: 20, color: colors.textSecondary, marginTop: spacing.xs },
  strong: { fontWeight: "700", color: colors.primary },
  reason: { fontSize: 14, lineHeight: 21, color: colors.textPrimary, marginBottom: spacing.sm },
  game: { flexDirection: "row", alignItems: "center", gap: spacing.md, paddingVertical: 2 },
  letter: { width: 16, fontSize: 15, fontWeight: "700", color: colors.textSecondary },
  balls: { flexDirection: "row", flexWrap: "wrap", gap: 6, flex: 1 },
  picks: { marginLeft: 28, marginVertical: spacing.xs, gap: 2 },
  pick: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  drawNote: { fontSize: 12, color: colors.textMuted, marginTop: spacing.xs },
  // 흐린 회색 밑줄 글자는 눌러도 되는 자리로 안 읽힌다(2026-12-21 실기기 지적).
  edit: {
    alignSelf: "center",
    marginTop: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  editText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
});
