import { act, renderHook } from "@testing-library/react-native";
import { showRewardedAd } from "@/features/ads/showRewardedAd";
import { useDrawCredits } from "./useDrawCredits";
import { useDrawGate } from "./useDrawGate";

jest.mock("expo-constants", () => ({
  expoConfig: { extra: { adsEnabled: true, adsRewardedEnabled: true, admobRewardedUnitId: "unit" } },
}));
jest.mock("@/features/ads/showRewardedAd", () => ({ showRewardedAd: jest.fn() }));
const mockShow = showRewardedAd as jest.MockedFunction<typeof showRewardedAd>;

beforeEach(() => {
  // 이 회차의 공짜는 두 화면 다 이미 썼다.
  useDrawCredits.setState({ drawNo: 1256, usedFree: ["saju|d", "band"], passUntil: 0 });
  mockShow.mockReset().mockResolvedValue("dismissed");
});

it("사주는 공짜를 쓰고 나면 광고를 끝까지 봐야 뽑힌다", async () => {
  const { result } = renderHook(() => useDrawGate("saju", "saju|d", 1256, "1게임"));
  expect(result.current.label).toBe("광고 보고 1게임 더 뽑기");
  const got = jest.fn();
  await act(() => result.current.draw(got));
  expect(mockShow).toHaveBeenCalledTimes(1);
  expect(got).not.toHaveBeenCalled();
  mockShow.mockResolvedValue("earned");
  await act(() => result.current.draw(got));
  expect(got).toHaveBeenCalledTimes(1);
});

it("광고를 안 다는 화면은 스위치가 켜져 있어도 그냥 뽑힌다", async () => {
  const { result } = renderHook(() => useDrawGate("generator", "band", 1256, "5게임"));
  expect(result.current.label).toBe("5게임 더 뽑기");
  const got = jest.fn();
  await act(() => result.current.draw(got));
  expect(got).toHaveBeenCalledTimes(1);
  expect(mockShow).not.toHaveBeenCalled();
});
