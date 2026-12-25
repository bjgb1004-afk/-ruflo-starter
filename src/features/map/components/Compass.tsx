import { Pressable, StyleSheet, Text, View } from "react-native";
import { colors } from "@/constants/theme";

const LETTERS = [
  { letter: "북", place: { top: 3 } },
  { letter: "동", place: { right: 5 } },
  { letter: "남", place: { bottom: 3 } },
  { letter: "서", place: { left: 5 } },
] as const;

/**
 * 나침반과 "내 위치로" 버튼을 하나로 묶은 것. 지도를 돌리면 글자가 같이 돌아 늘 진짜
 * 방위를 가리킨다. 가운데 십자는 위치를 따라가는 동안 채워진다.
 * highlight("북쪽" 등)를 주면 그 글자만 붉게 칠한다 - 내 사주의 좋은 방향이다.
 */
export function Compass({
  heading,
  highlight,
  tracking,
  onPress,
}: {
  heading: number;
  highlight?: string;
  tracking: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={styles.button}
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel="나침반, 누르면 내 위치로 가요"
      accessibilityState={{ selected: tracking }}
    >
      <View testID="compass-dial" style={[styles.dial, { transform: [{ rotate: `${-heading}deg` }] }]}>
        <View style={[styles.center, tracking && styles.centerOn]}>
          <Text style={[styles.plus, tracking && styles.plusOn]}>+</Text>
        </View>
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
    right: 16,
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
  center: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.goldBright,
    alignItems: "center",
    justifyContent: "center",
  },
  centerOn: { backgroundColor: colors.goldBright },
  plus: { fontSize: 17, lineHeight: 18, fontWeight: "700", color: colors.goldBright },
  plusOn: { color: "#fff" },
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
