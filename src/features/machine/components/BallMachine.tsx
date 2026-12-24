import { memo, useMemo } from "react";
import { Animated, StyleSheet, View } from "react-native";
import Svg, { Circle, Defs, Ellipse, G, LinearGradient, Path, RadialGradient, Rect, Stop } from "react-native-svg";
import { getBackgroundColor, getBallColor } from "@/components/LottoBall";
import { colors } from "@/constants/theme";
import {
  BALL_R,
  DRUM,
  PICK_COUNT,
  POCKETS,
  POCKET_AT,
  SHELF_R,
  SLIDE_PATH,
  STAGE,
  loaderSpot,
  ringAngle,
  shelfX,
  type BallTrack,
  type Curve,
  type MachinePlan,
} from "../machinePlan";

// 기계 그림(SVG)은 가만히 있고, 공 45개와 고리만 움직인다. 전부 시계(clock) 하나를 보고
// 미리 적어둔 자리를 따라가므로, 재생 중에는 화면을 다시 그리지 않는다.
export const BallMachine = memo(function BallMachine({
  plan,
  labels,
  clock,
  width,
}: {
  plan: MachinePlan;
  labels: readonly number[];
  /** 지금 몇 초째인지. 화면이 네이티브 드라이버로 흘려보낸다. */
  clock: Animated.Value;
  width: number;
}) {
  const k = width / STAGE.width;
  // 나온 공은 고리와 진열대 앞에 보여야 해서 따로 그린다.
  const [inside, outside] = useMemo(() => {
    const out = new Set(plan.picks);
    return [plan.tracks.map((_, i) => i).filter((i) => !out.has(i)), plan.picks];
  }, [plan]);
  const ball = (i: number) => <Ball key={i} track={plan.tracks[i]} number={labels[i]} clock={clock} k={k} />;

  return (
    <View style={{ width, height: STAGE.height * k }} pointerEvents="none">
      <Back k={k} />
      <Ring k={k} clock={clock} duration={plan.duration} />
      {inside.map(ball)}
      <Glass k={k} />
      {outside.map(ball)}
    </View>
  );
});

const follow = (clock: Animated.Value, c: Curve, map: (v: number) => number | string) =>
  clock.interpolate({ inputRange: c.t, outputRange: c.v.map(map) as number[], extrapolate: "clamp" });

const Ball = memo(function Ball({
  track,
  number,
  clock,
  k,
}: {
  track: BallTrack;
  number: number;
  clock: Animated.Value;
  k: number;
}) {
  const color = getBallColor(number);
  const style = useMemo(
    () => ({
      transform: [
        { translateX: follow(clock, track.x, (x) => (x - BALL_R) * k) },
        { translateY: follow(clock, track.y, (y) => (y - BALL_R) * k) },
        { scale: follow(clock, track.scale, (s) => s) },
        { rotate: follow(clock, track.turn, (t) => `${t.toFixed(1)}deg`) },
      ],
    }),
    [clock, track, k],
  );
  const size = BALL_R * 2 * k;

  return (
    <Animated.View
      style={[
        styles.ball,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: getBackgroundColor(color) },
        style,
      ]}
    >
      <Animated.Text
        allowFontScaling={false}
        style={[styles.number, { fontSize: 11.5 * k, lineHeight: 15 * k, color: color === "yellow" ? "#333" : "#fff" }]}
      >
        {number}
      </Animated.Text>
    </Animated.View>
  );
});

const canvas = (k: number) => ({
  style: StyleSheet.absoluteFill,
  width: STAGE.width * k,
  height: STAGE.height * k,
  viewBox: `0 0 ${STAGE.width} ${STAGE.height}`,
});

const TUBE = SLIDE_PATH.map((p, i) => `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(" ");
const loaderBottom = loaderSpot(44).y + 11;
const shelfPoint = (order: number) => {
  const a = SLIDE_PATH[SLIDE_PATH.length - 2];
  const b = SLIDE_PATH[SLIDE_PATH.length - 1];
  const x = shelfX(order);
  return { x, y: a.y + ((b.y - a.y) * (a.x - x)) / (a.x - b.x) };
};

const Back = memo(function Back({ k }: { k: number }) {
  return (
    <Svg {...canvas(k)}>
      <Defs>
        <LinearGradient id="gold" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={colors.goldBright} />
          <Stop offset="1" stopColor={colors.primaryDark} />
        </LinearGradient>
        <RadialGradient id="glass" cx="50%" cy="36%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.3} />
          <Stop offset="0.7" stopColor="#CFE0F5" stopOpacity={0.18} />
          <Stop offset="1" stopColor="#CFE0F5" stopOpacity={0.38} />
        </RadialGradient>
      </Defs>
      {/* 투입구와 통으로 내려가는 목 */}
      <Path
        d={`M12 5 H308 V${loaderBottom} L${DRUM.x + 24} ${loaderBottom + 22} V${DRUM.y - DRUM.r + 6} H${DRUM.x - 24} V${loaderBottom + 22} L12 ${loaderBottom} Z`}
        fill="#FFFFFF"
        fillOpacity={0.1}
        stroke="#FFFFFF"
        strokeOpacity={0.45}
        strokeWidth={1.5}
        strokeLinejoin="round"
      />
      {/* 바람을 불어 넣는 받침 */}
      <Path
        d={`M${DRUM.x - 34} ${DRUM.y + DRUM.r - 8} H${DRUM.x + 34} L${DRUM.x + 50} ${STAGE.height} H${DRUM.x - 50} Z`}
        fill="url(#gold)"
        fillOpacity={0.55}
      />
      {/* S자 진열대. 안이 비치는 관이다. */}
      <Path d={TUBE} stroke={colors.goldBright} strokeOpacity={0.9} strokeWidth={SHELF_R * 2 + 7} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      <Path d={TUBE} stroke="#2B3550" strokeWidth={SHELF_R * 2 + 4} strokeLinecap="round" strokeLinejoin="round" fill="none" />
      {Array.from({ length: PICK_COUNT }, (_, i) => (
        <Circle key={i} cx={shelfPoint(i).x} cy={shelfPoint(i).y} r={SHELF_R - 2} fill="#FFFFFF" fillOpacity={0.1} />
      ))}
      <Path
        d={`M${shelfX(5) + 19.5} ${shelfPoint(5).y - 1} h9 m-4.5 -4.5 v9`}
        stroke="#FFFFFF"
        strokeOpacity={0.75}
        strokeWidth={2.4}
        strokeLinecap="round"
      />
      <Circle cx={DRUM.x} cy={DRUM.y} r={DRUM.r} fill="url(#glass)" />
    </Svg>
  );
});

/** 통 둘레를 도는 고리. 홈 네 개가 번갈아 꼭대기에서 공을 받는다. */
const Ring = memo(function Ring({ k, clock, duration }: { k: number; clock: Animated.Value; duration: number }) {
  const r = POCKET_AT + 15;
  const rotate = useMemo(
    () =>
      clock.interpolate({
        inputRange: [0, duration],
        outputRange: [`${ringAngle(0)}deg`, `${ringAngle(duration)}deg`],
        extrapolate: "clamp",
      }),
    [clock, duration],
  );
  return (
    <Animated.View
      style={{
        position: "absolute",
        left: (DRUM.x - r) * k,
        top: (DRUM.y - r) * k,
        width: r * 2 * k,
        height: r * 2 * k,
        transform: [{ rotate }],
      }}
    >
      <Svg width={r * 2 * k} height={r * 2 * k} viewBox={`${-r} ${-r} ${r * 2} ${r * 2}`}>
        <Circle r={POCKET_AT} fill="none" stroke="#FFFFFF" strokeOpacity={0.13} strokeWidth={27} />
        <Circle r={POCKET_AT + 13.5} fill="none" stroke={colors.goldBright} strokeWidth={2.5} />
        <Circle r={POCKET_AT - 13.5} fill="none" stroke={colors.goldBright} strokeWidth={2.5} />
        {Array.from({ length: POCKETS }, (_, i) => (
          <G key={i} rotation={(360 / POCKETS) * i}>
            <Circle cy={-POCKET_AT} r={BALL_R + 1.5} fill="#1B2233" stroke={colors.goldBright} strokeWidth={2} />
          </G>
        ))}
        {Array.from({ length: POCKETS * 4 }, (_, i) =>
          i % 4 === 0 ? null : (
            <G key={i} rotation={(360 / (POCKETS * 4)) * i}>
              <Rect x={-0.8} y={-POCKET_AT - 9} width={1.6} height={18} fill={colors.goldBright} fillOpacity={0.55} />
            </G>
          ),
        )}
      </Svg>
    </Animated.View>
  );
});

const Glass = memo(function Glass({ k }: { k: number }) {
  return (
    <Svg {...canvas(k)}>
      <Circle cx={DRUM.x} cy={DRUM.y} r={DRUM.r - 0.5} fill="none" stroke="#FFFFFF" strokeOpacity={0.55} strokeWidth={2} />
      <Ellipse
        cx={DRUM.x - 44}
        cy={DRUM.y - 68}
        rx={36}
        ry={14}
        fill="#FFFFFF"
        fillOpacity={0.26}
        transform={`rotate(-34 ${DRUM.x - 44} ${DRUM.y - 68})`}
      />
    </Svg>
  );
});

const styles = StyleSheet.create({
  ball: {
    position: "absolute",
    left: 0,
    top: 0,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(0,0,0,0.35)",
  },
  number: { fontWeight: "800", includeFontPadding: false, textAlign: "center" },
});
