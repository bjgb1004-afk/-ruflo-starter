import { useCallback, useMemo } from "react";
import { View, Text, Pressable, StyleSheet, FlatList } from "react-native";
import { useRouter, type Href } from "expo-router";
import { useAuth } from "@/features/auth/useAuth";
import { MENU_ITEMS, type MenuItem } from "@/features/menu/menuItems";
import { ADMIN_EMAILS } from "@/constants/config";
import { colors, spacing, radius, cardShadow } from "@/constants/theme";
import { useResponsive, getResponsiveFontSize } from "@/utils/responsive";

type MoreMenuItem = Omit<MenuItem, "sub"> & { sub?: string };

export default function MoreScreen() {
  const router = useRouter();
  const { breakpoint } = useResponsive();
  const userEmail = useAuth((s) => s.user?.email);
  const isAdmin = useMemo(() => !!userEmail && ADMIN_EMAILS.includes(userEmail), [userEmail]);

  const menuItems = useMemo((): readonly MoreMenuItem[] => {
    if (!isAdmin) return MENU_ITEMS;
    return [
      ...MENU_ITEMS,
      { key: "admin", emoji: "🛠️", label: "관리자", href: "/admin" as Href },
    ];
  }, [isAdmin]);

  const renderItem = useCallback(
    ({ item }: { item: MoreMenuItem }) => (
      <Pressable style={styles.row} onPress={() => router.push(item.href)}>
        <Text style={[styles.emoji, { fontSize: getResponsiveFontSize(19, breakpoint) }]}>{item.emoji}</Text>
        <View style={styles.texts}>
          <Text style={[styles.label, { fontSize: getResponsiveFontSize(15, breakpoint) }]}>{item.label}</Text>
          {item.sub && (
            <Text style={[styles.sub, { fontSize: getResponsiveFontSize(11, breakpoint) }]}>{item.sub}</Text>
          )}
        </View>
        <Text style={styles.arrow}>›</Text>
      </Pressable>
    ),
    [router, breakpoint],
  );

  return (
    <View style={styles.container}>
      <FlatList
        data={menuItems}
        keyExtractor={(item) => item.key}
        renderItem={renderItem}
        contentContainerStyle={styles.listContent}
        ListFooterComponent={
          <Pressable style={styles.footer} onPress={() => router.push("/more/home-menu")} accessibilityRole="button">
            <Text style={styles.footerText}>홈 화면에 띄울 메뉴 고르기 ›</Text>
          </Pressable>
        }
        // 카드를 하나씩 띄우지 않고 한 장의 흰 판에 줄을 긋는다 - 일곱 줄을 각각 카드로
        // 만들면 그림자가 일곱 번 겹쳐 목록이 아니라 버튼 더미처럼 보인다.
        ItemSeparatorComponent={() => <View style={styles.separator} />}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  listContent: {
    margin: spacing.lg,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    overflow: "hidden",
    ...cardShadow,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  emoji: { width: 26, textAlign: "center" },
  texts: { flex: 1 },
  label: { fontWeight: "700", color: colors.textPrimary },
  sub: { color: colors.textMuted, marginTop: 1 },
  arrow: { fontSize: 18, color: colors.border },
  footer: {
    alignItems: "center",
    paddingVertical: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  footerText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  separator: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: colors.border,
    marginLeft: spacing.lg + 26 + spacing.md,
  },
});
