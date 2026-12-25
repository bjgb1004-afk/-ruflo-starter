import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

const LETTERS = [
  { letter: "북", place: { top: 3 } },
  { letter: "동", place: { right: 5 } },
  { letter: "남", place: { bottom: 3 } },
  { letter: "서", place: { left: 5 } },
] as const;

/**
 * 지도 위 나침반. 지도를 돌리면 같이 돌아 늘 진짜 방위를 가리키고, 누르면 북쪽이 위로 온다.
 * highlight("북쪽" 등)를 주면 그 글자만 붉게 칠한다 - 내 사주의 좋은 방향이다.
 */
export function Compass({ heading, highlight, onPress }: { heading: number; highlight?: string; onPress: () => void }) {
  return (
    <Pressable
      style={styles.button}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="나침반, 누르면 북쪽이 위로 와요"
    >
      <View testID="compass-dial" style={[styles.dial, { transform: [{ rotate: `${-heading}deg` }] }]}>
        <Text style={styles.needle}>▲</Text>
        {LETTERS.map(({ letter, place }) => (
          <View key={letter} style={[styles.letterBox, place, highlight?.startsWith(letter) && styles.lucky]}>
            <Text style={[styles.letter, highlight?.startsWith(letter) && styles.luckyLetter]}>{letter}</Text>
          </View>
        ))}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: "absolute",
    left: 16,
    top: 16,
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#fff",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 4,
  },
  dial: { flex: 1, alignItems: "center", justifyContent: "center" },
  needle: { fontSize: 14, color: colors.goldBright },
  letterBox: {
    position: "absolute",
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
  },
  letter: { fontSize: 12, lineHeight: 16, fontWeight: "700", color: colors.textSecondary },
  lucky: { backgroundColor: colors.seal },
  luckyLetter: { color: "#fff" },
});
