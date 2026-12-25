import { fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import { showRewardedAd } from "@/features/ads/showRewardedAd";
import { needsRewardedAd } from "@/features/ads/config";
import { recordGeneratedTickets } from "@/features/generator/recordGeneratedTickets";
import { useDrawCredits } from "@/features/generator/useDrawCredits";
import SajuScreen from "../../../app/(app)/more/saju";
import { useBirthProfile } from "./useBirthProfile";
import { useSajuDaily } from "./useSajuDaily";
import { SAJU_MODES, isModeOpen } from "./sajuNumbers";

jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock("@react-navigation/native", () => ({ usePreventRemove: jest.fn() }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("@/features/generator/recordGeneratedTickets", () => ({ recordGeneratedTickets: jest.fn(), BAND_SOURCE: "band" }));
jest.mock("@/features/mylotto/saveGames", () => ({ saveGamesToVault: jest.fn() }));
jest.mock("@/features/ads/showRewardedAd", () => ({ showRewardedAd: jest.fn() }));
jest.mock("@/features/ads/config", () => ({ needsRewardedAd: jest.fn(), shouldGateWithRewardedAd: () => true }));
// 첫 테스트가 화면 전체를 처음 불러온다. 다른 테스트와 같이 돌면 기본 5초를 넘긴다.
jest.setTimeout(30_000);

let mockDay = "2026-12-28";
jest.mock("@/features/generator/bandGenerator", () => ({
  ...jest.requireActual("@/features/generator/bandGenerator"),
  kstDateKey: () => mockDay,
}));

const mockShow = showRewardedAd as jest.Mock;
const recorded = recordGeneratedTickets as jest.Mock;

beforeEach(() => {
  jest.clearAllMocks();
  mockDay = "2026-12-28"; // 월요일
  (needsRewardedAd as jest.Mock).mockReturnValue(true);
  useDrawCredits.setState({ drawNo: 0, usedFree: [], passUntil: 0 });
  useSajuDaily.setState({ scopes: {}, unlockedDay: "" });
  useBirthProfile.setState({ birth: { calendar: "solar", year: 1988, month: 5, day: 17, gender: "male" } as never });
});

it("월요일에 하나로 시작해 하루에 하나씩 열리고, 금~일은 전부, 다음 월요일에 다시 하나다", () => {
  const openCount = (day: string) => SAJU_MODES.filter((m) => isModeOpen(m.id, day)).length;
  const week = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02", "2027-01-03", "2027-01-04"];
  expect(week.map(openCount)).toEqual([1, 2, 3, 4, 5, 5, 5, 1]);
});

it("열린 방식은 첫 게임이 공짜로 나오고, 더 뽑기는 바로 광고다", async () => {
  render(<SajuScreen />);
  await waitFor(() => expect(recorded).toHaveBeenCalledTimes(1));
  expect(screen.getByText("오늘의 기운으로 뽑은 번호 1게임")).toBeTruthy();
  expect(screen.getByText("광고 보고 1게임 더 뽑기")).toBeTruthy();
});

it("잠긴 방식은 번호를 보여주지도 세지도 않고, 광고를 보면 전부 열려 5분 뒤에도 남는다", async () => {
  render(<SajuScreen />);
  await waitFor(() => expect(recorded).toHaveBeenCalledTimes(1));
  fireEvent.press(screen.getByText("🔒 귀인"));
  expect(screen.getByText(/수요일에 무료로 열려요/)).toBeTruthy();
  expect(screen.queryByText(/뽑은 번호/)).toBeNull();
  expect(recorded).toHaveBeenCalledTimes(1);

  mockShow.mockResolvedValue("earned");
  fireEvent.press(screen.getByText("광고 보고 지금 열기"));
  await waitFor(() => expect(screen.getByText("귀인으로 뽑은 번호 1게임")).toBeTruthy());
  useDrawCredits.setState({ passUntil: Date.now() - 1 });
  await waitFor(() => expect(screen.getByText("광고 보고 1게임 더 뽑기")).toBeTruthy());
  expect(screen.queryByText(/🔒/)).toBeNull();
});

it("광고를 중간에 닫으면 안 열리고, 띄울 광고가 없으면 그 방식만 열린다", async () => {
  render(<SajuScreen />);
  fireEvent.press(screen.getByText("🔒 재물운"));
  mockShow.mockResolvedValue("dismissed");
  fireEvent.press(screen.getByText("광고 보고 지금 열기"));
  await waitFor(() => expect(screen.getByText("광고 보고 지금 열기")).toBeTruthy());
  expect(screen.getByText("🔒 재물운")).toBeTruthy();

  mockShow.mockResolvedValue("unavailable");
  fireEvent.press(screen.getByText("광고 보고 지금 열기"));
  await waitFor(() => expect(screen.getByText("재물운으로 뽑은 번호 1게임")).toBeTruthy());
  expect(screen.getByText("🔒 귀인")).toBeTruthy();
});

it("광고가 꺼져 있으면 아무것도 잠그지 않는다", () => {
  (needsRewardedAd as jest.Mock).mockReturnValue(false);
  render(<SajuScreen />);
  expect(screen.queryByText(/🔒/)).toBeNull();
});
