import { act, render } from "@testing-library/react-native";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { logEvent } from "@/lib/analytics";
import ReplayScreen from "../../../app/replay";

let mockParams: { numbers?: string } = {};
jest.mock("expo-router", () => ({ useLocalSearchParams: () => mockParams }));
jest.mock("react-native-safe-area-context", () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }));
jest.mock("@/lib/analytics", () => ({ logEvent: jest.fn() }));
jest.mock("@/features/mylotto/saveGames", () => ({ saveGamesToVault: jest.fn() }));
jest.mock("@/features/backtest/api/backtestDrawsApi", () => ({
  getDrawsForBacktest: async () => [{ round: 1, numbers: [1, 2, 3, 4, 5, 6], bonus: 7 }],
}));

const open = async (numbers?: string) => {
  mockParams = { numbers };
  const client = new QueryClient({ defaultOptions: { queries: { gcTime: Infinity } } });
  const view = render(<QueryClientProvider client={client}><ReplayScreen /></QueryClientProvider>);
  await act(async () => { await new Promise((r) => setTimeout(r, 50)); });
  return view;
};

it("번호를 들고 오면 누르지 않아도 결과가 나온다 - 직접 돌린 횟수로는 안 센다", async () => {
  const view = await open("1,2,3,10,11,12");
  // 컴퓨터가 바쁘면 50ms로는 모자란다. 나올 때까지 기다린다.
  expect(await view.findByText("최고 기록", {}, { timeout: 10_000 })).toBeTruthy();
  expect(logEvent).not.toHaveBeenCalled();
}, 30_000);

it("그냥 열거나 번호가 이상하면 결과 없이 시작한다", async () => {
  expect((await open()).queryByText("최고 기록")).toBeNull();
  expect((await open("1,1,2,3,4,99")).queryByText("최고 기록")).toBeNull();
});
