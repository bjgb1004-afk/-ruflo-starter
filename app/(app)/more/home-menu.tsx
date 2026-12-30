import { ScrollView, StyleSheet, Switch, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { MENU_ITEMS } from "@/features/menu/menuItems";
import { useHomeMenu } from "@/features/menu/useHomeMenu";
import { cardShadow, colors, radius, spacing } from "@/constants/theme";

/** 홈에 띄울 메뉴를 고르는 화면. QR 당첨확인과 보관함은 홈에 늘 있어서 목록에 없다. */
export default function HomeMenuScreen() {
  const insets = useSafeAreaInsets();
  const keys = useHomeMenu((s) => s.keys);
  const toggle = useHomeMenu((s) => s.toggle);

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xl + insets.bottom }]}
    >
      <Text style={styles.intro}>켠 메뉴가 홈 화면에 나와요. 꺼도 더보기에서 언제든 쓸 수 있어요.</Text>
      <View style={styles.card}>
        {MENU_ITEMS.map((m, i) => (
          <View key={m.key} style={[styles.row, i > 0 && styles.divider]}>
            <Text style={styles.emoji}>{m.emoji}</Text>
            <View style={styles.texts}>
              <Text style={styles.label}>{m.label}</Text>
              <Text style={styles.sub}>{m.sub}</Text>
            </View>
            <Switch
              value={keys.includes(m.key)}
              onValueChange={() => toggle(m.key)}
              accessibilityLabel={`${m.label} 홈에 보이기`}
            />
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, gap: spacing.md },
  intro: { fontSize: 13, lineHeight: 19, color: colors.textSecondary },
  card: { backgroundColor: colors.surface, borderRadius: radius.md, ...cardShadow },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  emoji: { width: 26, fontSize: 19, textAlign: "center" },
  texts: { flex: 1 },
  label: { fontSize: 15, fontWeight: "700", color: colors.textPrimary },
  sub: { fontSize: 11, color: colors.textMuted, marginTop: 1 },
});
