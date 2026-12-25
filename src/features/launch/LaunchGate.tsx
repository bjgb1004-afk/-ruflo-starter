import { useEffect, useRef, useState } from "react";
import { AccessibilityInfo, Animated, Easing, Image, Pressable, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { getLinkingURL } from "expo-linking";
import { getLastNotificationResponse } from "expo-notifications";
import { colors, spacing } from "@/constants/theme";
import { reportError } from "@/lib/errorLog";
import { consumeGateSkip, gateState, launchDrawLabel } from "./gateRules";

const CLOSED_MS = 200;
const OPEN_MS = 450;
const HOLD_MS = 300;
const FADE_MS = 200;

const DOOR = "#A8201A";
const DOOR_EDGE = "#6E130F";
const STUD_ROWS = [0, 1, 2, 3, 4, 5];

/** 알림이나 링크로 들어온 사람은 볼 것이 정해져 있다 - 기다리게 하지 않는다. */
function cameForSomething(): boolean {
  try {
    return !!getLastNotificationResponse() || !!getLinkingURL();
  } catch (err) {
    reportError(err, "launch-gate");
    return true;
  }
}

function DoorLeaf({ side }: { side: "left" | "right" }) {
  return (
    <>
      {STUD_ROWS.map((row) => (
        <View key={row} style={styles.studs}>
          <View style={styles.stud} />
          <View style={styles.stud} />
          <View style={styles.stud} />
        </View>
      ))}
      <View style={[styles.ring, side === "left" ? { right: spacing.md } : { left: spacing.md }]} />
    </>
  );
}

/**
 * 앱을 새로 켤 때 한 번 열리는 대문. 홈은 뒤에서 이미 그려지는 중이라 기다림이 늘지 않게
 * 1초 남짓에 끝내고, 누르면 바로 넘어간다.
 *
 * ready: 뒤의 화면이 그려질 준비가 됐는지. 그 전까지는 문을 닫아둔다(빈 화면을 가린다).
 */
export function LaunchGate({ ready, onDone }: { ready: boolean; onDone: () => void }) {
  const [phase, setPhase] = useState<"deciding" | "showing" | "done">(() =>
    gateState.played || cameForSomething() ? "done" : "deciding",
  );
  const { width } = useWindowDimensions();
  const [reduceMotion, setReduceMotion] = useState(false);
  const open = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    gateState.played = true;
    let alive = true;
    Promise.all([consumeGateSkip(), AccessibilityInfo.isReduceMotionEnabled().catch(() => false)]).then(
      ([skip, reduce]) => {
        if (!alive) return;
        setReduceMotion(reduce);
        setPhase((p) => (p === "deciding" ? (skip ? "done" : "showing") : p));
      },
    );
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (phase === "done") onDone();
  }, [phase, onDone]);

  useEffect(() => {
    if (phase !== "showing" || !ready) return;
    const fade = Animated.timing(opacity, { toValue: 0, duration: FADE_MS, useNativeDriver: true });
    const animation = reduceMotion
      ? Animated.sequence([Animated.delay(CLOSED_MS + HOLD_MS), fade])
      : Animated.sequence([
          Animated.delay(CLOSED_MS),
          Animated.timing(open, {
            toValue: 1,
            duration: OPEN_MS,
            easing: Easing.inOut(Easing.cubic),
            useNativeDriver: true,
          }),
          Animated.delay(HOLD_MS),
          fade,
        ]);
    animation.start(({ finished }) => {
      if (finished) setPhase("done");
    });
    return () => animation.stop();
  }, [phase, ready, reduceMotion, open, opacity]);

  if (phase === "done") return null;
  if (phase === "deciding") return <View style={[StyleSheet.absoluteFill, styles.panel]} />;

  // "%"가 아니라 픽셀로 준다 - 안드로이드 네이티브 애니메이션은 이동값을 숫자로만 읽는다.
  const slide = (to: number) => ({
    transform: [{ translateX: open.interpolate({ inputRange: [0, 1], outputRange: [0, to] }) }],
  });

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { opacity }]}>
      <Pressable
        style={[StyleSheet.absoluteFill, styles.panel]}
        onPress={() => ready && setPhase("done")}
        accessibilityLabel="복권명당 시작 화면, 누르면 바로 넘어가요"
      >
        <Image source={require("../../../assets/images/launch-pin.png")} style={styles.pin} resizeMode="contain" />
        <Text style={styles.name}>복권명당</Text>
        <Text style={styles.sub}>내 주변 로또 명당</Text>
        <Text style={styles.draw}>{launchDrawLabel()}</Text>
        {!reduceMotion && (
          <>
            <Animated.View style={[styles.door, styles.doorLeft, slide(-width / 2)]}>
              <DoorLeaf side="left" />
            </Animated.View>
            <Animated.View style={[styles.door, styles.doorRight, slide(width / 2)]}>
              <DoorLeaf side="right" />
            </Animated.View>
          </>
        )}
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: { backgroundColor: colors.background, alignItems: "center", justifyContent: "center", overflow: "hidden" },
  pin: { width: 130, height: 168 },
  name: { marginTop: spacing.lg, fontSize: 30, fontWeight: "800", color: colors.textPrimary },
  sub: { marginTop: spacing.xs, fontSize: 15, color: colors.textSecondary },
  draw: { position: "absolute", bottom: 72, fontSize: 14, fontWeight: "600", color: colors.primaryDark },
  door: {
    position: "absolute",
    top: 0,
    bottom: 0,
    width: "50%",
    backgroundColor: DOOR,
    borderColor: DOOR_EDGE,
    justifyContent: "space-evenly",
  },
  doorLeft: { left: 0, borderRightWidth: 1.5 },
  doorRight: { right: 0, borderLeftWidth: 1.5 },
  studs: { flexDirection: "row", justifyContent: "space-evenly" },
  stud: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.goldBright },
  ring: {
    position: "absolute",
    top: "50%",
    marginTop: -24,
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 7,
    borderColor: colors.goldBright,
  },
});
