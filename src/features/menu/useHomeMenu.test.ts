import { homeMenuItems, useHomeMenu } from "./useHomeMenu";

jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));

const shown = () => homeMenuItems(useHomeMenu.getState().keys).map((m) => m.key);

it("처음엔 지도와 생성기, 넣고 빼면 더보기 순서대로 보인다", () => {
  expect(shown()).toEqual(["map", "generator"]);
  const { toggle } = useHomeMenu.getState();
  toggle("report");
  toggle("saju");
  toggle("map");
  expect(shown()).toEqual(["generator", "saju", "report"]);
  toggle("map");
  expect(shown()[0]).toBe("map");
});

it("전부 빼도 되고, 없어진 메뉴는 무시한다", () => {
  expect(homeMenuItems([])).toEqual([]);
  expect(homeMenuItems(["gone", "replay"]).map((m) => m.key)).toEqual(["replay"]);
});
