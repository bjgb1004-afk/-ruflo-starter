import { useMemo, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import type { Chart } from "../engine/chart";
import { luckyOf, type ElementProfile } from "../engine/elements";
import { ELEMENT_HANJA } from "../engine/ganzhi";
import { bestBuyDay, bestHours, buyDays, openHours, shopHours, type BuyDay } from "../luckyTimes";

// 번호 다음에 오는 질문 - "그래서 언제, 어디로 사러 갈까." 날·시간·방향·색을 한 장에 담는다.
// 점수는 화면 맨 위 "오늘 N점"과 같은 채점기에서 나온다(luckyTimes.ts).

/** 1회 추첨이 2002-12-07(토)이다. 회차에서 추첨일을 되짚어 "오늘 추첨이 끝났나"를 안다. */
const FIRST_DRAW_DAY = Date.parse("2002-12-07T00:00:00Z");
const WEEK_MS = 7 * 86_400_000;
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

export function LuckyCard({
  chart,
  profile,
  dateKey,
  drawNo,
  onOpenMap,
}: {
  chart: Chart;
  profile: ElementProfile;
  dateKey: string;
  /** 지금 살 수 있는 회차. */
  drawNo: number;
  /** 지도 나침반에 표시할 좋은 방향을 넘긴다. */
  onOpenMap: (direction: string) => void;
}) {
  const days = useMemo(() => {
    const drawDay = new Date(FIRST_DRAW_DAY + (drawNo - 1) * WEEK_MS).toISOString().slice(0, 10);
    // 토요일 밤 추첨이 끝나면 살 회차의 추첨일이 다음 주로 넘어간다.
    const drawnToday = new Date(`${dateKey}T00:00:00Z`).getUTCDay() === 6 && drawDay !== dateKey;
    return buyDays(chart, dateKey, drawnToday);
  }, [chart, dateKey, drawNo]);
  // 화면을 연 시각. 오늘의 지난 시간을 권하지 않으려고 본다.
  const [now] = useState(() => new Date(Date.now() + KST_OFFSET_MS).toISOString().slice(11, 16));
  const { best, hours } = useMemo(() => {
    const open = days
      .map((day) => ({
        day,
        hours: bestHours(openHours(shopHours(chart, day.dateKey), day.weekday, day.isToday ? now : null)),
      }))
      // 오늘 남은 시간이 없으면 오늘은 후보가 아니다.
      .filter((d) => d.hours.length > 0);
    if (open.length === 0) return { best: null, hours: [] };
    const top = bestBuyDay(open.map((d) => d.day));
    return { best: top, hours: open.find((d) => d.day === top)!.hours };
  }, [chart, days, now]);
  const lucky = luckyOf(profile);

  return (
    <View style={styles.card}>
      <Text style={styles.label}>{drawNo}회, 사러 가기 좋은 날</Text>
      <View style={styles.days}>
        {days.map((d) => (
          <Day key={d.dateKey} day={d} best={d.dateKey === best?.dateKey} />
        ))}
      </View>
      {best ? (
        <Text style={styles.body}>
          <Text style={styles.strong}>
            {best.isToday ? "오늘" : `${best.dayOfMonth}일(${best.weekday})`}
          </Text>
          이 {best.score}점으로 가장 높아요. 좋은 시간은{" "}
          {hours.map((h) => `${h.name}(${h.range}) ${h.score}점`).join(", ")}이에요.
        </Text>
      ) : (
        <Text style={styles.body}>이번 회차 판매가 끝났어요.</Text>
      )}
      {best?.weekday === "토" && <Text style={styles.note}>토요일은 저녁 8시에 판매가 끝나요.</Text>}

      <View style={styles.lucky}>
        <Fact label="기운" value={`${lucky.element}(${ELEMENT_HANJA[lucky.element]})`} />
        <Fact label="방향" value={lucky.direction} />
        <Fact label="색" value={lucky.color} />
        <Fact label="끝수" value={lucky.numbers.map((n) => n % 10).join(" · ")} />
      </View>

      <Pressable style={styles.map} onPress={() => onOpenMap(lucky.direction)} accessibilityRole="button">
        <Text style={styles.mapText}>{lucky.direction === "중앙" ? "지도에서 판매점 보기" : `지도에서 ${lucky.direction} 보기`}</Text>
      </Pressable>
    </View>
  );
}

function Day({ day, best }: { day: BuyDay; best: boolean }) {
  return (
    <View style={[styles.day, best && styles.dayBest]}>
      <Text style={[styles.dayName, best && styles.onBest]}>{day.isToday ? "오늘" : day.weekday}</Text>
      <Text style={[styles.dayScore, best && styles.onBest]}>{day.score}</Text>
      <Text style={[styles.dayName, best && styles.onBest]}>{day.pillar}</Text>
    </View>
  );
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={styles.factValue}>{value}</Text>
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
  label: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  body: { fontSize: 13, lineHeight: 20, color: colors.textPrimary },
  strong: { fontWeight: "700", color: colors.primaryDark },
  note: { fontSize: 12, lineHeight: 18, color: colors.textSecondary },
  days: { flexDirection: "row", gap: 4 },
  day: {
    flex: 1,
    alignItems: "center",
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.background,
  },
  dayBest: { backgroundColor: colors.primary },
  dayName: { fontSize: 11, color: colors.textSecondary },
  dayScore: { fontSize: 16, fontWeight: "700", color: colors.textPrimary },
  onBest: { color: "#FFFFFF" },
  lucky: { flexDirection: "row", gap: 4 },
  fact: { flex: 1, alignItems: "center", gap: 2 },
  factLabel: { fontSize: 11, color: colors.textSecondary },
  factValue: { fontSize: 13, fontWeight: "700", color: colors.textPrimary, textAlign: "center" },
  map: {
    paddingVertical: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: "center",
  },
  mapText: { fontSize: 14, fontWeight: "600", color: colors.textSecondary },
});
