import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { NumberPicker } from "@/components/NumberPicker";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { MAX_EXCLUDE, MAX_INCLUDE, SAJU_MODES, type SajuMode } from "../sajuNumbers";

// 무엇을 근거로, 몇 게임을, 어떤 번호를 넣고 빼서 뽑을지 고르는 카드.
//
// 번호 격자는 접어둔다. 45칸을 항상 펼치면 정작 뽑힌 번호가 화면 밖으로 밀린다.

const PER_DRAW = [1, 3, 5] as const;

type Panel = "include" | "exclude";

export function DrawOptionsCard({
  mode,
  onModeChange,
  include,
  onIncludeChange,
  exclude,
  onExcludeChange,
  perDraw,
  onPerDrawChange,
}: {
  mode: SajuMode;
  onModeChange: (mode: SajuMode) => void;
  include: number[];
  onIncludeChange: (numbers: number[]) => void;
  exclude: number[];
  onExcludeChange: (numbers: number[]) => void;
  perDraw: number;
  onPerDrawChange: (count: number) => void;
}) {
  const [panel, setPanel] = useState<Panel | null>(null);
  const toggle = (next: Panel) => setPanel(panel === next ? null : next);

  // 한 번호가 양쪽에 있을 수는 없다. 나중에 누른 쪽으로 옮긴다.
  const changeInclude = (next: number[]) => {
    onIncludeChange(next);
    if (next.some((n) => exclude.includes(n))) onExcludeChange(exclude.filter((n) => !next.includes(n)));
  };
  const changeExclude = (next: number[]) => {
    onExcludeChange(next);
    if (next.some((n) => include.includes(n))) onIncludeChange(include.filter((n) => !next.includes(n)));
  };

  return (
    <View style={styles.card}>
      <Text style={styles.label}>어떤 기운으로 뽑을까요</Text>
      <View style={styles.chipRow}>
        {SAJU_MODES.map((m) => (
          <Chip key={m.id} label={m.label} on={m.id === mode} onPress={() => onModeChange(m.id)} />
        ))}
      </View>
      <Text style={styles.note}>{SAJU_MODES.find((m) => m.id === mode)!.sub}</Text>

      <Text style={[styles.label, styles.next]}>한 번에 뽑을 게임</Text>
      <View style={styles.chipRow}>
        {PER_DRAW.map((n) => (
          <Chip key={n} label={`${n}게임`} on={n === perDraw} onPress={() => onPerDrawChange(n)} />
        ))}
      </View>

      <Text style={[styles.label, styles.next]}>넣고 뺄 번호</Text>
      <View style={styles.chipRow}>
        <Chip
          label={include.length > 0 ? `꼭 넣기 ${include.join(", ")}` : "꼭 넣기"}
          on={panel === "include" || include.length > 0}
          onPress={() => toggle("include")}
        />
        <Chip
          label={exclude.length > 0 ? `빼기 ${exclude.length}개` : "빼기"}
          on={panel === "exclude" || exclude.length > 0}
          onPress={() => toggle("exclude")}
        />
        {(include.length > 0 || exclude.length > 0) && (
          <Chip
            label="지우기"
            on={false}
            onPress={() => {
              onIncludeChange([]);
              onExcludeChange([]);
            }}
          />
        )}
      </View>
      {panel === "include" && (
        <>
          <Text style={styles.note}>모든 게임에 들어가요. {MAX_INCLUDE}개까지 고를 수 있어요.</Text>
          <NumberPicker selected={include} onChange={changeInclude} max={MAX_INCLUDE} />
        </>
      )}
      {panel === "exclude" && (
        <>
          <Text style={styles.note}>한 번도 안 나와요. {MAX_EXCLUDE}개까지 고를 수 있어요.</Text>
          <NumberPicker selected={exclude} onChange={changeExclude} max={MAX_EXCLUDE} />
        </>
      )}
    </View>
  );
}

function Chip({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  return (
    <Pressable
      style={[styles.chip, on && styles.chipOn]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: on }}
    >
      <Text style={on ? styles.chipTextOn : styles.chipText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.lg,
    gap: spacing.xs,
    ...cardShadow,
  },
  label: { fontSize: 13, fontWeight: "700", color: colors.textPrimary },
  next: { marginTop: spacing.md },
  note: { fontSize: 12, lineHeight: 18, color: colors.textSecondary, marginVertical: spacing.xs },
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
});
