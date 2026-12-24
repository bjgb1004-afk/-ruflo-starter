import { Text } from "react-native";
import { act, fireEvent, render } from "@testing-library/react-native";
import { showRewardedAd } from "@/features/ads/showRewardedAd";
import { useReportUnlock } from "../useReportUnlock";
import { DetailGate } from "./DetailGate";

let mockAdsOn = true;
jest.mock("@/features/ads/config", () => ({ needsRewardedAd: () => mockAdsOn }));
jest.mock("@/features/ads/showRewardedAd", () => ({ showRewardedAd: jest.fn() }));
const mockShow = showRewardedAd as jest.MockedFunction<typeof showRewardedAd>;

const view = (drawNo = 1256) => render(<DetailGate drawNo={drawNo}><Text>비교표</Text></DetailGate>);
const press = async (v: ReturnType<typeof view>) => act(async () => { fireEvent.press(v.getByText("광고 보고 열기")); });

beforeEach(() => {
  mockAdsOn = true;
  mockShow.mockReset();
  useReportUnlock.setState({ drawNo: 0 });
});

it("광고가 꺼져 있으면 그냥 보인다", () => {
  mockAdsOn = false;
  expect(view().queryByText("비교표")).toBeTruthy();
});

it("끝까지 보면 그 회차 동안 열리고, 다음 회차에는 다시 잠긴다", async () => {
  mockShow.mockResolvedValue("earned");
  const v = view();
  expect(v.queryByText("비교표")).toBeNull();
  await press(v);
  expect(v.queryByText("비교표")).toBeTruthy();
  expect(view().queryByText("비교표")).toBeTruthy();
  expect(view(1257).queryByText("비교표")).toBeNull();
});

it("중간에 닫으면 안 열린다", async () => {
  mockShow.mockResolvedValue("dismissed");
  const v = view();
  await press(v);
  expect(v.queryByText("비교표")).toBeNull();
});

it("띄울 광고가 없으면 이번만 열어준다", async () => {
  mockShow.mockResolvedValue("unavailable");
  const v = view();
  await press(v);
  expect(v.queryByText("비교표")).toBeTruthy();
  expect(useReportUnlock.getState().drawNo).toBe(0);
});
