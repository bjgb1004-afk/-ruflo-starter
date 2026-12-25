import { StyleSheet } from "react-native";
import { render } from "@testing-library/react-native";
import { colors } from "@/constants/theme";
import { Compass } from "./Compass";

const colorOf = (v: ReturnType<typeof render>, letter: string) =>
  StyleSheet.flatten(v.getByText(letter).props.style).color;

it("좋은 방향 글자만 칠하고, 지도가 돈 만큼 반대로 돌아 북쪽을 가리킨다", () => {
  const v = render(<Compass heading={90} highlight="서쪽" tracking={false} onPress={() => {}} />);
  expect(colorOf(v, "서")).toBe("#fff");
  expect(["북", "동", "남"].map((l) => colorOf(v, l))).toEqual(Array(3).fill(colors.textSecondary));
  expect(StyleSheet.flatten(v.getByTestId("compass-dial").props.style).transform).toEqual([{ rotate: "-90deg" }]);
});

it("중앙이거나 사주에서 온 게 아니면 아무 글자도 안 칠한다", () => {
  for (const highlight of ["중앙", undefined]) {
    const v = render(<Compass heading={0} highlight={highlight} tracking={false} onPress={() => {}} />);
    expect(["북", "동", "남", "서"].map((l) => colorOf(v, l))).toEqual(Array(4).fill(colors.textSecondary));
    v.unmount();
  }
});
